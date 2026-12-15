'use client';

import React, { useState, useEffect } from 'react';
import { hasPermission } from '@/lib/rbac';
import { useTelemetry } from '@/lib/telemetryContext';
import { EmptyStateCard } from '@/components/ui/EmptyStateCard';
import {
  Radio,
  Globe,
  ShieldCheck,
  Clock,
  CheckCircle2,
  AlertTriangle,
  ArrowUpRight,
  RefreshCw,
  Play,
  Loader2,
  Plus,
  Trash2,
  X,
} from 'lucide-react';

export function UptimeView() {
  const {
    probes,
    currentUser,
    createSyntheticProbe,
    deleteSyntheticProbe,
    addToast,
    isSandboxMode,
    loadDemoSandbox,
  } = useTelemetry();
  const canManage = hasPermission(currentUser.role, 'alert:manage');
  const [saving, setSaving] = useState(false);
  const [probeUrl, setProbeUrl] = useState('');
  const [probing, setProbing] = useState(false);
  const [probeResult, setProbeResult] = useState<any>(null);

  // New probe modal state
  const [newProbeModalOpen, setNewProbeModalOpen] = useState(false);
  const [newProbeName, setNewProbeName] = useState('');
  const [newProbeTargetUrl, setNewProbeTargetUrl] = useState('');
  const [newProbeCity, setNewProbeCity] = useState('Sentinel host');
  const [newProbeRegion, setNewProbeRegion] = useState('Local');

  useEffect(() => {
    if (!newProbeModalOpen) return;
    const orig = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setNewProbeModalOpen(false);
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      document.body.style.overflow = orig;
      window.removeEventListener('keydown', handleKey);
    };
  }, [newProbeModalOpen]);

  const handleRegisterProbe = async () => {
    if (!canManage || saving || !newProbeName.trim() || !newProbeTargetUrl.trim()) return;
    setSaving(true);
    const saved = await createSyntheticProbe({
      name: newProbeName.trim(),
      url: newProbeTargetUrl.trim(),
      city: newProbeCity,
      region: newProbeRegion,
    });
    setSaving(false);
    if (!saved) return;
    setNewProbeModalOpen(false);
    setNewProbeName('');
  };

  const handleRunLiveProbe = async () => {
    if (!probeUrl.trim()) return;
    setProbing(true);
    setProbeResult(null);
    try {
      const res = await fetch('/api/v1/probes/check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: probeUrl.trim() }),
      });
      const json = await res.json();
      const up = res.ok && json.success && json.data?.status === 'up';
      const error =
        json.error ||
        json.data?.error ||
        (json.data?.httpStatus
          ? `HTTP ${json.data.httpStatus} (${json.data.status})`
          : 'No response from target');
      setProbeResult(up ? json : { success: false, error });
      if (up) {
        addToast({
          type: 'success',
          title: 'Synthetic Probe Successful',
          message: `${json.data.httpStatus} OK in ${json.data.latencyMs}ms from local agent`,
        });
      } else {
        addToast({
          type: 'error',
          title: 'Synthetic Probe Failed',
          message: error,
        });
      }
    } catch (e: any) {
      setProbeResult({ success: false, error: e.message });
    } finally {
      setProbing(false);
    }
  };

  const checked = probes.filter(
    (probe) => probe.lastChecked !== 'Never' && probe.status !== 'pending'
  );
  const healthy = checked.filter((probe) => probe.status === 'up');
  const summary = [
    ['Up', healthy.length],
    ['Slow or down', checked.length - healthy.length],
    ['Awaiting a check', probes.length - checked.length],
  ] as const;
  return (
    <div className="space-y-6 animate-fadeIn pb-12">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-border">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-forest-700">
            <Radio className="w-3.5 h-3.5" />
            <span>HTTP availability</span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl text-ink-900 font-bold mt-1">
            Uptime & Synthetics
          </h1>
          <p className="text-xs sm:text-sm text-ink-600 mt-1 max-w-2xl leading-relaxed">
            Check a public URL from the Sentinel server or register it for recurring checks.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            disabled={!canManage}
            title={canManage ? undefined : 'Requires permission to manage alerts'}
            onClick={() => setNewProbeModalOpen(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-forest-800 text-white text-xs font-semibold hover:bg-forest-900 transition-colors shadow-2xs"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Register Probe</span>
          </button>
          <span className="text-xs font-semibold text-forest-700 bg-forest-50 border border-forest-200 px-3 py-1.5 rounded-lg flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-forest-600" />
            {probes.length} registered
          </span>
        </div>
      </div>

      {probes.length > 0 && (
        <dl className="grid grid-cols-1 sm:grid-cols-3 rounded-xl border border-border bg-white divide-y sm:divide-y-0 sm:divide-x divide-border">
          {summary.map(([label, value]) => (
            <div key={label} className="p-4 flex items-center justify-between">
              <dt className="text-sm text-ink-600">{label}</dt>
              <dd className="font-display text-2xl text-ink-900 font-bold tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      )}

      {/* Live Synthetic Probe Execution Console */}
      <div className="p-5 bg-white rounded-xl border border-border shadow-soft space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-base font-semibold text-ink-900">
              Run On-Demand Synthetic Health Check
            </h3>
            <p className="text-xs text-ink-500">
              Send a single HTTP GET request and inspect the response status and latency.
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-2">
          <input
            type="text"
            value={probeUrl}
            onChange={(e) => setProbeUrl(e.target.value)}
            aria-label="URL to check"
            placeholder="https://example.com/health"
            className="flex-1 px-3.5 py-2 rounded-lg border border-border bg-paper-50 text-xs font-mono text-ink-900 focus:outline-none focus:ring-2 focus:ring-forest-600"
          />
          <button
            onClick={handleRunLiveProbe}
            disabled={!canManage || probing || !probeUrl.trim()}
            className="flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-forest-800 hover:bg-forest-900 text-white text-xs font-medium transition-colors shadow-2xs disabled:opacity-50"
          >
            {probing ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Probing Target...</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Execute Live Probe</span>
              </>
            )}
          </button>
        </div>

        {probeResult && (
          <div
            className={`mt-3 p-3.5 break-all rounded-lg border text-xs font-mono animate-fadeIn ${
              probeResult.success
                ? 'bg-forest-50/70 border-forest-200 text-forest-900'
                : 'bg-coral-50/70 border-coral-200 text-coral-900'
            }`}
          >
            <div className="flex items-center justify-between font-bold">
              <span className="flex items-center gap-1.5">
                {probeResult.success ? (
                  <CheckCircle2 className="w-4 h-4 text-forest-600" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-coral-600" />
                )}
                {probeResult.success ? `HTTP ${probeResult.data.httpStatus} OK` : 'Probe Failed'}
              </span>
              {probeResult.success && (
                <span className="text-forest-700 bg-white px-2 py-0.5 rounded border border-forest-200">
                  Latency: {probeResult.data.latencyMs}ms
                </span>
              )}
            </div>
            {probeResult.success && (
              <div className="mt-2 text-[11px] text-ink-600 space-y-0.5">
                <div>Target: {probeResult.data.url}</div>
                <div>Server Headers: {JSON.stringify(probeResult.data.headers)}</div>
                <div className="text-ink-400">Timestamp: {probeResult.data.checkedAt}</div>
              </div>
            )}
            {!probeResult.success && (
              <div className="mt-1 text-coral-700 text-[11px]">
                {probeResult.error || 'Failed to connect to target.'}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Global Regional Probes Table */}
      <div className="p-5 bg-white rounded-xl border border-border shadow-soft">
        <h3 className="font-display text-base font-semibold text-ink-900 mb-1">
          Registered probes
        </h3>
        <p className="text-xs text-ink-500 mb-4">
          Latest recorded checks. Location labels describe the target, not the checking server.
        </p>

        {probes.length === 0 ? (
          <EmptyStateCard
            icon={Globe}
            title="No Synthetic Probes Configured"
            description="Add an HTTP endpoint to start tracking its availability."
            primaryAction={
              canManage
                ? {
                    label: 'Add Synthetic Probe',
                    onClick: () => setNewProbeModalOpen(true),
                    icon: Plus,
                  }
                : undefined
            }
            onLoadDemo={loadDemoSandbox}
            showDemoButton={!isSandboxMode && hasPermission(currentUser.role, 'project:create')}
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {probes.map((probe) => (
              <div
                key={probe.id}
                className="p-3.5 rounded-xl border border-border bg-paper-50 flex flex-col justify-between"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs font-bold text-ink-900">{probe.name || probe.city}</div>
                    <div className="text-[11px] text-ink-500">
                      {probe.city} · {probe.region}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-semibold">
                      {probe.lastChecked === 'Never' ? 'Pending' : probe.status}
                    </span>
                    <button
                      disabled={!canManage}
                      aria-label={`Delete ${probe.name || probe.city}`}
                      onClick={() => {
                        if (confirm('Delete this probe?')) void deleteSyntheticProbe(probe.id);
                      }}
                      className="p-1 rounded text-ink-400 hover:text-coral-700 hover:bg-coral-50 transition-colors ml-1"
                      title="Delete probe"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>

                <div className="mt-4 flex items-baseline justify-between pt-3 border-t border-border-subtle">
                  <span className="font-display text-lg font-bold text-ink-900 font-mono tabular-nums">
                    {probe.lastChecked === 'Never' ? '—' : `${probe.latencyMs} ms`}
                  </span>
                  <span className="text-[10px] text-ink-400 font-mono">
                    {probe.lastChecked === 'Never' ? 'Awaiting first check' : probe.lastChecked}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Register Synthetic Probe Modal */}
      {newProbeModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-ink-900/40 backdrop-blur-sm animate-fadeIn"
          role="dialog"
          aria-modal="true"
          aria-label="Register Synthetic Probe"
        >
          <div
            className="fixed inset-0"
            onClick={() => setNewProbeModalOpen(false)}
            aria-hidden="true"
          />
          <div className="relative w-full max-w-md max-h-[92vh] overflow-y-auto bg-white rounded-2xl shadow-2xl border border-border p-5 sm:p-6 z-10 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-border">
              <div className="flex items-center gap-2">
                <div className="p-1.5 rounded-lg bg-forest-50 text-forest-800">
                  <Radio className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-display text-base font-bold text-ink-900">
                    Register Synthetic Probe
                  </h3>
                  <p className="text-[11px] text-ink-500">
                    Register a public endpoint. City and region are descriptive labels.
                  </p>
                </div>
              </div>
              <button
                aria-label="Close dialog"
                onClick={() => setNewProbeModalOpen(false)}
                className="p-1 rounded text-ink-400 hover:text-ink-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label
                  htmlFor="probeName"
                  className="block text-xs font-semibold text-ink-800 mb-1"
                >
                  Probe Name
                </label>
                <input
                  id="probeName"
                  type="text"
                  placeholder="e.g. Auth Gateway Egress"
                  value={newProbeName}
                  onChange={(e) => setNewProbeName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-border text-xs text-ink-900 focus:outline-none focus:ring-2 focus:ring-forest-600"
                />
              </div>

              <div>
                <label
                  htmlFor="probeTargetUrl"
                  className="block text-xs font-semibold text-ink-800 mb-1"
                >
                  Target Endpoint URL
                </label>
                <input
                  id="probeTargetUrl"
                  type="url"
                  placeholder="https://example.com/health"
                  value={newProbeTargetUrl}
                  onChange={(e) => setNewProbeTargetUrl(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-border text-xs text-ink-900 font-mono"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="probeCity"
                    className="block text-xs font-semibold text-ink-800 mb-1"
                  >
                    City / Edge Location
                  </label>
                  <input
                    id="probeCity"
                    type="text"
                    placeholder="Frankfurt (eu-central-1)"
                    value={newProbeCity}
                    onChange={(e) => setNewProbeCity(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-border text-xs text-ink-900"
                  />
                </div>

                <div>
                  <label
                    htmlFor="probeRegion"
                    className="block text-xs font-semibold text-ink-800 mb-1"
                  >
                    Region / Cloud Provider
                  </label>
                  <input
                    id="probeRegion"
                    type="text"
                    placeholder="AWS Egress"
                    value={newProbeRegion}
                    onChange={(e) => setNewProbeRegion(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-border text-xs text-ink-900"
                  />
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-border flex justify-end gap-2">
              <button
                onClick={() => setNewProbeModalOpen(false)}
                className="px-3 py-1.5 rounded-lg border border-border text-xs text-ink-600 hover:bg-paper-100"
              >
                Cancel
              </button>
              <button
                onClick={handleRegisterProbe}
                disabled={saving || !newProbeName.trim() || !newProbeTargetUrl.trim()}
                className="px-4 py-1.5 bg-forest-800 hover:bg-forest-900 text-white text-xs font-semibold rounded-lg transition-colors disabled:opacity-50"
              >
                Save Probe Target
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
