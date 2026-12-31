/**
 * Optional in-process readiness heartbeat.
 *
 * Disabled by default: repeated requests to a free hosting service may
 * consume its shared monthly usage allowance. Enable only deliberately.
 */

interface HeartbeatGlobalState {
  __sentinel_heartbeat_timer?: NodeJS.Timeout | null;
  __sentinel_heartbeat_config?: { targetUrl: string; intervalMs: number } | null;
  __sentinel_heartbeat_last_ping?: string | null;
  __sentinel_heartbeat_last_status?: number | null;
}

const heartbeatGlobal = globalThis as unknown as HeartbeatGlobalState;
const defaultIntervalMs = 480000;

export interface HeartbeatConfig {
  intervalMs?: number;
  targetUrl?: string;
}

export interface HeartbeatStatus {
  active: boolean;
  targetUrl: string | null;
  intervalMs: number;
  lastPingAt: string | null;
  lastStatusCode: number | null;
}

function stripTrailingSlashes(input: string): string {
  let s = input;
  while (s.endsWith('/')) {
    s = s.slice(0, -1);
  }
  return s;
}

/**
 * Resolves the public external URL of the Sentinel instance.
 * Automatically inspects Render-provided environment variables and manual overrides.
 */
export function resolvePublicExternalUrl(): string | null {
  const candidate =
    process.env.RENDER_EXTERNAL_URL ||
    process.env.SENTINEL_EXTERNAL_URL ||
    process.env.APP_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    null;

  if (!candidate) {
    return null;
  }

  const trimmed = candidate.trim();
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    return stripTrailingSlashes(trimmed);
  }

  return stripTrailingSlashes(`https://${trimmed}`);
}

/**
 * Executes a single keep-alive ping against the external public endpoint.
 */
export async function executeHeartbeatPing(
  targetUrl: string
): Promise<{ success: boolean; statusCode: number }> {
  const pingUrl = `${targetUrl}/api/v1/health`;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 15000);

  try {
    const res = await fetch(pingUrl, {
      method: 'GET',
      redirect: 'manual',
      headers: {
        'User-Agent': 'Sentinel-Autonomous-Heartbeat/1.0',
        'X-Sentinel-Internal-Ping': 'true',
      },
      signal: controller.signal,
    });

    void res.body?.cancel().catch(() => {});
    heartbeatGlobal.__sentinel_heartbeat_last_ping = new Date().toISOString();
    heartbeatGlobal.__sentinel_heartbeat_last_status = res.status;

    return { success: res.ok, statusCode: res.status };
  } catch {
    heartbeatGlobal.__sentinel_heartbeat_last_ping = new Date().toISOString();
    heartbeatGlobal.__sentinel_heartbeat_last_status = 0;
    return { success: false, statusCode: 0 };
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Starts the autonomous keep-alive daemon.
 * The explicit heartbeat interval defaults to 8 minutes (480,000 ms).
 */
export function startAutonomousHeartbeat(config: HeartbeatConfig = {}): {
  started: boolean;
  reason?: string;
} {
  if (heartbeatGlobal.__sentinel_heartbeat_timer) {
    return { started: true, reason: 'Already running' };
  }

  const targetUrl = config.targetUrl || resolvePublicExternalUrl();
  if (!targetUrl) {
    return { started: false, reason: 'No external URL resolved (RENDER_EXTERNAL_URL unset)' };
  }

  const intervalMs = config.intervalMs || defaultIntervalMs; // 8 minutes

  // Execute initial ping asynchronously
  executeHeartbeatPing(targetUrl).catch(() => {});

  const timer = setInterval(() => {
    executeHeartbeatPing(targetUrl).catch(() => {});
  }, intervalMs);

  if (typeof timer.unref === 'function') {
    timer.unref();
  }

  heartbeatGlobal.__sentinel_heartbeat_timer = timer;
  heartbeatGlobal.__sentinel_heartbeat_config = { targetUrl, intervalMs };

  return { started: true };
}

/**
 * Stops the autonomous keep-alive daemon.
 */
export function stopAutonomousHeartbeat(): boolean {
  if (heartbeatGlobal.__sentinel_heartbeat_timer) {
    clearInterval(heartbeatGlobal.__sentinel_heartbeat_timer);
    heartbeatGlobal.__sentinel_heartbeat_timer = null;
    heartbeatGlobal.__sentinel_heartbeat_config = null;
    return true;
  }
  return false;
}

/**
 * Returns current health status of the autonomous keep-alive daemon.
 */
export function getAutonomousHeartbeatStatus(): HeartbeatStatus {
  const config = heartbeatGlobal.__sentinel_heartbeat_config;
  return {
    active: Boolean(heartbeatGlobal.__sentinel_heartbeat_timer),
    targetUrl: config?.targetUrl ?? resolvePublicExternalUrl(),
    intervalMs: config?.intervalMs ?? defaultIntervalMs,
    lastPingAt: heartbeatGlobal.__sentinel_heartbeat_last_ping || null,
    lastStatusCode: heartbeatGlobal.__sentinel_heartbeat_last_status ?? null,
  };
}

/** Auto-start only when the operator explicitly opts in and configures an external URL. */
export function startConfiguredHeartbeat() {
  if (process.env.SENTINEL_ENABLE_AUTONOMOUS_HEARTBEAT !== 'true') {
    return { started: false, reason: 'Automatic heartbeat disabled' };
  }
  if (!process.env.RENDER_EXTERNAL_URL && !process.env.SENTINEL_EXTERNAL_URL) {
    return { started: false, reason: 'No external URL configured' };
  }
  return startAutonomousHeartbeat();
}

if (typeof process !== 'undefined' && process.env) {
  startConfiguredHeartbeat();
}
