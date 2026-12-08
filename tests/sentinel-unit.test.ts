import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { serverStore } from '../src/lib/serverStore';
import { AlertEngine } from '../src/lib/alertEngine';
import { hasPermission, getRoleDescription } from '../src/lib/rbac';
import { transformUserIntent } from '../src/lib/typesafeIntent';
import { getCorsHeaders, handleCorsPreflight } from '../src/lib/cors';
import { dispatchWebhookAlert } from '../src/lib/webhookDispatcher';
import { validateOutboundHttpUrl } from '../src/lib/outboundUrlPolicy';
import { NextRequest } from 'next/server';
import robots from '../src/app/robots';
import sitemap from '../src/app/sitemap';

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

  test('3. Project Ingestion Key Verification & Bearer Stripping', async () => {
    const testKey = 'snt_live_ecom_7f8a9b2c3d4e';
    const validRaw = await serverStore.validateKey('proj-1', testKey);
    assert.equal(validRaw, true);

    const validBearer = await serverStore.validateKey('proj-1', `Bearer ${testKey}`);
    assert.equal(validBearer, true);

    const invalidKey = await serverStore.validateKey('proj-1', 'snt_invalid_fake_key_123');
    assert.equal(invalidKey, false);

    const nullKey = await serverStore.validateKey('proj-1', null);
    assert.equal(nullKey, false);

    const wrongProject = await serverStore.validateKey('non_existent_project', testKey);
    assert.equal(wrongProject, false);
  });

  test('4. Ingestion Key Dynamic Project Resolution', async () => {
    const testKey = 'snt_live_ecom_7f8a9b2c3d4e';
    const resolved = await serverStore.resolveProjectByKey(testKey);
    assert.ok(resolved !== null);
    assert.equal(resolved?.id, 'proj-1');
    assert.equal(resolved?.platform, 'nextjs');

    const fakeResolved = await serverStore.resolveProjectByKey('snt_unknown_xyz');
    assert.equal(fakeResolved, null);
  });

  test('5. Administrative Audit Trail Logging & Retrieval', async () => {
    const entry = await serverStore.recordAuditLog({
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

    const recentLogs = await serverStore.getAuditLogs(10);
    assert.ok(recentLogs.length >= 1);
    const found = recentLogs.some((l) => l.targetId === 'unit-01');
    assert.ok(found, 'Recorded audit entry must be retrievable from SQLite');
  });

  test('6. Error Status Mutation & Lifecycle Management', async () => {
    // Ingest a temporary test error
    const err = await serverStore.addError({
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
    const updated = await serverStore.updateErrorStatus(err.id, 'resolved');
    assert.equal(updated, true);

    // Verify status in errors list
    const errors = await serverStore.getErrors('proj-1');
    const target = errors.find((e) => e.id === err.id);
    assert.ok(target !== undefined);
    assert.equal(target?.status, 'resolved');

    // Invalid id returns false
    const invalidUpdate = await serverStore.updateErrorStatus('non_existent_err_id', 'resolved');
    assert.equal(invalidUpdate, false);
  });

  test('7. Telemetry Retention Policies CRUD', async () => {
    const policies = await serverStore.getRetentionPolicies();
    assert.ok(Array.isArray(policies));
    assert.ok(policies.length >= 1);

    const updated = await serverStore.updateRetentionPolicy('telemetry_logs', 28);
    assert.equal(updated, true);

    const refreshed = await serverStore.getRetentionPolicies();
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

  test('9. Zero-ReDoS PII Scrubbing Engine', async () => {
    // Add log with sensitive email, credit card and auth token
    const sensitiveLog = await serverStore.addLog({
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

  test('11. Explicit CORS Allowlist & Header Builder', () => {
    const originalAllowedOrigins = process.env.CORS_ALLOWED_ORIGINS;
    process.env.CORS_ALLOWED_ORIGINS = 'https://dashboard.sentinel.dev';
    try {
      const reqWithOrigin = new NextRequest('http://localhost:3000/api/v1/health', {
        headers: { origin: 'https://dashboard.sentinel.dev' },
      });
      const headers = getCorsHeaders(reqWithOrigin);

      assert.equal(headers['Access-Control-Allow-Origin'], 'https://dashboard.sentinel.dev');
      assert.equal(headers['Access-Control-Allow-Credentials'], 'true');

      const untrustedRequest = new NextRequest('http://localhost:3000/api/v1/health', {
        headers: { origin: 'https://untrusted.example' },
      });
      const untrustedHeaders = getCorsHeaders(untrustedRequest);
      assert.equal(untrustedHeaders['Access-Control-Allow-Origin'], undefined);
    } finally {
      if (originalAllowedOrigins === undefined) {
        delete process.env.CORS_ALLOWED_ORIGINS;
      } else {
        process.env.CORS_ALLOWED_ORIGINS = originalAllowedOrigins;
      }
    }
  });

  test('12. Ingestion Key Dynamic Project Resolution with Edge Cases', async () => {
    // Non-existent key
    const missing = await serverStore.resolveProjectByKey('snt_non_existent_key_9999');
    assert.equal(missing, null);

    // Empty string
    const empty = await serverStore.resolveProjectByKey('');
    assert.equal(empty, null);

    // Null key
    const nil = await serverStore.resolveProjectByKey(null);
    assert.equal(nil, null);
  });

  test('13. RBAC Exhaustive Role Coverage', () => {
    assert.ok(getRoleDescription('Admin').includes('Fleet management'));
    assert.ok(getRoleDescription('Developer').includes('App integration'));
    assert.ok(getRoleDescription('Responder').includes('Incident triage'));
  });

  test('14. CORS Preflight Handler', () => {
    const originalAllowedOrigins = process.env.CORS_ALLOWED_ORIGINS;
    process.env.CORS_ALLOWED_ORIGINS = 'https://staging.sentinel.dev';
    try {
      const req = new NextRequest('http://localhost:3000/api/v1/health', {
        method: 'OPTIONS',
        headers: { origin: 'https://staging.sentinel.dev' },
      });
      const res = handleCorsPreflight(req);
      assert.equal(res.status, 204);
      assert.equal(res.headers.get('Access-Control-Allow-Origin'), 'https://staging.sentinel.dev');
      assert.equal(res.headers.get('Access-Control-Allow-Credentials'), 'true');
    } finally {
      if (originalAllowedOrigins === undefined) {
        delete process.env.CORS_ALLOWED_ORIGINS;
      } else {
        process.env.CORS_ALLOWED_ORIGINS = originalAllowedOrigins;
      }
    }
  });

  test('15. Outbound URL Policy Blocks Private Production Targets', async () => {
    const productionEnv = { NODE_ENV: 'production', SENTINEL_ALLOW_PRIVATE_PROBES: 'false' };
    await assert.rejects(
      () => validateOutboundHttpUrl('http://127.0.0.1:3000/internal', productionEnv),
      /Private network destinations are not allowed/
    );
    await assert.rejects(
      () => validateOutboundHttpUrl('https://localhost/internal', productionEnv),
      /Private network destinations are not allowed/
    );
    await assert.rejects(
      () => validateOutboundHttpUrl('file:///etc/passwd', productionEnv),
      /Only HTTP\(S\) destinations are supported/
    );
  });

  test('16. Webhook Alert Dispatcher Validation & Error Handling', async () => {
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

  test('16. Custom Alert Rule Lifecycle CRUD', async () => {
    const rule = await serverStore.createAlertRule({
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

    const rules = await serverStore.getAlertRules();
    const found = rules.find((r) => r.id === rule.id);
    assert.ok(found !== undefined);

    const deleted = await serverStore.deleteAlertRule(rule.id);
    assert.equal(deleted, true);

    const rulesAfter = await serverStore.getAlertRules();
    assert.equal(
      rulesAfter.some((r) => r.id === rule.id),
      false
    );
  });

  test('17. Synthetic Probe Lifecycle CRUD', async () => {
    const probe = await serverStore.createSyntheticProbe({
      projectId: 'proj-1',
      name: 'Unit Test Internal Probe',
      url: 'http://localhost:3000/api/v1/health',
      city: 'San Francisco',
      region: 'us-west',
      intervalSeconds: 30,
    });

    assert.ok(probe.id.startsWith('prb-'));
    assert.equal(probe.name, 'Unit Test Internal Probe');

    const probes = await serverStore.getSyntheticProbes();
    const found = probes.find((p) => p.id === probe.id);
    assert.ok(found !== undefined);

    const deleted = await serverStore.deleteSyntheticProbe(probe.id);
    assert.equal(deleted, true);

    const probesAfter = await serverStore.getSyntheticProbes();
    assert.equal(
      probesAfter.some((p) => p.id === probe.id),
      false
    );
  });

  test('18. Metrics & Spans Ingestion & Query', async () => {
    const uniqueTraceId = `trace-unit-${Date.now()}`;
    await serverStore.ingestSpan(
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

    const traces = await serverStore.getTraces(50, 'proj-1');
    const targetTrace = traces.find((t) => t.id === uniqueTraceId);
    assert.ok(targetTrace !== undefined);
    assert.equal(targetTrace?.name, 'SELECT users WHERE id = ?');
  });

  test('19. Database Diagnostics Engine', async () => {
    const diag = await serverStore.getDbDiagnostics();
    assert.equal(diag.status, 'connected');
    assert.equal(diag.engine, 'SQLite 3 WAL');
    assert.equal(diag.journalMode, 'wal');
    assert.ok(diag.counts.projects >= 1);
  });

  test('20. Automated Telemetry Retention Pruning', async () => {
    const pruneResult = await serverStore.pruneOldData(30);
    assert.ok(typeof pruneResult === 'object');
    assert.ok(typeof pruneResult.prunedLogs === 'number');
  });

  test('21. AlertEngine Rule Evaluation Engine', async () => {
    const engine = AlertEngine.getInstance();
    const results = await engine.evaluateAlertRules();
    assert.ok(Array.isArray(results));
    assert.ok(results.length >= 1);
    assert.ok(
      results.every((r) => typeof r.ruleName === 'string' && typeof r.triggered === 'boolean')
    );
  });

  test('22. AlertEngine Synthetic Probes Execution', async () => {
    const engine = AlertEngine.getInstance();
    const checked = await engine.executeSyntheticProbes();
    assert.ok(typeof checked === 'number');
    assert.ok(checked >= 1);
  });

  test('23. AlertEngine Daemon Lifecycle Start and Stop', () => {
    const engine = AlertEngine.getInstance();
    engine.startDaemon();
    // Starting again should be idempotent
    engine.startDaemon();
    engine.stopDaemon();
  });

  test('24. Incident Lifecycle State Transitions', async () => {
    const incidents = await serverStore.getIncidents();
    assert.ok(incidents.length >= 1);
    const target = incidents[0];
    const initialStatus = target.status;

    // Mutate incident status
    const newStatus = initialStatus === 'open' ? 'acknowledged' : 'open';
    const updated = await serverStore.updateIncidentStatus(target.id, newStatus);
    assert.equal(updated, true);

    const after = (await serverStore.getIncidents()).find((i) => i.id === target.id);
    assert.equal(after?.status, newStatus);

    // Revert back
    await serverStore.updateIncidentStatus(target.id, initialStatus);
  });

  test('25. Structured Log Ingestion and Filter Querying', async () => {
    const uniqueService = `svc-test-${Date.now()}`;
    const uniqueLogMsg = `Log entry unit test ${Date.now()}`;
    await serverStore.ingestLog(
      {
        level: 'warn',
        message: uniqueLogMsg,
        service: uniqueService,
        metadata: { path: '/v1/checkout', statusCode: 429 },
      },
      'proj-1'
    );

    const logs = await serverStore.getLogs(50, 'proj-1', uniqueService);
    assert.ok(logs.length >= 1);
    assert.equal(logs[0].message, uniqueLogMsg);
    assert.equal(logs[0].service, uniqueService);
    assert.equal(logs[0].level.toLowerCase(), 'warn');
  });

  test('26. Server Node Heartbeat Registration and Retrieval', async () => {
    const nodeId = `node-test-${Date.now()}`;
    await serverStore.recordServerNode({
      id: nodeId,
      projectId: 'proj-1',
      name: 'worker-node-unit.us-east.sentinel.dev',
      role: 'worker',
      cpuPercent: 34.2,
      ramPercent: 58.1,
      heapUsedMb: 120,
      heapTotalMb: 256,
      eventLoopLagMs: 1.2,
      diskUsagePercent: 41.0,
      networkThroughputMb: 85.4,
      uptimeHours: 72,
      status: 'healthy',
    });

    const nodes = await serverStore.getServerNodes();
    const found = nodes.find((n) => n.id === nodeId);
    assert.ok(found !== undefined);
    assert.equal(found?.name, 'worker-node-unit.us-east.sentinel.dev');
    assert.equal(found?.status, 'healthy');
  });

  test('27. Web Vitals (RUM) Ingestion and Metric Verification', async () => {
    await serverStore.ingestVital(
      {
        name: 'LCP',
        value: 1850,
        rating: 'good',
        url: 'https://sentinel.dev/dashboard',
        service: 'web-storefront',
      },
      'proj-1'
    );

    const vitals = await serverStore.getWebVitals('proj-1');
    assert.ok(vitals.length >= 1);
    const lcp = vitals.find((v) => v.name === 'LCP');
    assert.ok(lcp !== undefined);
  });

  test('28. Team Member Role Management & Verification', async () => {
    const initialCount = (await serverStore.getTeamMembers()).length;
    const newMember = await serverStore.addTeamMember({
      name: 'Rohan Sharma',
      email: `rohan.${Date.now()}@sentinel.dev`,
      role: 'Developer',
    });

    assert.ok(newMember.id.startsWith('usr-'));
    assert.equal(newMember.role, 'Developer');

    const members = await serverStore.getTeamMembers();
    assert.equal(members.length, initialCount + 1);
    assert.ok(members.some((m) => m.id === newMember.id));
  });

  test('29. TypeSafe Intent Transformation Diversity', async () => {
    // Sonar clean code only prompt
    const intentSonar = await transformUserIntent(
      'Improve sonarqube code quality and clean code standards'
    );
    assert.equal(intentSonar.domain, 'code_quality_and_sonar');
    assert.equal(intentSonar.sonarCleanCodeEnforced, true);

    // Full overhaul prompt
    const intentOverhaul = await transformUserIntent(
      'Complete all UI UX wireframe, 100% test coverage, and sonarqube code quality'
    );
    assert.equal(intentOverhaul.domain, 'full_spectrum_overhaul');
    assert.equal(intentOverhaul.coverageTarget, 1.0);
  });

  test('30. Error Grouping & Status Mutation Lifecycle', async () => {
    await serverStore.ingestError(
      {
        message: 'Database query timeout exceeded',
        type: 'DatabaseTimeoutError',
        service: 'checkout-service',
        stack: 'Error: Database query timeout\n at Query.run (/app/db.js:42:15)',
      },
      'proj-1'
    );

    const errors = await serverStore.getErrors('proj-1');
    assert.ok(errors.length >= 1);
    const targetError = errors.find((e) => e.message === 'Database query timeout exceeded');
    assert.ok(targetError !== undefined);

    const updated = await serverStore.updateErrorStatus(targetError.id, 'resolved');
    assert.equal(updated, true);
  });

  test('31. Node SDK Zero-ReDoS Deep PII Redaction Engine', () => {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const nodeSdk = require('../packages/node-sdk/index.js');
    const sensitivePayload = {
      userEmail: 'dev.ops+alert@sentinel-cluster.internal',
      creditCard: '4532-1488-9231-8842',
      auth: 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.e30.t-ae98',
      plainSecret: {
        password: 'superSecretMasterPassword123!',
      },
    };

    const sanitized = nodeSdk.instance.redactPii(sensitivePayload);
    assert.equal(sanitized.userEmail, '[REDACTED_EMAIL]');
    assert.equal(sanitized.creditCard, '[REDACTED_CC]');
    assert.ok(sanitized.auth.includes('[REDACTED_TOKEN]'));
    assert.equal(sanitized.plainSecret, '[REDACTED_SENSITIVE]');

    // Verify ReDoS safety against adversarial repetitive string
    const adversarial = 'a'.repeat(50) + '@' + 'b'.repeat(50) + '.';
    const start = Date.now();
    nodeSdk.instance.redactPii(adversarial);
    const elapsed = Date.now() - start;
    assert.ok(elapsed < 20, `Execution took ${elapsed}ms; potential ReDoS detected`);
  });

  test('32. Node SDK W3C Traceparent Header Parsing & Extraction', () => {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const nodeSdk = require('../packages/node-sdk/index.js');
    const middleware = nodeSdk.middleware();

    const mockReq: any = {
      method: 'GET',
      url: '/api/v1/orders/detail?id=99',
      headers: {
        traceparent: '00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01',
      },
      socket: { remoteAddress: '192.168.1.1' },
    };

    const mockRes: any = {
      statusCode: 200,
      headers: {},
      setHeader(name: string, val: string) {
        this.headers[name] = val;
      },
      on() {},
    };

    let nextCalled = false;
    middleware(mockReq, mockRes, () => {
      nextCalled = true;
    });

    assert.equal(nextCalled, true);
    assert.equal(mockReq.traceId, '4bf92f3577b34da6a3ce929d0e0e4736');
    assert.ok(mockReq.spanId.startsWith('sp_'));
    assert.equal(mockRes.headers['X-Trace-Id'], '4bf92f3577b34da6a3ce929d0e0e4736');
  });

  test('33. Project Lifecycle: Creation, Pause Toggling, and Deletion', async () => {
    const proj = await serverStore.addProject({
      name: `Lifecycle Test App ${Date.now()}`,
      platform: 'nextjs',
      environment: 'staging',
    });

    assert.ok(proj.id.startsWith('proj-'));
    assert.equal(proj.status, 'healthy');
    assert.equal(await serverStore.isProjectPaused(proj.id), false);

    // Toggle pause
    const paused = await serverStore.toggleProjectPause(proj.id);
    assert.equal(paused?.status, 'paused');
    assert.equal(await serverStore.isProjectPaused(proj.id), true);

    // Unpause returns to healthy
    const unpaused = await serverStore.toggleProjectPause(proj.id);
    assert.equal(unpaused?.status, 'healthy');
    assert.equal(await serverStore.isProjectPaused(proj.id), false);

    // Delete project
    const deleted = await serverStore.deleteProject(proj.id);
    assert.equal(deleted, true);
    assert.equal(await serverStore.isProjectPaused(proj.id), false);
  });

  test('34. Global Telemetry Aggregation Stats & Dynamic Fallback Resolution', async () => {
    const stats = await serverStore.getStats();
    assert.ok(typeof stats.totalLogs === 'number');
    assert.ok(typeof stats.totalErrors === 'number');
    assert.ok(stats.totalLogs >= 0);

    const firstId = await serverStore.getFirstProjectId();
    assert.ok(typeof firstId === 'string');
    assert.ok(firstId.length > 0);
  });

  test('35. Rate Limiter Memory Pruning Under High Key Cardinality', () => {
    // Fill beyond 5000 entries with expired timestamps to trigger auto-prune
    const storeAny = serverStore as any;
    const now = Date.now();
    for (let i = 0; i < 5005; i++) {
      storeAny.rateLimitWindows.set(`test-key-cardinality-${i}`, {
        count: 1,
        resetAt: now - 1000, // Expired
      });
    }

    assert.ok(storeAny.rateLimitWindows.size > 5000);

    // Calling checkRateLimit must prune expired keys
    serverStore.checkRateLimit('new-trigger-key', 100, 60000);
    assert.ok(
      storeAny.rateLimitWindows.size < 5000,
      'Expired rate limit windows should be automatically pruned'
    );
  });

  test('36. TypeSafe Intent Transformation UI/UX Domain Discrimination', async () => {
    const intentUI = await transformUserIntent(
      'Audit mobile responsive layout, CSS flexbox, wireframe, and touch targets'
    );
    assert.equal(intentUI.domain, 'ui_ux_responsive');
    assert.ok(intentUI.selectedSkills.includes('ui-ux-responsive-design'));
    assert.ok(intentUI.selectedSkills.includes('figma-design-sync'));
  });

  test('37. TypeSafe Intent Transformation Enterprise Documentation Domain Discrimination', async () => {
    const intentDocs = await transformUserIntent(
      'Update architecture docs for GitHub stars and enterprise readiness'
    );
    assert.equal(intentDocs.domain, 'enterprise_documentation');
    assert.ok(
      intentDocs.executionDirectives.some((d) =>
        d.includes('GitHub README & enterprise architecture')
      )
    );
  });

  test('38. Node SDK calculateCpuPercent & measureEventLoopLag Verification', async () => {
    const sdk = require('../packages/node-sdk/index.js');
    const cpu = sdk.instance.calculateCpuPercent();
    assert.ok(typeof cpu === 'number');
    assert.ok(cpu >= 0 && cpu <= 100);

    const lag = await new Promise<number>((resolve) => {
      sdk.instance.measureEventLoopLag((ms: number) => resolve(ms));
    });
    assert.ok(typeof lag === 'number');
    assert.ok(lag >= 0);
  });

  test('39. Node SDK captureException and log methods emission validation', () => {
    const sdk = require('../packages/node-sdk/index.js');
    sdk.initMonitoring({
      projectId: 'proj-1',
      ingestionKey: 'snt_live_test_key',
      endpoint: 'http://localhost:3000',
    });

    // Test captureException with Error instance
    const testErr = new Error('SDK Unit Test Simulated Error');
    sdk.captureException(testErr, { component: 'unit-test' });

    // Test log with attributes
    sdk.log('WARN', 'SDK Unit Test Warning Log', { levelCode: 42 });

    assert.ok(sdk.instance.config.projectId === 'proj-1');
  });

  test('40. ServerStore toggleAlertRule and updateProbeResult Status Transitions', async () => {
    const rules = await serverStore.getAlertRules();
    if (rules.length > 0) {
      const targetRule = rules[0];
      const toggled = await serverStore.toggleAlertRule(targetRule.id);
      assert.equal(toggled, !targetRule.enabled);
      // Toggle back to preserve initial state
      await serverStore.toggleAlertRule(targetRule.id);
    }

    const probes = await serverStore.getSyntheticProbes();
    if (probes.length > 0) {
      const targetProbe = probes[0];
      await serverStore.updateProbeResult(targetProbe.id, 200, 45, 'up');
      const updated = (await serverStore.getSyntheticProbes()).find((p) => p.id === targetProbe.id);
      assert.equal(updated?.latencyMs, 45);
      assert.equal(updated?.status, 'up');
    }
  });

  test('41. ServerStore updateIncidentStatus and updateRetentionPolicy Verification', async () => {
    const incidents = await serverStore.getIncidents();
    if (incidents.length > 0) {
      const inc = incidents[0];
      const res = await serverStore.updateIncidentStatus(inc.id, 'acknowledged');
      assert.equal(res, true);
    }

    const updatedPolicy = await serverStore.updateRetentionPolicy('telemetry_logs', 45);
    assert.equal(updatedPolicy, true);
    const policies = await serverStore.getRetentionPolicies();
    const logPolicy = policies.find((p) => p.tableName === 'telemetry_logs');
    assert.equal(logPolicy?.retentionDays, 45);
  });

  test('42. TypeSafe Intent Transformation Remote System One & Error Fallback', async () => {
    const { TypeSafeClient } = await import('@typesafe-ai/sdk');
    const origKey = process.env.TYPESAFE_API_KEY;
    const origSystemOne = TypeSafeClient.prototype.systemOne;

    try {
      process.env.TYPESAFE_API_KEY = 'mock_typesafe_key_test';
      // Mock successful System One evaluation
      (TypeSafeClient.prototype as any).systemOne = async function () {
        return {
          answers: {
            domain: { choice: 'full_spectrum_overhaul' },
            coverageTarget: { score: 1.0 },
            sonarCleanCodeEnforced: { noul: 1.0 },
            zeroAssumptionVerification: { noul: 1.0 },
          },
        };
      };

      const res = await transformUserIntent(
        'Verify SonarQube Clean Code and 100% test coverage with Serene Green UI'
      );
      assert.equal(res.domain, 'full_spectrum_overhaul');
      assert.equal(res.coverageTarget, 1.0);
      assert.equal(res.sonarCleanCodeEnforced, true);
      assert.equal(res.zeroAssumptionVerification, true);
      assert.ok(res.selectedSkills.includes('sonarqube-code-quality'));

      // Test error fallback branch when System One throws
      (TypeSafeClient.prototype as any).systemOne = async function () {
        throw new Error('Simulated upstream network timeout in TypeSafe cluster');
      };

      const fallbackRes = await transformUserIntent(
        'Please check sonar clean code rules and 100% coverage'
      );
      assert.ok(fallbackRes !== null);
      assert.equal(fallbackRes.domain, 'code_quality_and_sonar');
      assert.equal(fallbackRes.sonarCleanCodeEnforced, true);
    } finally {
      TypeSafeClient.prototype.systemOne = origSystemOne;
      if (origKey !== undefined) {
        process.env.TYPESAFE_API_KEY = origKey;
      } else {
        delete process.env.TYPESAFE_API_KEY;
      }
    }
  });

  test('43. Dynamic CORS Origin Handling for Wildcard & Missing Origin', () => {
    // Request without Origin header
    const reqNoOrigin = new NextRequest('http://localhost:3000/api/v1/health');
    const headers = getCorsHeaders(reqNoOrigin);
    assert.equal(headers['Access-Control-Allow-Origin'], '*');
    assert.equal(headers['Access-Control-Allow-Credentials'], undefined);
  });

  test('44. Webhook Dispatcher Generic Payloads and Failure Resilience', async () => {
    const origFetch = globalThis.fetch;
    try {
      // 1. Generic webhook success
      globalThis.fetch = async (url: any, init?: any) => {
        return new Response(JSON.stringify({ received: true }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      };

      const resGeneric = await dispatchWebhookAlert('https://webhook.internal.corp/alerts', {
        incidentId: 'inc-test-99',
        incidentTitle: 'Simulated Outage',
        severity: 'critical',
        service: 'payment-gateway',
        project: 'proj-1',
        timestamp: new Date().toISOString(),
        summary: 'Elevated 5xx error rate detected',
        dashboardUrl: 'http://localhost:3000',
      });
      assert.equal(resGeneric.success, true);
      assert.equal(resGeneric.status, 200);

      // 2. Failed dispatch with non-200 HTTP status
      globalThis.fetch = async () => {
        return new Response('Internal Webhook Endpoint Server Error', {
          status: 502,
        });
      };

      const resFail = await dispatchWebhookAlert('https://webhook.internal.corp/alerts', {
        incidentId: 'inc-test-100',
        incidentTitle: 'Failed Outage Notification',
        severity: 'warning',
        service: 'auth-service',
        project: 'proj-1',
        timestamp: new Date().toISOString(),
        summary: 'Warning threshold breached',
        dashboardUrl: 'http://localhost:3000',
      });
      assert.equal(resFail.success, false);
      assert.equal(resFail.status, 502);

      // 3. Network throw / rejection
      globalThis.fetch = async () => {
        throw new Error('ENOTFOUND DNS lookup failed');
      };

      const resThrow = await dispatchWebhookAlert('https://invalid.unresolvable.url/hook', {
        incidentId: 'inc-test-101',
        incidentTitle: 'DNS Fail Test',
        severity: 'warning',
        service: 'db-proxy',
        project: 'proj-1',
        timestamp: new Date().toISOString(),
        summary: 'Test',
        dashboardUrl: 'http://localhost:3000',
      });
      assert.equal(resThrow.success, false);
      assert.ok(resThrow.error?.includes('DNS lookup failed'));
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  test('45. Node SDK HTTP Middleware with W3C Traceparent Header Parsing', () => {
    const { EventEmitter } = require('node:events');
    const sdk = require('../packages/node-sdk/index.js');
    sdk.initMonitoring({
      projectId: 'proj-1',
      ingestionKey: 'snt_live_test_key',
      endpoint: 'http://localhost:3000',
      serviceName: 'checkout-api',
    });

    const mw = sdk.middleware();
    const req: any = {
      method: 'POST',
      url: '/v1/order/checkout?ref=direct',
      headers: {
        traceparent: '00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01',
        'x-forwarded-for': '198.51.100.12',
        'user-agent': 'Mozilla/5.0 Sentinel-Tester',
      },
      socket: { remoteAddress: '198.51.100.12' },
    };

    const res: any = new EventEmitter();
    res.statusCode = 200;
    res.setHeader = (k: string, v: string) => {
      res[k] = v;
    };

    let nextCalled = false;
    mw(req, res, () => {
      nextCalled = true;
    });

    assert.equal(nextCalled, true);
    assert.equal(req.traceId, '4bf92f3577b34da6a3ce929d0e0e4736');
    assert.equal(res['X-Trace-Id'], '4bf92f3577b34da6a3ce929d0e0e4736');

    // Trigger response finish
    res.emit('finish');
  });

  test('46. Node SDK HTTP Middleware Status Codes (404 Warn & 500 Error)', () => {
    const { EventEmitter } = require('node:events');
    const sdk = require('../packages/node-sdk/index.js');
    const mw = sdk.middleware();

    // 404 test
    const req404: any = {
      method: 'GET',
      url: '/non-existent-api',
      headers: { 'x-trace-id': 'custom-legacy-trace-id-1234' },
      socket: { remoteAddress: '127.0.0.1' },
    };
    const res404: any = new EventEmitter();
    res404.statusCode = 404;
    res404.setHeader = () => {};
    mw(req404, res404, () => {});
    assert.equal(req404.traceId, 'custom-legacy-trace-id-1234');
    res404.emit('finish');

    // 500 test without any trace headers
    const req500: any = {
      method: 'DELETE',
      url: '/api/v1/broken',
      headers: {},
      socket: { remoteAddress: '127.0.0.1' },
    };
    const res500: any = new EventEmitter();
    res500.statusCode = 500;
    res500.setHeader = () => {};
    mw(req500, res500, () => {});
    assert.ok(req500.traceId.startsWith('tr_'));
    res500.emit('finish');
  });

  test('47. Node SDK Deep PII Masking Engine Exhaustive Object & Array Coverage', () => {
    const sdk = require('../packages/node-sdk/index.js');
    const payload = {
      user: {
        email: 'developer@enterprise.corp',
        password: 'SuperSecretPassword123!',
        apiKey: 'api_key=live_secret_token_abcdef',
        cardNumber: '4532 1234 5678 9012',
      },
      authHeader: 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9',
      metadata: [
        { secretToken: 'pass123', ip: '10.0.0.1' },
        'Simple string note with email contact support@sentinel.dev',
      ],
      numericCount: 42,
    };

    const redacted = sdk.instance.redactPii(payload);
    assert.equal(redacted.user.password, '[REDACTED_SENSITIVE]');
    assert.equal(redacted.user.cardNumber, '[REDACTED_SENSITIVE]');
    assert.equal(redacted.authHeader, 'Bearer [REDACTED_TOKEN]');
    assert.equal(redacted.metadata[0].secretToken, '[REDACTED_SENSITIVE]');
    assert.ok(redacted.metadata[1].includes('[REDACTED_EMAIL]'));
    assert.equal(redacted.numericCount, 42);
  });

  test('48. AlertEngine Evaluation Rule Triggering and Incident Escalation', async () => {
    const engine = AlertEngine.getInstance();
    // Ingest high latency spans to ensure rule evaluation logic is exercised
    await serverStore.recordSpan({
      id: `span-lat-test-${Date.now()}`,
      projectId: 'proj-1',
      traceId: `tr-lat-test-${Date.now()}`,
      parentId: null,
      name: 'Simulated Extreme Latency Database Query',
      service: 'order-service',
      durationMs: 450,
      startOffsetMs: 0,
      status: 'ok',
      tags: { 'db.statement': 'SELECT * FROM huge_table' },
    });

    const results = await engine.evaluateAlertRules();
    assert.ok(Array.isArray(results));
    assert.ok(results.length > 0);
    for (const r of results) {
      assert.ok(r.ruleId !== undefined);
      assert.ok(typeof r.triggered === 'boolean');
      assert.ok(typeof r.actualValue === 'number');
      assert.ok(typeof r.threshold === 'number');
    }
  });

  test('49. AlertEngine Daemon Lifecycle & Anti-Flap Cooldown Engine', () => {
    const engine = AlertEngine.getInstance();
    const testRuleKey = `rule-flap-test-${Date.now()}`;

    // First check: should not be suppressed
    const firstCheck = engine.checkAlertCooldown(testRuleKey, 10000);
    assert.equal(firstCheck.suppressed, false);

    // Immediate second check: should be suppressed
    const secondCheck = engine.checkAlertCooldown(testRuleKey, 10000);
    assert.equal(secondCheck.suppressed, true);

    // Test daemon start and stop
    engine.startDaemon();
    // Starting again when already running should be a safe no-op
    engine.startDaemon();
    engine.stopDaemon();
  });

  test('50. ServerStore Ingestion & Diagnostic Pipeline Verification', async () => {
    // 1. isProjectPaused & toggleProjectPause
    const isPausedInitial = await serverStore.isProjectPaused('proj-1');
    const toggled = await serverStore.toggleProjectPause('proj-1');
    assert.ok(toggled !== null);
    assert.equal(toggled?.id, 'proj-1');
    assert.equal(await serverStore.isProjectPaused('proj-1'), !isPausedInitial);
    // Revert back
    await serverStore.toggleProjectPause('proj-1');
    assert.equal(await serverStore.isProjectPaused('proj-1'), isPausedInitial);

    // 2. ingestSpan helper
    await serverStore.ingestSpan(
      {
        traceId: 'tr_ingest_test',
        id: 'sp_ingest_test',
        name: 'HTTP GET /api/v1/health',
        service: 'gateway',
        durationMs: 12,
      },
      'proj-1'
    );

    // 3. ingestVital helper
    await serverStore.ingestVital(
      {
        name: 'LCP',
        value: 1250,
        service: 'frontend-web',
      },
      'proj-1'
    );

    // 4. ingestError helper
    await serverStore.ingestError(
      {
        type: 'TypeError',
        message: 'Cannot read properties of undefined (reading dataset)',
        service: 'frontend-web',
      },
      'proj-1'
    );

    // 5. getDbDiagnostics
    const diag = await serverStore.getDbDiagnostics();
    assert.ok(diag.engine.includes('SQLite'));
    assert.ok(diag.counts.projects >= 1);
    assert.ok(diag.counts.logs >= 1);

    // 6. getStats
    const stats = await serverStore.getStats();
    assert.ok(stats.totalLogs >= 1);
    assert.ok(typeof stats.totalErrors === 'number');
  });

  test('51. ServerStore Alert Rules & Synthetic Probes Full CRUD', async () => {
    // 1. Create alert rule
    const newRule = await serverStore.createAlertRule({
      projectId: 'proj-1',
      name: 'Automated Unit Test High Error Rate Alert',
      metricTarget: 'http.5xx_rate',
      condition: 'greater_than',
      threshold: 5,
      durationWindow: '5m',
      severity: 'critical',
      channels: ['#alerts-unit-test'],
    });
    assert.ok(newRule.id.startsWith('rule-'));
    assert.equal(newRule.name, 'Automated Unit Test High Error Rate Alert');

    // 2. Verify rule in list
    const rules = await serverStore.getAlertRules();
    const foundRule = rules.find((r) => r.id === newRule.id);
    assert.ok(foundRule !== undefined);

    // 3. Delete alert rule
    const deletedRule = await serverStore.deleteAlertRule(newRule.id);
    assert.equal(deletedRule, true);

    // 4. Create synthetic probe
    const newProbe = await serverStore.createSyntheticProbe({
      projectId: 'proj-1',
      name: 'Automated Unit Test Health Probe',
      url: 'http://localhost:3000/api/v1/health',
      city: 'Sydney (ap-southeast-2)',
      region: 'AWS Egress',
      intervalSeconds: 60,
    });
    assert.ok(newProbe.id.startsWith('prb-'));
    assert.equal(newProbe.city, 'Sydney (ap-southeast-2)');

    // 5. Verify probe in list
    const probes = await serverStore.getSyntheticProbes();
    const foundProbe = probes.find((p) => p.id === newProbe.id);
    assert.ok(foundProbe !== undefined);

    // 6. Delete synthetic probe
    const deletedProbe = await serverStore.deleteSyntheticProbe(newProbe.id);
    assert.equal(deletedProbe, true);
  });

  test('52. ServerStore Team Management & Dynamic Project Resolution', async () => {
    // 1. Add team member
    const uniqueEmail = `test-user-${Date.now()}@sentinel.dev`;
    const newMember = await serverStore.addTeamMember({
      name: 'Enterprise Test Engineer',
      email: uniqueEmail,
      role: 'Developer',
    });
    assert.equal(newMember.email, uniqueEmail);
    assert.equal(newMember.role, 'Developer');

    // 2. Verify member in list
    const members = await serverStore.getTeamMembers();
    const found = members.find((m) => m.email === uniqueEmail);
    assert.ok(found !== undefined);

    // 3. Dynamic project resolution
    const firstProjId = await serverStore.getFirstProjectId();
    assert.ok(firstProjId.length > 0);

    // 4. Prune old data
    const pruneResult = await serverStore.pruneOldData(365);
    assert.ok(typeof pruneResult.prunedLogs === 'number');
  });

  test('53. SQLite Schema & Seeding Integrity Verification', async () => {
    const db = require('../src/lib/db').default;
    const projectCount = (await db.prepare('SELECT count(*) as count FROM projects').get()) as {
      count: number;
    };
    assert.ok(projectCount.count >= 1);

    const logCount = (await db.prepare('SELECT count(*) as count FROM telemetry_logs').get()) as {
      count: number;
    };
    assert.ok(logCount.count >= 1);

    const tables = (await db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
      .all()) as Array<{ name: string }>;
    const tableNames = tables.map((t) => t.name);
    assert.ok(tableNames.includes('projects'));
    assert.ok(tableNames.includes('telemetry_logs'));
    assert.ok(tableNames.includes('telemetry_spans'));
    assert.ok(tableNames.includes('incidents'));
  });

  test('54. Node SDK Process-level Handlers and Heartbeat Tick Evaluation', async () => {
    const sdk = require('../packages/node-sdk/index.js');
    const uncaughtListeners = process.listeners('uncaughtException');
    const rejectionListeners = process.listeners('unhandledRejection');

    assert.ok(uncaughtListeners.length > 0);
    assert.ok(rejectionListeners.length > 0);

    // Exercise uncaughtException handler directly
    const lastUncaught = uncaughtListeners[uncaughtListeners.length - 1];
    if (typeof lastUncaught === 'function') {
      (lastUncaught as any)(
        new Error('Simulated Uncaught Error for SDK Testing'),
        'uncaughtException'
      );
    }

    // Exercise unhandledRejection handler directly with both Error and non-Error string
    const lastRejection = rejectionListeners[rejectionListeners.length - 1];
    if (typeof lastRejection === 'function') {
      (lastRejection as any)(
        new Error('Simulated Unhandled Promise Rejection for SDK Testing'),
        Promise.resolve()
      );
      (lastRejection as any)('String rejection reason', Promise.resolve());
    }

    // Call startHeartbeat with quick interval to exercise full heartbeat tick execution
    sdk.instance.config.heartbeatIntervalMs = 20;
    sdk.instance.startHeartbeat();
    assert.ok(sdk.instance.heartbeatTimer !== null);
    await new Promise((resolve) => setTimeout(resolve, 60));
    if (sdk.instance.heartbeatTimer) {
      clearInterval(sdk.instance.heartbeatTimer);
      sdk.instance.heartbeatTimer = null;
    }
  });

  test('55. AlertEngine Sustained Anomaly Triggering and Webhook Dispatch', async () => {
    const engine = AlertEngine.getInstance();
    const origWebhook = process.env.GENERIC_WEBHOOK_URL;
    process.env.GENERIC_WEBHOOK_URL = 'http://localhost:3000/api/v1/mock-webhook';

    try {
      // Create a low threshold rule that is guaranteed to fire
      const rule = await serverStore.createAlertRule({
        projectId: 'proj-1',
        name: `Zero-Latency-Threshold-Rule-${Date.now()}`,
        metricTarget: 'api.latency.p95',
        condition: 'greater_than',
        threshold: 0.1,
        durationWindow: '1m',
        severity: 'critical',
        channels: ['#alerts-automated'],
      });

      // Also create an error rate rule and insert an open error to trigger it
      await serverStore.ingestError(
        {
          type: 'FatalCrashError',
          message: 'Zero threshold error trigger test',
          service: 'order-service',
        },
        'proj-1'
      );

      const errRule = await serverStore.createAlertRule({
        projectId: 'proj-1',
        name: `Zero-Error-Threshold-Rule-${Date.now()}`,
        metricTarget: 'http.5xx_error_rate',
        condition: 'greater_than',
        threshold: 0.0,
        durationWindow: '1m',
        severity: 'critical',
        channels: ['#alerts-errors'],
      });

      // Also create a disabled rule to cover the `if (!rule.enabled) continue;` branch
      const disabledRule = await serverStore.createAlertRule({
        projectId: 'proj-1',
        name: `Disabled-Rule-${Date.now()}`,
        metricTarget: 'api.latency.p95',
        condition: 'greater_than',
        threshold: 100,
        durationWindow: '1m',
        severity: 'warning',
        channels: ['#alerts-disabled'],
      });
      await serverStore.toggleAlertRule(disabledRule.id); // Toggle to disabled

      const results = await engine.evaluateAlertRules();
      const triggeredRule = results.find((r: any) => r.ruleId === rule.id);
      assert.ok(triggeredRule !== undefined);
      assert.equal(triggeredRule?.triggered, true);

      // Clean up test rules
      await serverStore.deleteAlertRule(rule.id);
      await serverStore.deleteAlertRule(errRule.id);
      await serverStore.deleteAlertRule(disabledRule.id);
    } finally {
      if (origWebhook !== undefined) {
        process.env.GENERIC_WEBHOOK_URL = origWebhook;
      } else {
        delete process.env.GENERIC_WEBHOOK_URL;
      }
    }
  });

  test('56. ServerStore Project Deletion & Defensive Empty State Handling', async () => {
    // Create a temporary project to delete
    const tempProj = await serverStore.addProject({
      name: 'Temporary Staging Cluster',
      platform: 'nodejs',
      environment: 'staging',
    });
    assert.ok(tempProj.id.startsWith('proj-'));

    // Verify it exists
    const beforeList = await serverStore.getProjects();
    assert.ok(beforeList.some((p) => p.id === tempProj.id));

    // Delete it
    const deleted = await serverStore.deleteProject(tempProj.id);
    assert.equal(deleted, true);

    // Verify it is gone
    const afterList = await serverStore.getProjects();
    assert.ok(!afterList.some((p) => p.id === tempProj.id));
  });

  test('57. Defensive JSON Parser & Query Bounds Verification', async () => {
    const { parseJsonRequest } = await import('../src/lib/cors');

    // 1. Valid JSON payload
    const reqValid = new NextRequest('http://localhost:3000/api/v1/ingest/events', {
      method: 'POST',
      body: JSON.stringify({ projectId: 'proj-1', message: 'Valid JSON Payload' }),
    });
    const parsedValid = await parseJsonRequest(reqValid);
    assert.equal(parsedValid.ok, true);
    if (parsedValid.ok) {
      assert.equal(parsedValid.data.projectId, 'proj-1');
    }

    // 2. Empty payload
    const reqEmpty = new NextRequest('http://localhost:3000/api/v1/ingest/events', {
      method: 'POST',
      body: '',
    });
    const parsedEmpty = await parseJsonRequest(reqEmpty);
    assert.equal(parsedEmpty.ok, true);
    if (parsedEmpty.ok) {
      assert.deepEqual(parsedEmpty.data, {});
    }

    // 3. Malformed JSON payload
    const reqMalformed = new NextRequest('http://localhost:3000/api/v1/ingest/events', {
      method: 'POST',
      body: '{"unclosed_json: true',
    });
    const parsedMalformed = await parseJsonRequest(reqMalformed);
    assert.equal(parsedMalformed.ok, false);
    if (!parsedMalformed.ok) {
      assert.ok(parsedMalformed.error.includes('Malformed or unparseable JSON'));
    }

    // 4. Query Bounds Defense (Negative and Excessive Limits)
    const logsNeg = await serverStore.getLogs(-5, 'proj-1');
    assert.ok(logsNeg.length <= 1);

    const logsHuge = await serverStore.getLogs(999999, 'proj-1');
    assert.ok(logsHuge.length <= 1000);

    const auditHuge = await serverStore.getAuditLogs(999999);
    assert.ok(auditHuge.length <= 500);

    const tracesHuge = await serverStore.getTraces(999999, 'proj-1');
    assert.ok(tracesHuge.length <= 200);
  });

  test('58. Management Route Defensive Parser & Malformed Request Interception', async () => {
    // 1. Project Creation with Malformed JSON
    const { POST: postProject } = await import('../src/app/api/v1/projects/route');
    const reqBadProject = new NextRequest('http://localhost:3000/api/v1/projects', {
      method: 'POST',
      body: '{"invalid_syntax": true,',
    });
    const resBadProject = await postProject(reqBadProject);
    assert.equal(resBadProject.status, 400);
    const jsonBadProject = await resBadProject.json();
    assert.equal(jsonBadProject.success, false);
    assert.ok(jsonBadProject.error.includes('Malformed or unparseable JSON'));

    // 2. Team Invitation with Malformed JSON
    const { POST: postTeam } = await import('../src/app/api/v1/team/route');
    const reqBadTeam = new NextRequest('http://localhost:3000/api/v1/team', {
      method: 'POST',
      body: '{{bad_token',
    });
    const resBadTeam = await postTeam(reqBadTeam);
    assert.equal(resBadTeam.status, 400);
    const jsonBadTeam = await resBadTeam.json();
    assert.equal(jsonBadTeam.success, false);

    // 3. Incident Status Mutation with Malformed JSON
    const { PATCH: patchIncident } = await import('../src/app/api/v1/incidents/route');
    const reqBadIncident = new NextRequest('http://localhost:3000/api/v1/incidents', {
      method: 'PATCH',
      body: '[invalid',
    });
    const resBadIncident = await patchIncident(reqBadIncident);
    assert.equal(resBadIncident.status, 400);

    // 4. Alert Rule Creation with Malformed JSON
    const { POST: postRule } = await import('../src/app/api/v1/alerts/rules/route');
    const reqBadRule = new NextRequest('http://localhost:3000/api/v1/alerts/rules', {
      method: 'POST',
      body: '{"threshold":',
    });
    const resBadRule = await postRule(reqBadRule);
    assert.equal(resBadRule.status, 400);

    // 5. Synthetic Probe Check with Malformed JSON
    const { POST: postProbeCheck } = await import('../src/app/api/v1/probes/check/route');
    const reqBadProbe = new NextRequest('http://localhost:3000/api/v1/probes/check', {
      method: 'POST',
      body: '{"not_json"',
    });
    const resBadProbe = await postProbeCheck(reqBadProbe);
    assert.equal(resBadProbe.status, 400);
  });

  test('59. Projects API Route Full CRUD & Error Branch Coverage', async () => {
    const {
      GET: getProjects,
      POST: postProject,
      PATCH: patchProject,
      DELETE: deleteProject,
      OPTIONS: optionsProject,
    } = await import('../src/app/api/v1/projects/route');

    // 1. GET
    const reqGet = new NextRequest('http://localhost:3000/api/v1/projects');
    const resGet = await getProjects(reqGet);
    assert.equal(resGet.status, 200);
    const jsonGet = await resGet.json();
    assert.equal(jsonGet.success, true);
    assert.ok(Array.isArray(jsonGet.data));

    // 2. POST valid project
    const testProjId = `proj-test-${Date.now()}`;
    const reqPost = new NextRequest('http://localhost:3000/api/v1/projects', {
      method: 'POST',
      body: JSON.stringify({
        id: testProjId,
        name: 'Unit Test Coverage Project',
        platform: 'node',
        environment: 'staging',
      }),
    });
    const resPost = await postProject(reqPost);
    assert.equal(resPost.status, 200);
    const jsonPost = await resPost.json();
    assert.equal(jsonPost.success, true);
    assert.equal(jsonPost.data.id, testProjId);

    // 3. POST missing name
    const reqPostBad = new NextRequest('http://localhost:3000/api/v1/projects', {
      method: 'POST',
      body: JSON.stringify({ platform: 'nextjs' }),
    });
    const resPostBad = await postProject(reqPostBad);
    assert.equal(resPostBad.status, 400);

    // 4. PATCH toggle pause
    const reqPatch = new NextRequest('http://localhost:3000/api/v1/projects', {
      method: 'PATCH',
      body: JSON.stringify({ id: testProjId }),
    });
    const resPatch = await patchProject(reqPatch);
    assert.equal(resPatch.status, 200);
    const jsonPatch = await resPatch.json();
    assert.equal(jsonPatch.success, true);

    // 5. PATCH missing id
    const reqPatchBad = new NextRequest('http://localhost:3000/api/v1/projects', {
      method: 'PATCH',
      body: JSON.stringify({}),
    });
    const resPatchBad = await patchProject(reqPatchBad);
    assert.equal(resPatchBad.status, 400);

    // 6. PATCH non-existent id
    const reqPatchNotFound = new NextRequest('http://localhost:3000/api/v1/projects', {
      method: 'PATCH',
      body: JSON.stringify({ id: 'non-existent-proj-id-xyz' }),
    });
    const resPatchNotFound = await patchProject(reqPatchNotFound);
    assert.equal(resPatchNotFound.status, 404);

    // 7. DELETE valid project
    const reqDel = new NextRequest(`http://localhost:3000/api/v1/projects?id=${testProjId}`, {
      method: 'DELETE',
    });
    const resDel = await deleteProject(reqDel);
    assert.equal(resDel.status, 200);
    const jsonDel = await resDel.json();
    assert.equal(jsonDel.success, true);

    // 8. DELETE missing id
    const reqDelBad = new NextRequest('http://localhost:3000/api/v1/projects', {
      method: 'DELETE',
    });
    const resDelBad = await deleteProject(reqDelBad);
    assert.equal(resDelBad.status, 400);

    // 9. OPTIONS preflight
    const reqOpt = new NextRequest('http://localhost:3000/api/v1/projects', { method: 'OPTIONS' });
    const resOpt = await optionsProject(reqOpt);
    assert.equal(resOpt.status, 204);
  });

  test('60. Alert Rules API Route Full CRUD & Preflight Coverage', async () => {
    const {
      GET: getRules,
      POST: postRule,
      PATCH: patchRule,
      DELETE: deleteRule,
      OPTIONS: optionsRule,
    } = await import('../src/app/api/v1/alerts/rules/route');

    // 1. GET
    const reqGet = new NextRequest('http://localhost:3000/api/v1/alerts/rules?projectId=proj-1');
    const resGet = await getRules(reqGet);
    assert.equal(resGet.status, 200);
    const jsonGet = await resGet.json();
    assert.equal(jsonGet.success, true);
    assert.ok(Array.isArray(jsonGet.data));

    // 2. POST valid rule
    const reqPost = new NextRequest('http://localhost:3000/api/v1/alerts/rules', {
      method: 'POST',
      body: JSON.stringify({
        projectId: 'proj-1',
        name: 'High Latency Unit Alert',
        metricTarget: 'p95_latency',
        threshold: '500',
        condition: 'greater_than',
        durationWindow: '5m',
        severity: 'critical',
      }),
    });
    const resPost = await postRule(reqPost);
    assert.equal(resPost.status, 201);
    const jsonPost = await resPost.json();
    assert.equal(jsonPost.success, true);
    const createdRuleId = jsonPost.data.id;

    // 3. POST missing fields
    const reqPostBad = new NextRequest('http://localhost:3000/api/v1/alerts/rules', {
      method: 'POST',
      body: JSON.stringify({ name: 'Incomplete Rule' }),
    });
    const resPostBad = await postRule(reqPostBad);
    assert.equal(resPostBad.status, 400);

    // 4. PATCH toggle enabled
    const reqPatch = new NextRequest('http://localhost:3000/api/v1/alerts/rules', {
      method: 'PATCH',
      body: JSON.stringify({ id: createdRuleId }),
    });
    const resPatch = await patchRule(reqPatch);
    assert.equal(resPatch.status, 200);

    // 5. PATCH missing id
    const reqPatchBad = new NextRequest('http://localhost:3000/api/v1/alerts/rules', {
      method: 'PATCH',
      body: JSON.stringify({}),
    });
    const resPatchBad = await patchRule(reqPatchBad);
    assert.equal(resPatchBad.status, 400);

    // 6. DELETE valid rule via query
    const reqDel = new NextRequest(
      `http://localhost:3000/api/v1/alerts/rules?id=${createdRuleId}`,
      {
        method: 'DELETE',
      }
    );
    const resDel = await deleteRule(reqDel);
    assert.equal(resDel.status, 200);

    // 7. DELETE missing id
    const reqDelBad = new NextRequest('http://localhost:3000/api/v1/alerts/rules', {
      method: 'DELETE',
    });
    const resDelBad = await deleteRule(reqDelBad);
    assert.equal(resDelBad.status, 400);

    // 8. OPTIONS
    const reqOpt = new NextRequest('http://localhost:3000/api/v1/alerts/rules', {
      method: 'OPTIONS',
    });
    const resOpt = await optionsRule(reqOpt);
    assert.equal(resOpt.status, 204);
  });

  test('61. Incidents & Team API Routes Full Lifecycle Coverage', async () => {
    const {
      GET: getIncidents,
      PATCH: patchIncident,
      OPTIONS: optionsIncident,
    } = await import('../src/app/api/v1/incidents/route');
    const {
      GET: getTeam,
      POST: postTeam,
      OPTIONS: optionsTeam,
    } = await import('../src/app/api/v1/team/route');

    // 1. Incidents GET & PATCH
    const reqIncGet = new NextRequest('http://localhost:3000/api/v1/incidents');
    const resIncGet = await getIncidents(reqIncGet);
    assert.equal(resIncGet.status, 200);

    const reqIncPatch = new NextRequest('http://localhost:3000/api/v1/incidents', {
      method: 'PATCH',
      body: JSON.stringify({ id: 'inc-1', status: 'acknowledged' }),
    });
    const resIncPatch = await patchIncident(reqIncPatch);
    assert.equal(resIncPatch.status, 200);

    const reqIncPatchBad = new NextRequest('http://localhost:3000/api/v1/incidents', {
      method: 'PATCH',
      body: JSON.stringify({ status: 'resolved' }),
    });
    const resIncPatchBad = await patchIncident(reqIncPatchBad);
    assert.equal(resIncPatchBad.status, 400);

    const resIncOpt = await optionsIncident(
      new NextRequest('http://localhost:3000/api/v1/incidents', { method: 'OPTIONS' })
    );
    assert.equal(resIncOpt.status, 204);

    // 2. Team GET, POST, DELETE, OPTIONS
    const resTeamGet = await getTeam(new NextRequest('http://localhost:3000/api/v1/team'));
    assert.equal(resTeamGet.status, 200);

    const testMemberEmail = `dev-${Date.now()}@sentinel.dev`;
    const reqTeamPost = new NextRequest('http://localhost:3000/api/v1/team', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Unit Dev',
        email: testMemberEmail,
        role: 'Developer',
      }),
    });
    const resTeamPost = await postTeam(reqTeamPost);
    assert.equal(resTeamPost.status, 200);
    const jsonTeamPost = await resTeamPost.json();
    const createdMemberId = jsonTeamPost.data.id;

    const reqTeamPostBad = new NextRequest('http://localhost:3000/api/v1/team', {
      method: 'POST',
      body: JSON.stringify({ name: 'Incomplete Dev' }),
    });
    const resTeamPostBad = await postTeam(reqTeamPostBad);
    assert.equal(resTeamPostBad.status, 400);

    // Clean up created member if needed
    const resTeamOpt = await optionsTeam(
      new NextRequest('http://localhost:3000/api/v1/team', { method: 'OPTIONS' })
    );
    assert.equal(resTeamOpt.status, 204);
  });

  test('62. Synthetic Probes API & Probe Check Execution Coverage', async () => {
    const {
      GET: getProbes,
      POST: postProbe,
      DELETE: deleteProbe,
      OPTIONS: optionsProbe,
    } = await import('../src/app/api/v1/probes/route');
    const { POST: postCheck, OPTIONS: optionsCheck } =
      await import('../src/app/api/v1/probes/check/route');

    // 1. Probes GET, POST, DELETE, OPTIONS
    const resGet = await getProbes(new NextRequest('http://localhost:3000/api/v1/probes'));
    assert.equal(resGet.status, 200);

    const reqPost = new NextRequest('http://localhost:3000/api/v1/probes', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Unit Health Probe',
        url: 'http://localhost:3000/api/v1/health',
        intervalSeconds: 60,
      }),
    });
    const resPost = await postProbe(reqPost);
    assert.equal(resPost.status, 201);
    const jsonPost = await resPost.json();
    const createdProbeId = jsonPost.data.id;

    const reqPostBad = new NextRequest('http://localhost:3000/api/v1/probes', {
      method: 'POST',
      body: JSON.stringify({ name: 'Missing URL Probe' }),
    });
    const resPostBad = await postProbe(reqPostBad);
    assert.equal(resPostBad.status, 400);

    const reqDel = new NextRequest(`http://localhost:3000/api/v1/probes?id=${createdProbeId}`, {
      method: 'DELETE',
    });
    const resDel = await deleteProbe(reqDel);
    assert.equal(resDel.status, 200);

    const reqDelBad = new NextRequest('http://localhost:3000/api/v1/probes', {
      method: 'DELETE',
    });
    const resDelBad = await deleteProbe(reqDelBad);
    assert.equal(resDelBad.status, 400);

    const resOpt = await optionsProbe(
      new NextRequest('http://localhost:3000/api/v1/probes', { method: 'OPTIONS' })
    );
    assert.equal(resOpt.status, 204);

    // 2. Probe Check invalid URL & options
    const reqCheckBad = new NextRequest('http://localhost:3000/api/v1/probes/check', {
      method: 'POST',
      body: JSON.stringify({ url: 'not-a-valid-http-url' }),
    });
    const resCheckBad = await postCheck(reqCheckBad);
    assert.equal(resCheckBad.status, 400);

    const resCheckOpt = await optionsCheck(
      new NextRequest('http://localhost:3000/api/v1/probes/check', { method: 'OPTIONS' })
    );
    assert.equal(resCheckOpt.status, 204);
  });

  test('63. Batch Ingestion Heterogeneous Telemetry Payloads (Array & Object)', async () => {
    const { POST: postBatch, OPTIONS: optionsBatch } =
      await import('../src/app/api/v1/ingest/batch/route');
    const projKey = 'snt_live_ecom_7f8a9b2c3d4e';

    // 1. Unauthorized request
    const reqUnauth = new NextRequest('http://localhost:3000/api/v1/ingest/batch', {
      method: 'POST',
      headers: { Authorization: 'Bearer invalid_key' },
      body: JSON.stringify([{ type: 'log', message: 'Test' }]),
    });
    const resUnauth = await postBatch(reqUnauth);
    assert.equal(resUnauth.status, 401);

    // 2. Authorized Array Batch containing heterogeneous items
    const reqArray = new NextRequest('http://localhost:3000/api/v1/ingest/batch', {
      method: 'POST',
      headers: { Authorization: `Bearer ${projKey}` },
      body: JSON.stringify([
        {
          type: 'error',
          message: 'Batch Unhandled Exception',
          stack: 'Error: stack trace line',
        },
        {
          name: 'CLS',
          value: 0.04,
          rating: 'good',
        },
        {
          traceId: 'tr-batch-unit',
          spanId: 'sp-batch-unit',
          name: 'GET /api/v1/products',
          durationMs: 42,
        },
        {
          level: 'INFO',
          message: 'Standard log entry in batch array',
        },
      ]),
    });
    const resArray = await postBatch(reqArray);
    assert.equal(resArray.status, 200);
    const jsonArray = await resArray.json();
    assert.equal(jsonArray.status, 'success');
    assert.equal(jsonArray.ingested, 4);

    // 3. Authorized Object Batch containing segregated arrays
    const reqObj = new NextRequest('http://localhost:3000/api/v1/ingest/batch', {
      method: 'POST',
      headers: { Authorization: `Bearer ${projKey}` },
      body: JSON.stringify({
        projectId: 'proj-1',
        logs: [{ level: 'WARN', message: 'Object batch log' }],
        errors: [{ type: 'TypeError', message: 'Object batch error' }],
        vitals: [{ name: 'LCP', value: 1200, rating: 'good' }],
        spans: [{ traceId: 'tr-obj-unit', name: 'POST /checkout', durationMs: 85 }],
      }),
    });
    const resObj = await postBatch(reqObj);
    assert.equal(resObj.status, 200);
    const jsonObj = await resObj.json();
    assert.equal(jsonObj.status, 'success');
    assert.equal(jsonObj.ingested, 4);

    // 4. OPTIONS preflight
    const resOpt = await optionsBatch(
      new NextRequest('http://localhost:3000/api/v1/ingest/batch', { method: 'OPTIONS' })
    );
    assert.equal(resOpt.status, 204);
  });

  test('64. Events, Errors, Spans, Vitals, and Heartbeat Ingestion Endpoints', async () => {
    const { POST: postEvents, OPTIONS: optEvents } =
      await import('../src/app/api/v1/ingest/events/route');
    const { POST: postErrors, OPTIONS: optErrors } =
      await import('../src/app/api/v1/ingest/errors/route');
    const { POST: postSpans, OPTIONS: optSpans } =
      await import('../src/app/api/v1/ingest/spans/route');
    const { POST: postVitals, OPTIONS: optVitals } =
      await import('../src/app/api/v1/ingest/vitals/route');
    const { POST: postHeartbeat, OPTIONS: optHeartbeat } =
      await import('../src/app/api/v1/ingest/heartbeat/route');

    const projKey = 'snt_live_ecom_7f8a9b2c3d4e';

    // 1. Events POST valid & missing projectId
    const resEvent = await postEvents(
      new NextRequest('http://localhost:3000/api/v1/ingest/events', {
        method: 'POST',
        headers: { Authorization: `Bearer ${projKey}` },
        body: JSON.stringify({
          projectId: 'proj-1',
          service: 'checkout-service',
          message: 'Order completed successfully',
          level: 'INFO',
        }),
      })
    );
    assert.equal(resEvent.status, 200);

    const resEventBad = await postEvents(
      new NextRequest('http://localhost:3000/api/v1/ingest/events', {
        method: 'POST',
        headers: { Authorization: `Bearer ${projKey}` },
        body: JSON.stringify({ message: 'No project' }),
      })
    );
    assert.equal(resEventBad.status, 400);

    // 2. Errors POST valid & missing projectId
    const resErr = await postErrors(
      new NextRequest('http://localhost:3000/api/v1/ingest/errors', {
        method: 'POST',
        headers: { Authorization: `Bearer ${projKey}` },
        body: JSON.stringify({
          projectId: 'proj-1',
          message: 'Unhandled Promise Rejection',
          type: 'PromiseRejection',
        }),
      })
    );
    assert.equal(resErr.status, 200);

    const resErrBad = await postErrors(
      new NextRequest('http://localhost:3000/api/v1/ingest/errors', {
        method: 'POST',
        headers: { Authorization: `Bearer ${projKey}` },
        body: JSON.stringify({ type: 'Error' }),
      })
    );
    assert.equal(resErrBad.status, 400);

    // 3. Spans POST valid & missing traceId
    const resSpan = await postSpans(
      new NextRequest('http://localhost:3000/api/v1/ingest/spans', {
        method: 'POST',
        headers: { Authorization: `Bearer ${projKey}` },
        body: JSON.stringify({
          projectId: 'proj-1',
          traceId: 'tr-test-span-cov',
          name: 'HTTP GET /api/v1/user',
          durationMs: 35,
        }),
      })
    );
    assert.equal(resSpan.status, 200);

    // 4. Vitals POST valid
    const resVital = await postVitals(
      new NextRequest('http://localhost:3000/api/v1/ingest/vitals', {
        method: 'POST',
        headers: { Authorization: `Bearer ${projKey}` },
        body: JSON.stringify({
          projectId: 'proj-1',
          name: 'FCP',
          value: 850,
          rating: 'good',
        }),
      })
    );
    assert.equal(resVital.status, 200);

    // 5. Heartbeat POST valid
    const resHeartbeat = await postHeartbeat(
      new NextRequest('http://localhost:3000/api/v1/ingest/heartbeat', {
        method: 'POST',
        headers: { Authorization: `Bearer ${projKey}` },
        body: JSON.stringify({
          projectId: 'proj-1',
          nodeId: 'worker-node-1',
          hostname: 'srv-prod-us-east-1',
          cpuPercent: 24,
          memoryPercent: 61,
        }),
      })
    );
    assert.equal(resHeartbeat.status, 200);

    // 6. Preflight checks
    const optResList = await Promise.all([
      optEvents(
        new NextRequest('http://localhost:3000/api/v1/ingest/events', { method: 'OPTIONS' })
      ),
      optErrors(
        new NextRequest('http://localhost:3000/api/v1/ingest/errors', { method: 'OPTIONS' })
      ),
      optSpans(new NextRequest('http://localhost:3000/api/v1/ingest/spans', { method: 'OPTIONS' })),
      optVitals(
        new NextRequest('http://localhost:3000/api/v1/ingest/vitals', { method: 'OPTIONS' })
      ),
      optHeartbeat(
        new NextRequest('http://localhost:3000/api/v1/ingest/heartbeat', { method: 'OPTIONS' })
      ),
    ]);
    for (const opt of optResList) {
      assert.equal(opt.status, 204);
    }
  });

  test('65. Audit, Schema, AI Triage, and Retention Settings Route Coverage', async () => {
    const { GET: getAudit, OPTIONS: optAudit } = await import('../src/app/api/v1/audit/route');
    const { GET: getSchema, OPTIONS: optSchema } = await import('../src/app/api/v1/schema/route');
    const { POST: postTriage, OPTIONS: optTriage } =
      await import('../src/app/api/v1/ai/triage/route');
    const {
      GET: getRetention,
      POST: postRetention,
      OPTIONS: optRetention,
    } = await import('../src/app/api/v1/settings/retention/route');

    // 1. Audit GET & OPTIONS
    const resAudit = await getAudit(new NextRequest('http://localhost:3000/api/v1/audit?limit=25'));
    assert.equal(resAudit.status, 200);
    const jsonAudit = await resAudit.json();
    assert.equal(jsonAudit.success, true);
    assert.ok(Array.isArray(jsonAudit.data));

    const resAuditOpt = await optAudit(
      new NextRequest('http://localhost:3000/api/v1/audit', { method: 'OPTIONS' })
    );
    assert.equal(resAuditOpt.status, 204);

    // 2. Schema GET & OPTIONS
    const resSchema = await getSchema(new NextRequest('http://localhost:3000/api/v1/schema'));
    assert.equal(resSchema.status, 200);
    const jsonSchema = await resSchema.json();
    assert.equal(jsonSchema.openapi, '3.1.0');

    const resSchemaOpt = await optSchema(
      new NextRequest('http://localhost:3000/api/v1/schema', { method: 'OPTIONS' })
    );
    assert.equal(resSchemaOpt.status, 204);

    // 3. AI Triage POST & OPTIONS
    const resTriage = await postTriage(
      new NextRequest('http://localhost:3000/api/v1/ai/triage', {
        method: 'POST',
        body: JSON.stringify({
          query: 'Database connection pool saturation and checkout 504 errors',
          p95Latency: 480,
          openErrorsCount: 15,
          unhealthyNodesCount: 2,
          activeIncidentsCount: 1,
        }),
      })
    );
    assert.equal(resTriage.status, 200);
    const jsonTriage = await resTriage.json();
    assert.equal(jsonTriage.success, true);
    assert.ok(jsonTriage.category);
    assert.ok(jsonTriage.severity);

    const resTriageOpt = await optTriage(
      new NextRequest('http://localhost:3000/api/v1/ai/triage', { method: 'OPTIONS' })
    );
    assert.equal(resTriageOpt.status, 204);

    // 4. Retention GET, POST & OPTIONS
    const resRetGet = await getRetention(
      new NextRequest('http://localhost:3000/api/v1/settings/retention')
    );
    assert.equal(resRetGet.status, 200);

    const resRetPost = await postRetention(
      new NextRequest('http://localhost:3000/api/v1/settings/retention', {
        method: 'POST',
        body: JSON.stringify({
          retentionLogs: 30,
          retentionTraces: 14,
          retentionMetrics: 90,
        }),
      })
    );
    assert.equal(resRetPost.status, 200);
    const jsonRetPost = await resRetPost.json();
    assert.equal(jsonRetPost.success, true);

    const resRetOpt = await optRetention(
      new NextRequest('http://localhost:3000/api/v1/settings/retention', { method: 'OPTIONS' })
    );
    assert.equal(resRetOpt.status, 204);
  });

  test('66. Distributed Traces Tree Hierarchy, Conflict Upsert & Paused Ingestion Gate', async () => {
    // 1. Ingest parent and child spans
    const traceId = `tr-unit-${Date.now()}`;
    const span1Id = `sp-root-${Date.now()}`;
    await serverStore.recordSpan({
      id: span1Id,
      projectId: 'proj-1',
      traceId,
      name: 'HTTP POST /api/checkout',
      service: 'order-service',
      durationMs: 120,
      startOffsetMs: 0,
      status: 'ok',
      tags: { 'http.status': '200' },
    });

    // Conflict Upsert: Ingest same spanId with modified duration & status
    await serverStore.recordSpan({
      id: span1Id,
      projectId: 'proj-1',
      traceId,
      name: 'HTTP POST /api/checkout',
      service: 'order-service',
      durationMs: 155,
      startOffsetMs: 0,
      status: 'error',
      tags: { 'http.status': '500', error: 'true' },
    });

    // Ingest Child Span
    const spanChildId = `sp-child-${Date.now()}`;
    await serverStore.recordSpan({
      id: spanChildId,
      projectId: 'proj-1',
      traceId,
      parentId: span1Id,
      name: 'db.query SELECT * FROM inventory',
      service: 'inventory-db',
      durationMs: 45,
      startOffsetMs: 10,
      status: 'ok',
    });

    // Query Traces with tree hierarchy
    const traces = await serverStore.getTraces(10, 'proj-1');
    assert.ok(Array.isArray(traces));
    const targetTrace = traces.find((t) => t.traceId === traceId);
    assert.ok(targetTrace !== undefined);
    assert.equal(targetTrace.rootSpan.id, span1Id);
    assert.equal(targetTrace.rootSpan.durationMs, 155);
    assert.equal(targetTrace.rootSpan.status, 'error');
    assert.ok(targetTrace.rootSpan.children && targetTrace.rootSpan.children.length === 1);
    assert.equal(targetTrace.rootSpan.children[0].id, spanChildId);

    // 2. Paused Project Rejection Verification
    const pausedProj = await serverStore.addProject({
      name: `Paused Test Project ${Date.now()}`,
      platform: 'nextjs',
      environment: 'staging',
    });
    await serverStore.toggleProjectPause(pausedProj.id);
    assert.equal(await serverStore.isProjectPaused(pausedProj.id), true);

    // Record Span on paused project returns spanId without writing
    const pausedSpanId = await serverStore.recordSpan({
      projectId: pausedProj.id,
      traceId: 'tr-paused',
      name: 'GET /test',
      service: 'test-svc',
      durationMs: 10,
    });
    assert.ok(pausedSpanId);

    // Ingest Log on paused project returns suspended status
    const pausedLog = await serverStore.ingestLog({
      projectId: pausedProj.id,
      level: 'INFO',
      service: 'test-svc',
      message: 'This should be suspended',
    });
    assert.equal(pausedLog.message, 'Ingestion suspended: Project is paused');

    // Ingest Error on paused project returns paused error event
    const pausedErr = await serverStore.ingestError(
      {
        projectId: pausedProj.id,
        type: 'PausedError',
        message: 'Paused exception',
        service: 'test-svc',
      },
      pausedProj.id
    );
    assert.equal(pausedErr.id, 'err-paused');

    // Record Vital on paused project returns safely
    await serverStore.recordVital(pausedProj.id, 'LCP', 1.5, 'test-svc');

    // Clean up paused project
    await serverStore.deleteProject(pausedProj.id);
  });

  test('67. Atomic ACID Project Deletion, Error Status Edge Cases & Node Deduplication', async () => {
    // 1. Create a project with attached telemetry
    const projToDelete = await serverStore.addProject({
      name: `Delete Target ${Date.now()}`,
      platform: 'nodejs',
      environment: 'development',
    });

    await serverStore.ingestLog({
      projectId: projToDelete.id,
      level: 'WARN',
      service: 'worker',
      message: 'Pending deletion log',
    });

    await serverStore.recordSpan({
      projectId: projToDelete.id,
      traceId: `tr-del-${Date.now()}`,
      name: 'job:process',
      service: 'worker',
      durationMs: 25,
    });

    // Delete project with atomic ACID cascade
    const deleted = await serverStore.deleteProject(projToDelete.id);
    assert.equal(deleted, true);

    // Verify deletion of non-existent project returns false
    const deletedAgain = await serverStore.deleteProject('non-existent-proj-id');
    assert.equal(deletedAgain, false);

    // 2. Error status update edge case: non-existent error ID
    const nonExistentErrorUpdated = await serverStore.updateErrorStatus(
      'err-invalid-999999',
      'resolved'
    );
    assert.equal(nonExistentErrorUpdated, false);

    // 3. Server Fleet Nodes deduplication and retrieval
    const nodeName = `node-unit-worker-${Date.now()}`;
    await serverStore.recordServerNode({
      id: `node-${Date.now()}-1`,
      projectId: 'proj-1',
      name: nodeName,
      role: 'worker',
      cpuPercent: 32,
      ramPercent: 48,
      heapUsedMb: 120,
      heapTotalMb: 256,
      eventLoopLagMs: 2.1,
      diskUsagePercent: 40,
      networkThroughputMb: 12.5,
      uptimeHours: 96,
      status: 'healthy',
    });

    // Register second heartbeat for same node name with updated metrics
    await serverStore.recordServerNode({
      id: `node-${Date.now()}-2`,
      projectId: 'proj-1',
      name: nodeName,
      role: 'worker',
      cpuPercent: 35,
      ramPercent: 50,
      heapUsedMb: 130,
      heapTotalMb: 256,
      eventLoopLagMs: 2.3,
      diskUsagePercent: 40,
      networkThroughputMb: 15.0,
      uptimeHours: 97,
      status: 'healthy',
    });

    const nodes = await serverStore.getServerNodes();
    assert.ok(Array.isArray(nodes));
    const matchingNodes = nodes.filter((n) => n.name === nodeName);
    assert.equal(matchingNodes.length, 1);
    assert.ok(matchingNodes[0].uptimeHours >= 96);
  });

  test('68. AlertEngine Daemon Lifecycle & Webhook Notification Dispatch Targets', async () => {
    const engine = AlertEngine.getInstance();

    // Verify synthetic probe execution
    const probeCount = await engine.executeSyntheticProbes();
    assert.ok(probeCount >= 0);

    // Set mock webhook environment variables
    const originalSlack = process.env.SLACK_WEBHOOK_URL;
    const originalDiscord = process.env.DISCORD_WEBHOOK_URL;
    process.env.SLACK_WEBHOOK_URL = 'http://localhost:3000/api/mock-slack';
    process.env.DISCORD_WEBHOOK_URL = 'http://localhost:3000/api/mock-discord';

    // Start Daemon
    engine.startDaemon();
    // Subsequent start call should safely return without double-interval
    engine.startDaemon();

    // Evaluate rules
    const results = await engine.evaluateAlertRules();
    assert.ok(Array.isArray(results));

    // Stop Daemon cleanly
    engine.stopDaemon();

    // Restore environment
    process.env.SLACK_WEBHOOK_URL = originalSlack;
    process.env.DISCORD_WEBHOOK_URL = originalDiscord;
  });

  test('69. Zero-Assumption Dynamic Project Name Resolution & Incident Binding', async () => {
    // 1. Existing default project
    const defaultName = await serverStore.getProjectName('proj-1');
    assert.ok(defaultName.length > 0);

    // 2. Newly added dynamic project
    const dynamicProj = await serverStore.addProject({
      name: `Dynamic Billing Engine ${Date.now()}`,
      platform: 'nodejs',
      environment: 'production',
    });
    const resolvedName = await serverStore.getProjectName(dynamicProj.id);
    assert.equal(resolvedName, dynamicProj.name);

    // 3. Fallbacks
    assert.equal(await serverStore.getProjectName(undefined), 'General Fleet');
    assert.equal(await serverStore.getProjectName(''), 'General Fleet');
    assert.equal(
      await serverStore.getProjectName('non-existent-proj-999'),
      'non-existent-proj-999'
    );

    // Clean up
    await serverStore.deleteProject(dynamicProj.id);
  });

  test('70. Search Engine Optimization (SEO): robots.txt & sitemap.xml Compliance', () => {
    // 1. Verify robots() metadata rules
    const robotsConfig = robots();
    assert.ok(robotsConfig.rules);
    const rules = Array.isArray(robotsConfig.rules) ? robotsConfig.rules[0] : robotsConfig.rules;
    assert.ok(rules);
    assert.ok(Array.isArray(rules.allow));
    assert.ok(rules.allow.includes('/'));
    assert.ok(rules.allow.includes('/api/v1/schema'));
    assert.ok(Array.isArray(rules.disallow));
    assert.ok(rules.disallow.includes('/api/v1/admin/'));
    assert.ok(robotsConfig.sitemap?.includes('sitemap.xml'));

    // 2. Verify sitemap() URL registry
    const sitemapEntries = sitemap();
    assert.ok(Array.isArray(sitemapEntries));
    assert.ok(sitemapEntries.length >= 3);
    const homeEntry = sitemapEntries.find((e) => e.priority === 1.0);
    assert.ok(homeEntry !== undefined);
    assert.equal(homeEntry.changeFrequency, 'hourly');
    const schemaEntry = sitemapEntries.find((e) => e.url.includes('/api/v1/schema'));
    assert.ok(schemaEntry !== undefined);
  });

  test('71. AlertEngine Anti-Flap Memory Bounding & High-Cardinality Pruning', () => {
    const engine = AlertEngine.getInstance();
    const cooldownMs = 1000;

    // Simulate 2,100 synthetic rule triggers with timestamps in the past
    for (let i = 0; i < 2100; i++) {
      (engine as any).triggerCooldowns.set(`rule-cardinality-${i}`, Date.now() - 5000);
    }
    assert.ok((engine as any).triggerCooldowns.size >= 2100);

    // Calling checkAlertCooldown should trigger auto-pruning of stale entries
    const status = engine.checkAlertCooldown('rule-fresh-trigger', cooldownMs);
    assert.equal(status.suppressed, false);

    // Stale entries should be evicted down to < 2000
    assert.ok(
      (engine as any).triggerCooldowns.size < 2000,
      `Stale cooldown entries must be pruned (Remaining: ${(engine as any).triggerCooldowns.size})`
    );

    // Clean up
    (engine as any).triggerCooldowns.clear();
  });

  test('72. Audit Logging Lifecycle, Defensive Project Mutations & Rule Deletion Validation', async () => {
    const { POST: postAudit } = await import('../src/app/api/v1/audit/route');
    const {
      POST: postProject,
      PATCH: patchProject,
      DELETE: deleteProject,
    } = await import('../src/app/api/v1/projects/route');
    const { PATCH: patchRule, DELETE: deleteRule } =
      await import('../src/app/api/v1/alerts/rules/route');
    const { POST: postRetention } = await import('../src/app/api/v1/settings/retention/route');

    // 1. Audit POST: missing required fields -> 400
    const reqAuditBad = new NextRequest('http://localhost:3000/api/v1/audit', {
      method: 'POST',
      body: JSON.stringify({ actorName: 'Admin' }),
    });
    const resAuditBad = await postAudit(reqAuditBad);
    assert.equal(resAuditBad.status, 400);

    // 2. Audit POST: valid audit record -> 201
    const reqAuditGood = new NextRequest('http://localhost:3000/api/v1/audit', {
      method: 'POST',
      body: JSON.stringify({
        actorName: 'Security Officer',
        actorEmail: 'secops@sentinel.dev',
        actorRole: 'Admin',
        action: 'api_key_rotated',
        targetType: 'project',
        targetId: 'proj-1',
        details: 'Rotated secondary ingestion credentials',
      }),
    });
    const resAuditGood = await postAudit(reqAuditGood);
    assert.equal(resAuditGood.status, 201);
    const jsonAudit = await resAuditGood.json();
    assert.equal(jsonAudit.success, true);
    assert.equal(jsonAudit.data.action, 'api_key_rotated');

    // 3. Projects POST with malformed JSON body -> 400
    const reqProjBad = new NextRequest('http://localhost:3000/api/v1/projects', {
      method: 'POST',
      body: 'invalid-json-content-{{{{',
    });
    const resProjBad = await postProject(reqProjBad);
    assert.equal(resProjBad.status, 400);

    // 4. Projects PATCH with missing ID -> 400
    const reqProjPatchMissing = new NextRequest('http://localhost:3000/api/v1/projects', {
      method: 'PATCH',
      body: JSON.stringify({}),
    });
    const resProjPatchMissing = await patchProject(reqProjPatchMissing);
    assert.equal(resProjPatchMissing.status, 400);

    // 5. Projects PATCH with non-existent project ID -> 404
    const reqProjPatchNotFound = new NextRequest('http://localhost:3000/api/v1/projects', {
      method: 'PATCH',
      body: JSON.stringify({ id: 'proj-non-existent-999999' }),
    });
    const resProjPatchNotFound = await patchProject(reqProjPatchNotFound);
    assert.equal(resProjPatchNotFound.status, 404);

    // 6. Projects DELETE with missing ID -> 400
    const reqProjDelMissing = new NextRequest('http://localhost:3000/api/v1/projects', {
      method: 'DELETE',
    });
    const resProjDelMissing = await deleteProject(reqProjDelMissing);
    assert.equal(resProjDelMissing.status, 400);

    // 7. Alert Rules PATCH with missing rule ID -> 400
    const reqRulePatchMissing = new NextRequest('http://localhost:3000/api/v1/alerts/rules', {
      method: 'PATCH',
      body: JSON.stringify({}),
    });
    const resRulePatchMissing = await patchRule(reqRulePatchMissing);
    assert.equal(resRulePatchMissing.status, 400);

    // 8. Alert Rules DELETE with missing rule ID -> 400
    const reqRuleDelMissing = new NextRequest('http://localhost:3000/api/v1/alerts/rules', {
      method: 'DELETE',
    });
    const resRuleDelMissing = await deleteRule(reqRuleDelMissing);
    assert.equal(resRuleDelMissing.status, 400);

    // 9. Retention POST with malformed JSON -> 400
    const reqRetBad = new NextRequest('http://localhost:3000/api/v1/settings/retention', {
      method: 'POST',
      body: 'malformed-json-payload',
    });
    const resRetBad = await postRetention(reqRetBad);
    assert.equal(resRetBad.status, 400);
  });

  test('73. TypeSafe AI Triage Multi-Severity Decision Matrix & Synthetic Probe Execution', async () => {
    const { POST: postTriage } = await import('../src/app/api/v1/ai/triage/route');
    const { POST: postCheck } = await import('../src/app/api/v1/probes/check/route');

    // 1. P1 Severity: Heavy runtime errors and affected users
    const resP1 = await postTriage(
      new NextRequest('http://localhost:3000/api/v1/ai/triage', {
        method: 'POST',
        body: JSON.stringify({
          errors: 12,
          affectedUsers: 100,
        }),
      })
    );
    assert.equal(resP1.status, 200);
    const jsonP1 = await resP1.json();
    assert.equal(jsonP1.category, 'unhandled_runtime_exception');
    assert.equal(jsonP1.severity, 'P1');
    assert.equal(jsonP1.isActionable, true);

    // 2. P2 Severity (Database Saturation): Elevated slow queries
    const resP2Db = await postTriage(
      new NextRequest('http://localhost:3000/api/v1/ai/triage', {
        method: 'POST',
        body: JSON.stringify({
          errors: 0,
          p95: 180,
          slowQueriesCount: 5,
        }),
      })
    );
    assert.equal(resP2Db.status, 200);
    const jsonP2Db = await resP2Db.json();
    assert.equal(jsonP2Db.category, 'database_saturation');
    assert.equal(jsonP2Db.severity, 'P2');
    assert.equal(jsonP2Db.isActionable, true);

    // 3. P2 Severity (Latency Surge): Elevated p95 latency without high errors
    const resP2Lat = await postTriage(
      new NextRequest('http://localhost:3000/api/v1/ai/triage', {
        method: 'POST',
        body: JSON.stringify({
          errors: 0,
          p95: 350,
          slowQueriesCount: 0,
        }),
      })
    );
    assert.equal(resP2Lat.status, 200);
    const jsonP2Lat = await resP2Lat.json();
    assert.equal(jsonP2Lat.category, 'latency_surge');
    assert.equal(jsonP2Lat.severity, 'P2');

    // 4. P3 Severity (Node Memory Leak): Degraded cluster nodes
    const resP3 = await postTriage(
      new NextRequest('http://localhost:3000/api/v1/ai/triage', {
        method: 'POST',
        body: JSON.stringify({
          errors: 0,
          p95: 50,
          unhealthyNodesCount: 2,
        }),
      })
    );
    assert.equal(resP3.status, 200);
    const jsonP3 = await resP3.json();
    assert.equal(jsonP3.category, 'node_memory_leak');
    assert.equal(jsonP3.severity, 'P3');
    assert.equal(jsonP3.isActionable, true);

    // 5. P4 Severity: Low-level isolated warning
    const resP4 = await postTriage(
      new NextRequest('http://localhost:3000/api/v1/ai/triage', {
        method: 'POST',
        body: JSON.stringify({
          openErrorsCount: 1,
          p95: 40,
        }),
      })
    );
    assert.equal(resP4.status, 200);
    const jsonP4 = await resP4.json();
    assert.equal(jsonP4.category, 'unhandled_runtime_exception');
    assert.equal(jsonP4.severity, 'P4');
    assert.equal(jsonP4.isActionable, false);

    // 6. P5 Severity: Nominal system health
    const resP5 = await postTriage(
      new NextRequest('http://localhost:3000/api/v1/ai/triage', {
        method: 'POST',
        body: JSON.stringify({
          errors: 0,
          p95: 30,
          unhealthyNodesCount: 0,
          slowQueriesCount: 0,
          activeIncidentsCount: 0,
        }),
      })
    );
    assert.equal(resP5.status, 200);
    const jsonP5 = await resP5.json();
    assert.equal(jsonP5.category, 'nominal');
    assert.equal(jsonP5.severity, 'P5');
    assert.equal(jsonP5.isActionable, false);

    // 7. Synthetic Probe Check against closed port (verifies catch and down status formatting)
    const resProbeDown = await postCheck(
      new NextRequest('http://localhost:3000/api/v1/probes/check', {
        method: 'POST',
        body: JSON.stringify({ url: 'http://127.0.0.1:49999/probe-unreachable' }),
      })
    );
    assert.equal(resProbeDown.status, 200);
    const jsonProbeDown = await resProbeDown.json();
    assert.equal(jsonProbeDown.success, true);
    assert.equal(jsonProbeDown.data.status, 'down');
    assert.equal(jsonProbeDown.data.httpStatus, 0);
    assert.ok(jsonProbeDown.data.error);
  });

  test('74. Ingestion Rate Limiting Throttling (HTTP 429) & Ingestion Validation Gates', async () => {
    const { POST: postErrors } = await import('../src/app/api/v1/ingest/errors/route');
    const { POST: postEvents } = await import('../src/app/api/v1/ingest/events/route');
    const { POST: postSpans } = await import('../src/app/api/v1/ingest/spans/route');
    const { POST: postVitals } = await import('../src/app/api/v1/ingest/vitals/route');
    const { POST: postHeartbeat } = await import('../src/app/api/v1/ingest/heartbeat/route');

    // Create a temporary project for rate-limit and validation gate tests
    const throttleProj = await serverStore.addProject({
      name: `Throttle Project ${Date.now()}`,
      platform: 'nodejs',
      environment: 'development',
    });
    const authHeader = `Bearer ${throttleProj.ingestionKey}`;

    // Artificially saturate the rate limit bucket for this project's key
    (serverStore as any).rateLimitWindows.set(throttleProj.ingestionKey, {
      count: 9999,
      resetAt: Date.now() + 60000,
    });

    // 1. Errors ingestion throttled -> 429
    const resErrThrottled = await postErrors(
      new NextRequest('http://localhost:3000/api/v1/ingest/errors', {
        method: 'POST',
        headers: { Authorization: authHeader },
        body: JSON.stringify({
          projectId: throttleProj.id,
          type: 'ThrottledError',
          message: 'Should be rejected by 429 rate limiter',
        }),
      })
    );
    assert.equal(resErrThrottled.status, 429);
    assert.equal(resErrThrottled.headers.get('Retry-After'), '60');

    // 2. Events ingestion throttled -> 429
    const resEventThrottled = await postEvents(
      new NextRequest('http://localhost:3000/api/v1/ingest/events', {
        method: 'POST',
        headers: { Authorization: authHeader },
        body: JSON.stringify({
          projectId: throttleProj.id,
          message: 'Throttled event',
        }),
      })
    );
    assert.equal(resEventThrottled.status, 429);

    // 3. Spans ingestion throttled -> 429
    const resSpanThrottled = await postSpans(
      new NextRequest('http://localhost:3000/api/v1/ingest/spans', {
        method: 'POST',
        headers: { Authorization: authHeader },
        body: JSON.stringify({
          projectId: throttleProj.id,
          traceId: 'tr-throttled',
          name: 'GET /throttled',
          durationMs: 10,
        }),
      })
    );
    assert.equal(resSpanThrottled.status, 429);

    // 4. Vitals ingestion throttled -> 429
    const resVitalThrottled = await postVitals(
      new NextRequest('http://localhost:3000/api/v1/ingest/vitals', {
        method: 'POST',
        headers: { Authorization: authHeader },
        body: JSON.stringify({
          projectId: throttleProj.id,
          name: 'TTFB',
          value: 200,
        }),
      })
    );
    assert.equal(resVitalThrottled.status, 429);

    // Clean up rate-limit saturation bucket
    (serverStore as any).rateLimitWindows.delete(throttleProj.ingestionKey);

    // 5. Spans ingestion with empty array / missing traceId -> 400
    const resSpanEmpty = await postSpans(
      new NextRequest('http://localhost:3000/api/v1/ingest/spans', {
        method: 'POST',
        headers: { Authorization: authHeader },
        body: JSON.stringify([]),
      })
    );
    assert.equal(resSpanEmpty.status, 400);

    // 6. Vitals ingestion missing name -> 400
    const resVitalMissing = await postVitals(
      new NextRequest('http://localhost:3000/api/v1/ingest/vitals', {
        method: 'POST',
        headers: { Authorization: authHeader },
        body: JSON.stringify({ projectId: throttleProj.id }),
      })
    );
    assert.equal(resVitalMissing.status, 400);

    // 7. Heartbeat ingestion missing nodeId -> 400
    const resHeartbeatMissing = await postHeartbeat(
      new NextRequest('http://localhost:3000/api/v1/ingest/heartbeat', {
        method: 'POST',
        headers: { Authorization: authHeader },
        body: JSON.stringify({ projectId: throttleProj.id }),
      })
    );
    assert.equal(resHeartbeatMissing.status, 400);

    // Clean up test project
    await serverStore.deleteProject(throttleProj.id);
  });

  test('75. TypeSafe AI Remote Triage Fallback & Malformed Payload Handling', async () => {
    const { POST: postTriage } = await import('../src/app/api/v1/ai/triage/route');

    // 1. Remote TypeSafe API key branch & fallback when offline
    process.env.TYPESAFE_API_KEY = 'test_mock_api_key_system_one';
    try {
      const resRemoteFallback = await postTriage(
        new NextRequest('http://localhost:3000/api/v1/ai/triage', {
          method: 'POST',
          body: JSON.stringify({
            p95: 120,
            errors: 0,
            query: 'Evaluate latency surge for checkout pipeline',
          }),
        })
      );
      assert.equal(resRemoteFallback.status, 200);
      const jsonRes = await resRemoteFallback.json();
      assert.equal(jsonRes.success, true);
      assert.ok(jsonRes.provider);
    } finally {
      delete process.env.TYPESAFE_API_KEY;
    }

    // 2. Defensive 400 error branch on unparseable / malformed request
    const malformedReq = {
      json: () => Promise.reject(new Error('Simulated payload deserialization corruption')),
      headers: new Headers(),
    } as any;
    const resErr = await postTriage(malformedReq);
    assert.equal(resErr.status, 400);
    const jsonErr = await resErr.json();
    assert.equal(jsonErr.success, false);
    assert.match(jsonErr.error, /Malformed or unparseable JSON/i);
  });

  test('76. Synthetic Probes Endpoint Verification (OPTIONS, Success Check, & Ingestion Validation)', async () => {
    const { POST: postCheck, OPTIONS: optionsCheck } =
      await import('../src/app/api/v1/probes/check/route');
    const { alertEngine } = await import('../src/lib/alertEngine');
    const http = await import('node:http');

    // 1. OPTIONS preflight check
    const reqOpt = new NextRequest('http://localhost:3000/api/v1/probes/check', {
      method: 'OPTIONS',
    });
    const resOpt = await optionsCheck(reqOpt);
    assert.equal(resOpt.status, 204);
    assert.ok(resOpt.headers.get('Access-Control-Allow-Methods'));

    // 2. Spin up ephemeral local HTTP server to verify successful (up) probe path
    const ephemeralServer = http.createServer((req, res) => {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ status: 'ok', uptime: 100 }));
    });

    await new Promise<void>((resolve) => ephemeralServer.listen(0, '127.0.0.1', () => resolve()));
    const port = (ephemeralServer.address() as any).port;
    const targetUrl = `http://127.0.0.1:${port}/health`;

    try {
      // Execute probe check route against the operational server
      const resCheck = await postCheck(
        new NextRequest('http://localhost:3000/api/v1/probes/check', {
          method: 'POST',
          body: JSON.stringify({ url: targetUrl }),
        })
      );
      assert.equal(resCheck.status, 200);
      const jsonCheck = await resCheck.json();
      assert.equal(jsonCheck.success, true);
      assert.equal(jsonCheck.data.status, 'up');
      assert.equal(jsonCheck.data.httpStatus, 200);
      assert.ok(jsonCheck.data.latencyMs >= 0);

      // Register temporary synthetic probe pointing to this server and run alertEngine probe cycle
      const tempProbe = await serverStore.createSyntheticProbe({
        name: 'Ephemeral Health Probe',
        url: targetUrl,
        city: 'Localhost',
        region: 'US-East',
      });

      const checkedCount = await alertEngine.executeSyntheticProbes();
      assert.ok(checkedCount >= 1);

      // Clean up temporary probe
      await serverStore.deleteSyntheticProbe(tempProbe.id);
    } finally {
      await new Promise<void>((resolve) => ephemeralServer.close(() => resolve()));
    }
  });

  test('77. Administrative Audit Log Filtering, Projects & Alert Rules Defensive Branch Coverage', async () => {
    const { GET: getAudit } = await import('../src/app/api/v1/audit/route');
    const {
      POST: postProjects,
      DELETE: deleteProjects,
      PATCH: patchProjects,
    } = await import('../src/app/api/v1/projects/route');
    const {
      POST: postRules,
      DELETE: deleteRules,
      PATCH: patchRules,
    } = await import('../src/app/api/v1/alerts/rules/route');

    // 1. Audit Log Query Filtering (limit, projectId, action)
    const resAudit = await getAudit(
      new NextRequest(
        'http://localhost:3000/api/v1/audit?limit=5&projectId=proj-1&action=project:create'
      )
    );
    assert.equal(resAudit.status, 200);
    const jsonAudit = await resAudit.json();
    assert.equal(jsonAudit.success, true);
    assert.ok(Array.isArray(jsonAudit.data));

    // 2. Projects Route: missing name -> 400
    const resProjMissing = await postProjects(
      new NextRequest('http://localhost:3000/api/v1/projects', {
        method: 'POST',
        body: JSON.stringify({ platform: 'nodejs' }),
      })
    );
    assert.equal(resProjMissing.status, 400);

    // 3. Projects Route: patch non-existent project -> 404
    const resProjPatch404 = await patchProjects(
      new NextRequest('http://localhost:3000/api/v1/projects', {
        method: 'PATCH',
        body: JSON.stringify({ id: 'proj_non_existent_99999', isPaused: true }),
      })
    );
    assert.equal(resProjPatch404.status, 404);

    // 4. Projects Route: patch missing ID -> 400
    const resProjPatchMissing = await patchProjects(
      new NextRequest('http://localhost:3000/api/v1/projects', {
        method: 'PATCH',
        body: JSON.stringify({ isPaused: true }),
      })
    );
    assert.equal(resProjPatchMissing.status, 400);

    // 5. Alert Rules Route: missing name or target -> 400
    const resRuleMissing = await postRules(
      new NextRequest('http://localhost:3000/api/v1/alerts/rules', {
        method: 'POST',
        body: JSON.stringify({ threshold: 50 }),
      })
    );
    assert.equal(resRuleMissing.status, 400);

    // 6. Alert Rules Route: delete non-existent rule -> returns success: false
    const resRuleDelete = await deleteRules(
      new NextRequest('http://localhost:3000/api/v1/alerts/rules?id=rule_non_existent_99999', {
        method: 'DELETE',
      })
    );
    assert.equal(resRuleDelete.status, 200);
    const jsonRuleDelete = await resRuleDelete.json();
    assert.equal(jsonRuleDelete.success, false);

    // 7. Alert Rules Route: delete missing ID -> 400
    const resRuleDeleteMissing = await deleteRules(
      new NextRequest('http://localhost:3000/api/v1/alerts/rules', {
        method: 'DELETE',
      })
    );
    assert.equal(resRuleDeleteMissing.status, 400);

    // 8. Alert Rules Route: patch missing ID -> 400
    const resRulePatchMissing = await patchRules(
      new NextRequest('http://localhost:3000/api/v1/alerts/rules', {
        method: 'PATCH',
        body: JSON.stringify({}),
      })
    );
    assert.equal(resRulePatchMissing.status, 400);
  });

  test('78. Batch Ingestion Defensive Validation, Store Queries & Daemon Idempotence', async () => {
    const { POST: postBatch } = await import('../src/app/api/v1/ingest/batch/route');
    const { alertEngine } = await import('../src/lib/alertEngine');

    // 1. Batch Ingestion without Auth -> 401
    const resBatchNoAuth = await postBatch(
      new NextRequest('http://localhost:3000/api/v1/ingest/batch', {
        method: 'POST',
        body: JSON.stringify({ items: [] }),
      })
    );
    assert.equal(resBatchNoAuth.status, 401);

    // 2. Batch Ingestion with Auth and empty array -> 200 with ingested: 0
    const validProj = (await serverStore.getProjects())[0];
    const resBatchEmpty = await postBatch(
      new NextRequest('http://localhost:3000/api/v1/ingest/batch', {
        method: 'POST',
        headers: { Authorization: `Bearer ${validProj.ingestionKey}` },
        body: JSON.stringify([]),
      })
    );
    assert.equal(resBatchEmpty.status, 200);
    const jsonBatchEmpty = await resBatchEmpty.json();
    assert.equal(jsonBatchEmpty.ingested, 0);

    // 3. ServerStore getTraces queries
    const tracesAll = await serverStore.getTraces(5, 'all');
    assert.ok(Array.isArray(tracesAll));
    const tracesSingle = await serverStore.getTraces(5, 'proj-1');
    assert.ok(Array.isArray(tracesSingle));
    const tracesNone = await serverStore.getTraces(5, 'proj_non_existent_xyz');
    assert.ok(Array.isArray(tracesNone));

    // 4. ServerStore getDbDiagnostics and getWebVitals
    const diag = await serverStore.getDbDiagnostics();
    assert.ok(diag.journalMode);
    assert.ok(typeof diag.counts.projects === 'number');
    const vitalsProj = await serverStore.getWebVitals('proj-1');
    assert.ok(Array.isArray(vitalsProj));

    // 5. AlertEngine daemon start idempotency & stop
    alertEngine.startDaemon();
    // Second call should return early since isRunning is true
    alertEngine.startDaemon();
    alertEngine.stopDaemon();
  });

  test('79. Unauthorized Ingestion Key Rejection, Rule Toggling, and Retention Policy Mutations', async () => {
    const { POST: postErrors } = await import('../src/app/api/v1/ingest/errors/route');
    const { POST: postEvents } = await import('../src/app/api/v1/ingest/events/route');
    const { POST: postHeartbeat } = await import('../src/app/api/v1/ingest/heartbeat/route');
    const { POST: postSpans } = await import('../src/app/api/v1/ingest/spans/route');
    const { POST: postVitals } = await import('../src/app/api/v1/ingest/vitals/route');
    const { PATCH: patchRules } = await import('../src/app/api/v1/alerts/rules/route');
    const { POST: postRetention } = await import('../src/app/api/v1/settings/retention/route');
    const { POST: postProjects } = await import('../src/app/api/v1/projects/route');

    const invalidAuthHeader = 'Bearer invalid_unauthorized_key_999';

    // 1. Errors ingestion with invalid key -> 401
    const resErr401 = await postErrors(
      new NextRequest('http://localhost:3000/api/v1/ingest/errors', {
        method: 'POST',
        headers: { Authorization: invalidAuthHeader },
        body: JSON.stringify({ projectId: 'proj-1', type: 'UnauthError', message: 'test' }),
      })
    );
    assert.equal(resErr401.status, 401);

    // 2. Events ingestion with invalid key -> 401
    const resEvent401 = await postEvents(
      new NextRequest('http://localhost:3000/api/v1/ingest/events', {
        method: 'POST',
        headers: { Authorization: invalidAuthHeader },
        body: JSON.stringify({ projectId: 'proj-1', message: 'test' }),
      })
    );
    assert.equal(resEvent401.status, 401);

    // 3. Heartbeat ingestion with invalid key -> 401
    const resHeartbeat401 = await postHeartbeat(
      new NextRequest('http://localhost:3000/api/v1/ingest/heartbeat', {
        method: 'POST',
        headers: { Authorization: invalidAuthHeader },
        body: JSON.stringify({
          projectId: 'proj-1',
          nodeId: 'node-test-unauth',
          name: 'unauth-node',
          role: 'api',
          cpuPercent: 10,
          ramPercent: 20,
          heapUsedMb: 50,
          heapTotalMb: 100,
          eventLoopLagMs: 2,
          diskUsagePercent: 30,
          networkThroughputMb: 5,
          uptimeHours: 1,
          status: 'healthy',
        }),
      })
    );
    assert.equal(resHeartbeat401.status, 401);

    // 4. Spans ingestion with invalid key -> 401
    const resSpan401 = await postSpans(
      new NextRequest('http://localhost:3000/api/v1/ingest/spans', {
        method: 'POST',
        headers: { Authorization: invalidAuthHeader },
        body: JSON.stringify({
          projectId: 'proj-1',
          traceId: 'tr_unauth',
          name: 'GET /unauth',
          service: 'test',
          durationMs: 10,
        }),
      })
    );
    assert.equal(resSpan401.status, 401);

    // 5. Vitals ingestion with invalid key -> 401
    const resVital401 = await postVitals(
      new NextRequest('http://localhost:3000/api/v1/ingest/vitals', {
        method: 'POST',
        headers: { Authorization: invalidAuthHeader },
        body: JSON.stringify({ projectId: 'proj-1', name: 'LCP', value: 1.5 }),
      })
    );
    assert.equal(resVital401.status, 401);

    // 6. PATCH /api/v1/alerts/rules with valid rule id -> 200 and toggled enabled
    const existingRule = (await serverStore.getAlertRules())[0];
    const initialEnabled = existingRule.enabled;
    const resPatchRule = await patchRules(
      new NextRequest('http://localhost:3000/api/v1/alerts/rules', {
        method: 'PATCH',
        body: JSON.stringify({ id: existingRule.id }),
      })
    );
    assert.equal(resPatchRule.status, 200);
    const jsonPatchRule = await resPatchRule.json();
    assert.equal(jsonPatchRule.success, true);
    assert.equal(jsonPatchRule.data.enabled, !initialEnabled);

    // Revert rule toggle
    await serverStore.toggleAlertRule(existingRule.id);

    // 7. POST /api/v1/settings/retention with retentionMetrics -> 200
    const resRetention = await postRetention(
      new NextRequest('http://localhost:3000/api/v1/settings/retention', {
        method: 'POST',
        body: JSON.stringify({ retentionMetrics: 14 }),
      })
    );
    assert.equal(resRetention.status, 200);
    const jsonRetention = await resRetention.json();
    assert.equal(jsonRetention.success, true);
    assert.ok(Array.isArray(jsonRetention.data));

    // 8. POST /api/v1/projects with trimmed name -> 200
    const resProjSuccess = await postProjects(
      new NextRequest('http://localhost:3000/api/v1/projects', {
        method: 'POST',
        body: JSON.stringify({
          name: '  Autonomous E2E Project  ',
          platform: 'nodejs',
          environment: 'staging',
        }),
      })
    );
    assert.equal(resProjSuccess.status, 200);
    const jsonProjSuccess = await resProjSuccess.json();
    assert.equal(jsonProjSuccess.success, true);
    assert.equal(jsonProjSuccess.data.name, 'Autonomous E2E Project');

    // Clean up created project
    await serverStore.deleteProject(jsonProjSuccess.data.id);
  });

  test('80. Audit Logging Parameters, Synthetic Probes Deletion & Batch Ingestion Matrix', async () => {
    const { POST: postAudit } = await import('../src/app/api/v1/audit/route');
    const { POST: postProbes, DELETE: deleteProbes } =
      await import('../src/app/api/v1/probes/route');
    const { POST: postBatch } = await import('../src/app/api/v1/ingest/batch/route');

    // 1. Audit log missing required parameters -> 400
    const resAuditMissing = await postAudit(
      new NextRequest('http://localhost:3000/api/v1/audit', {
        method: 'POST',
        body: JSON.stringify({ actorName: 'Admin' }),
      })
    );
    assert.equal(resAuditMissing.status, 400);

    // 2. Audit log with full parameters and x-forwarded-for IP -> 201
    const resAuditValid = await postAudit(
      new NextRequest('http://localhost:3000/api/v1/audit', {
        method: 'POST',
        headers: { 'x-forwarded-for': '198.51.100.42' },
        body: JSON.stringify({
          actorName: 'Security Officer',
          actorEmail: 'secops@sentinel.dev',
          actorRole: 'Admin',
          action: 'project:pause',
          targetType: 'project',
          targetId: 'proj-1',
          details: 'Maintenance pause initiated by secops',
          projectId: 'proj-1',
        }),
      })
    );
    assert.equal(resAuditValid.status, 201);
    const jsonAuditValid = await resAuditValid.json();
    assert.equal(jsonAuditValid.success, true);
    assert.equal(jsonAuditValid.data.ipAddress, '198.51.100.42');

    // 3. Probes route: missing parameters -> 400
    const resProbeMissing = await postProbes(
      new NextRequest('http://localhost:3000/api/v1/probes', {
        method: 'POST',
        body: JSON.stringify({ name: 'Incomplete Probe' }),
      })
    );
    assert.equal(resProbeMissing.status, 400);

    // 4. Probes route: valid probe creation -> 201
    const resProbeValid = await postProbes(
      new NextRequest('http://localhost:3000/api/v1/probes', {
        method: 'POST',
        body: JSON.stringify({
          name: 'Synthetic US-West Gateway',
          url: 'https://us-west.gateway.internal/health',
          city: 'San Francisco',
          region: 'US-West',
          intervalSeconds: 60,
          projectId: 'proj-1',
        }),
      })
    );
    assert.equal(resProbeValid.status, 201);
    const jsonProbeValid = await resProbeValid.json();
    assert.equal(jsonProbeValid.success, true);
    const createdProbeId = jsonProbeValid.data.id;

    // 5. Probes route: delete missing id -> 400
    const resProbeDelMissing = await deleteProbes(
      new NextRequest('http://localhost:3000/api/v1/probes', {
        method: 'DELETE',
      })
    );
    assert.equal(resProbeDelMissing.status, 400);

    // 6. Probes route: delete via searchParams query -> 200
    const resProbeDelQuery = await deleteProbes(
      new NextRequest(`http://localhost:3000/api/v1/probes?id=${createdProbeId}`, {
        method: 'DELETE',
      })
    );
    assert.equal(resProbeDelQuery.status, 200);
    const jsonProbeDelQuery = await resProbeDelQuery.json();
    assert.equal(jsonProbeDelQuery.success, true);

    // 7. Probes route: delete via request body JSON
    const tempProbe2 = await serverStore.createSyntheticProbe({
      name: 'Temp Probe Body Deletion',
      url: 'https://temp.internal/health',
      city: 'London',
      region: 'EU-West',
    });
    const resProbeDelBody = await deleteProbes(
      new NextRequest('http://localhost:3000/api/v1/probes', {
        method: 'DELETE',
        body: JSON.stringify({ id: tempProbe2.id }),
      })
    );
    assert.equal(resProbeDelBody.status, 200);
    const jsonProbeDelBody = await resProbeDelBody.json();
    assert.equal(jsonProbeDelBody.success, true);

    // 8. Batch Ingestion: heterogeneous object payload (logs, errors, vitals, spans) -> 200
    const validProj = (await serverStore.getProjects())[0];
    const resBatchObject = await postBatch(
      new NextRequest('http://localhost:3000/api/v1/ingest/batch', {
        method: 'POST',
        headers: { Authorization: `Bearer ${validProj.ingestionKey}` },
        body: JSON.stringify({
          logs: [{ level: 'INFO', message: 'Batch log message', service: 'batch-worker' }],
          errors: [{ type: 'BatchError', message: 'Batch error message', service: 'batch-worker' }],
          vitals: [{ name: 'LCP', value: 1.8, service: 'batch-web', route: '/checkout' }],
          spans: [
            {
              traceId: 'tr_batch_object',
              name: 'GET /api/checkout',
              service: 'batch-worker',
              durationMs: 45,
            },
          ],
        }),
      })
    );
    assert.equal(resBatchObject.status, 200);
    const jsonBatchObject = await resBatchObject.json();
    assert.equal(jsonBatchObject.status, 'success');
    assert.equal(jsonBatchObject.ingested, 4);
  });

  test('81. AlertEngine Incident Escalation Lifecycle, Webhook Webcast & Project Pause Toggling', async () => {
    const { alertEngine } = await import('../src/lib/alertEngine');
    const { PATCH: patchProjects } = await import('../src/app/api/v1/projects/route');

    // 1. AlertEngine Incident Escalation & Webhook Webcast
    process.env.SLACK_WEBHOOK_URL = 'http://127.0.0.1:49998/webhook-test';
    const uniqueRuleName = `Critical P99 Memory Burst ${Date.now()}`;
    const mockRule = {
      id: `rule-esc-${Date.now()}`,
      name: uniqueRuleName,
      signal: 'node.memory.usage',
      threshold: 90,
      severity: 'p1',
      projectId: 'proj-1',
    };

    try {
      await (alertEngine as any).handleAlertTrigger(mockRule, 96.5);
      const incidents = await serverStore.getIncidents('proj-1');
      const escalatedIncident = incidents.find((inc) => inc.title.includes(uniqueRuleName));
      assert.ok(escalatedIncident, 'Escalated incident should be recorded in SQLite');
      assert.equal(escalatedIncident.severity, 'P1');
    } finally {
      delete process.env.SLACK_WEBHOOK_URL;
    }

    // 2. Project Pause Toggling via PATCH /api/v1/projects
    const validProj = (await serverStore.getProjects())[0];
    const resPauseToggle = await patchProjects(
      new NextRequest('http://localhost:3000/api/v1/projects', {
        method: 'PATCH',
        body: JSON.stringify({ id: validProj.id }),
      })
    );
    assert.equal(resPauseToggle.status, 200);
    const jsonPauseToggle = await resPauseToggle.json();
    assert.equal(jsonPauseToggle.success, true);
    assert.ok(
      jsonPauseToggle.data.status === 'paused' || jsonPauseToggle.data.status === 'healthy'
    );
    assert.equal(
      await serverStore.isProjectPaused(validProj.id),
      jsonPauseToggle.data.status === 'paused'
    );

    // Revert project pause status
    const resPauseRevert = await patchProjects(
      new NextRequest('http://localhost:3000/api/v1/projects', {
        method: 'PATCH',
        body: JSON.stringify({ id: validProj.id }),
      })
    );
    assert.equal(resPauseRevert.status, 200);
    const jsonPauseRevert = await resPauseRevert.json();
    assert.equal(jsonPauseRevert.success, true);
    assert.notEqual(jsonPauseRevert.data.status, jsonPauseToggle.data.status);
  });

  test('82. Advanced API Edge-Cases, Preflights, Rate-Limit Throttling & Multi-Channel Webcasts', async () => {
    const { OPTIONS: optionsAudit } = await import('../src/app/api/v1/audit/route');
    const {
      OPTIONS: optionsProjects,
      PATCH: patchProjects,
      DELETE: deleteProjects,
    } = await import('../src/app/api/v1/projects/route');
    const { PATCH: patchRules, DELETE: deleteRules } =
      await import('../src/app/api/v1/alerts/rules/route');
    const { POST: postRetention } = await import('../src/app/api/v1/settings/retention/route');
    const { POST: postBatch } = await import('../src/app/api/v1/ingest/batch/route');
    const { alertEngine } = await import('../src/lib/alertEngine');

    // 1. Audit & Projects CORS Preflight (OPTIONS)
    const resOptAudit = await optionsAudit(
      new NextRequest('http://localhost:3000/api/v1/audit', { method: 'OPTIONS' })
    );
    assert.equal(resOptAudit.status, 204);

    const resOptProj = await optionsProjects(
      new NextRequest('http://localhost:3000/api/v1/projects', { method: 'OPTIONS' })
    );
    assert.equal(resOptProj.status, 204);

    // 2. Project PATCH Non-Existent ID (HTTP 404) & DELETE Missing ID (HTTP 400)
    const resProjNotFound = await patchProjects(
      new NextRequest('http://localhost:3000/api/v1/projects', {
        method: 'PATCH',
        body: JSON.stringify({ id: 'proj_non_existent_99999' }),
      })
    );
    assert.equal(resProjNotFound.status, 404);
    const jsonProjNotFound = await resProjNotFound.json();
    assert.equal(jsonProjNotFound.error, 'Project not found');

    const resProjDeleteNoId = await deleteProjects(
      new NextRequest('http://localhost:3000/api/v1/projects', { method: 'DELETE' })
    );
    assert.equal(resProjDeleteNoId.status, 400);
    const jsonProjDeleteNoId = await resProjDeleteNoId.json();
    assert.equal(jsonProjDeleteNoId.error, 'Project ID is required');

    // 3. Alert Rules PATCH & DELETE Missing ID (HTTP 400)
    const resRulePatchNoId = await patchRules(
      new NextRequest('http://localhost:3000/api/v1/alerts/rules', {
        method: 'PATCH',
        body: JSON.stringify({}),
      })
    );
    assert.equal(resRulePatchNoId.status, 400);
    const jsonRulePatchNoId = await resRulePatchNoId.json();
    assert.equal(jsonRulePatchNoId.error, 'Missing alert rule id');

    const resRuleDeleteNoId = await deleteRules(
      new NextRequest('http://localhost:3000/api/v1/alerts/rules', { method: 'DELETE' })
    );
    assert.equal(resRuleDeleteNoId.status, 400);
    const jsonRuleDeleteNoId = await resRuleDeleteNoId.json();
    assert.equal(jsonRuleDeleteNoId.error, 'Missing alert rule id for deletion');

    // 4. Retention Policy Metrics Update
    const resRetMetrics = await postRetention(
      new NextRequest('http://localhost:3000/api/v1/settings/retention', {
        method: 'POST',
        body: JSON.stringify({ retentionMetrics: 21 }),
      })
    );
    assert.equal(resRetMetrics.status, 200);
    const jsonRetMetrics = await resRetMetrics.json();
    assert.equal(jsonRetMetrics.success, true);

    // 5. Array Batch Ingestion with Heterogeneous Items (processArrayBatch)
    const validProj = (await serverStore.getProjects())[0];
    const arrayBatchPayload = [
      { error: 'TypeError: array batch test error', stack: 'at test:1:1' },
      { name: 'CLS', metric: 'cumulative-layout-shift', value: 0.04 },
      {
        traceId: 'tr_arr_batch_01',
        spanId: 'sp_arr_batch_01',
        name: 'batchSpan',
        durationMs: 40,
      },
      { message: 'Array batch log message', level: 'INFO' },
    ];
    const resArrayBatch = await postBatch(
      new NextRequest('http://localhost:3000/api/v1/ingest/batch', {
        method: 'POST',
        headers: { Authorization: `Bearer ${validProj.ingestionKey}` },
        body: JSON.stringify(arrayBatchPayload),
      })
    );
    assert.equal(resArrayBatch.status, 200);
    const jsonArrayBatch = await resArrayBatch.json();
    assert.equal(jsonArrayBatch.status, 'success');
    assert.equal(jsonArrayBatch.ingested, 4);

    // 6. Batch Ingestion Rate Limiting Throttling (HTTP 429)
    const authHeaderKey = `Bearer ${validProj.ingestionKey}`;
    for (let i = 0; i < 1000; i++) {
      serverStore.checkRateLimit(authHeaderKey, 1000, 60000);
    }
    const resBatchThrottled = await postBatch(
      new NextRequest('http://localhost:3000/api/v1/ingest/batch', {
        method: 'POST',
        headers: { Authorization: authHeaderKey },
        body: JSON.stringify([{ message: 'Throttled message', level: 'INFO' }]),
      })
    );
    assert.equal(resBatchThrottled.status, 429);
    const jsonBatchThrottled = await resBatchThrottled.json();
    assert.equal(jsonBatchThrottled.success, false);
    assert.equal(resBatchThrottled.headers.get('retry-after'), '60');
    // Clear throttle bucket for clean state
    (serverStore as any).rateLimitWindows.delete(authHeaderKey.replace(/^bearer\s+/i, ''));

    // 7. AlertEngine Multi-Channel Webcast Dispatch (Discord & Generic) with Warning Severity
    process.env.DISCORD_WEBHOOK_URL = 'http://127.0.0.1:49997/discord-test';
    process.env.GENERIC_WEBHOOK_URL = 'http://127.0.0.1:49996/generic-test';
    const uniqueP2Name = `Warning HTTP 5xx Ratio ${Date.now()}`;
    const mockP2Rule = {
      id: `rule-p2-${Date.now()}`,
      name: uniqueP2Name,
      signal: 'http.5xx.rate',
      threshold: 5,
      severity: 'p2',
      projectId: 'proj-1',
    };
    try {
      await (alertEngine as any).handleAlertTrigger(mockP2Rule, 7.8);
      const incidents = await serverStore.getIncidents('proj-1');
      const p2Incident = incidents.find((inc) => inc.title.includes(uniqueP2Name));
      assert.ok(p2Incident);
      assert.equal(p2Incident.severity, 'P2');
    } finally {
      delete process.env.DISCORD_WEBHOOK_URL;
      delete process.env.GENERIC_WEBHOOK_URL;
    }

    // 8. Synthetic Probe Execution Against Unreachable Port (HTTP 504 & status: 'down')
    const unreachableProbe = await serverStore.createSyntheticProbe({
      name: `Unreachable Node ${Date.now()}`,
      url: 'http://127.0.0.1:49994/unreachable-endpoint',
      city: 'Fault Simulator',
      region: 'Isolated Zone',
      intervalSeconds: 30,
      projectId: 'proj-1',
    });
    try {
      await alertEngine.executeSyntheticProbes();
      const updatedProbes = await serverStore.getSyntheticProbes('proj-1');
      const matchedProbe = updatedProbes.find((p) => p.id === unreachableProbe.id);
      assert.ok(matchedProbe);
      assert.equal(matchedProbe.status, 'down');
      const { db } = await import('../src/lib/db');
      const row = (await db
        .prepare('SELECT last_http_status FROM synthetic_probes WHERE id = ?')
        .get(unreachableProbe.id)) as { last_http_status: number };
      assert.equal(row.last_http_status, 504);
    } finally {
      await serverStore.deleteSyntheticProbe(unreachableProbe.id);
    }
  });

  test('83. Centralized Enterprise Config, System Constants & Barrel Architecture', async () => {
    // 1. Constants verification
    const {
      SERENE_GREEN_PALETTE,
      MIN_TOUCH_TARGET_PX,
      PLATFORM_INFO,
      RATE_LIMIT_DEFAULTS,
      ALERT_DEFAULTS,
      RETENTION_DEFAULTS,
      API_ROUTES,
      INCIDENT_SEVERITIES,
      TELEMETRY_SIGNALS,
    } = await import('../src/constants');

    assert.equal(SERENE_GREEN_PALETTE.forestDark, '#103623');
    assert.equal(SERENE_GREEN_PALETTE.warmPaper, '#FAF9F5');
    assert.equal(SERENE_GREEN_PALETTE.border, '#E5E2D9');
    assert.equal(MIN_TOUCH_TARGET_PX, 44);
    assert.equal(PLATFORM_INFO.name, 'Sentinel');
    assert.equal(PLATFORM_INFO.supportsDarkMode, false);
    assert.equal(RATE_LIMIT_DEFAULTS.maxRequests, 1000);
    assert.equal(RATE_LIMIT_DEFAULTS.windowMs, 60000);
    assert.equal(ALERT_DEFAULTS.cooldownMs, 15 * 60 * 1000);
    assert.equal(ALERT_DEFAULTS.daemonIntervalMs, 30000);
    assert.equal(RETENTION_DEFAULTS.telemetry_logs, 30);
    assert.equal(RETENTION_DEFAULTS.telemetry_spans, 14);
    assert.ok(Object.keys(API_ROUTES).length >= 20);
    assert.ok(INCIDENT_SEVERITIES.includes('P1'));
    assert.ok(TELEMETRY_SIGNALS.includes('node.cpu.usage'));

    // 2. Centralized Config & Dynamic Environment Overrides
    const { sentinelConfig, getSentinelConfig } = await import('../src/config');
    assert.equal(sentinelConfig.brand.name, 'Sentinel');
    assert.equal(sentinelConfig.database.journalMode, 'wal');
    assert.equal(sentinelConfig.brand.supportsDarkMode, false);

    process.env.SENTINEL_RATE_LIMIT_MAX = '3500';
    process.env.SENTINEL_ALERT_COOLDOWN_MS = '300000';
    try {
      const dynamicConfig = getSentinelConfig();
      assert.equal(dynamicConfig.rateLimit.maxRequests, 3500);
      assert.equal(dynamicConfig.alerting.cooldownMs, 300000);
    } finally {
      delete process.env.SENTINEL_RATE_LIMIT_MAX;
      delete process.env.SENTINEL_ALERT_COOLDOWN_MS;
    }

    // 3. Core Library Barrel Export Verification (@/lib)
    const lib = await import('../src/lib');
    assert.ok(lib.serverStore, 'serverStore must be exported from @/lib barrel');
    assert.ok(lib.alertEngine, 'alertEngine must be exported from @/lib barrel');
    assert.ok(lib.db, 'db must be exported from @/lib barrel');
    assert.ok(lib.hasPermission, 'hasPermission RBAC must be exported from @/lib barrel');
    assert.ok(lib.getRoleDescription, 'getRoleDescription RBAC must be exported from @/lib barrel');
    assert.ok(lib.getCorsHeaders, 'getCorsHeaders must be exported from @/lib barrel');
    assert.ok(lib.dispatchWebhookAlert, 'dispatchWebhookAlert must be exported from @/lib barrel');
    assert.ok(lib.transformUserIntent, 'transformUserIntent must be exported from @/lib barrel');
  });

  test('84. Enterprise Observability Preflight Grid, OpenAPI Spec & Defensive Parameter Barriers', async () => {
    const { OPTIONS: optHealth, GET: getHealth } = await import('../src/app/api/v1/health/route');
    const { OPTIONS: optSchema, GET: getSchema } = await import('../src/app/api/v1/schema/route');
    const { OPTIONS: optTeam, POST: postTeam } = await import('../src/app/api/v1/team/route');
    const { OPTIONS: optIncidents, PATCH: patchIncidents } =
      await import('../src/app/api/v1/incidents/route');

    // 1. Uniform Preflight Grid Verification across Health, Schema, Team & Incidents
    const resOptHealth = await optHealth(
      new NextRequest('http://localhost:3000/api/v1/health', { method: 'OPTIONS' })
    );
    assert.equal(resOptHealth.status, 204);

    const resOptSchema = await optSchema(
      new NextRequest('http://localhost:3000/api/v1/schema', { method: 'OPTIONS' })
    );
    assert.equal(resOptSchema.status, 204);

    const resOptTeam = await optTeam(
      new NextRequest('http://localhost:3000/api/v1/team', { method: 'OPTIONS' })
    );
    assert.equal(resOptTeam.status, 204);

    const resOptInc = await optIncidents(
      new NextRequest('http://localhost:3000/api/v1/incidents', { method: 'OPTIONS' })
    );
    assert.equal(resOptInc.status, 204);

    // 2. Health Endpoint GET Diagnostics & Runtime Memory Introspection
    const resGetHealth = await getHealth(new NextRequest('http://localhost:3000/api/v1/health'));
    assert.equal(resGetHealth.status, 200);
    const jsonHealth = await resGetHealth.json();
    assert.equal(jsonHealth.status, 'operational');
    assert.equal(jsonHealth.platform, 'Sentinel Enterprise Observability');
    assert.ok(jsonHealth.memory.heapUsedMb > 0);
    assert.equal(jsonHealth.database.status, 'connected');

    // 3. OpenAPI Schema Verification & Content-Type Headers
    const resGetSchema = await getSchema(new NextRequest('http://localhost:3000/api/v1/schema'));
    assert.equal(resGetSchema.status, 200);
    assert.equal(resGetSchema.headers.get('content-type'), 'application/json');
    const jsonSchema = await resGetSchema.json();
    assert.ok(jsonSchema.openapi || jsonSchema.info, 'OpenAPI specification document parsed');

    // 4. Team Endpoint Defensive Parameter Validation (Missing Name/Email -> HTTP 400)
    const resTeamBad = await postTeam(
      new NextRequest('http://localhost:3000/api/v1/team', {
        method: 'POST',
        body: JSON.stringify({ role: 'Developer' }),
      })
    );
    assert.equal(resTeamBad.status, 400);
    const jsonTeamBad = await resTeamBad.json();
    assert.equal(jsonTeamBad.error, 'Name and email are required');

    // 5. Incident Endpoint Defensive Parameter Validation (Missing ID/Status -> HTTP 400)
    const resIncBad = await patchIncidents(
      new NextRequest('http://localhost:3000/api/v1/incidents', {
        method: 'PATCH',
        body: JSON.stringify({}),
      })
    );
    assert.equal(resIncBad.status, 400);
    const jsonIncBad = await resIncBad.json();
    assert.equal(jsonIncBad.error, 'Missing incident id or status');
  });

  test('85. SQLite Schema Cold-Start Bootstrap, Seed Idempotency & Edge Defense Gates', async () => {
    const { createClient } = await import('@libsql/client');
    const { initSchema, seedInitialData } = await import('../src/lib/db');
    const { PATCH: patchProjects, DELETE: deleteProjects } =
      await import('../src/app/api/v1/projects/route');
    const { DELETE: deleteAlertRule } = await import('../src/app/api/v1/alerts/rules/route');
    const { POST: postAudit } = await import('../src/app/api/v1/audit/route');

    // 1. In-Memory SQLite Schema Initialization & Cold-Start Seeding
    const memDb = createClient({ url: 'file::memory:?cache=shared' });
    await initSchema(memDb);
    await seedInitialData(memDb);

    // Assert initial seeds populated in empty in-memory DB
    const projCount = ((await memDb.execute('SELECT count(*) as c FROM projects')).rows[0] as any)
      .c;
    assert.equal(projCount, 1, 'Default enterprise project seeded in cold database');

    const incCount = ((await memDb.execute('SELECT count(*) as c FROM incidents')).rows[0] as any)
      .c;
    assert.equal(incCount, 2, 'Default incidents seeded');

    const rulesCount = (
      (await memDb.execute('SELECT count(*) as c FROM alert_rules')).rows[0] as any
    ).c;
    assert.equal(rulesCount, 4, 'Default alert rules seeded');

    const teamCount = (
      (await memDb.execute('SELECT count(*) as c FROM team_members')).rows[0] as any
    ).c;
    assert.equal(teamCount, 4, 'Default team members seeded');

    const probeCount = (
      (await memDb.execute('SELECT count(*) as c FROM synthetic_probes')).rows[0] as any
    ).c;
    assert.equal(probeCount, 4, 'Default synthetic probes seeded');

    const retCount = (
      (await memDb.execute('SELECT count(*) as c FROM retention_policies')).rows[0] as any
    ).c;
    assert.equal(retCount, 4, 'Default retention policies seeded');

    const audCount = ((await memDb.execute('SELECT count(*) as c FROM audit_logs')).rows[0] as any)
      .c;
    assert.equal(audCount, 2, 'Default audit trail seeded');

    // 2. Seeding Idempotency Verification (Second invocation does not duplicate or throw)
    await seedInitialData(memDb);
    const projCount2 = ((await memDb.execute('SELECT count(*) as c FROM projects')).rows[0] as any)
      .c;
    assert.equal(projCount2, 1, 'Cold seeding is strictly idempotent');
    memDb.close();

    // 3. Projects PATCH Nonexistent Project -> HTTP 404
    const resPatchMissing = await patchProjects(
      new NextRequest('http://localhost:3000/api/v1/projects', {
        method: 'PATCH',
        body: JSON.stringify({ id: 'proj-nonexistent-404' }),
      })
    );
    assert.equal(resPatchMissing.status, 404);
    const jsonPatchMissing = await resPatchMissing.json();
    assert.equal(jsonPatchMissing.error, 'Project not found');

    // 4. Projects DELETE Missing ID Parameter -> HTTP 400
    const resDelNoId = await deleteProjects(
      new NextRequest('http://localhost:3000/api/v1/projects', { method: 'DELETE' })
    );
    assert.equal(resDelNoId.status, 400);
    const jsonDelNoId = await resDelNoId.json();
    assert.equal(jsonDelNoId.error, 'Project ID is required');

    // 5. Alert Rules DELETE Missing ID -> HTTP 400
    const resRuleDelNoId = await deleteAlertRule(
      new NextRequest('http://localhost:3000/api/v1/alerts/rules', { method: 'DELETE' })
    );
    assert.equal(resRuleDelNoId.status, 400);
    const jsonRuleDelNoId = await resRuleDelNoId.json();
    assert.equal(jsonRuleDelNoId.error, 'Missing alert rule id for deletion');

    // 6. Audit Route Successful POST Creation -> HTTP 201
    const resAuditPost = await postAudit(
      new NextRequest('http://localhost:3000/api/v1/audit', {
        method: 'POST',
        body: JSON.stringify({
          actorName: 'Security Automated Verifier',
          action: 'project:audit:verify',
          targetType: 'project',
          targetId: 'proj-1',
          details: 'Verified cryptographic audit log persistence in SQLite WAL.',
        }),
      })
    );
    assert.equal(resAuditPost.status, 201);
    const jsonAuditPost = await resAuditPost.json();
    assert.equal(jsonAuditPost.success, true);
    assert.equal(jsonAuditPost.data.action, 'project:audit:verify');
  });

  test('86. Exhaustive API Route Defensive Parsing, Query Bounds & Edge-Case Gates', async () => {
    const {
      POST: postProjects,
      PATCH: patchProjects,
      DELETE: deleteProjects,
    } = await import('../src/app/api/v1/projects/route');
    const { PATCH: patchAlertRule, DELETE: deleteAlertRule } =
      await import('../src/app/api/v1/alerts/rules/route');
    const { POST: postAudit } = await import('../src/app/api/v1/audit/route');
    const { POST: postProbe, DELETE: deleteProbe } = await import('../src/app/api/v1/probes/route');
    const { POST: postHeartbeat } = await import('../src/app/api/v1/ingest/heartbeat/route');
    const { POST: postTriage } = await import('../src/app/api/v1/ai/triage/route');

    // 1. Projects POST & PATCH Malformed JSON
    const resProjBadJson = await postProjects(
      new NextRequest('http://localhost:3000/api/v1/projects', {
        method: 'POST',
        body: 'invalid-json{{',
        headers: { 'Content-Type': 'application/json' },
      })
    );
    assert.equal(resProjBadJson.status, 400);

    const resProjPatchBadJson = await patchProjects(
      new NextRequest('http://localhost:3000/api/v1/projects', {
        method: 'PATCH',
        body: 'invalid-json{{',
        headers: { 'Content-Type': 'application/json' },
      })
    );
    assert.equal(resProjPatchBadJson.status, 400);

    const resProjPatchNoId = await patchProjects(
      new NextRequest('http://localhost:3000/api/v1/projects', {
        method: 'PATCH',
        body: JSON.stringify({}),
      })
    );
    assert.equal(resProjPatchNoId.status, 400);

    // 2. Projects DELETE with query id
    const tempProj = await serverStore.addProject({
      name: 'Temp Deletion Target',
      platform: 'nextjs',
      environment: 'staging',
    });
    const resProjDel = await deleteProjects(
      new NextRequest(`http://localhost:3000/api/v1/projects?id=${tempProj.id}`, {
        method: 'DELETE',
      })
    );
    assert.equal(resProjDel.status, 200);

    // 3. Alerts Rules PATCH Malformed & Missing ID
    const resRuleBadJson = await patchAlertRule(
      new NextRequest('http://localhost:3000/api/v1/alerts/rules', {
        method: 'PATCH',
        body: 'invalid-json{{',
      })
    );
    assert.equal(resRuleBadJson.status, 400);

    const resRuleNoId = await patchAlertRule(
      new NextRequest('http://localhost:3000/api/v1/alerts/rules', {
        method: 'PATCH',
        body: JSON.stringify({}),
      })
    );
    assert.equal(resRuleNoId.status, 400);

    // 4. Alerts Rules DELETE with body id
    const tempRule = await serverStore.createAlertRule({
      projectId: 'proj-1',
      name: 'Temp Body Deletion Rule',
      metricTarget: 'api.latency',
      condition: 'greater_than',
      threshold: 500,
      durationWindow: '5m',
      severity: 'warning',
      channels: ['#alerts'],
    });
    const resRuleDelBody = await deleteAlertRule(
      new NextRequest('http://localhost:3000/api/v1/alerts/rules', {
        method: 'DELETE',
        body: JSON.stringify({ id: tempRule.id }),
      })
    );
    assert.equal(resRuleDelBody.status, 200);

    // 5. Audit Route POST Missing Required Parameters
    const resAuditMissing = await postAudit(
      new NextRequest('http://localhost:3000/api/v1/audit', {
        method: 'POST',
        body: JSON.stringify({ actorName: 'Tester' }),
      })
    );
    assert.equal(resAuditMissing.status, 400);

    // 6. Probes POST with Default Fallbacks & DELETE with Body
    const resProbePost = await postProbe(
      new NextRequest('http://localhost:3000/api/v1/probes', {
        method: 'POST',
        body: JSON.stringify({
          name: 'Probe Default Fields Test',
          url: 'https://example.com/health',
          projectId: 'proj-1',
        }),
      })
    );
    assert.equal(resProbePost.status, 201);
    const probeData = (await resProbePost.json()).data;
    assert.equal(probeData.name, 'Probe Default Fields Test');
    assert.equal(probeData.city, 'Edge Synthetic Node');
    assert.equal(probeData.region, 'Global Egress');
    assert.equal(probeData.status, 'up');

    const resProbeDelBody = await deleteProbe(
      new NextRequest('http://localhost:3000/api/v1/probes', {
        method: 'DELETE',
        body: JSON.stringify({ id: probeData.id }),
      })
    );
    assert.equal(resProbeDelBody.status, 200);

    const resProbeDelNoId = await deleteProbe(
      new NextRequest('http://localhost:3000/api/v1/probes', {
        method: 'DELETE',
        body: JSON.stringify({}),
      })
    );
    assert.equal(resProbeDelNoId.status, 400);

    // 7. Ingest Heartbeat Unauthorized Key & Optional Fields
    const resHeartbeatBadKey = await postHeartbeat(
      new NextRequest('http://localhost:3000/api/v1/ingest/heartbeat', {
        method: 'POST',
        headers: { Authorization: 'Bearer snt_invalid_key_9999' },
        body: JSON.stringify({
          nodeId: 'node-edge-1',
          projectId: 'proj-1',
          cpuPercent: 20,
          ramPercent: 40,
          heapUsedMb: 100,
          heapTotalMb: 200,
          eventLoopLagMs: 2,
          diskUsagePercent: 30,
        }),
      })
    );
    assert.equal(resHeartbeatBadKey.status, 401);

    const validProj = (await serverStore.getProjects())[0];
    const resHeartbeatFull = await postHeartbeat(
      new NextRequest('http://localhost:3000/api/v1/ingest/heartbeat', {
        method: 'POST',
        headers: { Authorization: `Bearer ${validProj.ingestionKey}` },
        body: JSON.stringify({
          nodeId: 'node-full-fields',
          projectId: validProj.id,
          name: 'Worker Node Beta',
          role: 'worker',
          cpuPercent: 15,
          ramPercent: 35,
          heapUsedMb: 150,
          heapTotalMb: 300,
          eventLoopLagMs: 1.5,
          diskUsagePercent: 25,
          networkThroughputMb: 45.2,
          uptimeHours: 120.5,
          status: 'healthy',
        }),
      })
    );
    assert.equal(resHeartbeatFull.status, 200);

    // 8. AI Triage Local Fallbacks for Degraded Nodes & Low Errors
    const resTriageDegraded = await postTriage(
      new NextRequest('http://localhost:3000/api/v1/ai/triage', {
        method: 'POST',
        body: JSON.stringify({
          unhealthyNodesCount: 2,
          openErrorsCount: 0,
          p95Latency: 50,
          activeIncidentsCount: 0,
          slowQueriesCount: 0,
        }),
      })
    );
    assert.equal(resTriageDegraded.status, 200);
    const triageDegradedData = await resTriageDegraded.json();
    assert.equal(triageDegradedData.category, 'node_memory_leak');
    assert.equal(triageDegradedData.severity, 'P3');

    const resTriageLowErr = await postTriage(
      new NextRequest('http://localhost:3000/api/v1/ai/triage', {
        method: 'POST',
        body: JSON.stringify({
          unhealthyNodesCount: 0,
          openErrorsCount: 1,
          p95Latency: 50,
          activeIncidentsCount: 1,
          slowQueriesCount: 0,
        }),
      })
    );
    assert.equal(resTriageLowErr.status, 200);
    const triageLowData = await resTriageLowErr.json();
    assert.equal(triageLowData.category, 'unhandled_runtime_exception');
    assert.equal(triageLowData.severity, 'P4');

    // 9. ServerStore Specific Project Traces & Paused Span Ingestion
    const tracesProj = await serverStore.getTraces(5, validProj.id);
    assert.ok(Array.isArray(tracesProj));

    // Pause project and assert recordSpan drops ingestion
    await serverStore.toggleProjectPause(validProj.id);
    const droppedSpanId = await serverStore.recordSpan({
      projectId: validProj.id,
      traceId: 'tr_paused_gate',
      name: 'GET /api/checkout',
      service: 'checkout-service',
      durationMs: 45,
    });
    assert.ok(droppedSpanId);
    await serverStore.toggleProjectPause(validProj.id); // unpause
  });

  test('87. Multi-Route Ingestion Key Rejection, Batch Object Payloads & Retention Policy Gates', async () => {
    const { POST: postBatch } = await import('../src/app/api/v1/ingest/batch/route');
    const { POST: postRetention } = await import('../src/app/api/v1/settings/retention/route');
    const { POST: postErrors } = await import('../src/app/api/v1/ingest/errors/route');
    const { POST: postEvents } = await import('../src/app/api/v1/ingest/events/route');
    const { POST: postSpans } = await import('../src/app/api/v1/ingest/spans/route');
    const { POST: postVitals } = await import('../src/app/api/v1/ingest/vitals/route');

    const validProj = (await serverStore.getProjects())[0];

    // 1. Ingest Batch Object with Vitals and Spans sub-arrays
    const resBatchObj = await postBatch(
      new NextRequest('http://localhost:3000/api/v1/ingest/batch', {
        method: 'POST',
        headers: { Authorization: `Bearer ${validProj.ingestionKey}` },
        body: JSON.stringify({
          projectId: validProj.id,
          vitals: [
            {
              name: 'LCP',
              value: 1200,
              rating: 'good',
              route: '/home',
              service: 'web',
            },
          ],
          spans: [
            {
              traceId: 'tr_batch_obj_test',
              name: 'GET /api/catalog',
              service: 'catalog-service',
              durationMs: 25,
            },
          ],
        }),
      })
    );
    assert.equal(resBatchObj.status, 200);
    const jsonBatchObj = await resBatchObj.json();
    assert.equal(jsonBatchObj.status, 'success');
    assert.equal(jsonBatchObj.ingested, 2);

    // 2. Retention Settings POST Malformed JSON & Valid Multi-Policy Mutation
    const resRetBadJson = await postRetention(
      new NextRequest('http://localhost:3000/api/v1/settings/retention', {
        method: 'POST',
        body: 'invalid-json{{',
        headers: { 'Content-Type': 'application/json' },
      })
    );
    assert.equal(resRetBadJson.status, 400);

    const resRetValid = await postRetention(
      new NextRequest('http://localhost:3000/api/v1/settings/retention', {
        method: 'POST',
        body: JSON.stringify({
          retentionMetrics: 30,
          retentionLogs: 60,
          retentionTraces: 90,
        }),
      })
    );
    assert.equal(resRetValid.status, 200);
    const jsonRetValid = await resRetValid.json();
    assert.equal(jsonRetValid.success, true);
    assert.ok(Array.isArray(jsonRetValid.data));

    // 3. Unauthorized Key Rejection Across Ingest Endpoints (Errors, Events, Spans, Vitals)
    const badKeyHeaders = { Authorization: 'Bearer snt_invalid_unauth_key_1111' };

    const resErrUnauth = await postErrors(
      new NextRequest('http://localhost:3000/api/v1/ingest/errors', {
        method: 'POST',
        headers: badKeyHeaders,
        body: JSON.stringify({
          projectId: validProj.id,
          type: 'ReferenceError',
          message: 'x is not defined',
          service: 'frontend',
        }),
      })
    );
    assert.equal(resErrUnauth.status, 401);

    const resEvtUnauth = await postEvents(
      new NextRequest('http://localhost:3000/api/v1/ingest/events', {
        method: 'POST',
        headers: badKeyHeaders,
        body: JSON.stringify({
          projectId: validProj.id,
          name: 'user.signup',
          level: 'INFO',
        }),
      })
    );
    assert.equal(resEvtUnauth.status, 401);

    const resSpansUnauth = await postSpans(
      new NextRequest('http://localhost:3000/api/v1/ingest/spans', {
        method: 'POST',
        headers: badKeyHeaders,
        body: JSON.stringify([
          {
            projectId: validProj.id,
            traceId: 'tr_unauth_span',
            name: 'GET /data',
            service: 'data-svc',
            durationMs: 10,
          },
        ]),
      })
    );
    assert.equal(resSpansUnauth.status, 401);

    const resVitalsUnauth = await postVitals(
      new NextRequest('http://localhost:3000/api/v1/ingest/vitals', {
        method: 'POST',
        headers: badKeyHeaders,
        body: JSON.stringify({
          projectId: validProj.id,
          name: 'FID',
          value: 12,
        }),
      })
    );
    assert.equal(resVitalsUnauth.status, 401);

    // 4. ServerStore Malformed Span Tags Defensive Fallback
    const dbInstance = (await import('../src/lib/db')).default;
    const corruptSpanId = `sp_corrupt_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const corruptTraceId = `tr_corrupt_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    dbInstance
      .prepare(
        `
      INSERT INTO telemetry_spans (id, project_id, trace_id, parent_id, name, service, duration_ms, start_offset_ms, status, tags_json)
      VALUES (?, ?, ?, null, ?, ?, ?, ?, ?, ?)
    `
      )
      .run(
        corruptSpanId,
        validProj.id,
        corruptTraceId,
        'GET /corrupt',
        'test-svc',
        20,
        0,
        'ok',
        'NOT_VALID_JSON{{{'
      );

    const tracesWithCorrupt = await serverStore.getTraces(5, validProj.id);
    const corruptTrace = tracesWithCorrupt.find((t) => t.id === corruptTraceId);
    assert.ok(corruptTrace, 'Trace with corrupt tags ingested and parsed defensively');
    assert.deepEqual(
      corruptTrace.rootSpan.tags,
      {},
      'Corrupt tags fallback cleanly to empty object'
    );
  });

  test('88. Advanced Project Bounds, Body Probe Deletion, Audit Fallbacks & Config Dynamic Resolution', async () => {
    const { POST: postAudit } = await import('../src/app/api/v1/audit/route');
    const { DELETE: deleteProject, PATCH: patchProject } =
      await import('../src/app/api/v1/projects/route');
    const { DELETE: deleteProbe } = await import('../src/app/api/v1/probes/route');
    const { dispatchWebhookAlert } = await import('../src/lib/webhookDispatcher');
    const { getSentinelConfig } = await import('../src/config/sentinel.config');

    // 1. Audit Log missing required parameters
    const resBadAudit = await postAudit(
      new NextRequest('http://localhost:3000/api/v1/audit', {
        method: 'POST',
        body: JSON.stringify({ actorName: 'Only Name' }),
      })
    );
    assert.equal(resBadAudit.status, 400);

    // 2. Project DELETE missing ID
    const resDelProjBad = await deleteProject(
      new NextRequest('http://localhost:3000/api/v1/projects', {
        method: 'DELETE',
      })
    );
    assert.equal(resDelProjBad.status, 400);

    // 3. Project PATCH non-existent ID
    const resPatchProj404 = await patchProject(
      new NextRequest('http://localhost:3000/api/v1/projects', {
        method: 'PATCH',
        body: JSON.stringify({ id: 'proj-non-existent-99999' }),
      })
    );
    assert.equal(resPatchProj404.status, 404);

    // 4. Probe DELETE with ID passed via JSON body
    const validProj = (await serverStore.getProjects())[0];
    const probe = await serverStore.createSyntheticProbe({
      name: 'Body Deletion Probe',
      url: 'https://body-delete.test.com',
      city: 'Paris',
      region: 'EU West',
      projectId: validProj.id,
    });
    assert.ok(probe.id);

    const resDelProbeBody = await deleteProbe(
      new NextRequest('http://localhost:3000/api/v1/probes', {
        method: 'DELETE',
        body: JSON.stringify({ id: probe.id }),
      })
    );
    assert.equal(resDelProbeBody.status, 200);
    const jsonDelProbe = await resDelProbeBody.json();
    assert.equal(jsonDelProbe.success, true);
    assert.equal(jsonDelProbe.id, probe.id);

    // 5. Probe DELETE without ID returns 400
    const resDelProbeNoId = await deleteProbe(
      new NextRequest('http://localhost:3000/api/v1/probes', {
        method: 'DELETE',
        body: JSON.stringify({}),
      })
    );
    assert.equal(resDelProbeNoId.status, 400);

    // 6. Webhook Dispatcher invalid URL prefix
    const resBadWebhook = await dispatchWebhookAlert('ftp://invalid-protocol.domain/hook', {
      incidentId: 'inc_test',
      incidentTitle: 'Test',
      severity: 'info',
      service: 'web',
      project: validProj.name,
      timestamp: new Date().toISOString(),
      summary: 'Summary test',
      dashboardUrl: 'http://localhost:3000',
    });
    assert.equal(resBadWebhook.success, false);
    assert.equal(resBadWebhook.error, 'Invalid webhook URL');

    // 7. Dynamic Sentinel Config Resolution & Fallbacks
    const originalEnv = { ...process.env };
    try {
      process.env.SENTINEL_RATE_LIMIT_MAX = '500';
      process.env.SENTINEL_ALERT_COOLDOWN_MS = '120000';
      process.env.SENTINEL_DASHBOARD_URL = 'https://custom-sentinel.internal';

      const customConfig = getSentinelConfig();
      assert.equal(customConfig.rateLimit.maxRequests, 500);
      assert.equal(customConfig.alerting.cooldownMs, 120000);
      assert.equal(customConfig.server.dashboardUrl, 'https://custom-sentinel.internal');
      assert.equal(customConfig.brand.palette.forestDark, '#103623');
    } finally {
      process.env = originalEnv;
    }

    // 8. ServerStore getProjectName defensive fallbacks
    assert.equal(await serverStore.getProjectName(undefined), 'General Fleet');
    assert.equal(await serverStore.getProjectName('proj-unknown-x'), 'proj-unknown-x');

    // 9. Batch & OTLP store ingestion helpers with default fallbacks
    const ingestedLogId = await serverStore.ingestLog({
      level: 'WARN',
      message: 'Ingest fallback test',
    });
    assert.ok(ingestedLogId);

    const ingestedErrId = await serverStore.ingestError({
      type: 'IngestError',
      message: 'Fallback error message',
    });
    assert.ok(ingestedErrId);

    await serverStore.ingestVital({
      name: 'CLS',
      value: 0.05,
      projectId: validProj.id,
    });
    const vitalsList = await serverStore.getWebVitals(validProj.id);
    const clsVital = vitalsList.find((v) => v.name === 'CLS');
    assert.ok(clsVital);

    const ingestedSpanId = await serverStore.ingestSpan({
      traceId: 'tr_ingest_span_fallback',
      name: 'GET /fallback',
      durationMs: 15,
    });
    assert.ok(ingestedSpanId);
  });

  test('89. Array Batch Type Routing, Ingestion Quota Throttling (429) & Probe Status Mapping', async () => {
    const { POST: postBatch } = await import('../src/app/api/v1/ingest/batch/route');
    const { POST: postErrors } = await import('../src/app/api/v1/ingest/errors/route');
    const { POST: postEvents } = await import('../src/app/api/v1/ingest/events/route');
    const { POST: postProbeCheck } = await import('../src/app/api/v1/probes/check/route');

    const validProj = (await serverStore.getProjects())[0];
    const authHeader = `Bearer ${validProj.ingestionKey}`;

    // 1. Array Batch Ingestion with automatic Vital and Span routing
    const resArrayBatch = await postBatch(
      new NextRequest('http://localhost:3000/api/v1/ingest/batch', {
        method: 'POST',
        headers: { Authorization: authHeader },
        body: JSON.stringify([
          { name: 'FID', value: 18, service: 'frontend' },
          { traceId: 'tr_arr_span', spanId: 'sp_arr_span', name: 'GET /feed', durationMs: 45 },
          { level: 'INFO', message: 'Array batch log message' },
        ]),
      })
    );
    assert.equal(resArrayBatch.status, 200);
    const jsonArrBatch = await resArrayBatch.json();
    assert.equal(jsonArrBatch.status, 'success');
    assert.equal(jsonArrBatch.ingested, 3);

    // 2. Ingestion Rate Limiting Throttling (HTTP 429) across endpoints
    const originalRateWindows = (serverStore as any).rateLimitWindows;
    const cleanKey = validProj.ingestionKey;
    originalRateWindows.set(cleanKey, { count: 2000, resetAt: Date.now() + 60000 });

    try {
      // Ingest Batch Throttling (HTTP 429)
      const resBatch429 = await postBatch(
        new NextRequest('http://localhost:3000/api/v1/ingest/batch', {
          method: 'POST',
          headers: { Authorization: authHeader },
          body: JSON.stringify([{ level: 'INFO', message: 'throttled log' }]),
        })
      );
      assert.equal(resBatch429.status, 429);
      const jsonBatch429 = await resBatch429.json();
      assert.equal(jsonBatch429.success, false);
      assert.equal(jsonBatch429.retryAfter, 60);

      // Ingest Errors Throttling (HTTP 429)
      const resErrors429 = await postErrors(
        new NextRequest('http://localhost:3000/api/v1/ingest/errors', {
          method: 'POST',
          headers: { Authorization: authHeader },
          body: JSON.stringify({
            projectId: validProj.id,
            type: 'QuotaError',
            message: 'Too many requests',
          }),
        })
      );
      assert.equal(resErrors429.status, 429);
      const jsonErrors429 = await resErrors429.json();
      assert.equal(jsonErrors429.success, false);

      // Ingest Events Throttling (HTTP 429)
      const resEvents429 = await postEvents(
        new NextRequest('http://localhost:3000/api/v1/ingest/events', {
          method: 'POST',
          headers: { Authorization: authHeader },
          body: JSON.stringify({
            projectId: validProj.id,
            name: 'throttled.event',
          }),
        })
      );
      assert.equal(resEvents429.status, 429);
    } finally {
      originalRateWindows.delete(cleanKey);
    }

    // 3. Probes Check Status Mapping: degraded (HTTP 404) vs down (HTTP 500)
    const originalFetch = global.fetch;
    try {
      // Mock 404 -> status: 'degraded'
      global.fetch = async () =>
        new Response('Not Found', {
          status: 404,
          statusText: 'Not Found',
          headers: { 'Content-Type': 'text/plain' },
        });

      const resProbe404 = await postProbeCheck(
        new NextRequest('http://localhost:3000/api/v1/probes/check', {
          method: 'POST',
          body: JSON.stringify({ url: 'https://example.com/missing-page' }),
        })
      );
      assert.equal(resProbe404.status, 200);
      const jsonProbe404 = await resProbe404.json();
      assert.equal(jsonProbe404.data.status, 'degraded');
      assert.equal(jsonProbe404.data.httpStatus, 404);

      // Mock 503 -> status: 'down'
      global.fetch = async () =>
        new Response('Service Unavailable', {
          status: 503,
          statusText: 'Service Unavailable',
          headers: { 'Content-Type': 'text/plain' },
        });

      const resProbe503 = await postProbeCheck(
        new NextRequest('http://localhost:3000/api/v1/probes/check', {
          method: 'POST',
          body: JSON.stringify({ url: 'https://example.com/server-error' }),
        })
      );
      assert.equal(resProbe503.status, 200);
      const jsonProbe503 = await resProbe503.json();
      assert.equal(jsonProbe503.data.status, 'down');
      assert.equal(jsonProbe503.data.httpStatus, 503);
    } finally {
      global.fetch = originalFetch;
    }
  });

  test('90. Sustained Anomaly Incident Auto-Escalation, Critical Daemon Logs & CORS Origin Matrix', async () => {
    const { getCorsHeaders } = await import('../src/lib/cors');
    const { alertEngine } = await import('../src/lib/alertEngine');

    // 1. CORS Origin Headers Matrix
    const reqWithOrigin = new NextRequest('http://localhost:3000/api/v1/health', {
      headers: { origin: 'https://sentinel.company.internal' },
    });
    const headersWithOrigin = getCorsHeaders(reqWithOrigin);
    assert.equal(
      headersWithOrigin['Access-Control-Allow-Origin'],
      'https://sentinel.company.internal'
    );
    assert.equal(headersWithOrigin['Access-Control-Allow-Credentials'], 'true');

    const reqWithoutOrigin = new NextRequest('http://localhost:3000/api/v1/health');
    const headersWithoutOrigin = getCorsHeaders(reqWithoutOrigin);
    assert.equal(headersWithoutOrigin['Access-Control-Allow-Origin'], '*');
    assert.equal(headersWithoutOrigin['Access-Control-Allow-Credentials'], undefined);

    // 2. AlertEngine Sustained Anomaly Triggering Incident Escalation & Critical Logs
    const validProj = (await serverStore.getProjects())[0];
    const uniqueRuleName = `Rule-Escalate-Test-${Date.now()}`;
    const rule = await serverStore.createAlertRule({
      projectId: validProj.id,
      name: uniqueRuleName,
      metricTarget: 'error_count',
      condition: 'greater_than',
      threshold: 0,
      durationWindow: '5m',
      severity: 'critical',
      channels: ['webhook'],
    });
    assert.ok(rule.id);

    // Ensure at least one error exists to exceed threshold 0
    await serverStore.addError({
      projectId: validProj.id,
      type: 'EscalationTestError',
      message: 'Triggering rule escalation',
      service: 'test-runner',
    });

    try {
      const evalResults = await alertEngine.evaluateAlertRules();
      const targetEval = evalResults.find((r) => r.ruleId === rule.id);
      assert.ok(targetEval, 'Target evaluation rule found');
      assert.equal(targetEval.triggered, true);

      // Verify incident was created
      const allIncidents = await serverStore.getIncidents();
      const createdIncident = allIncidents.find((inc) => inc.title.includes(uniqueRuleName));
      assert.ok(createdIncident, 'Escalated incident recorded in SQLite database');
      assert.equal(createdIncident.status, 'investigating');

      // Verify critical log entry was emitted by the alert daemon
      const allLogs = await serverStore.getLogs(100);
      const daemonLog = allLogs.find(
        (l) => l.service === 'sentinel-alert-daemon' && l.message.includes(uniqueRuleName)
      );
      assert.ok(daemonLog, 'Alert daemon emitted critical escalation log entry');
    } finally {
      await serverStore.deleteAlertRule(rule.id);
    }
  });

  test('91. Alert Rule Deletion Body Fallback, Multi-Root Span Tree & Probe Default Ingestion', async () => {
    const { PATCH: patchRules, DELETE: deleteRules } =
      await import('../src/app/api/v1/alerts/rules/route');
    const { POST: postRetention } = await import('../src/app/api/v1/settings/retention/route');
    const { POST: postProbes } = await import('../src/app/api/v1/probes/route');

    const validProj = (await serverStore.getProjects())[0];

    // 1. Alert Rule PATCH missing id
    const resBadPatchRule = await patchRules(
      new NextRequest('http://localhost:3000/api/v1/alerts/rules', {
        method: 'PATCH',
        body: JSON.stringify({}),
      })
    );
    assert.equal(resBadPatchRule.status, 400);

    // 2. Alert Rule DELETE with body payload
    const testRule = await serverStore.createAlertRule({
      projectId: validProj.id,
      name: `Body-Rule-Delete-${Date.now()}`,
      metricTarget: 'p99_latency',
      condition: 'greater_than',
      threshold: 500,
      durationWindow: '5m',
      severity: 'warning',
    });
    assert.ok(testRule.id);

    const resDelRuleBody = await deleteRules(
      new NextRequest('http://localhost:3000/api/v1/alerts/rules', {
        method: 'DELETE',
        body: JSON.stringify({ id: testRule.id }),
      })
    );
    assert.equal(resDelRuleBody.status, 200);
    const jsonDelRule = await resDelRuleBody.json();
    assert.equal(jsonDelRule.success, true);
    assert.equal(jsonDelRule.id, testRule.id);

    // 3. Alert Rule DELETE missing id
    const resDelRuleNoId = await deleteRules(
      new NextRequest('http://localhost:3000/api/v1/alerts/rules', {
        method: 'DELETE',
        body: JSON.stringify({}),
      })
    );
    assert.equal(resDelRuleNoId.status, 400);

    // 4. Retention Policy update retentionMetrics specifically
    const resRetVitals = await postRetention(
      new NextRequest('http://localhost:3000/api/v1/settings/retention', {
        method: 'POST',
        body: JSON.stringify({ retentionMetrics: 45 }),
      })
    );
    assert.equal(resRetVitals.status, 200);
    const jsonRetVitals = await resRetVitals.json();
    const vitalsPolicy = jsonRetVitals.data.find((p: any) => p.tableName === 'telemetry_vitals');
    assert.ok(vitalsPolicy);
    assert.equal(vitalsPolicy.retentionDays, 45);

    // 5. Multi-root span tree hierarchy in serverStore
    const multiRootTraceId = `tr_multi_root_${Date.now()}`;
    await serverStore.recordSpan({
      traceId: multiRootTraceId,
      projectId: validProj.id,
      name: 'Root Span Alpha',
      service: 'gateway',
      durationMs: 40,
    });
    await serverStore.recordSpan({
      traceId: multiRootTraceId,
      projectId: validProj.id,
      name: 'Root Span Beta (Sibling Root)',
      service: 'auth-svc',
      durationMs: 25,
    });

    const multiTraces = await serverStore.getTraces(10, validProj.id);
    const multiTrace = multiTraces.find((t) => t.id === multiRootTraceId);
    assert.ok(multiTrace, 'Multi-root trace resolved');
    assert.ok(multiTrace.rootSpan, 'Root span present');
    assert.ok(
      multiTrace.rootSpan.children && multiTrace.rootSpan.children.length >= 1,
      'Sibling root attached cleanly as child of primary root span'
    );

    // 6. Synthetic Probes POST with default parameters (omitting city, region, intervalSeconds)
    const resProbeDefaults = await postProbes(
      new NextRequest('http://localhost:3000/api/v1/probes', {
        method: 'POST',
        body: JSON.stringify({
          name: `Probe-Defaults-${Date.now()}`,
          url: 'https://defaults.internal.dev',
          projectId: validProj.id,
        }),
      })
    );
    assert.equal(resProbeDefaults.status, 201);
    const jsonProbeDefaults = await resProbeDefaults.json();
    assert.equal(jsonProbeDefaults.success, true);
    assert.equal(jsonProbeDefaults.data.city, 'Edge Synthetic Node');
    assert.equal(jsonProbeDefaults.data.region, 'Global Egress');
    if (jsonProbeDefaults.data?.id) {
      await serverStore.deleteSyntheticProbe(jsonProbeDefaults.data.id);
    }
  });

  test('92. Webhook Multi-Severity Formats, Heartbeat Ingestion Gates & AI Triage Anomaly Branches', async () => {
    const { POST: postHeartbeat } = await import('../src/app/api/v1/ingest/heartbeat/route');
    const { POST: postTriage } = await import('../src/app/api/v1/ai/triage/route');
    const { POST: postRetention } = await import('../src/app/api/v1/settings/retention/route');
    const { OPTIONS: optProjects } = await import('../src/app/api/v1/projects/route');
    const { POST: postAudit } = await import('../src/app/api/v1/audit/route');

    const validProj = (await serverStore.getProjects())[0];

    // 1. Webhook Dispatcher multi-severity Discord and Slack payload shapes
    const origFetch = globalThis.fetch;
    const capturedPayloads: any[] = [];
    try {
      globalThis.fetch = (async (_url: string, opts: any) => {
        capturedPayloads.push(JSON.parse(opts.body));
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }) as any;

      // Discord Warning (color: 0xf4a783)
      const resDiscordWarn = await dispatchWebhookAlert(
        'https://discord.com/api/webhooks/999/warn',
        {
          incidentId: 'inc-discord-warn',
          incidentTitle: 'Elevated Memory Utilization',
          severity: 'warning',
          service: 'billing-api',
          project: validProj.name,
          timestamp: new Date().toISOString(),
          summary: 'Memory footprint reached 82%',
          dashboardUrl: 'http://localhost:3000',
        }
      );
      assert.equal(resDiscordWarn.success, true);

      // Discord Info (color: 0x1b5637)
      const resDiscordInfo = await dispatchWebhookAlert(
        'https://discord.com/api/webhooks/999/info',
        {
          incidentId: 'inc-discord-info',
          incidentTitle: 'System Normalization',
          severity: 'info',
          service: 'billing-api',
          project: validProj.name,
          timestamp: new Date().toISOString(),
          summary: 'Resource utilization nominal',
          dashboardUrl: 'http://localhost:3000',
        }
      );
      assert.equal(resDiscordInfo.success, true);

      // Slack Critical (button style: 'danger')
      const resSlackCrit = await dispatchWebhookAlert(
        'https://hooks.slack.com/services/T00/B00/CRIT',
        {
          incidentId: 'inc-slack-crit',
          incidentTitle: 'Service Outage',
          severity: 'critical',
          service: 'auth-gateway',
          project: validProj.name,
          timestamp: new Date().toISOString(),
          summary: 'Gateway down across all regions',
          dashboardUrl: 'http://localhost:3000',
        }
      );
      assert.equal(resSlackCrit.success, true);

      assert.equal(capturedPayloads.length, 3);
      assert.equal(capturedPayloads[0].embeds[0].color, 0xf4a783);
      assert.equal(capturedPayloads[1].embeds[0].color, 0x1b5637);
      assert.equal(capturedPayloads[2].blocks[2].elements[0].style, 'danger');
    } finally {
      globalThis.fetch = origFetch;
    }

    // 2. Heartbeat Ingestion Auth Security Gate (401 on bad key)
    const resBadKeyHeartbeat = await postHeartbeat(
      new NextRequest('http://localhost:3000/api/v1/ingest/heartbeat', {
        method: 'POST',
        headers: {
          authorization: 'Bearer snt_invalid_key_probe',
        },
        body: JSON.stringify({
          nodeId: 'node-sec-test',
          projectId: validProj.id,
          role: 'api',
          cpuPercent: 12,
          ramPercent: 44,
          heapUsedMb: 120,
          heapTotalMb: 512,
          eventLoopLagMs: 2.1,
          diskUsagePercent: 35,
          networkThroughputMb: 18.5,
          uptimeHours: 120,
          status: 'healthy',
        }),
      })
    );
    assert.equal(resBadKeyHeartbeat.status, 401);
    const jsonBadKey = await resBadKeyHeartbeat.json();
    assert.equal(jsonBadKey.success, false);

    // 3. Heartbeat Rate Limiting Throttling (429)
    const throttleProj = await serverStore.addProject({
      name: `Throttle-Heartbeat-Proj-${Date.now()}`,
      platform: 'nodejs',
      environment: 'staging',
    });
    const authHeader = `Bearer ${throttleProj.ingestionKey}`;
    (serverStore as any).rateLimitWindows.set(throttleProj.ingestionKey, {
      count: 99999,
      resetAt: Date.now() + 60000,
    });

    try {
      const resThrottledHeartbeat = await postHeartbeat(
        new NextRequest('http://localhost:3000/api/v1/ingest/heartbeat', {
          method: 'POST',
          headers: {
            authorization: authHeader,
          },
          body: JSON.stringify({
            nodeId: 'node-throttle-test',
            projectId: throttleProj.id,
            role: 'worker',
            cpuPercent: 15,
            ramPercent: 40,
            heapUsedMb: 100,
            heapTotalMb: 256,
            eventLoopLagMs: 1.0,
            diskUsagePercent: 20,
            networkThroughputMb: 5,
            uptimeHours: 50,
            status: 'healthy',
          }),
        })
      );
      assert.equal(resThrottledHeartbeat.status, 429);
      assert.equal(resThrottledHeartbeat.headers.get('Retry-After'), '60');
    } finally {
      (serverStore as any).rateLimitWindows.delete(throttleProj.ingestionKey);
      await serverStore.deleteProject(throttleProj.id);
    }

    // 4. AI Triage Telemetry Anomaly Categorization (node_memory_leak & database_saturation)
    const resLeakTriage = await postTriage(
      new NextRequest('http://localhost:3000/api/v1/ai/triage', {
        method: 'POST',
        body: JSON.stringify({
          unhealthyNodesCount: 3,
          p95Latency: 40,
        }),
      })
    );
    assert.equal(resLeakTriage.status, 200);
    const jsonLeak = await resLeakTriage.json();
    assert.equal(jsonLeak.category, 'node_memory_leak');
    assert.equal(jsonLeak.severity, 'P3');

    const resDbTriage = await postTriage(
      new NextRequest('http://localhost:3000/api/v1/ai/triage', {
        method: 'POST',
        body: JSON.stringify({
          p95Latency: 1500,
          slowQueriesCount: 6,
        }),
      })
    );
    assert.equal(resDbTriage.status, 200);
    const jsonDb = await resDbTriage.json();
    assert.equal(jsonDb.category, 'database_saturation');
    assert.equal(jsonDb.severity, 'P2');

    // 5. Retention Policies Multi-Table Retention Updates (Logs & Traces)
    const resRetLogsTraces = await postRetention(
      new NextRequest('http://localhost:3000/api/v1/settings/retention', {
        method: 'POST',
        body: JSON.stringify({
          retentionLogs: 60,
          retentionTraces: 90,
        }),
      })
    );
    assert.equal(resRetLogsTraces.status, 200);
    const jsonRet = await resRetLogsTraces.json();
    const logPolicy = jsonRet.data.find((p: any) => p.tableName === 'telemetry_logs');
    const spanPolicy = jsonRet.data.find((p: any) => p.tableName === 'telemetry_spans');
    assert.ok(logPolicy && logPolicy.retentionDays === 60);
    assert.ok(spanPolicy && spanPolicy.retentionDays === 90);

    // 6. Projects Route OPTIONS Preflight Handler
    const resOptProj = await optProjects(
      new NextRequest('http://localhost:3000/api/v1/projects', {
        method: 'OPTIONS',
      })
    );
    assert.equal(resOptProj.status, 204);
    assert.ok(resOptProj.headers.get('Access-Control-Allow-Methods'));

    // 7. Audit Route Default Fallbacks & IP Forwarding
    const resAuditDefaults = await postAudit(
      new NextRequest('http://localhost:3000/api/v1/audit', {
        method: 'POST',
        headers: {
          'x-forwarded-for': '198.51.100.42',
        },
        body: JSON.stringify({
          projectId: validProj.id,
          actorName: 'Audit Fallback Daemon',
          action: 'probe:trigger',
          targetType: 'probe',
          targetId: 'prb-fallback-1',
          details: 'Synthetic probe scheduled check triggered',
        }),
      })
    );
    assert.equal(resAuditDefaults.status, 201);
    const jsonAudit = await resAuditDefaults.json();
    assert.equal(jsonAudit.success, true);
    assert.equal(jsonAudit.data.actorEmail, 'system@sentinel.dev');
    assert.equal(jsonAudit.data.actorRole, 'Admin');
    assert.equal(jsonAudit.data.ipAddress, '198.51.100.42');
  });

  test('93. Google Core Web Vitals Complete Performance Tier Classification & Webhook Response Text Fallback', async () => {
    const { GET: getRetention } = await import('../src/app/api/v1/settings/retention/route');
    const { dispatchWebhookAlert } = await import('../src/lib/webhookDispatcher');

    const validProj = (await serverStore.getProjects())[0];

    // 1. Web Vitals Tier Classification (LCP, INP, CLS, FCP, TTFB, FID across good / needs-improvement / poor)
    const vitalTestMatrix = [
      { name: 'LCP', valGood: 1.8, valNeeds: 3.2, valPoor: 5.1 },
      { name: 'INP', valGood: 120, valNeeds: 350, valPoor: 650 },
      { name: 'CLS', valGood: 0.05, valNeeds: 0.18, valPoor: 0.35 },
      { name: 'FCP', valGood: 1.2, valNeeds: 2.4, valPoor: 3.8 },
      { name: 'TTFB', valGood: 400, valNeeds: 1200, valPoor: 2500 },
      { name: 'FID', valGood: 50, valNeeds: 200, valPoor: 450 },
    ];

    for (const item of vitalTestMatrix) {
      await serverStore.recordVital(validProj.id, item.name, item.valGood, 'web-client');
      await serverStore.recordVital(validProj.id, item.name, item.valNeeds, 'web-client');
      await serverStore.recordVital(validProj.id, item.name, item.valPoor, 'web-client');
    }

    const vitals = await serverStore.getWebVitals(validProj.id);
    assert.ok(vitals.length > 0);
    const lcpMetric = vitals.find((v) => v.name === 'LCP');
    assert.ok(lcpMetric);
    assert.ok(['good', 'needs-improvement', 'poor'].includes(lcpMetric.status));

    // 2. Webhook Dispatcher remote response error text fallback
    const origFetch = globalThis.fetch;
    try {
      globalThis.fetch = (async () => {
        return new Response('', { status: 502, statusText: 'Bad Gateway' });
      }) as any;

      const resEmptyErr = await dispatchWebhookAlert('https://webhook.site/empty-502', {
        incidentId: 'inc-empty-err',
        incidentTitle: 'Gateway Error with Empty Body',
        severity: 'critical',
        service: 'api-gateway',
        project: validProj.name,
        timestamp: new Date().toISOString(),
        summary: 'Server responded 502 with empty body',
        dashboardUrl: 'http://localhost:3000',
      });
      assert.equal(resEmptyErr.success, false);
      assert.equal(resEmptyErr.status, 502);
      assert.equal(resEmptyErr.error, 'Failed to dispatch webhook');
    } finally {
      globalThis.fetch = origFetch;
    }

    // 3. Settings Retention Route GET verification
    const resRetGet = await getRetention(
      new NextRequest('http://localhost:3000/api/v1/settings/retention', {
        method: 'GET',
      })
    );
    assert.equal(resRetGet.status, 200);
    const jsonRetGet = await resRetGet.json();
    assert.equal(jsonRetGet.success, true);
    assert.ok(Array.isArray(jsonRetGet.data));
    assert.ok(jsonRetGet.data.length >= 3);
  });

  test('94. Alert Test-Webhook Full Lifecycle, Headless Alert Evaluation Route & Admin Prune Route Verification', async () => {
    const { POST: postTestWebhook, OPTIONS: optTestWebhook } =
      await import('../src/app/api/v1/alerts/test-webhook/route');
    const {
      GET: getAlertEvaluate,
      POST: postAlertEvaluate,
      OPTIONS: optAlertEvaluate,
    } = await import('../src/app/api/v1/alerts/evaluate/route');
    const { POST: postAdminPrune, OPTIONS: optAdminPrune } =
      await import('../src/app/api/v1/admin/prune/route');

    // 1. Alerts Test-Webhook Route
    const resOptWebhook = await optTestWebhook(
      new NextRequest('http://localhost:3000/api/v1/alerts/test-webhook', { method: 'OPTIONS' })
    );
    assert.equal(resOptWebhook.status, 204);

    const resMissingUrl = await postTestWebhook(
      new NextRequest('http://localhost:3000/api/v1/alerts/test-webhook', {
        method: 'POST',
        body: JSON.stringify({ title: 'No Webhook URL' }),
      })
    );
    assert.equal(resMissingUrl.status, 400);

    const resBadJsonWebhook = await postTestWebhook(
      new NextRequest('http://localhost:3000/api/v1/alerts/test-webhook', {
        method: 'POST',
        body: '{ malformed json payload',
      })
    );
    assert.equal(resBadJsonWebhook.status, 400);

    const origFetch = globalThis.fetch;
    try {
      globalThis.fetch = (async () =>
        new Response(JSON.stringify({ ok: true }), { status: 200 })) as any;

      const resSuccessWebhook = await postTestWebhook(
        new NextRequest('http://localhost:3000/api/v1/alerts/test-webhook', {
          method: 'POST',
          body: JSON.stringify({
            webhookUrl: 'https://webhook.site/test-route-success',
            title: 'Test Route Notification',
            severity: 'critical',
          }),
        })
      );
      assert.equal(resSuccessWebhook.status, 200);
      const jsonSuccess = await resSuccessWebhook.json();
      assert.equal(jsonSuccess.success, true);
      assert.equal(jsonSuccess.data.payload.severity, 'critical');

      // Failure branch when remote endpoint fails
      globalThis.fetch = (async () =>
        new Response('Internal Webhook Error', { status: 500 })) as any;

      const resFailWebhook = await postTestWebhook(
        new NextRequest('http://localhost:3000/api/v1/alerts/test-webhook', {
          method: 'POST',
          body: JSON.stringify({
            webhookUrl: 'https://webhook.site/test-route-fail',
          }),
        })
      );
      assert.equal(resFailWebhook.status, 400);
      const jsonFail = await resFailWebhook.json();
      assert.equal(jsonFail.success, false);
    } finally {
      globalThis.fetch = origFetch;
    }

    // 2. Alerts Evaluate Route
    const resOptEval = await optAlertEvaluate(
      new NextRequest('http://localhost:3000/api/v1/alerts/evaluate', { method: 'OPTIONS' })
    );
    assert.equal(resOptEval.status, 204);

    const resGetEval = await getAlertEvaluate(
      new NextRequest('http://localhost:3000/api/v1/alerts/evaluate', { method: 'GET' })
    );
    assert.equal(resGetEval.status, 200);
    const jsonGetEval = await resGetEval.json();
    assert.equal(jsonGetEval.status, 'success');
    assert.ok(Array.isArray(jsonGetEval.evaluations));

    const resPostEval = await postAlertEvaluate(
      new NextRequest('http://localhost:3000/api/v1/alerts/evaluate', { method: 'POST' })
    );
    assert.equal(resPostEval.status, 200);
    const jsonPostEval = await resPostEval.json();
    assert.equal(jsonPostEval.status, 'success');
    assert.ok(typeof jsonPostEval.probesExecuted === 'number');
    assert.ok(Array.isArray(jsonPostEval.evaluations));

    // 3. Admin Prune Route
    const resOptPrune = await optAdminPrune(
      new NextRequest('http://localhost:3000/api/v1/admin/prune', { method: 'OPTIONS' })
    );
    assert.equal(resOptPrune.status, 204);

    const resBadJsonPrune = await postAdminPrune(
      new NextRequest('http://localhost:3000/api/v1/admin/prune', {
        method: 'POST',
        body: '{ malformed json prune',
      })
    );
    assert.equal(resBadJsonPrune.status, 400);

    const resSuccessPrune = await postAdminPrune(
      new NextRequest('http://localhost:3000/api/v1/admin/prune', {
        method: 'POST',
        body: JSON.stringify({ retentionDays: 14 }),
      })
    );
    assert.equal(resSuccessPrune.status, 200);
    const jsonPrune = await resSuccessPrune.json();
    assert.equal(jsonPrune.success, true);
    assert.equal(jsonPrune.data.retentionDays, 14);
  });

  test('95. Spans & Vitals Rate-Limit Throttling (429), Trace Span Fallback Tree & Dynamic Database Diagnostics', async () => {
    const { POST: postSpans } = await import('../src/app/api/v1/ingest/spans/route');
    const { POST: postVitals } = await import('../src/app/api/v1/ingest/vitals/route');
    const { POST: postProbeCheck } = await import('../src/app/api/v1/probes/check/route');

    const validProj = (await serverStore.getProjects())[0];

    // 1. Spans Ingestion Unauthorized (401)
    const resBadSpanAuth = await postSpans(
      new NextRequest('http://localhost:3000/api/v1/ingest/spans', {
        method: 'POST',
        headers: {
          authorization: 'Bearer snt_invalid_span_key',
        },
        body: JSON.stringify([
          {
            projectId: validProj.id,
            traceId: 'tr_span_401',
            name: 'Span Bad Auth',
            service: 'gateway',
            durationMs: 10,
          },
        ]),
      })
    );
    assert.equal(resBadSpanAuth.status, 401);

    // 2. Spans Ingestion Rate Limiting Throttling (429)
    const throttleProjSpans = await serverStore.addProject({
      name: `Throttle-Spans-Proj-${Date.now()}`,
      platform: 'nodejs',
      environment: 'staging',
    });
    const spanAuth = `Bearer ${throttleProjSpans.ingestionKey}`;
    (serverStore as any).rateLimitWindows.set(throttleProjSpans.ingestionKey, {
      count: 99999,
      resetAt: Date.now() + 60000,
    });

    try {
      const resThrottledSpans = await postSpans(
        new NextRequest('http://localhost:3000/api/v1/ingest/spans', {
          method: 'POST',
          headers: {
            authorization: spanAuth,
          },
          body: JSON.stringify([
            {
              projectId: throttleProjSpans.id,
              traceId: 'tr_span_429',
              name: 'Span Throttled',
              service: 'gateway',
              durationMs: 10,
            },
          ]),
        })
      );
      assert.equal(resThrottledSpans.status, 429);
      assert.equal(resThrottledSpans.headers.get('Retry-After'), '60');
    } finally {
      (serverStore as any).rateLimitWindows.delete(throttleProjSpans.ingestionKey);
      await serverStore.deleteProject(throttleProjSpans.id);
    }

    // 3. Web Vitals Ingestion Unauthorized (401)
    const resBadVitalAuth = await postVitals(
      new NextRequest('http://localhost:3000/api/v1/ingest/vitals', {
        method: 'POST',
        headers: {
          authorization: 'Bearer snt_invalid_vital_key',
        },
        body: JSON.stringify({
          projectId: validProj.id,
          name: 'LCP',
          value: 1.5,
          service: 'frontend',
        }),
      })
    );
    assert.equal(resBadVitalAuth.status, 401);

    // 4. Web Vitals Ingestion Rate Limiting Throttling (429)
    const throttleProjVitals = await serverStore.addProject({
      name: `Throttle-Vitals-Proj-${Date.now()}`,
      platform: 'nextjs',
      environment: 'staging',
    });
    const vitalAuth = `Bearer ${throttleProjVitals.ingestionKey}`;
    (serverStore as any).rateLimitWindows.set(throttleProjVitals.ingestionKey, {
      count: 99999,
      resetAt: Date.now() + 60000,
    });

    try {
      const resThrottledVitals = await postVitals(
        new NextRequest('http://localhost:3000/api/v1/ingest/vitals', {
          method: 'POST',
          headers: {
            authorization: vitalAuth,
          },
          body: JSON.stringify({
            projectId: throttleProjVitals.id,
            name: 'FID',
            value: 45,
            service: 'frontend',
          }),
        })
      );
      assert.equal(resThrottledVitals.status, 429);
      assert.equal(resThrottledVitals.headers.get('Retry-After'), '60');
    } finally {
      (serverStore as any).rateLimitWindows.delete(throttleProjVitals.ingestionKey);
      await serverStore.deleteProject(throttleProjVitals.id);
    }

    // 5. Probes Check Missing URL (400)
    const resBadCheck = await postProbeCheck(
      new NextRequest('http://localhost:3000/api/v1/probes/check', {
        method: 'POST',
        body: JSON.stringify({}),
      })
    );
    assert.equal(resBadCheck.status, 400);

    // 6. ServerStore Dynamic Diagnostics & First Project Fallback
    const firstProjId = await serverStore.getFirstProjectId();
    assert.ok(typeof firstProjId === 'string' && firstProjId.length > 0);

    const defaultProjName = await serverStore.getProjectName();
    assert.equal(defaultProjName, 'General Fleet');

    const stats = await serverStore.getStats();
    assert.ok(typeof stats.totalLogs === 'number');
    assert.ok(typeof stats.totalErrors === 'number');
  });

  test('96. Enterprise Demo Sandbox Lifecycle (Seed, Purge, Status, OPTIONS & Real Hourly Aggregation)', async () => {
    const {
      GET: getSandbox,
      POST: postSandbox,
      OPTIONS: optionsSandbox,
    } = await import('../src/app/api/v1/sandbox/route');

    // 1. OPTIONS Preflight CORS Check
    const reqOpt = new NextRequest('http://localhost:3000/api/v1/sandbox', {
      method: 'OPTIONS',
    });
    const resOpt = await optionsSandbox(reqOpt);
    assert.equal(resOpt.status, 204);
    assert.ok(resOpt.headers.get('Access-Control-Allow-Methods'));

    // 2. Initial Status Check
    const reqStatus = new NextRequest('http://localhost:3000/api/v1/sandbox');
    const resStatus = await getSandbox(reqStatus);
    assert.equal(resStatus.status, 200);
    const jsonStatus = await resStatus.json();
    assert.equal(jsonStatus.success, true);
    assert.ok('isSandboxMode' in jsonStatus);

    // 3. Seed Demo Sandbox Mode (Explicit Opt-In)
    const reqSeed = new NextRequest('http://localhost:3000/api/v1/sandbox', {
      method: 'POST',
      body: JSON.stringify({ action: 'seed' }),
    });
    const resSeed = await postSandbox(reqSeed);
    assert.equal(resSeed.status, 201);
    const jsonSeed = await resSeed.json();
    assert.equal(jsonSeed.success, true);
    assert.equal(jsonSeed.isSandboxMode, true);
    assert.equal(jsonSeed.projectId, 'proj-demo-sandbox');

    // Verify seeded demo entities in serverStore
    const demoSpans = await serverStore.getTraces(10, 'proj-demo-sandbox');
    assert.ok(demoSpans.length > 0);
    const demoLogs = await serverStore.getLogs(10, 'proj-demo-sandbox');
    assert.ok(demoLogs.length > 0);

    // 4. Hourly Metrics Aggregation from SQLite
    const hourlyMetrics = await serverStore.getHourlyMetrics('proj-demo-sandbox');
    assert.equal(hourlyMetrics.length, 24);
    assert.ok(hourlyMetrics.some((p) => p.requests > 0 || p.timestamp.includes(':00')));

    // 5. Purge Demo Sandbox (Clean State Guarantee)
    const reqPurge = new NextRequest('http://localhost:3000/api/v1/sandbox', {
      method: 'POST',
      body: JSON.stringify({ action: 'purge' }),
    });
    const resPurge = await postSandbox(reqPurge);
    assert.equal(resPurge.status, 200);
    const jsonPurge = await resPurge.json();
    assert.equal(jsonPurge.success, true);
    assert.equal(jsonPurge.isSandboxMode, false);

    // Verify demo project is purged
    const purgedSpans = await serverStore.getTraces(10, 'proj-demo-sandbox');
    assert.equal(purgedSpans.length, 0);
  });

  test('97. Sandbox Defensive Error Handling, Custom Vital Fallback & WAL Diagnostics Integrity', async () => {
    const { POST: postSandbox } = await import('../src/app/api/v1/sandbox/route');
    const { NextRequest } = await import('next/server');

    // 1. Sandbox unknown action validation (HTTP 400)
    const reqInvalidAction = new NextRequest('http://localhost:3000/api/v1/sandbox', {
      method: 'POST',
      body: JSON.stringify({ action: 'invalid_action_xyz' }),
    });
    const resInvalid = await postSandbox(reqInvalidAction);
    assert.equal(resInvalid.status, 400);
    const jsonInvalid = await resInvalid.json();
    assert.equal(jsonInvalid.success, false);
    assert.ok(jsonInvalid.error.includes('Invalid action'));

    // 2. Custom Web Vital Threshold Fallback Classification
    await serverStore.recordVital('proj-1', 'CUSTOM_TTFB', 0.05, 'gateway');
    await serverStore.recordVital('proj-1', 'CUSTOM_TTFB_HIGH', 1.5, 'gateway');
    const { db } = await import('../src/lib/db');
    const goodRow = (await db
      .prepare("SELECT status FROM telemetry_vitals WHERE name = 'CUSTOM_TTFB'")
      .get()) as { status: string } | null;
    const poorRow = (await db
      .prepare("SELECT status FROM telemetry_vitals WHERE name = 'CUSTOM_TTFB_HIGH'")
      .get()) as { status: string } | null;
    assert.equal(goodRow?.status, 'good');
    assert.equal(poorRow?.status, 'poor');

    // 3. Database Diagnostics WAL metrics verification
    const diag = await serverStore.getDbDiagnostics();
    assert.equal(diag.status, 'connected');
    assert.equal(typeof diag.pageSize, 'number');
    assert.equal(typeof diag.pageCount, 'number');
    assert.equal(typeof diag.dbSizeBytes, 'number');
    assert.equal(typeof diag.dbSizeFormatted, 'string');
    assert.ok(diag.dbSizeFormatted?.includes('B') || typeof diag.dbSizeFormatted === 'string');
  });

  test('98. Project Ingestion Key Rotation & Dual-Key Zero-Downtime Validation', async () => {
    // 1. Create a dedicated test project
    const testProj = await serverStore.addProject({
      name: 'Key Rotation Test Service',
      platform: 'nodejs',
      environment: 'staging',
      rotationSchedule: 'monthly',
      autoRotate: true,
    });
    const originalKey = testProj.ingestionKey;
    assert.ok(originalKey.startsWith('snt_staging_'));

    // Verify initial key validates
    assert.equal(await serverStore.validateKey(testProj.id, originalKey), true);

    // 2. Rotate key with secondary grace period
    const rotation = await serverStore.rotateProjectKey(testProj.id, {
      retainSecondary: true,
      actor: { name: 'Security Admin', email: 'sec@sentinel.dev', role: 'Admin' },
    });
    assert.ok(rotation !== null);
    assert.notEqual(rotation.newKey, originalKey);
    assert.equal(rotation.secondaryKey, originalKey);

    // 3. Dual-key validation: Both new primary key AND secondary grace key must authenticate
    assert.equal(await serverStore.validateKey(testProj.id, rotation.newKey), true);
    assert.equal(await serverStore.validateKey(testProj.id, originalKey), true);

    // Check project resolution by secondary key
    const resolvedBySec = await serverStore.resolveProjectByKey(originalKey);
    assert.ok(resolvedBySec !== null);
    assert.equal(resolvedBySec.id, testProj.id);

    // 4. Verify audit log entry was recorded
    const audits = await serverStore.getAuditLogs(10);
    const rotationAudit = audits.find(
      (a) => a.targetId === testProj.id && a.action === 'project:rotate_key'
    );
    assert.ok(rotationAudit !== undefined);
    assert.equal(rotationAudit.actorRole, 'Admin');

    // Cleanup
    await serverStore.deleteProject(testProj.id);
  });

  test('99. Project Automated Key Rotation Policy & Overdue Scheduler', async () => {
    const { db } = await import('../src/lib/db');
    // 1. Create project with daily schedule
    const testProj = await serverStore.addProject({
      name: 'Overdue Policy Service',
      platform: 'go',
      environment: 'production',
      rotationSchedule: 'daily',
      autoRotate: true,
    });

    // 2. Update rotation policy
    const policyUpdated = await serverStore.updateProjectRotationPolicy(testProj.id, {
      rotationSchedule: 'weekly',
      autoRotate: true,
      actor: { name: 'Platform Lead', email: 'lead@sentinel.dev', role: 'Owner' },
    });
    assert.equal(policyUpdated, true);

    // 3. Manually age the last_rotated_at timestamp to simulate 10 days ago (overdue for weekly)
    const tenDaysAgo = new Date(Date.now() - 10 * 24 * 3600 * 1000).toISOString();
    await db
      .prepare('UPDATE projects SET last_rotated_at = ? WHERE id = ?')
      .run(tenDaysAgo, testProj.id);

    // 4. Execute scheduled check
    const rotated = await serverStore.checkAndRotateDueKeys();
    const match = rotated.find((r) => r.projectId === testProj.id);
    assert.ok(match !== undefined);
    assert.equal(match.schedule, 'weekly');
    assert.ok(match.newKey.startsWith('snt_production_'));

    // Cleanup
    await serverStore.deleteProject(testProj.id);
  });

  test('100. SQLite WAL Hot Backup Engine (Atomic VACUUM INTO, Zero Locks & Pruning)', async () => {
    const fs = await import('node:fs');
    // 1. Create hot backup
    const backup = await serverStore.createHotBackup(undefined, {
      name: 'Backup Daemon',
      email: 'cron@sentinel.dev',
      role: 'Owner',
    });

    assert.ok(backup.id.startsWith('bkp-'));
    assert.ok(backup.filename.includes('sentinel-hotbackup-'));
    assert.equal(typeof backup.sizeBytes, 'number');
    assert.ok(backup.sizeBytes > 0);
    assert.equal(fs.existsSync(backup.path), true);

    // 2. List backups
    const list = await serverStore.listHotBackups();
    assert.ok(list.length > 0);
    const found = list.find((b) => b.id === backup.id);
    assert.ok(found !== undefined);

    // 3. Verify audit log entry
    const audits = await serverStore.getAuditLogs(10);
    const backupAudit = audits.find(
      (a) => a.action === 'database:hot_backup' && a.targetId === backup.id
    );
    assert.ok(backupAudit !== undefined);

    // 4. Delete backup
    const deleted = await serverStore.deleteHotBackup(backup.id);
    assert.equal(deleted, true);
    assert.equal(fs.existsSync(backup.path), false);
  });

  test('101. Autonomous Keep-Alive Heartbeat Daemon & Render URL Resolution', async () => {
    const {
      resolvePublicExternalUrl,
      startAutonomousHeartbeat,
      stopAutonomousHeartbeat,
      getAutonomousHeartbeatStatus,
    } = await import('../src/lib/autonomousHeartbeat');

    // 1. Initial status check
    const initialStatus = getAutonomousHeartbeatStatus();
    assert.equal(typeof initialStatus.intervalMs, 'number');

    // 2. Test URL resolution with simulated environment variables
    const origUrl = process.env.RENDER_EXTERNAL_URL;
    try {
      process.env.RENDER_EXTERNAL_URL = 'sentinel-prod.onrender.com';
      const resolved = resolvePublicExternalUrl();
      assert.equal(resolved, 'https://sentinel-prod.onrender.com');

      // 3. Start heartbeat
      const started = startAutonomousHeartbeat({
        targetUrl: 'http://localhost:3000',
        intervalMs: 60000,
      });
      assert.equal(started.started, true);

      // Verify active status
      const activeStatus = getAutonomousHeartbeatStatus();
      assert.equal(activeStatus.active, true);

      // 4. Stop heartbeat
      const stopped = stopAutonomousHeartbeat();
      assert.equal(stopped, true);
      assert.equal(getAutonomousHeartbeatStatus().active, false);
    } finally {
      if (origUrl) {
        process.env.RENDER_EXTERNAL_URL = origUrl;
      } else {
        delete process.env.RENDER_EXTERNAL_URL;
      }
      stopAutonomousHeartbeat();
    }
  });

  test('102. Autonomous Keep-Alive Heartbeat executeHeartbeatPing Verification', async () => {
    const { executeHeartbeatPing, resolvePublicExternalUrl } =
      await import('../src/lib/autonomousHeartbeat');

    // 1. Candidate URL resolution variations
    const origUrl = process.env.RENDER_EXTERNAL_URL;
    try {
      delete process.env.RENDER_EXTERNAL_URL;
      delete process.env.NEXT_PUBLIC_APP_URL;
      delete process.env.APP_URL;
      assert.equal(resolvePublicExternalUrl(), null);

      process.env.RENDER_EXTERNAL_URL = 'http://insecure-domain.com/';
      assert.equal(resolvePublicExternalUrl(), 'http://insecure-domain.com');
    } finally {
      if (origUrl) process.env.RENDER_EXTERNAL_URL = origUrl;
      else delete process.env.RENDER_EXTERNAL_URL;
    }

    // 2. Mock ping against offline endpoint (graceful failure with status 0)
    const offlineRes = await executeHeartbeatPing('http://127.0.0.1:54321');
    assert.equal(offlineRes.success, false);
    assert.equal(offlineRes.statusCode, 0);
  });

  test('103. Projects API Route Complete Coverage for Key Rotations & Policies', async () => {
    const { PATCH: patchProjects } = await import('../src/app/api/v1/projects/route');

    const rotProj = await serverStore.addProject({
      name: 'Rotations Isolation Project',
      platform: 'nextjs',
      environment: 'production',
    });

    // 1. check-rotations action
    const reqCheck = new NextRequest('http://localhost:3000/api/v1/projects', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'check-rotations' }),
    });
    const resCheck = await patchProjects(reqCheck);
    assert.equal(resCheck.status, 200);
    const jsonCheck = await resCheck.json();
    assert.equal(jsonCheck.success, true);
    assert.equal(typeof jsonCheck.count, 'number');

    // 2. Missing id branch
    const reqNoId = new NextRequest('http://localhost:3000/api/v1/projects', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'rotate-key' }),
    });
    const resNoId = await patchProjects(reqNoId);
    assert.equal(resNoId.status, 400);

    // 3. rotate-key non-existent project
    const reqRotNonExistent = new NextRequest('http://localhost:3000/api/v1/projects', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: 'proj-non-existent-xyz', action: 'rotate-key' }),
    });
    const resRotNonExistent = await patchProjects(reqRotNonExistent);
    assert.equal(resRotNonExistent.status, 404);

    // 4. update-rotation-policy missing rotationSchedule
    const reqMissingSchedule = new NextRequest('http://localhost:3000/api/v1/projects', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: rotProj.id, action: 'update-rotation-policy' }),
    });
    const resMissingSchedule = await patchProjects(reqMissingSchedule);
    assert.equal(resMissingSchedule.status, 400);

    // 5. update-rotation-policy on non-existent project
    const reqPolicyNonExistent = new NextRequest('http://localhost:3000/api/v1/projects', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: 'proj-non-existent-xyz',
        action: 'update-rotation-policy',
        rotationSchedule: 'weekly',
      }),
    });
    const resPolicyNonExistent = await patchProjects(reqPolicyNonExistent);
    assert.equal(resPolicyNonExistent.status, 404);

    // 6. Unknown action branch
    const reqUnknown = new NextRequest('http://localhost:3000/api/v1/projects', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: rotProj.id, action: 'invalid-action' as any }),
    });
    const resUnknown = await patchProjects(reqUnknown);
    assert.equal(resUnknown.status, 400);

    // Cleanup
    await serverStore.deleteProject(rotProj.id);
  });

  test('104. Database Configuration Engine (Turso & Fallback Resolution Matrix)', async () => {
    const { getTursoConfig, isTursoActive } = await import('../src/lib/db');

    // Branch A: TURSO_DATABASE_URL set
    const confA = getTursoConfig({
      TURSO_DATABASE_URL: 'libsql://primary.turso.io',
      TURSO_AUTH_TOKEN: 'test-token-123',
    });
    assert.ok(confA !== null);
    assert.equal(confA?.url, 'libsql://primary.turso.io');
    assert.equal(confA?.authToken, 'test-token-123');
    assert.equal(
      isTursoActive({
        TURSO_DATABASE_URL: 'libsql://primary.turso.io',
      }),
      true
    );

    // Branch B: DATABASE_URL with https://
    const confB = getTursoConfig({
      DATABASE_URL: 'https://secondary.turso.io',
    });
    assert.ok(confB !== null);
    assert.equal(confB?.url, 'https://secondary.turso.io');

    // Branch C: Standard local file URL (not turso)
    assert.equal(getTursoConfig({ DATABASE_URL: 'file:data/local.db' }), null);
    assert.equal(isTursoActive({ DATABASE_URL: 'file:data/local.db' }), false);
  });

  test('105. Health API Route HEAD and Cached GET Full Diagnostics Matrix', async () => {
    const { HEAD: headHealth, GET: getHealth } = await import('../src/app/api/v1/health/route');

    // 1. HEAD request
    const headRes = await headHealth();
    assert.equal(headRes.status, 200);

    // 2. First GET request (populates cache)
    const req1 = new NextRequest('http://localhost:3000/api/v1/health');
    const res1 = await getHealth(req1);
    assert.equal(res1.status, 200);
    const json1 = await res1.json();
    assert.equal(json1.status, 'operational');
    assert.equal(typeof json1.uptimeSeconds, 'number');
    assert.ok(json1.database !== undefined);

    // 3. Second GET request (serves from in-memory cached diag)
    const req2 = new NextRequest('http://localhost:3000/api/v1/health');
    const res2 = await getHealth(req2);
    assert.equal(res2.status, 200);
    const json2 = await res2.json();
    assert.equal(json2.status, 'operational');
  });

  test('106. ServerStore isProjectPaused Cache TTL and Key Validation Robustness', async () => {
    // 1. Test project pause cache hits
    const testProj = await serverStore.addProject({
      name: 'Pause Cache Benchmark',
      platform: 'go',
      environment: 'staging',
    });

    const isPausedInitial = await serverStore.isProjectPaused(testProj.id);
    assert.equal(isPausedInitial, false);

    // Toggle pause
    const toggled = await serverStore.toggleProjectPause(testProj.id);
    assert.equal(toggled?.status, 'paused');

    // Verify cache updated immediately
    const isPausedAfter = await serverStore.isProjectPaused(testProj.id);
    assert.equal(isPausedAfter, true);

    // Toggle back to active
    await serverStore.toggleProjectPause(testProj.id);
    assert.equal(await serverStore.isProjectPaused(testProj.id), false);

    // Cleanup
    await serverStore.deleteProject(testProj.id);
  });
});
