import { NextRequest, NextResponse } from 'next/server';
import { serverStore } from '@/lib/serverStore';
import { getCorsHeaders, handleCorsPreflight } from '@/lib/cors';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const corsHeaders = getCorsHeaders(req);
  const { searchParams } = new URL(req.url);
  const projectId = searchParams.get('projectId') || undefined;
  const rules = serverStore.getAlertRules(projectId);
  return NextResponse.json({ success: true, data: rules }, { headers: corsHeaders });
}

export async function PATCH(req: NextRequest) {
  const corsHeaders = getCorsHeaders(req);
  try {
    const { id } = await req.json();
    if (!id) {
      return NextResponse.json(
        { success: false, error: 'Missing alert rule id' },
        { status: 400, headers: corsHeaders }
      );
    }
    const enabled = serverStore.toggleAlertRule(id);
    return NextResponse.json({ success: true, data: { id, enabled } }, { headers: corsHeaders });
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
