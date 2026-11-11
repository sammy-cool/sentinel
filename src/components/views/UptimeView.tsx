'use client';

import React from 'react';
import { useTelemetry } from '@/lib/telemetryContext';
import {
  Radio,
  Globe,
  ShieldCheck,
  Clock,
  CheckCircle2,
  AlertTriangle,
  ArrowUpRight,
  RefreshCw,
} from 'lucide-react';

export function UptimeView() {
  const { probes, projects, selectedProjectId } = useTelemetry();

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
            Independent global synthetic health checks, TLS certificate expiry verification, DNS propagation, and automated alert triggers.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-forest-700 bg-forest-50 border border-forest-200 px-3 py-1.5 rounded-lg flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-forest-600" />
            All 6 Regional Probes Operational
          </span>
        </div>
      </div>

      {/* Target Site & 90-Day Calendar Bar */}
      <div className="p-5 bg-white rounded-xl border border-border shadow-soft space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-border">
          <div>
            <span className="text-xs text-ink-500 font-medium">Monitored Target</span>
            <div className="font-display text-lg font-bold text-ink-900 mt-0.5">
              https://{selectedProject.domain}
            </div>
          </div>
          <div className="text-right">
            <span className="text-xs text-ink-500 font-medium">Rolling 90-Day Uptime</span>
            <div className="font-display text-2xl font-bold text-forest-800 tabular-nums">
              99.98%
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
                  d.status === 'healthy' ? 'bg-forest-600 hover:bg-forest-700' : 'bg-sand-400 hover:bg-sand-500'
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
              64 <span className="text-sm font-sans font-normal text-ink-500">days left</span>
            </div>
            <p className="text-xs text-ink-600 mt-1">
              Issued by Let&apos;s Encrypt Authority X3. Auto-renewal alert set at 14 days.
            </p>
          </div>
          <div className="mt-4 pt-3 border-t border-border-subtle text-[11px] text-forest-700 font-medium">
            ✓ TLS 1.3 protocol enforced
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
              34 <span className="text-sm font-sans font-normal text-ink-500">ms avg</span>
            </div>
            <div className="text-xs text-ink-600 mt-2 space-y-1 font-mono text-[11px]">
              <div className="flex justify-between"><span>DNS Lookup:</span><span>4.2ms</span></div>
              <div className="flex justify-between"><span>TCP Handshake:</span><span>12.4ms</span></div>
              <div className="flex justify-between"><span>TLS Negotiation:</span><span>17.4ms</span></div>
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-border-subtle text-[11px] text-forest-700 font-medium">
            ✓ Anycast routing active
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

      {/* Global Regional Probes Table */}
      <div className="p-5 bg-white rounded-xl border border-border shadow-soft">
        <h3 className="font-display text-base font-semibold text-ink-900 mb-1">
          Active Global Probes Status
        </h3>
        <p className="text-xs text-ink-500 mb-4">
          Response latency and certificate health as observed from international edge locations.
        </p>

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
                <span className="w-2.5 h-2.5 rounded-full bg-forest-600" />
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
      </div>
    </div>
  );
}
