import { requireOperator } from '@/lib/operator';
import { NextRequest, NextResponse } from 'next/server';
import { getCorsHeaders, handleCorsPreflight, parseJsonRequest } from '@/lib/cors';
import { parseOutboundHttpUrl } from '@/lib/outboundUrlPolicy';
import { OutboundDestinationError, requestOutboundHttpStatus } from '@/lib/outboundHttp';

export const dynamic = 'force-dynamic';

export async function OPTIONS(req: NextRequest) {
  return handleCorsPreflight(req);
}

export async function POST(req: NextRequest) {
  const denied = requireOperator(req);
  if (denied) return denied;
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

    if (!url) {
      return NextResponse.json(
        { success: false, error: 'A probe URL is required' },
        { status: 400, headers: corsHeaders }
      );
    }

    let targetUrl: URL;
    try {
      targetUrl = parseOutboundHttpUrl(url);
    } catch (error) {
      return NextResponse.json(
        {
          success: false,
          error: error instanceof Error ? error.message : 'Invalid probe destination',
        },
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
      let res: Pick<Response, 'status' | 'headers' | 'ok'>;
      try {
        res = await requestOutboundHttpStatus(targetUrl, {
          method: 'GET',
          signal: controller.signal,
          headers: {
            'User-Agent': 'Sentinel-Synthetic-Probe/2.4 (+https://sentinel-observability.com)',
          },
        });
      } finally {
        clearTimeout(timeoutId);
      }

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
      if (e instanceof OutboundDestinationError)
        return NextResponse.json(
          { success: false, error: e.message },
          { status: 400, headers: corsHeaders }
        );
      const durationMs = Math.round(performance.now() - startTime);
      return NextResponse.json(
        {
          success: true,
          data: {
            url,
            status: 'down',
            httpStatus: 0,
            latencyMs: durationMs,
            error: 'Connection refused or timed out',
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
  } catch {
    return NextResponse.json(
      { success: false, error: 'Probe execution failure' },
      { status: 500, headers: corsHeaders }
    );
  }
}
