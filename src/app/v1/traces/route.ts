import { NextRequest, NextResponse } from 'next/server';
import { serverStore } from '@/lib/serverStore';
import { corsHeaders, handleCorsPreflight } from '@/lib/cors';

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
      result[attr.key] = String(v.stringValue ?? v.intValue ?? v.boolValue ?? v.doubleValue ?? JSON.stringify(v));
    } else {
      result[attr.key] = String(v);
    }
  }
  return result;
}

export async function POST(request: NextRequest) {
  const originHeaders = corsHeaders(request);
  try {
    const body = await request.json();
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
          const durationMs = endNano > startNano ? Number((endNano - startNano) / BigInt(1000000)) : 10;

          const isError =
            span.status?.code === 2 ||
            span.status?.code === 'STATUS_CODE_ERROR' ||
            parseInt(spanAttrs['http.status_code'] || '200') >= 500;

          serverStore.ingestSpan({
            projectId: spanAttrs['sentinel.project_id'] || 'proj-1',
            traceId: span.traceId || `tr_${Math.random().toString(36).substring(2, 12)}`,
            parentId: span.parentSpanId || null,
            id: span.spanId || `sp_${Math.random().toString(36).substring(2, 10)}`,
            name: span.name || 'OTLP Span',
            service: serviceName,
            durationMs: Math.max(1, durationMs),
            startOffsetMs: 0,
            status: isError ? 'error' : 'ok',
            tags: { ...resourceAttrs, ...spanAttrs },
          });
          totalIngested++;
        }
      }
    }

    return NextResponse.json(
      {
        partialSuccess: {},
        ingestedSpans: totalIngested,
      },
      { headers: originHeaders }
    );
  } catch (error: any) {
    return NextResponse.json(
      { error: 'Failed to process OTLP traces', details: error.message },
      { status: 400, headers: originHeaders }
    );
  }
}
