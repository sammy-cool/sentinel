import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createClient } from '@libsql/client';
import { db, getRawDbClient, ensureDbInitialized, initSchema } from '../src/lib/db';
import { serverStore } from '../src/lib/serverStore';

// Keep direct runs isolated too. The runner owns the parent and removes it after process exit.
const testRoot = process.env.SENTINEL_TEST_ROOT;
const dir = mkdtempSync(join(testRoot || tmpdir(), 'sentinel-storage-'));
process.env.DATA_DIR = dir;
process.env.SENTINEL_SEED_DEMO_DATA = 'false';
delete process.env.TURSO_DATABASE_URL;
delete process.env.DATABASE_URL;
after(() => {
  getRawDbClient(true).close();
  if (!testRoot) rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
});

test('Cold normal access rejects missing schema; explicit initialization installs policies without seeding users', async () => {
  await assert.rejects(ensureDbInitialized(), /explicit migration/);
  const client = getRawDbClient(true);
  await assert.rejects(ensureDbInitialized(), /explicit migration/);
  await initSchema(client);
  await Promise.all([ensureDbInitialized(), ensureDbInitialized()]);
  assert.equal((await serverStore.getRetentionPolicies()).length, 4);
  assert.deepEqual(await serverStore.getProjects(), []);
});

test('Saved retention applies during scheduled pruning', async () => {
  await serverStore.addProject({
    id: 'archive',
    name: 'Archive',
    platform: 'nextjs',
    environment: 'production',
  });
  await db.execute(
    "UPDATE telemetry_logs SET created_at=datetime('now','-4 days') WHERE project_id='archive'"
  );
  await serverStore.updateRetentionPolicy('telemetry_logs', 5);
  assert.equal((await serverStore.pruneOldData()).prunedLogs, 0);
  await serverStore.updateRetentionPolicy('telemetry_logs', 3);
  assert.equal((await serverStore.pruneOldData()).prunedLogs, 1);
  await assert.rejects(serverStore.pruneOldData(0), RangeError);
});

test('Trace IDs shared between projects stay separate and span updates are scoped', async () => {
  for (const id of ['a', 'b'])
    await serverStore.addProject({ id, name: id, platform: 'nextjs', environment: 'production' });
  const span = { name: 'query', service: 'api', durationMs: 15, traceId: 'shared' };
  await serverStore.recordSpan({ ...span, id: 'one', projectId: 'a' });
  await serverStore.recordSpan({ ...span, id: 'two', projectId: 'b', durationMs: 50 });
  await serverStore.recordSpan({ ...span, id: 'one', projectId: 'b', durationMs: 100 });
  await serverStore.recordSpan({
    ...span,
    id: 'one',
    projectId: 'a',
    traceId: 'different',
    durationMs: 20,
  });
  const traces = await serverStore.getTraces(10, 'a');
  assert.equal(traces.find((t) => t.traceId === 'shared')?.durationMs, 15);
  assert.equal(traces.find((t) => t.traceId === 'different')?.durationMs, 20);
  assert.equal((await serverStore.getTraces(10, 'b'))[0].durationMs, 100);
});

test('Deleting a project rolls back on failure and removes all its probes on success', async () => {
  const p = await serverStore.addProject({
    name: 'Disposable',
    platform: 'nextjs',
    environment: 'production',
  });
  const probe = await serverStore.createSyntheticProbe({
    projectId: p.id,
    name: 'Test',
    url: 'https://example.com',
    region: 'Global',
    city: 'Test',
  });
  assert.equal(probe.status, 'pending');
  await db.exec(
    "CREATE TRIGGER stop_delete BEFORE DELETE ON synthetic_probes BEGIN SELECT RAISE(ABORT,'blocked'); END;"
  );
  await assert.rejects(serverStore.deleteProject(p.id), /blocked/);
  assert.ok(await serverStore.resolveProjectByKey(p.ingestionKey));
  assert.equal((await serverStore.getLogs(10, p.id)).length, 1);
  await db.exec('DROP TRIGGER stop_delete');
  await serverStore.toggleProjectPause(p.id);
  assert.equal(await serverStore.resolveProjectByKey(p.ingestionKey), null);
  assert.equal(await serverStore.deleteProject(p.id), true);
  assert.deepEqual(await serverStore.getSyntheticProbes(p.id), []);
});

