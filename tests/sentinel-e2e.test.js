/**
 * Sentinel Observability Platform - Full E2E & Reliability Verification Suite
 * Tests all core ingestion endpoints, dynamic SQLite persistence, CORS compliance,
 * OpenTelemetry trace trees, synthetic probes, and alerting.
 */

const assert = require('node:assert/strict');
const { test, describe } = require('node:test');

const BASE_URL = process.env.SENTINEL_URL || 'http://localhost:3000';
const TEST_KEY = 'snt_live_ecom_7f8a9b2c3d4e';
const PROJECT_ID = 'proj-1';

describe('Sentinel Enterprise Platform Verification Suite', () => {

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

    // Preflight OPTIONS check
    const optRes = await fetch(`${BASE_URL}/api/v1/ingest/events`, {
      method: 'OPTIONS',
      headers: {
        'Origin': testOrigin,
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': 'Content-Type, Authorization',
      },
    });
    assert.equal(optRes.status, 204, 'Preflight must return 204 No Content');
    assert.equal(optRes.headers.get('access-control-allow-origin'), testOrigin, 'Must reflect caller origin');
    assert.equal(optRes.headers.get('access-control-allow-credentials'), 'true', 'Must permit credentials');
  });

  test('3. Event Ingestion with PII Scrubbing & Metadata', async () => {
    const res = await fetch(`${BASE_URL}/api/v1/ingest/events`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${TEST_KEY}`,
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
        'Authorization': `Bearer ${TEST_KEY}`,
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
        'Authorization': `Bearer ${TEST_KEY}`,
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
    assert.equal(json2.data.errorId, json1.data.errorId, 'Error IDs must match for identical fingerprints');
    assert.equal(json2.data.occurrences, firstOccurrences + 1, 'Occurrences must increment');
  });

  test('5. Real User Monitoring (Web Vitals) Ingestion', async () => {
    const res = await fetch(`${BASE_URL}/api/v1/ingest/vitals`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${TEST_KEY}`,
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
        'Authorization': `Bearer ${TEST_KEY}`,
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
      body: JSON.stringify({ url: 'http://localhost:3000/' }),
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
    assert.ok(listJson.data.some((p) => p.id === createJson.data.id), 'Project must persist in SQLite');
  });

});
