import { NextRequest, NextResponse } from 'next/server';
import { serverStore } from '@/lib/serverStore';
import { getCorsHeaders, handleCorsPreflight, parseJsonRequest } from '@/lib/cors';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const corsHeaders = getCorsHeaders(req);
  const { searchParams } = new URL(req.url);
  const projectId = searchParams.get('projectId') || undefined;
  const incidents = await serverStore.getIncidents(projectId);
  return NextResponse.json({ success: true, data: incidents }, { headers: corsHeaders });
}

export async function PATCH(req: NextRequest) {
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
    if (!id || !status) {
      return NextResponse.json(
        { success: false, error: 'Missing incident id or status' },
        { status: 400, headers: corsHeaders }
      );
    }
    const updated = await serverStore.updateIncidentStatus(id, status);
    return NextResponse.json({ success: updated }, { headers: corsHeaders });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message },
      { status: 500, headers: corsHeaders }
    );
  }
}

export async function OPTIONS(req: NextRequest) {
  return handleCorsPreflight(req);
}
