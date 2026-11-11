'use client';

import React, { useState } from 'react';
import { useTelemetry } from '@/lib/telemetryContext';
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
} from 'lucide-react';

export function AlertsView() {
  const { alertRules, toggleAlertRule, addToast } = useTelemetry();
  const [testingChannel, setTestingChannel] = useState(false);

  const handleTestAlert = () => {
    setTestingChannel(true);
    setTimeout(() => {
      setTestingChannel(false);
      addToast({
        type: 'success',
        title: 'Test Notification Delivered',
        message: 'Payload verified across Slack (#alerts-prod) and Webhook endpoints.',
      });
    }, 800);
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
          <button
            onClick={handleTestAlert}
            disabled={testingChannel}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-white text-ink-700 text-xs font-medium hover:bg-paper-100 transition-colors shadow-2xs"
          >
            <Send className="w-3.5 h-3.5 text-forest-700" />
            <span>{testingChannel ? 'Dispatching...' : 'Test Notification Channels'}</span>
          </button>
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
                      onClick={() => toggleAlertRule(rule.id)}
                      className={`px-3 py-1 rounded-full text-xs font-semibold transition-colors ${
                        rule.enabled
                          ? 'bg-forest-100 text-forest-800 hover:bg-forest-200'
                          : 'bg-paper-200 text-ink-500 hover:bg-paper-300'
                      }`}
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
    </div>
  );
}
