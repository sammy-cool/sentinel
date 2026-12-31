const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { randomBytes } = require('node:crypto');
const { spawn } = require('node:child_process');
const http = require('node:http');
const { setTimeout: delay } = require('node:timers/promises');
const { createRequire } = require('node:module');
const { tmpdir } = require('node:os');
// Opt-in, loopback-only smoke. Run from an isolated, production-built checkout.
const repo = process.cwd();
assert.equal(
  require(path.join(repo, 'package.json')).name,
  'sentinel',
  'Run from the Sentinel repository root'
);
assert.ok(fs.existsSync(path.join(repo, '.next', 'BUILD_ID')), 'Run npm run build first');
assert.ok(
  process.env.SENTINEL_COLLECTOR_BIN,
  'Set SENTINEL_COLLECTOR_BIN to the verified official otelcol-otlp v0.167.0 executable'
);
const collectorBinary = path.resolve(process.env.SENTINEL_COLLECTOR_BIN);
const safeEnv = {
  PATH: process.env.PATH,
  HOME: process.env.HOME,
  SystemRoot: process.env.SystemRoot,
  WINDIR: process.env.WINDIR,
  TEMP: process.env.TEMP,
  TMP: process.env.TMP,
  USERPROFILE: process.env.USERPROFILE,
  NEXT_TELEMETRY_DISABLED: '1',
};
const version = require('node:child_process').spawnSync(collectorBinary, ['--version'], {
  env: safeEnv,
  encoding: 'utf8',
  timeout: 10000,
});
assert.equal(version.status, 0, 'Unable to start the specified Collector executable');
assert.match(
  version.stdout,
  /^otelcol-otlp version 0\.167\.0\s*$/,
  'This smoke pins the official OTLP-only Collector 0.167.0'
);
for (const name of [
  '.env',
  '.env.local',
  '.env.production',
  '.env.production.local',
  '.env.development',
  '.env.development.local',
]) {
  assert.equal(fs.existsSync(path.join(repo, name)), false, 'Use a clean checkout without ' + name);
}
const localRequire = createRequire(path.join(repo, 'package.json'));
const originalFetch = globalThis.fetch;
const run = fs.mkdtempSync(path.join(tmpdir(), 'sentinel-collector-check-'));
fs.chmodSync(run, 0o700);
const pw = randomBytes(32).toString('hex');
const adminAuth = 'Basic ' + Buffer.from('operator:' + pw).toString('base64');
let origin;
let appOrigin;
const collectorOrigin = 'http://127.0.0.1:4318';

