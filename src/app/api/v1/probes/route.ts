import { NextRequest, NextResponse } from 'next/server';
import { serverStore } from '@/lib/serverStore';
import { getCorsHeaders, handleCorsPreflight } from '@/lib/cors';

export const dynamic = 'force-dynamic';

export async function OPTIONS(req: NextRequest) {
  return handleCorsPreflight(req);
}

export async function GET(req: NextRequest) {
  const cors = getCorsHeaders(req);
  try {
    const { searchParams } = new URL(req.url);
    const projectId = searchParams.get('projectId') || undefined;
    const probes = serverStore.getSyntheticProbes(projectId);
    return NextResponse.json({ success: true, data: probes }, { headers: cors });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message },
      { status: 500, headers: cors }
    );
  }
}

export async function POST(req: NextRequest) {
  const cors = getCorsHeaders(req);
  try {
    const body = await req.json();
    const { name, url, city, region, intervalSeconds, projectId } = body;

    if (!name || !url) {
      return NextResponse.json(
        { success: false, error: 'Missing required probe parameters: name, url' },
        { status: 400, headers: cors }
      );
    }

    const probe = serverStore.createSyntheticProbe({
      name,
      url,
      city: city || 'Edge Synthetic Node',
      region: region || 'Global Egress',
      intervalSeconds: intervalSeconds || 30,
      projectId,
    });

    return NextResponse.json({ success: true, data: probe }, { status: 201, headers: cors });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message },
      { status: 500, headers: cors }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const cors = getCorsHeaders(req);
  try {
    const { searchParams } = new URL(req.url);
    let id = searchParams.get('id');
    if (!id) {
      const body = await req.json().catch(() => ({}));
      id = body.id;
    }

    if (!id) {
      return NextResponse.json(
        { success: false, error: 'Missing probe id for deletion' },
        { status: 400, headers: cors }
      );
    }

    const deleted = serverStore.deleteSyntheticProbe(id);
    return NextResponse.json({ success: deleted, id }, { headers: cors });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message },
      { status: 500, headers: cors }
    );
  }
}