test('Backup opens as a SQLite database and server controls file paths', async () => {
  await assert.rejects(serverStore.createHotBackup('custom.db'), /server managed/);
  const backup = await serverStore.createHotBackup();
  // The reader process must release all native handles before Windows can unlink the file.
  execFileSync(process.execPath, [join('tests', 'verify-backup.mjs'), backup.path], {
    timeout: 30000,
    stdio: 'inherit',
  });
  assert.ok(await serverStore.deleteHotBackup(backup.id));
  assert.equal(existsSync(backup.path), false);
  assert.equal(
    (await serverStore.listHotBackups()).some((row) => row.id === backup.id),
    false
  );
});

test('Project metrics use root spans from the last minute and nearest-rank p95', async () => {
  const p = await serverStore.addProject({
    name: 'Metrics',
    platform: 'nextjs',
    environment: 'production',
  });
  for (let i = 1; i <= 20; i++)
    await serverStore.recordSpan({
      projectId: p.id,
      name: 'root',
      service: 'api',
      durationMs: i,
      status: i === 1 ? 'error' : 'ok',
    });
  await serverStore.recordSpan({
    projectId: p.id,
    name: 'child',
    parentId: 'parent',
    service: 'api',
    durationMs: 900,
  });
  const project = (await serverStore.getProjects()).find((row) => row.id === p.id);
  assert.equal(project?.p95Latency, 19);
  assert.equal(project?.requestRate, 0.33);
  assert.equal(project?.errorRate, 5);
});

test('Nested secrets are scrubbed in responses and persisted attributes', async () => {
  const project = await serverStore.addProject({
    id: 'scrub',
    name: 'Scrub',
    platform: 'nodejs',
    environment: 'staging',
  });
  const log = await serverStore.addLog({
    projectId: project.id,
    level: 'INFO',
    service: 'test',
    message: 'Bearer abc.def.ghi',
    attributes: { nested: [{ apiKey: 'private-value', note: 'alice@example.org', attempt: 1 }] },
  });
  assert.equal(log.message, 'Bearer [REDACTED_TOKEN]');
  assert.deepEqual(log.attributes, {
    nested: [{ apiKey: '[REDACTED_SENSITIVE]', note: '[REDACTED_EMAIL]', attempt: 1 }],
  });
  const row = await db.prepare('SELECT attributes_json FROM telemetry_logs WHERE id=?').get(log.id);
  assert.deepEqual(JSON.parse(String(row.attributes_json)), log.attributes);
});

test('Alert previews isolate projects, respect windows and leave incident creation to dispatch', async () => {
  const { alertEngine } = await import('../src/lib/alertEngine');
  const create = async (name: string) =>
    serverStore.addProject({ name, platform: 'nodejs', environment: 'staging' });
  const a = await create('First alert workspace');
  const b = await create('Second alert workspace');
  const rule = {
    name: 'Slow requests',
    metricTarget: 'api.latency.p95',
    condition: 'greater_than',
    threshold: 20,
    durationWindow: '1m',
    severity: 'warning',
    channels: [],
  };
  const first = await serverStore.createAlertRule({ ...rule, projectId: a.id });
  const second = await serverStore.createAlertRule({ ...rule, projectId: b.id });
  await serverStore.recordSpan({
    projectId: a.id,
    name: 'test',
    service: 'service',
    durationMs: 70,
  });
  await serverStore.recordSpan({
    projectId: b.id,
    name: 'test',
    service: 'service',
    durationMs: 100,
  });
  await db
    .prepare(
      "UPDATE telemetry_spans SET created_at=datetime('now','-2 minutes') WHERE project_id=?"
    )
    .run(b.id);
  const preview = await alertEngine.evaluateAlertRules(false);
  assert.equal(preview.find((r) => r.ruleId === first.id)?.triggered, true);
  assert.equal(preview.find((r) => r.ruleId === second.id)?.actualValue, null);
  assert.equal((await serverStore.getIncidents(a.id)).length, 0);
  await alertEngine.evaluateAlertRules();
  assert.equal((await serverStore.getIncidents(a.id)).length, 1);
  assert.equal((await serverStore.getIncidents(b.id)).length, 0);
});

