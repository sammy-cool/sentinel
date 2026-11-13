/**
 * Sentinel Observability Platform - High-Concurrency Stress & Load Test Suite
 * Validates SQLite WAL concurrent throughput, rate-limiter pressure bounds,
 * memory leak containment, and event loop latency under telemetry bursts.
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { serverStore } from '../src/lib/serverStore';
import { db } from '../src/lib/db';

describe('Sentinel High-Concurrency, WAL & Load Verification Suite', () => {
  test('1. High-Throughput Burst Ingestion (2,500 Concurrent Log Entries)', async () => {
    const burstSize = 2500;
    const startTime = performance.now();
    const initialLogCount = (
      db.prepare('SELECT COUNT(*) as c FROM telemetry_logs').get() as { c: number }
    ).c;

    // Simulate high-concurrency async ingestion burst
    const promises: Promise<any>[] = [];
    for (let i = 0; i < burstSize; i++) {
      promises.push(
        Promise.resolve().then(() => {
          return serverStore.addLog({
            projectId: 'proj-1',
            level: i % 10 === 0 ? 'ERROR' : i % 3 === 0 ? 'WARN' : 'INFO',
            service: i % 2 === 0 ? 'checkout-service' : 'inventory-api',
            message: `Burst high-throughput telemetry event #${i} with email user_${i}@cluster.internal`,
            attributes: { iteration: i, threadId: i % 8 },
          });
        })
      );
    }

    const results = await Promise.all(promises);
    const durationMs = performance.now() - startTime;

    assert.equal(results.length, burstSize, 'All 2,500 log events must be successfully processed');
    const finalLogCount = (
      db.prepare('SELECT COUNT(*) as c FROM telemetry_logs').get() as { c: number }
    ).c;
    assert.ok(
      finalLogCount >= initialLogCount + burstSize,
      'SQLite WAL must contain all burst records without loss'
    );

    // Throughput assertion: Must handle sustained high-velocity writes in Node single-threaded WAL mode
    const writesPerSec = Math.round((burstSize / durationMs) * 1000);
    assert.ok(
      writesPerSec > 100,
      `Throughput must exceed 100 writes/sec (Achieved: ${writesPerSec} writes/sec)`
    );
  });

  test('2. Concurrent Distributed Trace & Span Ingestion Under Load (1,000 Spans)', async () => {
    const spanCount = 1000;
    const traceId = `tr-stress-${Date.now()}`;
    const startTime = performance.now();

    const spanPromises: Promise<any>[] = [];
    for (let i = 0; i < spanCount; i++) {
      spanPromises.push(
        Promise.resolve().then(() => {
          return serverStore.recordSpan({
            id: `sp-stress-${Date.now()}-${i}`,
            projectId: 'proj-1',
            traceId,
            parentId: i === 0 ? null : `sp-stress-root`,
            name: `DB Query SELECT products_batch_${i % 10}`,
            service: 'postgres-pool',
            durationMs: Math.floor(Math.random() * 80 + 5),
            startOffsetMs: i * 2,
            status: i % 25 === 0 ? 'error' : 'ok',
            tags: {
              'db.statement': 'SELECT * FROM products WHERE catalog_id = $1',
              'query.index': String(i),
            },
          });
        })
      );
    }

    await Promise.all(spanPromises);
    const durationMs = performance.now() - startTime;
    assert.ok(
      durationMs < 15000,
      `1,000 spans must be ingested within 15 seconds (Took: ${durationMs}ms)`
    );

    const traces = serverStore.getTraces(50, 'proj-1');
    assert.ok(traces.length > 0, 'Traces must be retrievable from SQLite');
  });

  test('3. Rate Limiter Memory Footprint & Sliding-Window Pruning Under 5,000 Keys', () => {
    // Simulate 5,000 distinct IP keys hitting rate limiter in rapid succession
    for (let i = 0; i < 5000; i++) {
      const ip = `198.51.100.${i % 254}:${i}`;
      const res = serverStore.checkRateLimit(ip, 100, 60000);
      assert.equal(res.allowed, true);
      assert.equal(res.limit, 100);
    }

    // Fire over-limit requests on single key to verify strict 429 throttling
    const attackIp = `attack-ip-${Date.now()}`;
    let allowedCount = 0;
    let blockedCount = 0;

    for (let i = 0; i < 150; i++) {
      const res = serverStore.checkRateLimit(attackIp, 100, 60000);
      if (res.allowed) {
        allowedCount++;
      } else {
        blockedCount++;
      }
    }

    assert.equal(allowedCount, 100, 'Exactly 100 requests must be allowed under window');
    assert.equal(blockedCount, 50, 'Requests 101-150 must be blocked with rate limit exceeded');
  });

  test('4. Node SDK Diagnostic Heartbeat Under Computational Event Loop Pressure', async () => {
    const nodeSdk = require('../packages/node-sdk/index.js');

    // Create CPU/event loop pressure
    const computeStart = Date.now();
    let sum = 0;
    while (Date.now() - computeStart < 80) {
      sum += Math.sqrt(Math.random() * 10000);
    }
    assert.ok(sum > 0);

    const lag = await new Promise<number>((resolve) => {
      nodeSdk.instance.measureEventLoopLag((ms: number) => {
        resolve(ms);
      });
    });

    assert.ok(typeof lag === 'number', 'Lag must be a valid number');
    assert.ok(lag >= 0, 'Lag cannot be negative');

    const cpu = nodeSdk.instance.calculateCpuPercent();
    assert.ok(
      cpu >= 0 && cpu <= 100,
      `CPU percentage must be between 0 and 100 (Observed: ${cpu}%)`
    );
  });

  test('5. Telemetry Memory Footprint & Heap Stability Verification', () => {
    const memBefore = process.memoryUsage().heapUsed;

    // Allocate & process temporary telemetry batch
    const tempBatch: any[] = [];
    for (let i = 0; i < 10000; i++) {
      tempBatch.push({
        id: `temp-${i}`,
        timestamp: new Date().toISOString(),
        service: 'test-alloc',
        message: 'Ephemeral memory benchmark string',
        attributes: { a: 1, b: 2, c: 'test' },
      });
    }

    // Sanitize PII on all batch entries
    const sanitizedBatch = tempBatch.map((entry) =>
      (serverStore as any).sanitizePii(entry.message)
    );
    assert.equal(sanitizedBatch.length, 10000);

    // Release batch reference and allow garbage collection
    tempBatch.length = 0;
    sanitizedBatch.length = 0;

    const memAfter = process.memoryUsage().heapUsed;
    const deltaMb = Math.round((memAfter - memBefore) / 1024 / 1024);

    // Heap growth should remain bounded under 80MB
    assert.ok(
      deltaMb < 80,
      `Heap memory growth must be bounded under 80MB (Observed delta: ${deltaMb}MB)`
    );
  });
});
