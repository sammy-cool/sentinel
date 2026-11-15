import { NextRequest, NextResponse } from 'next/server';
import { serverStore } from '@/lib/serverStore';
import { getCorsHeaders, handleCorsPreflight, parseJsonRequest } from '@/lib/cors';
import { TeamMember } from '@/types';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const corsHeaders = getCorsHeaders(req);
  const team = await serverStore.getTeamMembers();
  return NextResponse.json({ success: true, data: team }, { headers: corsHeaders });
}

export async function POST(req: NextRequest) {
  const corsHeaders = getCorsHeaders(req);
  try {
    const parsed = await parseJsonRequest<{
      name?: string;
      email?: string;
      role?: TeamMember['role'];
    }>(req);
    if (!parsed.ok) {
      return NextResponse.json(
        { success: false, error: parsed.error },
        { status: 400, headers: corsHeaders }
      );
    }
    const { name, email, role = 'Developer' } = parsed.data;
    if (!name || !email) {
      return NextResponse.json(
        { success: false, error: 'Name and email are required' },
        { status: 400, headers: corsHeaders }
      );
    }
    const member = await serverStore.addTeamMember({ name, email, role });
    return NextResponse.json({ success: true, data: member }, { headers: corsHeaders });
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