test('Fleet reads preserve project isolation and never delete stale nodes', async () => {
  for (const id of ['fleet-a', 'fleet-b']) {
    await serverStore.addProject({ id, name: id, platform: 'nextjs', environment: 'production' });
  }
  const heartbeat = {
    name: 'shared-worker',
    role: 'worker',
    cpuPercent: 10,
    ramPercent: 20,
    heapUsedMb: 40,
    heapTotalMb: 80,
    eventLoopLagMs: 1,
    diskUsagePercent: 10,
    networkThroughputMb: 5,
    uptimeHours: 1,
    status: 'healthy',
  };
  await serverStore.recordServerNode({ ...heartbeat, id: 'fleet-old', projectId: 'fleet-a' });
  await serverStore.recordServerNode({ ...heartbeat, id: 'fleet-new', projectId: 'fleet-a' });
  await serverStore.recordServerNode({ ...heartbeat, id: 'fleet-new', projectId: 'fleet-b' });
  await serverStore.recordServerNode({
    ...heartbeat,
    name: 'stale-node',
    id: 'fleet-stale',
    projectId: 'fleet-a',
  });
  await serverStore.recordServerNode({
    ...heartbeat,
    name: 'legacy-node',
    id: 'node-api-fleet-test',
    projectId: 'fleet-a',
  });
  await db.execute(
    "UPDATE server_nodes SET last_heartbeat=datetime('now','-1 minute') WHERE id='fleet-old'"
  );
  await db.execute(
    "UPDATE server_nodes SET last_heartbeat=datetime('now','-6 minutes') WHERE id IN ('fleet-stale','node-api-fleet-test')"
  );

  const nodes = await serverStore.getServerNodes();
  assert.deepEqual(
    nodes.filter((node) => node.name === heartbeat.name).map((node) => node.id),
    ['fleet-new', 'fleet-new']
  );
  assert.ok(nodes.some((node) => node.id === 'node-api-fleet-test'));
  assert.ok(!nodes.some((node) => node.id === 'fleet-stale'));
  assert.ok(await db.prepare('SELECT id FROM server_nodes WHERE id = ?').get('fleet-stale'));

  assert.equal(await serverStore.pruneStaleServerNodes(), 1);
  assert.equal(
    await db.prepare('SELECT id FROM server_nodes WHERE id = ?').get('fleet-stale'),
    null
  );
  assert.ok(
    await db.prepare('SELECT id FROM server_nodes WHERE id = ?').get('node-api-fleet-test')
  );
});

