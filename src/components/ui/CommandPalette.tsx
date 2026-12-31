'use client';

import React, { useState, useEffect } from 'react';
import { useTelemetry } from '@/lib/telemetryContext';
import {
  Search,
  Activity,
  Layers,
  Globe,
  Server,
  Zap,
  Database,
  FileText,
  GitBranch,
  AlertOctagon,
  Radio,
  AlertTriangle,
  Sparkles,
  BarChart3,
  BookOpen,
  Code2,
  Users,
  Settings,
  CreditCard,
  Palette,
  X,
  ArrowRight,
} from 'lucide-react';
import { hasPermission } from '@/lib/rbac';
import { ActiveTab } from '@/types';

export function CommandPalette() {
  const { commandPaletteOpen } = useTelemetry();
  return commandPaletteOpen ? <CommandDialog /> : null;
}

function CommandDialog() {
  const {
    isSandboxMode,
    setCommandPaletteOpen,
    setActiveTab,
    projects,
    incidents = [],
    errors = [],
    setSelectedProjectId,
    triggerSimulatedAnomaly,
    setOnboardingOpen,
    currentUser,
  } = useTelemetry();

  const [query, setQuery] = useState('');

  const dialog = React.useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const panel = dialog.current;
    if (!panel) return;
    if (typeof panel.showModal === 'function') panel.showModal();
    else panel.open = true;
    panel.querySelector('input')?.focus();
    return () => panel.close?.();
  }, []);
  const canCreate = hasPermission(currentUser.role, 'project:create');
  const canSimulate = isSandboxMode && hasPermission(currentUser.role, 'settings:prune');

  const activeIncidentsCount = incidents.filter((i) => i.status !== 'resolved').length;

  const navigationItems: {
    id: ActiveTab;
    label: string;
    category: string;
    icon: React.ReactNode;
  }[] = [
    {
      id: 'overview',
      label: 'Workspace Overview',
      category: 'Views',
      icon: <Activity className="w-4 h-4" />,
    },
    {
      id: 'projects',
      label: 'All Projects & Environments',
      category: 'Views',
      icon: <Layers className="w-4 h-4" />,
    },
    {
      id: 'rum',
      label: 'Real User Monitoring (RUM)',
      category: 'Observability',
      icon: <Globe className="w-4 h-4" />,
    },
    {
      id: 'servers',
      label: 'Servers & Node Fleet',
      category: 'Observability',
      icon: <Server className="w-4 h-4" />,
    },
    {
      id: 'api',
      label: 'API Performance & Latency',
      category: 'Observability',
      icon: <Zap className="w-4 h-4" />,
    },
    {
      id: 'database',
      label: 'Database & Connection Pools',
      category: 'Observability',
      icon: <Database className="w-4 h-4" />,
    },
    {
      id: 'logs',
      label: 'Logs Explorer',
      category: 'Observability',
      icon: <FileText className="w-4 h-4" />,
    },
    {
      id: 'traces',
      label: 'Distributed Tracing & Waterfall',
      category: 'Observability',
      icon: <GitBranch className="w-4 h-4" />,
    },
    {
      id: 'errors',
      label: 'Errors & Exceptions Grouping',
      category: 'Observability',
      icon: <AlertOctagon className="w-4 h-4" />,
    },
    {
      id: 'uptime',
      label: 'Uptime & Synthetics Probes',
      category: 'Observability',
      icon: <Radio className="w-4 h-4" />,
    },
    {
      id: 'ai',
      label: 'Sentinel AI & RCA Insights',
      category: 'Intelligence',
      icon: <Sparkles className="w-4 h-4" />,
    },
    {
      id: 'incidents',
      label: `Incident Command & Triage (${activeIncidentsCount} active)`,
      category: 'Operations',
      icon: <AlertTriangle className="w-4 h-4" />,
    },
    {
      id: 'alerts',
      label: 'Alert Rules & On-Call Rotation',
      category: 'Operations',
      icon: <Radio className="w-4 h-4" />,
    },
    {
      id: 'analytics',
      label: 'Custom Dashboards & Metrics',
      category: 'Operations',
      icon: <BarChart3 className="w-4 h-4" />,
    },
    {
      id: 'reports',
      label: 'Telemetry Reports & Recorded Status',
      category: 'Operations',
      icon: <BookOpen className="w-4 h-4" />,
    },
    {
      id: 'integrations',
      label: 'Developer SDKs & Ingestion Keys',
      category: 'Developer',
      icon: <Code2 className="w-4 h-4" />,
    },
    {
      id: 'team',
      label: 'Team directory & role labels',
      category: 'Settings',
      icon: <Users className="w-4 h-4" />,
    },
    {
      id: 'settings',
      label: 'Privacy, PII & Retention',
      category: 'Settings',
      icon: <Settings className="w-4 h-4" />,
    },
    {
      id: 'billing',
      label: 'Billing, Quota & Self-Hosted',
      category: 'Settings',
      icon: <CreditCard className="w-4 h-4" />,
    },
    {
      id: 'design-system',
      label: 'Design System & Component Showcase',
      category: 'Design',
      icon: <Palette className="w-4 h-4" />,
    },
  ];

  const filteredNav = navigationItems.filter(
    (item) =>
      item.label.toLowerCase().includes(query.toLowerCase()) ||
      item.category.toLowerCase().includes(query.toLowerCase())
  );

  const filteredProjects = projects.filter((p) =>
    p.name.toLowerCase().includes(query.toLowerCase())
  );

  const filteredIncidents = query.trim()
    ? incidents.filter(
        (i) =>
          i.title.toLowerCase().includes(query.toLowerCase()) ||
          i.service.toLowerCase().includes(query.toLowerCase())
      )
    : [];

  const filteredErrors = query.trim()
    ? errors.filter(
        (e) =>
          e.type.toLowerCase().includes(query.toLowerCase()) ||
          e.message.toLowerCase().includes(query.toLowerCase()) ||
          e.service.toLowerCase().includes(query.toLowerCase())
      )
    : [];

  const handleSelectTab = (tab: ActiveTab) => {
    setActiveTab(tab);
    setCommandPaletteOpen(false);
  };

  const handleSelectProject = (id: string) => {
    setSelectedProjectId(id);
    setActiveTab('overview');
    setCommandPaletteOpen(false);
  };

  return (
    <dialog
      ref={dialog}
      aria-label="Search workspace"
      onCancel={() => setCommandPaletteOpen(false)}
      className="m-auto w-[calc(100%-2rem)] max-w-xl p-0 rounded-xl backdrop:bg-ink-900/30 backdrop:backdrop-blur-sm"
    >
      <div className="fixed inset-0" onClick={() => setCommandPaletteOpen(false)} />
      <div className="relative w-full max-w-xl bg-white rounded-xl shadow-2xl border border-border overflow-hidden z-10 flex flex-col max-h-[75vh]">
        {/* Search Input */}
        <div className="flex items-center px-4 py-3.5 border-b border-border bg-paper-50">
          <Search className="w-4 h-4 text-ink-600 mr-3 flex-shrink-0" />
          <input
            type="text"
            placeholder="Type a command, view, or project... (e.g. 'API', 'Logs', 'AI')"
            className="w-full bg-transparent text-sm text-ink-900 placeholder-ink-400 focus:outline-none"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search views, projects, incidents and errors"
          />
          <button
            onClick={() => setCommandPaletteOpen(false)}
            className="min-h-11 min-w-11 text-xs text-ink-600 hover:text-ink-700 bg-paper-200 px-1.5 py-0.5 rounded font-mono"
          >
            ESC
          </button>
        </div>

        {/* Results List */}
        <div className="overflow-y-auto p-2 divide-y divide-border-subtle">
          {/* Quick Actions */}
          {canCreate && (
            <div className="py-2">
              <div className="text-[10px] font-semibold tracking-wider uppercase text-ink-600 px-3 py-1">
                Actions
              </div>
              <button
                onClick={() => {
                  setOnboardingOpen(true);
                  setCommandPaletteOpen(false);
                }}
                className="w-full min-h-11 flex items-center justify-between px-3 py-2 rounded-lg text-xs text-ink-800 hover:bg-forest-50 hover:text-forest-800 transition-colors group"
              >
                <span className="flex items-center gap-2.5 font-medium">
                  <span className="p-1 rounded bg-forest-100 text-forest-700">+</span>
                  Create New Project
                </span>
                <ArrowRight className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 transition-opacity" />
              </button>
              {canSimulate && (
                <button
                  onClick={() => {
                    triggerSimulatedAnomaly();
                    setCommandPaletteOpen(false);
                  }}
                  className="w-full min-h-11 flex items-center justify-between px-3 py-2 rounded-lg text-xs text-ink-800 hover:bg-coral-50 hover:text-coral-700 transition-colors group"
                >
                  <span className="flex items-center gap-2.5 font-medium">
                    <span className="p-1 rounded bg-coral-100 text-coral-700">⚡</span>
                    Inject Simulated Anomaly Spike
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 transition-opacity" />
                </button>
              )}
            </div>
          )}

          {/* Navigation Items */}
          <div className="py-2">
            <div className="text-[10px] font-semibold tracking-wider uppercase text-ink-600 px-3 py-1">
              Modules & Dashboards
            </div>
            {filteredNav.map((item) => (
              <button
                key={item.id}
                onClick={() => handleSelectTab(item.id)}
                className="w-full min-h-11 flex items-center justify-between px-3 py-2 rounded-lg text-xs text-ink-800 hover:bg-paper-100 hover:text-ink-900 transition-colors group"
              >
                <div className="flex items-center gap-2.5">
                  <span className="text-ink-500 group-hover:text-forest-700 transition-colors">
                    {item.icon}
                  </span>
                  <span className="font-medium">{item.label}</span>
                </div>
                <span className="text-[11px] text-ink-600 font-normal">{item.category}</span>
              </button>
            ))}
          </div>

          {/* Projects filter */}
          {filteredProjects.length > 0 && (
            <div className="py-2">
              <div className="text-[10px] font-semibold tracking-wider uppercase text-ink-600 px-3 py-1">
                Connected Projects
              </div>
              {filteredProjects.map((p) => (
                <button
                  key={p.id}
                  onClick={() => handleSelectProject(p.id)}
                  className="w-full min-h-11 flex items-center justify-between px-3 py-2 rounded-lg text-xs text-ink-800 hover:bg-paper-100 transition-colors"
                >
                  <div className="flex items-center gap-2">
                    <span
                      className={`w-2 h-2 rounded-full ${
                        p.status === 'healthy' ? 'bg-forest-500' : 'bg-coral-500'
                      }`}
                    />
                    <span className="font-medium">{p.name}</span>
                    <span className="text-[10px] text-ink-600 uppercase font-mono">
                      {p.platform}
                    </span>
                  </div>
                  <span className="text-[11px] text-forest-700 font-mono">{p.uptime}%</span>
                </button>
              ))}
            </div>
          )}

          {/* Active Incidents match */}
          {filteredIncidents.length > 0 && (
            <div className="py-2">
              <div className="text-[10px] font-semibold tracking-wider uppercase text-coral-700 px-3 py-1">
                Matching Incidents ({filteredIncidents.length})
              </div>
              {filteredIncidents.map((inc) => (
                <button
                  key={inc.id}
                  onClick={() => {
                    setActiveTab('incidents');
                    setCommandPaletteOpen(false);
                  }}
                  className="w-full min-h-11 flex items-center justify-between px-3 py-2 rounded-lg text-xs text-ink-800 hover:bg-coral-50 transition-colors"
                >
                  <div className="flex items-center gap-2 truncate">
                    <AlertTriangle className="w-3.5 h-3.5 text-coral-600 flex-shrink-0" />
                    <span className="font-medium truncate">{inc.title}</span>
                    <span className="text-[10px] text-ink-600 font-mono flex-shrink-0">
                      {inc.service}
                    </span>
                  </div>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-coral-100 text-coral-800 font-bold uppercase ml-2 flex-shrink-0">
                    {inc.severity}
                  </span>
                </button>
              ))}
            </div>
          )}

          {/* Tracked Errors match */}
          {filteredErrors.length > 0 && (
            <div className="py-2">
              <div className="text-[10px] font-semibold tracking-wider uppercase text-amber-700 px-3 py-1">
                Matching Exceptions ({filteredErrors.length})
              </div>
              {filteredErrors.map((err) => (
                <button
                  key={err.id}
                  onClick={() => {
                    setActiveTab('errors');
                    setCommandPaletteOpen(false);
                  }}
                  className="w-full min-h-11 flex items-center justify-between px-3 py-2 rounded-lg text-xs text-ink-800 hover:bg-amber-50 transition-colors"
                >
                  <div className="flex items-center gap-2 truncate">
                    <AlertOctagon className="w-3.5 h-3.5 text-amber-600 flex-shrink-0" />
                    <span className="font-semibold text-ink-900 truncate">{err.type}:</span>
                    <span className="text-ink-600 truncate">{err.message}</span>
                  </div>
                  <span className="text-[10px] text-ink-500 font-mono ml-2 flex-shrink-0">
                    {err.occurrences}x
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 py-2.5 border-t border-border bg-paper-50 flex items-center justify-between text-[11px] text-ink-500">
          <div className="flex items-center gap-3">
            <span>Tab to navigate</span>
            <span>↵ to select</span>
          </div>
          <span>{currentUser?.name || 'Workspace'}</span>
        </div>
      </div>
    </dialog>
  );
}
