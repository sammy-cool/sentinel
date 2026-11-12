import {
  Project,
  MetricPoint,
  LogEntry,
  TraceSpan,
  ErrorEvent,
  Incident,
  AlertRule,
  SyntheticProbe,
  WebVitalMetric,
  ApiEndpointMetric,
  DatabaseMetric,
  ServerFleetNode,
  TeamMember,
} from '@/types';

export const INITIAL_PROJECTS: Project[] = [
  {
    id: 'proj-1',
    name: 'E-Commerce Storefront',
    slug: 'ecommerce-storefront',
    platform: 'nextjs',
    environment: 'production',
    status: 'healthy',
    uptime: 99.98,
    requestRate: 840,
    p95Latency: 142,
    errorRate: 0.04,
    ingestionKey: 'snt_live_ecom_7f8a9b2c3d4e',
    domain: 'store.sentinel.dev',
    lastActive: 'Just now',
  },
];

export const INITIAL_METRICS: MetricPoint[] = [
  { timestamp: '13:00', requests: 1240, latency: 132, errors: 1 },
  { timestamp: '13:10', requests: 1410, latency: 128, errors: 0 },
  { timestamp: '13:20', requests: 1680, latency: 145, errors: 2 },
  { timestamp: '13:30', requests: 1950, latency: 160, errors: 1 },
  { timestamp: '13:40', requests: 2200, latency: 174, errors: 4 },
  { timestamp: '13:50', requests: 2100, latency: 168, errors: 3 },
  { timestamp: '14:00', requests: 2450, latency: 285, errors: 14 },
  { timestamp: '14:10', requests: 2890, latency: 340, errors: 28 }, // Anomaly spike
  { timestamp: '14:20', requests: 2600, latency: 290, errors: 18 },
  { timestamp: '14:30', requests: 2150, latency: 204, errors: 6 },
  { timestamp: '14:40', requests: 1980, latency: 156, errors: 2 },
  { timestamp: '14:50', requests: 1840, latency: 142, errors: 1 },
  { timestamp: '15:00', requests: 1720, latency: 138, errors: 0 },
];

export const INITIAL_LOGS: LogEntry[] = [
  {
    id: 'log-101',
    timestamp: '14:23:18.421',
    level: 'INFO',
    service: 'api-gateway',
    message: 'HTTP GET /api/v1/catalog/products completed 200 OK in 42ms',
    traceId: 'tr_8f9a2b71c49e',
    spanId: 'sp_001',
    attributes: { client_ip: '198.51.100.4', http_status: 200, route: '/api/v1/catalog/products' },
  },
  {
    id: 'log-102',
    timestamp: '14:23:15.908',
    level: 'WARN',
    service: 'postgres-pool',
    message: 'PostgreSQL connection pool utilization reached 84% (42/50 active)',
    traceId: 'tr_8f9a2b71c49e',
    spanId: 'sp_003',
    attributes: { pool_active: 42, pool_max: 50, queue_wait_ms: 180 },
  },
  {
    id: 'log-103',
    timestamp: '14:22:58.112',
    level: 'ERROR',
    service: 'payment-service',
    message: 'GatewayTimeoutException: Stripe payment intent verification timed out after 5000ms',
    traceId: 'tr_3c2d1e0f9a8b',
    spanId: 'sp_012',
    attributes: { payment_id: 'pi_3K19284', attempts: 3, code: 'ETIMEDOUT' },
  },
  {
    id: 'log-104',
    timestamp: '14:22:45.632',
    level: 'INFO',
    service: 'auth-service',
    message: 'JWT token validated for subject user_98271 in 1.4ms (region us-east)',
    traceId: 'tr_7e6d5c4b3a21',
    spanId: 'sp_009',
    attributes: { user_id: 'user_98271', mfa_verified: true },
  },
  {
    id: 'log-105',
    timestamp: '14:21:30.884',
    level: 'WARN',
    service: 'browser-rum',
    message: 'Long task detected on main thread: 184ms blocking duration on /checkout',
    traceId: 'tr_9a8b7c6d5e4f',
    spanId: 'sp_014',
    attributes: { url: '/checkout', duration_ms: 184, device: 'Mobile Safari 17.4' },
  },
  {
    id: 'log-106',
    timestamp: '14:20:12.330',
    level: 'INFO',
    service: 'uptime-worker',
    message: 'Synthetic probe healthy: Frankfurt probe returned 200 OK (latency: 18ms, SSL: 64d)',
    attributes: { probe_region: 'eu-central-1', http_code: 200, ssl_valid: true },
  },
  {
    id: 'log-107',
    timestamp: '14:19:04.119',
    level: 'ERROR',
    service: 'order-processor',
    message: 'TransactionRollback: Database deadlock detected during inventory decrement',
    traceId: 'tr_4a5b6c7d8e9f',
    spanId: 'sp_020',
    attributes: { item_sku: 'SKU-8942', retry_count: 1 },
  },
];

