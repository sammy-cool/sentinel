import { NextRequest, NextResponse } from 'next/server';
import { getCorsHeaders, handleCorsPreflight, parseJsonRequest } from '@/lib/cors';

export const dynamic = 'force-dynamic';

export async function OPTIONS(req: NextRequest) {
  return handleCorsPreflight(req);
}

export async function POST(req: NextRequest) {
  const corsHeaders = getCorsHeaders(req);
  try {
    const parsed = await parseJsonRequest<{ url?: string }>(req);
    if (!parsed.ok) {
      return NextResponse.json(
        { success: false, error: parsed.error },
        { status: 400, headers: corsHeaders }
      );
    }
    const { url } = parsed.data;

    if (!url || !url.startsWith('http')) {
      return NextResponse.json(
        { success: false, error: 'A valid http/https URL is required' },
        { status: 400, headers: corsHeaders }
      );
    }

    const startTime = performance.now();
    let status = 0;
    let ok = false;
    let headers: Record<string, string> = {};

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 10000);

      const res = await fetch(url, {
        method: 'GET',
        signal: controller.signal,
        headers: {
          'User-Agent': 'Sentinel-Synthetic-Probe/2.4 (+https://sentinel-observability.com)',
        },
      });
      clearTimeout(timeoutId);

      status = res.status;
      ok = res.ok;
      res.headers.forEach((val, key) => {
        if (
          ['content-type', 'content-length', 'server', 'x-powered-by'].includes(key.toLowerCase())
        ) {
          headers[key] = val;
        }
      });
    } catch (e: any) {
      const durationMs = Math.round(performance.now() - startTime);
      return NextResponse.json(
        {
          success: true,
          data: {
            url,
            status: 'down',
            httpStatus: 0,
            latencyMs: durationMs,
            error: e.message || 'Connection refused or timed out',
            checkedAt: new Date().toISOString(),
          },
        },
        { headers: corsHeaders }
      );
    }

    const durationMs = Math.round(performance.now() - startTime);

    return NextResponse.json(
      {
        success: true,
        data: {
          url,
          status: ok ? 'up' : status >= 500 ? 'down' : 'degraded',
          httpStatus: status,
          latencyMs: durationMs,
          headers,
          checkedAt: new Date().toISOString(),
        },
      },
      { headers: corsHeaders }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || 'Probe execution failure' },
      { status: 500, headers: corsHeaders }
    );
  }
}
