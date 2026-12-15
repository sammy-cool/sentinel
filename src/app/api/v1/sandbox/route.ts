import { requireOperator } from '@/lib/operator';
import { NextRequest, NextResponse } from 'next/server';
import { serverStore } from '@/lib/serverStore';
import { db } from '@/lib/db';
import { getCorsHeaders, handleCorsPreflight, parseJsonRequest } from '@/lib/cors';

export const dynamic = 'force-dynamic';

export async function OPTIONS(req: NextRequest) {
  return handleCorsPreflight(req);
}

export async function GET(req: NextRequest) {
  const denied = requireOperator(req);
  if (denied) return denied;
  const cors = getCorsHeaders(req);
  try {
    const projects = await serverStore.getProjects();
    const demoProject = projects.find((p) => p.id === 'proj-demo-sandbox');
    const isSandboxMode = Boolean(demoProject);
    const stats = await serverStore.getStats();

    return NextResponse.json(
      {
        success: true,
        isSandboxMode,
        demoEntities: {
          hasDemoProject: isSandboxMode,
          totalProjects: projects.length,
          totalLogs: stats.totalLogs,
          totalErrors: stats.totalErrors,
        },
      },
      { headers: cors }
    );
  } catch {
    return NextResponse.json(
      { success: false, error: 'Unable to complete the request' },
      { status: 500, headers: cors }
    );
  }
}

export async function POST(req: NextRequest) {
  const denied = requireOperator(req);
  if (denied) return denied;
  const cors = getCorsHeaders(req);
  try {
    const parsed = await parseJsonRequest(req);
    const body = parsed.ok ? parsed.data : null;
    if (body?.action !== 'seed' && body?.action !== 'purge') {
      return NextResponse.json(
        {
          success: false,
          error: `Invalid action. Supported actions: 'seed', 'purge'.`,
        },
        { status: 400, headers: cors }
      );
    }

    const action = body.action || 'seed';

    if (action === 'purge') {
      // Purge all demo-specific entities from SQLite
      await Promise.all([
        db.prepare("DELETE FROM telemetry_spans WHERE project_id = 'proj-demo-sandbox'").run(),
        db.prepare("DELETE FROM telemetry_logs WHERE project_id = 'proj-demo-sandbox'").run(),
        db.prepare("DELETE FROM telemetry_errors WHERE project_id = 'proj-demo-sandbox'").run(),
        db.prepare("DELETE FROM telemetry_vitals WHERE project_id = 'proj-demo-sandbox'").run(),
        db.prepare("DELETE FROM synthetic_probes WHERE project_id = 'proj-demo-sandbox'").run(),
        db.prepare("DELETE FROM incidents WHERE project_id = 'proj-demo-sandbox'").run(),
        db.prepare("DELETE FROM alert_rules WHERE project_id = 'proj-demo-sandbox'").run(),
        db.prepare("DELETE FROM projects WHERE id = 'proj-demo-sandbox'").run(),
      ]);

      return NextResponse.json(
        {
          success: true,
          message: 'Sandbox evaluation data purged successfully. Sentinel is now in clean state.',
          isSandboxMode: false,
        },
        { headers: cors }
      );
    }

    // Default Action: 'seed' - Populate realistic evaluation sandbox
    const existing = (await serverStore.getProjects()).find((p) => p.id === 'proj-demo-sandbox');
    if (!existing) {
      await serverStore.addProject({
        id: 'proj-demo-sandbox',
        name: 'Demo E-Commerce Sandbox',
        platform: 'nextjs',
        environment: 'staging',
        ingestionKey: 'snt_demo_sandbox_key_999',
      });
    }

    const demoSpans = await serverStore.getTraces(5, 'proj-demo-sandbox');
    if (demoSpans.length === 0) {
      // Seed realistic demonstration traces
      await serverStore.recordSpan({
        id: 'sp_demo_root',
        projectId: 'proj-demo-sandbox',
        traceId: 'tr_demo_payment_flow',
        name: 'POST /api/v1/checkout/charge',
        service: 'payment-gateway',
        durationMs: 420,
        startOffsetMs: 0,
        status: 'ok',
        tags: { 'http.method': 'POST', 'http.status_code': '200', 'demo.sandbox': 'true' },
      });

      await serverStore.recordSpan({
        id: 'sp_demo_auth',
        projectId: 'proj-demo-sandbox',
        traceId: 'tr_demo_payment_flow',
        parentId: 'sp_demo_root',
        name: 'auth:validateToken',
        service: 'auth-service',
        durationMs: 35,
        startOffsetMs: 12,
        status: 'ok',
        tags: { 'auth.strategy': 'jwt', 'user.tier': 'enterprise' },
      });

      await serverStore.recordSpan({
        id: 'sp_demo_stripe',
        projectId: 'proj-demo-sandbox',
        traceId: 'tr_demo_payment_flow',
        parentId: 'sp_demo_root',
        name: 'stripe:confirmPaymentIntent',
        service: 'payment-gateway',
        durationMs: 280,
        startOffsetMs: 50,
        status: 'ok',
        tags: { 'payment.provider': 'stripe', currency: 'usd' },
      });

      // Seed demonstration error
      await serverStore.addError({
        projectId: 'proj-demo-sandbox',
        type: 'PaymentGatewayTimeoutException',
        message: 'Upstream payment processor connection timed out after 5000ms',
        stack:
          'PaymentGatewayTimeoutException: Connection timed out\n    at StripeClient.post (/app/lib/stripe.ts:88:14)\n    at CheckoutHandler.execute (/app/routes/checkout.ts:42:9)',
        file: 'src/lib/stripe.ts',
        line: 88,
        col: 14,
        service: 'payment-gateway',
        environment: 'staging',
      });

      // Seed demonstration structured logs
      await serverStore.addLog({
        projectId: 'proj-demo-sandbox',
        level: 'INFO',
        service: 'payment-gateway',
        message: 'Order #9821 checkout initiated for customer cust_8f7b2c',
        traceId: 'tr_demo_payment_flow',
        attributes: { demo: true, cartTotal: 149.99 },
      });

      await serverStore.addLog({
        projectId: 'proj-demo-sandbox',
        level: 'WARN',
        service: 'cache-cluster',
        message: 'Redis cache miss on session token key sess_88291a',
        attributes: { demo: true, latencyMs: 18 },
      });

      // Seed local synthetic probe (strictly localhost / internal health)
      await serverStore.createSyntheticProbe({
        projectId: 'proj-demo-sandbox',
        name: 'Internal API Health Target',
        url: 'http://127.0.0.1:3000/api/v1/health',
        city: 'Local Loopback',
        region: 'Internal Network',
      });

      // Seed demonstration web vitals
      await serverStore.recordVital('proj-demo-sandbox', 'LCP', 1.42, 'frontend');
      await serverStore.recordVital('proj-demo-sandbox', 'INP', 48, 'frontend');
    }

    return NextResponse.json(
      {
        success: true,
        message: 'Demo Sandbox evaluation data loaded successfully.',
        isSandboxMode: true,
        projectId: 'proj-demo-sandbox',
      },
      { status: 201, headers: cors }
    );
  } catch {
    return NextResponse.json(
      { success: false, error: 'Unable to complete the request' },
      { status: 500, headers: cors }
    );
  }
}
