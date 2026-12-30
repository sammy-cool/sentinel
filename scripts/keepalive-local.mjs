import { setTimeout as delay } from 'node:timers/promises';

const args = process.argv.slice(2);
const loop = args.includes('--loop');
const targets = args.filter((arg) => arg !== '--loop');
const configured =
  targets[0] ||
  process.env.RENDER_EXTERNAL_URL ||
  process.env.SENTINEL_EXTERNAL_URL ||
  'http://localhost:3000';

function healthEndpoint() {
  const url = URL.parse(configured);
  if (
    !url ||
    targets.length > 1 ||
    !['http:', 'https:'].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  ) {
    throw new Error('Usage: npm run keepalive:local -- [http(s)://host[:port]] [--loop]');
  }
  url.pathname = url.pathname.replace(/\/$/, '') + '/api/v1/health';
  return url;
}

async function check(endpoint) {
  try {
    const response = await fetch(endpoint, {
      redirect: 'manual',
      signal: AbortSignal.timeout(45000),
    });
    await response.body?.cancel();
    console.log(`[${new Date().toISOString()}] Readiness HTTP ${response.status}`);
    return response.ok;
  } catch (error) {
    console.error(`[${new Date().toISOString()}] Readiness request failed (${error.name})`);
    return false;
  }
}

const endpoint = healthEndpoint();
do {
  const ready = await check(endpoint);
  if (!loop) {
    process.exitCode = ready ? 0 : 1;
    break;
  }
  await delay(480_000);
} while (loop);
