import { DatabaseSync } from 'node:sqlite';
import { existsSync } from 'node:fs';
import { createClient } from '@libsql/client';
import {
  getTursoConfig,
  getMigrationTarget,
  getRawDbClient,
  initSchema,
  readSchemaVersion,
  SCHEMA_VERSION,
} from '../src/lib/db.ts';

const [command, ...args] = process.argv.slice(2);
if (
  !['inspect', 'migrate'].includes(command) ||
  (command === 'inspect' ? args.length !== 0 : args.join(' ') !== '--apply')
) {
  console.error('Usage: npm run db:inspect | npm run db:migrate -- --apply');
  process.exit(2);
}

async function inspect() {
  const target = getMigrationTarget();
  if (target.kind === 'local') {
    if (!existsSync(target.path)) return { target: 'local', fileExists: false, version: 0 };
    const db = new DatabaseSync(target.path, { readOnly: true });
    try {
      const marker = db
        .prepare(
          "SELECT name FROM sqlite_schema WHERE type='table' AND name='sentinel_schema_version'"
        )
        .get();
      return {
        target: 'local',
        fileExists: true,
        version: marker
          ? Number(
              db.prepare('SELECT version FROM sentinel_schema_version WHERE id=1').get()?.version ??
                0
            )
          : 0,
      };
    } finally {
      db.close();
    }
  }
  const config = getTursoConfig();
  const client = createClient({ url: config.url, authToken: config.authToken });
  try {
    const tx = await client.transaction('read');
    try {
      return { target: 'remote', version: await readSchemaVersion(tx) };
    } finally {
      tx.close();
    }
  } finally {
    client.close();
  }
}
try {
  if (command === 'inspect') {
    const result = await inspect();
    console.log(
      JSON.stringify({
        ...result,
        requiredVersion: SCHEMA_VERSION,
        versionMatches: result.version === SCHEMA_VERSION,
      })
    );
  } else {
    const client = getRawDbClient(true);
    try {
      await initSchema(client);
      console.log(
        JSON.stringify({
          target: getMigrationTarget().kind,
          version: await readSchemaVersion(client),
          migrated: true,
        })
      );
    } finally {
      client.close();
    }
  }
} catch {
  console.error(
    'Database operation failed. Verify target, storage permissions and backup; review legacy schema and migration dependencies. Credentials and raw database errors are omitted.'
  );
  process.exitCode = 1;
}
