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

    const { projectId, name, value, service = 'browser-client' } = body;

    if (
      typeof projectId !== 'string' ||
      !projectId ||
      typeof name !== 'string' ||
      !name ||
      typeof value !== 'number' ||
      !Number.isFinite(value)
    ) {
      return NextResponse.json(
        { success: false, error: 'Missing required fields: projectId, name, value' },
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

    await serverStore.recordVital(projectId, name, Number(value), service, true);

    await serverStore.addLog(
      {
        projectId,
        level: 'INFO',
        service,
        message: `Web Vital measured: ${name} = ${value}`,
        attributes: {
          metric: name,
          value: Number(value),
        },
      },
      true
    );

    return NextResponse.json(
      { success: true, data: { name, value, recorded: true } },
      { headers: rateHeaders }
    );
  } catch (error) {
    if (error instanceof IngestionNotPersistedError)
      return NextResponse.json(
        { success: false, error: error.message, partialWritePossible: true },
        { status: 409, headers: corsHeaders }
      );
    return NextResponse.json(
      { success: false, error: 'Internal Vitals Error', partialWritePossible: true },
      { status: 500, headers: corsHeaders }
    );
  }
}

export async function OPTIONS(req: NextRequest) {
  return handleCorsPreflight(req);
}
