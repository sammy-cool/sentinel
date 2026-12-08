import { NextRequest, NextResponse } from 'next/server';
import { serverStore } from '@/lib/serverStore';
import { getCorsHeaders, handleCorsPreflight, parseJsonRequest } from '@/lib/cors';

export const dynamic = 'force-dynamic';

export async function OPTIONS(request: NextRequest) {
  return handleCorsPreflight(request);
}

export async function POST(request: NextRequest) {
  const cors = getCorsHeaders(request);
  try {
    const authHeader =
      request.headers.get('authorization') || request.headers.get('x-sentinel-key');
    const parsed = await parseJsonRequest(request);
    if (!parsed.ok) {
      return NextResponse.json(
        { error: 'Failed to process OTLP metrics', details: parsed.error },
        { status: 400, headers: cors }
      );
    }
    const body = parsed.data || {};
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

    const rateLimit = serverStore.checkRateLimit(authHeader || finalProjectId, 1000, 60000);
    const rateHeaders = {
      ...cors,
      'X-RateLimit-Limit': String(rateLimit.limit),
      'X-RateLimit-Remaining': String(rateLimit.remaining),
      'X-RateLimit-Reset': String(Math.ceil(rateLimit.resetAt / 1000)),
    };

    if (!rateLimit.allowed) {
      return NextResponse.json(
        { error: 'Rate limit exceeded for OTLP metrics stream', retryAfter: 60 },
        { status: 429, headers: { ...rateHeaders, 'Retry-After': '60' } }
      );
    }

    const count = (body.resourceMetrics || []).length;
    return NextResponse.json(
      {
        partialSuccess: {},
        ingestedMetrics: count,
      },
      { headers: rateHeaders }
    );
  } catch (error: any) {
    return NextResponse.json(
      { error: 'Failed to process OTLP metrics', details: error.message },
      { status: 400, headers: cors }
    );
  }
}
