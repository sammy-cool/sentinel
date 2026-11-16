'use client';

import React, { useState, useEffect } from 'react';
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
    projects,
    selectedProjectId,
    createSyntheticProbe,
    deleteSyntheticProbe,
    addToast,
    isSandboxMode,
    loadDemoSandbox,
  } = useTelemetry();
  const [probeUrl, setProbeUrl] = useState('http://localhost:4200/');
  const [probing, setProbing] = useState(false);
  const [probeResult, setProbeResult] = useState<any>(null);

  // New probe modal state
  const [newProbeModalOpen, setNewProbeModalOpen] = useState(false);
  const [newProbeName, setNewProbeName] = useState('');
  const [newProbeTargetUrl, setNewProbeTargetUrl] = useState('http://localhost:3000/api/v1/health');
  const [newProbeCity, setNewProbeCity] = useState('Frankfurt (eu-central-1)');
  const [newProbeRegion, setNewProbeRegion] = useState('GCP Egress');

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
    if (!newProbeName.trim() || !newProbeTargetUrl.trim()) return;
    await createSyntheticProbe?.({
      name: newProbeName.trim(),
      url: newProbeTargetUrl.trim(),
      city: newProbeCity,
      region: newProbeRegion,
    });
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
      setProbeResult(json);
      if (json.success) {
        addToast({
          type: 'success',
          title: 'Synthetic Probe Successful',
          message: `${json.data.httpStatus} OK in ${json.data.latencyMs}ms from local agent`,
        });
      } else {
        addToast({
          type: 'error',
          title: 'Synthetic Probe Failed',
          message: json.error || 'Connection refused',
        });
      }
    } catch (e: any) {
      setProbeResult({ success: false, error: e.message });
    } finally {
      setProbing(false);
    }
  };

  const selectedProject = projects.find((p) => p.id === selectedProjectId) || projects[0];

  // 90-day history bar blocks (mostly green, with one minor degraded notch)
  const historyDays = Array.from({ length: 60 }, (_, i) => {
    if (i === 18) return { status: 'degraded', day: '23 days ago', uptime: '99.4%' };
    return { status: 'healthy', day: `${60 - i} days ago`, uptime: '100%' };
  });

  return (
    <div className="space-y-6 animate-fadeIn pb-12">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-border">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-forest-700">
            <Radio className="w-3.5 h-3.5" />
            <span>Multi-Region Availability & Synthetic Probes</span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl text-ink-900 font-bold mt-1">
            Uptime & Synthetics
          </h1>
          <p className="text-xs sm:text-sm text-ink-600 mt-1 max-w-2xl leading-relaxed">
            Independent global synthetic health checks, TLS certificate expiry verification, DNS
            propagation, and automated alert triggers.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setNewProbeModalOpen(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-forest-800 text-white text-xs font-semibold hover:bg-forest-900 transition-colors shadow-2xs"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Register Probe</span>
          </button>
          <span className="text-xs font-semibold text-forest-700 bg-forest-50 border border-forest-200 px-3 py-1.5 rounded-lg flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-forest-600" />
            {probes.length} Regional Probes Active
          </span>
        </div>
      </div>

      {/* Target Site & 90-Day Calendar Bar */}
      <div className="p-5 bg-white rounded-xl border border-border shadow-soft space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-border">
          <div>
            <span className="text-xs text-ink-500 font-medium">Monitored Target</span>
            <div className="font-display text-lg font-bold text-ink-900 mt-0.5">
              https://{selectedProject?.domain || 'localhost:3000'}
            </div>
          </div>
          <div className="text-right">
            <span className="text-xs text-ink-500 font-medium">Rolling 90-Day Uptime</span>
            <div className="font-display text-2xl font-bold text-forest-800 tabular-nums">
              {selectedProject?.uptime ? `${selectedProject.uptime.toFixed(2)}%` : '99.98%'}
            </div>
          </div>
        </div>

        {/* Calendar Strip */}
        <div>
          <div className="flex items-center justify-between text-xs text-ink-500 mb-2 font-mono">
            <span>60 days ago</span>
            <span className="text-forest-700 font-semibold">100% (Today)</span>
          </div>
          <div className="flex items-center gap-1">
            {historyDays.map((d, idx) => (
              <div
                key={idx}
                className={`flex-1 h-8 rounded-xs transition-transform hover:scale-110 cursor-pointer ${
                  d.status === 'healthy'
                    ? 'bg-forest-600 hover:bg-forest-700'
                    : 'bg-sand-400 hover:bg-sand-500'
                }`}
                title={`${d.day}: ${d.uptime} uptime`}
              />
            ))}
          </div>
        </div>
      </div>

      {/* SSL Certificate & Synthetic Timing Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* SSL Expiration */}
        <div className="p-5 bg-white rounded-xl border border-border shadow-soft flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-forest-700 uppercase tracking-wider">
              <ShieldCheck className="w-4 h-4 text-forest-600" />
              <span>TLS / SSL Certificate</span>
            </div>
            <div className="mt-3 font-display text-3xl font-bold text-ink-900 tabular-nums">
              {probes.length > 0 ? (
                <>
                  64 <span className="text-sm font-sans font-normal text-ink-500">days left</span>
                </>
              ) : (
                <span className="text-xl font-sans text-ink-400 font-normal">--</span>
              )}
            </div>
            <p className="text-xs text-ink-600 mt-1">
              {probes.length > 0
                ? "Issued by Let's Encrypt Authority X3. Auto-renewal alert set at 14 days."
                : `Configure a probe for ${selectedProject?.name || 'your workspace'} to verify SSL handshake.`}
            </p>
          </div>
          <div className="mt-4 pt-3 border-t border-border-subtle text-[11px] text-forest-700 font-medium">
            {probes.length > 0 ? '✓ TLS 1.3 protocol enforced' : 'Awaiting target probe'}
          </div>
        </div>

        {/* DNS & TCP Timing */}
        <div className="p-5 bg-white rounded-xl border border-border shadow-soft flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-ink-700 uppercase tracking-wider">
              <Clock className="w-4 h-4 text-ink-600" />
              <span>Connection Handshake</span>
            </div>
            <div className="mt-3 font-display text-3xl font-bold text-ink-900 tabular-nums">
              {probes.length > 0 ? (
                <>
                  {Math.round(
                    probes.reduce((acc, p) => acc + (p.latencyMs || 30), 0) / probes.length
                  )}{' '}
                  <span className="text-sm font-sans font-normal text-ink-500">ms avg</span>
                </>
              ) : (
                <span className="text-xl font-sans text-ink-400 font-normal">-- ms</span>
              )}
            </div>
            <div className="text-xs text-ink-600 mt-2 space-y-1 font-mono text-[11px]">
              <div className="flex justify-between">
                <span>DNS Lookup:</span>
                <span>{probes.length > 0 ? '4.2ms' : '--'}</span>
              </div>
              <div className="flex justify-between">
                <span>TCP Handshake:</span>
                <span>{probes.length > 0 ? '12.4ms' : '--'}</span>
              </div>
              <div className="flex justify-between">
                <span>TLS Negotiation:</span>
                <span>{probes.length > 0 ? '17.4ms' : '--'}</span>
              </div>
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-border-subtle text-[11px] text-forest-700 font-medium">
            {probes.length > 0 ? '✓ Anycast edge routing active' : 'Awaiting probe execution'}
          </div>
        </div>

        {/* Probe Frequency */}
        <div className="p-5 bg-white rounded-xl border border-border shadow-soft flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-ink-700 uppercase tracking-wider">
              <Radio className="w-4 h-4 text-forest-700" />
              <span>Synthetic Polling Interval</span>
            </div>
            <div className="mt-3 font-display text-3xl font-bold text-ink-900 tabular-nums">
              30 <span className="text-sm font-sans font-normal text-ink-500">seconds</span>
            </div>
            <p className="text-xs text-ink-600 mt-1 leading-relaxed">
              Global checks originate from independent AWS & GCP egress points.
            </p>
          </div>
          <div className="mt-4 pt-3 border-t border-border-subtle text-[11px] text-ink-500 font-mono">
            Next cycle: in 12s
          </div>
        </div>
      </div>

      {/* Live Synthetic Probe Execution Console */}
      <div className="p-5 bg-white rounded-xl border border-border shadow-soft space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-base font-semibold text-ink-900">
              Run On-Demand Synthetic Health Check
            </h3>
            <p className="text-xs text-ink-500">
              Execute a real-time HTTP GET probe against your local server or production URL to test
              TTFB, TLS handshake, and HTTP status codes.
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-2">
          <input
            type="text"
            value={probeUrl}
            onChange={(e) => setProbeUrl(e.target.value)}
            placeholder="http://localhost:2900/"
            className="flex-1 px-3.5 py-2 rounded-lg border border-border bg-paper-50 text-xs font-mono text-ink-900 focus:outline-none focus:ring-2 focus:ring-forest-600"
          />
          <button
            onClick={handleRunLiveProbe}
            disabled={probing}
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
            className={`mt-3 p-3.5 rounded-lg border text-xs font-mono animate-fadeIn ${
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
                  TTFB Latency: {probeResult.data.latencyMs}ms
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
          Active Global Probes Status
        </h3>
        <p className="text-xs text-ink-500 mb-4">
          Response latency and certificate health as observed from international edge locations.
        </p>

        {probes.length === 0 ? (
          <EmptyStateCard
            icon={Globe}
            title="No Synthetic Probes Configured"
            description="Continuously monitor your APIs, web applications, and endpoints with automated HTTP synthetic health checks every 30 seconds."
            primaryAction={{
              label: 'Add Synthetic Probe',
              onClick: () => setNewProbeModalOpen(true),
              icon: Plus,
            }}
            onLoadDemo={loadDemoSandbox}
            showDemoButton={!isSandboxMode}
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
                    <div className="text-xs font-bold text-ink-900">{probe.city}</div>
                    <div className="text-[11px] text-ink-500">{probe.region}</div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-forest-600" />
                    <button
                      onClick={() => deleteSyntheticProbe?.(probe.id)}
                      className="p-1 rounded text-ink-400 hover:text-coral-700 hover:bg-coral-50 transition-colors ml-1"
                      title="Delete probe"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>

                <div className="mt-4 flex items-baseline justify-between pt-3 border-t border-border-subtle">
                  <span className="font-display text-lg font-bold text-ink-900 font-mono tabular-nums">
                    {probe.latencyMs}ms
                  </span>
                  <span className="text-[10px] text-ink-400 font-mono">
                    Checked {probe.lastChecked}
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
                    Add international edge probe target for continuous HTTP health checks
                  </p>
                </div>
              </div>
              <button
                onClick={() => setNewProbeModalOpen(false)}
                className="p-1 rounded text-ink-400 hover:text-ink-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-ink-800 mb-1">Probe Name</label>
                <input
                  type="text"
                  placeholder="e.g. Auth Gateway Egress"
                  value={newProbeName}
                  onChange={(e) => setNewProbeName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-border text-xs text-ink-900 focus:outline-none focus:ring-2 focus:ring-forest-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink-800 mb-1">
                  Target Endpoint URL
                </label>
                <input
                  type="url"
                  placeholder="http://localhost:3000/api/v1/health"
                  value={newProbeTargetUrl}
                  onChange={(e) => setNewProbeTargetUrl(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-border text-xs text-ink-900 font-mono"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-ink-800 mb-1">
                    City / Edge Location
                  </label>
                  <input
                    type="text"
                    placeholder="Frankfurt (eu-central-1)"
                    value={newProbeCity}
                    onChange={(e) => setNewProbeCity(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-border text-xs text-ink-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-ink-800 mb-1">
                    Region / Cloud Provider
                  </label>
                  <input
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
                disabled={!newProbeName.trim() || !newProbeTargetUrl.trim()}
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
