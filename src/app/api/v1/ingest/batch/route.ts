import { IngestionNotPersistedError } from '@/lib/ingestionPersistence';
import { NextRequest, NextResponse } from 'next/server';
import { serverStore } from '@/lib/serverStore';
import { getCorsHeaders, handleCorsPreflight, parseJsonRequest } from '@/lib/cors';

import { MAX_INGEST_RECORDS, validIngestionRecord } from '@/lib/ingestionLimits';

export const dynamic = 'force-dynamic';

export async function OPTIONS(request: NextRequest) {
  return handleCorsPreflight(request);
}

async function resolveAuthentication(authHeader: string | null, bodyProjectId?: string) {
  if (bodyProjectId) {
    if (!(await serverStore.validateKey(bodyProjectId, authHeader))) {
      return { authorized: false, error: 'Unauthorized: Invalid or missing project ingestion key' };
    }
    return { authorized: true, projectId: bodyProjectId };
  }

  const resolved = await serverStore.resolveProjectByKey(authHeader);
  if (!resolved || resolved.status === 'paused') {
    return { authorized: false, error: 'Unauthorized: Missing or invalid ingestion authorization' };
  }
  return { authorized: true, projectId: resolved.id };
}

async function processArrayBatch(items: any[], projectId: string): Promise<number> {
  let count = 0;
  for (const item of items) {
    if (item.type === 'error' || item.stack) {
      await serverStore.ingestError(item, projectId, true);
    } else if (item.metric || item.name === 'CLS' || item.name === 'LCP' || item.name === 'FID') {
      await serverStore.ingestVital(item, projectId, true);
    } else if (item.traceId && (item.spanId || item.durationMs)) {
      await serverStore.ingestSpan(item, projectId, true);
    } else {
      await serverStore.ingestLog(item, projectId, true);
    }
    count++;
  }
  return count;
}

async function processObjectBatch(body: any, projectId: string): Promise<number> {
  let count = 0;
  if (Array.isArray(body.logs)) {
    for (const log of body.logs) {
      await serverStore.ingestLog(log, projectId, true);
      count++;
    }
  }
  if (Array.isArray(body.errors)) {
    for (const err of body.errors) {
      await serverStore.ingestError(err, projectId, true);
      count++;
    }
  }
  if (Array.isArray(body.vitals)) {
    for (const v of body.vitals) {
      await serverStore.ingestVital(v, projectId, true);
      await serverStore.addLog(
        {
          projectId,
          level: 'INFO',
          service: v.service || 'browser-client',
          message: `Web Vital measured: ${v.name} = ${v.value} (${v.rating || 'recorded'}) on ${v.route || '/'}`,
          attributes: { metric: v.name, value: v.value, route: v.route },
        },
        true
      );
      count++;
    }
  }
  if (Array.isArray(body.spans)) {
    for (const sp of body.spans) {
      await serverStore.ingestSpan(sp, projectId, true);
      count++;
    }
  }
  return count;
}

// Validate every entry before the first write, including grouped SDK payloads.
function matchesProject(body: Record<string, unknown> | unknown[], projectId: string) {
  const groups = Array.isArray(body)
    ? [body]
    : [body.logs, body.errors, body.spans, body.vitals].filter((group) => group !== undefined);
  return (
    groups.length > 0 &&
    groups.every(
      (group) =>
        Array.isArray(group) &&
        group.every(
          (item) =>
            validIngestionRecord(item) &&
            (item.projectId === undefined || item.projectId === projectId)
        )
    )
  );
}

export async function POST(request: NextRequest) {
  const cors = getCorsHeaders(request);
  try {
    const authHeader =
      request.headers.get('authorization') || request.headers.get('x-sentinel-key');
    const headerProjectId =
      request.headers.get('x-sentinel-project-id') || request.headers.get('x-project-id');
    const parsed = await parseJsonRequest(request);
    if (!parsed.ok) {
      return NextResponse.json(
        { success: false, error: parsed.error },
        { status: 400, headers: cors }
      );
    }
    const body = parsed.data || {};
    const effectiveProjectId = body.projectId || headerProjectId || undefined;

    const auth = await resolveAuthentication(authHeader, effectiveProjectId);
    if (!auth.authorized || !auth.projectId) {
      return NextResponse.json(
        { success: false, error: auth.error },
        { status: 401, headers: cors }
      );
    }
    const projectId = auth.projectId;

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

    if (!matchesProject(body, projectId)) {
      return NextResponse.json(
        { success: false, error: 'Expected a batch of records for a single project' },
        { status: 400, headers: rateHeaders }
      );
    }
    const total = Array.isArray(body)
      ? body.length
      : [body.logs, body.errors, body.vitals, body.spans].reduce(
          (sum, group) => sum + (Array.isArray(group) ? group.length : 0),
          0
        );
    if (total > MAX_INGEST_RECORDS) {
      return NextResponse.json(
        { success: false, error: 'Batch exceeds 250 records' },
        { status: 413, headers: rateHeaders }
      );
    }
    const ingestedCount = Array.isArray(body)
      ? await processArrayBatch(body, projectId)
      : await processObjectBatch(body, projectId);

    return NextResponse.json(
      {
        status: 'success',
        ingested: ingestedCount,
        projectId,
        timestamp: new Date().toISOString(),
      },
      { headers: rateHeaders }
    );
  } catch (error) {
    if (error instanceof IngestionNotPersistedError)
      return NextResponse.json(
        { success: false, error: error.message, partialWritePossible: true },
        { status: 409, headers: cors }
      );
    return NextResponse.json(
      { success: false, error: 'Batch ingestion failed', partialWritePossible: true },
      { status: 500, headers: cors }
    );
  }
}
