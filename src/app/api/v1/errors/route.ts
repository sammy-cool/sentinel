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
    const projectId = searchParams.get('projectId') || undefined;
    const errors = await serverStore.getErrors(projectId);

    return NextResponse.json(
      {
        success: true,
        count: errors.length,
        data: errors,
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

export async function PATCH(req: NextRequest) {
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
    const { id, status } = body;

    if (
      typeof id !== 'string' ||
      !id.trim() ||
      !['open', 'investigating', 'resolved', 'ignored'].includes(status)
    ) {
      return NextResponse.json(
        { success: false, error: 'Missing required fields: id, status' },
        { status: 400, headers: cors }
      );
    }

    const updated = await serverStore.updateErrorStatus(id, status);
    if (!updated) {
      return NextResponse.json(
        { success: false, error: 'Error event not found or update failed' },
        { status: 404, headers: cors }
      );
    }

    return NextResponse.json(
      {
        success: true,
        data: { id, status },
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
