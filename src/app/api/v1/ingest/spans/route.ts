import { IngestionNotPersistedError } from '@/lib/ingestionPersistence';
import { NextRequest, NextResponse } from 'next/server';
import { serverStore } from '@/lib/serverStore';
import { getCorsHeaders, handleCorsPreflight, parseJsonRequest } from '@/lib/cors';

import { MAX_INGEST_RECORDS, validIngestionRecord } from '@/lib/ingestionLimits';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const corsHeaders = getCorsHeaders(req);

  try {
    const authHeader = req.headers.get('authorization');
    const parsed = await parseJsonRequest(req);
    if (!parsed.ok) {
      return NextResponse.json(
        { success: false, error: parsed.error },
        { status: 400, headers: corsHeaders }
      );
    }
    const body = parsed.data || {};

    const items = Array.isArray(body) ? body : [body];
    if (items.length > MAX_INGEST_RECORDS) {
      return NextResponse.json(
        { success: false, error: 'Batch exceeds 250 records' },
        { status: 413, headers: corsHeaders }
      );
    }
    const projectId = items[0]?.projectId;
    if (
      typeof projectId !== 'string' ||
      !projectId.trim() ||
      !items.every(
        (item) =>
          validIngestionRecord(item) &&
          item.projectId === projectId &&
          typeof item.traceId === 'string' &&
          item.traceId.trim()
      )
    ) {
      return NextResponse.json(
        { success: false, error: 'Missing required span fields: projectId, traceId' },
        { status: 400, headers: corsHeaders }
      );
    }

    if (!(await serverStore.validateKey(projectId, authHeader))) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized: Invalid ingestion key' },
        { status: 401, headers: corsHeaders }
      );
    }

    // Rate Limiting check
    const rateLimit = serverStore.checkRateLimit(authHeader || projectId, 1000, 60000);
    const rateHeaders = {
      ...corsHeaders,
      'X-RateLimit-Limit': String(rateLimit.limit),
      'X-RateLimit-Remaining': String(rateLimit.remaining),
      'X-RateLimit-Reset': String(Math.ceil(rateLimit.resetAt / 1000)),
    };

    if (!rateLimit.allowed) {
      return NextResponse.json(
        {
          success: false,
          error: 'Rate limit exceeded. Ingestion quota throttled.',
          retryAfter: 60,
        },
        { status: 429, headers: { ...rateHeaders, 'Retry-After': '60' } }
      );
    }

    const savedIds: string[] = [];
    for (const item of items) {
      const id = await serverStore.recordSpan(
        {
          id: item.id,
          projectId,
          traceId: item.traceId,
          parentId: item.parentId,
          name: item.name || 'unnamed_span',
          service: item.service || 'unknown_service',
          durationMs: Number(item.durationMs) || 1,
          startOffsetMs: Number(item.startOffsetMs) || 0,
          status: item.status || 'ok',
          tags: item.tags || {},
        },
        true
      );
      savedIds.push(id);
    }

    return NextResponse.json(
      {
        success: true,
        data: {
          spansRecorded: savedIds.length,
          spanIds: savedIds,
        },
      },
      { headers: rateHeaders }
    );
  } catch (error) {
    if (error instanceof IngestionNotPersistedError)
      return NextResponse.json(
        { success: false, error: error.message, partialWritePossible: true },
        { status: 409, headers: corsHeaders }
      );
    return NextResponse.json(
      { success: false, error: 'Internal Spans Ingestion Error', partialWritePossible: true },
      { status: 500, headers: corsHeaders }
    );
  }
}

export async function OPTIONS(req: NextRequest) {
  return handleCorsPreflight(req);
}
