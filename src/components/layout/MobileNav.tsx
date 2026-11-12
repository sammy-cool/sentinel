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
  X,
  Search,
} from 'lucide-react';
import { BrandLogo } from '@/components/ui/BrandLogo';

interface MobileNavProps {
  isOpen: boolean;
  onClose: () => void;
}

export function MobileNav({ isOpen, onClose }: MobileNavProps) {
  const { activeTab, setActiveTab, setCommandPaletteOpen, incidents, errors, currentUser } =
    useTelemetry();

  if (!isOpen) return null;

  const handleTabClick = (tab: ActiveTab) => {
    setActiveTab(tab);
    onClose();
  };

  const navGroups = [
    {
      title: 'Workspace & Projects',
      items: [
        {
          id: 'overview' as ActiveTab,
          label: 'Workspace Overview',
          icon: <Activity className="w-4 h-4" />,
        },
        {
          id: 'projects' as ActiveTab,
          label: 'Projects & Envs',
          icon: <Layers className="w-4 h-4" />,
        },
      ],
    },
    {
      title: 'Observability',
      items: [
        {
          id: 'rum' as ActiveTab,
          label: 'Real User Monitoring (RUM)',
          icon: <Globe className="w-4 h-4" />,
        },
        {
          id: 'servers' as ActiveTab,
          label: 'Servers & Node Fleet',
          icon: <Server className="w-4 h-4" />,
        },
        { id: 'api' as ActiveTab, label: 'API Performance', icon: <Zap className="w-4 h-4" /> },
        {
          id: 'database' as ActiveTab,
          label: 'Databases & Pools',
          icon: <Database className="w-4 h-4" />,
        },
        { id: 'logs' as ActiveTab, label: 'Logs Explorer', icon: <FileText className="w-4 h-4" /> },
        {
          id: 'traces' as ActiveTab,
          label: 'Distributed Tracing',
          icon: <GitBranch className="w-4 h-4" />,
        },
        {
          id: 'errors' as ActiveTab,
          label: 'Errors & Exceptions',
          icon: <AlertOctagon className="w-4 h-4" />,
        },
        {
          id: 'uptime' as ActiveTab,
          label: 'Uptime & Synthetics',
          icon: <Radio className="w-4 h-4" />,
        },
      ],
    },
    {
      title: 'AI & Operations',
      items: [
        {
          id: 'ai' as ActiveTab,
          label: 'Sentinel AI & RCA',
          icon: <Sparkles className="w-4 h-4 text-forest-700" />,
        },
        {
          id: 'incidents' as ActiveTab,
          label: 'Incidents',
          icon: <AlertTriangle className="w-4 h-4" />,
        },
        {
          id: 'alerts' as ActiveTab,
          label: 'Alerts & On-Call',
          icon: <Radio className="w-4 h-4" />,
        },
        {
          id: 'analytics' as ActiveTab,
          label: 'Custom Dashboards',
          icon: <BarChart3 className="w-4 h-4" />,
        },
        {
          id: 'reports' as ActiveTab,
          label: 'Reports & Status Pages',
          icon: <BookOpen className="w-4 h-4" />,
        },
      ],
    },
    {
      title: 'Developer & Governance',
      items: [
        {
          id: 'integrations' as ActiveTab,
          label: 'SDK & Integrations',
          icon: <Code2 className="w-4 h-4" />,
        },
        { id: 'team' as ActiveTab, label: 'Team & RBAC', icon: <Users className="w-4 h-4" /> },
        {
          id: 'settings' as ActiveTab,
          label: 'Privacy & Retention',
          icon: <Settings className="w-4 h-4" />,
        },
        {
          id: 'billing' as ActiveTab,
          label: 'Billing & Self-Hosted',
          icon: <CreditCard className="w-4 h-4" />,
        },
        {
          id: 'design-system' as ActiveTab,
          label: 'Design System Guide',
          icon: <Palette className="w-4 h-4" />,
        },
      ],
    },
  ];

  return (
    <div className="fixed inset-0 z-50 lg:hidden flex">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-ink-900/40 backdrop-blur-xs transition-opacity"
        onClick={onClose}
      />

      {/* Slide drawer */}
      <div className="relative w-80 max-w-[85vw] bg-paper-100 h-full shadow-2xl flex flex-col justify-between z-10 border-r border-border">
        {/* Header */}
        <div className="p-4 border-b border-border flex items-center justify-between">
          <BrandLogo size="sm" />
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-ink-500 hover:text-ink-900 hover:bg-paper-200"
            aria-label="Close menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Quick Search */}
        <div className="p-3 border-b border-border">
          <button
            onClick={() => {
              onClose();
              setCommandPaletteOpen(true);
            }}
            className="w-full flex items-center justify-between px-3 py-2 bg-white border border-border rounded-lg text-xs text-ink-500 shadow-2xs"
          >
            <span className="flex items-center gap-2">
              <Search className="w-3.5 h-3.5 text-ink-400" />
              <span>Search everything...</span>
            </span>
            <kbd className="text-[10px] bg-paper-200 px-1 rounded font-mono">⌘K</kbd>
          </button>
        </div>

        {/* Scrollable Nav List */}
        <div className="flex-1 overflow-y-auto p-3 space-y-4">
          {navGroups.map((group, gIdx) => (
            <div key={gIdx}>
              <div className="px-2 mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-ink-400">
                {group.title}
              </div>
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const isActive = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => handleTabClick(item.id)}
                      className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
                        isActive
                          ? 'bg-forest-800 text-white font-semibold'
                          : 'text-ink-700 hover:bg-paper-200'
                      }`}
                    >
                      <span className={isActive ? 'text-white' : 'text-ink-500'}>{item.icon}</span>
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        {/* Footer info */}
        <div className="p-4 border-t border-border bg-white text-xs text-ink-500 flex items-center justify-between">
          <span className="truncate max-w-[200px]">{currentUser?.name || 'Workspace'}</span>
          <span className="text-[10px] px-1.5 py-0.5 rounded bg-forest-100 text-forest-800 font-semibold">
            SaaS Live
          </span>
        </div>
      </div>
    </div>
  );
}

export function MobileBottomBar() {
  const { activeTab, setActiveTab, setCommandPaletteOpen, incidents } = useTelemetry();
  const activeIncidentsCount = incidents.filter((i) => i.status !== 'resolved').length;

  const tabs: { id: ActiveTab; label: string; icon: React.ReactNode; badge?: number }[] = [
    { id: 'overview', label: 'Overview', icon: <Activity className="w-4 h-4" /> },
    {
      id: 'incidents',
      label: 'Incidents',
      icon: <AlertTriangle className="w-4 h-4" />,
      badge: activeIncidentsCount,
    },
    { id: 'ai', label: 'AI SRE', icon: <Sparkles className="w-4 h-4" /> },
    { id: 'logs', label: 'Logs', icon: <FileText className="w-4 h-4" /> },
    { id: 'integrations', label: 'SDK', icon: <Code2 className="w-4 h-4" /> },
  ];

  return (
    <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-border px-2 py-1.5 flex items-center justify-around shadow-dropdown">
      {tabs.map((tab) => {
        const isActive = activeTab === tab.id;
        return (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`flex flex-col items-center justify-center min-h-[44px] min-w-[44px] py-1 px-3 rounded-lg text-[10px] font-medium transition-all relative ${
              isActive ? 'text-forest-800 font-semibold' : 'text-ink-500 hover:text-ink-800'
            }`}
          >
            <div className="relative">
              {tab.icon}
              {tab.badge && tab.badge > 0 && (
                <span className="absolute -top-1 -right-2 w-3.5 h-3.5 rounded-full bg-coral-500 text-white text-[9px] flex items-center justify-center font-bold">
                  {tab.badge}
                </span>
              )}
            </div>
            <span className="mt-1">{tab.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
