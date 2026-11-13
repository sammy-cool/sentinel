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

    // Authenticate and resolve project
    let projectId = body?.projectId;
    if (authHeader) {
      const resolved = serverStore.resolveProjectByKey(authHeader);
      if (resolved) {
        projectId = resolved.id;
      }
    }
    const finalProjectId = projectId || serverStore.getFirstProjectId();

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

    let totalIngested = 0;
    const resourceLogs = body.resourceLogs || [];

    for (const rl of resourceLogs) {
      const resourceAttrs = parseOtlpAttributes(rl.resource?.attributes);
      const serviceName = resourceAttrs['service.name'] || 'otlp-service';

      for (const sl of rl.scopeLogs || []) {
        for (const record of sl.logRecords || []) {
          const recordAttrs = parseOtlpAttributes(record.attributes);
          let message = '';
          if (typeof record.body === 'string') {
            message = record.body;
          } else if (record.body?.stringValue) {
            message = record.body.stringValue;
          } else {
            message = JSON.stringify(record.body || {});
          }

          let severity = 'INFO';
          const sevText = (record.severityText || '').toUpperCase();
          if (
            sevText.includes('ERR') ||
            sevText.includes('FATAL') ||
            (record.severityNumber && record.severityNumber >= 17)
          ) {
            severity = 'ERROR';
          } else if (
            sevText.includes('WARN') ||
            (record.severityNumber && record.severityNumber >= 13)
          ) {
            severity = 'WARN';
          } else if (
            sevText.includes('DEBUG') ||
            (record.severityNumber && record.severityNumber <= 8)
          ) {
            severity = 'DEBUG';
          }

          serverStore.ingestLog(
            {
              projectId: recordAttrs['sentinel.project_id'] || finalProjectId,
              level: severity as any,
              service: serviceName,
              message,
              traceId: record.traceId || undefined,
              spanId: record.spanId || undefined,
              attributes: { ...resourceAttrs, ...recordAttrs },
            },
            finalProjectId
          );
          totalIngested++;
        }
      }
    }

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
