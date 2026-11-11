'use client';

import React, { useState } from 'react';
import { useTelemetry } from '@/lib/telemetryContext';
import { Project } from '@/types';
import {
  Layers,
  Plus,
  Copy,
  Check,
  ExternalLink,
  Shield,
  ArrowUpRight,
  Filter,
  CheckCircle2,
  AlertTriangle,
  Globe,
  Radio,
  Code2,
} from 'lucide-react';

export function ProjectsView() {
  const { projects, setSelectedProjectId, setActiveTab, setOnboardingOpen, addToast } =
    useTelemetry();

  const [envFilter, setEnvFilter] = useState<string>('all');
  const [copiedKeyId, setCopiedKeyId] = useState<string | null>(null);

  const filteredProjects = projects.filter((p) => {
    if (envFilter === 'all') return true;
    return p.environment === envFilter;
  });

  const handleCopyKey = (key: string, id: string) => {
    navigator.clipboard.writeText(key);
    setCopiedKeyId(id);
    addToast({
      type: 'info',
      title: 'Ingestion Key Copied',
      message: 'Keep this credential secure. Use in server environment variables.',
    });
    setTimeout(() => setCopiedKeyId(null), 2000);
  };

  const handleOpenProject = (id: string) => {
    setSelectedProjectId(id);
    setActiveTab('overview');
  };

  const platformIcons: Record<Project['platform'], string> = {
    nextjs: '▲ Next.js',
    nodejs: '⬢ Node.js',
    react: '⚛ React',
    python: '🐍 Python',
    docker: '🐳 Docker',
    go: '🐹 Go',
  };

  return (
    <div className="space-y-6 animate-fadeIn pb-12">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-border">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-forest-700">
            <span>Project Fleet Management</span>
            <span className="text-ink-400">•</span>
            <span className="text-ink-500 font-normal">{projects.length} Total Applications</span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl text-ink-900 font-bold mt-1">
            Projects & Environments
          </h1>
          <p className="text-xs sm:text-sm text-ink-600 mt-1 max-w-2xl leading-relaxed">
            Centralized multi-tenant project registry. Connect 1, 5, or 100 applications under your organization with isolated ingestion credentials.
          </p>
        </div>

        <button
          onClick={() => setOnboardingOpen(true)}
          className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-forest-800 text-paper-100 hover:bg-forest-900 text-xs font-semibold shadow-sm transition-colors self-start md:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Connect New Application</span>
        </button>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-1 bg-white border border-border rounded-lg p-1 shadow-2xs">
          {['all', 'production', 'staging', 'development'].map((env) => (
            <button
              key={env}
              onClick={() => setEnvFilter(env)}
              className={`px-3 py-1 text-xs rounded-md capitalize font-medium transition-colors ${
                envFilter === env
                  ? 'bg-forest-800 text-white font-semibold'
                  : 'text-ink-600 hover:bg-paper-100'
              }`}
            >
              {env}
            </button>
          ))}
        </div>

        <span className="text-xs text-ink-500">
          Showing <strong>{filteredProjects.length}</strong> of {projects.length} applications
        </span>
      </div>

      {/* Projects Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {filteredProjects.map((proj) => {
          const isHealthy = proj.status === 'healthy';
          return (
            <div
              key={proj.id}
              className="p-5 rounded-xl bg-white border border-border shadow-soft card-hover flex flex-col justify-between"
            >
              <div>
                {/* Header row */}
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={`w-2.5 h-2.5 rounded-full ${
                        isHealthy ? 'bg-forest-600' : 'bg-coral-500'
                      }`}
                    />
                    <h3 className="font-display text-base font-bold text-ink-900 hover:text-forest-800 cursor-pointer" onClick={() => handleOpenProject(proj.id)}>
                      {proj.name}
                    </h3>
                  </div>
                  <span
                    className={`text-[10px] uppercase font-mono font-semibold px-2 py-0.5 rounded ${
                      proj.environment === 'production'
                        ? 'bg-forest-100 text-forest-800'
                        : 'bg-paper-200 text-ink-700'
                    }`}
                  >
                    {proj.environment}
                  </span>
                </div>

                {/* Subtitle & Domain */}
                <div className="mt-2 flex items-center justify-between text-xs text-ink-500">
                  <span className="font-mono text-[11px] text-ink-600">
                    {platformIcons[proj.platform]}
                  </span>
                  <span className="text-[11px] text-forest-700 flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3 text-forest-600" /> {proj.domain}
                  </span>
                </div>

                {/* Metric Tiles */}
                <div className="mt-4 grid grid-cols-3 gap-2 p-2.5 rounded-lg bg-paper-50 border border-border-subtle text-center">
                  <div>
                    <div className="text-[10px] text-ink-500 font-semibold uppercase">Uptime</div>
                    <div className="font-display text-sm font-bold text-ink-900 mt-0.5 tabular-nums">
                      {proj.uptime}%
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-ink-500 font-semibold uppercase">p95 Latency</div>
                    <div className="font-display text-sm font-bold text-ink-900 mt-0.5 tabular-nums">
                      {proj.p95Latency}ms
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-ink-500 font-semibold uppercase">Error Rate</div>
                    <div className="font-display text-sm font-bold text-ink-900 mt-0.5 tabular-nums">
                      {proj.errorRate}%
                    </div>
                  </div>
                </div>

                {/* Ingestion Key copy bar */}
                <div className="mt-4 pt-3 border-t border-border-subtle">
                  <div className="flex items-center justify-between text-[11px] text-ink-500 mb-1">
                    <span>Ingestion API Key</span>
                    <span className="font-mono text-[10px]">Active</span>
                  </div>
                  <div className="flex items-center gap-1.5 p-1.5 bg-paper-100 rounded-lg border border-border">
                    <span className="font-mono text-[10px] text-ink-600 truncate flex-1 px-1">
                      {proj.ingestionKey.substring(0, 18)}••••••••
                    </span>
                    <button
                      onClick={() => handleCopyKey(proj.ingestionKey, proj.id)}
                      className="p-1 rounded text-ink-500 hover:text-ink-900 hover:bg-white transition-colors"
                      title="Copy Key"
                    >
                      {copiedKeyId === proj.id ? (
                        <Check className="w-3.5 h-3.5 text-forest-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>
              </div>

              {/* Bottom Actions */}
              <div className="mt-5 pt-3 border-t border-border-subtle flex items-center justify-between">
                <span className="text-[11px] text-ink-400">
                  Last active: {proj.lastActive}
                </span>
                <button
                  onClick={() => handleOpenProject(proj.id)}
                  className="flex items-center gap-1 text-xs text-forest-800 font-semibold hover:text-forest-950 transition-colors"
                >
                  <span>Open Metrics</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
