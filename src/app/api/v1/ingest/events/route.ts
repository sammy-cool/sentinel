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

    const { projectId, service, message, level = 'INFO', attributes = {}, event } = body;

    if (typeof projectId !== 'string' || !projectId || typeof level !== 'string') {
      return NextResponse.json(
        { success: false, error: 'Missing required field: projectId' },
        { status: 400, headers: corsHeaders }
      );
    }

    // Authenticate Key
    if (!(await serverStore.validateKey(projectId, authHeader))) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized: Invalid or missing project ingestion key' },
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

    const logEntry = await serverStore.addLog(
      {
        projectId,
        level: (level.toUpperCase() as any) || 'INFO',
        service: service || 'external-app',
        message: message || `Custom event: ${event || 'unnamed'}`,
        attributes: {
          ...attributes,
          clientIp: req.headers.get('x-forwarded-for') || '127.0.0.1',
          userAgent: req.headers.get('user-agent') || 'unknown',
        },
      },
      true
    );

    return NextResponse.json(
      {
        success: true,
        data: {
          eventId: logEntry.id,
          traceId: logEntry.traceId,
          timestamp: logEntry.timestamp,
        },
      },
      { headers: rateHeaders }
    );
  } catch (error) {
    if (error instanceof IngestionNotPersistedError)
      return NextResponse.json(
        { success: false, error: error.message, partialWritePossible: false },
        { status: 409, headers: corsHeaders }
      );
    return NextResponse.json(
      { success: false, error: 'Internal Ingestion Error' },
      { status: 500, headers: corsHeaders }
    );
  }
}

export async function OPTIONS(req: NextRequest) {
  return handleCorsPreflight(req);
}
