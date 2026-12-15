import { requireOperator } from '@/lib/operator';
import { NextRequest, NextResponse } from 'next/server';
import { serverStore } from '@/lib/serverStore';
import { getCorsHeaders, handleCorsPreflight } from '@/lib/cors';

export const dynamic = 'force-dynamic';

export async function OPTIONS(req: NextRequest) {
  return handleCorsPreflight(req);
}

export async function GET(req: NextRequest) {
  const denied = requireOperator(req);
  if (denied) return denied;
  const corsHeaders = getCorsHeaders(req);
  try {
    const { searchParams } = new URL(req.url);
    const rawLimit = Number.parseInt(searchParams.get('limit') || '200', 10);
    const limit = Number.isNaN(rawLimit) ? 200 : Math.min(200, Math.max(1, rawLimit));
    const projectId = searchParams.get('projectId') || undefined;
    const service = searchParams.get('service') || undefined;

    const [
      logs,
      errors,
      stats,
      servers,
      vitals,
      traces,
      projects,
      incidents,
      alertRules,
      team,
      probes,
      auditLogs,
      metrics,
    ] = await Promise.all([
      serverStore.getLogs(limit, projectId, service),
      serverStore.getErrors(projectId),
      serverStore.getStats(),
      serverStore.getServerNodes(),
      serverStore.getWebVitals(projectId),
      serverStore.getTraces(10, projectId),
      serverStore.getProjects(),
      serverStore.getIncidents(projectId),
      serverStore.getAlertRules(projectId),
      serverStore.getTeamMembers(),
      serverStore.getSyntheticProbes(projectId),
      serverStore.getAuditLogs(30),
      serverStore.getHourlyMetrics(projectId),
    ]);

    return NextResponse.json(
      {
        success: true,
        data: {
          logs,
          errors,
          servers,
          vitals,
          traces,
          projects,
          incidents,
          alertRules,
          team,
          probes,
          auditLogs,
          metrics,
          totalEvents: stats.totalLogs,
          openErrorsCount: stats.totalErrors,
        },
      },
      {
        headers: {
          ...corsHeaders,
          'Cache-Control': 'no-store, max-age=0',
        },
      }
    );
  } catch {
    return NextResponse.json(
      { success: false, error: 'Failed to stream telemetry' },
      { status: 500, headers: corsHeaders }
    );
  }
}
