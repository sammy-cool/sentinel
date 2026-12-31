import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NextRequest } from 'next/server';
import { POST as batch } from '../src/app/api/v1/ingest/batch/route';
import { POST as logs } from '../src/app/v1/logs/route';
import { db } from '../src/lib/db';
import { serverStore } from '../src/lib/serverStore';
import { IngestionNotPersistedError } from '../src/lib/ingestionPersistence';

async function fixture() {
  return serverStore.addProject({
    name: 'Pause fixture ' + crypto.randomUUID(),
    platform: 'nodejs',
    environment: 'staging',
  });
}
function request(project: Awaited<ReturnType<typeof fixture>>, body: unknown) {
  return new NextRequest('http://localhost/api/v1/ingest/batch', {
    method: 'POST',
    headers: {
      authorization: 'Bearer ' + project.ingestionKey,
      'x-sentinel-project-id': project.id,
    },
    body: JSON.stringify(body),
  });
}

test('Native batch reports partial write if project pauses after first persisted record', async (t) => {
  const project = await fixture();
  const write = serverStore.ingestLog.bind(serverStore);
  let count = 0;
  t.mock.method(serverStore, 'ingestLog', async (...args: Parameters<typeof write>) => {
    const result = await write(...args);
    if (++count === 1) await serverStore.toggleProjectPause(project.id);
    return result;
  });
  const response = await batch(
    request(project, [{ message: 'first fixture' }, { message: 'second fixture' }])
  );
  assert.equal(response.status, 409);
  assert.equal((await response.json()).partialWritePossible, true);
  const rows = await db.query(
    'SELECT message FROM telemetry_logs WHERE project_id = ? AND message LIKE ?',
    project.id,
    '% fixture'
  );
  assert.deepEqual(
    rows.map((row) => row.message),
    ['first fixture']
  );
  assert.equal((await batch(request(project, [{ message: 'never written' }]))).status, 401);
});

test('OTLP logs also report non-persisted entries after an in-flight pause', async (t) => {
  const project = await fixture();
  const write = serverStore.ingestLog.bind(serverStore);
  let count = 0;
  t.mock.method(serverStore, 'ingestLog', async (...args: Parameters<typeof write>) => {
    const result = await write(...args);
    if (++count === 1) await serverStore.toggleProjectPause(project.id);
    return result;
  });
  const response = await logs(
    request(project, {
      resourceLogs: [
        {
          scopeLogs: [
            {
              logRecords: [
                { body: { stringValue: 'first OTLP' } },
                { body: { stringValue: 'second OTLP' } },
              ],
            },
          ],
        },
      ],
    })
  );
  assert.equal(response.status, 409);
  assert.equal((await response.json()).partialWritePossible, true);
  const rows = await db.query(
    'SELECT message FROM telemetry_logs WHERE project_id = ? AND message LIKE ?',
    project.id,
    '% OTLP'
  );
  assert.deepEqual(
    rows.map((row) => row.message),
    ['first OTLP']
  );
});

test('Atomic persistence guard rejects writes even if cached pause check is stale', async (t) => {
  const project = await fixture();
  await serverStore.ingestError({ type: 'Existing', message: 'existing error' }, project.id, true);
  await serverStore.toggleProjectPause(project.id);
  t.mock.method(serverStore, 'isProjectPaused', async () => false);
  const id = project.id;
  await assert.rejects(
    serverStore.ingestLog({ message: 'stale log' }, id, true),
    IngestionNotPersistedError
  );
  await assert.rejects(
    serverStore.ingestError({ type: 'Stale', message: 'stale error' }, id, true),
    IngestionNotPersistedError
  );
  await assert.rejects(
    serverStore.ingestError({ type: 'Existing', message: 'stale update' }, id, true),
    IngestionNotPersistedError
  );
  const existing = await db.queryOne(
    'SELECT occurrences FROM telemetry_errors WHERE project_id = ? AND type = ?',
    id,
    'Existing'
  );
  assert.equal(existing?.occurrences, 1);
  await assert.rejects(
    serverStore.recordServerNode(
      {
        id: 'node-stale',
        projectId: id,
        name: 'stale node',
        role: 'service',
        cpuPercent: 1,
        ramPercent: 1,
        heapUsedMb: 1,
        heapTotalMb: 1,
        eventLoopLagMs: 1,
        diskUsagePercent: 1,
        networkThroughputMb: 1,
        uptimeHours: 1,
        status: 'healthy',
      },
      true
    ),
    IngestionNotPersistedError
  );
  await assert.rejects(
    serverStore.ingestVital({ name: 'LCP', value: 1 }, id, true),
    IngestionNotPersistedError
  );
  await assert.rejects(
    serverStore.ingestSpan({ name: 'stale span' }, id, true),
    IngestionNotPersistedError
  );
});

test('Native error and vital routes warn of partial writes after a companion log fails', async (t) => {
  const { POST: errorRoute } = await import('../src/app/api/v1/ingest/errors/route');
  const { POST: vitalRoute } = await import('../src/app/api/v1/ingest/vitals/route');
  const project = await fixture();
  t.mock.method(serverStore, 'addLog', async () => {
    throw new Error('Simulated companion log failure');
  });
  const error = await errorRoute(
    request(project, { projectId: project.id, message: 'first error' })
  );
  assert.equal(error.status, 500);
  assert.equal((await error.json()).partialWritePossible, true);
  assert.equal(
    (
      await db.queryOne(
        'SELECT count(*) AS count FROM telemetry_errors WHERE project_id = ?',
        project.id
      )
    )?.count,
    1
  );
  const vital = await vitalRoute(
    request(project, { projectId: project.id, name: 'LCP', value: 1 })
  );
  assert.equal(vital.status, 500);
  assert.equal((await vital.json()).partialWritePossible, true);
  assert.equal(
    (
      await db.queryOne(
        'SELECT count(*) AS count FROM telemetry_vitals WHERE project_id = ?',
        project.id
      )
    )?.count,
    1
  );
});
