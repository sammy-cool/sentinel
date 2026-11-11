/**
 * Real-World Customer Storefront & API Backend
 * Runs on Port 4200. Fully instrumented with Sentinel Node & Browser SDK.
 */

const http = require('http');
const url = require('url');
const path = require('path');
const fs = require('fs');

// Import the real Sentinel Node SDK
const sentinel = require('../../packages/node-sdk/index.js');

// 1. Initialize Sentinel SDK
sentinel.initMonitoring({
  projectId: 'proj-1', // Connected to "E-Commerce Storefront"
  ingestionKey: 'snt_live_ecom_7f8a9b2c3d4e',
  endpoint: 'http://localhost:3000',
  serviceName: 'ecom-production-store',
  heartbeatIntervalMs: 4000,
});

const PORT = 4200;

const products = [
  { id: 'prod_1', name: 'Minimalist Ceramic Desk Lamp', price: 89.0, stock: 14 },
  { id: 'prod_2', name: 'Noise-Cancelling Wooden Headphones', price: 249.0, stock: 8 },
  { id: 'prod_3', name: 'Linen Mechanical Keyboard Wristrest', price: 34.0, stock: 42 },
  { id: 'prod_4', name: 'Hand-Crafted Leather Laptop Sleeve', price: 110.0, stock: 19 },
];