export const INITIAL_TRACE: TraceSpan = {
  id: 'sp_root_01',
  name: 'POST /api/v1/checkout/submit',
  service: 'api-gateway',
  durationMs: 384,
  startOffsetMs: 0,
  status: 'error',
  tags: {
    'http.method': 'POST',
    'http.route': '/api/v1/checkout/submit',
    'http.status_code': '504',
    'client.country': 'US',
  },
  children: [
    {
      id: 'sp_auth_02',
      name: 'AuthMiddleware.verifySession',
      service: 'auth-service',
      durationMs: 14,
      startOffsetMs: 2,
      status: 'ok',
      tags: { 'user.role': 'customer', 'auth.type': 'jwt' },
    },
    {
      id: 'sp_cart_03',
      name: 'CartService.validateInventory',
      service: 'inventory-service',
      durationMs: 46,
      startOffsetMs: 18,
      status: 'ok',
      tags: { 'cart.item_count': '3', 'db.system': 'redis' },
    },
    {
      id: 'sp_db_04',
      name: 'PostgreSQL: BEGIN & INSERT INTO orders',
      service: 'order-service',
      durationMs: 112,
      startOffsetMs: 66,
      status: 'ok',
      tags: { 'db.statement': 'INSERT INTO orders (id, user_id, amount) VALUES ($1, $2, $3)', 'db.pool_wait': '42ms' },
    },
    {
      id: 'sp_pay_05',
      name: 'StripeGateway.confirmPaymentIntent',
      service: 'payment-service',
      durationMs: 204,
      startOffsetMs: 180,
      status: 'error',
      tags: {
        'payment.provider': 'stripe',
        'error.kind': 'GatewayTimeout',
        'error.message': 'Upstream socket read timeout after 200ms budget exceeded',
      },
    },
  ],
};

export const INITIAL_ERRORS: ErrorEvent[] = [
  {
    id: 'err-001',
    type: 'GatewayTimeoutException',
    message: 'Stripe payment intent confirmation timed out after 5000ms',
    stackTrace: `GatewayTimeoutException: Stripe payment intent confirmation timed out after 5000ms
    at StripeGateway.confirmPaymentIntent (src/services/stripe.ts:142:19)
    at async CheckoutController.submitOrder (src/controllers/checkout.ts:88:9)
    at async Layer.handle [as handle_request] (node_modules/express/lib/router/layer.js:95:5)
    at async next (node_modules/express/lib/router/route.js:144:13)`,
    file: 'src/services/stripe.ts',
    line: 142,
    col: 19,
    service: 'payment-service',
    occurrences: 48,
    affectedUsers: 34,
    firstSeen: '2 hours ago',
    lastSeen: '14s ago',
    status: 'investigating',
    environment: 'production',
  },
  {
    id: 'err-002',
    type: 'UnhandledPromiseRejection',
    message: 'Hydration failed because initial UI does not match client rendering',
    stackTrace: `Error: Hydration failed because the initial UI does not match what was rendered on the server.
    at throwOnHydrationMismatch (node_modules/react-dom/cjs/react-dom.development.js:12507:9)
    at tryToClaimNextHydratableInstance (node_modules/react-dom/cjs/react-dom.development.js:12520:7)
    at updateHostComponent (node_modules/react-dom/cjs/react-dom.development.js:19244:5)`,
    file: 'src/components/CurrencyConverter.tsx',
    line: 28,
    col: 5,
    service: 'ecommerce-storefront',
    occurrences: 142,
    affectedUsers: 110,
    firstSeen: 'Yesterday',
    lastSeen: '8 mins ago',
    status: 'open',
    environment: 'production',
  },
  {
    id: 'err-003',
    type: 'PostgresPoolExhaustion',
    message: 'Timeout: 5000ms waiting for available client from pg pool (size=50)',
    stackTrace: `TimeoutError: ResourceRequest timed out after 5000ms
    at Pool.acquire (node_modules/pg-pool/index.js:312:17)
    at DatabaseService.executeQuery (src/db/client.ts:64:22)`,
    file: 'src/db/client.ts',
    line: 64,
    col: 22,
    service: 'core-api-gateway',
    occurrences: 19,
    affectedUsers: 19,
    firstSeen: '35 mins ago',
    lastSeen: '12 mins ago',
    status: 'investigating',
    environment: 'production',
  },
];

