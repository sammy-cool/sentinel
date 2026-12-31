/**
 * @sentinel-observability/node
 * Lightweight, zero-dependency Node.js APM & telemetry collector.
 */

const os = require('node:os');
const { randomUUID, randomBytes } = require('node:crypto');
const MAX_REPLY_BYTES = 16384;
const MAX_PAYLOAD_BYTES = 1048576;
const MAX_IN_FLIGHT = 32;

class SentinelNodeSDK {
  constructor() {
    this.config = {
      projectId: '',
      ingestionKey: '',
      endpoint: 'http://localhost:3000',
      serviceName: 'node-service',
      environment: process.env.NODE_ENV || 'production',
      heartbeatIntervalMs: 5000,
      captureFatalErrorDetails: false,
      getRouteLabel: null,
      onDelivery: null,
    };
    this.nodeId = `node-${randomUUID()}`;
    this.inFlight = 0;
    this.deliveryStats = { accepted: 0, failed: 0 };
    this.fatalMonitor = null;
    this.heartbeatTimer = null;
    this.lastCpuUsage = process.cpuUsage();
    this.lastCpuTime = Date.now();
  }

  init(options = {}) {
    this.config = Object.assign(this.config, options);
    if (typeof this.config.endpoint === 'string')
      this.config.endpoint = this.config.endpoint.replace(/\/$/, '');
    // Observing fatal errors must not replace Node's exit or rejection policy.
    if (!this.fatalMonitor) {
      this.fatalMonitor = (err, origin) => {
        try {
          const captured = this.config.captureFatalErrorDetails
            ? err
            : { name: 'FatalProcessError', message: 'Fatal process error observed', stack: '' };
          void this.captureException(captured, { fatal: true, origin });
        } catch {
          // Never let monitoring affect the host's fatal error handling.
        }
      };
      process.on('uncaughtExceptionMonitor', this.fatalMonitor);
    }
    this.startHeartbeat();
    void this.log('INFO', `${this.config.serviceName} monitoring started`);
  }

  stop() {
    if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
    this.heartbeatTimer = null;
    if (this.fatalMonitor) process.removeListener('uncaughtExceptionMonitor', this.fatalMonitor);
    this.fatalMonitor = null;
  }

  // Measure Real Event Loop Lag
  measureEventLoopLag(callback) {
    const start = Date.now();
    setImmediate(() => {
      const lag = Date.now() - start;
      callback(lag);
    });
  }

  // Calculate Real Process CPU Percentage
  calculateCpuPercent() {
    const currentUsage = process.cpuUsage(this.lastCpuUsage);
    const currentTime = Date.now();
    const timeDeltaMs = currentTime - this.lastCpuTime || 1;

    // Total microseconds consumed by user and system
    const totalMicros = currentUsage.user + currentUsage.system;
    // timeDeltaMs * 1000 = total available microseconds in single core
    const cpuPercent = (totalMicros / (timeDeltaMs * 1000 * os.cpus().length)) * 100;

    this.lastCpuUsage = process.cpuUsage();
    this.lastCpuTime = currentTime;
    return Math.min(100, Math.max(0, Math.round(cpuPercent * 10) / 10));
  }

  startHeartbeat() {
    if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);

    this.heartbeatTimer = setInterval(() => {
      this.measureEventLoopLag((eventLoopLagMs) => {
        const mem = process.memoryUsage();
        const heapUsedMb = Math.round(mem.heapUsed / 1024 / 1024);
        const heapTotalMb = Math.round(mem.heapTotal / 1024 / 1024);
        const rssMb = Math.round(mem.rss / 1024 / 1024);
        const totalMemMb = Math.round(os.totalmem() / 1024 / 1024);
        const ramPercent = Math.min(100, Math.round((rssMb / totalMemMb) * 100));
        const cpuPercent = this.calculateCpuPercent();

        const payload = {
          projectId: this.config.projectId,
          nodeId: this.nodeId,
          name: `${this.config.serviceName}-${this.nodeId.slice(-8)}`,
          role: `${this.config.serviceName} (Node.js ${process.version})`,
          cpuPercent,
          ramPercent,
          heapUsedMb,
          heapTotalMb,
          eventLoopLagMs,
          uptimeHours: Math.round((process.uptime() / 3600) * 10) / 10,
          status: cpuPercent > 80 || eventLoopLagMs > 30 ? 'degraded' : 'healthy',
        };

        this.sendPost('/api/v1/ingest/heartbeat', payload);
      });
    }, this.config.heartbeatIntervalMs);

