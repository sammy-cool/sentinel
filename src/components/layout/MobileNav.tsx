'use client';

import React from 'react';
import { useTelemetry } from '@/lib/telemetryContext';
import { ActiveTab } from '@/types';
import { Activity, AlertTriangle, Sparkles, FileText, Code2, X, Search } from 'lucide-react';
import { Sidebar } from './Sidebar';
import { BrandLogo } from '@/components/ui/BrandLogo';

interface MobileNavProps {
  isOpen: boolean;
  onClose: () => void;
}

export function MobileNav({ isOpen, onClose }: MobileNavProps) {
  const { setCommandPaletteOpen, commandPaletteOpen } = useTelemetry();
  const dialog = React.useRef<HTMLDialogElement>(null);

  React.useEffect(() => {
    const drawer = dialog.current;
    if (!drawer || !isOpen) return;
    const desktop = window.matchMedia('(min-width: 1024px)');
    const closeOnDesktop = () => {
      if (desktop.matches) onClose();
    };
    drawer.showModal();
    desktop.addEventListener('change', closeOnDesktop);
    return () => {
      desktop.removeEventListener('change', closeOnDesktop);
      drawer.close();
    };
  }, [isOpen, onClose]);

  React.useEffect(() => {
    if (isOpen && commandPaletteOpen) onClose();
  }, [isOpen, commandPaletteOpen, onClose]);

  return (
    <dialog
      ref={dialog}
      aria-label="Workspace navigation"
      onCancel={onClose}
      className="workspace-drawer overflow-hidden m-0 h-full max-h-full w-full max-w-full bg-transparent p-0 backdrop:bg-ink-900/40"
    >
      <div className="relative flex flex-col w-80 max-w-[90vw] bg-paper-100 h-full shadow-2xl border-r border-border">
        <div className="px-4 py-2 border-b border-border flex items-center justify-between">
          <BrandLogo size="sm" />
          <button
            onClick={onClose}
            className="p-3 rounded-lg text-ink-600 hover:bg-paper-200"
            aria-label="Close menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <button
          onClick={() => {
            onClose();
            setCommandPaletteOpen(true);
          }}
          className="m-3 flex items-center gap-2 min-h-11 px-3 bg-white border border-border rounded-lg text-sm text-ink-600"
        >
          <Search className="w-4 h-4" /> Search workspace
        </button>
        {isOpen && <Sidebar className="flex flex-1 min-h-0" onNavigate={onClose} />}
        <button
          aria-label="Dismiss navigation"
          tabIndex={-1}
          className="absolute inset-y-0 left-full w-screen"
          onClick={onClose}
        />
      </div>
    </dialog>
  );
}

export function MobileBottomBar() {
  const { activeTab, setActiveTab, incidents } = useTelemetry();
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
    <nav
      aria-label="Quick navigation"
      className="lg:hidden pb-[calc(0.375rem+env(safe-area-inset-bottom))] fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-border px-2 pt-1.5 flex items-center justify-around shadow-dropdown"
    >
      {tabs.map((tab) => {
        const isActive = activeTab === tab.id;
        return (
          <button
            key={tab.id}
            aria-current={isActive ? 'page' : undefined}
            onClick={() => setActiveTab(tab.id)}
            className={`flex flex-col items-center justify-center min-h-[44px] min-w-[44px] py-1 px-1 flex-1 rounded-lg text-[10px] font-medium transition-all relative ${
              isActive
                ? 'bg-forest-100 text-forest-800 font-semibold'
                : 'text-ink-600 hover:text-ink-800'
            }`}
          >
            <div className="relative">
              {tab.icon}
              {tab.badge !== undefined && tab.badge > 0 && (
                <span className="absolute -top-1 -right-2 min-w-3.5 px-1 h-3.5 rounded-full bg-coral-700 text-white text-[9px] flex items-center justify-center font-bold">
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
