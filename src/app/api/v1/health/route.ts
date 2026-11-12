import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getCorsHeaders, handleCorsPreflight } from '@/lib/cors';

export const dynamic = 'force-dynamic';

export async function OPTIONS(req: NextRequest) {
  return handleCorsPreflight(req);
}

export async function GET(req: NextRequest) {
  const cors = getCorsHeaders(req);

  try {
    const projectCount = (db.prepare('SELECT COUNT(*) as count FROM projects').get() as any)?.count || 0;
    const logsCount = (db.prepare('SELECT COUNT(*) as count FROM telemetry_logs').get() as any)?.count || 0;
    const spansCount = (db.prepare('SELECT COUNT(*) as count FROM telemetry_spans').get() as any)?.count || 0;
    const incidentsCount = (db.prepare('SELECT COUNT(*) as count FROM incidents').get() as any)?.count || 0;
    const journalMode = (db.prepare('PRAGMA journal_mode').get() as any)?.journal_mode || 'wal';

    const mem = process.memoryUsage();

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
        database: {
          status: 'connected',
          engine: 'SQLite 3 WAL',
          journalMode,
          counts: {
            projects: projectCount,
            logs: logsCount,
            spans: spansCount,
            incidents: incidentsCount,
          },
        },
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
