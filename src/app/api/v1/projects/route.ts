import { NextRequest, NextResponse } from 'next/server';
import { serverStore } from '@/lib/serverStore';
import { getCorsHeaders, handleCorsPreflight, parseJsonRequest } from '@/lib/cors';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const corsHeaders = getCorsHeaders(req);
  const projects = await serverStore.getProjects();
  return NextResponse.json({ success: true, data: projects }, { headers: corsHeaders });
}

export async function POST(req: NextRequest) {
  const corsHeaders = getCorsHeaders(req);

  try {
    const parsed = await parseJsonRequest<Record<string, any>>(req);
    if (!parsed.ok) {
      return NextResponse.json(
        { success: false, error: parsed.error },
        { status: 400, headers: corsHeaders }
      );
    }
    const body = parsed.data;
    const {
      id,
      name,
      platform = 'nextjs',
      environment = 'production',
      ingestionKey,
      rotationSchedule = 'none',
      autoRotate = false,
    } = body;

    if (!name || !name.trim()) {
      return NextResponse.json(
        { success: false, error: 'Project name is required' },
        { status: 400, headers: corsHeaders }
      );
    }

    const project = await serverStore.addProject({
      id,
      name: name.trim(),
      platform,
      environment,
      ingestionKey,
      rotationSchedule,
      autoRotate,
    });

    return NextResponse.json({ success: true, data: project }, { headers: corsHeaders });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || 'Failed to create project' },
      { status: 500, headers: corsHeaders }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const corsHeaders = getCorsHeaders(req);
  try {
    const parsed = await parseJsonRequest<{
      id?: string;
      action?: 'rotate-key' | 'update-rotation-policy' | 'check-rotations' | 'toggle-pause';
      rotationSchedule?: 'none' | 'daily' | 'weekly' | 'monthly' | '90days';
      autoRotate?: boolean;
      retainSecondary?: boolean;
    }>(req);
    if (!parsed.ok) {
      return NextResponse.json(
        { success: false, error: parsed.error },
        { status: 400, headers: corsHeaders }
      );
    }
    const { id, action, rotationSchedule, autoRotate, retainSecondary } = parsed.data;

    // Background or on-demand automated rotation evaluation
    if (action === 'check-rotations') {
      const rotated = await serverStore.checkAndRotateDueKeys();
      return NextResponse.json(
        { success: true, count: rotated.length, data: rotated },
        { headers: corsHeaders }
      );
    }

    if (!id) {
      return NextResponse.json(
        { success: false, error: 'Project ID is required' },
        { status: 400, headers: corsHeaders }
      );
    }

    // Explicit Key Rotation Action
    if (action === 'rotate-key') {
      const result = await serverStore.rotateProjectKey(id, { retainSecondary });
      if (!result) {
        return NextResponse.json(
          { success: false, error: 'Project not found' },
          { status: 404, headers: corsHeaders }
        );
      }
      return NextResponse.json(
        {
          success: true,
          message: 'Ingestion key successfully rotated with secondary grace period active',
          data: result,
        },
        { headers: corsHeaders }
      );
    }

    // Update Automated Rotation Policy Schedule
    if (action === 'update-rotation-policy') {
      if (!rotationSchedule) {
        return NextResponse.json(
          { success: false, error: 'rotationSchedule is required' },
          { status: 400, headers: corsHeaders }
        );
      }
      const updated = await serverStore.updateProjectRotationPolicy(id, {
        rotationSchedule,
        autoRotate: autoRotate ?? true,
      });
      if (!updated) {
        return NextResponse.json(
          { success: false, error: 'Project not found or policy unchanged' },
          { status: 404, headers: corsHeaders }
        );
      }
      return NextResponse.json(
        {
          success: true,
          message: `Rotation policy updated to ${rotationSchedule}`,
          data: { id, rotationSchedule, autoRotate: autoRotate ?? true },
        },
        { headers: corsHeaders }
      );
    }

    // Toggle Pause / Resume
    if (action === 'toggle-pause' || !action) {
      const result = await serverStore.toggleProjectPause(id);
      if (!result) {
        return NextResponse.json(
          { success: false, error: 'Project not found' },
          { status: 404, headers: corsHeaders }
        );
      }
      return NextResponse.json({ success: true, data: result }, { headers: corsHeaders });
    }

    return NextResponse.json(
      { success: false, error: `Invalid project action: ${action}` },
      { status: 400, headers: corsHeaders }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message },
      { status: 500, headers: corsHeaders }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const corsHeaders = getCorsHeaders(req);
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    if (!id) {
      return NextResponse.json(
        { success: false, error: 'Project ID is required' },
        { status: 400, headers: corsHeaders }
      );
    }
    const deleted = await serverStore.deleteProject(id);
    return NextResponse.json({ success: deleted }, { headers: corsHeaders });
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
