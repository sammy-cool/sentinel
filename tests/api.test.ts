import { db } from '../src/lib/db';
import { configurationIssue } from '../src/lib/readiness';
import { sep } from 'node:path';
import { readdirSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';
import { serverStore } from '../src/lib/serverStore';
import { GET, HEAD } from '../src/app/api/v1/health/route';
import { POST as batch } from '../src/app/api/v1/ingest/batch/route';
import { POST as spans } from '../src/app/api/v1/ingest/spans/route';
import { POST as logs } from '../src/app/v1/logs/route';
import { POST as traces } from '../src/app/v1/traces/route';
import { POST as metrics } from '../src/app/v1/metrics/route';

const url = 'http://localhost/api/v1/health';
function telemetry(data: unknown) {
  return new NextRequest('http://localhost/ingest', {
    method: 'POST',
    headers: { authorization: 'Bearer fixture', 'x-sentinel-project-id': 'p1' },
    body: JSON.stringify(data),
  });
}

test('Slow database checks share one pending read and return 503 within the probe budget', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let release!: (value: null) => void;
  const slow = new Promise<null>((resolve) => {
    release = resolve;
  });
  const read = t.mock.method(db, 'queryOne', () => slow);
  const requests = Promise.all([GET(new NextRequest(url)), HEAD()]);
  t.mock.timers.tick(4000);
  const [get, head] = await requests;
  assert.equal(get.status, 503);
  assert.equal(head.status, 503);
  assert.equal(read.mock.callCount(), 1);
  release(null);
  await new Promise((resolve) => setImmediate(resolve));
});

test('Readiness fails closed on returned errors and exceptions, then recovers without exposing diagnostics', async (t) => {
  let reads = 0;
  const diagnostics = t.mock.method(serverStore, 'getDbDiagnostics', async () => {
    throw new Error('Operator only');
  });
  const read = t.mock.method(db, 'queryOne', async () => {
    reads++;
    if (reads === 1) return null;
    if (reads === 2) throw new Error('private');
    return { has_projects: 0 };
  });
  const failed = await GET(new NextRequest(url));
  assert.equal(failed.status, 503);
  assert.equal((await failed.text()).includes('private'), false);
  assert.equal((await HEAD()).status, 503);
  const [recovered, head] = await Promise.all([GET(new NextRequest(url)), HEAD()]);
  assert.equal(head.status, 200);
  assert.equal(recovered.status, 200);
  assert.deepEqual(Object.keys(await recovered.json()).sort(), ['status', 'timestamp']);
  assert.equal((await HEAD()).status, 200);
  assert.equal(read.mock.callCount(), 3);
  assert.equal(diagnostics.mock.callCount(), 0);
});

test('Grouped and array batches validate every project before writing', async (t) => {
  t.mock.method(serverStore, 'validateKey', async () => true);
  const ingest = t.mock.method(serverStore, 'ingestLog', async () => {});
  const records = [{ message: 'valid' }, { projectId: 'p2', message: 'invalid' }];
  for (const data of [
    records,
    { logs: records },
    { logs: [records[0]], vitals: [records[1]] },
    { logs: [null] },
  ]) {
    assert.equal((await batch(telemetry(data))).status, 400);
  }
  assert.equal(ingest.mock.callCount(), 0);
});

test('Span requests require a matching project and trace id on each item', async (t) => {
  const write = t.mock.method(serverStore, 'recordSpan', async () => {});
  const first = { projectId: 'p1', traceId: 'trace' };
  for (const second of [null, { projectId: 'p2', traceId: 'trace' }, { projectId: 'p1' }]) {
    assert.equal((await spans(telemetry([first, second]))).status, 400);
  }
  assert.equal(write.mock.callCount(), 0);
});

test('OTLP telemetry uses the authenticated project and metrics never report unpersisted data as saved', async (t) => {
  t.mock.method(serverStore, 'validateKey', async () => true);
  const destinations: string[] = [];
  const record = async (item: { projectId: string }) => destinations.push(item.projectId);
  t.mock.method(serverStore, 'ingestLog', record);
  t.mock.method(serverStore, 'ingestSpan', record);
  const attributes = [{ key: 'sentinel.project_id', value: { stringValue: 'p2' } }];
  const logResult = await logs(
    telemetry({ resourceLogs: [{ scopeLogs: [{ logRecords: [{ attributes }] }] }] })
  );
  const traceResult = await traces(
    telemetry({ resourceSpans: [{ scopeSpans: [{ spans: [{ attributes }] }] }] })
  );
  assert.equal(logResult.status, 200);
  assert.equal(traceResult.status, 200);
  assert.deepEqual(destinations, ['p1', 'p1']);
  assert.equal((await metrics(telemetry({ resourceMetrics: [{}] }))).status, 501);
});

