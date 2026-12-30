import assert from 'node:assert/strict';
import { test } from 'node:test';
import { promises as dns } from 'node:dns';
import { EventEmitter } from 'node:events';
import https from 'node:https';
import { checkedLookup, requestOutboundHttpStatus } from '../src/lib/outboundHttp';
import { dispatchWebhookAlert } from '../src/lib/webhookDispatcher';
import { parseOutboundHttpUrl } from '../src/lib/outboundUrlPolicy';

const strict = { SENTINEL_ALLOW_PRIVATE_PROBES: 'false' };
test('Strict outbound URL checks reject special non-global literals', () => {
  assert.equal(parseOutboundHttpUrl('https://8.8.8.8/', strict).hostname, '8.8.8.8');
  assert.equal(
    parseOutboundHttpUrl('https://[2606:4700::1111]/', strict).hostname,
    '[2606:4700::1111]'
  );
  for (const host of [
    '100.64.0.1',
    '[::ffff:127.0.0.1]',
    '[fe80::1]',
    '[ff02::1]',
    '[2001:db8::1]',
  ]) {
    assert.throws(() => parseOutboundHttpUrl(`https://${host}/`, strict), /Private network/);
  }
});

test('Checked lookup delivers exactly verified DNS addresses or rejects mixed answers', async (t) => {
  const lookup = t.mock.method(dns, 'lookup', async () => [{ address: '8.8.8.8', family: 4 }]);
  const perform = () =>
    new Promise((resolve, reject) =>
      checkedLookup('example.com', { all: true }, (err, addresses) =>
        err ? reject(err) : resolve(addresses)
      )
    );
  assert.deepEqual(await perform(), [{ address: '8.8.8.8', family: 4 }]);
  assert.equal(lookup.mock.callCount(), 1);
  lookup.mock.mockImplementation(async () => [
    { address: '8.8.8.8', family: 4 },
    { address: '127.0.0.1', family: 4 },
  ]);
  await assert.rejects(perform(), /resolved safely/);
});

test('Strict status request keeps hostname, verified lookup, no pooled socket and cancels response', async (t) => {
  const before = process.env.SENTINEL_ALLOW_PRIVATE_PROBES;
  process.env.SENTINEL_ALLOW_PRIVATE_PROBES = 'false';
  let cancelled = false;
  t.mock.method(https, 'request', (url: URL, options: any, callback: (response: any) => void) => {
    assert.equal(url.hostname, 'example.com');
    assert.equal(options.agent, false);
    assert.equal(options.lookup, checkedLookup);
    assert.ok(options.signal instanceof AbortSignal);
    const fake = Object.assign(new EventEmitter(), {
      end() {
        callback({
          statusCode: 302,
          headers: { location: 'https://example.com/next' },
          destroy() {
            cancelled = true;
          },
        });
      },
    });
    return fake;
  });
  try {
    await assert.rejects(
      requestOutboundHttpStatus('https://example.com/initial', {
        signal: AbortSignal.timeout(1000),
      }),
      /redirect refused/
    );
    assert.equal(cancelled, true);
  } finally {
    if (before === undefined) delete process.env.SENTINEL_ALLOW_PRIVATE_PROBES;
    else process.env.SENTINEL_ALLOW_PRIVATE_PROBES = before;
  }
});

test('Webhook production path uses checked native connection and preserves successful status', async (t) => {
  const before = process.env.SENTINEL_ALLOW_PRIVATE_PROBES;
  process.env.SENTINEL_ALLOW_PRIVATE_PROBES = 'false';
  let body = '';
  t.mock.method(https, 'request', (url: URL, options: any, callback: (response: any) => void) => {
    assert.equal(url.hostname, 'example.com');
    assert.equal(options.lookup, checkedLookup);
    assert.equal(options.method, 'POST');
    return Object.assign(new EventEmitter(), {
      end(payload: string) {
        body = payload;
        callback({ statusCode: 204, headers: {}, destroy() {} });
      },
    });
  });
  try {
    const result = await dispatchWebhookAlert('https://example.com/fixture', {
      incidentId: 'fixture',
      incidentTitle: 'Fixture',
      severity: 'info',
      service: 'fixture',
      project: 'fixture',
      timestamp: new Date().toISOString(),
      summary: 'Fixture',
      dashboardUrl: 'https://example.com/dashboard',
    });
    assert.deepEqual(result, { success: true, status: 204 });
    assert.equal(JSON.parse(body).alert.incidentId, 'fixture');
  } finally {
    if (before === undefined) delete process.env.SENTINEL_ALLOW_PRIVATE_PROBES;
    else process.env.SENTINEL_ALLOW_PRIVATE_PROBES = before;
  }
});

test('Explicit private opt-in still rejects redirects, carries deadline signal and never reads body', async (t) => {
  const before = process.env.SENTINEL_ALLOW_PRIVATE_PROBES;
  process.env.SENTINEL_ALLOW_PRIVATE_PROBES = 'true';
  let cancelled = false;
  const signal = AbortSignal.timeout(1000);
  t.mock.method(globalThis, 'fetch', async (_url: unknown, options: RequestInit) => {
    assert.equal(options.redirect, 'error');
    assert.equal(options.signal, signal);
    return new Response(
      new ReadableStream({
        cancel() {
          cancelled = true;
        },
      }),
      { status: 200 }
    );
  });
  try {
    assert.equal((await requestOutboundHttpStatus('http://127.0.0.1/', { signal })).status, 200);
    assert.equal(cancelled, true);
  } finally {
    if (before === undefined) delete process.env.SENTINEL_ALLOW_PRIVATE_PROBES;
    else process.env.SENTINEL_ALLOW_PRIVATE_PROBES = before;
  }
});
