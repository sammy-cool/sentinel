import { db, getTursoConfig } from './db';

const deadlineMs = 4000;
let healthyUntil = 0;
let inFlight: Promise<void> | undefined;
let previousFailure: string | undefined;

export function configurationIssue(env: Record<string, string | undefined>) {
  if (env.NODE_ENV !== 'production') return;
  if ((env.SENTINEL_OPERATOR_PASSWORD?.trim().length ?? 0) < 32) {
    return 'Set SENTINEL_OPERATOR_PASSWORD to at least 32 characters.';
  }
  if (!env.RENDER && !env.CONTAINER) return;
  const remote = getTursoConfig(env);
  if (!remote && !env.DATA_DIR) return 'Set TURSO_DATABASE_URL or configure persistent DATA_DIR.';
  if (remote && !remote.authToken?.trim() && remote.url.includes('.turso.io')) {
    return 'Set TURSO_AUTH_TOKEN for the configured Turso database.';
  }
}

function failed(reason: string) {
  // Never print database URLs, tokens, raw exceptions or request headers.
  if (previousFailure !== reason) console.error('[readiness]', reason);
  previousFailure = reason;
  healthyUntil = 0;
  return false;
}

async function probe() {
  // queryOne initializes the schema first. Avoid scanning every telemetry table on every probe.
  const row = await db.queryOne('SELECT EXISTS(SELECT 1 FROM projects LIMIT 1) AS has_projects');
  if (row == null) throw new Error('No database response');
  previousFailure = undefined;
  healthyUntil = Date.now() + 15_000;
}

export async function isReady() {
  const issue = configurationIssue(process.env);
  if (issue) return failed(issue);
  if (Date.now() < healthyUntil) return true;
  // A cold schema migration may take multiple checks. Keep it running across requests.
  inFlight ??= probe().finally(() => {
    inFlight = undefined;
  });
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const result = await Promise.race([
      inFlight,
      new Promise<'timeout'>((resolve) => {
        timer = setTimeout(() => resolve('timeout'), deadlineMs);
      }),
    ]);
    if (result === 'timeout') return failed('Database initialization or read exceeded 4 seconds.');
    return true;
  } catch (error) {
    const code = error instanceof Error && 'code' in error ? error.code : undefined;
    if (code === 'SQLITE_AUTH' || code === 'UNAUTHORIZED') {
      return failed('Database authorization failed. Check TURSO_AUTH_TOKEN and database access.');
    }
    return failed(
      'Database initialization or read failed. Check URL, token, schema and write access.'
    );
  } finally {
    clearTimeout(timer);
  }
}
