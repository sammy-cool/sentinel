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
        { error: 'Rate limit exceeded for OTLP traces stream', retryAfter: 60 },
        { status: 429, headers: { ...rateHeaders, 'Retry-After': '60' } }
      );
    }

    let totalIngested = 0;
    const resourceSpans = body.resourceSpans || [];

    for (const rs of resourceSpans) {
      const resourceAttrs = parseOtlpAttributes(rs.resource?.attributes);
      const serviceName = resourceAttrs['service.name'] || 'otlp-service';

      for (const ss of rs.scopeSpans || []) {
        for (const span of ss.spans || []) {
          const spanAttrs = parseOtlpAttributes(span.attributes);
          const startNano = BigInt(span.startTimeUnixNano || '0');
          const endNano = BigInt(span.endTimeUnixNano || '0');
          const durationMs =
            endNano > startNano ? Number((endNano - startNano) / BigInt(1000000)) : 10;

          const isError =
            span.status?.code === 2 ||
            span.status?.code === 'STATUS_CODE_ERROR' ||
            parseInt(spanAttrs['http.status_code'] || '200', 10) >= 500;

          serverStore.ingestSpan(
            {
              projectId: spanAttrs['sentinel.project_id'] || finalProjectId,
              traceId: span.traceId || `tr_${Math.random().toString(36).substring(2, 12)}`,
              parentId: span.parentSpanId || null,
              id: span.spanId || `sp_${Math.random().toString(36).substring(2, 10)}`,
              name: span.name || 'OTLP Span',
              service: serviceName,
              durationMs: Math.max(1, durationMs),
              startOffsetMs: 0,
              status: isError ? 'error' : 'ok',
              tags: { ...resourceAttrs, ...spanAttrs },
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
