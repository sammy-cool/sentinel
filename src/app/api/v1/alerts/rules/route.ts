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
  const rules = await serverStore.getAlertRules(projectId);
  return NextResponse.json({ success: true, data: rules }, { headers: corsHeaders });
}

function isValidThreshold(value: unknown): boolean {
  if (typeof value === 'number') return Number.isFinite(value);
  return typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value));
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
      name,
      metricTarget,
      condition,
      threshold,
      durationWindow,
      severity,
      channels,
      projectId,
    } = body;

    if (!name || !metricTarget || !isValidThreshold(threshold)) {
      return NextResponse.json(
        {
          success: false,
          error: 'Missing required rule parameters: name, metricTarget, threshold',
        },
        { status: 400, headers: corsHeaders }
      );
    }

    const rule = await serverStore.createAlertRule({
      projectId,
      name,
      metricTarget,
      condition: condition || 'greater_than',
      threshold: Number(threshold),
      durationWindow: durationWindow || '5m',
      severity: severity || 'warning',
      channels: channels || ['slack', 'webhook'],
    });

    return NextResponse.json({ success: true, data: rule }, { status: 201, headers: corsHeaders });
  } catch (error) {
    if (error instanceof Error && error.message.includes('Operational project does not exist')) {
      return NextResponse.json(
        { success: false, error: 'Select an existing project' },
        { status: 409, headers: corsHeaders }
      );
    }
    return NextResponse.json(
      { success: false, error: 'Unable to complete the request' },
      { status: 500, headers: corsHeaders }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const denied = requireOperator(req);
  if (denied) return denied;
  const corsHeaders = getCorsHeaders(req);
  try {
    const parsed = await parseJsonRequest<{ id?: string }>(req);
    if (!parsed.ok) {
      return NextResponse.json(
        { success: false, error: parsed.error },
        { status: 400, headers: corsHeaders }
      );
    }
    const { id } = parsed.data;
    if (!id) {
      return NextResponse.json(
        { success: false, error: 'Missing alert rule id' },
        { status: 400, headers: corsHeaders }
      );
    }
    const enabled = await serverStore.toggleAlertRule(id);
    return NextResponse.json({ success: true, data: { id, enabled } }, { headers: corsHeaders });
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
    let id = searchParams.get('id');
    if (!id) {
      const parsed = await parseJsonRequest<{ id?: string }>(req);
      if (parsed.ok && parsed.data.id) {
        id = parsed.data.id;
      }
    }

    if (!id) {
      return NextResponse.json(
        { success: false, error: 'Missing alert rule id for deletion' },
        { status: 400, headers: corsHeaders }
      );
    }

    const deleted = await serverStore.deleteAlertRule(id);
    return NextResponse.json({ success: deleted, id }, { headers: corsHeaders });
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
