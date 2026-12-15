import { publicOrigin } from '@/config/publicSite';
import { requireOperator } from '@/lib/operator';
import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { dispatchWebhookAlert, WebhookAlertPayload } from '@/lib/webhookDispatcher';
import { getCorsHeaders, handleCorsPreflight, parseJsonRequest } from '@/lib/cors';

export const dynamic = 'force-dynamic';

export async function OPTIONS(req: NextRequest) {
  return handleCorsPreflight(req);
}

export async function POST(req: NextRequest) {
  const denied = requireOperator(req);
  if (denied) return denied;
  const corsHeaders = getCorsHeaders(req);
  try {
    const parsed = await parseJsonRequest<Record<string, any>>(req);
    if (!parsed.ok) {
      return NextResponse.json(
        { success: false, error: parsed.error },
        { status: 400, headers: corsHeaders }
      );
    }
    const body = parsed.data;
    const {
      webhookUrl,
      severity = 'warning',
      title,
      message,
      service = 'api-gateway',
      project = 'Core API Gateway',
    } = body;

    if (!webhookUrl) {
      return NextResponse.json(
        { success: false, error: 'Missing required field: webhookUrl' },
        { status: 400, headers: corsHeaders }
      );
    }

    const payload: WebhookAlertPayload = {
      incidentId: `INC-${crypto.randomInt(1000, 10000)}`,
      incidentTitle: title || 'Simulated Test Alert from Sentinel',
      severity,
      service,
      project,
      timestamp: new Date().toISOString(),
      summary:
        message ||
        'This is a live test notification dispatched from Sentinel Observability Platform.',
      dashboardUrl: publicOrigin() + '/dashboard',
    };

    const result = await dispatchWebhookAlert(webhookUrl, payload);

    return NextResponse.json(
      {
        success: result.success,
        data: {
          payload,
          status: result.status,
          error: result.error,
        },
      },
      { status: result.success ? 200 : 400, headers: corsHeaders }
    );
  } catch {
    return NextResponse.json(
      { success: false, error: 'Internal Alert Dispatch Error' },
      { status: 500, headers: corsHeaders }
    );
  }
}
