import { isReady } from '@/lib/readiness';
import { requireOperator } from '@/lib/operator';
import { NextRequest, NextResponse } from 'next/server';
import { serverStore } from '@/lib/serverStore';
import { getCorsHeaders, handleCorsPreflight } from '@/lib/cors';
import { getAutonomousHeartbeatStatus } from '@/lib/autonomousHeartbeat';
import pkg from '../../../../../package.json';

export const dynamic = 'force-dynamic';

type Diagnostics = Awaited<ReturnType<typeof serverStore.getDbDiagnostics>>;
let cached: { data: Diagnostics; expiresAt: number } | undefined;
let pending: Promise<Diagnostics> | undefined;

// Share one read during bursts. Never cache failed probes or serve expired success.
async function readDiagnostics() {
  if (cached && Date.now() < cached.expiresAt) return cached.data;
  pending ??= serverStore.getDbDiagnostics().finally(() => {
    pending = undefined;
  });
  const data = await pending;
  if (data.status !== 'connected') throw new Error('Database unavailable');
  cached = { data, expiresAt: Date.now() + 15_000 };
  return data;
}

export async function HEAD() {
  const ready = await isReady();
  return new Response(null, {
    status: ready ? 200 : 503,
    headers: { 'Cache-Control': 'no-store' },
  });
}

export async function OPTIONS(req: NextRequest) {
  return handleCorsPreflight(req);
}

export async function GET(req: NextRequest) {
  const headers = { ...getCorsHeaders(req), 'Cache-Control': 'private, no-store' };
  const timestamp = new Date().toISOString();
  try {
    if (!(await isReady())) {
      return NextResponse.json({ status: 'degraded', timestamp }, { status: 503, headers });
    }
    const summary = { status: 'operational', timestamp };
    if (requireOperator(req)) {
      return NextResponse.json(summary, { headers });
    }
    const database = await readDiagnostics();
    const mem = process.memoryUsage();
    return NextResponse.json(
      {
        ...summary,
        version: pkg.version,
        platform: 'Sentinel Enterprise Observability',
        uptimeSeconds: Math.floor(process.uptime()),
        memory: {
          rssMb: Math.round(mem.rss / (1024 * 1024)),
          heapUsedMb: Math.round(mem.heapUsed / (1024 * 1024)),
          heapTotalMb: Math.round(mem.heapTotal / (1024 * 1024)),
        },
        database,
        heartbeat: getAutonomousHeartbeatStatus(),
      },
      { headers }
    );
  } catch {
    return NextResponse.json({ status: 'degraded', timestamp }, { status: 503, headers });
  }
}
