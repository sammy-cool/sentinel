// Shared cap for native and OTLP multi-record requests, in addition to the byte cap.
export const MAX_INGEST_RECORDS = 250;

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function optionalString(value: unknown) {
  return value == null || typeof value === 'string';
}

function optionalNumber(value: unknown) {
  return (
    value == null ||
    ((typeof value === 'number' || typeof value === 'string') && Number.isFinite(Number(value)))
  );
}

export function validIngestionRecord(value: unknown): value is Record<string, unknown> {
  if (!isRecord(value)) return false;
  const strings = [
    'id',
    'projectId',
    'type',
    'message',
    'stack',
    'file',
    'level',
    'service',
    'traceId',
    'spanId',
    'parentId',
    'name',
    'status',
    'environment',
    'rating',
    'route',
  ];
  const numbers = ['value', 'durationMs', 'startOffsetMs', 'line', 'col'];
  return (
    strings.every((field) => optionalString(value[field])) &&
    numbers.every((field) => optionalNumber(value[field])) &&
    ['attributes', 'tags'].every((field) => value[field] == null || isRecord(value[field]))
  );
}

// Count nested OTLP records before processing. Container/record shapes must be
// arrays/objects so a malformed late entry cannot fail after earlier writes.
function countScopes(scopes: unknown, recordKey: string): number {
  if (!Array.isArray(scopes)) return -1;
  let count = 0;
  for (const scope of scopes) {
    if (!isRecord(scope)) return -1;
    const records = scope[recordKey] ?? [];
    if (!Array.isArray(records) || !records.every(isRecord)) return -1;
    count += records.length;
    if (count > MAX_INGEST_RECORDS) return count;
  }
  return count;
}

export function countOtlpRecords(resources: unknown, scopeKey: string, recordKey: string): number {
  if (!Array.isArray(resources)) return -1;
  let count = 0;
  for (const resource of resources) {
    if (!isRecord(resource)) return -1;
    const nestedCount = countScopes(resource[scopeKey] ?? [], recordKey);
    if (nestedCount < 0) return -1;
    count += nestedCount;
    if (count > MAX_INGEST_RECORDS) return count;
  }
  return count;
}
