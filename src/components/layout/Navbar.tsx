'use client';

import React, { useState } from 'react';
import { useTelemetry } from '@/lib/telemetryContext';
import { repositoryUrl } from '@/config/publicSite';
import { BrandLogo } from '@/components/ui/BrandLogo';
import {
  ExternalLink,
  X,
  Menu,
  Search,
  Bell,
  Activity,
  ArrowRight,
  Pause,
  Play,
} from 'lucide-react';
import { hasPermission } from '@/lib/rbac';

interface NavbarProps {
  onToggleMobileNav?: () => void;
  isLanding?: boolean;
  setIsLanding?: (landing: boolean) => void;
}

const landingLinks = [
  { href: '#product', label: 'Product' },
  { href: '#signals', label: 'Signals' },
  { href: '#security', label: 'Security' },
  { href: repositoryUrl, label: 'GitHub' },
];

function LandingNavbar() {
  const [open, setOpen] = useState(false);
  const toggle = React.useRef<HTMLButtonElement>(null);
  const navigate = (href: string) => {
    setOpen(false);
    if (href.startsWith('#'))
      document.getElementById(href.slice(1))?.focus({ preventScroll: true });
  };
  return (
    <header
      className="sticky top-0 z-40 border-b border-border bg-paper-100/95 backdrop-blur-md"
      onKeyDown={(event) => {
        if (open && event.key === 'Escape') {
          setOpen(false);
          toggle.current?.focus();
        }
      }}
    >
      <div className="relative mx-auto flex max-w-6xl items-center gap-2 px-4 py-2 sm:px-6">
        <a
          href="#product"
          aria-label="Sentinel home"
          onClick={() => navigate('#product')}
          className="mr-auto flex min-h-11 items-center"
        >
          <BrandLogo size="sm" />
        </a>
        <button
          ref={toggle}
          onClick={() => setOpen(!open)}
          className="grid h-11 w-11 place-items-center rounded-lg text-ink-800 hover:bg-paper-200 md:hidden"
          aria-label="Toggle landing navigation"
          aria-expanded={open}
          aria-controls="landing-nav"
        >
          {open ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
        </button>
        <nav
          id="landing-nav"
          aria-label="Main"
          className={`${open ? 'flex' : 'hidden'} absolute inset-x-0 top-full flex-col border-b border-border bg-paper-100 px-4 pb-3 text-sm font-medium text-ink-700 md:static md:mr-4 md:flex md:flex-row md:gap-5 md:border-0 md:bg-transparent md:p-0`}
        >
          {landingLinks.map(({ label, href }) => (
            <a
              key={href}
              href={href}
              onClick={() => navigate(href)}
              className="flex min-h-11 items-center gap-1 hover:text-forest-900 hover:underline underline-offset-4"
            >
              {label}
              {href === repositoryUrl && (
                <ExternalLink aria-hidden="true" className="h-3.5 w-3.5" />
              )}
            </a>
          ))}
        </nav>
        <a
          href="/dashboard"
          className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-forest-800 px-3 text-sm font-semibold text-white hover:bg-forest-900 sm:px-5"
        >
          Workspace <ArrowRight aria-hidden="true" className="hidden h-4 w-4 sm:block" />
        </a>
      </div>
    </header>
  );
}

interface PopoverProps {
  title: string;
  label?: string;
  trigger: React.ReactNode;
  children: React.ReactNode;
}

function Popover({ title, label, trigger, children }: PopoverProps) {
  const [open, setOpen] = useState(false);
  const button = React.useRef<HTMLButtonElement>(null);
  const root = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    if (!open) return;
    const dismiss = (event: Event) => {
      if (event.target instanceof window.Node && !root.current?.contains(event.target))
        setOpen(false);
    };
    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('focusin', dismiss);
    return () => {
      document.removeEventListener('pointerdown', dismiss);
      document.removeEventListener('focusin', dismiss);
    };
  }, [open]);
  return (
    <div
      ref={root}
      className="sm:relative"
      onKeyDown={(event) => {
        if (event.key === 'Escape' && open) {
          setOpen(false);
          button.current?.focus();
        }
      }}
    >
      <button
        ref={button}
        type="button"
        title={title}
        aria-label={label || title}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex min-h-11 min-w-11 items-center justify-center rounded-lg gap-2 hover:bg-paper-200 text-xs font-medium text-ink-700 xl:px-2"
      >
        {trigger}
      </button>
      {open && (
        <div
          className="absolute inset-x-2 sm:left-auto sm:right-0 sm:w-72 top-full mt-1 bg-white rounded-xl shadow-dropdown border border-border p-3 z-50 text-xs max-h-[calc(100dvh-5rem)] overflow-y-auto"
          onClick={(event) => {
            if (event.target instanceof window.Element && event.target.closest('button,a'))
              setOpen(false);
          }}
        >
          {children}
        </div>
      )}
    </div>
  );
}

