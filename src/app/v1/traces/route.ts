import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { serverStore } from '@/lib/serverStore';
import { getCorsHeaders, handleCorsPreflight, parseJsonRequest } from '@/lib/cors';

export const dynamic = 'force-dynamic';

export async function OPTIONS(request: NextRequest) {
  return handleCorsPreflight(request);
}

// Convert OTLP attribute array [{ key: 'k', value: { stringValue: 'v' } }] to plain record
function parseOtlpAttributes(attrs: any[] = []): Record<string, string> {
  const result: Record<string, string> = {};
  for (const attr of attrs) {
    if (!attr || !attr.key) continue;
    const v = attr.value;
    if (v === undefined || v === null) continue;
    if (typeof v === 'object') {
      result[attr.key] = String(
        v.stringValue ?? v.intValue ?? v.boolValue ?? v.doubleValue ?? JSON.stringify(v)
      );
    } else {
      result[attr.key] = String(v);
    }
  }
  return result;
}

function calculateSpanDuration(startTime?: string, endTime?: string): number {
  const startNano = BigInt(startTime || '0');
  const endNano = BigInt(endTime || '0');
  return endNano > startNano ? Number((endNano - startNano) / BigInt(1000000)) : 10;
}

function isSpanError(status?: any, spanAttrs: Record<string, string> = {}): boolean {
  if (status?.code === 2 || status?.code === 'STATUS_CODE_ERROR') return true;
  const httpStatus = parseInt(spanAttrs['http.status_code'] || '200', 10);
  return httpStatus >= 500;
}

async function processResourceSpans(
  resourceSpans: any[],
  fallbackProjectId: string
): Promise<number> {
  let count = 0;
  for (const rs of resourceSpans) {
    const resourceAttrs = parseOtlpAttributes(rs.resource?.attributes);
    const serviceName = resourceAttrs['service.name'] || 'otlp-service';

    for (const ss of rs.scopeSpans || []) {
      for (const span of ss.spans || []) {
        const spanAttrs = parseOtlpAttributes(span.attributes);
        const durationMs = calculateSpanDuration(span.startTimeUnixNano, span.endTimeUnixNano);
        const error = isSpanError(span.status, spanAttrs);

        await serverStore.ingestSpan(
          {
            projectId: spanAttrs['sentinel.project_id'] || fallbackProjectId,
            traceId: span.traceId || `tr_${crypto.randomBytes(6).toString('hex')}`,
            parentId: span.parentSpanId || null,
            id: span.spanId || `sp_${crypto.randomBytes(4).toString('hex')}`,
            name: span.name || 'OTLP Span',
            service: serviceName,
            durationMs: Math.max(1, durationMs),
            startOffsetMs: 0,
            status: error ? 'error' : 'ok',
            tags: { ...resourceAttrs, ...spanAttrs },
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
        { error: 'OTLP traces ingestion failed', details: parsed.error },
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
        { error: 'Rate limit exceeded for OTLP traces stream', retryAfter: 60 },
        { status: 429, headers: { ...rateHeaders, 'Retry-After': '60' } }
      );
    }

    const resourceSpans = body.resourceSpans || [];
    const totalIngested = await processResourceSpans(resourceSpans, finalProjectId);

    return NextResponse.json(
      {
        partialSuccess: {},
        ingestedSpans: totalIngested,
        projectId: finalProjectId,
      },
      { headers: rateHeaders }
    );
  } catch (error: any) {
    return NextResponse.json(
      { error: 'Failed to process OTLP traces', details: error.message },
      { status: 400, headers: cors }
    );
  }
}
