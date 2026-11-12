'use client';

import React, { useState } from 'react';
import { useTelemetry } from '@/lib/telemetryContext';
import {
  CreditCard,
  Server,
  Download,
  Copy,
  Check,
  CheckCircle2,
  Shield,
  Layers,
  Sparkles,
} from 'lucide-react';

export function BillingView() {
  const { logs = [], errors = [], traces = [], probes = [], addToast } = useTelemetry();
  const [activeTabBilling, setActiveTabBilling] = useState<'saas' | 'selfhosted'>('saas');
  const [selectedPlan, setSelectedPlan] = useState<'Developer' | 'Pro' | 'Enterprise'>('Pro');
  const [licenseKey, setLicenseKey] = useState('');
  const [copiedCompose, setCopiedCompose] = useState(false);

  const totalEvents = logs.length + errors.length + traces.length;
  const quotaLimit = 5000000;
  const eventPercent = Math.min(
    100,
    Math.max(1, Number(((totalEvents / quotaLimit) * 100).toFixed(2)))
  );
  const probeCount = probes.length;
  const maxProbes = 10;
  const probePercent = Math.min(100, Math.round((probeCount / maxProbes) * 100));

  const handleActivateLicense = () => {
    if (!licenseKey.trim()) return;
    addToast({
      type: 'success',
      title: 'Enterprise License Activated',
      message: 'Self-hosted air-gapped cluster validated with unlimited telemetry nodes.',
    });
  };

  const handleCopyCompose = () => {
    const composeCmd =
      'curl -fsSL https://get.sentinel-observability.com/docker-compose.yml | docker compose up -d';
    navigator.clipboard.writeText(composeCmd);
    setCopiedCompose(true);
    addToast({
      type: 'info',
      title: 'Docker Compose Snippet Copied',
      message: 'Ready to spin up local PostgreSQL, ClickHouse, and Sentinel workers.',
    });
    setTimeout(() => setCopiedCompose(false), 2000);
  };

  return (
    <div className="space-y-6 animate-fadeIn pb-12">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-border">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-forest-700">
            <CreditCard className="w-3.5 h-3.5" />
            <span>Commercial Subscription & Enterprise Infrastructure</span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl text-ink-900 font-bold mt-1">
            Billing & Deployment Models
          </h1>
          <p className="text-xs sm:text-sm text-ink-600 mt-1 max-w-2xl leading-relaxed">
            Multi-tenant Cloud SaaS or fully air-gapped self-hosted deployment on your private VPC
            infrastructure.
          </p>
        </div>

        {/* Tab switch: SaaS vs Self-Hosted */}
        <div className="flex items-center gap-1 bg-white border border-border p-1 rounded-lg shadow-2xs">
          <button
            onClick={() => setActiveTabBilling('saas')}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
              activeTabBilling === 'saas'
                ? 'bg-forest-800 text-white'
                : 'text-ink-600 hover:text-ink-900'
            }`}
          >
            Cloud SaaS Plan
          </button>
          <button
            onClick={() => setActiveTabBilling('selfhosted')}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
              activeTabBilling === 'selfhosted'
                ? 'bg-forest-800 text-white'
                : 'text-ink-600 hover:text-ink-900'
            }`}
          >
            Self-Hosted & Kubernetes
          </button>
        </div>
      </div>

      {activeTabBilling === 'saas' ? (
        <div className="space-y-6 animate-fadeIn">
          {/* Current Consumption Progress */}
          <div className="p-6 bg-white rounded-xl border border-border shadow-soft space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-border">
              <div>
                <span className="text-[10px] uppercase font-mono tracking-wider text-forest-700 font-semibold">
                  Current Billing Cycle (November 2026)
                </span>
                <h3 className="font-display text-lg font-bold text-ink-900 mt-0.5">
                  Pro Scale Tier ($99 / mo)
                </h3>
              </div>
              <span className="text-xs text-forest-800 font-semibold bg-forest-50 px-2.5 py-1 rounded-lg border border-forest-200">
                Active • Renews Dec 1, 2026
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
              <div>
                <div className="flex justify-between text-xs text-ink-700 mb-1">
                  <span>Monthly Ingestion Events</span>
                  <span className="font-mono font-bold">{totalEvents.toLocaleString()} / 5.0M</span>
                </div>
                <div className="w-full bg-paper-200 h-2 rounded-full overflow-hidden">
                  <div
                    className="bg-forest-700 h-full rounded-full transition-all duration-500"
                    style={{ width: `${eventPercent}%` }}
                  />
                </div>
                <span className="text-[10px] text-ink-400 mt-1 block">
                  {(100 - eventPercent).toFixed(1)}% quota available
                </span>
              </div>

              <div>
                <div className="flex justify-between text-xs text-ink-700 mb-1">
                  <span>Trace Storage Retention</span>
                  <span className="font-mono font-bold">14-Day Window</span>
                </div>
                <div className="w-full bg-paper-200 h-2 rounded-full overflow-hidden">
                  <div className="bg-forest-700 h-full rounded-full" style={{ width: '34%' }} />
                </div>
                <span className="text-[10px] text-ink-400 mt-1 block">
                  Configured in System Settings
                </span>
              </div>

              <div>
                <div className="flex justify-between text-xs text-ink-700 mb-1">
                  <span>Synthetic Probe Endpoints</span>
                  <span className="font-mono font-bold">
                    {probeCount} / {maxProbes} Probes
                  </span>
                </div>
                <div className="w-full bg-paper-200 h-2 rounded-full overflow-hidden">
                  <div
                    className="bg-forest-700 h-full rounded-full transition-all duration-500"
                    style={{ width: `${probePercent}%` }}
                  />
                </div>
                <span className="text-[10px] text-ink-400 mt-1 block">
                  {probeCount} active probe targets
                </span>
              </div>
            </div>
          </div>

          {/* Plan Comparison Grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {/* Starter */}
            <div className="p-5 rounded-xl border border-border bg-white flex flex-col justify-between">
              <div>
                <div className="text-xs font-semibold text-ink-500 uppercase">Starter</div>
                <div className="font-display text-2xl font-bold text-ink-900 mt-1">$29 / mo</div>
                <p className="text-xs text-ink-600 mt-2">
                  For small engineering teams and indie SaaS founders.
                </p>
                <ul className="mt-4 space-y-2 text-xs text-ink-700">
                  <li className="flex items-center gap-2">✓ Up to 3 applications</li>
                  <li className="flex items-center gap-2">✓ 1.0M monthly events</li>
                  <li className="flex items-center gap-2">✓ 7 days trace retention</li>
                </ul>
              </div>
              <button className="mt-5 w-full py-2 border border-border rounded-lg text-xs font-medium text-ink-700 hover:bg-paper-100">
                Downgrade
              </button>
            </div>

            {/* Pro (Current) */}
            <div className="p-5 rounded-xl border-2 border-forest-700 bg-forest-50/40 shadow-soft flex flex-col justify-between relative">
              <span className="absolute -top-3 right-4 px-2.5 py-0.5 rounded-full bg-forest-800 text-white text-[10px] font-bold uppercase tracking-wider">
                Current Plan
              </span>
              <div>
                <div className="text-xs font-bold text-forest-800 uppercase">Pro Scale</div>
                <div className="font-display text-2xl font-bold text-ink-900 mt-1">$99 / mo</div>
                <p className="text-xs text-ink-600 mt-2">
                  For fast-growing companies monitoring mission-critical APIs and storefronts.
                </p>
                <ul className="mt-4 space-y-2 text-xs text-ink-800 font-medium">
                  <li className="flex items-center gap-2">✓ Up to 15 applications</li>
                  <li className="flex items-center gap-2">✓ 5.0M monthly events</li>
                  <li className="flex items-center gap-2">✓ 14 days trace retention</li>
                  <li className="flex items-center gap-2">✓ Sentinel AI Root Cause Analysis</li>
                  <li className="flex items-center gap-2">✓ Slack & Webhook integrations</li>
                </ul>
              </div>
              <div className="mt-5 text-center text-xs text-forest-800 font-semibold py-2">
                ✓ Currently Active
              </div>
            </div>

            {/* Enterprise */}
            <div className="p-5 rounded-xl border border-border bg-white flex flex-col justify-between">
              <div>
                <div className="text-xs font-semibold text-ink-500 uppercase">Enterprise</div>
                <div className="font-display text-2xl font-bold text-ink-900 mt-1">Custom</div>
                <p className="text-xs text-ink-600 mt-2">
                  Dedicated clusters, custom SLA, SAML SSO, and audit compliance logs.
                </p>
                <ul className="mt-4 space-y-2 text-xs text-ink-700">
                  <li className="flex items-center gap-2">✓ Unlimited projects & events</li>
                  <li className="flex items-center gap-2">✓ 90+ days full trace retention</li>
                  <li className="flex items-center gap-2">✓ Enterprise SAML SSO & RBAC</li>
                  <li className="flex items-center gap-2">✓ Dedicated SRE support & 99.99% SLA</li>
                </ul>
              </div>
              <button className="mt-5 w-full py-2 bg-paper-100 hover:bg-paper-200 border border-border rounded-lg text-xs font-semibold text-ink-900">
                Contact Enterprise Sales
              </button>
            </div>
          </div>
        </div>
      ) : (
        /* Self-Hosted & Kubernetes Section */
        <div className="p-6 bg-white rounded-xl border border-border shadow-soft space-y-6 animate-fadeIn">
          <div>
            <span className="text-[10px] uppercase font-mono tracking-wider text-forest-700 font-semibold">
              On-Premise & Air-Gapped VPC Architecture
            </span>
            <h3 className="font-display text-xl font-bold text-ink-900 mt-0.5">
              Self-Hosted Sentinel Distribution
            </h3>
            <p className="text-xs text-ink-600 mt-1 max-w-2xl leading-relaxed">
              Run Sentinel inside your own AWS, GCP, Azure, or bare-metal environment. Telemetry
              data never leaves your network perimeter.
            </p>
          </div>

          {/* Docker Compose Quickstart */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold text-ink-800">
                1. Single-Node Docker Compose Deployment
              </span>
              <button
                onClick={handleCopyCompose}
                className="flex items-center gap-1.5 text-xs text-forest-700 font-medium hover:underline"
              >
                {copiedCompose ? (
                  <Check className="w-3.5 h-3.5 text-forest-600" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{copiedCompose ? 'Copied' : 'Copy Command'}</span>
              </button>
            </div>
            <div className="p-3 bg-forest-950 text-paper-100 rounded-xl font-mono text-xs overflow-x-auto leading-relaxed">
              <code>
                curl -fsSL https://get.sentinel-observability.com/docker-compose.yml | docker
                compose up -d
              </code>
            </div>
          </div>

          {/* Kubernetes Helm Chart */}
          <div>
            <div className="text-xs font-bold text-ink-800 mb-2">
              2. Production Kubernetes Installation (Helm 3)
            </div>
            <div className="p-3 bg-forest-950 text-paper-100 rounded-xl font-mono text-xs overflow-x-auto leading-relaxed space-y-1">
              <div>helm repo add sentinel https://charts.sentinel-observability.com</div>
              <div>
                helm install sentinel sentinel/sentinel-stack --namespace monitoring
                --create-namespace
              </div>
            </div>
          </div>

          {/* Enterprise License Key Activator */}
          <div className="p-4 bg-paper-50 rounded-xl border border-border-subtle space-y-3">
            <h4 className="text-xs font-bold text-ink-900">
              Activate Offline Enterprise License Key
            </h4>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                placeholder="snt_ent_lic_••••••••••••••••"
                value={licenseKey}
                onChange={(e) => setLicenseKey(e.target.value)}
                className="flex-1 px-3.5 py-2 rounded-lg border border-border bg-white text-xs font-mono text-ink-900 focus:outline-none focus:ring-2 focus:ring-forest-600"
              />
              <button
                onClick={handleActivateLicense}
                className="px-4 py-2 bg-forest-800 text-white text-xs font-semibold rounded-lg hover:bg-forest-900 transition-colors"
              >
                Validate License
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
