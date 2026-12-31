import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NextRequest } from 'next/server';
import { POST, GET } from '../src/app/api/v1/audit/route';
import { db } from '../src/lib/db';
import { serverStore } from '../src/lib/serverStore';

const url = 'http://localhost/api/v1/audit';
const authorization =
  'Basic ' + Buffer.from('operator:' + process.env.SENTINEL_OPERATOR_PASSWORD).toString('base64');
const payload = {
  action: 'database:hot_backup',
  targetType: 'database',
  targetId: 'fixture',
  details: 'reported note',
  actorName: 'Fake Administrator',
  actorEmail: 'fake@example.test',
  actorRole: 'Owner',
};
function request(body: unknown, headers: Record<string, string> = {}) {
  return new NextRequest(url, {
    method: 'POST',
    headers: { authorization, 'x-forwarded-for': '198.51.100.42', ...headers },
    body: JSON.stringify(body),
  });
}

test('Audit reports cannot impersonate an individual, source IP or server event', async () => {
  const response = await POST(request(payload));
  assert.equal(response.status, 201);
  const { data } = await response.json();
  assert.equal(data.actorName, 'Shared operator');
  assert.equal(data.actorEmail, '');
  assert.equal(data.actorRole, 'Operator');
  assert.equal(data.action, 'operator:reported:database:hot_backup');
  assert.equal(data.ipAddress, undefined);
  const stored = await GET(new NextRequest(url, { headers: { authorization } }));
  const row = (await stored.json()).data.find((item: { id: string }) => item.id === data.id);
  assert.deepEqual(row, data);
});

test('Invalid audit requests and cross-origin requests cannot write entries', async (t) => {
  const write = t.mock.method(serverStore, 'recordAuditLog');
  for (const body of [
    null,
    [],
    { ...payload, action: {} },
    { ...payload, details: 'x'.repeat(4097) },
    { ...payload, projectId: 3 },
  ]) {
    assert.equal((await POST(request(body))).status, 400);
  }
  assert.equal((await POST(request(payload, { origin: 'https://other.example' }))).status, 403);
  assert.equal(write.mock.callCount(), 0);
});

test('Audit POST confirms persistence only when its INSERT succeeds', async (t) => {
  t.mock.method(db, 'prepare', () => {
    throw new Error('Simulated storage failure');
  });
  const response = await POST(request(payload));
  assert.equal(response.status, 500);
  assert.deepEqual(await response.json(), {
    success: false,
    error: 'Unable to complete the request',
  });
});

test('Manual rotation records a server event with the shared capability, not a named user', async () => {
  const { PATCH } = await import('../src/app/api/v1/projects/route');
  const project = await serverStore.addProject({
    name: 'Audit rotation fixture',
    platform: 'nodejs',
    environment: 'staging',
  });
  const response = await PATCH(
    new NextRequest('http://localhost/api/v1/projects', {
      method: 'PATCH',
      headers: { authorization },
      body: JSON.stringify({
        id: project.id,
        action: 'rotate-key',
        actor: { name: 'Impersonation', role: 'Owner' },
      }),
    })
  );
  assert.equal(response.status, 200);
  const entry = (await serverStore.getAuditLogs(20)).find(
    (row) => row.action === 'project:rotate_key' && row.targetId === project.id
  );
  assert.equal(entry?.actorName, 'Shared operator');
  assert.equal(entry?.actorEmail, '');
  assert.equal(entry?.actorRole, 'Operator');
});

test('Policy and backup automation record no invented email, role or IP', async () => {
  const project = await serverStore.addProject({
    name: 'Audit automatic policy fixture',
    platform: 'nodejs',
    environment: 'staging',
    rotationSchedule: 'daily',
    autoRotate: true,
  });
  await serverStore.updateProjectRotationPolicy(project.id, {
    rotationSchedule: 'daily',
    autoRotate: true,
  });
  await db
    .prepare("UPDATE projects SET last_rotated_at = datetime('now', '-2 days') WHERE id = ?")
    .run(project.id);
  assert.ok(
    (await serverStore.checkAndRotateDueKeys()).some((row) => row.projectId === project.id)
  );
  const backup = await serverStore.createHotBackup();
  const audit = await serverStore.getAuditLogs(20);
  const entries = [
    audit.find((row) => row.action === 'project:rotate_key' && row.targetId === project.id),
    audit.find(
      (row) => row.action === 'project:update_rotation_policy' && row.targetId === project.id
    ),
    audit.find((row) => row.action === 'database:hot_backup' && row.targetId === backup.id),
  ];
  assert.equal(entries[0]?.actorName, 'Key rotation policy');
  for (const entry of entries) {
    assert.equal(entry?.actorRole, 'System');
    assert.equal(entry?.actorEmail, '');
    assert.equal(entry?.ipAddress, undefined);
  }
  await serverStore.deleteHotBackup(backup.id);
});

test('On-demand policy check and backup API attribute events to the shared operator', async () => {
  const { PATCH } = await import('../src/app/api/v1/projects/route');
  const { POST: backupPost } = await import('../src/app/api/v1/admin/backup/route');
  const project = await serverStore.addProject({
    name: 'On-demand policy fixture',
    platform: 'nodejs',
    environment: 'staging',
    rotationSchedule: 'daily',
    autoRotate: true,
  });
  await db
    .prepare("UPDATE projects SET last_rotated_at = datetime('now', '-2 days') WHERE id = ?")
    .run(project.id);
  const rotation = await PATCH(
    new NextRequest('http://localhost/api/v1/projects', {
      method: 'PATCH',
      headers: { authorization },
      body: JSON.stringify({ action: 'check-rotations' }),
    })
  );
  assert.equal(rotation.status, 200);
  const backupResponse = await backupPost(
    new NextRequest('http://localhost/api/v1/admin/backup', {
      method: 'POST',
      headers: { authorization },
    })
  );
  assert.equal(backupResponse.status, 201);
  const { data: backup } = await backupResponse.json();
  const audit = await serverStore.getAuditLogs(20);
  const entries = [
    audit.find((row) => row.action === 'project:rotate_key' && row.targetId === project.id),
    audit.find((row) => row.action === 'database:hot_backup' && row.targetId === backup.id),
  ];
  for (const entry of entries) {
    assert.equal(entry?.actorName, 'Shared operator');
    assert.equal(entry?.actorRole, 'Operator');
    assert.equal(entry?.actorEmail, '');
    assert.equal(entry?.ipAddress, undefined);
  }
  await serverStore.deleteHotBackup(backup.id);
});
