import { requireOperator } from '@/lib/operator';
import { NextRequest, NextResponse } from 'next/server';
import { serverStore } from '@/lib/serverStore';
import { getCorsHeaders, handleCorsPreflight, parseJsonRequest } from '@/lib/cors';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const denied = requireOperator(req);
  if (denied) return denied;
  const corsHeaders = getCorsHeaders(req);
  try {
    let retentionDays: number | undefined = 30;
    const parsed = await parseJsonRequest<{ retentionDays?: number; usePolicies?: true }>(req);
    if (
      !parsed.ok ||
      !parsed.data ||
      typeof parsed.data !== 'object' ||
      Array.isArray(parsed.data)
    ) {
      return NextResponse.json(
        { success: false, error: 'Expected a JSON object' },
        { status: 400, headers: corsHeaders }
      );
    }
    if (parsed.data.usePolicies !== undefined) {
      if (parsed.data.usePolicies !== true || parsed.data.retentionDays !== undefined)
        return NextResponse.json(
          { success: false, error: 'Specify either usePolicies: true or retentionDays.' },
          { status: 400, headers: corsHeaders }
        );
      retentionDays = undefined;
    } else if (parsed.data.retentionDays !== undefined) {
      retentionDays = parsed.data.retentionDays;
      if (!Number.isSafeInteger(retentionDays) || retentionDays < 1)
        return NextResponse.json(
          { success: false, error: 'Provide a positive whole number of days.' },
          { status: 400, headers: corsHeaders }
        );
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
  } catch {
    return NextResponse.json(
      { success: false, error: 'Failed to prune telemetry' },
      { status: 500, headers: corsHeaders }
    );
  }
}

export async function OPTIONS(req: NextRequest) {
  return handleCorsPreflight(req);
}
