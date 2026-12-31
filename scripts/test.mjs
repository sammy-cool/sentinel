import { randomBytes } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const suite = process.argv[2];
const suites = {
  unit: [
    'sentinel-unit.test.ts',
    'storage.test.ts',
    'db-lifecycle.test.ts',
    'api.test.ts',
    'operator.test.ts',
    'request-body.test.ts',
    'heartbeat.test.ts',
    'outbound-http.test.ts',
    'audit-trust.test.ts',
    'ingestion-limits.test.ts',
    'ingestion-pause.test.ts',
    'node-sdk.test.ts',
  ],
  ui: ['sentinel-ui.test.tsx'],
  e2e: ['sentinel-e2e.test.js'],
  stress: ['sentinel-stress.test.ts'],
  a11y: ['sentinel-a11y.test.tsx'],
  chaos: ['sentinel-chaos.test.ts'],
};
if (!Object.hasOwn(suites, suite)) throw new Error('Unknown test suite');
for (const file of suites[suite]) {
  const directory = mkdtempSync(join(tmpdir(), 'sentinel-test-'));
  const env = {
    ...process.env,
    DATA_DIR: directory,
    SENTINEL_TEST_ROOT: directory,
    SENTINEL_SEED_DEMO_DATA: 'true',
    SENTINEL_OPERATOR_PASSWORD: randomBytes(32).toString('hex'),
    SENTINEL_ALLOW_PRIVATE_PROBES: 'true',
    SENTINEL_ENABLE_AUTONOMOUS_HEARTBEAT: 'false',
    NEXT_TELEMETRY_DISABLED: '1',
    NODE_ENV: 'test',
    TURSO_DATABASE_URL: '',
    DATABASE_URL: '',
    TURSO_TOKEN: '',
    TURSO_AUTH_TOKEN: '',
    SLACK_WEBHOOK_URL: '',
    DISCORD_WEBHOOK_URL: '',
    GENERIC_WEBHOOK_URL: '',
    TYPESAFE_API_KEY: '',
    RENDER_EXTERNAL_URL: '',
    SENTINEL_EXTERNAL_URL: '',
    APP_URL: '',
    NEXT_PUBLIC_APP_URL: '',
  };
  function run(...args) {
    const result = spawnSync(
      process.execPath,
      ['--import', 'tsx', '--import', './tests/local-fetch.mjs', ...args],
      { env, stdio: 'inherit' }
    );
    if (result.error) throw result.error;
    return result.status ?? 1;
  }
  try {
    if (suite === 'e2e') {
      env.CORS_ALLOWED_ORIGINS = 'http://localhost:2900';
    }
    if (file !== 'storage.test.ts' && file !== 'db-lifecycle.test.ts') {
      if (
        run(
          '-e',
          "const db=require('./src/lib/db.ts');const c=db.getRawDbClient(true);db.initSchema(c).then(()=>db.seedInitialData(c)).finally(()=>c.close())"
        )
      )
        throw new Error('Fixture initialization failed');
    }
    process.exitCode = run('--test', 'tests/' + file);
    if (process.exitCode) break;
  } finally {
    // Wait for the child to exit before removing its SQLite files on Windows.
    rmSync(directory, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}
