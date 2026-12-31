import { requireOperator, sharedOperatorActor } from '@/lib/operator';
import { isTursoActive } from '@/lib/db';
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
  const corsHeaders = getCorsHeaders(req);
  try {
    const backups = await serverStore.listHotBackups();
    const dbDiagnostics = await serverStore.getDbDiagnostics();

    return NextResponse.json(
      {
        success: true,
        data: {
          backups,
          count: backups.length,
          storageEngine: dbDiagnostics.engine,
          atomicMethod: isTursoActive() ? 'Provider managed' : 'VACUUM INTO',
          database: dbDiagnostics,
        },
      },
      { headers: corsHeaders }
    );
  } catch {
    return NextResponse.json(
      { success: false, error: 'Failed to list backups' },
      { status: 500, headers: corsHeaders }
    );
  }
}

export async function POST(req: NextRequest) {
  const denied = requireOperator(req);
  if (denied) return denied;
  const corsHeaders = getCorsHeaders(req);
  try {
    if (isTursoActive())
      return NextResponse.json(
        { success: false, error: 'Use your database provider to create remote backups.' },
        { status: 409, headers: corsHeaders }
      );
    type BackupOptions = { destinationPath?: string; retentionCount?: number };
    const parsed =
      req.body === null || req.headers.get('content-length') === '0'
        ? { ok: true, data: {} as BackupOptions }
        : await parseJsonRequest<BackupOptions>(req);
    if (
      !parsed.ok ||
      !parsed.data ||
      typeof parsed.data !== 'object' ||
      Array.isArray(parsed.data) ||
      parsed.data.destinationPath !== undefined
    ) {
      return NextResponse.json(
        { success: false, error: 'Provide a JSON object without a destination path.' },
        { status: 400, headers: corsHeaders }
      );
    }
    const count = parsed.data.retentionCount ?? 10;
    if (!Number.isSafeInteger(count) || count < 1 || count > 10)
      return NextResponse.json(
        { success: false, error: 'Keep between 1 and 10 backups.' },
        { status: 400, headers: corsHeaders }
      );
    const backup = await serverStore.createHotBackup(undefined, sharedOperatorActor);
    if (count < 10) await serverStore.pruneOldBackups(count);

    return NextResponse.json(
      {
        success: true,
        message: 'SQLite snapshot created.',
        data: backup,
      },
      { status: 201, headers: corsHeaders }
    );
  } catch {
    return NextResponse.json(
      { success: false, error: 'Failed to create hot backup' },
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
    const id = searchParams.get('id') || searchParams.get('filename');

    if (!id) {
      return NextResponse.json(
        { success: false, error: 'Backup ID or filename is required' },
        { status: 400, headers: corsHeaders }
      );
    }

    const deleted = await serverStore.deleteHotBackup(id);
    if (!deleted) {
      return NextResponse.json(
        { success: false, error: 'Backup not found or already deleted' },
        { status: 404, headers: corsHeaders }
      );
    }

    return NextResponse.json(
      { success: true, message: 'Backup file deleted successfully' },
      { headers: corsHeaders }
    );
  } catch {
    return NextResponse.json(
      { success: false, error: 'Failed to delete backup' },
      { status: 500, headers: corsHeaders }
    );
  }
}
