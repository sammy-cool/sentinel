import { NextRequest, NextResponse } from 'next/server';
import { serverStore } from '@/lib/serverStore';

export async function POST(req: NextRequest) {
  try {
    const authHeader = req.headers.get('authorization');
    const body = await req.json();

    const { projectId, name, value, service = 'browser-client' } = body;

    if (!projectId || !name || value === undefined) {
      return NextResponse.json(
        { success: false, error: 'Missing required fields: projectId, name, value' },
        { status: 400 }
      );
    }

    if (!serverStore.validateKey(projectId, authHeader)) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized: Invalid ingestion key' },
        { status: 401 }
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
      {
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'POST, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type, Authorization',
        },
      }
    );
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Internal Vitals Error' },
      { status: 500 }
    );
  }
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 200,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    },
  });
}
