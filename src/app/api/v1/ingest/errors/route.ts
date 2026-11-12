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

    const { projectId, type = 'Error', message, stack, file = 'unknown', line = 1, col = 1, service = 'browser-client' } = body;

    if (!projectId || !message) {
      return NextResponse.json(
        { success: false, error: 'Missing required fields: projectId, message' },
        { status: 400, headers: corsHeaders }
      );
    }

    if (!serverStore.validateKey(projectId, authHeader)) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized: Invalid ingestion key' },
        { status: 401, headers: corsHeaders }
      );
    }

    const errorEvent = serverStore.addError({
      projectId,
      type,
      message,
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
      { headers: corsHeaders }
    );
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Internal Error Processing' },
      { status: 500, headers: corsHeaders }
    );
  }
}

export async function OPTIONS(req: NextRequest) {
  return handleCorsPreflight(req);
}
