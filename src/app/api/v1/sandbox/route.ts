import { NextRequest, NextResponse } from 'next/server';
import { serverStore } from '@/lib/serverStore';
import { db } from '@/lib/db';
import { getCorsHeaders, handleCorsPreflight } from '@/lib/cors';

export const dynamic = 'force-dynamic';

export async function OPTIONS(req: NextRequest) {
  return handleCorsPreflight(req);
}

export async function GET(req: NextRequest) {
  const cors = getCorsHeaders(req);
  try {
    const demoProject = serverStore.getProjects().find((p) => p.id === 'proj-demo-sandbox');
    const isSandboxMode = Boolean(demoProject);

    return NextResponse.json(
      {
        success: true,
        isSandboxMode,
        demoEntities: {
          hasDemoProject: isSandboxMode,
          totalProjects: serverStore.getProjects().length,
          totalLogs: serverStore.getStats().totalLogs,
          totalErrors: serverStore.getStats().totalErrors,
        },
      },
      { headers: cors }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message },
      { status: 500, headers: cors }
    );
  }
}

export async function POST(req: NextRequest) {
  const cors = getCorsHeaders(req);
  try {
    let body: any = {};
    try {
      body = await req.json();
    } catch (_) {
      // default empty
    }

    if (body.action && body.action !== 'seed' && body.action !== 'purge') {
      return NextResponse.json(
        {
          success: false,
          error: `Invalid action '${body.action}'. Supported actions: 'seed', 'purge'.`,
        },
        { status: 400, headers: cors }
      );
    }

    const action = body.action || 'seed';

    if (action === 'purge') {
      // Purge all demo-specific entities from SQLite
      const deleteSpans = db.prepare(
        "DELETE FROM telemetry_spans WHERE project_id = 'proj-demo-sandbox'"
      );
      const deleteLogs = db.prepare(
        "DELETE FROM telemetry_logs WHERE project_id = 'proj-demo-sandbox'"
      );
      const deleteErrors = db.prepare(
        "DELETE FROM telemetry_errors WHERE project_id = 'proj-demo-sandbox'"
      );
      const deleteVitals = db.prepare(
        "DELETE FROM telemetry_vitals WHERE project_id = 'proj-demo-sandbox'"
      );
      const deleteProbes = db.prepare(
        "DELETE FROM synthetic_probes WHERE project_id = 'proj-demo-sandbox'"
      );
      const deleteIncidents = db.prepare(
        "DELETE FROM incidents WHERE project_id = 'proj-demo-sandbox'"
      );
      const deleteRules = db.prepare(
        "DELETE FROM alert_rules WHERE project_id = 'proj-demo-sandbox'"
      );
      const deleteProject = db.prepare("DELETE FROM projects WHERE id = 'proj-demo-sandbox'");

      db.transaction(() => {
        deleteSpans.run();
        deleteLogs.run();
        deleteErrors.run();
        deleteVitals.run();
        deleteProbes.run();
        deleteIncidents.run();
        deleteRules.run();
        deleteProject.run();
      })();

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
    const existing = serverStore.getProjects().find((p) => p.id === 'proj-demo-sandbox');
    if (!existing) {
      serverStore.addProject({
        name: 'Demo E-Commerce Sandbox',
        platform: 'nextjs',
        environment: 'staging',
      });

      // Update project ID to predictable demo id
      db.prepare(
        "UPDATE projects SET id = 'proj-demo-sandbox', slug = 'demo-ecommerce-sandbox', domain = 'sandbox.internal', ingestion_key = 'snt_demo_sandbox_key_999' WHERE slug = 'demo-e-commerce-sandbox'"
      ).run();

      // Seed realistic demonstration traces
      serverStore.recordSpan({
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

      serverStore.recordSpan({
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

      serverStore.recordSpan({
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
      serverStore.addError({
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
      serverStore.addLog({
        projectId: 'proj-demo-sandbox',
        level: 'INFO',
        service: 'payment-gateway',
        message: 'Order #9821 checkout initiated for customer cust_8f7b2c',
        traceId: 'tr_demo_payment_flow',
        attributes: { demo: true, cartTotal: 149.99 },
      });

      serverStore.addLog({
        projectId: 'proj-demo-sandbox',
        level: 'WARN',
        service: 'cache-cluster',
        message: 'Redis cache miss on session token key sess_88291a',
        attributes: { demo: true, latencyMs: 18 },
      });

      // Seed local synthetic probe (strictly localhost / internal health)
      serverStore.createSyntheticProbe({
        projectId: 'proj-demo-sandbox',
        name: 'Internal API Health Target',
        url: 'http://127.0.0.1:3000/api/v1/health',
        city: 'Local Loopback',
        region: 'Internal Network',
      });

      // Seed demonstration web vitals
      serverStore.recordVital('proj-demo-sandbox', 'LCP', 1.42, 'frontend');
      serverStore.recordVital('proj-demo-sandbox', 'INP', 48, 'frontend');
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
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message },
      { status: 500, headers: cors }
    );
  }
}
