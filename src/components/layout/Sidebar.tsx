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
} from 'lucide-react';

interface SidebarItem {
  id: ActiveTab;
  label: string;
  icon: React.ReactNode;
  badge?: string | number;
  badgeVariant?: 'coral';
}

interface SidebarSection {
  title: string;
  items: SidebarItem[];
}

export function Sidebar({
  className = '',
  onNavigate,
}: {
  className?: string;
  onNavigate?: () => void;
}) {
  const { activeTab, setActiveTab, incidents, errors, projects, probes, team, servers } =
    useTelemetry();

  const activeIncidentsCount = incidents.filter((i) => i.status !== 'resolved').length;
  const activeErrorsCount = errors.filter(
    (e) => e.status !== 'resolved' && e.status !== 'ignored'
  ).length;
  const checked = probes.filter(
    (probe) => probe.lastChecked !== 'Never' && probe.status !== 'pending'
  );
  const probeUpRate = checked.length
    ? Math.round((checked.filter((probe) => probe.status === 'up').length / checked.length) * 100)
    : null;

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
        },
        { id: 'traces', label: 'Distributed Tracing', icon: <GitBranch className="w-4 h-4" /> },
        {
          id: 'errors',
          label: 'Errors & Exceptions',
          icon: <AlertOctagon className="w-4 h-4" />,
          badge: activeErrorsCount || undefined,
          badgeVariant: 'coral',
        },
        {
          id: 'uptime',
          label: 'Uptime & Synthetics',
          icon: <Radio className="w-4 h-4" />,
          badge: probeUpRate === null ? undefined : `${probeUpRate}%`,
        },
      ],
    },
    {
      title: 'Intelligence',
      items: [
        {
          id: 'ai',
          label: 'Sentinel AI & RCA',
          icon: <Sparkles className="w-4 h-4" />,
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
          label: 'Team directory',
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
      className={`bg-paper-100 overflow-y-auto overscroll-contain flex-col p-3 select-none ${className}`}
    >
      <div className="space-y-5">
        {sections.map((section) => (
          <div key={section.title}>
            <div className="px-2.5 mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-ink-600">
              {section.title}
            </div>
            <nav aria-label={`${section.title} Navigation`} className="space-y-0.5">
              {section.items.map((item) => {
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    aria-current={isActive ? 'page' : undefined}
                    onClick={() => {
                      setActiveTab(item.id);
                      onNavigate?.();
                    }}
                    className={`w-full min-h-11 flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all group ${
                      isActive
                        ? 'bg-forest-800 text-paper-100 shadow-2xs font-semibold'
                        : 'text-ink-700 hover:text-ink-900 hover:bg-paper-200/80'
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
                        className={`text-[10px] px-1.5 py-0.5 rounded-full font-mono font-medium ml-1.5 flex-shrink-0 ${
                          isActive
                            ? 'bg-forest-700 text-forest-100'
                            : item.badgeVariant === 'coral'
                              ? 'bg-coral-100 text-coral-700 font-semibold'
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
    </aside>
  );
}
