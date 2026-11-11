import { NextRequest, NextResponse } from 'next/server';
import { serverStore } from '@/lib/serverStore';

export async function POST(req: NextRequest) {
  try {
    const authHeader = req.headers.get('authorization');
    const body = await req.json();

    const { projectId, service, message, level = 'INFO', attributes = {}, event } = body;

    if (!projectId) {
      return NextResponse.json(
        { success: false, error: 'Missing required field: projectId' },
        { status: 400 }
      );
    }

    // Authenticate Key
    if (!serverStore.validateKey(projectId, authHeader)) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized: Invalid or missing project ingestion key' },
        { status: 401 }
      );
    }

    const logEntry = serverStore.addLog({
      projectId,
      level: (level.toUpperCase() as any) || 'INFO',
      service: service || 'external-app',
      message: message || `Custom event: ${event || 'unnamed'}`,
      attributes: {
        ...attributes,
        clientIp: req.headers.get('x-forwarded-for') || '127.0.0.1',
        userAgent: req.headers.get('user-agent') || 'unknown',
      },
    });

    return NextResponse.json(
      {
        success: true,
        data: {
          eventId: logEntry.id,
          traceId: logEntry.traceId,
          timestamp: logEntry.timestamp,
        },
      },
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
      { success: false, error: error.message || 'Internal Ingestion Error' },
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
