import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  countOtlpRecords,
  MAX_INGEST_RECORDS,
  validIngestionRecord,
} from '../src/lib/ingestionLimits';

test('OTLP record cap counts across resources and scopes, including the exact boundary', () => {
  const records = (count: number) => Array.from({ length: count }, () => ({}));
  const resource = (counts: number[]) => ({
    scopeLogs: counts.map((count) => ({ logRecords: records(count) })),
  });
  assert.equal(
    countOtlpRecords([resource([100, 100]), resource([50])], 'scopeLogs', 'logRecords'),
    MAX_INGEST_RECORDS
  );
  assert.equal(
    countOtlpRecords([resource([100, 100]), resource([51])], 'scopeLogs', 'logRecords'),
    MAX_INGEST_RECORDS + 1
  );
  assert.equal(
    countOtlpRecords([resource([MAX_INGEST_RECORDS + 1])], 'scopeLogs', 'logRecords'),
    MAX_INGEST_RECORDS + 1
  );
  assert.equal(countOtlpRecords([{}, { scopeLogs: [{}] }], 'scopeLogs', 'logRecords'), 0);
});

test('OTLP nested malformed record containers are rejected before processing', () => {
  for (const malformed of [
    {},
    [null],
    [{ scopeLogs: {} }],
    [{ scopeLogs: [null] }],
    [{ scopeLogs: [{ logRecords: {} }] }],
    [{ scopeLogs: [{ logRecords: [{}, null] }] }],
  ]) {
    assert.equal(countOtlpRecords(malformed, 'scopeLogs', 'logRecords'), -1);
  }
});

test('native record validation preserves optional typed fields and rejects non-finite input', () => {
  assert.equal(
    validIngestionRecord({
      projectId: 'local-project',
      message: 'record',
      durationMs: '17.5',
      value: 0,
      parentId: null,
      tags: { region: 'local' },
      attributes: {},
    }),
    true
  );
  for (const malformed of [
    null,
    [],
    { message: 123 },
    { durationMs: Infinity },
    { startOffsetMs: 'not a number' },
    { line: {} },
    { attributes: [] },
    { tags: 'unstructured' },
  ]) {
    assert.equal(validIngestionRecord(malformed), false);
  }
});
