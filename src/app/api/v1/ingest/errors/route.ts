import { IngestionNotPersistedError } from '@/lib/ingestionPersistence';
import { NextRequest, NextResponse } from 'next/server';
import { serverStore } from '@/lib/serverStore';
import { getCorsHeaders, handleCorsPreflight, parseJsonRequest } from '@/lib/cors';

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

    const {
      projectId,
      type = 'Error',
      message,
      stack,
      file = 'unknown',
      line = 1,
      col = 1,
      service = 'browser-client',
    } = body;

    if (typeof projectId !== 'string' || !projectId || typeof message !== 'string' || !message) {
      return NextResponse.json(
        { success: false, error: 'Missing required fields: projectId, message' },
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

    const errorEvent = await serverStore.addError(
      {
        projectId,
        type,
        message,
        stack,
        file,
        line: Number(line) || 1,
        col: Number(col) || 1,
        service,
      },
      true
    );

    // Also record structured error log entry
    await serverStore.addLog(
      {
        projectId,
        level: 'ERROR',
        service,
        message: `${type}: ${message} at ${file}:${line}`,
        attributes: {
          errorId: errorEvent.id,
          occurrences: errorEvent.occurrences,
        },
      },
      true
    );

    return NextResponse.json(
      {
        success: true,
        data: {
          errorId: errorEvent.id,
          status: errorEvent.status,
          occurrences: errorEvent.occurrences,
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
      { success: false, error: 'Internal Error Processing', partialWritePossible: true },
      { status: 500, headers: corsHeaders }
    );
  }
}

export async function OPTIONS(req: NextRequest) {
  return handleCorsPreflight(req);
}
