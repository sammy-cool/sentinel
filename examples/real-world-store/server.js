/**
 * Local, synthetic storefront for testing Sentinel's Node and optional browser SDK.
 * No payments, customer records, database transactions or external network access.
 */

const http = require('node:http');
const { randomUUID } = require('node:crypto');
const sentinel = require('../../packages/node-sdk/index.js');

function config(env) {
  const endpoint = new URL(env.SENTINEL_ENDPOINT || 'http://127.0.0.1:3000');
  if (
    endpoint.protocol !== 'http:' ||
    endpoint.hostname !== '127.0.0.1' ||
    endpoint.username ||
    endpoint.password ||
    endpoint.pathname !== '/' ||
    endpoint.search ||
    endpoint.hash
  ) {
    throw new Error('The synthetic example requires a loopback HTTP Sentinel endpoint.');
  }
  const projectId = env.SENTINEL_PROJECT_ID;
  const ingestionKey = env.SENTINEL_INGESTION_KEY;
  if (!projectId || !ingestionKey) {
    throw new Error('Set SENTINEL_PROJECT_ID and SENTINEL_INGESTION_KEY for a local test project.');
  }
  const browserId = env.SENTINEL_BROWSER_PROJECT_ID;
  const browserKey = env.SENTINEL_BROWSER_INGESTION_KEY;
  if (Boolean(browserId) !== Boolean(browserKey)) {
    throw new Error('Both optional browser project variables are required together.');
  }
  if (browserKey && (browserKey === ingestionKey || browserId === projectId)) {
    throw new Error('Use a separate disposable browser project; its key is public.');
  }
  const port = Number(env.SENTINEL_EXAMPLE_PORT || 4200);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('SENTINEL_EXAMPLE_PORT must be a valid TCP port.');
  }
  return {
    endpoint: endpoint.origin,
    projectId,
    ingestionKey,
    port,
    browser: browserKey ? { projectId: browserId, ingestionKey: browserKey } : null,
  };
}

function escapeHtml(value) {
  return String(value).replace(
    /[&<>"']/g,
    (character) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]
  );
}

const products = [
  { id: 'lamp', name: 'Ceramic desk lamp' },
  { id: 'sleeve', name: 'Laptop sleeve' },
];

