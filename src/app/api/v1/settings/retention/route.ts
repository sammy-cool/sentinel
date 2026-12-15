import { requireOperator } from '@/lib/operator';
import { db } from '@/lib/db';
import { NextRequest, NextResponse } from 'next/server';
import { serverStore } from '@/lib/serverStore';
import { getCorsHeaders, handleCorsPreflight, parseJsonRequest } from '@/lib/cors';

export const dynamic = 'force-dynamic';

export async function OPTIONS(req: NextRequest) {
  return handleCorsPreflight(req);
}

export async function GET(req: NextRequest) {
  const denied = requireOperator(req);
  if (denied) return denied;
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
  } catch {
    return NextResponse.json(
      { success: false, error: 'Retention settings unavailable' },
      { status: 500, headers: cors }
    );
  }
}

export async function POST(req: NextRequest) {
  const denied = requireOperator(req);
  if (denied) return denied;
  const cors = getCorsHeaders(req);
  try {
    const parsed = await parseJsonRequest<Record<string, any>>(req);
    if (!parsed.ok) {
      return NextResponse.json(
        { success: false, error: parsed.error },
        { status: 400, headers: cors }
      );
    }
    const tables = {
      retentionLogs: 'telemetry_logs',
      retentionTraces: 'telemetry_spans',
      retentionMetrics: 'telemetry_vitals',
    };
    const changes = Object.entries(tables)
      .filter(([field]) => parsed.data?.[field] !== undefined)
      .map(([field, table]) => ({
        days: parsed.data[field],
        table,
      }));
    if (
      !changes.length ||
      changes.some(
        ({ days }) =>
          !['number', 'string'].includes(typeof days) ||
          !/^[1-9]\d*$/.test(String(days)) ||
          !Number.isSafeInteger(Number(days))
      )
    ) {
      return NextResponse.json(
        { success: false, error: 'Provide positive whole numbers of days.' },
        { status: 400, headers: cors }
      );
    }
    await db.batch(
      changes.map(({ days, table }) => ({
        sql: 'UPDATE retention_policies SET retention_days = ? WHERE table_name = ?',
        args: [Number(days), table],
      }))
    );

    const updated = await serverStore.getRetentionPolicies();

    return NextResponse.json(
      {
        success: true,
        data: updated,
      },
      { headers: cors }
    );
  } catch {
    return NextResponse.json(
      { success: false, error: 'Retention settings unavailable' },
      { status: 500, headers: cors }
    );
  }
}
