'use client';

import React, { useState, useEffect } from 'react';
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
  const { activeTab, setActiveTab, setOnboardingOpen } = useTelemetry();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('onboarding') === '1') {
        setOnboardingOpen(true);
      }
    }
  }, [setOnboardingOpen]);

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
        <Sidebar className="hidden lg:flex" />

        {/* Dynamic Main Workspace Content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 min-w-0 pb-20 lg:pb-8 overflow-x-hidden">
          <ViewErrorBoundary viewName={activeTab} onResetView={() => setActiveTab('overview')}>
            {renderActiveView()}
          </ViewErrorBoundary>
        </main>
      </div>

      {/* Mobile slide-over drawer navigation */}
      <MobileNav isOpen={mobileNavOpen} onClose={() => setMobileNavOpen(false)} />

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