function storefront(settings) {
  const browser = settings.browser
    ? `<script src="${escapeHtml(settings.endpoint)}/sdk/sentinel.js"
        data-project-id="${escapeHtml(settings.browser.projectId)}"
        data-ingest-key="${escapeHtml(settings.browser.ingestionKey)}"
        data-api-url="${escapeHtml(settings.endpoint)}" async></script>`
    : '';
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>Sentinel synthetic storefront</title>
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <style>
    * { box-sizing: border-box; }
    body { font: 100%/1.5 system-ui, sans-serif; background: #FAF9F5; margin: 0; padding: 24px 16px; color: #17201B; }
    main { max-width: 44rem; margin: auto; background: #fff; border: 1px solid #DFE3DA; border-radius: 16px; padding: clamp(16px,4vw,32px); }
    h1 { font: 600 clamp(2rem,6vw,2.75rem)/1.1 Georgia,serif; margin-block: 0 1rem; }
    .product { display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:8px; border-top:1px solid #DFE3DA; padding-block:12px; }
    .actions { display:flex; flex-wrap:wrap; gap:8px; margin-block:16px; }
    button,a { min-height:44px; }
    button { background:#103623; color:#fff; border:0; border-radius:8px; padding:10px 14px; font:inherit; cursor:pointer; }
    button:hover { background:#0C2719; }
    a { color:#103623; display:inline-flex; align-items:center; }
    :focus-visible { outline: 2px solid #103623; outline-offset: 3px; }
    #status { background:#E9F0EB; padding:12px; min-height:4rem; overflow-wrap:anywhere; }
  </style>
  ${browser}
</head>
<body>
  <main>
    <h1>Synthetic storefront</h1>
    <p>Practice sending local telemetry with sample requests. No real purchases or customer data.</p>
    <p>${settings.browser ? 'Optional browser telemetry uses the separate public test key.' : 'Server telemetry only. Optional browser telemetry is disabled.'}</p>
    ${products.map((p) => `<div class="product"><strong>${p.name}</strong><button data-product="${p.id}">Simulate checkout</button></div>`).join('')}
    <div class="actions">
      <button id="slow">Send a slow request (about 450 ms)</button>
      <button id="error">Send a synthetic HTTP 500</button>
    </div>
    <p id="status" role="status">Ready. Check Sentinel Logs and Traces to confirm delivery.</p>
    <a href="${escapeHtml(settings.endpoint)}/dashboard">Open your local Sentinel workspace</a>
  </main>
  <script>
    const status = document.getElementById('status');
    async function request(path, options) {
      status.textContent = 'Sending ' + path + '…';
      try {
        const response = await fetch(path, options);
        const data = await response.json();
        status.textContent = response.ok ? data.message : 'HTTP ' + response.status + ': ' + data.error;
        status.textContent += ' Check Sentinel to confirm telemetry delivery.';
      } catch {
        status.textContent = 'The local request could not be completed.';
      }
    }
    document.querySelectorAll('[data-product]').forEach(button => button.addEventListener('click', () =>
      request('/api/checkout', {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({productId:button.dataset.product})})
    ));
    document.getElementById('slow').addEventListener('click', () => request('/api/slow-operation'));
    document.getElementById('error').addEventListener('click', () => request('/api/trigger-crash'));
  </script>
</body>
</html>`;
}

function json(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
}

function checkout(req, res) {
  let body = '';
  let tooLarge = false;
  req.setEncoding('utf8');
  req.on('data', (chunk) => {
    if (tooLarge) return;
    body += chunk;
    if (Buffer.byteLength(body) > 8192) {
      tooLarge = true;
      json(res, 413, { error: 'Sample checkout request is too large' });
    }
  });
  req.on('end', () => {
    if (tooLarge) return;
    try {
      const { productId } = JSON.parse(body);
      if (!products.some((product) => product.id === productId)) {
        return json(res, 400, { error: 'Unknown sample product' });
      }
      return json(res, 200, {
        success: true,
        orderId: 'sample-' + randomUUID(),
        message: 'Sample checkout completed in memory. Nothing was charged or stored.',
      });
    } catch {
      return json(res, 400, { error: 'Invalid sample checkout request' });
    }
  });
}

function start(settings) {
  sentinel.initMonitoring({
    projectId: settings.projectId,
    ingestionKey: settings.ingestionKey,
    endpoint: settings.endpoint,
    serviceName: 'sample-storefront',
    // Use only known route templates, never the raw URL or its query string.
    getRouteLabel(req) {
      const path = new URL(req.url || '/', 'http://127.0.0.1').pathname;
      return [
        '/',
        '/api/catalog',
        '/api/checkout',
        '/api/slow-operation',
        '/api/trigger-crash',
      ].includes(path)
        ? path
        : undefined;
    },
  });
  const instrument = sentinel.middleware();
  const server = http.createServer((req, res) => {
    instrument(req, res, () => {
      const pathname = new URL(req.url, 'http://127.0.0.1').pathname;
      if (pathname === '/' && req.method === 'GET') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        return res.end(storefront(settings));
      }
      if (pathname === '/api/catalog' && req.method === 'GET') {
        return json(res, 200, { success: true, products });
      }
      if (pathname === '/api/checkout' && req.method === 'POST') {
        return checkout(req, res);
      }
      if (pathname === '/api/slow-operation' && req.method === 'GET') {
        const startedAt = Date.now();
        return setTimeout(() => {
          const latencyMs = Date.now() - startedAt;
          json(res, 200, {
            success: true,
            latencyMs,
            message: `Sample request took ${latencyMs} ms.`,
          });
        }, 450);
      }
      if (pathname === '/api/trigger-crash' && req.method === 'GET') {
        sentinel.captureException(new Error('Synthetic storefront error'), {
          endpoint: '/api/trigger-crash',
        });
        return json(res, 500, { error: 'Synthetic error (the local server is still running)' });
      }
      return json(res, 404, { error: 'Sample route not found' });
    });
  });
  server.listen(settings.port, '127.0.0.1', () => {
    console.log(
      `Synthetic store at http://127.0.0.1:${settings.port}; verify receipts in Sentinel.`
    );
  });
  return server;
}

if (require.main === module) {
  let settings;
  try {
    settings = config(process.env);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
  if (settings) start(settings);
}

module.exports = { config, storefront, start };
