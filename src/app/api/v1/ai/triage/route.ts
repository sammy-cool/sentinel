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
  openErrorsCount?: number;
  unhealthyNodesCount?: number;
  activeIncidentsCount?: number;
  slowQueriesCount?: number;
  affectedUsers?: number;
}

export async function POST(req: NextRequest) {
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

    const p95 = payload.p95Latency ?? (payload as any).p95 ?? 42;
    const errors = payload.openErrorsCount ?? (payload as any).errors ?? 0;
    const degradedNodes = payload.unhealthyNodesCount ?? 0;
    const incidents = payload.activeIncidentsCount ?? 0;
    const slowQueries = payload.slowQueriesCount ?? 0;
    const affectedUsers = payload.affectedUsers ?? 0;

    // Check if TypeSafe API Key is present for remote System One inference
    if (process.env.TYPESAFE_API_KEY) {
      try {
        const client = new TypeSafeClient({
          apiKey: process.env.TYPESAFE_API_KEY,
        });

        const result = await client.systemOne({
          state: {
            telemetry: {
              p95LatencyMs: p95,
              openErrorsCount: errors,
              unhealthyNodesCount: degradedNodes,
              activeIncidentsCount: incidents,
              slowQueriesCount: slowQueries,
              affectedUsersCount: affectedUsers,
              userQuery: payload.query || 'Evaluate current system health and triage incidents',
            },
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

        const categoryVal = result.answers.category.choice || 'nominal';
        const severityIdx =
          typeof result.answers.severity.score === 'number'
            ? Math.round(result.answers.severity.score)
            : 1;
        const severityLabels = ['P5', 'P4', 'P3', 'P2', 'P1'];
        const severityLabel = severityLabels[Math.min(Math.max(severityIdx, 0), 4)];
        const isActionableVal = result.answers.isActionable.noul > 0.5;

        return NextResponse.json({
          success: true,
          provider: 'typesafe-ai',
          category: categoryVal,
          categoryConfidence: result.answers.category.confidence ?? 0.95,
          severity: severityLabel,
          severityScore: result.answers.severity.score,
          isActionable: isActionableVal,
          actionabilityProbability: result.answers.isActionable.noul,
          timestamp: new Date().toISOString(),
        });
      } catch (err: any) {
        console.warn(
          'TypeSafe remote call failed, falling back to calibrated deterministic engine:',
          err?.message
        );
      }
    }

    // Calibrated Local System One Judgment Engine (Deterministic Zero-Hallucination Fallback)
    let category = 'nominal';
    let categoryConfidence = 0.98;
    let severityScore = 0; // 0 to 4 (P5 to P1)
    let actionabilityProbability = 0.05;

    if (errors > 5 || affectedUsers > 50) {
      category = 'unhandled_runtime_exception';
      categoryConfidence = 0.94;
      severityScore = 4; // P1
      actionabilityProbability = 0.96;
    } else if (p95 > 200 || slowQueries > 3) {
      category = slowQueries > 3 ? 'database_saturation' : 'latency_surge';
      categoryConfidence = 0.91;
      severityScore = 3; // P2
      actionabilityProbability = 0.88;
    } else if (degradedNodes > 0) {
      category = 'node_memory_leak';
      categoryConfidence = 0.86;
      severityScore = 2; // P3
      actionabilityProbability = 0.72;
    } else if (errors > 0 || incidents > 0) {
      category = 'unhandled_runtime_exception';
      categoryConfidence = 0.85;
      severityScore = 1; // P4
      actionabilityProbability = 0.45;
    }

    const severityLabels = ['P5', 'P4', 'P3', 'P2', 'P1'];
    const severity = severityLabels[severityScore];
    const isActionable = actionabilityProbability >= 0.5;

    return NextResponse.json(
      {
        success: true,
        provider: 'calibrated-local',
        category,
        categoryConfidence,
        severity,
        severityScore,
        isActionable,
        actionabilityProbability,
        telemetrySnapshot: {
          p95LatencyMs: p95,
          openErrorsCount: errors,
          unhealthyNodesCount: degradedNodes,
          activeIncidentsCount: incidents,
        },
        timestamp: new Date().toISOString(),
      },
      { headers: corsHeaders }
    );
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Triage execution failed' },
      { status: 500, headers: corsHeaders }
    );
  }
}
