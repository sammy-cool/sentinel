import { NextRequest, NextResponse } from 'next/server';

export function getCorsHeaders(req: NextRequest): Record<string, string> {
  const origin = req.headers.get('origin') || '*';
  const headers: Record<string, string> = {
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, x-api-key, X-Requested-With',
  };

  if (origin !== '*') {
    headers['Access-Control-Allow-Origin'] = origin;
    headers['Access-Control-Allow-Credentials'] = 'true';
  } else {
    headers['Access-Control-Allow-Origin'] = '*';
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

/**
 * Defensive JSON Request Parser
 * Safely reads the request body stream exactly once, handles empty payloads,
 * and intercepts syntax errors to prevent unhandled 500 stream lock crashes.
 */
export async function parseJsonRequest<T = any>(
  req: NextRequest
): Promise<{ ok: true; data: T } | { ok: false; error: string }> {
  try {
    const text = await req.text();
    if (!text || !text.trim()) {
      return { ok: true, data: {} as T };
    }
    const data = JSON.parse(text);
    return { ok: true, data };
  } catch (_e) {
    return { ok: false, error: 'Malformed or unparseable JSON payload' };
  }
}
