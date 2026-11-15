import { NextRequest, NextResponse } from 'next/server';
import { serverStore } from '@/lib/serverStore';
import { getCorsHeaders, handleCorsPreflight, parseJsonRequest } from '@/lib/cors';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const corsHeaders = getCorsHeaders(req);
  try {
    let retentionDays = 30;
    const parsed = await parseJsonRequest<{ retentionDays?: number }>(req);
    if (!parsed.ok) {
      return NextResponse.json(
        { success: false, error: parsed.error },
        { status: 400, headers: corsHeaders }
      );
    }
    if (parsed.data.retentionDays) {
      retentionDays = Number(parsed.data.retentionDays);
    }

    const result = await serverStore.pruneOldData(retentionDays);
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
