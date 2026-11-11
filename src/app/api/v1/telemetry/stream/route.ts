import { NextRequest, NextResponse } from 'next/server';
import { serverStore } from '@/lib/serverStore';

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const limit = parseInt(searchParams.get('limit') || '50', 10);
  const projectId = searchParams.get('projectId') || undefined;

  const logs = serverStore.getLogs(limit, projectId);
  const errors = serverStore.getErrors(projectId);
  const stats = serverStore.getStats();
  const servers = serverStore.getServerNodes();

  return NextResponse.json(
    {
      success: true,
      data: {
        logs,
        errors,
        servers,
        totalEvents: stats.totalLogs,
        openErrorsCount: stats.totalErrors,
      },
    },
    {
      headers: {
        'Cache-Control': 'no-store, max-age=0',
        'Access-Control-Allow-Origin': '*',
      },
    }
  );
}
