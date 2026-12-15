'use client';

import React, { useState } from 'react';
import { useTelemetry } from '@/lib/telemetryContext';
import { hasPermission } from '@/lib/rbac';
import { Lock, Save, Clock } from 'lucide-react';

const fields = [
  ['retentionMetrics', 'telemetry_vitals', 'Web vitals'],
  ['retentionLogs', 'telemetry_logs', 'Logs'],
  ['retentionTraces', 'telemetry_spans', 'Trace spans'],
] as const;
type Policies = Record<(typeof fields)[number][0], string>;
async function requestPolicies(options: RequestInit): Promise<Policies> {
  const response = await fetch('/api/v1/settings/retention', options);
  if (!response.ok) throw new Error('Policies unavailable');
  const json = await response.json();
  if (!json.success || !Array.isArray(json.data)) throw new Error('Invalid policy response');
  const policies = {} as Policies;
  for (const [key, name] of fields) {
    const days = json.data.find(
      (item: { tableName: string }) => item.tableName === name
    )?.retentionDays;
    if (!Number.isSafeInteger(days) || days < 1) throw new Error('Missing retention policy');
    policies[key] = String(days);
  }
  return policies;
}

export function SettingsView() {
  const { currentUser, addToast, recordAuditAction, setActiveTab } = useTelemetry();
  const canSave = hasPermission(currentUser.role, 'settings:save');
  const canPrune = hasPermission(currentUser.role, 'settings:prune');
  const [policies, setPolicies] = useState<Policies | null>(null);
  const [failed, setFailed] = useState(false);
  const [draft, setDraft] = useState<Policies | null>(null);
  const [busy, setBusy] = useState(false);
  const values = draft ?? policies;
  React.useEffect(() => {
    const controller = new AbortController();
    requestPolicies({ signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) setPolicies(data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, []);
  const handleSave = async () => {
    if (!canSave || busy || !draft) return;
    setBusy(true);
    try {
      const saved = await requestPolicies({
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(draft),
        signal: AbortSignal.timeout(15000),
      });
      setPolicies(saved);
      setDraft(null);
      void recordAuditAction(
        'settings:save',
        'retention',
        'policies',
        `Updated retention periods in days: ${JSON.stringify(saved)}`
      );
      addToast({ type: 'success', title: 'Retention policies saved' });
    } catch {
      addToast({
        type: 'error',
        title: 'Could not confirm retention changes',
        message: 'Enter a positive whole number of days for each policy and try again.',
      });
    } finally {
      setBusy(false);
    }
  };
  const handlePruneNow = async () => {
    if (!canPrune || busy || draft || !policies) return;
    if (
      !confirm(
        'Permanently delete expired logs, trace spans, web vitals and resolved errors across all projects using the saved policies?'
      )
    )
      return;
    setBusy(true);
    try {
      const response = await fetch('/api/v1/admin/prune', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ usePolicies: true }),
        signal: AbortSignal.timeout(30000),
      });
      const json = await response.json();
      if (!response.ok || !json.success) throw new Error('Prune failed');
      const { prunedLogs, prunedVitals, prunedSpans, prunedErrors } = json.data;
      const message = `Removed ${prunedLogs} logs, ${prunedSpans} spans, ${prunedVitals} vitals and ${prunedErrors} resolved errors.`;
      void recordAuditAction('settings:prune', 'database', 'sqlite', message);
      addToast({ type: 'success', title: 'Pruning complete', message });
    } catch {
      addToast({
        type: 'error',
        title: 'Could not confirm pruning',
        message: 'Check database diagnostics before retrying.',
      });
    } finally {
      setBusy(false);
    }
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
            Manage how long Sentinel keeps telemetry across all projects.
          </p>
        </div>

        {canSave ? (
          <button
            disabled={!draft || busy}
            onClick={handleSave}
            className="disabled:opacity-50 flex items-center gap-1.5 px-4 py-2 rounded-lg bg-forest-800 text-white text-xs font-semibold hover:bg-forest-900 transition-colors shadow-2xs self-start md:self-auto"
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

      <section className="p-5 bg-white rounded-xl border border-border shadow-soft space-y-4">
        <h2 className="font-display text-lg font-semibold text-ink-900">Retention periods</h2>
        {values ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {fields.map(([key, , label]) => (
              <label key={key} className="block text-sm text-ink-800">
                {label} (days)
                <input
                  type="number"
                  min="1"
                  step="1"
                  required
                  disabled={busy || !canSave}
                  value={values[key]}
                  onChange={(e) => setDraft({ ...values, [key]: e.target.value })}
                  className="w-full mt-1 px-3 py-2 rounded-lg border border-border bg-paper-50 font-mono"
                />
              </label>
            ))}
          </div>
        ) : (
          <p role="status" className="text-sm text-ink-600">
            {failed
              ? 'Could not load retention policies. Reopen Settings to try again.'
              : 'Loading retention policies…'}
          </p>
        )}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pt-4 border-t border-border">
          <p className="text-sm text-ink-600">
            Manual pruning deletes expired records across all projects. Resolved errors follow their
            own server policy.{draft && ' Save your edits before pruning.'}
          </p>
          {canPrune && (
            <button
              type="button"
              disabled={!policies || !!draft || busy}
              onClick={handlePruneNow}
              className="flex shrink-0 items-center gap-2 border border-border rounded-lg px-3 py-2 text-sm font-semibold text-ink-800 disabled:opacity-50"
            >
              <Clock className="w-4 h-4" />
              Prune Database Now
            </button>
          )}
        </div>
        <button
          onClick={() => setActiveTab('database')}
          className="text-sm text-forest-700 underline"
        >
          Database Diagnostics
        </button>
      </section>
      <section className="p-5 bg-white rounded-xl border border-border shadow-soft space-y-2">
        <h2 className="font-display text-lg font-semibold text-ink-900">
          Privacy and browser origins
        </h2>
        <p className="text-sm text-ink-600">
          Remove personal data and credentials in your application before sending telemetry.
          Configure the server’s <code className="break-all">CORS_ALLOWED_ORIGINS</code> environment
          variable with comma-separated origins, including the scheme and port where applicable.
        </p>
      </section>
    </div>
  );
}
