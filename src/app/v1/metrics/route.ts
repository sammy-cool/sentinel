import { NextRequest, NextResponse } from 'next/server';
import { corsHeaders, handleCorsPreflight } from '@/lib/cors';

export const dynamic = 'force-dynamic';

export async function OPTIONS(request: NextRequest) {
  return handleCorsPreflight(request);
}

export async function POST(request: NextRequest) {
  const originHeaders = corsHeaders(request);
  try {
    const body = await request.json();
    const count = (body.resourceMetrics || []).length;
    return NextResponse.json(
      {
        partialSuccess: {},
        ingestedMetrics: count,
      },
      { headers: originHeaders }
    );
  } catch (error: any) {
    return NextResponse.json(
      { error: 'Failed to process OTLP metrics', details: error.message },
      { status: 400, headers: originHeaders }
    );
  }
}
