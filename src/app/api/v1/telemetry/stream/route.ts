import { NextRequest, NextResponse } from 'next/server';
import { serverStore } from '@/lib/serverStore';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const limit = parseInt(searchParams.get('limit') || '200', 10);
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
