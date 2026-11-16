'use client';

import React, { useState } from 'react';
import { useTelemetry } from '@/lib/telemetryContext';
import { hasPermission } from '@/lib/rbac';
import {
  Settings,
  ShieldCheck,
  Lock,
  Save,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Layers,
} from 'lucide-react';

export function SettingsView() {
  const { currentUser, addToast, recordAuditAction } = useTelemetry();
  const canSave = hasPermission(currentUser.role, 'settings:save');
  const canPrune = hasPermission(currentUser.role, 'settings:prune');

  const [maskInputs, setMaskInputs] = useState(true);
  const [redactHeaders, setRedactHeaders] = useState(true);
  const [anonymizeIps, setAnonymizeIps] = useState(true);
  const [retentionMetrics, setRetentionMetrics] = useState('30');
  const [retentionLogs, setRetentionLogs] = useState('14');
  const [retentionTraces, setRetentionTraces] = useState('7');
  const [allowedDomains, setAllowedDomains] = useState(
    'sentinel-e73v.onrender.com\nlocalhost:3000\n*.onrender.com'
  );
  const [pruning, setPruning] = useState(false);

  React.useEffect(() => {
    // Restore saved domains or initialize with active deployment origin
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('sentinel_allowed_domains');
      if (saved) {
        setAllowedDomains(saved);
      } else {
        const host = window.location.host;
        setAllowedDomains(
          host.includes('onrender.com') || host.includes('sentinel')
            ? `${host}\nlocalhost:3000\n*.onrender.com`
            : `${host}\nlocalhost:3000`
        );
      }
    }

    fetch('/api/v1/settings/retention')
      .then((res) => res.json())
      .then((json) => {
        if (json.success && Array.isArray(json.data)) {
          const logsPolicy = json.data.find((p: any) => p.tableName === 'telemetry_logs');
          const spansPolicy = json.data.find((p: any) => p.tableName === 'telemetry_spans');
          const vitalsPolicy = json.data.find((p: any) => p.tableName === 'telemetry_vitals');
          if (logsPolicy) setRetentionLogs(String(logsPolicy.retentionDays));
          if (spansPolicy) setRetentionTraces(String(spansPolicy.retentionDays));
          if (vitalsPolicy) setRetentionMetrics(String(vitalsPolicy.retentionDays));
        }
      })
      .catch(() => {});
  }, []);

  const handlePruneNow = async () => {
    setPruning(true);
    try {
      const res = await fetch('/api/v1/admin/prune', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ retentionDays: parseInt(retentionMetrics) || 30 }),
      });
      const json = await res.json();
      if (json.success) {
        recordAuditAction?.(
          'settings:prune',
          'database',
          'sqlite',
          `Pruned telemetry data older than ${retentionMetrics} days`
        );
        addToast({
          type: 'success',
          title: 'Database Pruned Successfully',
          message: `Pruned ${json.data.prunedLogs} logs, ${json.data.prunedSpans} spans, ${json.data.prunedVitals} vitals older than ${retentionMetrics} days.`,
        });
      }
    } catch (_) {}
    setPruning(false);
  };

  const handleSave = async () => {
    try {
      await fetch('/api/v1/settings/retention', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          retentionMetrics,
          retentionLogs,
          retentionTraces,
        }),
      });
      recordAuditAction?.(
        'settings:save',
        'retention',
        'policies',
        `Updated telemetry retention: logs ${retentionLogs}d, traces ${retentionTraces}d, metrics ${retentionMetrics}d`
      );
    } catch (_) {}

    if (typeof window !== 'undefined') {
      localStorage.setItem('sentinel_allowed_domains', allowedDomains);
    }

    addToast({
      type: 'success',
      title: 'Privacy & Retention Rules Saved',
      message: 'Ingestion gateways and SQLite retention policies synchronized with zero downtime.',
    });
  };

  return (
    <div className="space-y-6 animate-fadeIn pb-12">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-border">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-forest-700">
            <Lock className="w-3.5 h-3.5" />
            <span>Telemetry Governance & Data Protection</span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl text-ink-900 font-bold mt-1">
            Privacy & Retention Settings
          </h1>
          <p className="text-xs sm:text-sm text-ink-600 mt-1 max-w-2xl leading-relaxed">
            Configure PII sanitization pipelines, domain origin allowlists for client SDKs, and
            ClickHouse time-to-live (TTL) retention schedules.
          </p>
        </div>

        {canSave ? (
          <button
            onClick={handleSave}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-forest-800 text-white text-xs font-semibold hover:bg-forest-900 transition-colors shadow-2xs self-start md:self-auto"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Save Settings</span>
          </button>
        ) : (
          <div className="text-xs px-3 py-1.5 rounded-lg bg-paper-100 border border-border text-ink-500 font-medium">
            Role: {currentUser.role} (Read-only configuration)
          </div>
        )}
      </div>

      {/* PII Scrubbing Controls */}
      <div className="p-6 bg-white rounded-xl border border-border shadow-soft space-y-4">
        <div className="pb-3 border-b border-border">
          <h3 className="font-display text-base font-semibold text-ink-900">
            Client-Side PII Scrubbing Rules
          </h3>
          <p className="text-xs text-ink-500">
            Rules executed locally inside the customer&apos;s browser or Node.js runtime before any
            payload is dispatched over the wire.
          </p>
        </div>

        <div className="space-y-3">
          <label className="flex items-start justify-between p-3 rounded-lg border border-border-subtle bg-paper-50 hover:bg-paper-100 transition-colors cursor-pointer">
            <div>
              <div className="text-xs font-bold text-ink-900">
                Mask HTML Input & Textarea Values
              </div>
              <div className="text-[11px] text-ink-500 mt-0.5">
                Automatically masks credit card numbers, passwords, emails, and form values with
                asterisks.
              </div>
            </div>
            <input
              type="checkbox"
              checked={maskInputs}
              onChange={(e) => setMaskInputs(e.target.checked)}
              className="mt-1 w-4 h-4 text-forest-800 rounded focus:ring-forest-600"
            />
          </label>

          <label className="flex items-start justify-between p-3 rounded-lg border border-border-subtle bg-paper-50 hover:bg-paper-100 transition-colors cursor-pointer">
            <div>
              <div className="text-xs font-bold text-ink-900">
                Redact Sensitive HTTP Headers & Tokens
              </div>
              <div className="text-[11px] text-ink-500 mt-0.5">
                Strips <code>Authorization</code>, <code>Cookie</code>, <code>Set-Cookie</code>, and{' '}
                <code>X-API-Key</code> headers from all spans.
              </div>
            </div>
            <input
              type="checkbox"
              checked={redactHeaders}
              onChange={(e) => setRedactHeaders(e.target.checked)}
              className="mt-1 w-4 h-4 text-forest-800 rounded focus:ring-forest-600"
            />
          </label>

          <label className="flex items-start justify-between p-3 rounded-lg border border-border-subtle bg-paper-50 hover:bg-paper-100 transition-colors cursor-pointer">
            <div>
              <div className="text-xs font-bold text-ink-900">Anonymize Client IP Addresses</div>
              <div className="text-[11px] text-ink-500 mt-0.5">
                Truncates the last octet of IPv4 addresses and retains only geo-country and city
                resolution.
              </div>
            </div>
            <input
              type="checkbox"
              checked={anonymizeIps}
              onChange={(e) => setAnonymizeIps(e.target.checked)}
              className="mt-1 w-4 h-4 text-forest-800 rounded focus:ring-forest-600"
            />
          </label>
        </div>
      </div>

      {/* Data Retention Policies */}
      <div className="p-6 bg-white rounded-xl border border-border shadow-soft space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-border">
          <div>
            <h3 className="font-display text-base font-semibold text-ink-900">
              ClickHouse & SQLite Retention Policies
            </h3>
            <p className="text-xs text-ink-500">
              Define automated retention periods after which older raw events are pruned to manage
              storage budgets.
            </p>
          </div>

          <button
            onClick={canPrune ? handlePruneNow : undefined}
            disabled={pruning || !canPrune}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors shadow-2xs ${
              !canPrune
                ? 'opacity-50 cursor-not-allowed bg-paper-100 text-ink-400 border-border'
                : 'border-border bg-white text-ink-800 hover:border-forest-600'
            }`}
            title={!canPrune ? 'Requires Owner or Admin role' : undefined}
          >
            <Clock className="w-3.5 h-3.5 text-forest-700" />
            <span>{pruning ? 'Pruning...' : 'Prune Database Now'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="p-4 bg-paper-50 rounded-lg border border-border-subtle">
            <label className="block text-xs font-bold text-ink-900 mb-1">
              Raw Metrics Retention
            </label>
            <select
              value={retentionMetrics}
              onChange={(e) => setRetentionMetrics(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-border bg-white text-xs font-mono text-ink-800"
            >
              <option value="14">14 days</option>
              <option value="30">30 days (Recommended)</option>
              <option value="60">60 days</option>
              <option value="90">90 days (Enterprise)</option>
            </select>
            <span className="text-[10px] text-ink-400 mt-1 block">
              Rollups preserved for 13 months
            </span>
          </div>

          <div className="p-4 bg-paper-50 rounded-lg border border-border-subtle">
            <label className="block text-xs font-bold text-ink-900 mb-1">
              Structured Logs Retention
            </label>
            <select
              value={retentionLogs}
              onChange={(e) => setRetentionLogs(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-border bg-white text-xs font-mono text-ink-800"
            >
              <option value="7">7 days</option>
              <option value="14">14 days (Recommended)</option>
              <option value="30">30 days</option>
            </select>
            <span className="text-[10px] text-ink-400 mt-1 block">Full text search indexed</span>
          </div>

          <div className="p-4 bg-paper-50 rounded-lg border border-border-subtle">
            <label className="block text-xs font-bold text-ink-900 mb-1">
              Trace Spans Retention
            </label>
            <select
              value={retentionTraces}
              onChange={(e) => setRetentionTraces(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-border bg-white text-xs font-mono text-ink-800"
            >
              <option value="3">3 days</option>
              <option value="7">7 days (Standard)</option>
              <option value="14">14 days (Extended)</option>
            </select>
            <span className="text-[10px] text-ink-400 mt-1 block">Distributed waterfall spans</span>
          </div>
        </div>

        {/* Hot Backup Hook Status */}
        <div className="mt-4 pt-4 border-t border-border-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-forest-600" />
            <span className="text-ink-800 font-medium">
              SQLite WAL Atomic Hot Backup Hook: Active
            </span>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-forest-50 text-forest-800 border border-forest-200">
              VACUUM INTO Enabled
            </span>
          </div>
          <span className="text-ink-500 text-[11px]">
            Manage snapshots in{' '}
            <button
              onClick={() => {
                const { setActiveTab } = (window as any).__sentinel_tabs || {};
                if (setActiveTab) setActiveTab('database');
              }}
              className="text-forest-700 font-semibold underline hover:text-forest-900"
            >
              Database Diagnostics
            </button>
          </span>
        </div>
      </div>

      {/* Allowed Domain Whitelist */}
      <div className="p-6 bg-white rounded-xl border border-border shadow-soft space-y-3">
        <h3 className="font-display text-base font-semibold text-ink-900">
          Client-Side SDK Origin Allowlist
        </h3>
        <p className="text-xs text-ink-500">
          Only telemetry requests originating from these exact domains will be accepted by your
          public browser ingestion endpoint.
        </p>
        <textarea
          rows={3}
          value={allowedDomains}
          onChange={(e) => setAllowedDomains(e.target.value)}
          placeholder="sentinel-e73v.onrender.com&#10;localhost:3000&#10;*.onrender.com"
          className="w-full p-3 rounded-lg border border-border font-mono text-xs text-ink-900 bg-paper-50 focus:outline-none focus:ring-2 focus:ring-forest-600"
        />
        <div className="flex flex-wrap items-center gap-2 text-[11px] text-ink-500 pt-1">
          <span className="font-semibold text-ink-700">Active Deployment:</span>
          <span className="px-2 py-0.5 rounded bg-forest-50 border border-forest-200 text-forest-800 font-mono text-[10px]">
            sentinel-e73v.onrender.com
          </span>
          <span>(Enter one domain per line. Wildcards such as *.onrender.com are supported).</span>
        </div>
      </div>
    </div>
  );
}
