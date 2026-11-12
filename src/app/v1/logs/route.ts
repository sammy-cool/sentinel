import { NextRequest, NextResponse } from 'next/server';
import { serverStore } from '@/lib/serverStore';
import { corsHeaders, handleCorsPreflight } from '@/lib/cors';

export const dynamic = 'force-dynamic';

export async function OPTIONS(request: NextRequest) {
  return handleCorsPreflight(request);
}

function parseOtlpAttributes(attrs: any[] = []): Record<string, any> {
  const result: Record<string, any> = {};
  for (const attr of attrs) {
    if (!attr || !attr.key) continue;
    const v = attr.value;
    if (v === undefined || v === null) continue;
    if (typeof v === 'object') {
      result[attr.key] = v.stringValue ?? v.intValue ?? v.boolValue ?? v.doubleValue ?? v;
    } else {
      result[attr.key] = v;
    }
  }
  return result;
}

export async function POST(request: NextRequest) {
  const originHeaders = corsHeaders(request);
  try {
    const body = await request.json();
    let totalIngested = 0;

    const resourceLogs = body.resourceLogs || [];
    for (const rl of resourceLogs) {
      const resourceAttrs = parseOtlpAttributes(rl.resource?.attributes);
      const serviceName = resourceAttrs['service.name'] || 'otlp-service';

      for (const sl of rl.scopeLogs || []) {
        for (const record of sl.logRecords || []) {
          const recordAttrs = parseOtlpAttributes(record.attributes);
          let message = '';
          if (typeof record.body === 'string') {
            message = record.body;
          } else if (record.body?.stringValue) {
            message = record.body.stringValue;
          } else {
            message = JSON.stringify(record.body || {});
          }

          let severity = 'INFO';
          const sevText = (record.severityText || '').toUpperCase();
          if (sevText.includes('ERR') || sevText.includes('FATAL') || record.severityNumber >= 17) {
            severity = 'ERROR';
          } else if (sevText.includes('WARN') || record.severityNumber >= 13) {
            severity = 'WARN';
          } else if (sevText.includes('DEBUG') || record.severityNumber <= 8) {
            severity = 'DEBUG';
          }

          serverStore.ingestLog({
            projectId: recordAttrs['sentinel.project_id'] || 'proj-1',
            level: severity as any,
            service: serviceName,
            message: message || `OTLP ${severity} log entry`,
            traceId: record.traceId || undefined,
            spanId: record.spanId || undefined,
            attributes: { ...resourceAttrs, ...recordAttrs },
          });
          totalIngested++;
        }
      }
    }

    return NextResponse.json(
      {
        partialSuccess: {},
        ingestedLogs: totalIngested,
      },
      { headers: originHeaders }
    );
  } catch (error: any) {
    return NextResponse.json(
      { error: 'Failed to process OTLP logs', details: error.message },
      { status: 400, headers: originHeaders }
    );
  }
}
