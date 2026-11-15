import { NextRequest, NextResponse } from 'next/server';
import { serverStore } from '@/lib/serverStore';
import { getCorsHeaders, handleCorsPreflight, parseJsonRequest } from '@/lib/cors';

export const dynamic = 'force-dynamic';

export async function OPTIONS(req: NextRequest) {
  return handleCorsPreflight(req);
}

export async function GET(req: NextRequest) {
  const cors = getCorsHeaders(req);
  try {
    const policies = await serverStore.getRetentionPolicies();
    return NextResponse.json(
      {
        success: true,
        data: policies,
      },
      { headers: cors }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message },
      { status: 500, headers: cors }
    );
  }
}

export async function POST(req: NextRequest) {
  const cors = getCorsHeaders(req);
  try {
    const parsed = await parseJsonRequest<Record<string, any>>(req);
    if (!parsed.ok) {
      return NextResponse.json(
        { success: false, error: parsed.error },
        { status: 400, headers: cors }
      );
    }
    const body = parsed.data;
    const { retentionMetrics, retentionLogs, retentionTraces } = body;

    if (retentionLogs !== undefined) {
      await serverStore.updateRetentionPolicy('telemetry_logs', parseInt(retentionLogs, 10));
    }
    if (retentionTraces !== undefined) {
      await serverStore.updateRetentionPolicy('telemetry_spans', parseInt(retentionTraces, 10));
    }
    if (retentionMetrics !== undefined) {
      await serverStore.updateRetentionPolicy('telemetry_vitals', parseInt(retentionMetrics, 10));
    }

    const updated = await serverStore.getRetentionPolicies();

    return NextResponse.json(
      {
        success: true,
        data: updated,
      },
      { headers: cors }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message },
      { status: 500, headers: cors }
    );
  }
}
