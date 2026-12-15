import { requireOperator } from '@/lib/operator';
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
    const { searchParams } = new URL(req.url);
    const limit = Math.min(200, Math.max(10, parseInt(searchParams.get('limit') || '50', 10)));
    const logs = await serverStore.getAuditLogs(limit);

    return NextResponse.json(
      {
        success: true,
        count: logs.length,
        data: logs,
      },
      { headers: cors }
    );
  } catch {
    return NextResponse.json(
      { success: false, error: 'Unable to complete the request' },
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
    const body = parsed.data;
    const { actorName, actorEmail, actorRole, action, targetType, targetId, details, projectId } =
      body;

    if (!actorName || !action || !targetType || !targetId || !details) {
      return NextResponse.json(
        { success: false, error: 'Missing required audit log parameters' },
        { status: 400, headers: cors }
      );
    }

    const clientIp = req.headers.get('x-forwarded-for') || '127.0.0.1';

    const entry = await serverStore.recordAuditLog({
      projectId,
      actorName,
      actorEmail: actorEmail || 'system@sentinel.dev',
      actorRole: actorRole || 'Admin',
      action,
      targetType,
      targetId,
      details,
      ipAddress: clientIp,
    });

    return NextResponse.json(
      {
        success: true,
        data: entry,
      },
      { status: 201, headers: cors }
    );
  } catch {
    return NextResponse.json(
      { success: false, error: 'Unable to complete the request' },
      { status: 500, headers: cors }
    );
  }
}
