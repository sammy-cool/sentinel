'use client';

import React, { useState, useEffect } from 'react';
import { useTelemetry } from '@/lib/telemetryContext';
import { hasPermission } from '@/lib/rbac';
import {
  Radio,
  Bell,
  Users,
  Plus,
  CheckCircle2,
  AlertTriangle,
  Send,
  Mail,
  Webhook,
  Clock,
  Sparkles,
  X,
  ExternalLink,
} from 'lucide-react';

export function AlertsView() {
  const { alertRules, currentUser, toggleAlertRule, addToast } = useTelemetry();
  const canManageAlerts = hasPermission(currentUser.role, 'alert:manage');
  const [webhookModalOpen, setWebhookModalOpen] = useState(false);
  const [webhookUrl, setWebhookUrl] = useState('');
  const [webhookSeverity, setWebhookSeverity] = useState<'critical' | 'warning' | 'info'>('critical');
  const [customMsg, setCustomMsg] = useState('High API Error Rate exceeded 2.0% threshold in payment-service.');
  const [dispatching, setDispatching] = useState(false);
  const [dispatchResult, setDispatchResult] = useState<{ success: boolean; status?: number; error?: string } | null>(null);

  // Lock scroll and handle Escape key for webhook modal
  useEffect(() => {
    if (!webhookModalOpen) return;
    const orig = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setWebhookModalOpen(false);
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      document.body.style.overflow = orig;
      window.removeEventListener('keydown', handleKey);
    };
  }, [webhookModalOpen]);

  const handleDispatchLiveWebhook = async () => {
    if (!webhookUrl.trim()) return;
    setDispatching(true);
    setDispatchResult(null);

    try {
      const res = await fetch('/api/v1/alerts/test-webhook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          webhookUrl: webhookUrl.trim(),
          severity: webhookSeverity,
          title: '🚨 Sentinel Alert: High API Error Rate',
          message: customMsg,
          service: 'payment-service',
          project: 'Core API Gateway',
        }),
      });

      const json = await res.json();
      setDispatching(false);
      setDispatchResult(json);

      if (json.success) {
        addToast({
          type: 'success',
          title: 'Webhook Delivered Successfully',
          message: `Dispatched to endpoint with HTTP status ${json.data?.status || 200}`,
        });
      } else {
        addToast({
          type: 'error',
          title: 'Webhook Delivery Failed',
          message: json.error || 'Server rejected payload',
        });
      }
    } catch (e: any) {
      setDispatching(false);
      setDispatchResult({ success: false, error: e.message });
      addToast({
        type: 'error',
        title: 'Network Error',
        message: e.message,
      });
    }
  };

  return (
    <div className="space-y-6 animate-fadeIn pb-12">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-border">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-forest-700">
            <Radio className="w-3.5 h-3.5" />
            <span>Escalation Policies & Notification Routing</span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl text-ink-900 font-bold mt-1">
            Alerts & On-Call Rotation
          </h1>
          <p className="text-xs sm:text-sm text-ink-600 mt-1 max-w-2xl leading-relaxed">
            Configure threshold and anomaly-based alert rules with deduplication, quiet hours, and multi-channel delivery.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {canManageAlerts ? (
            <button
              onClick={() => setWebhookModalOpen(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-white text-ink-700 text-xs font-medium hover:bg-paper-100 transition-colors shadow-2xs"
            >
              <Webhook className="w-3.5 h-3.5 text-forest-700" />
              <span>Configure Real Webhook (Discord / Slack)</span>
            </button>
          ) : (
            <span className="text-xs px-2.5 py-1 rounded-lg bg-paper-100 border border-border text-ink-500 font-medium">
              Role: {currentUser.role} (Read-only alerts)
            </span>
          )}
        </div>
      </div>

      {/* On-Call Banner */}
      <div className="p-4 bg-paper-100 rounded-xl border border-border flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-full bg-forest-800 text-white flex items-center justify-center font-bold text-xs">
            SL
          </div>
          <div>
            <div className="text-xs font-bold text-ink-900">
              Primary On-Call: Sarah Lin (SRE Team)
            </div>
            <div className="text-[11px] text-ink-500">
              Active Shift: 12:00 UTC — 20:00 UTC • Escalation timer: 15 mins to Devon Patel
            </div>
          </div>
        </div>
        <span className="text-xs font-mono font-semibold text-forest-800 bg-white border border-border px-2.5 py-1 rounded-lg">
          Escalation Tier 1 Active
        </span>
      </div>

      {/* Alert Rules Table */}
      <div className="p-5 bg-white rounded-xl border border-border shadow-soft">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="font-display text-base font-semibold text-ink-900">
              Configured Alert Rules
            </h3>
            <p className="text-xs text-ink-500">
              Evaluation intervals evaluate raw telemetry within bounded sliding windows.
            </p>
          </div>
          <span className="text-xs text-ink-400 font-mono">
            {alertRules.filter((r) => r.enabled).length} active of {alertRules.length} rules
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-paper-100 text-ink-500 font-semibold border-b border-border">
              <tr>
                <th className="py-2.5 px-3">Rule Name & Signal</th>
                <th className="py-2.5 px-3">Condition</th>
                <th className="py-2.5 px-3">Window Duration</th>
                <th className="py-2.5 px-3">Severity</th>
                <th className="py-2.5 px-3">Delivery Channels</th>
                <th className="py-2.5 px-3 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {alertRules.map((rule) => (
                <tr key={rule.id} className="hover:bg-paper-50 transition-colors">
                  <td className="py-3 px-3">
                    <div className="font-semibold text-ink-900">{rule.name}</div>
                    <div className="font-mono text-[11px] text-forest-800 mt-0.5">
                      {rule.signal}
                    </div>
                  </td>
                  <td className="py-3 px-3 font-mono text-ink-700">
                    {rule.condition} {rule.threshold}
                  </td>
                  <td className="py-3 px-3 font-mono text-ink-600">
                    {rule.duration}
                  </td>
                  <td className="py-3 px-3">
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded uppercase ${
                        rule.severity === 'critical'
                          ? 'bg-coral-100 text-coral-800'
                          : 'bg-sand-200 text-sand-500'
                      }`}
                    >
                      {rule.severity}
                    </span>
                  </td>
                  <td className="py-3 px-3">
                    <div className="flex items-center gap-1.5">
                      {rule.channels.map((ch, idx) => (
                        <span
                          key={idx}
                          className="text-[10px] uppercase font-mono px-1.5 py-0.5 rounded bg-paper-100 border border-border text-ink-700"
                        >
                          {ch}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="py-3 px-3 text-right">
                    <button
                      onClick={() => canManageAlerts && toggleAlertRule(rule.id)}
                      disabled={!canManageAlerts}
                      className={`px-3 py-1 rounded-full text-xs font-semibold transition-colors ${
                        !canManageAlerts
                          ? 'opacity-60 cursor-not-allowed bg-paper-100 text-ink-400'
                          : rule.enabled
                          ? 'bg-forest-100 text-forest-800 hover:bg-forest-200'
                          : 'bg-paper-200 text-ink-500 hover:bg-paper-300'
                      }`}
                      title={!canManageAlerts ? `Requires Responder, Admin, or Owner role` : undefined}
                    >
                      {rule.enabled ? 'Enabled' : 'Paused'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Real Webhook Dispatch Modal */}
      {webhookModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-ink-900/40 backdrop-blur-sm animate-fadeIn"
          role="dialog"
          aria-modal="true"
        >
          <div className="fixed inset-0" onClick={() => setWebhookModalOpen(false)} aria-hidden="true" />
          <div className="relative w-full max-w-lg max-h-[92vh] overflow-y-auto bg-white rounded-2xl shadow-2xl border border-border p-5 sm:p-6 z-10 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-border">
              <div className="flex items-center gap-2">
                <Webhook className="w-5 h-5 text-forest-700" />
                <h3 className="font-display text-lg font-bold text-ink-900">
                  Real Webhook Channel Dispatcher
                </h3>
              </div>
              <button
                onClick={() => setWebhookModalOpen(false)}
                className="p-1 rounded text-ink-400 hover:text-ink-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-ink-600 leading-relaxed">
              Paste a real Discord or Slack incoming webhook URL below. Sentinel will format and deliver a live incident alert payload directly into your channel.
            </p>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-ink-800 mb-1">
                  Target Webhook URL
                </label>
                <input
                  type="url"
                  placeholder="https://discord.com/api/webhooks/... or https://hooks.slack.com/services/..."
                  value={webhookUrl}
                  onChange={(e) => setWebhookUrl(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-border text-xs font-mono text-ink-900 focus:outline-none focus:ring-2 focus:ring-forest-600"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-ink-800 mb-1">
                    Alert Severity
                  </label>
                  <select
                    value={webhookSeverity}
                    onChange={(e) => setWebhookSeverity(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-lg border border-border bg-paper-50 text-xs text-ink-800"
                  >
                    <option value="critical">Critical (P1)</option>
                    <option value="warning">Warning (P2)</option>
                    <option value="info">Informational (P3)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-ink-800 mb-1">
                    Service Context
                  </label>
                  <input
                    type="text"
                    value="payment-service"
                    readOnly
                    className="w-full px-3 py-2 rounded-lg border border-border bg-paper-100 text-xs font-mono text-ink-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink-800 mb-1">
                  Alert Message
                </label>
                <input
                  type="text"
                  value={customMsg}
                  onChange={(e) => setCustomMsg(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-border text-xs text-ink-900"
                />
              </div>

              {dispatchResult && (
                <div
                  className={`p-3 rounded-lg border text-xs font-mono leading-relaxed ${
                    dispatchResult.success
                      ? 'bg-forest-50 border-forest-200 text-forest-800'
                      : 'bg-coral-50 border-coral-200 text-coral-800'
                  }`}
                >
                  {dispatchResult.success ? (
                    <div>✓ Webhook received HTTP {dispatchResult.status || 200} OK! Check your channel.</div>
                  ) : (
                    <div>✗ Dispatch failed: {dispatchResult.error}</div>
                  )}
                </div>
              )}
            </div>

            <div className="pt-3 border-t border-border flex justify-end gap-2">
              <button
                onClick={() => setWebhookModalOpen(false)}
                className="px-3 py-1.5 rounded-lg border border-border text-xs text-ink-600 hover:bg-paper-100"
              >
                Close
              </button>
              <button
                onClick={handleDispatchLiveWebhook}
                disabled={!webhookUrl.trim() || dispatching}
                className="px-4 py-2 bg-forest-800 hover:bg-forest-900 text-white text-xs font-semibold rounded-lg transition-colors flex items-center gap-1.5 disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{dispatching ? 'Sending...' : 'Send Live Test Alert'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
