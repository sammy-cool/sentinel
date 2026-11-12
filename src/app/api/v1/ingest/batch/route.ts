import { NextRequest, NextResponse } from 'next/server';
import { serverStore } from '@/lib/serverStore';
import { getCorsHeaders, handleCorsPreflight } from '@/lib/cors';

export const dynamic = 'force-dynamic';

export async function OPTIONS(request: NextRequest) {
  return handleCorsPreflight(request);
}

export async function POST(request: NextRequest) {
  const cors = getCorsHeaders(request);
  try {
    const authHeader = request.headers.get('authorization') || request.headers.get('x-sentinel-key');
    let body: any;
    try {
      body = await request.json();
    } catch (_) {
      const text = await request.text();
      body = text ? JSON.parse(text) : {};
    }

    // Resolve project and authenticate
    let projectId = body.projectId;
    if (projectId) {
      if (!serverStore.validateKey(projectId, authHeader)) {
        return NextResponse.json(
          { success: false, error: 'Unauthorized: Invalid or missing project ingestion key' },
          { status: 401, headers: cors }
        );
      }
    } else {
      const resolved = serverStore.resolveProjectByKey(authHeader);
      if (!resolved) {
        return NextResponse.json(
          { success: false, error: 'Unauthorized: Missing or invalid ingestion authorization' },
          { status: 401, headers: cors }
        );
      }
      projectId = resolved.id;
    }

    // Rate Limiting check
    const rateLimit = serverStore.checkRateLimit(authHeader || projectId, 1000, 60000);
    const rateHeaders = {
      ...cors,
      'X-RateLimit-Limit': String(rateLimit.limit),
      'X-RateLimit-Remaining': String(rateLimit.remaining),
      'X-RateLimit-Reset': String(Math.ceil(rateLimit.resetAt / 1000)),
    };

    if (!rateLimit.allowed) {
      return NextResponse.json(
        {
          success: false,
          error: 'Rate limit exceeded. Ingestion quota throttled to protect database concurrency.',
          retryAfter: 60,
        },
        {
          status: 429,
          headers: {
            ...rateHeaders,
            'Retry-After': '60',
          },
        }
      );
    }

    let ingestedCount = 0;

    // Support array of events or typed collections
    if (Array.isArray(body)) {
      for (const item of body) {
        if (item.type === 'error' || item.stack) {
          serverStore.ingestError(item, projectId);
        } else if (item.metric || item.name === 'CLS' || item.name === 'LCP' || item.name === 'FID') {
          serverStore.ingestVital(item, projectId);
        } else if (item.traceId && (item.spanId || item.durationMs)) {
          serverStore.ingestSpan(item, projectId);
        } else {
          serverStore.ingestLog(item, projectId);
        }
        ingestedCount++;
      }
    } else {
      if (Array.isArray(body.logs)) {
        for (const log of body.logs) {
          serverStore.ingestLog(log, projectId);
          ingestedCount++;
        }
      }
      if (Array.isArray(body.errors)) {
        for (const err of body.errors) {
          serverStore.ingestError(err, projectId);
          ingestedCount++;
        }
      }
      if (Array.isArray(body.vitals)) {
        for (const v of body.vitals) {
          serverStore.ingestVital(v, projectId);
          serverStore.addLog({
            projectId: v.projectId || projectId,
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
          serverStore.ingestSpan(sp, projectId);
          ingestedCount++;
        }
      }
    }

    return NextResponse.json(
      {
        status: 'success',
        ingested: ingestedCount,
        projectId,
        timestamp: new Date().toISOString(),
      },
      { headers: rateHeaders }
    );
  } catch (error: any) {
    return NextResponse.json(
      { error: 'Batch ingestion failed', details: error.message },
      { status: 400, headers: cors }
    );
  }
}
