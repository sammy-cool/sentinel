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
    const probes = await serverStore.getSyntheticProbes(projectId);
    return NextResponse.json({ success: true, data: probes }, { headers: cors });
  } catch {
    return NextResponse.json(
      { success: false, error: 'Unable to complete the request' },
      { status: 500, headers: cors }
    );
  }
}

export async function POST(req: NextRequest) {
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
    const { name, url, city, region, intervalSeconds, projectId } = body;

    if (!name || !url) {
      return NextResponse.json(
        { success: false, error: 'Missing required probe parameters: name, url' },
        { status: 400, headers: cors }
      );
    }

    const probe = await serverStore.createSyntheticProbe({
      name,
      url,
      city: city || 'Edge Synthetic Node',
      region: region || 'Global Egress',
      intervalSeconds: intervalSeconds || 30,
      projectId,
    });

    return NextResponse.json({ success: true, data: probe }, { status: 201, headers: cors });
  } catch (error) {
    if (error instanceof Error && error.message.includes('Operational project does not exist')) {
      return NextResponse.json(
        { success: false, error: 'Select an existing project' },
        { status: 409, headers: cors }
      );
    }
    return NextResponse.json(
      { success: false, error: 'Unable to complete the request' },
      { status: 500, headers: cors }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const denied = requireOperator(req);
  if (denied) return denied;
  const cors = getCorsHeaders(req);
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
        { success: false, error: 'Missing probe id for deletion' },
        { status: 400, headers: cors }
      );
    }

    const deleted = await serverStore.deleteSyntheticProbe(id);
    return NextResponse.json({ success: deleted, id }, { headers: cors });
  } catch {
    return NextResponse.json(
      { success: false, error: 'Unable to complete the request' },
      { status: 500, headers: cors }
    );
  }
}
