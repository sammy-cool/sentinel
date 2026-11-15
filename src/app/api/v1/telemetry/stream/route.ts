import { NextRequest, NextResponse } from 'next/server';
import { serverStore } from '@/lib/serverStore';
import { getCorsHeaders, handleCorsPreflight } from '@/lib/cors';

export const dynamic = 'force-dynamic';

export async function OPTIONS(req: NextRequest) {
  return handleCorsPreflight(req);
}

export async function GET(req: NextRequest) {
  const corsHeaders = getCorsHeaders(req);
  try {
    const { searchParams } = new URL(req.url);
    const rawLimit = parseInt(searchParams.get('limit') || '200', 10);
    const limit = isNaN(rawLimit) ? 200 : rawLimit;
    const projectId = searchParams.get('projectId') || undefined;
    const service = searchParams.get('service') || undefined;

    const logs = serverStore.getLogs(limit, projectId, service);
    const errors = serverStore.getErrors(projectId);
    const stats = serverStore.getStats();
    const servers = serverStore.getServerNodes();
    const vitals = serverStore.getWebVitals(projectId);
    const traces = serverStore.getTraces(10, projectId);
    const projects = serverStore.getProjects();
    const incidents = serverStore.getIncidents(projectId);
    const alertRules = serverStore.getAlertRules(projectId);
    const team = serverStore.getTeamMembers();
    const probes = serverStore.getSyntheticProbes(projectId);
    const auditLogs = serverStore.getAuditLogs(30);
    const metrics = serverStore.getHourlyMetrics(projectId);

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
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || 'Failed to stream telemetry' },
      { status: 500, headers: corsHeaders }
    );
  }
}
