'use client';

import React, { useState } from 'react';
import { useTelemetry } from '@/lib/telemetryContext';
import { Project } from '@/types';
import { hasPermission } from '@/lib/rbac';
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
  Pause,
  Play,
  Trash2,
  RefreshCw,
  Key,
  Calendar,
} from 'lucide-react';

export function ProjectsView() {
  const {
    projects,
    currentUser,
    setSelectedProjectId,
    setActiveTab,
    setOnboardingOpen,
    toggleProjectPause,
    rotateProjectKey,
    updateProjectRotationPolicy,
    deleteProject,
    addToast,
  } = useTelemetry();

  const canCreate = hasPermission(currentUser.role, 'project:create');
  const canDelete = hasPermission(currentUser.role, 'project:delete');
  const canPause = hasPermission(currentUser.role, 'project:pause');
  const canRotate = hasPermission(currentUser.role, 'settings:save') || canCreate;

  const [envFilter, setEnvFilter] = useState<string>('all');
  const [copiedKeyId, setCopiedKeyId] = useState<string | null>(null);
  const [rotatingId, setRotatingId] = useState<string | null>(null);

  const handleTogglePause = async (id: string) => {
    await toggleProjectPause(id);
  };

  const handleRotateKey = async (id: string, name: string) => {
    if (
      !confirm(
        `Rotate ingestion key for "${name}"? A new primary key will be generated and the current key will remain as a secondary key. Update clients before it is revoked or replaced. This does not guarantee uninterrupted ingestion.`
      )
    ) {
      return;
    }
    setRotatingId(id);
    await rotateProjectKey(id, true);
    setRotatingId(null);
  };

  const handleScheduleChange = async (
    id: string,
    schedule: 'none' | 'daily' | 'weekly' | 'monthly' | '90days'
  ) => {
    await updateProjectRotationPolicy(id, {
      rotationSchedule: schedule,
      autoRotate: schedule !== 'none',
    });
  };

  const handleDeleteProject = async (id: string, name: string) => {
    if (
      !confirm(
        `Are you sure you want to permanently delete "${name}"? All associated logs, metrics, and traces will be erased.`
      )
    ) {
      return;
    }
    await deleteProject(id);
  };

  const filteredProjects = projects.filter((p) => {
    if (envFilter === 'all') return true;
    return p.environment === envFilter;
  });

  const handleCopyKey = async (key: string, id: string) => {
    try {
      await navigator.clipboard.writeText(key);
    } catch {
      addToast({
        type: 'warning',
        title: 'Clipboard unavailable',
        message: 'Select and copy the key manually.',
      });
      return;
    }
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
            Connect applications with one ingestion key per project. The shared operator credential
            provides access to all projects in this workspace.
          </p>
        </div>

        {canCreate ? (
          <button
            onClick={() => setOnboardingOpen(true)}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-forest-800 text-paper-100 hover:bg-forest-900 text-xs font-semibold shadow-sm transition-colors self-start md:self-auto"
          >
            <Plus className="w-4 h-4" />
            <span>Connect New Application</span>
          </button>
        ) : (
          <div className="text-xs px-3 py-1.5 rounded-lg bg-paper-100 border border-border text-ink-500 font-medium">
            Role: {currentUser.role} (Read-only fleet)
          </div>
        )}
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="grid grid-cols-2 w-full sm:w-auto sm:flex items-center gap-1 bg-white border border-border rounded-lg p-1 shadow-2xs">
          {['all', 'production', 'staging', 'development'].map((env) => (
            <button
              key={env}
              aria-pressed={envFilter === env}
              onClick={() => setEnvFilter(env)}
              className={`min-h-11 px-2 sm:px-3 py-1 text-xs rounded-md capitalize font-medium transition-colors ${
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
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,18rem),1fr))] gap-5">
        {filteredProjects.length === 0 ? (
          <div className="col-span-full py-16 px-6 text-center border-2 border-dashed border-border rounded-2xl bg-paper-50 flex flex-col items-center justify-center">
            <div className="w-12 h-12 rounded-full bg-forest-50 border border-forest-200 flex items-center justify-center text-forest-800 mb-3">
              <Plus className="w-6 h-6" />
            </div>
            <h3 className="font-display text-lg font-bold text-ink-900">
              No applications registered
            </h3>
            <p className="text-xs text-ink-600 max-w-md mx-auto mt-1 mb-5">
              Connect your first application to get an isolated ingestion key, track Web Vitals, and
              inspect real-time logs.
            </p>
            <button
              onClick={() => setOnboardingOpen(true)}
              className="px-4 py-2 rounded-lg bg-forest-800 text-paper-100 hover:bg-forest-900 text-xs font-semibold shadow-sm inline-flex items-center gap-1.5 transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Connect First Application</span>
            </button>
          </div>
        ) : (
          filteredProjects.map((proj) => {
            const isPaused = proj.status === 'paused';
            const isHealthy = proj.status === 'healthy';
            return (
              <div
                key={proj.id}
                className={`min-w-0 [overflow-wrap:anywhere] p-4 sm:p-5 rounded-xl bg-white border shadow-soft card-hover flex flex-col justify-between transition-all ${
                  isPaused ? 'border-sand-300 opacity-80' : 'border-border'
                }`}
              >
                <div>
                  {/* Header row */}
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={`w-2.5 h-2.5 rounded-full ${
                          isPaused ? 'bg-sand-500' : isHealthy ? 'bg-forest-600' : 'bg-coral-500'
                        }`}
                      />
                      <h3
                        className="font-display text-base font-bold text-ink-900 hover:text-forest-800 cursor-pointer"
                        onClick={() => handleOpenProject(proj.id)}
                      >
                        {proj.name}
                      </h3>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {isPaused && (
                        <span className="text-[10px] uppercase font-mono font-bold px-2 py-0.5 rounded bg-sand-100 text-sand-800 border border-sand-300">
                          Paused
                        </span>
                      )}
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
                  </div>

                  {/* Subtitle & Domain */}
                  <div className="mt-2 flex flex-wrap items-center gap-1 justify-between text-xs text-ink-500">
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
                      <div className="text-[10px] text-ink-500 font-semibold uppercase">
                        Req/s · 1m
                      </div>
                      <div className="font-display text-sm font-bold text-ink-900 mt-0.5 tabular-nums">
                        {proj.requestRate}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-ink-500 font-semibold uppercase">
                        p95 Latency
                      </div>
                      <div className="font-display text-sm font-bold text-ink-900 mt-0.5 tabular-nums">
                        {proj.requestRate ? proj.p95Latency + 'ms' : '—'}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-ink-500 font-semibold uppercase">
                        Error Rate
                      </div>
                      <div className="font-display text-sm font-bold text-ink-900 mt-0.5 tabular-nums">
                        {proj.requestRate ? proj.errorRate + '%' : '—'}
                      </div>
                    </div>
                  </div>

                  {/* Ingestion Key & Automated Rotation Schedule */}
                  <div className="mt-4 pt-3 border-t border-border-subtle space-y-2">
                    <div className="flex items-center justify-between text-[11px] text-ink-500">
                      <span className="flex items-center gap-1 font-medium">
                        <Key className="w-3 h-3 text-forest-700" />
                        <span>Ingestion API Key</span>
                      </span>
                      <span className="font-mono text-[10px] text-forest-700 bg-forest-50 border border-forest-200 px-1.5 py-0.5 rounded">
                        Active
                      </span>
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

                    {/* Secondary Grace-Period Key if Present */}
                    {proj.secondaryKey && (
                      <div className="flex items-center justify-between p-1.5 bg-sage-50/60 rounded-lg border border-sage-200 text-[10px] text-forest-800">
                        <span className="truncate flex-1 font-mono">
                          Grace Key: {proj.secondaryKey.substring(0, 14)}••••
                        </span>
                        <button
                          onClick={() => handleCopyKey(proj.secondaryKey!, `${proj.id}-secondary`)}
                          className="p-0.5 text-forest-700 hover:text-forest-900"
                          title="Copy Secondary Key"
                        >
                          {copiedKeyId === `${proj.id}-secondary` ? (
                            <Check className="w-3 h-3" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                        </button>
                      </div>
                    )}

                    {/* Key Rotation Policy Controls */}
                    <div className="flex flex-wrap gap-1.5 items-center justify-between pt-1.5 text-[11px]">
                      <div className="flex items-center gap-1 text-ink-600">
                        <Calendar className="w-3 h-3 text-ink-400" />
                        <span className="text-[10px] font-medium">Rotation:</span>
                        <select
                          aria-label={`Key rotation for ${proj.name}`}
                          value={proj.rotationSchedule || 'none'}
                          disabled={!canRotate}
                          onChange={(e) =>
                            handleScheduleChange(
                              proj.id,
                              e.target.value as 'none' | 'daily' | 'weekly' | 'monthly' | '90days'
                            )
                          }
                          className="text-[10px] font-mono bg-paper-50 border border-border rounded px-1.5 py-0.5 text-ink-800 focus:outline-none focus:border-forest-600"
                        >
                          <option value="none">Manual</option>
                          <option value="daily">Daily</option>
                          <option value="weekly">Weekly (7d)</option>
                          <option value="monthly">Monthly (30d)</option>
                          <option value="90days">Quarterly (90d)</option>
                        </select>
                      </div>

                      {canRotate && (
                        <button
                          onClick={() => handleRotateKey(proj.id, proj.name)}
                          disabled={rotatingId === proj.id}
                          className="flex items-center gap-1 text-[10px] font-semibold text-forest-800 hover:text-forest-950 px-2 py-0.5 rounded bg-forest-50 border border-forest-200 hover:bg-forest-100 transition-colors"
                          title="Rotate key immediately (with secondary grace period)"
                        >
                          <RefreshCw
                            className={`w-2.5 h-2.5 ${rotatingId === proj.id ? 'animate-spin' : ''}`}
                          />
                          <span>Rotate Key</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Bottom Actions */}
                <div className="mt-5 pt-3 border-t border-border-subtle flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    {canPause && (
                      <button
                        onClick={() => handleTogglePause(proj.id)}
                        className={`flex items-center gap-1 text-[11px] font-medium px-2 py-1 rounded-md border transition-colors ${
                          isPaused
                            ? 'border-forest-600 bg-forest-50 text-forest-800 hover:bg-forest-100'
                            : 'border-border bg-paper-100 text-ink-700 hover:bg-paper-200'
                        }`}
                        title={
                          isPaused
                            ? 'Resume live telemetry ingestion'
                            : 'Temporarily drop incoming telemetry'
                        }
                      >
                        {isPaused ? (
                          <Play className="w-3 h-3 text-forest-700" />
                        ) : (
                          <Pause className="w-3 h-3 text-ink-500" />
                        )}
                        <span>{isPaused ? 'Resume' : 'Pause'}</span>
                      </button>
                    )}

                    {canDelete && (
                      <button
                        onClick={() => handleDeleteProject(proj.id, proj.name)}
                        className="p-1 rounded text-ink-400 hover:text-coral-600 hover:bg-coral-50 transition-colors"
                        title="Delete project permanently"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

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
          })
        )}
      </div>
    </div>
  );
}
