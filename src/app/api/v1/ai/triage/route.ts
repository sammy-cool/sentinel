import { requireOperator } from '@/lib/operator';
import { NextRequest, NextResponse } from 'next/server';
import { choice, score, noul, TypeSafeClient } from '@typesafe-ai/sdk';
import { getCorsHeaders, handleCorsPreflight, parseJsonRequest } from '@/lib/cors';

export const dynamic = 'force-dynamic';

export async function OPTIONS(req: NextRequest) {
  return handleCorsPreflight(req);
}

export interface TelemetryTriagePayload {
  query?: string;
  p95Latency?: number;
  p95?: number;
  errors?: number;
  openErrorsCount?: number;
  unhealthyNodesCount?: number;
  activeIncidentsCount?: number;
  slowQueriesCount?: number;
  affectedUsers?: number;
}

function measurements(data: TelemetryTriagePayload) {
  return {
    p95LatencyMs: data.p95Latency ?? data.p95,
    openErrorsCount: data.openErrorsCount ?? data.errors,
    unhealthyNodesCount: data.unhealthyNodesCount,
    activeIncidentsCount: data.activeIncidentsCount,
    slowQueriesCount: data.slowQueriesCount,
    affectedUsersCount: data.affectedUsers,
  };
}
type Measurements = ReturnType<typeof measurements>;
function valid(data: TelemetryTriagePayload) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return false;
  if (data.query !== undefined && typeof data.query !== 'string') return false;
  const entries = Object.entries(measurements(data)).filter(([, value]) => value !== undefined);
  return (
    entries.length > 0 &&
    entries.every(
      ([key, value]) =>
        typeof value === 'number' &&
        Number.isFinite(value) &&
        value >= 0 &&
        (key === 'p95LatencyMs' || Number.isSafeInteger(value))
    )
  );
}

// Preserve category identifiers for clients. These labels are hypotheses, not diagnoses.
function classify({
  p95LatencyMs = 0,
  openErrorsCount = 0,
  unhealthyNodesCount = 0,
  activeIncidentsCount = 0,
  slowQueriesCount = 0,
  affectedUsersCount = 0,
}: Measurements) {
  if (openErrorsCount > 5 || affectedUsersCount > 50)
    return {
      category: 'unhandled_runtime_exception',
      severityScore: 4,
      reason: 'More than five open errors or fifty affected users.',
    };
  if (slowQueriesCount > 3)
    return {
      category: 'database_saturation',
      severityScore: 3,
      reason: 'More than three slow queries.',
    };
  if (p95LatencyMs > 200)
    return { category: 'latency_surge', severityScore: 3, reason: 'p95 latency exceeds 200 ms.' };
  if (unhealthyNodesCount > 0)
    return {
      category: 'node_memory_leak',
      severityScore: 2,
      reason: 'Unhealthy nodes reported. Check memory and other possible causes.',
    };
  if (openErrorsCount > 0 || activeIncidentsCount > 0)
    return {
      category: 'unhandled_runtime_exception',
      severityScore: 1,
      reason: 'Open errors or active incidents reported.',
    };
  return {
    category: 'nominal',
    severityScore: 0,
    reason: 'No threshold crossed in the submitted measurements.',
  };
}
const severityLabels = ['P5', 'P4', 'P3', 'P2', 'P1'];

async function remote(apiKey: string, telemetry: Measurements, userQuery?: string) {
  const client = new TypeSafeClient({ apiKey });
  const result = await client.systemOne({
    state: {
      telemetry: Object.fromEntries(
        Object.entries({ ...telemetry, userQuery }).filter(
          (pair): pair is [string, string | number] => pair[1] !== undefined
        )
      ),
    },
    questions: {
      category: choice('What is the primary category of operational telemetry degradation?', {
        latency_surge: null,
        unhandled_runtime_exception: null,
        database_saturation: null,
        node_memory_leak: null,
        nominal: null,
      }),
      severity: score('Rate the operational incident severity on standard enterprise scale', [
        'p5_info',
        'p4_low',
        'p3_medium',
        'p2_high',
        'p1_critical',
      ]),
      isActionable: noul(
        'Does this condition require immediate SRE paging or on-call intervention?'
      ),
    },
  });

  const { category, severity, isActionable } = result.answers;
  const level = Math.round(severity.score);
  if (!category.choice || !severityLabels[level] || !Number.isFinite(isActionable.noul))
    throw new Error('Incomplete triage response');
  return {
    provider: 'typesafe-ai',
    category: category.choice,
    categoryConfidence: category.confidence ?? null,
    severity: severityLabels[level],
    severityScore: severity.score,
    isActionable: isActionable.noul > 0.5,
    actionabilityProbability: isActionable.noul,
  };
}

export async function POST(req: NextRequest) {
  const denied = requireOperator(req);
  if (denied) return denied;
  const corsHeaders = getCorsHeaders(req);
  try {
    const parsed = await parseJsonRequest<TelemetryTriagePayload>(req);
    if (!parsed.ok) {
      return NextResponse.json(
        { success: false, error: parsed.error },
        { status: 400, headers: corsHeaders }
      );
    }
    const payload = parsed.data;

    if (!valid(payload))
      return NextResponse.json(
        {
          success: false,
          error: 'Provide at least one nonnegative measurement. Counts must be whole numbers.',
        },
        { status: 400, headers: corsHeaders }
      );
    const telemetrySnapshot = measurements(payload);
    if (process.env.TYPESAFE_API_KEY) {
      try {
        const result = await remote(process.env.TYPESAFE_API_KEY, telemetrySnapshot, payload.query);
        return NextResponse.json(
          { success: true, ...result, timestamp: new Date().toISOString() },
          { headers: corsHeaders }
        );
      } catch {
        console.warn('Remote triage unavailable. Using local thresholds.');
      }
    }
    const rule = classify(telemetrySnapshot);
    return NextResponse.json(
      {
        success: true,
        provider: 'local-rules',
        ...rule,
        categoryConfidence: null,
        actionabilityProbability: null,
        severity: severityLabels[rule.severityScore],
        isActionable: rule.severityScore >= 2,
        telemetrySnapshot,
        timestamp: new Date().toISOString(),
      },
      { headers: corsHeaders }
    );
  } catch {
    return NextResponse.json(
      { success: false, error: 'Triage execution failed' },
      { status: 500, headers: corsHeaders }
    );
  }
}
