import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';
import { requireOperator } from '../src/lib/operator';
import { proxy } from '../src/proxy';
import { GET } from '../src/app/api/v1/projects/route';

test('Console and API enforce operator access independently', async () => {
  const url = 'https://sentinel.example/dashboard';
  const password = process.env.SENTINEL_OPERATOR_PASSWORD;
  const authorization = 'Basic ' + Buffer.from('operator:' + password).toString('base64');
  const request = (headers: Record<string, string> = {}) => new NextRequest(url, { headers });
  assert.equal(proxy(request()).status, 401);
  assert.equal((await GET(request())).status, 401);
  assert.equal(proxy(request({ authorization })).status, 200);
  assert.equal(
    requireOperator(request({ authorization, origin: 'https://sentinel.example' })),
    null
  );
  assert.equal(
    requireOperator(request({ authorization, origin: 'https://other.example' }))?.status,
    403
  );
  assert.equal(
    requireOperator(request({ authorization, 'sec-fetch-site': 'cross-site' }))?.status,
    403
  );
  assert.equal(requireOperator(request({ authorization: 'Basic invalid' }))?.status, 401);
  try {
    delete process.env.SENTINEL_OPERATOR_PASSWORD;
    assert.equal(requireOperator(request())?.status, 503);
  } finally {
    if (password) process.env.SENTINEL_OPERATOR_PASSWORD = password;
  }
});

test('Public readiness shares diagnostics only with same-origin operators', async () => {
  const { GET: health } = await import('../src/app/api/v1/health/route');
  const url = 'https://sentinel.example/api/v1/health';
  const authorization =
    'Basic ' + Buffer.from('operator:' + process.env.SENTINEL_OPERATOR_PASSWORD).toString('base64');
  const check = (headers: Record<string, string>) =>
    health(new NextRequest(url, { headers: { authorization, ...headers } }));
  const crossOrigin: Record<string, string>[] = [
    { origin: 'https://other.example' },
    { 'sec-fetch-site': 'cross-site' },
  ];
  for (const headers of crossOrigin) {
    const response = await check(headers);
    assert.equal(response.status, 200);
    assert.deepEqual(Object.keys(await response.json()).sort(), ['status', 'timestamp']);
  }
  const sameOrigin = await check({
    origin: 'https://sentinel.example',
    'sec-fetch-site': 'same-origin',
  });
  assert.equal(sameOrigin.status, 200);
  assert.equal((await sameOrigin.json()).database.status, 'connected');
});
