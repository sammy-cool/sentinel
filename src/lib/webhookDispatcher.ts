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

export async function dispatchWebhookAlert(
  webhookUrl: string,
  alert: WebhookAlertPayload
): Promise<{ success: boolean; status?: number; error?: string }> {
  try {
    if (!webhookUrl || !webhookUrl.startsWith('http')) {
      return { success: false, error: 'Invalid webhook URL' };
    }

    const isDiscord = webhookUrl.includes('discord.com');
    const isSlack = webhookUrl.includes('slack.com');

    let body: any;

    if (isDiscord) {
      // Discord Rich Embed
      const color =
        alert.severity === 'critical'
          ? 0xdf5626
          : alert.severity === 'warning'
            ? 0xf4a783
            : 0x1b5637;

      body = {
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
    } else if (isSlack) {
      // Slack Incoming Webhook Block Kit
      body = {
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
    } else {
      // Standard Generic Webhook JSON Payload
      body = {
        event: 'sentinel.alert.triggered',
        alert,
      };
    }

    const res = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

    if (res.ok) {
      return { success: true, status: res.status };
    } else {
      const errText = await res.text();
      return { success: false, status: res.status, error: errText || 'Failed to dispatch webhook' };
    }
  } catch (error: any) {
    return { success: false, error: error.message || 'Webhook network dispatch exception' };
  }
}
