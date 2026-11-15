import { NextRequest, NextResponse } from 'next/server';
import { serverStore } from '@/lib/serverStore';
import { getCorsHeaders, handleCorsPreflight } from '@/lib/cors';
import { getAutonomousHeartbeatStatus } from '@/lib/autonomousHeartbeat';

export const dynamic = 'force-dynamic';

export async function OPTIONS(req: NextRequest) {
  return handleCorsPreflight(req);
}

export async function GET(req: NextRequest) {
  const cors = getCorsHeaders(req);

  try {
    const database = serverStore.getDbDiagnostics();
    const mem = process.memoryUsage();
    const heartbeat = getAutonomousHeartbeatStatus();

    return NextResponse.json(
      {
        status: 'operational',
        version: '1.0.0',
        platform: 'Sentinel Enterprise Observability',
        timestamp: new Date().toISOString(),
        uptimeSeconds: Math.floor(process.uptime()),
        memory: {
          rssMb: Math.round(mem.rss / (1024 * 1024)),
          heapUsedMb: Math.round(mem.heapUsed / (1024 * 1024)),
          heapTotalMb: Math.round(mem.heapTotal / (1024 * 1024)),
        },
        database,
        heartbeat,
      },
      { headers: cors }
    );
  } catch (err: any) {
    return NextResponse.json(
      {
        status: 'degraded',
        error: err.message,
        timestamp: new Date().toISOString(),
      },
      { status: 500, headers: cors }
    );
  }
}