test('Every console route requires authentication before processing a request', async () => {
  const previous = process.env.SENTINEL_OPERATOR_PASSWORD;
  try {
    process.env.SENTINEL_OPERATOR_PASSWORD = 'temporary-test-operator-passphrase';
    const routes = readdirSync('src/app/api/v1', { recursive: true })
      .map((name) => name.toString().split(sep).join('/'))
      .filter(
        (path) =>
          path.endsWith('/route.ts') && !path.startsWith('ingest/') && path !== 'health/route.ts'
      );
    assert.ok(routes.length > 0);
    let checked = 0;
    for (const path of routes) {
      const handlers = await import('../src/app/api/v1/' + path);
      for (const method of ['GET', 'PATCH', 'DELETE', 'POST', 'PUT']) {
        if (!handlers[method]) continue;
        checked++;
        const endpoint = 'http://localhost/api/v1/' + path.slice(0, -'/route.ts'.length);
        const response = await handlers[method](new NextRequest(endpoint, { method }));
        assert.equal(response.status, 401, method + ' ' + path);
      }
    }
    assert.ok(checked >= routes.length);
  } finally {
    if (previous === undefined) delete process.env.SENTINEL_OPERATOR_PASSWORD;
    else process.env.SENTINEL_OPERATOR_PASSWORD = previous;
  }
});

test('Production readiness identifies missing configuration without disclosing secrets', () => {
  const env = { NODE_ENV: 'production', RENDER: 'true', SENTINEL_OPERATOR_PASSWORD: 'short' };
  assert.match(configurationIssue(env) ?? '', /SENTINEL_OPERATOR_PASSWORD/);
  env.SENTINEL_OPERATOR_PASSWORD = 'a'.repeat(32);
  assert.match(configurationIssue(env) ?? '', /TURSO_DATABASE_URL/);
  assert.equal(configurationIssue({ ...env, DATA_DIR: '/persistent' }), undefined);
  const remote = { ...env, TURSO_DATABASE_URL: 'libsql://example.turso.io' };
  assert.match(configurationIssue(remote) ?? '', /TURSO_AUTH_TOKEN/);
  assert.equal(configurationIssue({ ...remote, TURSO_AUTH_TOKEN: 'test' }), undefined);
});

test('Bulk ingestion rejects oversized requests and malformed late entries before any writes', async (t) => {
  t.mock.method(serverStore, 'validateKey', async () => true);
  const native = t.mock.method(serverStore, 'ingestLog', async () => {});
  const spanWrite = t.mock.method(serverStore, 'recordSpan', async () => {});
  const otlpSpan = t.mock.method(serverStore, 'ingestSpan', async () => {});
  const record = { projectId: 'p1', traceId: 'trace' };
  const tooMany = Array.from({ length: 251 }, () => record);
  for (const [route, payload] of [
    [batch, { logs: tooMany }],
    [batch, { logs: tooMany.slice(0, 200), errors: tooMany.slice(0, 51) }],
    [spans, tooMany],
    [logs, { resourceLogs: [{ scopeLogs: [{ logRecords: tooMany }] }] }],
    [traces, { resourceSpans: [{ scopeSpans: [{ spans: tooMany }] }] }],
  ] as const)
    assert.equal((await route(telemetry(payload))).status, 413);
  assert.equal(
    (await batch(telemetry({ logs: [{ message: 'valid' }, { level: 123 }] }))).status,
    400
  );
  assert.equal(
    (await spans(telemetry([record, { ...record, durationMs: 'not-number' }]))).status,
    400
  );
  assert.equal(
    (
      await logs(
        telemetry({ resourceLogs: [{ scopeLogs: [{ logRecords: [{}, { severityText: 123 }] }] }] })
      )
    ).status,
    400
  );
  assert.equal(
    (
      await traces(
        telemetry({
          resourceSpans: [{ scopeSpans: [{ spans: [{}, { startTimeUnixNano: 'not-number' }] }] }],
        })
      )
    ).status,
    400
  );
  assert.equal(native.mock.callCount(), 0);
  assert.equal(spanWrite.mock.callCount(), 0);
  assert.equal(otlpSpan.mock.callCount(), 0);
});
