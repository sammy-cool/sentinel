import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NextRequest } from 'next/server';
import { GET } from '../src/app/api/v1/health/route';
import { db } from '../src/lib/db';
import { serverStore } from '../src/lib/serverStore';
import {
  executeHeartbeatPing,
  getAutonomousHeartbeatStatus,
  startAutonomousHeartbeat,
  stopAutonomousHeartbeat,
} from '../src/lib/autonomousHeartbeat';

test('Health diagnostics preserve the active heartbeat target and interval', async (t) => {
  const operatorPassword = 'test-operator-password-never-used-outside-fixtures';
  const previousPassword = process.env.SENTINEL_OPERATOR_PASSWORD;
  process.env.SENTINEL_OPERATOR_PASSWORD = operatorPassword;
  t.mock.method(db, 'queryOne', async () => ({ has_projects: 0 }));
  t.mock.method(serverStore, 'getDbDiagnostics', async () => ({
    status: 'connected',
    engine: 'Mock SQLite',
    journalMode: 'wal',
    pageSize: 4096,
    pageCount: 1,
    dbSizeBytes: 4096,
    dbSizeFormatted: '4 KB',
    synchronous: 'FULL',
    foreignKeys: 'ENABLED',
    counts: { projects: 0, logs: 0, spans: 0, errors: 0, probes: 0, vitals: 0, incidents: 0 },
  }));
  const targetUrl = 'https://configured.example';
  const request = t.mock.method(
    globalThis,
    'fetch',
    async () => new Response(null, { status: 204 })
  );
  try {
    assert.equal(startAutonomousHeartbeat({ targetUrl, intervalMs: 60000 }).started, true);
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(request.mock.callCount(), 1);
    assert.equal(getAutonomousHeartbeatStatus().targetUrl, targetUrl);
    assert.equal(getAutonomousHeartbeatStatus().intervalMs, 60000);
    assert.equal(getAutonomousHeartbeatStatus().lastStatusCode, 204);
    const health = await GET(
      new NextRequest('http://localhost/api/v1/health', {
        headers: {
          authorization: 'Basic ' + Buffer.from('operator:' + operatorPassword).toString('base64'),
        },
      })
    );
    assert.equal(health.status, 200);
    assert.deepEqual((await health.json()).heartbeat, getAutonomousHeartbeatStatus());
    assert.equal(
      startAutonomousHeartbeat({ targetUrl: 'https://other.example' }).reason,
      'Already running'
    );
    assert.equal(getAutonomousHeartbeatStatus().targetUrl, targetUrl);
  } finally {
    stopAutonomousHeartbeat();
    if (previousPassword === undefined) delete process.env.SENTINEL_OPERATOR_PASSWORD;
    else process.env.SENTINEL_OPERATOR_PASSWORD = previousPassword;
  }
  assert.equal(getAutonomousHeartbeatStatus().active, false);
});

test('Health diagnostics distinguish a failed heartbeat from one that has not run', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => {
    throw new Error('Simulated network failure');
  });
  const ping = await executeHeartbeatPing('https://configured.example');
  assert.deepEqual(ping, { success: false, statusCode: 0 });
  assert.equal(getAutonomousHeartbeatStatus().lastStatusCode, 0);
  assert.notEqual(getAutonomousHeartbeatStatus().lastPingAt, null);
});