interface HealthSnapshot {
  status?: string;
  database?: { engine?: string; counts?: Record<string, number> };
  memory?: { rssMb?: number };
}

function Diagnostics() {
  const [data, setData] = useState<HealthSnapshot | null>(null);
  React.useEffect(() => {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 10000);
    let active = true;
    async function check() {
      try {
        const response = await fetch('/api/v1/health', {
          signal: controller.signal,
          cache: 'no-store',
        });
        const snapshot = response.ok || response.status === 503 ? await response.json() : null;
        if (active) setData(snapshot ?? {});
      } catch {
        if (active) setData({});
      } finally {
        window.clearTimeout(timeout);
      }
    }
    void check();
    return () => {
      active = false;
      controller.abort();
      window.clearTimeout(timeout);
    };
  }, []);
  const counts = data?.database?.counts;
  const rows = [
    ['Database Engine:', data?.database?.engine],
    ['Tracked Projects:', counts?.projects],
    ['Indexed Logs:', counts?.logs],
    ['Distributed Spans:', counts?.spans],
    ['Process RSS:', data?.memory?.rssMb == null ? undefined : `${data.memory.rssMb} MB`],
  ];
  return (
    <>
      <div className="flex items-center justify-between border-b pb-3">
        <strong>Cluster Diagnostics</strong>
        <span role="status" className="capitalize">
          {data ? data.status || 'Unavailable' : 'Checking…'}
        </span>
      </div>
      <dl className="py-3 space-y-2">
        {rows.map(([key, value]) => (
          <div key={key} className="flex justify-between gap-2">
            <dt className="text-ink-600">{key}</dt>
            <dd className="font-mono">{value?.toLocaleString() ?? '—'}</dd>
          </div>
        ))}
      </dl>
      <a
        href="/api/v1/health"
        target="_blank"
        rel="noreferrer"
        className="inline-flex items-center min-h-11 underline"
      >
        Health JSON
      </a>
    </>
  );
}

const menuAction =
  'flex w-full items-center text-left min-h-11 px-2 rounded-lg hover:bg-paper-100 text-xs text-ink-800';

function WorkspaceMenu({ setIsLanding }: NavbarProps) {
  const {
    currentUser,
    setActiveTab,
    setOnboardingOpen,
    isSandboxMode,
    loadDemoSandbox,
    purgeDemoSandbox,
    triggerSimulatedAnomaly,
  } = useTelemetry();
  const canManage = hasPermission(currentUser.role, 'settings:prune');
  return (
    <>
      <div className="px-2 pb-3 border-b font-medium break-words">
        Shared operator · workspace access
      </div>
      {hasPermission(currentUser.role, 'project:create') && (
        <button className={menuAction} onClick={() => setOnboardingOpen(true)}>
          Connect App
        </button>
      )}
      <button className={menuAction} onClick={() => setActiveTab('team')}>
        Team directory
      </button>
      <button className={menuAction} onClick={() => setActiveTab('settings')}>
        Workspace settings
      </button>
      {canManage &&
        (isSandboxMode ? (
          <>
            <button className={menuAction} onClick={triggerSimulatedAnomaly}>
              Simulate Anomaly
            </button>
            <button
              className={menuAction}
              onClick={() => {
                if (window.confirm('Delete demo data from this shared workspace?'))
                  void purgeDemoSandbox();
              }}
            >
              Clear demo data
            </button>
          </>
        ) : (
          <button
            className={menuAction}
            onClick={() => {
              if (window.confirm('Add sample telemetry to this shared workspace?'))
                void loadDemoSandbox();
            }}
          >
            Load Demo Mode
          </button>
        ))}
      <a className={menuAction} href="/api/v1/schema" target="_blank" rel="noreferrer">
        API schema
      </a>
      {setIsLanding && (
        <>
          <button className={menuAction} onClick={() => setIsLanding(true)}>
            Exit workspace
          </button>
          <p className="px-2 text-ink-600">Returning home keeps browser credentials active.</p>
        </>
      )}
    </>
  );
}

