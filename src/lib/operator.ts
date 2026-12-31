import { timingSafeEqual } from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';

export function isOperator(req: NextRequest): boolean {
  const password = process.env.SENTINEL_OPERATOR_PASSWORD;
  if (!password || password.trim().length < 32) return false;
  const supplied = Buffer.from(req.headers.get('authorization') ?? '');
  const expected = Buffer.from('Basic ' + Buffer.from('operator:' + password).toString('base64'));
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}

export function requireOperator(req: NextRequest) {
  const headers = { 'Cache-Control': 'private, no-store' };
  if (!isOperator(req)) {
    if ((process.env.SENTINEL_OPERATOR_PASSWORD?.trim().length ?? 0) < 32) {
      return NextResponse.json(
        { error: 'Operator access is not configured.' },
        { status: 503, headers }
      );
    }
    return NextResponse.json(
      { error: 'Operator authentication required.' },
      {
        status: 401,
        headers: { ...headers, 'WWW-Authenticate': 'Basic realm="Sentinel", charset="UTF-8"' },
      }
    );
  }
  // Browser credentials can be sent automatically, including on cross-site requests.
  const site = req.headers.get('sec-fetch-site');
  const origin = req.headers.get('origin');
  const host = req.headers.get('host') ?? req.nextUrl.host;
  if (
    (site && site !== 'same-origin' && site !== 'none') ||
    (origin && origin !== 'https://' + host && origin !== req.nextUrl.protocol + '//' + host)
  ) {
    return NextResponse.json(
      { error: 'Cross-origin console request denied.' },
      { status: 403, headers }
    );
  }
  return null;
}

// The shared credential identifies an operator capability, never an individual account.
export const sharedOperatorActor = {
  name: 'Shared operator',
  email: '',
  role: 'Operator',
} as const;