    // Unref so heartbeat doesn't prevent graceful process exit
    if (this.heartbeatTimer.unref) this.heartbeatTimer.unref();
  }

  // Express / Connect / HTTP Middleware
  middleware() {
    return (req, res, next) => {
      const startTime = Date.now();
      const method = /^[A-Z]{1,16}$/.test(req.method || '') ? req.method : 'UNKNOWN';
      const traceparent = req.headers?.traceparent;
      const legacy = req.headers?.['x-trace-id'];
      const match =
        typeof traceparent === 'string' &&
        /^00-([0-9a-f]{32})-([0-9a-f]{16})-[0-9a-f]{2}$/.exec(traceparent);
      const validParent = match && !/^0+$/.test(match[1]) && !/^0+$/.test(match[2]);
      const traceId = validParent
        ? match[1]
        : typeof legacy === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(legacy)
          ? legacy
          : `tr_${randomBytes(16).toString('hex')}`;
      const parentSpanId = validParent ? match[2] : null;
      const spanId = `sp_${randomBytes(8).toString('hex')}`;
      req.traceId = traceId;
      req.spanId = spanId;
      res.setHeader('X-Trace-Id', traceId);

      res.on('finish', () => {
        const durationMs = Date.now() - startTime;
        const route = this.safeRouteLabel(req);
        const statusCode = res.statusCode;
        const level = statusCode >= 500 ? 'ERROR' : statusCode >= 400 ? 'WARN' : 'INFO';

        // 1. Emit structured log
        this.log(
          level,
          `HTTP ${method} ${route} -> ${statusCode} (${durationMs}ms)`,
          {
            httpMethod: method,
            route,
            statusCode,
            durationMs,
          },
          traceId,
          spanId
        );

        // 2. Emit real distributed trace span
        this.sendPost('/api/v1/ingest/spans', {
          projectId: this.config.projectId,
          traceId,
          parentId: parentSpanId,
          id: spanId,
          name: `HTTP ${method} ${route}`,
          service: this.config.serviceName,
          durationMs,
          startOffsetMs: 0,
          status: statusCode >= 500 ? 'error' : 'ok',
          tags: {
            'http.method': method,
            'http.route': route,
            'http.status_code': String(statusCode),
          },
        });
      });

      if (typeof next === 'function') next();
    };
  }

  safeRouteLabel(req) {
    try {
      const label =
        typeof this.config.getRouteLabel === 'function'
          ? this.config.getRouteLabel(req)
          : req.route?.path;
      // Only trusted templates are suitable; never fall back to originalUrl or url.
      if (typeof label === 'string' && /^\/[A-Za-z0-9_:/.*{}-]{0,159}$/.test(label)) return label;
    } catch {
      /* optional user hook must not affect the response */
    }
    return '[route unavailable]';
  }

  log(level, message, attributes = {}, traceId = null, spanId = null) {
    return this.sendPost('/api/v1/ingest/batch', {
      logs: [
        {
          projectId: this.config.projectId,
          service: this.config.serviceName,
          level,
          message,
          traceId,
          spanId,
          attributes,
        },
      ],
    });
  }

  captureException(error, attributes = {}) {
    return this.sendPost('/api/v1/ingest/errors', {
      projectId: this.config.projectId,
      type: error?.name || 'Error',
      message: error?.message || String(error),
      stack: error?.stack || '',
      file: 'node-runtime',
      service: this.config.serviceName,
      attributes,
    });
  }

  getDeliveryStats() {
    return { ...this.deliveryStats, inFlight: this.inFlight };
  }

  delivery(accepted, reason, status) {
    const result = { accepted, reason, ...(status === undefined ? {} : { status }) };
    this.deliveryStats[accepted ? 'accepted' : 'failed']++;
    if (typeof this.config.onDelivery === 'function') {
      try {
        Promise.resolve(this.config.onDelivery(result)).catch(() => {});
      } catch {
        /* diagnostics never block the host */
      }
    }
    return result;
  }

  async readAcknowledgement(response) {
    const reader = response.body?.getReader();
    if (!reader) return null;
    const decoder = new TextDecoder();
    let bytes = 0;
    let text = '';
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) return JSON.parse(text + decoder.decode());
        bytes += value.byteLength;
        if (bytes > MAX_REPLY_BYTES) return null;
        text += decoder.decode(value, { stream: true });
      }
    } finally {
      void reader.cancel().catch(() => {});
      reader.releaseLock();
    }
  }

  async sendPost(path, data) {
    if (!this.config.projectId || !this.config.ingestionKey)
      return this.delivery(false, 'not-configured');
    if (this.inFlight >= MAX_IN_FLIGHT) return this.delivery(false, 'capacity');
    this.inFlight++;
    const projectId = this.config.projectId;
    try {
      const endpoint = new URL(this.config.endpoint);
      if (
        endpoint.username ||
        endpoint.password ||
        endpoint.search ||
        endpoint.hash ||
        (endpoint.protocol !== 'https:' &&
          !(
            endpoint.protocol === 'http:' &&
            ['localhost', '127.0.0.1', '[::1]'].includes(endpoint.hostname)
          ))
      )
        return this.delivery(false, 'invalid-endpoint');
      const body = JSON.stringify(this.redactPii(data));
      if (Buffer.byteLength(body) > MAX_PAYLOAD_BYTES) return this.delivery(false, 'payload-limit');
      const response = await fetch(`${this.config.endpoint}${path}`, {
        method: 'POST',
        redirect: 'error',
        signal: AbortSignal.timeout(10000),
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.config.ingestionKey}`,
        },
        body,
      });
      if (!response.ok) {
        void response.body?.cancel().catch(() => {});
        return this.delivery(false, 'http-rejected', response.status);
      }
      let ack;
      try {
        ack = await this.readAcknowledgement(response);
      } catch {
        return this.delivery(false, 'invalid-ack', response.status);
      }
      const accepted =
        path === '/api/v1/ingest/batch'
          ? ack?.status === 'success' && ack.ingested === 1 && ack.projectId === projectId
          : ack?.success === true &&
            (path === '/api/v1/ingest/errors'
              ? typeof ack.data?.errorId === 'string'
              : path === '/api/v1/ingest/spans'
                ? ack.data?.spansRecorded === 1
                : path === '/api/v1/ingest/heartbeat' && ack.recorded === true);
      return this.delivery(accepted, accepted ? 'accepted' : 'invalid-ack', response.status);
    } catch {
      return this.delivery(false, 'delivery-failed');
    } finally {
      this.inFlight--;
    }
  }

  redactPii(value, depth = 0) {
    if (depth > 16) return '[REDACTED_DEPTH]';
    if (typeof value === 'string') {
      return value
        .replace(
          /\b[a-zA-Z0-9._%+-]{1,254}@[a-zA-Z0-9.-]{1,253}\.[a-zA-Z]{2,24}\b/g,
          '[REDACTED_EMAIL]'
        )
        .replace(/\b(?:\d{4}[ -]?){3}\d{4}\b/g, '[REDACTED_CC]')
        .replace(/(Bearer\s+|api[_-]?key[:=]\s*)[A-Za-z0-9._~+/\-_=]+/gi, '$1[REDACTED_TOKEN]')
        .replace(/("password"\s*:\s*)"[^"]+"/gi, '$1"[REDACTED_PASS]"');
    }
    if (value && typeof value === 'object') {
      if (Array.isArray(value)) return value.map((v) => this.redactPii(v, depth + 1));
      const out = Object.create(null);
      for (const k of Object.keys(value)) {
        const lk = k.toLowerCase();
        if (
          lk.includes('password') ||
          lk.includes('secret') ||
          lk.includes('authorization') ||
          lk.includes('cardnumber') ||
          /api[-_]?key|token|cookie|ingestion[-_]?key/.test(lk)
        ) {
          out[k] = '[REDACTED_SENSITIVE]';
        } else {
          out[k] = this.redactPii(value[k], depth + 1);
        }
      }
      return out;
    }
    return value;
  }
}

const sentinel = new SentinelNodeSDK();

module.exports = {
  initMonitoring: (opts) => sentinel.init(opts),
  middleware: () => sentinel.middleware(),
  stopMonitoring: () => sentinel.stop(),
  getDeliveryStats: () => sentinel.getDeliveryStats(),
  captureException: (err, attr) => sentinel.captureException(err, attr),
  log: (lvl, msg, attr) => sentinel.log(lvl, msg, attr),
  instance: sentinel,
};