test('Scoped legacy keys migrate atomically, preserve rowids and reopen without losing data', async () => {
  const url = 'file:' + join(dir, 'legacy-keys.db');
  let client = createClient({ url });
  await initSchema(client);
  await client.execute(
    "INSERT INTO projects(id,name,slug,platform,environment,ingestion_key,domain) VALUES ('legacy','Legacy','legacy','nodejs','production','legacy-key','example.com')"
  );
  for (const table of ['telemetry_spans', 'server_nodes']) {
    const row = (
      await client.execute({ sql: 'SELECT sql FROM sqlite_schema WHERE name=?', args: [table] })
    ).rows[0];
    const oldDdl = String(row.sql)
      .replace('id TEXT NOT NULL', 'id TEXT PRIMARY KEY')
      .replace(/,\s*PRIMARY KEY \([^)]*\)/, '');
    await client.batch(
      [
        'DROP TRIGGER delete_project_data',
        `DROP TABLE ${table}`,
        oldDdl,
        'CREATE TRIGGER delete_project_data AFTER DELETE ON projects BEGIN DELETE FROM telemetry_spans WHERE project_id=OLD.id; DELETE FROM server_nodes WHERE project_id=OLD.id; END',
      ],
      'write'
    );
  }
  await client.execute(
    "INSERT INTO telemetry_spans(rowid,id,project_id,trace_id,name,service,duration_ms) VALUES(41,'span','legacy','trace','query','api',15)"
  );
  await client.execute(
    "INSERT INTO server_nodes(rowid,id,project_id,name,role,cpu_percent,ram_percent,heap_used_mb,heap_total_mb,event_loop_lag_ms,disk_usage_percent,network_throughput_mb,uptime_hours) VALUES(42,NULL,'legacy','worker','worker',1,2,3,4,5,6,7,8)"
  );
  await client.execute('CREATE INDEX custom_span_name ON telemetry_spans(name)');
  await client.execute('CREATE VIEW custom_span_view AS SELECT id FROM telemetry_spans');
  await assert.rejects(initSchema(client), /custom views or external triggers/);
  assert.equal((await client.execute('SELECT id FROM custom_span_view')).rows[0].id, 'span');
  await client.execute('DROP VIEW custom_span_view');
  await client.execute(
    'CREATE TABLE custom_span_link (span_id TEXT REFERENCES TELEMETRY_SPANS(id) ON DELETE CASCADE)'
  );
  await client.execute("INSERT INTO custom_span_link VALUES ('span')");
  await assert.rejects(initSchema(client), /custom foreign keys/);
  assert.equal(
    (await client.execute('SELECT span_id FROM custom_span_link')).rows[0].span_id,
    'span'
  );
  await client.execute('DROP TABLE custom_span_link');
  await client.execute('DROP TABLE sentinel_schema_version');
  await assert.rejects(initSchema(client), /NOT NULL/);
  assert.equal(
    (await client.execute("SELECT name FROM sqlite_schema WHERE name='sentinel_schema_version'"))
      .rows.length,
    0
  );
  assert.equal(
    (await client.execute("SELECT rowid FROM telemetry_spans WHERE id='span'")).rows[0].rowid,
    41
  );
  assert.equal(
    (await client.execute('PRAGMA table_info(telemetry_spans)')).rows.filter(
      (row) => Number(row.pk) > 0
    ).length,
    1
  );
  await client.execute("UPDATE server_nodes SET id='node' WHERE rowid=42");
  await initSchema(client);
  client.close();
  client = createClient({ url });
  try {
    await initSchema(client);
    assert.equal(
      (await client.execute("SELECT rowid FROM telemetry_spans WHERE id='span'")).rows[0].rowid,
      41
    );
    assert.equal(
      (await client.execute("SELECT rowid FROM server_nodes WHERE id='node'")).rows[0].rowid,
      42
    );
    assert.ok(
      (await client.execute('PRAGMA index_list(telemetry_spans)')).rows.some(
        (row) => row.name === 'idx_spans_proj_trace'
      )
    );
    assert.ok(
      (await client.execute('PRAGMA index_list(telemetry_spans)')).rows.some(
        (row) => row.name === 'custom_span_name'
      )
    );
    await client.execute("DELETE FROM projects WHERE id='legacy'");
    assert.equal(
      (await client.execute('SELECT count(*) AS count FROM telemetry_spans')).rows[0].count,
      0
    );
    assert.equal(
      (await client.execute('SELECT count(*) AS count FROM server_nodes')).rows[0].count,
      0
    );
    await assert.rejects(
      client.execute(
        "INSERT INTO telemetry_spans(id,project_id,trace_id,name,service,duration_ms) VALUES('late','legacy','trace','query','api',15)"
      ),
      /Telemetry project does not exist/
    );
    await assert.rejects(
      client.execute(
        "INSERT INTO server_nodes(id,project_id,name,role,cpu_percent,ram_percent,heap_used_mb,heap_total_mb,event_loop_lag_ms,disk_usage_percent,network_throughput_mb,uptime_hours) VALUES('late','legacy','worker','worker',1,2,3,4,5,6,7,8)"
      ),
      /Telemetry project does not exist/
    );
  } finally {
    client.close();
  }
});

