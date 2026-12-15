import { requireOperator } from '@/lib/operator';
import { NextRequest, NextResponse } from 'next/server';
import { serverStore } from '@/lib/serverStore';
import { getCorsHeaders, handleCorsPreflight, parseJsonRequest } from '@/lib/cors';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const denied = requireOperator(req);
  if (denied) return denied;
  const corsHeaders = getCorsHeaders(req);
  const { searchParams } = new URL(req.url);
  const projectId = searchParams.get('projectId') || undefined;
  const incidents = await serverStore.getIncidents(projectId);
  return NextResponse.json({ success: true, data: incidents }, { headers: corsHeaders });
}

export async function PATCH(req: NextRequest) {
  const denied = requireOperator(req);
  if (denied) return denied;
  const corsHeaders = getCorsHeaders(req);
  try {
    const parsed = await parseJsonRequest<{
      id?: string;
      status?: 'open' | 'resolved' | 'acknowledged' | 'mitigated';
    }>(req);
    if (!parsed.ok) {
      return NextResponse.json(
        { success: false, error: parsed.error },
        { status: 400, headers: corsHeaders }
      );
    }
    const { id, status } = parsed.data;
    if (
      typeof id !== 'string' ||
      !id.trim() ||
      !status ||
      !['open', 'resolved', 'acknowledged', 'mitigated'].includes(status)
    ) {
      return NextResponse.json(
        { success: false, error: 'Missing incident id or status' },
        { status: 400, headers: corsHeaders }
      );
    }
    const updated = await serverStore.updateIncidentStatus(id, status);
    return NextResponse.json({ success: updated }, { headers: corsHeaders });
  } catch {
    return NextResponse.json(
      { success: false, error: 'Unable to complete the request' },
      { status: 500, headers: corsHeaders }
    );
  }
}

export async function OPTIONS(req: NextRequest) {
  return handleCorsPreflight(req);
}
