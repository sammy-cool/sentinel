import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NextRequest } from 'next/server';
import { parseJsonRequest } from '../src/lib/cors';
import { POST as ingestBatch } from '../src/app/api/v1/ingest/batch/route';
import { serverStore } from '../src/lib/serverStore';

const url = 'http://localhost/api/v1/ingest/batch';
const encoder = new TextEncoder();
const limit = 1_048_576;
const excessive = 'JSON payload exceeds the 1 MB request limit';

function request(body: ReadableStream<Uint8Array>, headers: Record<string, string> = {}) {
  return new NextRequest(url, { method: 'POST', body, headers, duplex: 'half' });
}

function streamChunks(chunks: Uint8Array[]) {
  return new ReadableStream<Uint8Array>({
    pull(controller) {
      const chunk = chunks.shift();
      if (chunk) controller.enqueue(chunk);
      else controller.close();
    },
  });
}

test('JSON stream parser accepts the exact byte limit and UTF-8 split between chunks', async () => {
  const exact = encoder.encode(JSON.stringify({ text: 'x'.repeat(limit - 11) }));
  assert.equal(exact.byteLength, limit);
  const accepted = await parseJsonRequest(
    request(streamChunks([exact.slice(0, 400_000), exact.slice(400_000)]))
  );
  assert.equal(accepted.ok, true);
  if (accepted.ok) assert.equal(accepted.data.text.length, limit - 11);

  const utf8 = encoder.encode('{"text":"🙂"}');
  assert.deepEqual(
    await parseJsonRequest(request(streamChunks([utf8.slice(0, 11), utf8.slice(11)]))),
    {
      ok: true,
      data: { text: '🙂' },
    }
  );
});

test('Unbounded chunked body is cancelled once the byte limit is crossed without waiting for EOF', async () => {
  let pulls = 0;
  let cancelled = false;
  const body = new ReadableStream<Uint8Array>({
    pull(controller) {
      pulls++;
      controller.enqueue(new Uint8Array(limit / 2).fill(32));
      // Guard the test against an implementation that incorrectly reads until EOF.
      if (pulls === 6) controller.close();
    },
    cancel() {
      cancelled = true;
    },
  });
  assert.deepEqual(await parseJsonRequest(request(body)), { ok: false, error: excessive });
  assert.ok(pulls < 6);
  assert.equal(cancelled, true);
});

test('Ingestion rejects an oversized streamed request even with a false Content-Length', async (t) => {
  const authorize = t.mock.method(serverStore, 'resolveProjectByKey', async () => null);
  const write = t.mock.method(serverStore, 'ingestLog', async () => {});
  const body = streamChunks([new Uint8Array(limit).fill(32), new Uint8Array([32])]);
  const response = await ingestBatch(request(body, { 'content-length': '2' }));
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), { success: false, error: excessive });
  assert.equal(authorize.mock.callCount(), 0);
  assert.equal(write.mock.callCount(), 0);
});

test('Previously consumed request bodies cannot be parsed again as empty JSON', async () => {
  const original = request(streamChunks([encoder.encode('{"x":1}')]));
  assert.deepEqual(await parseJsonRequest(original), { ok: true, data: { x: 1 } });
  assert.equal(original.bodyUsed, true);
  assert.deepEqual(await parseJsonRequest(original), {
    ok: false,
    error: 'Malformed or unparseable JSON payload',
  });
});