test('Concurrent errors aggregate atomically and late deleted-project telemetry cannot create orphan rows', async () => {
  const project = await serverStore.addProject({
    name: 'Atomic errors',
    platform: 'nodejs',
    environment: 'staging',
  });
  const err = {
    projectId: project.id,
    type: 'ConcurrentFailure',
    message: 'Failure',
    service: 'worker',
  };
  await Promise.all(Array.from({ length: 20 }, () => serverStore.addError(err)));
  const grouped = await db
    .prepare('SELECT occurrences FROM telemetry_errors WHERE project_id=? AND type=?')
    .all(project.id, err.type);
  assert.equal(grouped.length, 1);
  assert.equal(grouped[0].occurrences, 20);
  const other = await serverStore.addProject({
    name: 'Different project',
    platform: 'nodejs',
    environment: 'staging',
  });
  await serverStore.addError({ ...err, projectId: other.id });
  assert.equal(
    (
      await db
        .prepare('SELECT occurrences FROM telemetry_errors WHERE project_id=? AND type=?')
        .get(other.id, err.type)
    ).occurrences,
    1
  );
  await serverStore.deleteProject(project.id);
  await assert.rejects(serverStore.addError(err), /Telemetry project does not exist/);
  await assert.rejects(
    serverStore.addLog({ projectId: project.id, level: 'INFO', service: 'test', message: 'late' }),
    /Telemetry project does not exist/
  );
  await assert.rejects(
    serverStore.recordVital(project.id, 'CLS', 0.1, 'test'),
    /Telemetry project does not exist/
  );
  await assert.rejects(
    db.execute(
      'INSERT INTO telemetry_metrics (id,project_id,metric_name,value,service) VALUES(?,?,?,?,?)',
      'metric',
      project.id,
      'test',
      1,
      'test'
    ),
    /Telemetry project does not exist/
  );
  for (const table of [
    'telemetry_logs',
    'telemetry_vitals',
    'telemetry_errors',
    'telemetry_metrics',
  ]) {
    assert.equal(
      (
        await db
          .prepare(`SELECT count(*) as count FROM ${table} WHERE project_id=?`)
          .get(project.id)
      ).count,
      0
    );
  }
});

test('Actual batch and OTLP routes persist only within authenticated projects, reject invalid late records, and report storage failure', async (t) => {
  const { NextRequest } = await import('next/server');
  const { POST: batch } = await import('../src/app/api/v1/ingest/batch/route');
  const { POST: logs } = await import('../src/app/v1/logs/route');
  const project = await serverStore.addProject({
    name: 'Route persistence',
    platform: 'nodejs',
    environment: 'staging',
  });
  const req = (body: unknown) =>
    new NextRequest('http://localhost/ingest', {
      method: 'POST',
      headers: {
        authorization: 'Bearer ' + project.ingestionKey,
        'x-sentinel-project-id': project.id,
      },
      body: JSON.stringify(body),
    });
  const initial = (await serverStore.getLogs(100, project.id)).length;
  assert.equal(
    (await batch(req({ logs: [{ message: 'not-stored' }, { level: 123 }] }))).status,
    400
  );
  assert.equal((await serverStore.getLogs(100, project.id)).length, initial);
  assert.equal((await batch(req({ logs: [{ message: 'stored' }] }))).status, 200);
  assert.equal(
    (
      await logs(
        req({
          resourceLogs: [
            { scopeLogs: [{ logRecords: [{ body: { stringValue: 'otlp-stored' } }] }] },
          ],
        })
      )
    ).status,
    200
  );
  assert.equal((await serverStore.getLogs(100, project.id)).length, initial + 2);
  t.mock.method(serverStore, 'validateKey', async () => {
    await serverStore.deleteProject(project.id);
    return true;
  });
  const late = await batch(req({ logs: [{ message: 'late' }] }));
  assert.equal(late.status, 500);
  assert.equal((await late.json()).partialWritePossible, true);
  assert.equal(
    (
      await db
        .prepare('SELECT count(*) AS count FROM telemetry_logs WHERE project_id=?')
        .get(project.id)
    ).count,
    0
  );
});

