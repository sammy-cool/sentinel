import { IngestionNotPersistedError } from '@/lib/ingestionPersistence';
import { NextRequest, NextResponse } from 'next/server';
import { serverStore } from '@/lib/serverStore';
import { getCorsHeaders, handleCorsPreflight, parseJsonRequest } from '@/lib/cors';

import { countOtlpRecords, MAX_INGEST_RECORDS, validIngestionRecord } from '@/lib/ingestionLimits';

export const dynamic = 'force-dynamic';

export async function OPTIONS(request: NextRequest) {
  return handleCorsPreflight(request);
}

function parseOtlpAttributes(attrs: any[] = []): Record<string, any> {
  const result: Record<string, any> = Object.create(null);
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

function prepareResourceLogs(resourceLogs: any[], fallbackProjectId: string) {
  const prepared = [];
  for (const rl of resourceLogs) {
    const resourceAttrs = parseOtlpAttributes(rl.resource?.attributes);
    const serviceName = resourceAttrs['service.name'] || 'otlp-service';

    for (const sl of rl.scopeLogs || []) {
      for (const record of sl.logRecords || []) {
        const recordAttrs = parseOtlpAttributes(record.attributes);
        const message = extractRecordMessage(record.body);
        const severity = resolveOtlpSeverity(record.severityText, record.severityNumber);

        const item = {
          projectId: fallbackProjectId,
          level: severity as any,
          service: serviceName,
          message,
          traceId: record.traceId || undefined,
          spanId: record.spanId || undefined,
          attributes: { ...resourceAttrs, ...recordAttrs },
        };
        if (!validIngestionRecord(item)) throw new Error('Invalid OTLP record fields');
        prepared.push(item);
      }
    }
  }
  return prepared;
}

function failedIngestion(error: unknown, cors: Record<string, string>) {
  if (error instanceof IngestionNotPersistedError)
    return NextResponse.json(
      { error: error.message, partialWritePossible: true },
      { status: 409, headers: cors }
    );
  return NextResponse.json(
    { partialWritePossible: true, error: 'Failed to process OTLP logs' },
    { status: 500, headers: cors }
  );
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
    const count = countOtlpRecords(resourceLogs, 'scopeLogs', 'logRecords');
    if (count < 0 || count > MAX_INGEST_RECORDS) {
      return NextResponse.json(
        { error: count < 0 ? 'Invalid OTLP record structure' : 'Batch exceeds 250 records' },
        { status: count < 0 ? 400 : 413, headers: rateHeaders }
      );
    }
    let prepared: ReturnType<typeof prepareResourceLogs>;
    try {
      prepared = prepareResourceLogs(resourceLogs, finalProjectId);
    } catch {
      return NextResponse.json(
        { error: 'Invalid OTLP record fields' },
        { status: 400, headers: rateHeaders }
      );
    }
    for (const item of prepared) await serverStore.ingestLog(item, finalProjectId, true);
    const totalIngested = prepared.length;

    return NextResponse.json(
      {
        partialSuccess: {},
        ingestedLogs: totalIngested,
        projectId: finalProjectId,
      },
      { headers: rateHeaders }
    );
  } catch (error) {
    return failedIngestion(error, cors);
  }
}
