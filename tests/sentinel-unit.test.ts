import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { serverStore } from '../src/lib/serverStore';
import { hasPermission, getRoleDescription } from '../src/lib/rbac';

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

});
