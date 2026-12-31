import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, existsSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';
import { NextRequest } from 'next/server';
import { GET, HEAD } from '../src/app/api/v1/health/route';
import { getRawDbClient, SCHEMA_VERSION, initSchema } from '../src/lib/db';
import { createClient } from '@libsql/client';

test('Cold GET/HEAD and dry inspect create no database, reject legacy schema, and recover after explicit migration', async () => {
  const root = mkdtempSync(join(tmpdir(), 'sentinel-lifecycle-'));
  const dataDir = join(root, 'not-created');
  const env = {
    ...process.env,
    DATA_DIR: dataDir,
    TURSO_DATABASE_URL: '',
    DATABASE_URL: '',
    SENTINEL_SEED_DEMO_DATA: 'false',
  };
  process.env.DATA_DIR = dataDir;
  process.env.TURSO_DATABASE_URL = '';
  process.env.DATABASE_URL = '';
  const command = (...args: string[]) =>
    spawnSync(process.execPath, ['scripts/database.mjs', ...args], { env, encoding: 'utf8' });
  const get = () => GET(new NextRequest('http://localhost/api/v1/health'));
  try {
    const dry = command('inspect');
    assert.equal(dry.status, 0, dry.stderr);
    assert.equal(JSON.parse(dry.stdout).version, 0);
    assert.equal(existsSync(dataDir), false);
    assert.equal((await get()).status, 503);
    assert.equal((await HEAD()).status, 503);
    assert.equal(existsSync(dataDir), false);
    // Create a database with a recognizable pre-version schema via the migration CLI,
    // then remove only the marker to model a pre-version release.
    assert.equal(command('migrate').status, 2);
    assert.equal(existsSync(dataDir), false);
    assert.equal(command('migrate', '--apply').status, 0);
    const path = join(dataDir, 'sentinel.db');
    const legacy = new DatabaseSync(path);
    legacy.exec('DROP TABLE sentinel_schema_version;');
    const before = legacy.prepare('SELECT name,sql FROM sqlite_schema ORDER BY name').all();
    legacy.close();
    const bytes = readFileSync(path);
    assert.equal(JSON.parse(command('inspect').stdout).version, 0);
    assert.deepEqual(readFileSync(path), bytes);
    assert.equal((await get()).status, 503);
    assert.equal((await HEAD()).status, 503);
    assert.deepEqual(readFileSync(path), bytes);
    const check = new DatabaseSync(path, { readOnly: true });
    assert.deepEqual(
      check.prepare('SELECT name,sql FROM sqlite_schema ORDER BY name').all(),
      before
    );
    assert.equal(check.prepare('SELECT count(*) AS count FROM projects').get()?.count, 0);
    check.close();
    assert.equal(command('migrate', '--apply').status, 0);
    const inspected = JSON.parse(command('inspect').stdout);
    assert.equal(inspected.version, SCHEMA_VERSION);
    assert.equal(inspected.versionMatches, true);
    assert.equal((await get()).status, 200);
    assert.equal((await HEAD()).status, 200);
    const client = getRawDbClient();
    // Runtime health and access never call a migration path after a successful check.
    const result = await client.execute('SELECT count(*) AS count FROM projects');
    assert.equal(result.rows[0].count, 0);
    client.close();
    const future = new DatabaseSync(path);
    future
      .prepare('UPDATE sentinel_schema_version SET version=? WHERE id=1')
      .run(SCHEMA_VERSION + 1);
    future.close();
    assert.equal(command('migrate', '--apply').status, 1);
    assert.equal(JSON.parse(command('inspect').stdout).version, SCHEMA_VERSION + 1);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('Concurrent higher-version migration wins before the older writer acquires its transaction', async (t) => {
  const root = mkdtempSync(join(tmpdir(), 'sentinel-schema-race-'));
  const url = 'file:' + join(root, 'race.db');
  const client = createClient({ url });
  const competitor = createClient({ url });
  try {
    await initSchema(client);
    const startWrite = client.transaction.bind(client);
    const schemaBefore = (
      await competitor.execute('SELECT name,sql FROM sqlite_schema ORDER BY name')
    ).rows;
    const race = t.mock.method(client, 'transaction', async () => {
      await competitor.execute({
        sql: 'UPDATE sentinel_schema_version SET version=? WHERE id=1',
        args: [SCHEMA_VERSION + 1],
      });
      return startWrite('write');
    });
    await assert.rejects(initSchema(client), /newer than this version/);
    assert.equal(race.mock.callCount(), 1);
    assert.equal(
      (await competitor.execute('SELECT version FROM sentinel_schema_version WHERE id=1')).rows[0]
        .version,
      SCHEMA_VERSION + 1
    );
    assert.deepEqual(
      (await competitor.execute('SELECT name,sql FROM sqlite_schema ORDER BY name')).rows,
      schemaBefore
    );
  } finally {
    client.close();
    competitor.close();
    rmSync(root, { recursive: true, force: true });
  }
});

test('Matching schema marker cannot hide missing guards; explicit repair followed by fresh readiness succeeds', () => {
  const root = mkdtempSync(join(tmpdir(), 'sentinel-incomplete-schema-'));
  const env = {
    ...process.env,
    DATA_DIR: root,
    TURSO_DATABASE_URL: '',
    DATABASE_URL: '',
    SENTINEL_SEED_DEMO_DATA: 'false',
  };
  const command = (...args: string[]) =>
    spawnSync(process.execPath, ['scripts/database.mjs', ...args], { env, encoding: 'utf8' });
  const coldProbe = () => {
    const run = spawnSync(
      process.execPath,
      [
        '--import',
        'tsx',
        '-e',
        "const {GET,HEAD}=require('./src/app/api/v1/health/route.ts');const {NextRequest}=require('next/server');Promise.all([GET(new NextRequest('http://localhost/api/v1/health')),HEAD()]).then(r=>console.log(JSON.stringify(r.map(x=>x.status))))",
      ],
      { env, encoding: 'utf8', timeout: 10000 }
    );
    assert.equal(run.status, 0, run.stderr);
    return JSON.parse(run.stdout);
  };
  const path = join(root, 'sentinel.db');
  try {
    assert.equal(command('migrate', '--apply').status, 0);
    const incomplete = new DatabaseSync(path);
    incomplete.exec('DROP TRIGGER require_project_telemetry_logs;');
    incomplete.close();
    const before = readFileSync(path);
    assert.equal(JSON.parse(command('inspect').stdout).versionMatches, true);
    assert.deepEqual(coldProbe(), [503, 503]);
    assert.deepEqual(readFileSync(path), before);
    const missingGuard = new DatabaseSync(path, { readOnly: true });
    assert.equal(
      missingGuard
        .prepare(
          "SELECT count(*) AS count FROM sqlite_schema WHERE name='require_project_telemetry_logs'"
        )
        .get()?.count,
      0
    );
    missingGuard.close();
    assert.equal(command('migrate', '--apply').status, 0);
    const repaired = new DatabaseSync(path, { readOnly: true });
    assert.equal(
      repaired
        .prepare(
          "SELECT count(*) AS count FROM sqlite_schema WHERE name='require_project_telemetry_logs'"
        )
        .get()?.count,
      1
    );
    repaired.close();
    // Repair is an explicit maintenance operation. Test the fresh process, not
    // a cached connection from a process that was running during external DDL.
    assert.deepEqual(coldProbe(), [200, 200]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
