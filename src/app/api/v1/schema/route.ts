import { requireOperator } from '@/lib/operator';
import { NextRequest, NextResponse } from 'next/server';
import { getCorsHeaders, handleCorsPreflight } from '@/lib/cors';
import fs from 'fs';
import path from 'path';

export const dynamic = 'force-dynamic';

export async function OPTIONS(req: NextRequest) {
  return handleCorsPreflight(req);
}

export async function GET(req: NextRequest) {
  const denied = requireOperator(req);
  if (denied) return denied;
  const cors = getCorsHeaders(req);
  try {
    const specPath = path.join(process.cwd(), 'public', 'openapi.json');
    const content = fs.readFileSync(specPath, 'utf-8');
    return new NextResponse(content, {
      status: 200,
      headers: {
        ...cors,
        'Content-Type': 'application/json',
      },
    });
  } catch {
    return NextResponse.json(
      { error: 'Failed to load OpenAPI schema' },
      { status: 500, headers: cors }
    );
  }
}
