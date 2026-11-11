import { NextRequest, NextResponse } from 'next/server';
import { serverStore } from '@/lib/serverStore';

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const limit = parseInt(searchParams.get('limit') || '50', 10);

  return NextResponse.json(
    {
      success: true,
      data: {
        logs: serverStore.logs.slice(0, limit),
        errors: serverStore.errors,
        webVitals: serverStore.webVitals,
        totalEvents: serverStore.recentEventCount,
      },
    },
    {
      headers: {
        'Cache-Control': 'no-store, max-age=0',
        'Access-Control-Allow-Origin': '*',
      },
    }
  );
}