function DashboardNavbar({ onToggleMobileNav, setIsLanding }: NavbarProps) {
  const {
    projects,
    selectedProjectId,
    setSelectedProjectId,
    isLive,
    setIsLive,
    setCommandPaletteOpen,
    incidents,
    setActiveTab,
    isSandboxMode,
  } = useTelemetry();
  const activeIncidents = incidents.filter((item) => item.status !== 'resolved');
  return (
    <header className="sticky top-0 z-40 w-full bg-paper-100 border-b border-border">
      <div className="max-w-[1720px] mx-auto px-1 sm:px-4 h-[59px] flex items-center gap-1 sm:gap-2 relative">
        {onToggleMobileNav && (
          <button
            onClick={onToggleMobileNav}
            className="lg:hidden p-3 text-ink-700 rounded-md hover:bg-paper-200"
            aria-haspopup="dialog"
            aria-label="Toggle menu"
          >
            <Menu className="w-5 h-5" />
          </button>
        )}
        <button
          className="hidden sm:flex items-center min-h-11 mr-1 lg:w-56"
          onClick={() => setActiveTab('overview')}
          aria-label="Sentinel overview"
        >
          <BrandLogo size="sm" />
        </button>
        <select
          value={selectedProjectId}
          aria-label="Project scope"
          onChange={(event) => setSelectedProjectId(event.target.value)}
          className="min-w-0 flex-1 max-w-60 h-11 rounded-lg border border-border bg-white px-1 sm:px-3 text-xs font-semibold text-ink-800"
        >
          <option value="all">All ({projects.length})</option>
          {projects.map((project) => (
            <option key={project.id} value={project.id}>
              {project.name} · {project.environment}
            </option>
          ))}
        </select>
        <div className="flex items-center ml-auto gap-0.5 sm:gap-2">
          <button
            onClick={() => setCommandPaletteOpen(true)}
            aria-keyshortcuts="Control+k Meta+k"
            className="hidden lg:flex items-center justify-center gap-2 min-w-11 min-h-11 text-xs text-ink-600 bg-white border border-border rounded-lg hover:border-ink-400 xl:px-3"
          >
            <Search className="w-4 h-4" />
            <span className="sr-only xl:not-sr-only">Search workspace</span>
            <kbd className="hidden xl:inline bg-paper-100 border px-1 rounded font-mono">
              Ctrl K
            </kbd>
          </button>
          <button
            onClick={() => setIsLive(!isLive)}
            aria-label={isLive ? 'Pause refresh' : 'Resume refresh'}

            title={isLive ? 'Pause refresh' : 'Resume refresh'}
            className="flex min-w-11 min-h-11 items-center justify-center gap-1.5 px-1 text-xs font-medium text-forest-800 rounded-lg hover:bg-paper-200"
          >
            {isLive ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            <span className="hidden md:inline">{isLive ? 'Pause' : 'Resume'}</span>
          </button>
          <Popover
            title="View SQLite Cluster & System Diagnostics"
            label="System health"
            trigger={
              <>
                <Activity className="h-5 w-5" />
                <span className="hidden xl:inline">System health</span>
              </>
            }
          >
            <Diagnostics />
          </Popover>
          <Popover
            title="Notifications"
            trigger={
              <span className="relative">
                <Bell className="w-5 h-5" />
                {activeIncidents.length > 0 && (
                  <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-coral-600" />
                )}
              </span>
            }
          >
            <strong className="block pb-3 border-b">
              Operational Alerts ({activeIncidents.length})
            </strong>
            {!activeIncidents.length && <p className="py-4 text-ink-600">No open incidents.</p>}
            {activeIncidents.map((incident) => (
              <button
                key={incident.id}
                className={menuAction}
                onClick={() => setActiveTab('incidents')}
              >
                <span className="text-coral-700 mr-2">{incident.incidentNumber}</span>
                <span className="truncate">{incident.title}</span>
              </button>
            ))}
            <button className={menuAction} onClick={() => setActiveTab('alerts')}>
              Alert rules & on-call →
            </button>
          </Popover>
          <Popover
            title="Workspace menu"
            label={`Workspace menu · ${isSandboxMode ? 'Demo' : 'OP (Shared operator)'}`}
            trigger={
              <span className="rounded-full bg-forest-800 text-paper-100 h-8 w-8 grid place-items-center font-bold">
                {isSandboxMode ? 'Demo' : 'OP'}
              </span>
            }
          >
            <WorkspaceMenu setIsLanding={setIsLanding} />
          </Popover>
        </div>
      </div>
    </header>
  );
}

export function Navbar(props: NavbarProps) {
  if (props.isLanding) {
    return <LandingNavbar />;
  }
  return <DashboardNavbar {...props} />;
}
