'use client';

import React from 'react';
import { useParams } from 'next/navigation';
import { INITIAL_PROJECTS, INITIAL_METRICS, INITIAL_INCIDENTS } from '@/lib/mockData';
import { BrandLogo } from '@/components/ui/BrandLogo';
import { CheckCircle2, ArrowUpRight, Zap, Shield, AlertTriangle } from 'lucide-react';

export default function EmbeddedDashboardPage() {
  const params = useParams();
  const projectId = (params?.projectId as string) || 'proj-1';

  const project =
    INITIAL_PROJECTS.find((p) => p.id === projectId || p.slug === projectId) ||
    INITIAL_PROJECTS[0];

  const activeIncidents = INITIAL_INCIDENTS.filter((i) => i.status !== 'resolved');

  return (
    <div className="bg-background text-ink-900 p-4 min-h-screen font-sans selection:bg-forest-100">
      <div className="max-w-4xl mx-auto space-y-4">
        {/* Compact Header */}
        <div className="flex items-center justify-between pb-3 border-b border-border bg-white p-3 rounded-xl shadow-2xs">
          <div className="flex items-center gap-2.5">
            <span className="w-2.5 h-2.5 rounded-full bg-forest-600 animate-pulse" />
            <div>
              <h2 className="text-sm font-bold text-ink-900">{project.name}</h2>
              <span className="text-[10px] text-ink-500 font-mono">
                {project.domain} • {project.environment.toUpperCase()}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[10px] text-forest-700 font-semibold px-2 py-0.5 rounded bg-forest-50 border border-forest-200">
              Uptime: {project.uptime}%
            </span>
            <BrandLogo size="sm" />
          </div>
        </div>

        {/* 3 Metric Badges */}
        <div className="grid grid-cols-3 gap-3">
          <div className="p-3 bg-white rounded-xl border border-border shadow-2xs">
            <span className="text-[10px] text-ink-500 uppercase font-semibold">p95 Latency</span>
            <div className="font-display text-xl font-bold text-ink-900 mt-0.5 tabular-nums">
              {project.p95Latency}ms
            </div>
            <span className="text-[10px] text-forest-700">Optimal response</span>
          </div>

          <div className="p-3 bg-white rounded-xl border border-border shadow-2xs">
            <span className="text-[10px] text-ink-500 uppercase font-semibold">Throughput</span>
            <div className="font-display text-xl font-bold text-ink-900 mt-0.5 tabular-nums">
              {project.requestRate} req/s
            </div>
            <span className="text-[10px] text-forest-700">+12% traffic</span>
          </div>

          <div className="p-3 bg-white rounded-xl border border-border shadow-2xs">
            <span className="text-[10px] text-ink-500 uppercase font-semibold">Error Rate</span>
            <div className="font-display text-xl font-bold text-ink-900 mt-0.5 tabular-nums">
              {project.errorRate}%
            </div>
            <span className="text-[10px] text-forest-700">Within SLO limits</span>
          </div>
        </div>

        {/* Live Sparkline */}
        <div className="p-4 bg-white rounded-xl border border-border shadow-2xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-ink-700">24-Hour Traffic Curve</span>
            <span className="text-[10px] font-mono text-ink-400">Live Ingestion</span>
          </div>

          <div className="h-16 w-full flex items-end gap-1.5 pt-2">
            {INITIAL_METRICS.map((m, idx) => {
              const heightPercent = Math.max(15, Math.round((m.requests / 3000) * 100));
              const isSpike = idx === 7;
              return (
                <div
                  key={idx}
                  className={`flex-1 rounded-t-sm transition-all ${
                    isSpike ? 'bg-coral-500' : 'bg-forest-600 hover:bg-forest-700'
                  }`}
                  style={{ height: `${heightPercent}%` }}
                  title={`${m.timestamp}: ${m.requests} req/s`}
                />
              );
            })}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between text-[10px] text-ink-400 px-1">
          <span>Powered by Sentinel Observability Embed Engine</span>
          <span>Verified Multi-Tenant Scope</span>
        </div>
      </div>
    </div>
  );
}
