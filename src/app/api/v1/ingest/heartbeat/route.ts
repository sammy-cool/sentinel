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
      nodeId,
      name,
      role = 'Backend Service',
      cpuPercent = 0,
      ramPercent = 0,
      heapUsedMb = 0,
      heapTotalMb = 0,
      eventLoopLagMs = 0,
      diskUsagePercent = 0,
      networkThroughputMb = 0,
      uptimeHours = 0,
      status = 'healthy',
    } = body;

    if (typeof projectId !== 'string' || !projectId || typeof nodeId !== 'string' || !nodeId) {
      return NextResponse.json(
        { success: false, error: 'Missing projectId or nodeId' },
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

    await serverStore.recordServerNode(
      {
        id: nodeId,
        projectId,
        name: name || nodeId,
        role,
        cpuPercent: Number(cpuPercent),
        ramPercent: Number(ramPercent),
        heapUsedMb: Number(heapUsedMb),
        heapTotalMb: Number(heapTotalMb),
        eventLoopLagMs: Number(eventLoopLagMs),
        diskUsagePercent: Number(diskUsagePercent),
        networkThroughputMb: Number(networkThroughputMb),
        uptimeHours: Number(uptimeHours),
        status,
      },
      true
    );

    return NextResponse.json({ success: true, recorded: true }, { headers: rateHeaders });
  } catch (error) {
    if (error instanceof IngestionNotPersistedError)
      return NextResponse.json(
        { success: false, error: error.message, partialWritePossible: false },
        { status: 409, headers: corsHeaders }
      );
    return NextResponse.json(
      { success: false, error: 'Internal Heartbeat Error' },
      { status: 500, headers: corsHeaders }
    );
  }
}

export async function OPTIONS(req: NextRequest) {
  return handleCorsPreflight(req);
}
