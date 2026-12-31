import assert from 'node:assert/strict';
import { test } from 'node:test';
import { spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { EventEmitter } from 'node:events';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { NextRequest } from 'next/server';
import { POST as batch } from '../src/app/api/v1/ingest/batch/route';
import { POST as spans } from '../src/app/api/v1/ingest/spans/route';
import { serverStore } from '../src/lib/serverStore';
import { db } from '../src/lib/db';

const sdkPath = process.env.SENTINEL_SDK_TEST_PACKAGE || resolve('packages/node-sdk/index.js');
const sdk = createRequire(__filename)(sdkPath);

test('SDK preserves the host fatal policy for exceptions and unhandled rejection modes', () => {
  for (const failure of [
    "throw new Error('fixture fatal')",
    "Promise.reject(new Error('fixture rejection'))",
  ]) {
    for (const flags of [[], ['--unhandled-rejections=warn'], ['--unhandled-rejections=strict']]) {
      const run = (enabled: boolean) =>
        spawnSync(
          process.execPath,
          [
            ...flags,
            '-e',
            (enabled ? `require(${JSON.stringify(sdkPath)}).initMonitoring();` : '') + failure,
          ],
          { encoding: 'utf8', timeout: 5000 }
        );
      const baseline = run(false);
      const monitored = run(true);
      assert.equal(monitored.error, undefined);
      assert.equal(monitored.status, baseline.status);
      assert.equal(monitored.signal, baseline.signal);
      assert.match(monitored.stderr, /fixture (fatal|rejection)/);
    }
  }
});

test('Packaged SDK reports real accepted marker and rejected delivery without leaking request data', async (t) => {
  const project = await serverStore.addProject({
    name: 'SDK consumer fixture',
    platform: 'nodejs',
    environment: 'staging',
  });
  const received: Array<{ path: string; body: any }> = [];
  const server = createServer(async (incoming, outgoing) => {
    const chunks = [];
    for await (const chunk of incoming) chunks.push(chunk);
    const text = Buffer.concat(chunks).toString('utf8');
    const path = incoming.url || '';
    received.push({ path, body: JSON.parse(text) });
    const request = new NextRequest('http://127.0.0.1' + path, {
      method: 'POST',
      headers: {
        authorization: String(incoming.headers.authorization),
        'content-type': 'application/json',
      },
      body: text,
    });
    const reply = path.endsWith('/batch') ? await batch(request) : await spans(request);
    outgoing.writeHead(reply.status, { 'content-type': 'application/json' });
    outgoing.end(await reply.text());
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => {
    sdk.stopMonitoring();
    server.closeAllConnections();
    return new Promise<void>((resolve) => server.close(() => resolve()));
  });
  const endpoint = 'http://127.0.0.1:' + (server.address() as any).port;
  const outcomes: any[] = [];
  sdk.initMonitoring({
    projectId: project.id,
    ingestionKey: project.ingestionKey,
    endpoint,
    serviceName: 'sdk-consumer',
    onDelivery: (result: any) => outcomes.push(result),
  });
  const marker = 'sdk-accepted-fixture';
  assert.deepEqual(await sdk.log('INFO', marker), {
    accepted: true,
    reason: 'accepted',
    status: 200,
  });
  const req = {
    method: 'GET',
    url: '/accounts/Jane?token=private-query',
    originalUrl: '/accounts/Jane?token=private-query',
    route: { path: '/accounts/:id' },
    headers: {
      traceparent: '00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01',
      'x-forwarded-for': '198.51.100.42',
      'user-agent': 'private-agent',
    },
  };
  const res = Object.assign(new EventEmitter(), { statusCode: 200, setHeader() {} });
  sdk.middleware()(req, res, () => {});
  res.emit('finish');
  const deadline = Date.now() + 3000;
  while (sdk.getDeliveryStats().inFlight && Date.now() < deadline)
    await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(sdk.getDeliveryStats().inFlight, 0);
  const stored = await db.query(
    'SELECT message, trace_id, span_id FROM telemetry_logs WHERE project_id = ?',
    project.id
  );
  assert.ok(stored.some((row) => row.message === marker));
  const correlated = stored.find((row) => String(row.message).includes('/accounts/:id'));
  assert.equal(correlated?.trace_id, '4bf92f3577b34da6a3ce929d0e0e4736');
  const span = await db.queryOne(
    'SELECT id, trace_id FROM telemetry_spans WHERE project_id = ? AND trace_id = ?',
    project.id,
    correlated?.trace_id
  );
  assert.equal(span?.id, correlated?.span_id);
  const serialized = JSON.stringify(received);
  for (const sensitive of ['private-query', '198.51.100.42', 'private-agent', '/accounts/Jane'])
    assert.equal(serialized.includes(sensitive), false);
  sdk.initMonitoring({ ingestionKey: 'invalid-credential' });
  const rejected = await sdk.log('INFO', 'sdk-rejected-fixture');
  assert.deepEqual(rejected, { accepted: false, reason: 'http-rejected', status: 401 });
  assert.equal(JSON.stringify(outcomes).includes('invalid-credential'), false);
  assert.equal(JSON.stringify(outcomes).includes('sdk-rejected-fixture'), false);
  const missing = await db.queryOne(
    'SELECT COUNT(*) AS count FROM telemetry_logs WHERE project_id = ? AND message = ?',
    project.id,
    'sdk-rejected-fixture'
  );
  assert.equal(missing?.count, 0);
});

test('SDK never equates HTTP 200 with an unaccepted marker or retries automatically', async (t) => {
  let attempts = 0;
  sdk.instance.config.projectId = 'fixture';
  sdk.instance.config.ingestionKey = 'fixture-key';
  sdk.instance.config.endpoint = 'http://127.0.0.1:1';
  t.mock.method(globalThis, 'fetch', async (_url: unknown, options: RequestInit) => {
    attempts++;
    assert.equal(options.redirect, 'error');
    assert.ok(options.signal instanceof AbortSignal);
    return new Response(JSON.stringify({ success: true }), { status: 200 });
  });
  assert.deepEqual(await sdk.log('INFO', 'fixture'), {
    accepted: false,
    reason: 'invalid-ack',
    status: 200,
  });
  assert.equal(attempts, 1);
  const circular: any = {};
  circular.self = circular;
  await assert.doesNotReject(sdk.log('INFO', 'circular', circular));
});