export const INITIAL_INCIDENTS: Incident[] = [
  {
    id: 'inc-1042',
    incidentNumber: '#INC-1042',
    title: 'API Latency Surge & Stripe Gateway Timeouts',
    severity: 'P1',
    status: 'acknowledged',
    project: 'Core API Gateway',
    service: 'payment-service',
    startedAt: '14:08 UTC',
    duration: '22m',
    assignee: 'Sarah Lin (On-Call SRE)',
    summary: 'API p95 latency jumped to 340ms coinciding with Stripe gateway timeouts and 84% pool saturation after release v2.14.0.',
    rootCause: 'Connection pool starvation caused by unindexed query lock during inventory decrement combined with third-party timeout.',
    evidenceCount: 6,
  },
  {
    id: 'inc-1041',
    incidentNumber: '#INC-1041',
    title: 'Frontend Hydration Mismatch in Regional Currency Bar',
    severity: 'P3',
    status: 'resolved',
    project: 'E-Commerce Storefront',
    service: 'ecommerce-storefront',
    startedAt: 'Yesterday 09:15 UTC',
    duration: '1h 14m',
    assignee: 'Devon Patel',
    summary: 'Mismatch between SSR currency cookie and client-side GeoIP detector caused flickering on product pages.',
    rootCause: 'Client GeoIP provider updated default currency fallback before server-side edge worker updated.',
    evidenceCount: 4,
  },
];

export const INITIAL_ALERT_RULES: AlertRule[] = [
  {
    id: 'rule-01',
    name: 'Critical API Error Rate Threshold',
    signal: 'http.5xx_rate',
    condition: 'GREATER THAN',
    threshold: '2.0%',
    duration: '3 mins',
    severity: 'critical',
    enabled: true,
    channels: ['slack', 'pagerduty', 'email'] as any,
  },
  {
    id: 'rule-02',
    name: 'p95 Latency Degradation',
    signal: 'http.latency.p95',
    condition: 'GREATER THAN',
    threshold: '250 ms',
    duration: '5 mins',
    severity: 'warning',
    enabled: true,
    channels: ['slack', 'webhook'],
  },
  {
    id: 'rule-03',
    name: 'Database Connection Pool Exhaustion',
    signal: 'db.pool.utilization',
    condition: 'GREATER THAN',
    threshold: '80%',
    duration: '2 mins',
    severity: 'critical',
    enabled: true,
    channels: ['slack', 'discord'],
  },
  {
    id: 'rule-04',
    name: 'Synthetic Probe Regional Outage',
    signal: 'synthetic.status',
    condition: 'EQUALS',
    threshold: 'DOWN',
    duration: '1 min',
    severity: 'critical',
    enabled: true,
    channels: ['email', 'slack', 'webhook'],
  },
];

export const INITIAL_PROBES: SyntheticProbe[] = [
  { id: 'pb-us-east', region: 'North America', city: 'Virginia, US', latencyMs: 24, status: 'up', sslDaysRemaining: 64, lastChecked: '18s ago' },
  { id: 'pb-us-west', region: 'North America', city: 'Oregon, US', latencyMs: 48, status: 'up', sslDaysRemaining: 64, lastChecked: '22s ago' },
  { id: 'pb-eu-central', region: 'Europe', city: 'Frankfurt, DE', latencyMs: 38, status: 'up', sslDaysRemaining: 64, lastChecked: '12s ago' },
  { id: 'pb-eu-west', region: 'Europe', city: 'London, UK', latencyMs: 32, status: 'up', sslDaysRemaining: 64, lastChecked: '15s ago' },
  { id: 'pb-ap-southeast', region: 'Asia Pacific', city: 'Singapore, SG', latencyMs: 142, status: 'up', sslDaysRemaining: 64, lastChecked: '28s ago' },
  { id: 'pb-ap-south', region: 'Asia Pacific', city: 'Mumbai, IN', latencyMs: 128, status: 'up', sslDaysRemaining: 64, lastChecked: '9s ago' },
];

export const INITIAL_WEB_VITALS: WebVitalMetric[] = [
  { name: 'LCP', value: 1.14, unit: 's', status: 'good', target: '< 2.5s', description: 'Largest Contentful Paint' },
  { name: 'INP', value: 82, unit: 'ms', status: 'good', target: '< 200ms', description: 'Interaction to Next Paint' },
  { name: 'CLS', value: 0.02, unit: '', status: 'good', target: '< 0.10', description: 'Cumulative Layout Shift' },
  { name: 'FCP', value: 0.68, unit: 's', status: 'good', target: '< 1.8s', description: 'First Contentful Paint' },
  { name: 'TTFB', value: 110, unit: 'ms', status: 'good', target: '< 800ms', description: 'Time to First Byte' },
];

