import { requireOperator } from '@/lib/operator';
import { NextRequest, NextResponse } from 'next/server';
import { alertEngine } from '@/lib/alertEngine';
import { corsHeaders, handleCorsPreflight } from '@/lib/cors';

export const dynamic = 'force-dynamic';

export async function OPTIONS(request: NextRequest) {
  return handleCorsPreflight(request);
}

export async function GET(request: NextRequest) {
  const denied = requireOperator(request);
  if (denied) return denied;
  const originHeaders = corsHeaders(request);
  const results = await alertEngine.evaluateAlertRules(false);
  return NextResponse.json(
    {
      status: 'success',
      timestamp: new Date().toISOString(),
      evaluations: results,
    },
    { headers: originHeaders }
  );
}

export async function POST(request: NextRequest) {
  const denied = requireOperator(request);
  if (denied) return denied;
  const originHeaders = corsHeaders(request);
  const probeCount = await alertEngine.executeSyntheticProbes();
  const results = await alertEngine.evaluateAlertRules();
  return NextResponse.json(
    {
      status: 'success',
      message: 'Synthetic probes and alert evaluations executed successfully',
      probesExecuted: probeCount,
      evaluations: results,
    },
    { headers: originHeaders }
  );
}
