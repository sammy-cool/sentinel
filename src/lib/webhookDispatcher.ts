import { parseOutboundHttpUrl } from './outboundUrlPolicy';
import { OutboundDestinationError, requestOutboundHttpStatus } from './outboundHttp';

export interface WebhookAlertPayload {
  incidentId: string;
  incidentTitle: string;
  severity: 'critical' | 'warning' | 'info';
  service: string;
  project: string;
  timestamp: string;
  summary: string;
  dashboardUrl: string;
}

function buildDiscordPayload(alert: WebhookAlertPayload): any {
  const color =
    alert.severity === 'critical' ? 0xdf5626 : alert.severity === 'warning' ? 0xf4a783 : 0x1b5637;

  return {
    username: 'Sentinel Observability',
    avatar_url: 'https://raw.githubusercontent.com/sentinel/assets/main/icon.png',
    embeds: [
      {
        title: `🚨 [${alert.severity.toUpperCase()}] ${alert.incidentTitle}`,
        description: alert.summary,
        url: alert.dashboardUrl,
        color,
        fields: [
          { name: 'Service', value: alert.service, inline: true },
          { name: 'Project', value: alert.project, inline: true },
          { name: 'Time (UTC)', value: alert.timestamp, inline: true },
        ],
        footer: {
          text: 'Sentinel • Full-Stack Application Observability',
        },
      },
    ],
  };
}

function buildSlackPayload(alert: WebhookAlertPayload): any {
  return {
    text: `🚨 *Sentinel Alert [${alert.severity.toUpperCase()}]:* ${alert.incidentTitle}`,
    blocks: [
      {
        type: 'header',
        text: {
          type: 'plain_text',
          text: `🚨 [${alert.severity.toUpperCase()}] ${alert.incidentTitle}`,
        },
      },
      {
        type: 'section',
        text: {
          type: 'mrkdwn',
          text: `*Project:* ${alert.project} | *Service:* ${alert.service}\n${alert.summary}`,
        },
      },
      {
        type: 'actions',
        elements: [
          {
            type: 'button',
            text: { type: 'plain_text', text: 'Open in Sentinel' },
            url: alert.dashboardUrl,
            style: alert.severity === 'critical' ? 'danger' : 'primary',
          },
        ],
      },
    ],
  };
}

function buildGenericPayload(alert: WebhookAlertPayload): any {
  return {
    event: 'sentinel.alert.triggered',
    alert,
  };
}

export async function dispatchWebhookAlert(
  webhookUrl: string,
  alert: WebhookAlertPayload
): Promise<{ success: boolean; status?: number; error?: string }> {
  try {
    let targetUrl: URL;
    try {
      targetUrl = parseOutboundHttpUrl(webhookUrl);
    } catch {
      return {
        success: false,
        error: 'Invalid webhook URL',
      };
    }

    const isDiscord = targetUrl.hostname.endsWith('discord.com');
    const isSlack = targetUrl.hostname.endsWith('slack.com');
    let body: any;

    if (isDiscord) {
      body = buildDiscordPayload(alert);
    } else if (isSlack) {
      body = buildSlackPayload(alert);
    } else {
      body = buildGenericPayload(alert);
    }

    const res = await requestOutboundHttpStatus(targetUrl, {
      method: 'POST',
      signal: AbortSignal.timeout(10_000),
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

    if (res.ok) {
      return { success: true, status: res.status };
    }
    return { success: false, status: res.status, error: 'Failed to dispatch webhook' };
  } catch (error: any) {
    return {
      success: false,
      error:
        error instanceof OutboundDestinationError
          ? 'Invalid webhook URL'
          : error.message || 'Webhook network dispatch exception',
    };
  }
}
