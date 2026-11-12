import { NextRequest, NextResponse } from 'next/server';
import { serverStore } from '@/lib/serverStore';
import { corsHeaders, handleCorsPreflight } from '@/lib/cors';

export const dynamic = 'force-dynamic';

export async function OPTIONS(request: NextRequest) {
  return handleCorsPreflight(request);
}

export async function POST(request: NextRequest) {
  const originHeaders = corsHeaders(request);
  try {
    const body = await request.json();
    let ingestedCount = 0;

    // Support array of events or typed collections
    if (Array.isArray(body)) {
      for (const item of body) {
        if (item.type === 'error' || item.stack) {
          serverStore.ingestError(item);
        } else if (item.metric || item.name === 'CLS' || item.name === 'LCP' || item.name === 'FID') {
          serverStore.ingestVital(item);
        } else if (item.traceId && (item.spanId || item.durationMs)) {
          serverStore.ingestSpan(item);
        } else {
          serverStore.ingestLog(item);
        }
        ingestedCount++;
      }
    } else {
      if (Array.isArray(body.logs)) {
        for (const log of body.logs) {
          serverStore.ingestLog(log);
          ingestedCount++;
        }
      }
      if (Array.isArray(body.errors)) {
        for (const err of body.errors) {
          serverStore.ingestError(err);
          ingestedCount++;
        }
      }
      if (Array.isArray(body.vitals)) {
        for (const v of body.vitals) {
          serverStore.ingestVital(v);
          serverStore.addLog({
            projectId: v.projectId || 'proj-1',
            level: 'INFO',
            service: v.service || 'browser-client',
            message: `Web Vital measured: ${v.name} = ${v.value} (${v.rating || 'recorded'}) on ${v.route || '/'}`,
            attributes: { metric: v.name, value: v.value, route: v.route },
          });
          ingestedCount++;
        }
      }
      if (Array.isArray(body.spans)) {
        for (const sp of body.spans) {
          serverStore.ingestSpan(sp);
          ingestedCount++;
        }
      }
    }

    return NextResponse.json(
      {
        status: 'success',
        ingested: ingestedCount,
        timestamp: new Date().toISOString(),
      },
      { headers: originHeaders }
    );
  } catch (error: any) {
    return NextResponse.json(
      { error: 'Batch ingestion failed', details: error.message },
      { status: 400, headers: originHeaders }
    );
  }
}
