import { NextRequest, NextResponse } from 'next/server';

const MAX_JSON_BODY_BYTES = 1_048_576;

function getAllowedOrigins(): string[] {
  const configuredOrigins = (process.env.CORS_ALLOWED_ORIGINS || '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  if (configuredOrigins.length > 0) {
    return configuredOrigins;
  }

  if (process.env.NODE_ENV !== 'production') {
    return ['http://localhost:3000', 'http://localhost:2900', 'https://sentinel.company.internal'];
  }

  return [process.env.NEXT_PUBLIC_APP_URL, process.env.SENTINEL_DASHBOARD_URL].filter(
    (origin): origin is string => Boolean(origin)
  );
}

export function getCorsHeaders(req: NextRequest): Record<string, string> {
  const origin = req.headers.get('origin');
  const allowedOrigins = getAllowedOrigins();
  const allowsAnyOrigin = allowedOrigins.includes('*') && process.env.NODE_ENV !== 'production';
  const isAllowed = Boolean(origin && (allowsAnyOrigin || allowedOrigins.includes(origin)));

  const headers: Record<string, string> = {
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers':
      'Content-Type, Authorization, x-api-key, X-Requested-With, x-sentinel-key, x-sentinel-project-id',
    'Access-Control-Max-Age': '600',
    Vary: 'Origin',
  };

  if (!origin || allowsAnyOrigin) {
    headers['Access-Control-Allow-Origin'] = '*';
  } else if (isAllowed && origin) {
    headers['Access-Control-Allow-Origin'] = origin;
    headers['Access-Control-Allow-Credentials'] = 'true';
  }

  return headers;
}

export const corsHeaders = getCorsHeaders;

export function handleCorsPreflight(req: NextRequest) {
  return new NextResponse(null, {
    status: 204,
    headers: getCorsHeaders(req),
  });
}

// Count bytes before decoding so an oversized streamed body is never accumulated in memory.
async function readBoundedJsonText(
  body: ReadableStream<Uint8Array> | null
): Promise<string | null> {
  if (!body) return '';
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let total = 0;
  let text = '';
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) return text + decoder.decode();
      total += value.byteLength;
      if (total > MAX_JSON_BODY_BYTES) {
        // A hostile or stalled upstream cancellation must not delay the response.
        void reader.cancel().catch(() => {});
        return null;
      }
      text += decoder.decode(value, { stream: true });
    }
  } finally {
    reader.releaseLock();
  }
}

/**
 * Defensive JSON Request Parser
 * Bounds streamed bytes even when Content-Length is missing or misleading.
 * Preserves empty-payload handling and maps malformed/locked streams to a safe error.
 */
export async function parseJsonRequest<T = any>(
  req: NextRequest
): Promise<{ ok: true; data: T } | { ok: false; error: string }> {
  try {
    const contentLength = Number(req.headers.get('content-length') || 0);
    if (Number.isFinite(contentLength) && contentLength > MAX_JSON_BODY_BYTES) {
      return { ok: false, error: 'JSON payload exceeds the 1 MB request limit' };
    }

    if (req.bodyUsed) {
      return { ok: false, error: 'Malformed or unparseable JSON payload' };
    }
    const text = await readBoundedJsonText(req.body);
    if (text === null) {
      return { ok: false, error: 'JSON payload exceeds the 1 MB request limit' };
    }
    if (!text || !text.trim()) {
      return { ok: true, data: {} as T };
    }
    const data = JSON.parse(text);
    return { ok: true, data };
  } catch (_e) {
    return { ok: false, error: 'Malformed or unparseable JSON payload' };
  }
}
