import { NextRequest, NextResponse } from 'next/server';
import { serverStore } from '@/lib/serverStore';

export async function POST(req: NextRequest) {
  try {
    const authHeader = req.headers.get('authorization');
    const body = await req.json();

    const { projectId, type = 'Error', message, stack, file, line, col, service = 'browser-client' } = body;

    if (!projectId) {
      return NextResponse.json(
        { success: false, error: 'Missing required field: projectId' },
        { status: 400 }
      );
    }

    if (!serverStore.validateKey(projectId, authHeader)) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized: Invalid ingestion key' },
        { status: 401 }
      );
    }

    // Record error in store
    const errorEvent = serverStore.addError({
      projectId,
      type,
      message: message || 'Unknown error occurred',
      stack,
      file,
      line: Number(line) || 1,
      col: Number(col) || 1,
      service,
    });

    // Also record structured error log entry
    serverStore.addLog({
      projectId,
      level: 'ERROR',
      service,
      message: `${type}: ${message} at ${file}:${line}`,
      attributes: {
        errorId: errorEvent.id,
        occurrences: errorEvent.occurrences,
      },
    });

    return NextResponse.json(
      {
        success: true,
        data: {
          errorId: errorEvent.id,
          status: errorEvent.status,
          occurrences: errorEvent.occurrences,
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
      { success: false, error: error.message || 'Internal Error Processing' },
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
