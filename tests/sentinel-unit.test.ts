import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { serverStore } from '../src/lib/serverStore';
import { AlertEngine } from '../src/lib/alertEngine';
import { hasPermission, getRoleDescription } from '../src/lib/rbac';
import { transformUserIntent } from '../src/lib/typesafeIntent';
import { getCorsHeaders, handleCorsPreflight } from '../src/lib/cors';
import { dispatchWebhookAlert } from '../src/lib/webhookDispatcher';
import { NextRequest } from 'next/server';

describe('Sentinel Core Architecture & Unit Test Suite', () => {
  test('1. Role-Based Access Control (RBAC) Permission Matrix', () => {
    // Owner
    assert.equal(hasPermission('Owner', 'project:delete'), true);
    assert.equal(hasPermission('Owner', 'team:invite'), true);
    assert.equal(hasPermission('Owner', 'team:remove'), true);
    assert.equal(hasPermission('Owner', 'settings:prune'), true);

    // Admin
    assert.equal(hasPermission('Admin', 'project:create'), true);
    assert.equal(hasPermission('Admin', 'team:invite'), true);
    assert.equal(hasPermission('Admin', 'team:remove'), false);

    // Developer
    assert.equal(hasPermission('Developer', 'project:create'), true);
    assert.equal(hasPermission('Developer', 'project:pause'), true);
    assert.equal(hasPermission('Developer', 'project:delete'), false);
    assert.equal(hasPermission('Developer', 'team:invite'), false);

    // Responder
    assert.equal(hasPermission('Responder', 'incident:resolve'), true);
    assert.equal(hasPermission('Responder', 'alert:manage'), true);
    assert.equal(hasPermission('Responder', 'project:create'), false);

    // Viewer (read-only)
    assert.equal(hasPermission('Viewer', 'project:create'), false);
    assert.equal(hasPermission('Viewer', 'incident:resolve'), false);
    assert.equal(hasPermission('Viewer', 'settings:prune'), false);

    assert.ok(getRoleDescription('Owner').includes('unrestricted'));
    assert.ok(getRoleDescription('Viewer').includes('Read-only'));
  });

  test('2. In-Memory Sliding-Window Rate Limiting Engine', () => {
    const testKey = `unit-test-rate-${Date.now()}`;
    const limit = 5;
    const windowMs = 5000;

    // First request should be allowed with limit - 1 remaining
    const r1 = serverStore.checkRateLimit(testKey, limit, windowMs);
    assert.equal(r1.allowed, true);
    assert.equal(r1.remaining, 4);

    // Consume up to limit
    serverStore.checkRateLimit(testKey, limit, windowMs);
    serverStore.checkRateLimit(testKey, limit, windowMs);
    serverStore.checkRateLimit(testKey, limit, windowMs);
    const r5 = serverStore.checkRateLimit(testKey, limit, windowMs);
    assert.equal(r5.allowed, true);
    assert.equal(r5.remaining, 0);

    // 6th request must be throttled
    const r6 = serverStore.checkRateLimit(testKey, limit, windowMs);
    assert.equal(r6.allowed, false);
    assert.equal(r6.remaining, 0);
    assert.ok(r6.resetAt > Date.now());
  });

  test('3. Project Ingestion Key Verification & Bearer Stripping', () => {
    const testKey = 'snt_live_ecom_7f8a9b2c3d4e';
    const validRaw = serverStore.validateKey('proj-1', testKey);
    assert.equal(validRaw, true);

    const validBearer = serverStore.validateKey('proj-1', `Bearer ${testKey}`);
    assert.equal(validBearer, true);

    const invalidKey = serverStore.validateKey('proj-1', 'snt_invalid_fake_key_123');
    assert.equal(invalidKey, false);

    const nullKey = serverStore.validateKey('proj-1', null);
    assert.equal(nullKey, false);

    const wrongProject = serverStore.validateKey('non_existent_project', testKey);
    assert.equal(wrongProject, false);
  });

  test('4. Ingestion Key Dynamic Project Resolution', () => {
    const testKey = 'snt_live_ecom_7f8a9b2c3d4e';
    const resolved = serverStore.resolveProjectByKey(testKey);
    assert.ok(resolved !== null);
    assert.equal(resolved?.id, 'proj-1');
    assert.equal(resolved?.platform, 'nextjs');

    const fakeResolved = serverStore.resolveProjectByKey('snt_unknown_xyz');
    assert.equal(fakeResolved, null);
  });

  test('5. Administrative Audit Trail Logging & Retrieval', () => {
    const entry = serverStore.recordAuditLog({
      actorName: 'Priya Patel',
      actorEmail: 'priya@sentinel.dev',
      actorRole: 'Admin',
      action: 'unit_test:verify',
      targetType: 'test_suite',
      targetId: 'unit-01',
      details: 'Verifying automated audit logging functionality.',
      ipAddress: '10.0.0.1',
    });

    assert.ok(entry.id.startsWith('aud-'));
    assert.equal(entry.action, 'unit_test:verify');
    assert.equal(entry.actorRole, 'Admin');

    const recentLogs = serverStore.getAuditLogs(10);
    assert.ok(recentLogs.length >= 1);
    const found = recentLogs.some((l) => l.targetId === 'unit-01');
    assert.ok(found, 'Recorded audit entry must be retrievable from SQLite');
  });

  test('6. Error Status Mutation & Lifecycle Management', () => {
    // Ingest a temporary test error
    const err = serverStore.addError({
      projectId: 'proj-1',
      type: 'ReferenceError',
      message: 'unit_test_var is not defined',
      file: 'app.js',
      line: 42,
      col: 10,
      service: 'unit-worker',
    });

    assert.equal(err.status, 'open');

    // Update status to resolved
    const updated = serverStore.updateErrorStatus(err.id, 'resolved');
    assert.equal(updated, true);

    // Verify status in errors list
    const errors = serverStore.getErrors('proj-1');
    const target = errors.find((e) => e.id === err.id);
    assert.ok(target !== undefined);
    assert.equal(target?.status, 'resolved');

    // Invalid id returns false
    const invalidUpdate = serverStore.updateErrorStatus('non_existent_err_id', 'resolved');
    assert.equal(invalidUpdate, false);
  });

  test('7. Telemetry Retention Policies CRUD', () => {
    const policies = serverStore.getRetentionPolicies();
    assert.ok(Array.isArray(policies));
    assert.ok(policies.length >= 1);

    const updated = serverStore.updateRetentionPolicy('telemetry_logs', 28);
    assert.equal(updated, true);

    const refreshed = serverStore.getRetentionPolicies();
    const logPolicy = refreshed.find((p) => p.tableName === 'telemetry_logs');
    assert.equal(logPolicy?.retentionDays, 28);
  });

  test('8. TypeSafe-AI First User Intent Transformation Protocol', async () => {
    const prompt =
      'Please audit sonar code quality, ensure 100% testing coverage, and verify responsive UI';
    const transformed = await transformUserIntent(prompt);

    assert.equal(transformed.domain, 'full_spectrum_overhaul');
    assert.equal(transformed.coverageTarget, 1.0);
    assert.equal(transformed.sonarCleanCodeEnforced, true);
    assert.equal(transformed.zeroAssumptionVerification, true);
    assert.ok(transformed.selectedSkills.includes('sonarqube-code-quality'));
    assert.ok(transformed.selectedSkills.includes('ui-ux-responsive-design'));
    assert.ok(transformed.executionDirectives.length >= 3);
  });

  test('9. Zero-ReDoS PII Scrubbing Engine', () => {
    // Add log with sensitive email, credit card and auth token
    const sensitiveLog = serverStore.addLog({
      projectId: 'proj-1',
      level: 'INFO',
      service: 'payment-gateway',
      message:
        'Transaction completed for user alex.dev@enterprise.org with card 4111-2222-3333-4444 using Bearer snt_sec_tok_99182',
    });

    assert.ok(sensitiveLog.message.includes('[REDACTED_EMAIL]'));
    assert.ok(sensitiveLog.message.includes('[REDACTED_CC]'));
    assert.ok(sensitiveLog.message.includes('Bearer [REDACTED_TOKEN]'));
    assert.ok(!sensitiveLog.message.includes('alex.dev@enterprise.org'));
    assert.ok(!sensitiveLog.message.includes('4111-2222-3333-4444'));
  });

  test('10. Alert Flapping Suppression Engine', () => {
    const engine = AlertEngine.getInstance();
    const alertId = `rule-latency-surge-${Date.now()}`;

    // First trigger within window should not be suppressed
    const firstCheck = engine.checkAlertCooldown(alertId, 60000);
    assert.equal(firstCheck.suppressed, false);

    // Immediate re-trigger within window must be suppressed to prevent alert storms
    const secondCheck = engine.checkAlertCooldown(alertId, 60000);
    assert.equal(secondCheck.suppressed, true);
  });

  test('11. Dynamic CORS Origin Reflection & Header Builder', () => {
    const reqWithOrigin = new NextRequest('http://localhost:3000/api/v1/health', {
      headers: { origin: 'https://dashboard.sentinel.dev' },
    });
    const headers = getCorsHeaders(reqWithOrigin);

    assert.equal(headers['Access-Control-Allow-Origin'], 'https://dashboard.sentinel.dev');
    assert.equal(headers['Access-Control-Allow-Credentials'], 'true');

    const reqWithoutOrigin = new NextRequest('http://localhost:3000/api/v1/health');
    const wildcardHeaders = getCorsHeaders(reqWithoutOrigin);
    assert.equal(wildcardHeaders['Access-Control-Allow-Origin'], '*');
  });

  test('12. Ingestion Key Dynamic Project Resolution with Edge Cases', () => {
    // Non-existent key
    const missing = serverStore.resolveProjectByKey('snt_non_existent_key_9999');
    assert.equal(missing, null);

    // Empty string
    const empty = serverStore.resolveProjectByKey('');
    assert.equal(empty, null);

    // Null key
    const nil = serverStore.resolveProjectByKey(null);
    assert.equal(nil, null);
  });

  test('13. RBAC Exhaustive Role Coverage', () => {
    assert.ok(getRoleDescription('Admin').includes('Fleet management'));
    assert.ok(getRoleDescription('Developer').includes('App integration'));
    assert.ok(getRoleDescription('Responder').includes('Incident triage'));
  });

  test('14. CORS Preflight Handler', () => {
    const req = new NextRequest('http://localhost:3000/api/v1/health', {
      method: 'OPTIONS',
      headers: { origin: 'https://staging.sentinel.dev' },
    });
    const res = handleCorsPreflight(req);
    assert.equal(res.status, 204);
    assert.equal(res.headers.get('Access-Control-Allow-Origin'), 'https://staging.sentinel.dev');
    assert.equal(res.headers.get('Access-Control-Allow-Credentials'), 'true');
  });

  test('15. Webhook Alert Dispatcher Validation & Error Handling', async () => {
    const invalidRes = await dispatchWebhookAlert('', {
      incidentId: 'inc-test-1',
      incidentTitle: 'Test Outage',
      severity: 'critical',
      service: 'test-svc',
      project: 'Project Alpha',
      timestamp: new Date().toISOString(),
      summary: 'Unit test webhook trigger',
      dashboardUrl: 'http://localhost:3000',
    });
    assert.equal(invalidRes.success, false);
    assert.equal(invalidRes.error, 'Invalid webhook URL');

    const nonHttpRes = await dispatchWebhookAlert('ftp://invalid.endpoint', {
      incidentId: 'inc-test-2',
      incidentTitle: 'Test Warning',
      severity: 'warning',
      service: 'test-svc',
      project: 'Project Alpha',
      timestamp: new Date().toISOString(),
      summary: 'Unit test webhook trigger',
      dashboardUrl: 'http://localhost:3000',
    });
    assert.equal(nonHttpRes.success, false);

    const origFetch = globalThis.fetch;
    try {
      globalThis.fetch = (async () =>
        new Response(JSON.stringify({ ok: true }), { status: 200 })) as any;

      const discordRes = await dispatchWebhookAlert('https://discord.com/api/webhooks/123/xyz', {
        incidentId: 'inc-test-3',
        incidentTitle: 'Discord Alert',
        severity: 'critical',
        service: 'api-gateway',
        project: 'Project Alpha',
        timestamp: new Date().toISOString(),
        summary: 'Testing discord embed',
        dashboardUrl: 'http://localhost:3000',
      });
      assert.equal(discordRes.success, true);

      const slackRes = await dispatchWebhookAlert('https://hooks.slack.com/services/T1/B1/K1', {
        incidentId: 'inc-test-4',
        incidentTitle: 'Slack Alert',
        severity: 'warning',
        service: 'payment-svc',
        project: 'Project Alpha',
        timestamp: new Date().toISOString(),
        summary: 'Testing slack blocks',
        dashboardUrl: 'http://localhost:3000',
      });
      assert.equal(slackRes.success, true);

      const genericRes = await dispatchWebhookAlert('https://webhook.site/test-uuid', {
        incidentId: 'inc-test-5',
        incidentTitle: 'Generic Webhook',
        severity: 'info',
        service: 'worker-fleet',
        project: 'Project Alpha',
        timestamp: new Date().toISOString(),
        summary: 'Testing generic payload',
        dashboardUrl: 'http://localhost:3000',
      });
      assert.equal(genericRes.success, true);
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  test('16. Custom Alert Rule Lifecycle CRUD', () => {
    const rule = serverStore.createAlertRule({
      projectId: 'proj-1',
      name: 'Unit Test Alert Rule',
      metricTarget: 'P99 Latency',
      condition: '>',
      threshold: 250,
      durationWindow: '5m',
      severity: 'p2',
    });

    assert.ok(rule.id.startsWith('rule-'));
    assert.equal(rule.name, 'Unit Test Alert Rule');

    const rules = serverStore.getAlertRules();
    const found = rules.find((r) => r.id === rule.id);
    assert.ok(found !== undefined);

    const deleted = serverStore.deleteAlertRule(rule.id);
    assert.equal(deleted, true);

    const rulesAfter = serverStore.getAlertRules();
    assert.equal(
      rulesAfter.some((r) => r.id === rule.id),
      false
    );
  });

  test('17. Synthetic Probe Lifecycle CRUD', () => {
    const probe = serverStore.createSyntheticProbe({
      projectId: 'proj-1',
      name: 'Unit Test Internal Probe',
      url: 'http://localhost:3000/api/v1/health',
      city: 'San Francisco',
      region: 'us-west',
      intervalSeconds: 30,
    });

    assert.ok(probe.id.startsWith('prb-'));
    assert.equal(probe.name, 'Unit Test Internal Probe');

    const probes = serverStore.getSyntheticProbes();
    const found = probes.find((p) => p.id === probe.id);
    assert.ok(found !== undefined);

    const deleted = serverStore.deleteSyntheticProbe(probe.id);
    assert.equal(deleted, true);

    const probesAfter = serverStore.getSyntheticProbes();
    assert.equal(
      probesAfter.some((p) => p.id === probe.id),
      false
    );
  });

  test('18. Metrics & Spans Ingestion & Query', () => {
    const uniqueTraceId = `trace-unit-${Date.now()}`;
    serverStore.ingestSpan(
      {
        traceId: uniqueTraceId,
        spanId: `span-unit-${Date.now()}`,
        name: 'SELECT users WHERE id = ?',
        service: 'user-service',
        durationMs: 14.5,
        statusCode: 200,
        tags: { db_system: 'sqlite' },
      },
      'proj-1'
    );

    const traces = serverStore.getTraces(50, 'proj-1');
    const targetTrace = traces.find((t) => t.id === uniqueTraceId);
    assert.ok(targetTrace !== undefined);
    assert.equal(targetTrace?.name, 'SELECT users WHERE id = ?');
  });

  test('19. Database Diagnostics Engine', () => {
    const diag = serverStore.getDbDiagnostics();
    assert.equal(diag.status, 'connected');
    assert.equal(diag.engine, 'SQLite 3 WAL');
    assert.equal(diag.journalMode, 'wal');
    assert.ok(diag.counts.projects >= 1);
  });

  test('20. Automated Telemetry Retention Pruning', () => {
    const pruneResult = serverStore.pruneOldData(30);
    assert.ok(typeof pruneResult === 'object');
    assert.ok(typeof pruneResult.prunedLogs === 'number');
  });

  test('21. AlertEngine Rule Evaluation Engine', () => {
    const engine = AlertEngine.getInstance();
    const results = engine.evaluateAlertRules();
    assert.ok(Array.isArray(results));
    assert.ok(results.length >= 1);
    assert.ok(
      results.every((r) => typeof r.ruleName === 'string' && typeof r.triggered === 'boolean')
    );
  });
});
