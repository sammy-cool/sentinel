/**
 * @sentinel-observability/node
 * Lightweight, zero-dependency Node.js APM & telemetry collector.
 */

const os = require('os');

class SentinelNodeSDK {
  constructor() {
    this.config = {
      projectId: '',
      ingestionKey: '',
      endpoint: 'http://localhost:3000',
      serviceName: 'node-service',
      environment: process.env.NODE_ENV || 'production',
      heartbeatIntervalMs: 5000,
    };
    this.nodeId = `node-${os.hostname()}-${process.pid}`;
    this.heartbeatTimer = null;
    this.lastCpuUsage = process.cpuUsage();
    this.lastCpuTime = Date.now();
  }

  init(options = {}) {
    this.config = Object.assign(this.config, options);
    this.config.endpoint = this.config.endpoint.replace(/\/$/, '');
    this.nodeId = `node-${this.config.serviceName}-${os.hostname().substring(0, 8)}`;

    // 1. Process Uncaught Exceptions
    process.on('uncaughtException', (err) => {
      this.captureException(err, { fatal: true });
    });

    // 2. Process Unhandled Rejections
    process.on('unhandledRejection', (reason) => {
      this.captureException(reason instanceof Error ? reason : new Error(String(reason)), {
        unhandled: true,
      });
    });

    // 3. Start Heartbeat Diagnostic Poller
    this.startHeartbeat();

    this.log('INFO', `${this.config.serviceName} started on ${os.hostname()} (${process.version})`);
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
          name: `${this.config.serviceName}-${os.hostname().substring(0, 8)}`,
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
      const method = req.method;
      const url = req.originalUrl || req.url;

      // Extract incoming W3C traceparent (00-traceId-spanId-01)
      const traceparent = req.headers['traceparent'] || req.headers['x-trace-id'];
      let traceId = '';
      let parentSpanId = null;

      if (traceparent && traceparent.startsWith('00-')) {
        const parts = traceparent.split('-');
        traceId = parts[1];
        parentSpanId = parts[2];
      } else if (traceparent) {
        traceId = traceparent;
      } else {
        traceId = `tr_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 8)}`;
      }

      const spanId = `sp_${Math.random().toString(36).substring(2, 10)}`;
      req.traceId = traceId;
      req.spanId = spanId;
      res.setHeader('X-Trace-Id', traceId);

      res.on('finish', () => {
        const durationMs = Date.now() - startTime;
        const statusCode = res.statusCode;
        const level = statusCode >= 500 ? 'ERROR' : statusCode >= 400 ? 'WARN' : 'INFO';

        // 1. Emit structured log
        this.log(
          level,
          `HTTP ${method} ${url} -> ${statusCode} (${durationMs}ms)`,
          {
            httpMethod: method,
            url,
            statusCode,
            durationMs,
            ip: req.headers['x-forwarded-for'] || req.socket.remoteAddress,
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
          name: `HTTP ${method} ${url.split('?')[0]}`,
          service: this.config.serviceName,
          durationMs,
          startOffsetMs: 0,
          status: statusCode >= 500 ? 'error' : 'ok',
          tags: {
            'http.method': method,
            'http.url': url,
            'http.status_code': String(statusCode),
            'client.ip': req.headers['x-forwarded-for'] || req.socket.remoteAddress || '127.0.0.1',
            user_agent: req.headers['user-agent'] || 'unknown',
          },
        });
      });

      if (typeof next === 'function') next();
    };
  }

  log(level, message, attributes = {}, traceId = null, spanId = null) {
    this.sendPost('/api/v1/ingest/events', {
      projectId: this.config.projectId,
      service: this.config.serviceName,
      level,
      message,
      traceId,
      spanId,
      attributes,
    });
  }

  captureException(error, attributes = {}) {
    this.sendPost('/api/v1/ingest/errors', {
      projectId: this.config.projectId,
      type: error.name || 'Error',
      message: error.message || String(error),
      stack: error.stack || '',
      file: 'node-runtime',
      service: this.config.serviceName,
      attributes,
    });
  }

  sendPost(path, data) {
    if (!this.config.projectId || !this.config.ingestionKey) return;
    const url = `${this.config.endpoint}${path}`;

    // Deep PII scrubbing
    const sanitizedData = this.redactPii(data);

    fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.config.ingestionKey}`,
      },
      body: JSON.stringify(sanitizedData),
    }).catch(() => {});
  }

  redactPii(value) {
    if (typeof value === 'string') {
      return value
        .replace(/\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,24}\b/g, '[REDACTED_EMAIL]')
        .replace(/\b(?:\d{4}[ -]?){3}\d{4}\b/g, '[REDACTED_CC]')
        .replace(/(Bearer\s+|api[_-]?key[:=]\s*)[A-Za-z0-9\-_=]+/gi, '$1[REDACTED_TOKEN]')
        .replace(/("password"\s*:\s*)"[^"]+"/gi, '$1"[REDACTED_PASS]"');
    }
    if (value && typeof value === 'object') {
      if (Array.isArray(value)) return value.map((v) => this.redactPii(v));
      const out = {};
      for (const k of Object.keys(value)) {
        const lk = k.toLowerCase();
        if (
          lk.includes('password') ||
          lk.includes('secret') ||
          lk.includes('authorization') ||
          lk.includes('cardnumber')
        ) {
          out[k] = '[REDACTED_SENSITIVE]';
        } else {
          out[k] = this.redactPii(value[k]);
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
  captureException: (err, attr) => sentinel.captureException(err, attr),
  log: (lvl, msg, attr) => sentinel.log(lvl, msg, attr),
  instance: sentinel,
};
