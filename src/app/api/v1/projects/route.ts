import { NextRequest, NextResponse } from 'next/server';
import { serverStore } from '@/lib/serverStore';
import { getCorsHeaders, handleCorsPreflight } from '@/lib/cors';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const corsHeaders = getCorsHeaders(req);
  const projects = serverStore.getProjects();
  return NextResponse.json({ success: true, data: projects }, { headers: corsHeaders });
}

export async function POST(req: NextRequest) {
  const corsHeaders = getCorsHeaders(req);

  try {
    const body = await req.json();
    const { name, platform = 'nextjs', environment = 'production' } = body;

    if (!name || !name.trim()) {
      return NextResponse.json(
        { success: false, error: 'Project name is required' },
        { status: 400, headers: corsHeaders }
      );
    }

    const project = serverStore.addProject({
      name: name.trim(),
      platform,
      environment,
    });

    return NextResponse.json({ success: true, data: project }, { headers: corsHeaders });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || 'Failed to create project' },
      { status: 500, headers: corsHeaders }
    );
  }
}

export async function OPTIONS(req: NextRequest) {
  return handleCorsPreflight(req);
}