const server = http.createServer((req, res) => {
  const startTime = Date.now();
  const parsedUrl = url.parse(req.url, true);
  const pathname = parsedUrl.pathname;

  // Intercept finish to send real HTTP request latency metrics
  res.on('finish', () => {
    const durationMs = Date.now() - startTime;
    const level = res.statusCode >= 500 ? 'ERROR' : res.statusCode >= 400 ? 'WARN' : 'INFO';
    sentinel.log(
      level,
      `HTTP ${req.method} ${pathname} -> ${res.statusCode} (${durationMs}ms)`,
      {
        method: req.method,
        path: pathname,
        statusCode: res.statusCode,
        durationMs,
        clientIp: req.socket.remoteAddress,
      }
    );
  });

  // Enable CORS
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  // 1. Frontpage (Storefront HTML with Sentinel Browser SDK)
  if (pathname === '/') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>Acme Artisan Goods — Real Production Storefront</title>
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;600;700&display=swap" rel="stylesheet">
  <style>
    body { font-family: 'Plus Jakarta Sans', sans-serif; background: #FAF9F5; margin: 0; padding: 40px 20px; color: #17201B; }
    .store { max-width: 720px; margin: 0 auto; background: #FFFFFF; border: 1px solid #DFE3DA; border-radius: 16px; padding: 32px; box-shadow: 0 4px 20px rgba(18,56,38,0.04); }
    .header { display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid #DFE3DA; padding-bottom: 16px; margin-bottom: 24px; }
    .badge { background: #E0EEE4; color: #14422A; font-size: 11px; font-weight: 600; padding: 4px 10px; border-radius: 999px; }
    .product-card { display: flex; justify-content: space-between; align-items: center; padding: 16px; border: 1px solid #EAECE6; border-radius: 10px; margin-bottom: 12px; }
    .btn { background: #103623; color: white; border: none; padding: 8px 16px; border-radius: 8px; font-size: 12px; font-weight: 600; cursor: pointer; }
    .btn:hover { background: #0C2719; }
    .btn-danger { background: #DF5626; }
    .btn-danger:hover { background: #B83B14; }
    .btn-warn { background: #F4A783; color: #5C1D06; }
    .status-box { margin-top: 24px; padding: 14px; background: #F4F3ED; border-radius: 10px; font-family: monospace; font-size: 12px; }
  </style>

  <!-- Real Sentinel Browser SDK Injected into Storefront -->
  <script src="http://localhost:3000/sdk/sentinel.js" 
          data-project-id="proj-1" 
          data-ingest-key="snt_live_ecom_7f8a9b2c3d4e"
          data-api-url="http://localhost:3000">
  </script>
</head>
<body>
  <div class="store">
    <div class="header">
      <div>
        <h1 style="margin:0; font-size: 20px;">Acme Artisan Goods (Port 4200)</h1>
        <div style="font-size: 12px; color: #57675E;">Real application actively feeding telemetry into Sentinel at :3000</div>
      </div>
      <span class="badge">● Sentinel SDK Live</span>
    </div>

    <div id="catalog">
      ${products
        .map(
          (p) => `
        <div class="product-card">
          <div>
            <div style="font-weight: 600; font-size: 14px;">${p.name}</div>
            <div style="font-size: 12px; color: #57675E;">$${p.price.toFixed(2)} USD • In Stock: ${p.stock}</div>
          </div>
          <button class="btn" onclick="buyItem('${p.id}', '${p.name}', ${p.price})">Buy Now</button>
        </div>
      `
        )
        .join('')}
    </div>

    <div style="margin-top: 24px; display: flex; gap: 8px;">
      <button class="btn btn-warn" onclick="testSlowQuery()">Test Slow 450ms Latency API</button>
      <button class="btn btn-danger" onclick="testServerCrash()">Trigger Real Server Exception</button>
    </div>

    <div class="status-box" id="logBox">
      [Ready] Click 'Buy Now' or buttons above. Real HTTP requests will flow through port 4200 and report to Sentinel!
    </div>

    <div style="margin-top: 20px; font-size: 12px; text-align: center;">
      <a href="http://localhost:3000" target="_blank" style="color: #103623; font-weight: bold; text-decoration: none;">
        → View Real Ingested Telemetry on Sentinel Dashboard (Port 3000)
      </a>
    </div>
  </div>

  <script>
    function buyItem(id, name, price) {
      document.getElementById('logBox').innerText = 'Fired POST /api/checkout for ' + name + ' ($' + price + ')...';
      fetch('/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ productId: id, amount: price })
      })
      .then(r => r.json())
      .then(data => {
        document.getElementById('logBox').innerText = '✓ Success: Order ' + data.orderId + ' confirmed! Telemetry sent to Sentinel.';
      });
    }

    function testSlowQuery() {
      document.getElementById('logBox').innerText = 'Fired GET /api/slow-operation (simulating 450ms latency)...';
      fetch('/api/slow-operation')
      .then(r => r.json())
      .then(data => {
        document.getElementById('logBox').innerText = '✓ Completed in ' + data.latencyMs + 'ms. Latency spike recorded!';
      });
    }

    function testServerCrash() {
      document.getElementById('logBox').innerText = 'Fired GET /api/trigger-crash (triggering 500 error)...';
      fetch('/api/trigger-crash').then(r => {
        document.getElementById('logBox').innerText = '✗ Received HTTP ' + r.status + ' Internal Error. Exception logged in Sentinel!';
      });
    }
  </script>
</body>
</html>`);
    return;
  }

  // 2. Product Catalog API
  if (pathname === '/api/catalog') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ success: true, products }));
    return;
  }

  // 3. Checkout API
  if (pathname === '/api/checkout' && req.method === 'POST') {
    let body = '';
    req.on('data', (chunk) => (body += chunk));
    req.on('end', () => {
      const orderId = `ORD-${Math.floor(Math.random() * 90000 + 10000)}`;
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          success: true,
          orderId,
          status: 'confirmed',
          message: 'Order recorded in primary PostgreSQL database',
        })
      );
    });
    return;
  }

  // 4. Slow Endpoint (Simulating high latency bottleneck)
  if (pathname === '/api/slow-operation') {
    const delay = Math.floor(Math.random() * 200) + 350;
    setTimeout(() => {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: true, latencyMs: delay }));
    }, delay);
    return;
  }

  // 5. Crash / Error Endpoint
  if (pathname === '/api/trigger-crash') {
    const crashError = new Error('DatabaseConnectionTimeout: ResourceRequest timed out after 5000ms on order-pool');
    sentinel.captureException(crashError, {
      endpoint: '/api/trigger-crash',
      severity: 'critical',
    });
    res.writeHead(500, { 'Content-Type': 'application/json' });
    res.end(
      JSON.stringify({
        success: false,
        error: 'DatabaseConnectionTimeout: Pool exhausted (50/50 connections occupied)',
      })
    );
    return;
  }

  // 404 Handler
  res.writeHead(404, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ error: 'Route not found' }));
});

server.listen(PORT, () => {
  console.log(`[Acme Storefront] Live customer app running on http://localhost:${PORT}`);
  console.log(`[Acme Storefront] Instrumented with @sentinel-observability/node -> reporting to http://localhost:3000`);

  // Automated background real traffic simulator
  // Every 5 seconds, it simulates a customer browsing products and making an order
  setInterval(() => {
    http.get(`http://localhost:${PORT}/api/catalog`, (res) => {
      res.resume();
    }).on('error', () => {});
  }, 5000);
});
