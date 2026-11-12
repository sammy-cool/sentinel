import { NextRequest, NextResponse } from 'next/server';
import { dispatchWebhookAlert, WebhookAlertPayload } from '@/lib/webhookDispatcher';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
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
        { status: 400 }
      );
    }

    const payload: WebhookAlertPayload = {
      incidentId: `INC-${Math.floor(Math.random() * 9000 + 1000)}`,
      incidentTitle: title || 'Simulated Test Alert from Sentinel',
      severity,
      service,
      project,
      timestamp: new Date().toISOString(),
      summary:
        message ||
        'This is a live test notification dispatched from Sentinel Observability Platform.',
      dashboardUrl: 'http://localhost:3000',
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
      { status: result.success ? 200 : 400 }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || 'Internal Alert Dispatch Error' },
      { status: 500 }
    );
  }
}
