'use client';

import React from 'react';
import { useTelemetry } from '@/lib/telemetryContext';
import { ActiveTab } from '@/types';
import {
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
  Sparkles,
  AlertTriangle,
  BarChart3,
  BookOpen,
  Code2,
  Users,
  Settings,
  CreditCard,
  Palette,
  ExternalLink,
  ChevronRight,
} from 'lucide-react';

interface SidebarItem {
  id: ActiveTab;
  label: string;
  icon: React.ReactNode;
  badge?: string | number;
  badgeVariant?: 'default' | 'coral' | 'forest';
}

interface SidebarSection {
  title: string;
  items: SidebarItem[];
}

export function Sidebar({ className = '' }: { className?: string }) {
  const { activeTab, setActiveTab, incidents, errors, projects, probes, team, servers } =
    useTelemetry();

  const activeIncidentsCount = incidents.filter((i) => i.status !== 'resolved').length;
  const activeErrorsCount = errors.filter((e) => e.status !== 'resolved').length;
  const probeUpRate = probes.length
    ? Math.round((probes.filter((p) => p.status !== 'down').length / probes.length) * 100)
    : 100;

  const sections: SidebarSection[] = [
    {
      title: 'Workspace',
      items: [
        { id: 'overview', label: 'Overview', icon: <Activity className="w-4 h-4" /> },
        {
          id: 'projects',
          label: 'Projects & Envs',
          icon: <Layers className="w-4 h-4" />,
          badge: projects.length > 0 ? projects.length : undefined,
        },
      ],
    },
    {
      title: 'Observability',
      items: [
        { id: 'rum', label: 'Real User (RUM)', icon: <Globe className="w-4 h-4" /> },
        {
          id: 'servers',
          label: 'Servers & Node Fleet',
          icon: <Server className="w-4 h-4" />,
          badge: servers.length > 0 ? servers.length : undefined,
        },
        { id: 'api', label: 'API Performance', icon: <Zap className="w-4 h-4" /> },
        { id: 'database', label: 'Databases & Pools', icon: <Database className="w-4 h-4" /> },
        {
          id: 'logs',
          label: 'Logs Explorer',
          icon: <FileText className="w-4 h-4" />,
          badge: 'Live',
        },
        { id: 'traces', label: 'Distributed Tracing', icon: <GitBranch className="w-4 h-4" /> },
        {
          id: 'errors',
          label: 'Errors & Exceptions',
          icon: <AlertOctagon className="w-4 h-4" />,
          badge: activeErrorsCount,
          badgeVariant: 'coral',
        },
        {
          id: 'uptime',
          label: 'Uptime & Synthetics',
          icon: <Radio className="w-4 h-4" />,
          badge: `${probeUpRate}%`,
        },
      ],
    },
    {
      title: 'Intelligence',
      items: [
        {
          id: 'ai',
          label: 'Sentinel AI & RCA',
          icon: <Sparkles className="w-4 h-4 text-forest-700" />,
          badge: 'Insight',
          badgeVariant: 'forest',
        },
      ],
    },
    {
      title: 'Operations',
      items: [
        {
          id: 'incidents',
          label: 'Incidents',
          icon: <AlertTriangle className="w-4 h-4" />,
          badge: activeIncidentsCount > 0 ? activeIncidentsCount : undefined,
          badgeVariant: 'coral',
        },
        { id: 'alerts', label: 'Alerts & On-Call', icon: <Radio className="w-4 h-4" /> },
        { id: 'analytics', label: 'Custom Dashboards', icon: <BarChart3 className="w-4 h-4" /> },
        { id: 'reports', label: 'Reports & Status', icon: <BookOpen className="w-4 h-4" /> },
      ],
    },
    {
      title: 'Developer',
      items: [
        { id: 'integrations', label: 'SDK & Integrations', icon: <Code2 className="w-4 h-4" /> },
      ],
    },
    {
      title: 'System & Governance',
      items: [
        {
          id: 'team',
          label: 'Team & RBAC',
          icon: <Users className="w-4 h-4" />,
          badge: team.length > 0 ? team.length : undefined,
        },
        { id: 'settings', label: 'Privacy & Retention', icon: <Settings className="w-4 h-4" /> },
        { id: 'billing', label: 'Billing & Self-Hosted', icon: <CreditCard className="w-4 h-4" /> },
        {
          id: 'design-system',
          label: 'Design System Guide',
          icon: <Palette className="w-4 h-4" />,
        },
      ],
    },
  ];

  return (
    <aside
      aria-label="Sidebar Navigation"
      className={`w-64 bg-paper-100 border-r border-border h-[calc(100vh-60px)] sticky top-[60px] overflow-y-auto flex flex-col justify-between p-3 select-none ${className}`}
    >
      <div className="space-y-5">
        {sections.map((section, idx) => (
          <div key={idx}>
            <div className="px-2.5 mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-ink-400">
              {section.title}
            </div>
            <nav aria-label={`${section.title} Navigation`} className="space-y-0.5">
              {section.items.map((item) => {
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => setActiveTab(item.id)}
                    className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all group ${
                      isActive
                        ? 'bg-forest-800 text-paper-100 shadow-2xs font-semibold'
                        : 'text-ink-700 hover:text-ink-950 hover:bg-paper-200/80'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`flex-shrink-0 transition-colors ${
                          isActive ? 'text-paper-100' : 'text-ink-500 group-hover:text-forest-700'
                        }`}
                      >
                        {item.icon}
                      </span>
                      <span className="truncate">{item.label}</span>
                    </div>

                    {item.badge && (
                      <span
                        className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono font-medium ml-1.5 flex-shrink-0 ${
                          isActive
                            ? 'bg-forest-700 text-forest-100'
                            : item.badgeVariant === 'coral'
                              ? 'bg-coral-100 text-coral-800 font-semibold'
                              : item.badgeVariant === 'forest'
                                ? 'bg-forest-100 text-forest-800 font-semibold'
                                : 'bg-paper-200 text-ink-600'
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>
        ))}
      </div>

      {/* System Status Footer Card */}
      <div className="pt-4 mt-6 border-t border-border-subtle">
        <div className="p-3 bg-white rounded-lg border border-border shadow-2xs">
          <div className="flex items-center justify-between text-xs">
            <span className="text-ink-600 font-medium">Telemetry Fleet</span>
            <span className="flex items-center gap-1.5 text-forest-700 font-semibold text-[11px]">
              <span className="w-1.5 h-1.5 rounded-full bg-forest-600 animate-pulse" />
              99.98%
            </span>
          </div>
          <p className="text-[11px] text-ink-400 mt-1">2.1k events/sec • 6 regions</p>
          <div className="mt-2.5 w-full bg-paper-200 h-1.5 rounded-full overflow-hidden">
            <div className="bg-forest-600 h-full rounded-full w-[99.9%]" />
          </div>
        </div>
      </div>
    </aside>
  );
}
