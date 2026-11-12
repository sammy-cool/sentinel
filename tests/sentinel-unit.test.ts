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

  test('24. Incident Lifecycle State Transitions', () => {
    const incidents = serverStore.getIncidents();
    assert.ok(incidents.length >= 1);
    const target = incidents[0];
    const initialStatus = target.status;

    // Mutate incident status
    const newStatus = initialStatus === 'open' ? 'acknowledged' : 'open';
    const updated = serverStore.updateIncidentStatus(target.id, newStatus);
    assert.equal(updated, true);

    const after = serverStore.getIncidents().find((i) => i.id === target.id);
    assert.equal(after?.status, newStatus);

    // Revert back
    serverStore.updateIncidentStatus(target.id, initialStatus);
  });

  test('25. Structured Log Ingestion and Filter Querying', () => {
    const uniqueService = `svc-test-${Date.now()}`;
    const uniqueLogMsg = `Log entry unit test ${Date.now()}`;
    serverStore.ingestLog(
      {
        level: 'warn',
        message: uniqueLogMsg,
        service: uniqueService,
        metadata: { path: '/v1/checkout', statusCode: 429 },
      },
      'proj-1'
    );

    const logs = serverStore.getLogs(50, 'proj-1', uniqueService);
    assert.ok(logs.length >= 1);
    assert.equal(logs[0].message, uniqueLogMsg);
    assert.equal(logs[0].service, uniqueService);
    assert.equal(logs[0].level.toLowerCase(), 'warn');
  });

  test('26. Server Node Heartbeat Registration and Retrieval', () => {
    const nodeId = `node-test-${Date.now()}`;
    serverStore.recordServerNode({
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

    const nodes = serverStore.getServerNodes();
    const found = nodes.find((n) => n.id === nodeId);
    assert.ok(found !== undefined);
    assert.equal(found?.name, 'worker-node-unit.us-east.sentinel.dev');
    assert.equal(found?.status, 'healthy');
  });

  test('27. Web Vitals (RUM) Ingestion and Metric Verification', () => {
    serverStore.ingestVital(
      {
        name: 'LCP',
        value: 1850,
        rating: 'good',
        url: 'https://sentinel.dev/dashboard',
        service: 'web-storefront',
      },
      'proj-1'
    );

    const vitals = serverStore.getWebVitals('proj-1');
    assert.ok(vitals.length >= 1);
    const lcp = vitals.find((v) => v.name === 'LCP');
    assert.ok(lcp !== undefined);
  });

  test('28. Team Member Role Management & Verification', () => {
    const initialCount = serverStore.getTeamMembers().length;
    const newMember = serverStore.addTeamMember({
      name: 'Rohan Sharma',
      email: `rohan.${Date.now()}@sentinel.dev`,
      role: 'Developer',
    });

    assert.ok(newMember.id.startsWith('usr-'));
    assert.equal(newMember.role, 'Developer');

    const members = serverStore.getTeamMembers();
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

  test('30. Error Grouping & Status Mutation Lifecycle', () => {
    serverStore.ingestError(
      {
        message: 'Database query timeout exceeded',
        type: 'DatabaseTimeoutError',
        service: 'checkout-service',
        stack: 'Error: Database query timeout\n at Query.run (/app/db.js:42:15)',
      },
      'proj-1'
    );

    const errors = serverStore.getErrors('proj-1');
    assert.ok(errors.length >= 1);
    const targetError = errors.find((e) => e.message === 'Database query timeout exceeded');
    assert.ok(targetError !== undefined);

    const updated = serverStore.updateErrorStatus(targetError.id, 'resolved');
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

  test('33. Project Lifecycle: Creation, Pause Toggling, and Deletion', () => {
    const proj = serverStore.addProject({
      name: `Lifecycle Test App ${Date.now()}`,
      platform: 'nextjs',
      environment: 'staging',
    });

    assert.ok(proj.id.startsWith('proj-'));
    assert.equal(proj.status, 'healthy');
    assert.equal(serverStore.isProjectPaused(proj.id), false);

    // Toggle pause
    const paused = serverStore.toggleProjectPause(proj.id);
    assert.equal(paused?.status, 'paused');
    assert.equal(serverStore.isProjectPaused(proj.id), true);

    // Unpause returns to healthy
    const unpaused = serverStore.toggleProjectPause(proj.id);
    assert.equal(unpaused?.status, 'healthy');
    assert.equal(serverStore.isProjectPaused(proj.id), false);

    // Delete project
    const deleted = serverStore.deleteProject(proj.id);
    assert.equal(deleted, true);
    assert.equal(serverStore.isProjectPaused(proj.id), false);
  });

  test('34. Global Telemetry Aggregation Stats & Dynamic Fallback Resolution', () => {
    const stats = serverStore.getStats();
    assert.ok(typeof stats.totalLogs === 'number');
    assert.ok(typeof stats.totalErrors === 'number');
    assert.ok(stats.totalLogs >= 0);

    const firstId = serverStore.getFirstProjectId();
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

  test('40. ServerStore toggleAlertRule and updateProbeResult Status Transitions', () => {
    const rules = serverStore.getAlertRules();
    if (rules.length > 0) {
      const targetRule = rules[0];
      const toggled = serverStore.toggleAlertRule(targetRule.id);
      assert.equal(toggled, !targetRule.enabled);
      // Toggle back to preserve initial state
      serverStore.toggleAlertRule(targetRule.id);
    }

    const probes = serverStore.getSyntheticProbes();
    if (probes.length > 0) {
      const targetProbe = probes[0];
      serverStore.updateProbeResult(targetProbe.id, 200, 45, 'up');
      const updated = serverStore.getSyntheticProbes().find((p) => p.id === targetProbe.id);
      assert.equal(updated?.latencyMs, 45);
      assert.equal(updated?.status, 'up');
    }
  });

  test('41. ServerStore updateIncidentStatus and updateRetentionPolicy Verification', () => {
    const incidents = serverStore.getIncidents();
    if (incidents.length > 0) {
      const inc = incidents[0];
      const res = serverStore.updateIncidentStatus(inc.id, 'acknowledged');
      assert.equal(res, true);
    }

    const updatedPolicy = serverStore.updateRetentionPolicy('telemetry_logs', 45);
    assert.equal(updatedPolicy, true);
    const policies = serverStore.getRetentionPolicies();
    const logPolicy = policies.find((p) => p.tableName === 'telemetry_logs');
    assert.equal(logPolicy?.retentionDays, 45);
  });
});
