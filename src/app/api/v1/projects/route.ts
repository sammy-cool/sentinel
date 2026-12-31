import { requireOperator, sharedOperatorActor } from '@/lib/operator';
import { NextRequest, NextResponse } from 'next/server';
import { serverStore } from '@/lib/serverStore';
import { getCorsHeaders, handleCorsPreflight, parseJsonRequest } from '@/lib/cors';

export const dynamic = 'force-dynamic';

const schedules = ['none', 'daily', 'weekly', 'monthly', '90days'] as const;
type RotationSchedule = (typeof schedules)[number];
function isRotationSchedule(value: unknown): value is RotationSchedule {
  return schedules.some((schedule) => schedule === value);
}

export async function GET(req: NextRequest) {
  const denied = requireOperator(req);
  if (denied) return denied;
  const corsHeaders = getCorsHeaders(req);
  const projects = await serverStore.getProjects();
  return NextResponse.json({ success: true, data: projects }, { headers: corsHeaders });
}

export async function POST(req: NextRequest) {
  const denied = requireOperator(req);
  if (denied) return denied;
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

    if (typeof name !== 'string' || !name.trim()) {
      return NextResponse.json(
        { success: false, error: 'Project name is required' },
        { status: 400, headers: corsHeaders }
      );
    }

    if (!isRotationSchedule(rotationSchedule) || typeof autoRotate !== 'boolean') {
      return NextResponse.json(
        { success: false, error: 'Invalid rotation policy' },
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
  } catch {
    return NextResponse.json(
      { success: false, error: 'Failed to create project' },
      { status: 500, headers: corsHeaders }
    );
  }
}

async function updatePolicy(
  id: string,
  rotationSchedule: unknown,
  autoRotate = true,
  corsHeaders: Record<string, string>
) {
  if (!isRotationSchedule(rotationSchedule) || typeof autoRotate !== 'boolean') {
    return NextResponse.json(
      { success: false, error: 'rotationSchedule is required' },
      { status: 400, headers: corsHeaders }
    );
  }
  const updated = await serverStore.updateProjectRotationPolicy(id, {
    rotationSchedule,
    autoRotate,
    actor: sharedOperatorActor,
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
      data: { id, rotationSchedule, autoRotate },
    },
    { headers: corsHeaders }
  );
}
export async function PATCH(req: NextRequest) {
  const denied = requireOperator(req);
  if (denied) return denied;
  const corsHeaders = getCorsHeaders(req);
  try {
    const parsed = await parseJsonRequest<{
      id?: string;
      action?: 'rotate-key' | 'update-rotation-policy' | 'check-rotations' | 'toggle-pause';
      rotationSchedule?: RotationSchedule;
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
      const rotated = await serverStore.checkAndRotateDueKeys(sharedOperatorActor);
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
      const result = await serverStore.rotateProjectKey(id, {
        retainSecondary,
        actor: sharedOperatorActor,
      });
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
      return await updatePolicy(id, rotationSchedule, autoRotate, corsHeaders);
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
  } catch {
    return NextResponse.json(
      { success: false, error: 'Unable to complete the request' },
      { status: 500, headers: corsHeaders }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const denied = requireOperator(req);
  if (denied) return denied;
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