export const INITIAL_API_ENDPOINTS: ApiEndpointMetric[] = [
  { method: 'GET', path: '/api/v1/products', requests: 482000, avgLatency: 38, p95Latency: 82, p99Latency: 140, errorRate: 0.01, status2xx: 99.8, status4xx: 0.18, status5xx: 0.02 },
  { method: 'POST', path: '/api/v1/checkout/submit', requests: 94000, avgLatency: 284, p95Latency: 410, p99Latency: 680, errorRate: 0.38, status2xx: 98.4, status4xx: 1.1, status5xx: 0.5 },
  { method: 'GET', path: '/api/v1/user/profile', requests: 310000, avgLatency: 22, p95Latency: 48, p99Latency: 92, errorRate: 0.00, status2xx: 99.9, status4xx: 0.1, status5xx: 0.0 },
  { method: 'POST', path: '/api/v1/auth/token', requests: 185000, avgLatency: 56, p95Latency: 110, p99Latency: 190, errorRate: 0.02, status2xx: 99.5, status4xx: 0.45, status5xx: 0.05 },
  { method: 'GET', path: '/api/v1/search', requests: 620000, avgLatency: 72, p95Latency: 165, p99Latency: 310, errorRate: 0.05, status2xx: 99.7, status4xx: 0.22, status5xx: 0.08 },
];

export const INITIAL_DATABASE: DatabaseMetric = {
  name: 'Primary PostgreSQL Cluster',
  type: 'PostgreSQL',
  activeConnections: 18,
  maxConnections: 50,
  avgQueryTimeMs: 4.8,
  slowQueriesCount: 3,
  cacheHitRatio: 98.4,
  slowQueries: [
    { query: 'SELECT * FROM orders WHERE user_id = $1 ORDER BY created_at DESC LIMIT 20', durationMs: 142.4, calls: 1420 },
    { query: 'UPDATE products SET stock_quantity = stock_quantity - 1 WHERE sku = $1', durationMs: 88.2, calls: 940 },
    { query: 'SELECT p.*, r.avg_rating FROM products p LEFT JOIN reviews r ON ...', durationMs: 64.1, calls: 5800 },
  ],
};

export const INITIAL_SERVERS: ServerFleetNode[] = [
  { id: 'node-prd-01', name: 'app-web-node-01', role: 'Frontend SSR Pod', cpuPercent: 34, ramPercent: 52, heapUsedMb: 412, heapTotalMb: 768, eventLoopLagMs: 1.8, diskUsagePercent: 41, networkThroughputMb: 48.2, uptimeHours: 720, status: 'healthy' },
  { id: 'node-prd-02', name: 'app-web-node-02', role: 'Frontend SSR Pod', cpuPercent: 38, ramPercent: 54, heapUsedMb: 430, heapTotalMb: 768, eventLoopLagMs: 2.1, diskUsagePercent: 41, networkThroughputMb: 52.4, uptimeHours: 720, status: 'healthy' },
  { id: 'node-api-01', name: 'api-gateway-01', role: 'Fastify Gateway', cpuPercent: 62, ramPercent: 71, heapUsedMb: 890, heapTotalMb: 1240, eventLoopLagMs: 8.4, diskUsagePercent: 58, networkThroughputMb: 114.8, uptimeHours: 340, status: 'degraded' },
  { id: 'node-wrk-01', name: 'worker-telemetry-01', role: 'Kafka Consumer', cpuPercent: 44, ramPercent: 60, heapUsedMb: 1120, heapTotalMb: 2048, eventLoopLagMs: 1.2, diskUsagePercent: 66, networkThroughputMb: 84.1, uptimeHours: 1150, status: 'healthy' },
];

export const INITIAL_TEAM: TeamMember[] = [
  { id: 'tm-1', name: 'Alex Rivera', email: 'alex@sentinel.dev', role: 'Owner', avatarBg: 'bg-forest-700', status: 'active', lastActive: 'Now' },
  { id: 'tm-2', name: 'Sarah Lin', email: 'sarah.lin@sentinel.dev', role: 'Admin', avatarBg: 'bg-forest-600', status: 'active', lastActive: '4m ago' },
  { id: 'tm-3', name: 'Devon Patel', email: 'devon@sentinel.dev', role: 'Developer', avatarBg: 'bg-sand-400', status: 'active', lastActive: '18m ago' },
  { id: 'tm-4', name: 'Elena Rostova', email: 'elena@sentinel.dev', role: 'Responder', avatarBg: 'bg-coral-500', status: 'active', lastActive: '1h ago' },
  { id: 'tm-5', name: 'Marcus Sterling', email: 'marcus@sentinel.dev', role: 'Viewer', avatarBg: 'bg-ink-500', status: 'active', lastActive: 'Yesterday' },
];
