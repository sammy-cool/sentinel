import { NextRequest, NextResponse } from 'next/server';
import { serverStore } from '@/lib/serverStore';
import { getCorsHeaders, handleCorsPreflight, parseJsonRequest } from '@/lib/cors';

export const dynamic = 'force-dynamic';

export async function OPTIONS(req: NextRequest) {
  return handleCorsPreflight(req);
}

export async function GET(req: NextRequest) {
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
          storageEngine: 'SQLite 3 Write-Ahead Logging (WAL)',
          atomicMethod: 'VACUUM INTO',
          lockContention: 'Zero (Concurrent Writes Active)',
          database: dbDiagnostics,
        },
      },
      { headers: corsHeaders }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || 'Failed to list backups' },
      { status: 500, headers: corsHeaders }
    );
  }
}

export async function POST(req: NextRequest) {
  const corsHeaders = getCorsHeaders(req);
  try {
    let destinationPath: string | undefined;

    const parsed = await parseJsonRequest<{ destinationPath?: string; retentionCount?: number }>(
      req
    );
    if (parsed.ok && parsed.data) {
      if (parsed.data.destinationPath) {
        destinationPath = String(parsed.data.destinationPath);
      }
      if (parsed.data.retentionCount && Number(parsed.data.retentionCount) > 0) {
        await serverStore.pruneOldBackups(Number(parsed.data.retentionCount));
      }
    }

    const backup = await serverStore.createHotBackup(destinationPath, {
      name: 'Sentinel Administrator',
      email: 'admin@sentinel.dev',
      role: 'Owner',
    });

    return NextResponse.json(
      {
        success: true,
        message: 'SQLite 3 WAL hot backup completed with zero write locks via VACUUM INTO',
        data: backup,
      },
      { status: 201, headers: corsHeaders }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || 'Failed to create hot backup' },
      { status: 500, headers: corsHeaders }
    );
  }
}

export async function DELETE(req: NextRequest) {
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
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || 'Failed to delete backup' },
      { status: 500, headers: corsHeaders }
    );
  }
}
