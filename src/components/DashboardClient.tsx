'use client';

import React, { useState, useEffect } from 'react';
import { hasPermission } from '@/lib/rbac';
import { useRouter } from 'next/navigation';
import { TelemetryProvider, useTelemetry } from '@/lib/telemetryContext';
import { Navbar } from '@/components/layout/Navbar';
import { Sidebar } from '@/components/layout/Sidebar';
import { MobileNav, MobileBottomBar } from '@/components/layout/MobileNav';
import { CommandPalette } from '@/components/ui/CommandPalette';
import { OnboardingModal } from '@/components/modals/OnboardingModal';
import { ToastContainer } from '@/components/ui/ToastContainer';
import { ViewErrorBoundary } from '@/components/ui/ViewErrorBoundary';

// All 20 Views
import { OverviewView } from '@/components/views/OverviewView';
import { ProjectsView } from '@/components/views/ProjectsView';
import { RumView } from '@/components/views/RumView';
import { ServersView } from '@/components/views/ServersView';
import { ApiView } from '@/components/views/ApiView';
import { DatabaseView } from '@/components/views/DatabaseView';
import { LogsView } from '@/components/views/LogsView';
import { TracesView } from '@/components/views/TracesView';
import { ErrorsView } from '@/components/views/ErrorsView';
import { UptimeView } from '@/components/views/UptimeView';
import { IncidentsView } from '@/components/views/IncidentsView';
import { AiView } from '@/components/views/AiView';
import { AlertsView } from '@/components/views/AlertsView';
import { AnalyticsView } from '@/components/views/AnalyticsView';
import { ReportsView } from '@/components/views/ReportsView';
import { IntegrationsView } from '@/components/views/IntegrationsView';
import { TeamView } from '@/components/views/TeamView';
import { SettingsView } from '@/components/views/SettingsView';
import { BillingView } from '@/components/views/BillingView';
import { DesignSystemView } from '@/components/views/DesignSystemView';

function AppContent() {
  const router = useRouter();
  const { activeTab, setActiveTab, setOnboardingOpen, currentUser } = useTelemetry();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const closeMobileNav = React.useCallback(() => setMobileNavOpen(false), []);
  const lastTab = React.useRef(activeTab);
  const main = React.useRef<HTMLElement>(null);

  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get('onboarding') !== '1') return;
    if (hasPermission(currentUser.role, 'project:create')) setOnboardingOpen(true);
    url.searchParams.delete('onboarding');
    window.history.replaceState(window.history.state, '', url);
  }, [currentUser.role, setOnboardingOpen]);

  useEffect(() => {
    if (lastTab.current === activeTab) return;
    lastTab.current = activeTab;
    window.scrollTo(0, 0);
    main.current?.focus({ preventScroll: true });
  }, [activeTab]);

  const renderActiveView = () => {
    switch (activeTab) {
      case 'overview':
        return <OverviewView />;
      case 'projects':
        return <ProjectsView />;
      case 'rum':
        return <RumView />;
      case 'servers':
        return <ServersView />;
      case 'api':
        return <ApiView />;
      case 'database':
        return <DatabaseView />;
      case 'logs':
        return <LogsView />;
      case 'traces':
        return <TracesView />;
      case 'errors':
        return <ErrorsView />;
      case 'uptime':
        return <UptimeView />;
      case 'incidents':
        return <IncidentsView />;
      case 'ai':
        return <AiView />;
      case 'alerts':
        return <AlertsView />;
      case 'analytics':
        return <AnalyticsView />;
      case 'reports':
        return <ReportsView />;
      case 'integrations':
        return <IntegrationsView />;
      case 'team':
        return <TeamView />;
      case 'settings':
        return <SettingsView />;
      case 'billing':
        return <BillingView />;
      case 'design-system':
        return <DesignSystemView />;
      default:
        return <OverviewView />;
    }
  };

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <a
        href="#workspace"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:p-3 focus:bg-white"
      >
        Skip to workspace
      </a>
      {/* Top Navbar */}
      <Navbar
        onToggleMobileNav={() => setMobileNavOpen(true)}
        isLanding={false}
        setIsLanding={(landing) => {
          if (landing) {
            router.push('/');
          }
        }}
      />

      {/* Main Workspace Frame */}
      <div className="flex-1 flex w-full max-w-[1720px] mx-auto">
        {/* Desktop Sticky Sidebar */}
        <Sidebar className="hidden lg:flex shrink-0 w-64 border-r border-border h-[calc(100dvh-60px)] sticky top-[60px]" />

        {/* Dynamic Main Workspace Content */}
        <main
          ref={main}
          id="workspace"
          tabIndex={-1}
          className="flex-1 px-4 pt-4 sm:px-6 sm:pt-6 lg:p-8 min-w-0 pb-[calc(5rem+env(safe-area-inset-bottom))] overflow-x-auto"
        >
          <ViewErrorBoundary
            key={activeTab}
            viewName={activeTab}
            onResetView={() => setActiveTab('overview')}
          >
            {renderActiveView()}
          </ViewErrorBoundary>
        </main>
      </div>

      {/* Mobile slide-over drawer navigation */}
      <MobileNav isOpen={mobileNavOpen} onClose={closeMobileNav} />

      {/* Mobile bottom thumb bar */}
      <MobileBottomBar />

      {/* Global Modals & Notifications */}
      <CommandPalette />
      <OnboardingModal />
      <ToastContainer />
    </div>
  );
}

export function DashboardClient() {
  return (
    <TelemetryProvider>
      <AppContent />
    </TelemetryProvider>
  );
}
