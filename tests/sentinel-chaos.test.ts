/**
 * Sentinel Resilience & Chaos Engineering Test Suite
 * Validates system stability under adversarial network conditions, corrupted payloads,
 * downstream webhook timeouts, connection refusals, and concurrent pruning operations.
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { NextRequest } from './operator-request';
import { POST as checkProbePOST } from '../src/app/api/v1/probes/check/route';
import { POST as testWebhookPOST } from '../src/app/api/v1/alerts/test-webhook/route';
import { POST as ingestBatchPOST } from '../src/app/api/v1/ingest/batch/route';
import { POST as ingestErrorsPOST } from '../src/app/api/v1/ingest/errors/route';
import { POST as ingestEventsPOST } from '../src/app/api/v1/ingest/events/route';
import { POST as prunePOST } from '../src/app/api/v1/admin/prune/route';
import { serverStore } from '../src/lib/serverStore';
import { dispatchWebhookAlert } from '../src/lib/webhookDispatcher';

describe('Sentinel Resilience & Chaos Engineering Suite', () => {
  const TEST_PROJECT_ID = 'proj-1';
  const TEST_INGESTION_KEY = 'snt_live_ecom_7f8a9b2c3d4e';

  test('1. Downstream Webhook Connection Refusal / Offline Target Handling', async () => {
    // Attempting to dispatch to an unreachable dead port
    const unreachableUrl = 'http://127.0.0.1:59199/nonexistent-webhook';

    const result = await dispatchWebhookAlert(unreachableUrl, {
      incidentId: 'INC-CHAOS-001',
      incidentTitle: 'Simulated Chaos Incident',
      severity: 'critical',
      service: 'payment-processor',
      project: 'Core Payments',
      timestamp: new Date().toISOString(),
      summary: 'Testing downstream webhook resilience',
      dashboardUrl: 'http://localhost:3000',
    });

    assert.equal(result.success, false, 'Must gracefully report failure');
    assert.ok(
      typeof result.error === 'string' && result.error.length > 0,
      'Error message must be populated without crashing'
    );

    // Now test through the API endpoint
    const req = new NextRequest('http://localhost:3000/api/v1/alerts/test-webhook', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        webhookUrl: unreachableUrl,
        title: 'Chaos Test Alert',
        severity: 'critical',
      }),
    });

    const res = await testWebhookPOST(req);
    assert.equal(res.status, 400, 'Offline webhook must return HTTP 400 Bad Request');
    const json = await res.json();
    assert.equal(json.success, false);
    assert.ok(json.data.error, 'Payload must return delivery error details');
  });

  test('2. Synthetic Probing Against Connection Refused & Invalid Ports', async () => {
    const deadPortUrl = 'http://127.0.0.1:59299/healthz';

    const req = new NextRequest('http://localhost:3000/api/v1/probes/check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: deadPortUrl }),
    });

    const originalPrivateProbeSetting = process.env.SENTINEL_ALLOW_PRIVATE_PROBES;
    process.env.SENTINEL_ALLOW_PRIVATE_PROBES = 'false';
    try {
      const res = await checkProbePOST(req);
      assert.equal(res.status, 400, 'Private-network probe targets must be rejected');
      const json = await res.json();
      assert.equal(json.success, false);
      assert.match(json.error, /Private network destinations are not allowed/);
    } finally {
      process.env.SENTINEL_ALLOW_PRIVATE_PROBES = originalPrivateProbeSetting;
    }
  });

  test('3. Corrupted & Truncated Ingestion Stream Safe Rejection Across Endpoints', async () => {
    const endpoints = [
      { name: 'Batch', handler: ingestBatchPOST, path: '/api/v1/ingest/batch' },
      { name: 'Errors', handler: ingestErrorsPOST, path: '/api/v1/ingest/errors' },
      { name: 'Events', handler: ingestEventsPOST, path: '/api/v1/ingest/events' },
    ];

    for (const ep of endpoints) {
      // Scenario A: Truncated JSON syntax
      const malformedReq = new NextRequest(`http://localhost:3000${ep.path}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${TEST_INGESTION_KEY}`,
        },
        body: '{"logs": [{"level": "error", "message": "Incomplete strea...', // invalid JSON
      });

      const malformedRes = await ep.handler(malformedReq);
      assert.equal(
        malformedRes.status,
        400,
        `${ep.name} must return HTTP 400 Bad Request on syntax errors`
      );
      const jsonA = await malformedRes.json();
      assert.equal(jsonA.success, false);
      assert.ok(jsonA.error, 'Must provide descriptive syntax error message');
    }
  });

  test('4. Concurrent Retention Pruning Under Active Ingestion (Zero Deadlock)', async () => {
    // Write 50 log items
    for (let i = 0; i < 50; i++) {
      serverStore.addLog({
        projectId: TEST_PROJECT_ID,
        level: 'WARN',
        message: `Chaos background write ${i}`,
        service: 'resilience-agent',
      });
    }

    // Concurrently trigger prune requests
    const prunePromises = Array.from({ length: 5 }, async () => {
      const req = new NextRequest('http://localhost:3000/api/v1/admin/prune', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ retentionDays: 7, confirm: true }),
      });
      return prunePOST(req);
    });

    const results = await Promise.all(prunePromises);
    for (const res of results) {
      assert.equal(res.status, 200, 'Concurrent prunes must succeed without lock collision');
      const body = await res.json();
      assert.equal(body.success, true);
    }
  });

  test('5. Massive Payload Absorption & Defensive Sanitation (500KB Error Flood)', async () => {
    // Generate an enormous stack trace (500KB)
    const giantPayload = 'A'.repeat(500 * 1024);

    const req = new NextRequest('http://localhost:3000/api/v1/ingest/errors', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${TEST_INGESTION_KEY}`,
      },
      body: JSON.stringify({
        projectId: TEST_PROJECT_ID,
        type: 'ChaosMemoryError',
        message: 'Giant memory flood exception',
        stack: giantPayload,
        service: 'stress-tester',
      }),
    });

    const res = await ingestErrorsPOST(req);
    assert.equal(res.status, 200, 'Sentinel must ingest or absorb large payload gracefully');
    const json = await res.json();
    assert.equal(json.success, true);
    assert.ok(json.data?.errorId, 'Error ID must be generated');
  });
});
