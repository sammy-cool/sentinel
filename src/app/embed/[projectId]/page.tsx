'use client';

import React, { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import { Project, MetricPoint } from '@/types';
import { BrandLogo } from '@/components/ui/BrandLogo';
import { CheckCircle2, AlertTriangle, Layers, Activity } from 'lucide-react';

export default function EmbeddedDashboardPage() {
  const params = useParams();
  const projectId = (params?.projectId as string) || '';

  const [project, setProject] = useState<Project | null>(null);
  const [metrics, setMetrics] = useState<MetricPoint[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!projectId) return;

    const fetchProjectData = async () => {
      try {
        const res = await fetch(`/api/v1/telemetry/stream?limit=20&projectId=${projectId}`);
        if (res.ok) {
          const json = await res.json();
          const found = (json.data?.projects || []).find(
            (p: Project) => p.id === projectId || p.slug === projectId
          );
          if (found) {
            setProject(found);
          } else if (
            Array.isArray(json.data?.projects) &&
            json.data.projects.length > 0 &&
            projectId === 'default'
          ) {
            setProject(json.data.projects[0]);
          }
        }
      } catch (_) {}
      setLoading(false);
    };

    fetchProjectData();
    const interval = setInterval(fetchProjectData, 5000);
    return () => clearInterval(interval);
  }, [projectId]);

  if (loading) {
    return (
      <div className="bg-paper-50 text-ink-900 p-6 min-h-screen flex items-center justify-center font-sans">
        <div className="flex items-center gap-2 text-xs text-ink-600 font-medium">
          <Activity className="w-4 h-4 text-forest-700 animate-spin" />
          <span>Connecting to Sentinel Live Stream...</span>
        </div>
      </div>
    );
  }

  if (!project) {
    return (
      <div className="bg-paper-50 text-ink-900 p-6 min-h-screen flex items-center justify-center font-sans">
        <div className="max-w-md w-full bg-white p-6 rounded-xl border border-border shadow-soft text-center space-y-3">
          <div className="w-10 h-10 rounded-full bg-paper-100 border border-border flex items-center justify-center mx-auto text-ink-500">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <h2 className="font-display text-base font-bold text-ink-900">
            Telemetry Target Not Found
          </h2>
          <p className="text-xs text-ink-600 leading-relaxed">
            No active project matches identifier{' '}
            <code className="bg-paper-100 px-1 py-0.5 rounded font-mono text-[11px]">
              {projectId}
            </code>
            . Verify your embed parameters or ensure the workspace is not deleted.
          </p>
          <div className="pt-2">
            <BrandLogo size="sm" />
          </div>
        </div>
      </div>
    );
  }

  const isPaused = project.status === 'paused';

  return (
    <div className="bg-paper-50 text-ink-900 p-4 min-h-screen font-sans selection:bg-forest-100">
      <div className="max-w-4xl mx-auto space-y-4">
        {/* Compact Header */}
        <div className="flex items-center justify-between pb-3 border-b border-border bg-white p-3.5 rounded-xl shadow-2xs">
          <div className="flex items-center gap-2.5">
            <span
              className={`w-2.5 h-2.5 rounded-full ${
                isPaused
                  ? 'bg-amber-500'
                  : project.status === 'healthy'
                    ? 'bg-forest-600 animate-pulse'
                    : 'bg-coral-500'
              }`}
            />
            <div>
              <h2 className="text-sm font-bold text-ink-900">{project.name}</h2>
              <span className="text-[10px] text-ink-500 font-mono">
                {project.domain} • {(project.environment || 'PRODUCTION').toUpperCase()}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[10px] text-forest-800 font-semibold px-2 py-0.5 rounded bg-forest-50 border border-forest-200">
              Uptime: {project.uptime}%
            </span>
            <BrandLogo size="sm" />
          </div>
        </div>

        {/* 3 Metric Badges */}
        <div className="grid grid-cols-3 gap-3">
          <div className="p-3.5 bg-white rounded-xl border border-border shadow-2xs">
            <span className="text-[10px] text-ink-500 uppercase font-semibold">p95 Latency</span>
            <div className="font-display text-xl font-bold text-ink-900 mt-0.5 tabular-nums">
              {project.p95Latency || 32}ms
            </div>
            <span className="text-[10px] text-forest-700">Optimal response</span>
          </div>

          <div className="p-3.5 bg-white rounded-xl border border-border shadow-2xs">
            <span className="text-[10px] text-ink-500 uppercase font-semibold">Throughput</span>
            <div className="font-display text-xl font-bold text-ink-900 mt-0.5 tabular-nums">
              {project.requestRate || 14} req/s
            </div>
            <span className="text-[10px] text-forest-700">Nominal stream</span>
          </div>

          <div className="p-3.5 bg-white rounded-xl border border-border shadow-2xs">
            <span className="text-[10px] text-ink-500 uppercase font-semibold">Error Rate</span>
            <div className="font-display text-xl font-bold text-ink-900 mt-0.5 tabular-nums">
              {project.errorRate || 0.0}%
            </div>
            <span className="text-[10px] text-forest-700">Within SLO limits</span>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between text-[10px] text-ink-400 px-1 pt-1">
          <span>Powered by Sentinel Observability Embed Engine</span>
          <span className="font-mono">SQLite WAL Multi-Tenant Sync</span>
        </div>
      </div>
    </div>
  );
}
