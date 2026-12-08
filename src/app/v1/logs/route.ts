import { NextRequest, NextResponse } from 'next/server';
import { serverStore } from '@/lib/serverStore';
import { getCorsHeaders, handleCorsPreflight, parseJsonRequest } from '@/lib/cors';

export const dynamic = 'force-dynamic';

export async function OPTIONS(request: NextRequest) {
  return handleCorsPreflight(request);
}

function parseOtlpAttributes(attrs: any[] = []): Record<string, any> {
  const result: Record<string, any> = {};
  for (const attr of attrs) {
    if (!attr || !attr.key) continue;
    const v = attr.value;
    if (v === undefined || v === null) continue;
    if (typeof v === 'object') {
      result[attr.key] = v.stringValue ?? v.intValue ?? v.boolValue ?? v.doubleValue ?? v;
    } else {
      result[attr.key] = v;
    }
  }
  return result;
}

function extractRecordMessage(body: any): string {
  if (typeof body === 'string') return body;
  if (body?.stringValue) return body.stringValue;
  return JSON.stringify(body || {});
}

function resolveOtlpSeverity(
  severityText = '',
  severityNumber?: number
): 'ERROR' | 'WARN' | 'DEBUG' | 'INFO' {
  const text = severityText.toUpperCase();
  if (text.includes('ERR') || text.includes('FATAL') || (severityNumber && severityNumber >= 17)) {
    return 'ERROR';
  }
  if (text.includes('WARN') || (severityNumber && severityNumber >= 13)) {
    return 'WARN';
  }
  if (text.includes('DEBUG') || (severityNumber && severityNumber <= 8)) {
    return 'DEBUG';
  }
  return 'INFO';
}

async function processResourceLogs(
  resourceLogs: any[],
  fallbackProjectId: string
): Promise<number> {
  let count = 0;
  for (const rl of resourceLogs) {
    const resourceAttrs = parseOtlpAttributes(rl.resource?.attributes);
    const serviceName = resourceAttrs['service.name'] || 'otlp-service';

    for (const sl of rl.scopeLogs || []) {
      for (const record of sl.logRecords || []) {
        const recordAttrs = parseOtlpAttributes(record.attributes);
        const message = extractRecordMessage(record.body);
        const severity = resolveOtlpSeverity(record.severityText, record.severityNumber);

        await serverStore.ingestLog(
          {
            projectId: recordAttrs['sentinel.project_id'] || fallbackProjectId,
            level: severity as any,
            service: serviceName,
            message,
            traceId: record.traceId || undefined,
            spanId: record.spanId || undefined,
            attributes: { ...resourceAttrs, ...recordAttrs },
          },
          fallbackProjectId
        );
        count++;
      }
    }
  }
  return count;
}

export async function POST(request: NextRequest) {
  const cors = getCorsHeaders(request);
  try {
    const authHeader =
      request.headers.get('authorization') || request.headers.get('x-sentinel-key');
    const parsed = await parseJsonRequest(request);
    if (!parsed.ok) {
      return NextResponse.json(
        { error: 'OTLP logs ingestion failed', details: parsed.error },
        { status: 400, headers: cors }
      );
    }
    const body = parsed.data || {};

    // Authenticate and resolve project. OTLP ingestion never falls back to another workspace.
    const requestedProjectId = body?.projectId || request.headers.get('x-sentinel-project-id');
    let finalProjectId: string | undefined;
    if (requestedProjectId) {
      if (await serverStore.validateKey(requestedProjectId, authHeader)) {
        finalProjectId = requestedProjectId;
      }
    } else {
      finalProjectId = (await serverStore.resolveProjectByKey(authHeader))?.id;
    }

    if (!finalProjectId) {
      return NextResponse.json(
        { error: 'Unauthorized: a valid project ingestion key is required' },
        { status: 401, headers: cors }
      );
    }

    // Rate Limiting
    const rateLimit = serverStore.checkRateLimit(authHeader || finalProjectId, 1000, 60000);
    const rateHeaders = {
      ...cors,
      'X-RateLimit-Limit': String(rateLimit.limit),
      'X-RateLimit-Remaining': String(rateLimit.remaining),
      'X-RateLimit-Reset': String(Math.ceil(rateLimit.resetAt / 1000)),
    };

    if (!rateLimit.allowed) {
      return NextResponse.json(
        { error: 'Rate limit exceeded for OTLP logs stream', retryAfter: 60 },
        { status: 429, headers: { ...rateHeaders, 'Retry-After': '60' } }
      );
    }

    const resourceLogs = body.resourceLogs || [];
    const totalIngested = await processResourceLogs(resourceLogs, finalProjectId);

    return NextResponse.json(
      {
        partialSuccess: {},
        ingestedLogs: totalIngested,
        projectId: finalProjectId,
      },
      { headers: rateHeaders }
    );
  } catch (error: any) {
    return NextResponse.json(
      { error: 'Failed to process OTLP logs', details: error.message },
      { status: 400, headers: cors }
    );
  }
}