let next, collector, proxy, target, control;
let proxyEvents = [];
const buffers = { next: '', collector: '' };
function capture(proc, key) {
  proc.on('error', (error) => {
    buffers[key] += error.message;
  });
  for (const stream of [proc.stdout, proc.stderr])
    stream.on('data', (chunk) => {
      buffers[key] += chunk.toString();
      if (buffers[key].length > 100000) buffers[key] = buffers[key].slice(-100000);
    });
}
async function stop(proc) {
  if (!proc || proc.exitCode !== null || proc.signalCode !== null) return;
  const exited = new Promise((resolve) => proc.once('exit', resolve));
  proc.kill('SIGTERM');
  await Promise.race([exited, delay(4000)]);
  if (proc.exitCode === null && proc.signalCode === null) {
    proc.kill('SIGKILL');
    await exited;
  }
}
async function request(url, options = {}) {
  return originalFetch(url, { ...options, redirect: 'error', signal: AbortSignal.timeout(15000) });
}
async function admin(route, opt = {}) {
  const res = await request(origin + route, {
    ...opt,
    headers: { Authorization: adminAuth, 'Content-Type': 'application/json', ...opt.headers },
  });
  const json = await res.json();
  assert.equal(
    res.status,
    200,
    route + ': ' + JSON.stringify({ status: res.status, error: json.error })
  );
  assert.equal(json.success, true);
  return json.data;
}
async function waitFor(fn, label, timeout = 60000) {
  const end = Date.now() + timeout;
  let last;
  while (Date.now() < end) {
    try {
      const val = await fn();
      if (val) return val;
    } catch (e) {
      last = e.message;
    }
    await delay(300);
  }
  throw new Error(label + ' timed out' + (last ? ' (' + last + ')' : ''));
}
function countExportedRecords(route, body) {
  const json = JSON.parse(body.toString());
  if (route === '/v1/logs')
    return json.resourceLogs.flatMap((r) => r.scopeLogs.flatMap((s) => s.logRecords)).length;
  return json.resourceSpans.flatMap((r) => r.scopeSpans.flatMap((s) => s.spans)).length;
}
async function startProxy() {
  proxy = http.createServer(async (req, res) => {
    try {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const body = Buffer.concat(chunks);
      const headers = { ...req.headers };
      delete headers.host;
      delete headers.connection;
      delete headers['content-length'];
      delete headers['transfer-encoding'];
      const upstream = await originalFetch(appOrigin + req.url, {
        method: req.method,
        headers,
        body: ['GET', 'HEAD'].includes(req.method) ? undefined : body,
        redirect: 'manual',
        signal: AbortSignal.timeout(45000),
      });
      const response = Buffer.from(await upstream.arrayBuffer());
      if (req.url === '/v1/logs' || req.url === '/v1/traces') {
        let parsed;
        try {
          parsed = JSON.parse(response.toString());
        } catch {}
        proxyEvents.push({
          route: req.url,
          requestBytes: body.length,
          requestRecords: countExportedRecords(req.url, body),
          contentType: req.headers['content-type'],
          contentEncoding: req.headers['content-encoding'] || 'none',
          projectMatches: req.headers['x-sentinel-project-id'] === target?.id,
          keyMatches: req.headers.authorization === 'Bearer ' + target?.ingestionKey,
          status: upstream.status,
          accepted: parsed?.ingestedLogs ?? parsed?.ingestedSpans,
          projectMatchesResponse: parsed?.projectId === target?.id,
          partialSuccess: parsed?.partialSuccess,
          partialWritePossible: parsed?.partialWritePossible,
          details: parsed?.details,
          error: parsed?.error || undefined,
        });
      }
      const forwarded = Object.fromEntries(upstream.headers.entries());
      delete forwarded['content-encoding'];
      delete forwarded['content-length'];
      delete forwarded['transfer-encoding'];
      delete forwarded.connection;
      res.writeHead(upstream.status, forwarded);
      res.end(response);
    } catch (e) {
      res.writeHead(502, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Local forwarding failed' }));
    }
  });
  await new Promise((resolve, reject) => {
    proxy.once('error', reject);
    proxy.listen(0, '127.0.0.1', resolve);
  });
  origin = 'http://127.0.0.1:' + proxy.address().port;
}
async function isolatedAppPort() {
  const server = http.createServer();
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const port = server.address().port;
  await new Promise((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
  return port;
}
async function copyConfig() {
  const { JSDOM } = localRequire('jsdom');
  const dom = new JSDOM('<!doctype html><html><body></body></html>', {
    url: origin,
    pretendToBeVisual: true,
  });
  for (const name of [
    'window',
    'document',
    'HTMLElement',
    'customElements',
    'HTMLInputElement',
    'HTMLSelectElement',
    'HTMLTextAreaElement',
    'HTMLButtonElement',
    'MouseEvent',
    'KeyboardEvent',
    'Event',
  ])
    Object.defineProperty(globalThis, name, {
      value: name === 'window' ? dom.window : dom.window[name],
      writable: true,
      configurable: true,
    });
  globalThis.requestAnimationFrame = (cb) => setTimeout(cb, 0);
  globalThis.cancelAnimationFrame = clearTimeout;
  let copied;
  Object.defineProperty(dom.window.navigator, 'clipboard', {
    value: {
      writeText: async (text) => {
        copied = text;
      },
    },
    configurable: true,
  });
  Object.defineProperty(globalThis, 'navigator', {
    value: dom.window.navigator,
    configurable: true,
  });
  globalThis.fetch = (input, init = {}) => {
    const url = new URL(String(input), origin);
    assert.equal(url.origin, origin);
    return originalFetch(url, {
      ...init,
      headers: { ...init.headers, Authorization: adminAuth },
      redirect: 'error',
    });
  };
  const React = localRequire('react');
  const {
    render,
    screen,
    fireEvent,
    cleanup,
    waitFor: waitUi,
  } = localRequire('@testing-library/react');
  const { IntegrationsView } = localRequire(
    path.join(repo, 'src/components/views/IntegrationsView.tsx')
  );
  const { TelemetryProvider } = localRequire(path.join(repo, 'src/lib/telemetryContext.tsx'));
  try {
    render(React.createElement(TelemetryProvider, null, React.createElement(IntegrationsView)));
    const selector = await screen.findByRole(
      'combobox',
      { name: 'Target application' },
      { timeout: 45000 }
    );
    fireEvent.change(selector, { target: { value: target.id } });
    fireEvent.click(screen.getByRole('button', { name: /OpenTelemetry OTLP/ }));
    await waitUi(
      () =>
        assert.match(
          screen.getByText(/otel-collector-config.yaml/).textContent,
          new RegExp(target.id)
        ),
      { timeout: 45000 }
    );
    fireEvent.click(screen.getByRole('button', { name: 'Copy Code' }));
    await waitUi(() => assert.ok(copied), { timeout: 5000 });
    assert.equal(copied, screen.getByText(/otel-collector-config.yaml/).textContent);
    assert.equal(copied.includes(target.ingestionKey), false);
    console.log(
      'Rendered actual Integrations UI against local stream, selected target, clicked Copy Code (test clipboard); copied snippet has no raw key.'
    );
    fs.writeFileSync(path.join(run, 'collector.yaml'), copied, { mode: 0o600 });
  } finally {
    cleanup();
    dom.window.close();
    globalThis.fetch = originalFetch;
  }
}
async function main() {
  await startProxy();
  const port = await isolatedAppPort();
  appOrigin = 'http://127.0.0.1:' + port;
  const migration = require('node:child_process').spawnSync(
    process.execPath,
    ['scripts/database.mjs', 'migrate', '--apply'],
    {
      cwd: repo,
      env: { ...safeEnv, DATA_DIR: path.join(run, 'data') },
      encoding: 'utf8',
      timeout: 30000,
    }
  );
  assert.equal(migration.status, 0, 'Disposable explicit migration failed: ' + migration.stderr);
  next = spawn(
    process.execPath,
    [
      localRequire.resolve('next/dist/bin/next'),
      'start',
      '--hostname',
      '127.0.0.1',
      '--port',
      String(port),
    ],
    {
      cwd: repo,
      env: {
        ...safeEnv,
        DATA_DIR: path.join(run, 'data'),
        SENTINEL_OPERATOR_PASSWORD: pw,
        NEXT_PUBLIC_APP_URL: origin,
        SENTINEL_DASHBOARD_URL: origin,
        SENTINEL_SEED_DEMO_DATA: 'false',
        SENTINEL_ALLOW_PRIVATE_PROBES: 'false',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    }
  );
  capture(next, 'next');
  await waitFor(
    async () => {
      if (next.exitCode !== null) throw Error('Next exited');
      const r = await request(appOrigin + '/api/v1/health');
      return r.status === 200;
    },
    'isolated Next health',
    120000
  );
  console.log(
    'Sentinel isolated production-build server health HTTP 200; no production configuration loaded.'
  );
  assert.deepEqual(
    await admin('/api/v1/projects'),
    [],
    'Refusing writes: disposable DB must begin empty'
  );
  target = await admin('/api/v1/projects', {
    method: 'POST',
    body: JSON.stringify({
      name: 'Collector v3 target',
      platform: 'nodejs',
      environment: 'development',
    }),
  });
  control = await admin('/api/v1/projects', {
    method: 'POST',
    body: JSON.stringify({
      name: 'Collector v3 control',
      platform: 'nodejs',
      environment: 'development',
    }),
  });
  assert.ok(target.id && target.ingestionKey && control.id && control.ingestionKey);
  assert.notEqual(target.id, control.id);
  const pre = await admin('/api/v1/telemetry/stream?projectId=' + target.id);
  const controlPre = await admin('/api/v1/telemetry/stream?projectId=' + control.id);
  assert.equal(pre.logs.length, 1);
  assert.equal(pre.traces.length, 0);
  assert.equal(controlPre.logs.length, 1);
  assert.equal(controlPre.traces.length, 0);
  assert.match(pre.logs[0].message, /Project workspace .* initialized/);
  assert.match(controlPre.logs[0].message, /Project workspace .* initialized/);
  console.log(
    'Created two disposable development projects; each has one expected initialization log and zero traces.'
  );
  await copyConfig();
  const exe = collectorBinary;
  const collectorEnv = { ...safeEnv, SENTINEL_INGESTION_KEY: target.ingestionKey };
  const validated = require('node:child_process').spawnSync(
    exe,
    ['validate', '--config', path.join(run, 'collector.yaml')],
    { env: collectorEnv, encoding: 'utf8', timeout: 15000 }
  );
  assert.equal(validated.status, 0, redact(validated.stderr));
  console.log('Actual pinned Collector accepted copied configuration (validate exit 0).');
  collector = spawn(exe, ['--config', path.join(run, 'collector.yaml')], {
    env: collectorEnv,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  capture(collector, 'collector');
  await waitFor(
    async () => {
      if (collector.exitCode !== null) throw Error('Collector exited');
      return buffers.collector.includes('Everything is ready');
    },
    'Collector startup',
    25000
  );
  assert.match(buffers.collector, /127\.0\.0\.1:4318/);
  const traceId = randomBytes(16).toString('hex');
  const spanId = randomBytes(8).toString('hex');
  const service = 'collector-v3-smoke';
  const now = BigInt(Date.now()) * 1000000n;
  const resource = { attributes: [{ key: 'service.name', value: { stringValue: service } }] };
  const traceBody = {
    resourceSpans: [
      {
        resource,
        scopeSpans: [
          {
            scope: { name: 'sentinel-smoke' },
            spans: [
              {
                traceId,
                spanId,
                name: 'collector-v3 synthetic span',
                kind: 1,
                startTimeUnixNano: String(now),
                endTimeUnixNano: String(now + 17000000n),
                status: { code: 1 },
              },
            ],
          },
        ],
      },
    ],
  };
  const logBody = {
    resourceLogs: [
      {
        resource,
        scopeLogs: [
          {
            scope: { name: 'sentinel-smoke' },
            logRecords: [
              {
                timeUnixNano: String(now),
                severityNumber: 9,
                severityText: 'INFO',
                body: { stringValue: 'collector-v3 synthetic log' },
                traceId,
                spanId,
              },
            ],
          },
        ],
      },
    ],
  };
  for (const [signal, body] of [
    ['traces', traceBody],
    ['logs', logBody],
  ]) {
    const response = await request(collectorOrigin + '/v1/' + signal, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const text = await response.text();
    assert.equal(response.status, 200, signal + ' receiver response ' + text);
    const reply = JSON.parse(text);
    assert.equal(Number(reply.partialSuccess?.rejectedSpans || 0), 0);
    assert.equal(Number(reply.partialSuccess?.rejectedLogRecords || 0), 0);
    assert.equal(reply.partialSuccess?.errorMessage || '', '');
    console.log(signal + ' Collector receiver returned HTTP 200, zero rejected records.');
  }
  await waitFor(
    () => proxyEvents.filter((e) => e.status === 200 && e.accepted === 1).length === 2,
    'two exporter requests committed',
    30000
  );
  const persisted = await waitFor(
    async () => {
      const d = await admin('/api/v1/telemetry/stream?projectId=' + target.id);
      return d.logs.length === pre.logs.length + 1 && d.traces.length === pre.traces.length + 1
        ? d
        : false;
    },
    'target persistence',
    30000
  );
  const empty = await admin('/api/v1/telemetry/stream?projectId=' + control.id);
  assert.equal(empty.logs.length, controlPre.logs.length);
  assert.equal(empty.traces.length, controlPre.traces.length);
  const receivedLog = persisted.logs.find((x) => x.message === 'collector-v3 synthetic log');
  assert.ok(receivedLog);
  assert.equal(receivedLog.traceId, traceId);
  assert.equal(receivedLog.spanId, spanId);
  assert.equal(receivedLog.service, service);
  assert.equal(persisted.traces[0].traceId, traceId);
  assert.equal(persisted.traces[0].rootSpan.id, spanId);
  assert.equal(persisted.traces[0].durationMs, 17);
  assert.equal(persisted.traces[0].service, service);
  const db = localRequire('@libsql/client').createClient({
    url: 'file:' + path.join(run, 'data', 'sentinel.db'),
  });
  try {
    const logs = await db.execute({
      sql: 'SELECT project_id, trace_id, span_id, message FROM telemetry_logs WHERE message = ?',
      args: ['collector-v3 synthetic log'],
    });
    const spans = await db.execute({
      sql: 'SELECT project_id, trace_id, id, duration_ms FROM telemetry_spans WHERE trace_id = ?',
      args: [traceId],
    });
    assert.equal(logs.rows.length, 1);
    assert.equal(spans.rows.length, 1);
    assert.equal(logs.rows[0].project_id, target.id);
    assert.equal(spans.rows[0].project_id, target.id);
    assert.equal(logs.rows[0].trace_id, traceId);
    assert.equal(spans.rows[0].id, spanId);
    assert.equal(spans.rows[0].duration_ms, 17);
  } finally {
    db.close();
  }
  await delay(2000);
  assert.equal(proxyEvents.length, 2, 'Collector unexpectedly repeated exports');
  for (const e of proxyEvents) {
    assert.equal(e.status, 200);
    assert.equal(e.accepted, 1);
    assert.equal(e.projectMatches, true);
    assert.equal(e.keyMatches, true);
    assert.equal(e.projectMatchesResponse, true);
    assert.match(e.contentType, /application\/json/);
    assert.equal(e.contentEncoding, 'none');
    assert.deepEqual(e.partialSuccess, {});
  }
  assert.doesNotMatch(
    buffers.collector,
    /Exporting failed|Permanent error|Dropping data|unmarshal/i
  );
  console.log('Exporter wire evidence:', JSON.stringify(proxyEvents));
  console.log(
    'Authenticated stream: target +1 log +1 trace, control unchanged; linked trace/span IDs, 17 ms and service preserved. SQLite independently confirmed exact rows in target, no duplicates.'
  );
  // Larger OTLP exports must split into batches under Sentinel's record cap.
  const batchService = 'collector-v4-batch-smoke';
  const batchResource = {
    attributes: [{ key: 'service.name', value: { stringValue: batchService } }],
  };
  const traceRecords = Array.from({ length: 251 }, (_, i) => ({
    traceId: randomBytes(16).toString('hex'),
    spanId: randomBytes(8).toString('hex'),
    name: 'collector-v4-batch-span-' + i,
    startTimeUnixNano: String(now),
    endTimeUnixNano: String(now + 17000000n),
    status: { code: 1 },
  }));
  const logRecords = Array.from({ length: 251 }, (_, i) => ({
    timeUnixNano: String(now),
    severityText: 'INFO',
    body: { stringValue: 'collector-v4-batch-log-' + i },
  }));
  const bulk = [
    [
      'traces',
      { resourceSpans: [{ resource: batchResource, scopeSpans: [{ spans: traceRecords }] }] },
    ],
    ['logs', { resourceLogs: [{ resource: batchResource, scopeLogs: [{ logRecords }] }] }],
  ];
  for (const [signal, body] of bulk) {
    const response = await request(collectorOrigin + '/v1/' + signal, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    assert.equal(response.status, 200);
    const reply = await response.json();
    assert.equal(Number(reply.partialSuccess?.rejectedSpans || 0), 0);
    assert.equal(Number(reply.partialSuccess?.rejectedLogRecords || 0), 0);
  }
  await waitFor(
    () =>
      ['/v1/logs', '/v1/traces'].every(
        (route) =>
          proxyEvents
            .slice(2)
            .filter((e) => e.route === route && e.status === 200)
            .reduce((n, e) => n + e.accepted, 0) >= 251
      ),
    'bounded exporter batches committed',
    60000
  );
  await delay(2000);
  const bulkEvents = proxyEvents.slice(2);
  for (const route of ['/v1/logs', '/v1/traces']) {
    const events = bulkEvents.filter((e) => e.route === route);
    assert.ok(events.length >= 2);
    assert.equal(
      events.reduce((n, e) => n + e.accepted, 0),
      251
    );
    for (const e of events) {
      assert.equal(e.status, 200);
      assert.ok(e.accepted > 0 && e.accepted <= 250);
      assert.equal(e.projectMatches, true);
      assert.equal(e.keyMatches, true);
      assert.equal(e.projectMatchesResponse, true);
      assert.deepEqual(e.partialSuccess, {});
      assert.match(e.contentType, /application\/json/);
      assert.equal(e.contentEncoding, 'none');
    }
  }
  const batchDb = localRequire('@libsql/client').createClient({
    url: 'file:' + path.join(run, 'data', 'sentinel.db'),
  });
  try {
    for (const [table, distinct] of [
      ['telemetry_logs', 'message'],
      ['telemetry_spans', 'trace_id'],
    ]) {
      const rows = (
        await batchDb.execute({
          sql: `SELECT project_id,count(*) AS total,count(DISTINCT ${distinct}) AS distinct_total FROM ${table} WHERE service=? GROUP BY project_id`,
          args: [batchService],
        })
      ).rows;
      assert.equal(rows.length, 1);
      assert.equal(rows[0].project_id, target.id);
      assert.equal(rows[0].total, 251);
      assert.equal(rows[0].distinct_total, 251);
    }
  } finally {
    batchDb.close();
  }
  const controlAfterBatch = await admin('/api/v1/telemetry/stream?projectId=' + control.id);
  assert.equal(controlAfterBatch.logs.length, controlPre.logs.length);
  assert.equal(controlAfterBatch.traces.length, controlPre.traces.length);
  assert.doesNotMatch(
    buffers.collector,
    /Exporting failed|Permanent error|Dropping data|unmarshal/i
  );
  console.log('Bounded exporter evidence:', JSON.stringify(bulkEvents));
  console.log(
    'Collector 251-record log + trace requests split below cap; exact 251 unique rows each in target, control unchanged.'
  );
  await verifyRejectedExports(now);
  console.log('Collector v0.167.0 actual end-to-end smoke PASS.');
}
// Real, deliberately failing local OTLP exports. Do not retry them automatically.
async function verifyRejectedExports(now) {
  const db = localRequire('@libsql/client').createClient({
    url: 'file:' + path.join(run, 'data', 'sentinel.db'),
  });
  const start = proxyEvents.length;
  const messages = async (service) =>
    (
      await db.execute({
        sql: 'SELECT message,count(*) AS n FROM telemetry_logs WHERE project_id=? AND service=? GROUP BY message ORDER BY message',
        args: [target.id, service],
      })
    ).rows.map((r) => ({ message: r.message, n: r.n }));
  const post = async (service, values) => {
    const resource = { attributes: [{ key: 'service.name', value: { stringValue: service } }] };
    const logRecords = values.map((stringValue) => ({
      timeUnixNano: String(now),
      severityText: 'INFO',
      body: { stringValue },
    }));
    const response = await request(collectorOrigin + '/v1/logs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ resourceLogs: [{ resource, scopeLogs: [{ logRecords }] }] }),
    });
    assert.equal(response.status, 200, 'Collector receiver acknowledgement is not persistence');
    const reply = await response.json();
    assert.equal(Number(reply.partialSuccess?.rejectedLogRecords || 0), 0);
  };
  const expectExport = async (index, status, records) => {
    const event = await waitFor(
      () => proxyEvents[start + index],
      'Collector export ' + status,
      60000
    );
    assert.equal(event.status, status);
    assert.equal(event.requestRecords, records);
    assert.equal(event.projectMatches, true);
    assert.equal(event.keyMatches, true);
    if (status !== 200) {
      const pattern = new RegExp(
        'not retryable error: Permanent error:.*HTTP Status Code ' +
          status +
          '[^\\n]*"dropped_items": ' +
          records
      );
      await waitFor(
        () => pattern.test(buffers.collector),
        'Permanent exporter rejection ' + status,
        15000
      );
    }
    await delay(2000);
    assert.equal(
      proxyEvents.length,
      start + index + 1,
      'Collector unexpectedly retried the export'
    );
    return event;
  };
  try {
    await post('collector-v5-oversize', ['X'.repeat(1048576 + 10000)]);
    const oversized = await expectExport(0, 400, 1);
    assert.ok(oversized.requestBytes > 1048576);
    assert.match(oversized.details, /1 MB request limit/);
    assert.deepEqual(await messages('collector-v5-oversize'), []);

    // Force the second record to fail in the real local SQLite database, after
    // the first record has committed. No production hooks or data are involved.
    const values = ['first-committed', 'fault-second', 'third-not-attempted'];
    await db.execute(
      "CREATE TRIGGER fixture_fail_second BEFORE INSERT ON telemetry_logs WHEN NEW.service='collector-v5-storage-fault' AND NEW.message='fault-second' BEGIN SELECT RAISE(ABORT,'fixture write failure'); END;"
    );
    await post('collector-v5-storage-fault', values);
    const failed = await expectExport(1, 500, 3);
    assert.equal(failed.partialWritePossible, true);
    assert.deepEqual(await messages('collector-v5-storage-fault'), [
      { message: 'first-committed', n: 1 },
    ]);
    await db.execute('DROP TRIGGER fixture_fail_second');

    // Deliberate manual replay proves the committed prefix can be duplicated.
    // This is not a recommended recovery mechanism.
    await post('collector-v5-storage-fault', values);
    const replay = await expectExport(2, 200, 3);
    assert.equal(replay.accepted, 3);
    assert.deepEqual(await messages('collector-v5-storage-fault'), [
      { message: 'fault-second', n: 1 },
      { message: 'first-committed', n: 2 },
      { message: 'third-not-attempted', n: 1 },
    ]);

    // A pause after a committed first record causes an honest 409, not success.
    await db.execute(
      "CREATE TRIGGER fixture_pause_first AFTER INSERT ON telemetry_logs WHEN NEW.service='collector-v5-pause-fault' AND NEW.message='pause-first' BEGIN UPDATE projects SET status='paused' WHERE projects.id=NEW.project_id; END;"
    );
    await post('collector-v5-pause-fault', ['pause-first', 'pause-second']);
    const paused = await expectExport(3, 409, 2);
    assert.equal(paused.partialWritePossible, true);
    assert.deepEqual(await messages('collector-v5-pause-fault'), [
      { message: 'pause-first', n: 1 },
    ]);
    const untouched = await db.execute({
      sql: "SELECT count(*) AS count FROM telemetry_logs WHERE project_id=? AND service IN ('collector-v5-oversize','collector-v5-storage-fault','collector-v5-pause-fault')",
      args: [control.id],
    });
    assert.equal(untouched.rows[0].count, 0);
    console.log('Collector rejection evidence:', JSON.stringify(proxyEvents.slice(start)));
    console.log(
      'Oversized single record rejected without persistence; 500 and 409 retain only committed prefix. No automatic retries; deliberate manual replay duplicated one prefix record. Control project unchanged.'
    );
  } finally {
    db.close();
  }
}
function redact(value = '') {
  let safe = String(value);
  for (const secret of [pw, adminAuth, target?.ingestionKey, control?.ingestionKey]) {
    if (secret) safe = safe.replaceAll(secret, '[redacted]');
  }
  return safe;
}
let cleanupPromise;
function cleanup() {
  cleanupPromise ??= (async () => {
    await stop(collector);
    await stop(next);
    if (proxy) {
      proxy.closeAllConnections();
      await new Promise((resolve) => proxy.close(resolve));
    }
    fs.rmSync(run, { recursive: true, force: true });
    console.log('Local test processes stopped; disposable database/config/keys removed.');
  })();
  return cleanupPromise;
}
for (const [signal, code] of [
  ['SIGINT', 130],
  ['SIGTERM', 143],
]) {
  process.once(signal, () => cleanup().finally(() => process.exit(code)));
}
main()
  .catch((e) => {
    console.error('SMOKE FAILED:', redact(e.stack));
    console.error('Collector sanitized logs:', redact(buffers.collector));
    console.error('Sentinel sanitized logs:', redact(buffers.next));
    console.error('Exporter evidence:', redact(JSON.stringify(proxyEvents)));
    process.exitCode = 1;
  })
  .finally(cleanup);
