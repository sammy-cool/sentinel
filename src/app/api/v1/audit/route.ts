import { requireOperator, sharedOperatorActor } from '@/lib/operator';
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

function boundedText(value: unknown, maxLength: number): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= maxLength;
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
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return NextResponse.json(
        { success: false, error: 'Expected a JSON object' },
        { status: 400, headers: cors }
      );
    }
    const { action, targetType, targetId, details, projectId } = body;
    if (
      !boundedText(action, 80) ||
      !boundedText(targetType, 80) ||
      !boundedText(targetId, 256) ||
      !boundedText(details, 4096) ||
      (projectId !== undefined && !boundedText(projectId, 256))
    ) {
      return NextResponse.json(
        { success: false, error: 'Missing or invalid audit log parameters' },
        { status: 400, headers: cors }
      );
    }
    // Browser-reported actions are not evidence that a server mutation occurred.
    // Ignore client actor fields and forwarded addresses; neither is an authenticated identity.
    const entry = await serverStore.recordAuditLog(
      {
        projectId,
        actorName: sharedOperatorActor.name,
        actorEmail: sharedOperatorActor.email,
        actorRole: sharedOperatorActor.role,
        action: 'operator:reported:' + action,
        targetType,
        targetId,
        details,
      },
      true
    );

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
