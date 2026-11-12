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
    const timeDeltaMs = (currentTime - this.lastCpuTime) || 1;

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

      res.on('finish', () => {
        const durationMs = Date.now() - startTime;
        const statusCode = res.statusCode;
        const level = statusCode >= 500 ? 'ERROR' : statusCode >= 400 ? 'WARN' : 'INFO';

        this.log(
          level,
          `HTTP ${method} ${url} -> ${statusCode} (${durationMs}ms)`,
          {
            httpMethod: method,
            url,
            statusCode,
            durationMs,
            ip: req.headers['x-forwarded-for'] || req.socket.remoteAddress,
          }
        );
      });

      if (typeof next === 'function') next();
    };
  }

  log(level, message, attributes = {}) {
    this.sendPost('/api/v1/ingest/events', {
      projectId: this.config.projectId,
      service: this.config.serviceName,
      level,
      message,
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

    fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.config.ingestionKey}`,
      },
      body: JSON.stringify(data),
    }).catch(() => {});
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