test('Project-owned operational records cannot be recreated after deletion, while audit history survives', async () => {
  const { NextRequest } = await import('./operator-request');
  const { POST: createRule } = await import('../src/app/api/v1/alerts/rules/route');
  const { POST: createProbe } = await import('../src/app/api/v1/probes/route');
  const { alertEngine } = await import('../src/lib/alertEngine');
  const project = await serverStore.addProject({
    name: 'Operational isolation',
    platform: 'nodejs',
    environment: 'production',
  });
  const ruleData = {
    projectId: project.id,
    name: 'Late rule',
    metricTarget: 'error_count',
    condition: 'greater_than',
    threshold: 0,
    durationWindow: '1m',
    severity: 'warning',
  };
  const probeData = {
    projectId: project.id,
    name: 'Late probe',
    url: 'https://example.com',
    city: 'US',
    region: 'global',
  };
  const rule = await serverStore.createAlertRule(ruleData);
  const probe = await serverStore.createSyntheticProbe(probeData);
  await serverStore.recordAuditLog({
    projectId: project.id,
    actorName: 'Operator',
    actorEmail: 'operator@example.invalid',
    actorRole: 'Owner',
    action: 'test',
    targetType: 'project',
    targetId: project.id,
    details: 'Audit history',
  });
  await serverStore.deleteProject(project.id);
  assert.deepEqual(await serverStore.getAlertRules(project.id), []);
  assert.deepEqual(await serverStore.getSyntheticProbes(project.id), []);
  await assert.rejects(serverStore.createAlertRule(ruleData), /Operational project does not exist/);
  await assert.rejects(
    serverStore.createSyntheticProbe(probeData),
    /Operational project does not exist/
  );
  await assert.rejects(
    db.execute(
      'INSERT INTO incidents(id,project_id,title,severity,status,affected_service,started_at) VALUES(?,?,?,?,?,?,?)',
      'late-incident',
      project.id,
      'late',
      'major',
      'active',
      'api',
      new Date().toISOString()
    ),
    /Operational project does not exist/
  );
  await (alertEngine as any).handleAlertTrigger(rule, 3);
  await serverStore.updateProbeResult(probe.id, 200, 1, 'up');
  assert.deepEqual(await serverStore.getIncidents(project.id), []);
  assert.deepEqual(await serverStore.getSyntheticProbes(project.id), []);
  assert.equal(
    (
      await db
        .prepare('SELECT count(*) AS count FROM audit_logs WHERE project_id=?')
        .get(project.id)
    ).count,
    1
  );
  const req = (body: unknown) =>
    new NextRequest('http://localhost/api/v1/operator', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  assert.equal((await createRule(req(ruleData))).status, 409);
  assert.equal((await createProbe(req(probeData))).status, 409);
});

test('Legacy orphan operational rows remain visible for reconciliation but are excluded from scheduler queries', async () => {
  // Simulate historic rows using a disposable local database with legacy guards absent.
  await db.exec(
    'DROP TRIGGER require_project_alert_rules; DROP TRIGGER require_project_synthetic_probes;'
  );
  await db.execute(
    "INSERT INTO alert_rules(id,project_id,name,metric_target,condition,threshold,duration_window,severity) VALUES('legacy-rule','missing-project','Legacy rule','error_count','greater_than',0,'1m','warning')"
  );
  await db.execute(
    "INSERT INTO synthetic_probes(id,project_id,name,url,city,region) VALUES('legacy-probe','missing-project','Legacy probe','https://example.com','US','global')"
  );
  await initSchema(getRawDbClient());
  assert.ok((await serverStore.getAlertRules()).some((rule) => rule.id === 'legacy-rule'));
  assert.ok((await serverStore.getSyntheticProbes()).some((probe) => probe.id === 'legacy-probe'));
  assert.ok(
    !(await serverStore.getAlertRules(undefined, true)).some((rule) => rule.id === 'legacy-rule')
  );
  assert.ok(
    !(await serverStore.getSyntheticProbes(undefined, true)).some(
      (probe) => probe.id === 'legacy-probe'
    )
  );
});

test('Concurrent scheduler instances produce only one active incident for the same project and title', async () => {
  const { AlertEngine } = await import('../src/lib/alertEngine');
  const project = await serverStore.addProject({
    name: 'Scheduler concurrency',
    platform: 'nodejs',
    environment: 'production',
  });
  const rule = await serverStore.createAlertRule({
    projectId: project.id,
    name: 'Concurrent trigger',
    metricTarget: 'error_count',
    condition: 'greater_than',
    threshold: 0,
    durationWindow: '1m',
    severity: 'warning',
  });
  const first = new AlertEngine();
  const second = new AlertEngine();
  await Promise.all([
    (first as any).handleAlertTrigger(rule, 3),
    (second as any).handleAlertTrigger(rule, 3),
  ]);
  assert.equal(
    (
      await db
        .prepare('SELECT count(*) AS count FROM incidents WHERE project_id=? AND title=?')
        .get(project.id, 'Automated: Concurrent trigger')
    ).count,
    1
  );
  assert.equal(
    (
      await db
        .prepare('SELECT count(*) AS count FROM telemetry_logs WHERE project_id=? AND service=?')
        .get(project.id, 'sentinel-alert-daemon')
    ).count,
    1
  );
});
