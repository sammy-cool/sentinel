import { NextRequest, NextResponse } from 'next/server';
import { serverStore } from '@/lib/serverStore';
import { getCorsHeaders, handleCorsPreflight } from '@/lib/cors';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const corsHeaders = getCorsHeaders(req);
  try {
    let retentionDays = 30;
    try {
      const body = await req.json();
      if (body.retentionDays) retentionDays = Number(body.retentionDays);
    } catch (_) {}

    const result = serverStore.pruneOldData(retentionDays);
    return NextResponse.json(
      {
        success: true,
        data: {
          retentionDays,
          ...result,
          prunedAt: new Date().toISOString(),
        },
      },
      { headers: corsHeaders }
    );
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
