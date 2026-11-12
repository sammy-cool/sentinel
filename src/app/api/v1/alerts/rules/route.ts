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

export async function POST(req: NextRequest) {
  const corsHeaders = getCorsHeaders(req);
  try {
    const body = await req.json();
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

    if (!name || !metricTarget || !threshold) {
      return NextResponse.json(
        {
          success: false,
          error: 'Missing required rule parameters: name, metricTarget, threshold',
        },
        { status: 400, headers: corsHeaders }
      );
    }

    const rule = serverStore.createAlertRule({
      projectId,
      name,
      metricTarget,
      condition: condition || 'greater_than',
      threshold: parseFloat(threshold),
      durationWindow: durationWindow || '5m',
      severity: severity || 'warning',
      channels: channels || ['slack', 'webhook'],
    });

    return NextResponse.json({ success: true, data: rule }, { status: 201, headers: corsHeaders });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message },
      { status: 500, headers: corsHeaders }
    );
  }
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

export async function DELETE(req: NextRequest) {
  const corsHeaders = getCorsHeaders(req);
  try {
    const { searchParams } = new URL(req.url);
    let id = searchParams.get('id');
    if (!id) {
      const body = await req.json().catch(() => ({}));
      id = body.id;
    }

    if (!id) {
      return NextResponse.json(
        { success: false, error: 'Missing alert rule id for deletion' },
        { status: 400, headers: corsHeaders }
      );
    }

    const deleted = serverStore.deleteAlertRule(id);
    return NextResponse.json({ success: deleted, id }, { headers: corsHeaders });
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
