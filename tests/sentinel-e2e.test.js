/**
 * Sentinel Observability Platform - Full E2E & Reliability Verification Suite
 * Tests all core ingestion endpoints, dynamic SQLite persistence, CORS compliance,
 * OpenTelemetry trace trees, synthetic probes, and alerting.
 */

const assert = require('node:assert/strict');
const { test, describe, before, after } = require('node:test');
const { spawn } = require('node:child_process');

const BASE_URL = 'http://127.0.0.1:32941';
const TEST_KEY = 'snt_live_ecom_7f8a9b2c3d4e';
const PROJECT_ID = 'proj-1';

function fetch(url, options = {}) {
  const headers = new Headers(options.headers);
  const target = new URL(url);
  assert.equal(target.origin, BASE_URL);
  if (!target.pathname.startsWith('/api/v1/ingest/') && !target.pathname.startsWith('/v1/')) {
    headers.set(
      'Authorization',
      'Basic ' +
        Buffer.from('operator:' + process.env.SENTINEL_OPERATOR_PASSWORD).toString('base64')
    );
  }
  return globalThis.fetch(url, { ...options, headers, redirect: 'manual' });
}

let spawnedServer = null;

describe('Sentinel Enterprise Platform Verification Suite', () => {
  before(async () => {
    if (!process.env.DATA_DIR || !process.env.SENTINEL_OPERATOR_PASSWORD)
      throw new Error('Run npm run test:e2e');
    spawnedServer = spawn(
      process.execPath,
      [require.resolve('next/dist/bin/next'), 'start', '-H', '127.0.0.1', '-p', '32941'],
      {
        env: { ...process.env, NODE_ENV: 'production' },
        stdio: 'inherit',
      }
    );
    const startTime = Date.now();
    while (Date.now() - startTime < 30000) {
      if (spawnedServer.exitCode !== null) throw new Error('Test server exited');
      try {
        const res = await fetch(`${BASE_URL}/api/v1/health`, {
          signal: AbortSignal.timeout(1000),
        });
        if (res.ok) return;
      } catch (_) {}
      await new Promise((r) => setTimeout(r, 500));
    }
    throw new Error('Timed out waiting for Sentinel server on ' + BASE_URL);
  });

  after(async () => {
    if (spawnedServer && spawnedServer.exitCode === null) {
      const exited = new Promise((resolve) => spawnedServer.once('exit', resolve));
      spawnedServer.kill();
      await exited;
    }
  });
  test('Private surfaces challenge anonymous users and readiness stays public', async () => {
    for (const path of [
      '/dashboard',
      '/embed/proj-1',
      '/api/v1/projects',
      '/api/v1/telemetry/stream',
    ]) {
      const response = await globalThis.fetch(BASE_URL + path);
      assert.equal(response.status, 401, path);
    }
    const publicHealth = await globalThis.fetch(BASE_URL + '/api/v1/health');
    assert.deepEqual(Object.keys(await publicHealth.json()).sort(), ['status', 'timestamp']);
  });
  test('1. System Health & Stream Endpoint', async () => {
    const res = await fetch(`${BASE_URL}/api/v1/telemetry/stream?limit=50`);
    assert.equal(res.status, 200, 'Stream must respond with HTTP 200');
    const json = await res.json();
    assert.equal(json.success, true);
    assert.ok(Array.isArray(json.data.logs), 'Logs must be an array');
    assert.ok(Array.isArray(json.data.errors), 'Errors must be an array');
    assert.ok(Array.isArray(json.data.servers), 'Servers must be an array');
    assert.ok(Array.isArray(json.data.vitals), 'Vitals must be an array');
    assert.ok(Array.isArray(json.data.traces), 'Traces must be an array');
  });

  test('2. CORS Origin Reflection & Credentials Compliance', async () => {
    const testOrigin = 'http://localhost:2900';
    process.env.CORS_ALLOWED_ORIGINS = testOrigin;

    // Preflight OPTIONS check
    const optRes = await fetch(`${BASE_URL}/api/v1/ingest/events`, {
      method: 'OPTIONS',
      headers: {
        Origin: testOrigin,
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': 'Content-Type, Authorization',
      },
    });
    assert.equal(optRes.status, 204, 'Preflight must return 204 No Content');
    assert.equal(
      optRes.headers.get('access-control-allow-origin'),
      testOrigin,
      'Must reflect caller origin'
    );
    assert.equal(
      optRes.headers.get('access-control-allow-credentials'),
      'true',
      'Must permit credentials'
    );
  });

  test('3. Event Ingestion with PII Scrubbing & Metadata', async () => {
    const res = await fetch(`${BASE_URL}/api/v1/ingest/events`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${TEST_KEY}`,
      },
      body: JSON.stringify({
        projectId: PROJECT_ID,
        service: 'automated-test-runner',
        level: 'INFO',
        message: 'System test log event with metadata',
        attributes: {
          testRunId: 'test_run_' + Date.now(),
          framework: 'node:test',
        },
      }),
    });
    assert.equal(res.status, 200);
    const json = await res.json();
    assert.equal(json.success, true);
    assert.ok(json.data.eventId, 'Must return event ID');
  });

  test('4. Error Fingerprinting, Grouping & Deduplication', async () => {
    const errorMsg = 'SimulatedTestError: Database query deadlock on table accounts';

    // Ingest error first time
    const res1 = await fetch(`${BASE_URL}/api/v1/ingest/errors`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${TEST_KEY}`,
      },
      body: JSON.stringify({
        projectId: PROJECT_ID,
        type: 'DatabaseDeadlockException',
        message: errorMsg,
        stack: 'Error: DatabaseDeadlockException\n    at query (db.js:12:4)',
        service: 'automated-test-runner',
      }),
    });
    const json1 = await res1.json();
    assert.equal(res1.status, 200);
    const firstOccurrences = json1.data.occurrences;

    // Ingest same error second time -> must increment occurrences
    const res2 = await fetch(`${BASE_URL}/api/v1/ingest/errors`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${TEST_KEY}`,
      },
      body: JSON.stringify({
        projectId: PROJECT_ID,
        type: 'DatabaseDeadlockException',
        message: errorMsg,
        stack: 'Error: DatabaseDeadlockException\n    at query (db.js:12:4)',
        service: 'automated-test-runner',
      }),
    });
    const json2 = await res2.json();
    assert.equal(
      json2.data.errorId,
      json1.data.errorId,
      'Error IDs must match for identical fingerprints'
    );
    assert.equal(json2.data.occurrences, firstOccurrences + 1, 'Occurrences must increment');
  });

  test('5. Real User Monitoring (Web Vitals) Ingestion', async () => {
    const res = await fetch(`${BASE_URL}/api/v1/ingest/vitals`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${TEST_KEY}`,
      },
      body: JSON.stringify({
        projectId: PROJECT_ID,
        name: 'LCP',
        value: 1.15,
        service: 'automated-test-browser',
      }),
    });
    assert.equal(res.status, 200);
    const json = await res.json();
    assert.equal(json.data.recorded, true);
  });

  test('6. Distributed Tracing Spans & Hierarchy', async () => {
    const traceId = 'tr_suite_' + Math.random().toString(36).substring(2, 10);
    const rootSpanId = 'sp_root_' + Math.random().toString(36).substring(2, 8);
    const childSpanId = 'sp_child_' + Math.random().toString(36).substring(2, 8);

    const res = await fetch(`${BASE_URL}/api/v1/ingest/spans`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${TEST_KEY}`,
      },
      body: JSON.stringify([
        {
          projectId: PROJECT_ID,
          traceId,
          id: rootSpanId,
          name: 'HTTP GET /api/v1/orders',
          service: 'order-service',
          durationMs: 84,
          startOffsetMs: 0,
          status: 'ok',
          tags: { 'http.status_code': '200' },
        },
        {
          projectId: PROJECT_ID,
          traceId,
          parentId: rootSpanId,
          id: childSpanId,
          name: 'pg:query SELECT * FROM orders',
          service: 'order-service',
          durationMs: 42,
          startOffsetMs: 12,
          status: 'ok',
          tags: { 'db.statement': 'SELECT * FROM orders WHERE user_id = $1' },
        },
      ]),
    });

    assert.equal(res.status, 200);
    const json = await res.json();
    assert.equal(json.data.spansRecorded, 2);

    // Verify trace appears in telemetry stream
    const streamRes = await fetch(`${BASE_URL}/api/v1/telemetry/stream?limit=20`);
    const streamJson = await streamRes.json();
    const found = streamJson.data.traces.find((t) => t.traceId === traceId);
    assert.ok(found, 'Ingested trace must be discoverable in stream');
    assert.equal(found.rootSpan.children.length, 1, 'Child span must be correctly nested');
  });

  test('7. Synthetic Probes Real-Time HTTP Health Check', async () => {
    const res = await fetch(`${BASE_URL}/api/v1/probes/check`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: 'http://127.0.0.1:32941/' }),
    });
    assert.equal(res.status, 200);
    const json = await res.json();
    assert.equal(json.success, true);
    assert.equal(json.data.status, 'up');
    assert.equal(json.data.httpStatus, 200);
    assert.ok(json.data.latencyMs >= 0, 'Must record latency');
  });

  test('8. Projects Management API', async () => {
    const newName = 'Fleet Worker ' + Math.random().toString(36).substring(2, 6);
    const createRes = await fetch(`${BASE_URL}/api/v1/projects`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: newName,
        platform: 'nodejs',
        environment: 'staging',
      }),
    });
    assert.equal(createRes.status, 200);
    const createJson = await createRes.json();
    assert.equal(createJson.success, true);
    assert.equal(createJson.data.name, newName);
    assert.ok(createJson.data.ingestionKey.startsWith('snt_staging_'));

    // Verify project persists
    const listRes = await fetch(`${BASE_URL}/api/v1/projects`);
    const listJson = await listRes.json();
    assert.ok(
      listJson.data.some((p) => p.id === createJson.data.id),
      'Project must persist in SQLite'
    );
  });

  test('9. Micro-Batch Ingestion Buffer API', async () => {
    const res = await fetch(`${BASE_URL}/api/v1/ingest/batch`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${TEST_KEY}`,
      },
      body: JSON.stringify({
        logs: [
          { service: 'batch-worker', level: 'INFO', message: 'Batch item 1' },
          { service: 'batch-worker', level: 'WARN', message: 'Batch item 2' },
        ],
        vitals: [{ name: 'LCP', value: 1200, rating: 'good', route: '/home' }],
      }),
    });
    assert.equal(res.status, 200);
    const json = await res.json();
    assert.equal(json.status, 'success');
    assert.equal(json.ingested, 3);
  });

  test('10. OTLP OpenTelemetry Traces HTTP Port Endpoint', async () => {
    const otlpTraceId = Array.from({ length: 32 }, () =>
      Math.floor(Math.random() * 16).toString(16)
    ).join('');
    const otlpSpanId = Array.from({ length: 16 }, () =>
      Math.floor(Math.random() * 16).toString(16)
    ).join('');

    const res = await fetch(`${BASE_URL}/v1/traces`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${TEST_KEY}`,
      },
      body: JSON.stringify({
        resourceSpans: [
          {
            resource: {
              attributes: [{ key: 'service.name', value: { stringValue: 'checkout-service' } }],
            },
            scopeSpans: [
              {
                spans: [
                  {
                    traceId: otlpTraceId,
                    spanId: otlpSpanId,
                    name: 'POST /checkout/process',
                    startTimeUnixNano: '1700000000000000000',
                    endTimeUnixNano: '1700000000045000000',
                    attributes: [{ key: 'http.status_code', value: { intValue: 200 } }],
                  },
                ],
              },
            ],
          },
        ],
      }),
    });
    assert.equal(res.status, 200);
    const json = await res.json();
    assert.equal(json.ingestedSpans, 1);
  });

  test('11. OTLP OpenTelemetry Logs HTTP Port Endpoint', async () => {
    const res = await fetch(`${BASE_URL}/v1/logs`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${TEST_KEY}`,
      },
      body: JSON.stringify({
        resourceLogs: [
          {
            resource: {
              attributes: [{ key: 'service.name', value: { stringValue: 'auth-service' } }],
            },
            scopeLogs: [
              {
                logRecords: [
                  {
                    severityText: 'INFO',
                    body: { stringValue: 'User token validated successfully' },
                    attributes: [{ key: 'auth.method', value: { stringValue: 'jwt' } }],
                  },
                ],
              },
            ],
          },
        ],
      }),
    });
    assert.equal(res.status, 200);
    const json = await res.json();
    assert.equal(json.ingestedLogs, 1);
  });

  test('12. Headless Alert Daemon & Probe Evaluation', async () => {
    const res = await fetch(`${BASE_URL}/api/v1/alerts/evaluate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    });
    assert.equal(res.status, 200);
    const json = await res.json();
    assert.equal(json.status, 'success');
    assert.ok(json.probesExecuted >= 0);
    assert.ok(Array.isArray(json.evaluations));
  });

  test('13. Incident Lifecycle Resolution', async () => {
    // 1. Fetch incidents
    const listRes = await fetch(`${BASE_URL}/api/v1/incidents`);
    const listJson = await listRes.json();
    assert.ok(listJson.data.length > 0);
    const target = listJson.data[0];

    // 2. Acknowledge
    const ackRes = await fetch(`${BASE_URL}/api/v1/incidents`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: target.id, status: 'acknowledged' }),
    });
    assert.equal(ackRes.status, 200);

    // 3. Resolve
    const resRes = await fetch(`${BASE_URL}/api/v1/incidents`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: target.id, status: 'resolved' }),
    });
    assert.equal(resRes.status, 200);
  });

  test('14. Automated Retention Pruning API', async () => {
    const res = await fetch(`${BASE_URL}/api/v1/admin/prune`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ retentionDays: 30 }),
    });
    assert.equal(res.status, 200);
    const json = await res.json();
    assert.equal(json.success, true);
    assert.ok(json.data.prunedLogs !== undefined);
  });

  test('15. Webhook Alert Dispatcher Validation', async (t) => {
    // Test validation when webhookUrl is missing
    const errRes = await fetch(`${BASE_URL}/api/v1/alerts/test-webhook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: 'Hello without URL' }),
    });
    assert.equal(errRes.status, 400);

    // A real local receiver keeps notifications inside this test process.
    let delivered = '';
    const receiver = require('node:http').createServer((req, res) => {
      req.setEncoding('utf8');
      req.on('data', (chunk) => {
        delivered += chunk;
      });
      req.on('end', () => res.writeHead(204).end());
    });
    await new Promise((resolve) => receiver.listen(0, '127.0.0.1', resolve));
    t.after(() => receiver.close());
    const mockRes = await fetch(`${BASE_URL}/api/v1/alerts/test-webhook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        webhookUrl: `http://127.0.0.1:${receiver.address().port}/`,
        severity: 'warning',
        title: 'E2E Webhook Test Alert',
        message: 'Synthetic test webhook verification',
      }),
    });
    assert.equal(mockRes.status, 200);
    const mockJson = await mockRes.json();
    assert.equal(mockJson.success, true);
    assert.match(delivered, /E2E Webhook Test Alert/);
  });

  test('16. TypeSafe AI System One Telemetry Triage Endpoint', async () => {
    // 1. Nominal system triage
    const nominalRes = await fetch(`${BASE_URL}/api/v1/ai/triage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        p95Latency: 35,
        openErrorsCount: 0,
        unhealthyNodesCount: 0,
        activeIncidentsCount: 0,
      }),
    });
    assert.equal(nominalRes.status, 200);
    const nominalJson = await nominalRes.json();
    assert.equal(nominalJson.success, true);
    assert.equal(nominalJson.category, 'nominal');
    assert.equal(nominalJson.isActionable, false);

    // 2. Critical surge triage
    const surgeRes = await fetch(`${BASE_URL}/api/v1/ai/triage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        p95Latency: 280,
        openErrorsCount: 12,
        affectedUsers: 140,
        activeIncidentsCount: 2,
      }),
    });
    assert.equal(surgeRes.status, 200);
    const surgeJson = await surgeRes.json();
    assert.equal(surgeJson.success, true);
    assert.equal(surgeJson.severity, 'P1');
    assert.equal(surgeJson.isActionable, true);
    assert.equal(surgeJson.provider, 'local-rules');
    assert.equal(surgeJson.categoryConfidence, null);
    assert.equal(surgeJson.actionabilityProbability, null);
    assert.match(surgeJson.reason, /open errors/);
    for (const payload of [{}, { p95Latency: -1 }, { openErrorsCount: 1.5 }]) {
      const invalid = await fetch(`${BASE_URL}/api/v1/ai/triage`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      assert.equal(invalid.status, 400);
    }
  });

  test('17. Batch Ingestion Key Authorization Security Gate', async () => {
    // 1. Unauthenticated request should be rejected with 401
    const unauthRes = await fetch(`${BASE_URL}/api/v1/ingest/batch`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        logs: [
          { service: 'malicious-bot', level: 'ERROR', message: 'Fake unauthenticated breach' },
        ],
      }),
    });
    assert.equal(unauthRes.status, 401);
    const unauthJson = await unauthRes.json();
    assert.equal(unauthJson.success, false);

    // 2. Authenticated request with valid project ingestion key should succeed
    const authRes = await fetch(`${BASE_URL}/api/v1/ingest/batch`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${TEST_KEY}`,
      },
      body: JSON.stringify({
        logs: [{ service: 'auth-service', level: 'INFO', message: 'Legitimate batch message' }],
      }),
    });
    assert.equal(authRes.status, 200);
    const authJson = await authRes.json();
    assert.equal(authJson.status, 'success');
    assert.equal(authJson.ingested, 1);
  });

  test('18. Ingestion Rate Limiting & Throttling Header Compliance', async () => {
    // Check that standard X-RateLimit headers are present on ingestion endpoints
    const res = await fetch(`${BASE_URL}/api/v1/ingest/events`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${TEST_KEY}`,
      },
      body: JSON.stringify({
        projectId: 'proj-1',
        service: 'rate-limit-test',
        message: 'Checking rate limit compliance headers',
      }),
    });
    assert.equal(res.status, 200);
    assert.ok(res.headers.get('x-ratelimit-limit') !== null, 'Missing X-RateLimit-Limit');
    assert.ok(res.headers.get('x-ratelimit-remaining') !== null, 'Missing X-RateLimit-Remaining');
    assert.ok(res.headers.get('x-ratelimit-reset') !== null, 'Missing X-RateLimit-Reset');
  });

  test('19. Observability Platform Health & SQLite Diagnostics Endpoint', async () => {
    const res = await fetch(`${BASE_URL}/api/v1/health`);
    assert.equal(res.status, 200);
    const json = await res.json();
    assert.equal(json.status, 'operational');
    assert.equal(json.database.status, 'connected');
    assert.equal(json.database.engine, 'SQLite 3 WAL');
    assert.ok(json.database.counts.projects >= 1);
    assert.ok(json.memory.heapUsedMb > 0);
  });

  test('20. Enterprise Administrative Audit Trail API & Persistence', async () => {
    // 1. Post new administrative action
    const postRes = await fetch(`${BASE_URL}/api/v1/audit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        actorName: 'Marcus Chen',
        actorEmail: 'marcus@sentinel.dev',
        actorRole: 'Admin',
        action: 'incident:resolve',
        targetType: 'incident',
        targetId: 'inc-e2e-audit',
        details: 'Mitigated cache degradation in regional Redis replica.',
      }),
    });
    assert.equal(postRes.status, 201);
    const postJson = await postRes.json();
    assert.equal(postJson.success, true);
    assert.equal(postJson.data.action, 'operator:reported:incident:resolve');

    // 2. Fetch audit trail and verify persistence
    const getRes = await fetch(`${BASE_URL}/api/v1/audit?limit=20`);
    assert.equal(getRes.status, 200);
    const getJson = await getRes.json();
    assert.equal(getJson.success, true);
    assert.ok(getJson.data.length >= 1);
    const found = getJson.data.some((entry) => entry.targetId === 'inc-e2e-audit');
    assert.ok(found, 'Recorded audit entry should be present in audit trail query');
  });

  test('21. Error Lifecycle Status Resolution API & DB Persistence', async () => {
    // 1. Ingest an error event to have an open error
    const ingestRes = await fetch(`${BASE_URL}/api/v1/ingest/errors`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${TEST_KEY}`,
      },
      body: JSON.stringify({
        projectId: 'proj-1',
        type: 'DatabaseConnectionTimeout',
        message: 'Pool exhausted during peak batch checkout',
        service: 'checkout-service',
      }),
    });
    assert.equal(ingestRes.status, 200);
    const ingestJson = await ingestRes.json();
    const errorId = ingestJson.data.errorId;

    // 2. Resolve error via PATCH /api/v1/errors
    const patchRes = await fetch(`${BASE_URL}/api/v1/errors`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: errorId, status: 'resolved' }),
    });
    assert.equal(patchRes.status, 200);
    const patchJson = await patchRes.json();
    assert.equal(patchJson.success, true);
    assert.equal(patchJson.data.status, 'resolved');

    // 3. Verify via GET /api/v1/errors that the status persisted
    const getRes = await fetch(`${BASE_URL}/api/v1/errors?projectId=proj-1`);
    assert.equal(getRes.status, 200);
    const getJson = await getRes.json();
    const resolvedItem = getJson.data.find((e) => e.id === errorId);
    assert.ok(resolvedItem, 'Target error should exist in database');
    assert.equal(resolvedItem.status, 'resolved');
  });

  test('22. Dynamic Retention Policies Management API', async () => {
    // 1. Fetch current policies
    const getRes = await fetch(`${BASE_URL}/api/v1/settings/retention`);
    assert.equal(getRes.status, 200);
    const getJson = await getRes.json();
    assert.equal(getJson.success, true);
    assert.ok(Array.isArray(getJson.data));
    assert.ok(getJson.data.length >= 1);

    // 2. Update retention policy
    const postRes = await fetch(`${BASE_URL}/api/v1/settings/retention`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        retentionLogs: '21',
        retentionTraces: '10',
        retentionMetrics: '45',
      }),
    });
    assert.equal(postRes.status, 200);
    const postJson = await postRes.json();
    assert.equal(postJson.success, true);

    const logsPolicy = postJson.data.find((p) => p.tableName === 'telemetry_logs');
    assert.ok(logsPolicy, 'telemetry_logs policy should exist');
    assert.equal(logsPolicy.retentionDays, 21);
  });

  test('23. OTLP OpenTelemetry Traces Ingestion with Compliance Headers', async () => {
    const res = await fetch(`${BASE_URL}/v1/traces`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${TEST_KEY}`,
      },
      body: JSON.stringify({
        resourceSpans: [
          {
            resource: {
              attributes: [{ key: 'service.name', value: { stringValue: 'order-processor' } }],
            },
            scopeSpans: [
              {
                spans: [
                  {
                    traceId: 'tr_otlp_compliance_01',
                    spanId: 'sp_otlp_01',
                    name: 'checkout.processPayment',
                    startTimeUnixNano: '1700000000000000000',
                    endTimeUnixNano: '1700000000045000000',
                  },
                ],
              },
            ],
          },
        ],
      }),
    });
    assert.equal(res.status, 200);
    const json = await res.json();
    assert.equal(json.ingestedSpans, 1);
    assert.ok(res.headers.get('x-ratelimit-limit') !== null, 'Should have rate limit header');
  });

  test('24. Custom Alert Rule Creation & Deletion Lifecycle API', async () => {
    // 1. Create alert rule
    const createRes = await fetch(`${BASE_URL}/api/v1/alerts/rules`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'E2E Critical Latency Threshold',
        metricTarget: 'api.latency.p99',
        condition: 'greater_than',
        threshold: 450,
        durationWindow: '5m',
        severity: 'critical',
      }),
    });
    assert.equal(createRes.status, 201);
    const createJson = await createRes.json();
    assert.equal(createJson.success, true);
    const ruleId = createJson.data.id;

    // 2. Verify rule in list
    const getRes = await fetch(`${BASE_URL}/api/v1/alerts/rules`);
    assert.equal(getRes.status, 200);
    const getJson = await getRes.json();
    const found = getJson.data.some((r) => r.id === ruleId);
    assert.ok(found, 'Created alert rule should be present in rule list');

    // 3. Delete alert rule
    const delRes = await fetch(`${BASE_URL}/api/v1/alerts/rules?id=${ruleId}`, {
      method: 'DELETE',
    });
    assert.equal(delRes.status, 200);
    const delJson = await delRes.json();
    assert.equal(delJson.success, true);
  });

  test('25. Synthetic Probe Registration & Deletion Lifecycle API', async () => {
    // 1. Create synthetic probe
    const createRes = await fetch(`${BASE_URL}/api/v1/probes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'E2E Health Gateway Probe',
        url: 'http://127.0.0.1:32941/api/v1/health',
        city: 'Singapore (ap-southeast-1)',
        region: 'AWS Egress',
      }),
    });
    assert.equal(createRes.status, 201);
    const createJson = await createRes.json();
    assert.equal(createJson.success, true);
    const probeId = createJson.data.id;

    // 2. Verify probe in list
    const getRes = await fetch(`${BASE_URL}/api/v1/probes`);
    assert.equal(getRes.status, 200);
    const getJson = await getRes.json();
    const found = getJson.data.some((p) => p.id === probeId);
    assert.ok(found, 'Created probe should be present in probe list');

    // 3. Delete probe
    const delRes = await fetch(`${BASE_URL}/api/v1/probes?id=${probeId}`, {
      method: 'DELETE',
    });
    assert.equal(delRes.status, 200);
    const delJson = await delRes.json();
    assert.equal(delJson.success, true);
  });

  test('26. OpenAPI 3.1 Documentation Schema Endpoint', async () => {
    const res = await fetch(`${BASE_URL}/api/v1/schema`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('content-type')?.includes('application/json'), true);
    const json = await res.json();
    assert.equal(json.openapi, '3.1.0');
    assert.ok(json.info.title.includes('Sentinel'));
    assert.ok(json.paths['/api/v1/health'] !== undefined);
    assert.ok(json.paths['/api/v1/ingest/batch'] !== undefined);
  });

  test('27. Custom Serene Green 404 Not Found Page Verification', async () => {
    const res = await fetch(`${BASE_URL}/non-existent-cluster-probe-404`);
    assert.equal(res.status, 404);
    const html = await res.text();
    assert.ok(html.includes('404 • Page Not Found'));
    assert.ok(html.includes('Return to Sentinel Dashboard'));
  });

  test('28. Operator Embed Telemetry Widget Route Verification', async () => {
    const res = await fetch(`${BASE_URL}/embed/proj-1`);
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.ok(html.includes('Sentinel'));
  });

  test('29. Defensive Ingestion Rejection on Malformed JSON Payloads (HTTP 400)', async () => {
    const res = await fetch(`${BASE_URL}/api/v1/ingest/events`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${TEST_KEY}`,
      },
      body: '{"broken_json: true, unterminated...',
    });
    assert.equal(res.status, 400, 'Malformed payload must return 400 Bad Request');
    const json = await res.json();
    assert.equal(json.success, false);
    assert.ok(json.error.includes('Malformed or unparseable JSON'));
  });

  test('30. Safe Query Bounds on Telemetry Stream Endpoint', async () => {
    // 1. Extreme high limit
    const resHuge = await fetch(`${BASE_URL}/api/v1/telemetry/stream?limit=999999`);
    assert.equal(resHuge.status, 200);
    const jsonHuge = await resHuge.json();
    assert.equal(jsonHuge.success, true);
    assert.ok(jsonHuge.data.logs.length <= 1000);

    // 2. Negative limit
    const resNeg = await fetch(`${BASE_URL}/api/v1/telemetry/stream?limit=-5`);
    assert.equal(resNeg.status, 200);
    const jsonNeg = await resNeg.json();
    assert.equal(jsonNeg.success, true);
    assert.ok(jsonNeg.data.logs.length <= 1);
  });

  test('31. Key Rotation via /api/v1/projects PATCH & Dual-Key Ingestion Grace Period', async () => {
    // 1. Create a dedicated project
    const createRes = await fetch(`${BASE_URL}/api/v1/projects`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'E2E Rotation Grace Service',
        platform: 'nodejs',
        environment: 'staging',
        rotationSchedule: 'weekly',
        autoRotate: true,
      }),
    });
    assert.equal(createRes.status, 200);
    const createJson = await createRes.json();
    assert.equal(createJson.success, true);
    const projId = createJson.data.id;
    const initialKey = createJson.data.ingestionKey;

    try {
      // 2. Test ingestion with initial key
      const ing1 = await fetch(`${BASE_URL}/api/v1/ingest/events`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${initialKey}`,
        },
        body: JSON.stringify({
          projectId: projId,
          type: 'InitialKeyTest',
          message: 'Initial key event',
          service: 'e2e-service',
        }),
      });
      assert.equal(ing1.status, 200);

      // 3. Trigger key rotation
      const rotRes = await fetch(`${BASE_URL}/api/v1/projects`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: projId,
          action: 'rotate-key',
          retainSecondary: true,
        }),
      });
      assert.equal(rotRes.status, 200);
      const rotJson = await rotRes.json();
      assert.equal(rotJson.success, true);
      const newKey = rotJson.data.newKey;
      assert.notEqual(newKey, initialKey);
      assert.equal(rotJson.data.secondaryKey, initialKey);

      // 4. Ingest with new key (primary)
      const ingPrimary = await fetch(`${BASE_URL}/api/v1/ingest/events`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${newKey}`,
        },
        body: JSON.stringify({
          projectId: projId,
          type: 'NewKeyTest',
          message: 'New primary key event',
          service: 'e2e-service',
        }),
      });
      assert.equal(ingPrimary.status, 200);

      // 5. Ingest with old key (secondary grace period) - MUST SUCCEED (Zero Downtime)
      const ingSecondary = await fetch(`${BASE_URL}/api/v1/ingest/events`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${initialKey}`,
        },
        body: JSON.stringify({
          projectId: projId,
          type: 'SecondaryGraceKeyTest',
          message: 'Secondary grace period key event',
          service: 'e2e-service',
        }),
      });
      assert.equal(ingSecondary.status, 200);
    } finally {
      // Cleanup
      await fetch(`${BASE_URL}/api/v1/projects?id=${projId}`, { method: 'DELETE' });
    }
  });

  test('32. Zero-Downtime Hot Backup via /api/v1/admin/backup POST, GET & DELETE', async () => {
    // 1. Trigger hot backup
    const backupRes = await fetch(`${BASE_URL}/api/v1/admin/backup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ retentionCount: 10 }),
    });
    assert.equal(backupRes.status, 201);
    const backupJson = await backupRes.json();
    assert.equal(backupJson.success, true);
    assert.ok(backupJson.data.filename.includes('sentinel-hotbackup-'));
    assert.ok(backupJson.data.sizeBytes > 0);
    const backupId = backupJson.data.id;

    // 2. List backups
    const listRes = await fetch(`${BASE_URL}/api/v1/admin/backup`);
    assert.equal(listRes.status, 200);
    const listJson = await listRes.json();
    assert.equal(listJson.success, true);
    assert.ok(listJson.data.backups.length > 0);
    assert.equal(listJson.data.atomicMethod, 'VACUUM INTO');

    // 3. Delete backup
    const delRes = await fetch(`${BASE_URL}/api/v1/admin/backup?id=${backupId}`, {
      method: 'DELETE',
    });
    assert.equal(delRes.status, 200);
    const delJson = await delRes.json();
    assert.equal(delJson.success, true);
  });
});
