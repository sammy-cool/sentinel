import { NextRequest, NextResponse } from 'next/server';
import { serverStore } from '@/lib/serverStore';
import { getCorsHeaders, handleCorsPreflight } from '@/lib/cors';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const corsHeaders = getCorsHeaders(req);

  try {
    const authHeader = req.headers.get('authorization');
    let body: any;
    try {
      body = await req.json();
    } catch (_) {
      const text = await req.text();
      body = text ? JSON.parse(text) : {};
    }

    const { projectId, name, value, service = 'browser-client' } = body;

    if (!projectId || !name || value === undefined) {
      return NextResponse.json(
        { success: false, error: 'Missing required fields: projectId, name, value' },
        { status: 400, headers: corsHeaders }
      );
    }

    if (!serverStore.validateKey(projectId, authHeader)) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized: Invalid ingestion key' },
        { status: 401, headers: corsHeaders }
      );
    }

    serverStore.recordVital(projectId, name, Number(value), service);

    serverStore.addLog({
      projectId,
      level: 'INFO',
      service,
      message: `Web Vital measured: ${name} = ${value}`,
      attributes: {
        metric: name,
        value: Number(value),
      },
    });

    return NextResponse.json(
      { success: true, data: { name, value, recorded: true } },
      { headers: corsHeaders }
    );
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Internal Vitals Error' },
      { status: 500, headers: corsHeaders }
    );
  }
}

export async function OPTIONS(req: NextRequest) {
  return handleCorsPreflight(req);
}
