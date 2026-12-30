/**
 * Sentinel Autonomous Self-Sovereign Keep-Alive Heartbeat Daemon
 *
 * Runs within the Sentinel server process on Render and cloud PaaS hosts.
 * Periodically issues an outbound HTTPS ping to its own public URL (RENDER_EXTERNAL_URL),
 * traversing Render's public ingress load balancer to reset the 15-minute inactivity counter
 * completely autonomously without relying on any external 3rd-party websites or services.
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
      headers: {
        'User-Agent': 'Sentinel-Autonomous-Heartbeat/1.0',
        'X-Sentinel-Internal-Ping': 'true',
      },
      signal: controller.signal,
    });

    clearTimeout(timeoutId);
    heartbeatGlobal.__sentinel_heartbeat_last_ping = new Date().toISOString();
    heartbeatGlobal.__sentinel_heartbeat_last_status = res.status;

    return { success: res.ok, statusCode: res.status };
  } catch (error) {
    clearTimeout(timeoutId);
    heartbeatGlobal.__sentinel_heartbeat_last_ping = new Date().toISOString();
    heartbeatGlobal.__sentinel_heartbeat_last_status = 0;
    return { success: false, statusCode: 0 };
  }
}

/**
 * Starts the autonomous keep-alive daemon.
 * Default interval is 8 minutes (480,000 ms) to comfortably precede Render's 15-minute sleep threshold.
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

// Auto-bootstrap in production environment if RENDER_EXTERNAL_URL is configured
if (
  typeof process !== 'undefined' &&
  process.env &&
  (process.env.RENDER_EXTERNAL_URL || process.env.SENTINEL_EXTERNAL_URL)
) {
  startAutonomousHeartbeat();
}
