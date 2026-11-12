'use client';

import React, { useState } from 'react';
import { useTelemetry } from '@/lib/telemetryContext';
import { BrandLogo } from '@/components/ui/BrandLogo';
import {
  ChevronDown,
  Search,
  Radio,
  Plus,
  Bell,
  Sparkles,
  ExternalLink,
  Shield,
  Layers,
  Check,
  Activity,
  Database,
  FileCode,
  ArrowRight,
} from 'lucide-react';
import { TimeRange } from '@/types';
import { hasPermission } from '@/lib/rbac';

interface NavbarProps {
  onToggleMobileNav?: () => void;
  isLanding?: boolean;
  setIsLanding?: (landing: boolean) => void;
  onOpenAuth?: (mode: 'register' | 'login') => void;
}

export function Navbar({
  onToggleMobileNav,
  isLanding = false,
  setIsLanding,
  onOpenAuth,
}: NavbarProps) {
  const {
    projects,
    selectedProjectId,
    setSelectedProjectId,
    timeRange,
    setTimeRange,
    isLive,
    setIsLive,
    setCommandPaletteOpen,
    setOnboardingOpen,
    triggerSimulatedAnomaly,
    incidents,
    setActiveTab,
    currentUser,
    setCurrentUser,
    team,
    addToast,
  } = useTelemetry();

  const [projectDropdownOpen, setProjectDropdownOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [userDropdownOpen, setUserDropdownOpen] = useState(false);
  const [healthOpen, setHealthOpen] = useState(false);
  const [landingMobileMenuOpen, setLandingMobileMenuOpen] = useState(false);
  const [healthData, setHealthData] = useState<{
    status?: string;
    version?: string;
    database?: { engine: string; journalMode: string; counts: Record<string, number> };
    memory?: { rssMb: number; heapUsedMb: number };
    uptimeSeconds?: number;
  } | null>(null);

  const fetchHealth = async () => {
    try {
      const res = await fetch('/api/v1/health');
      if (res.ok) {
        const data = await res.json();
        setHealthData(data);
      }
    } catch (_) {}
  };

  const selectedProject = projects.find((p) => p.id === selectedProjectId);
  const activeIncidents = incidents.filter((i) => i.status !== 'resolved');

  const timeRanges: TimeRange[] = ['1h', '24h', '7d', '30d'];

  return (
    <header className="sticky top-0 z-40 w-full bg-paper-100/95 backdrop-blur-md border-b border-border transition-colors">
      <div className="max-w-[1720px] mx-auto px-4 sm:px-6 h-15 flex items-center justify-between gap-3 py-2.5">
        {/* Left: Brand & Project Selector */}
        <div className="flex items-center gap-3 sm:gap-5">
          {/* Mobile hamburger button */}
          {!isLanding && onToggleMobileNav && (
            <button
              onClick={onToggleMobileNav}
              className="lg:hidden p-1.5 text-ink-600 hover:text-ink-900 rounded-md hover:bg-paper-200 transition-colors"
              aria-label="Toggle menu"
            >
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M4 6h16M4 12h16M4 18h16"
                />
              </svg>
            </button>
          )}

          {isLanding && (
            <button
              onClick={() => setLandingMobileMenuOpen(!landingMobileMenuOpen)}
              className="md:hidden p-1.5 text-ink-600 hover:text-ink-900 rounded-md hover:bg-paper-200 transition-colors"
              aria-label="Toggle landing navigation"
            >
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d={landingMobileMenuOpen ? 'M6 18L18 6M6 6l12 12' : 'M4 6h16M4 12h16M4 18h16'}
                />
              </svg>
            </button>
          )}

          <div
            onClick={() => {
              if (!isLanding) {
                setActiveTab('overview');
              } else if (typeof window !== 'undefined') {
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }
            }}
            className="cursor-pointer"
            title={isLanding ? 'Sentinel Observability' : 'Back to Overview'}
          >
            <BrandLogo size="sm" />
          </div>

          {/* Logged-Out / Marketing Nav Links */}
          {isLanding && (
            <nav className="hidden md:flex items-center gap-5 text-xs font-medium text-ink-700 ml-2">
              <a href="#features" className="hover:text-forest-900 transition-colors py-1">
                Features
              </a>
              <a href="#quickstart" className="hover:text-forest-900 transition-colors py-1">
                SDK Quickstart
              </a>
              <a href="#faq" className="hover:text-forest-900 transition-colors py-1">
                FAQ
              </a>
              <a
                href="/api/v1/schema"
                target="_blank"
                rel="noreferrer"
                className="hover:text-forest-900 transition-colors py-1 flex items-center gap-1"
              >
                <span>Docs</span>
                <ExternalLink className="w-3 h-3 text-ink-400" />
              </a>
              <a
                href="https://github.com/sentinel/sentinel"
                target="_blank"
                rel="noreferrer"
                className="hover:text-forest-900 transition-colors py-1 flex items-center gap-1.5"
              >
                <span>GitHub</span>
                <span className="px-1.5 py-0.5 rounded bg-paper-200 text-[10px] font-mono text-ink-600 border border-border">
                  ★ 14.2k
                </span>
              </a>
            </nav>
          )}

          {!isLanding && <div className="hidden md:block h-5 w-px bg-border" />}

          {/* Org & Project Selector Dropdown */}
          {!isLanding && (
            <div className="relative hidden sm:block">
              <button
                onClick={() => setProjectDropdownOpen(!projectDropdownOpen)}
                className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-border bg-white text-xs font-medium text-ink-800 hover:border-ink-300 transition-colors shadow-2xs"
              >
                <div className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-forest-600 animate-calm-pulse" />
                  <span className="text-ink-400 font-normal">Workspace /</span>
                  <span className="font-semibold text-ink-900 max-w-[140px] truncate">
                    {selectedProject ? selectedProject.name : `All Projects (${projects.length})`}
                  </span>
                </div>
                <ChevronDown className="w-3.5 h-3.5 text-ink-400 ml-1" />
              </button>

              {projectDropdownOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setProjectDropdownOpen(false)}
                  />
                  <div className="absolute left-0 mt-1.5 w-64 bg-white rounded-xl shadow-dropdown border border-border p-1.5 z-50 animate-fadeIn">
                    <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-ink-400">
                      Scope Organization
                    </div>
                    <button
                      onClick={() => {
                        setSelectedProjectId('all');
                        setProjectDropdownOpen(false);
                      }}
                      className={`w-full flex items-center justify-between px-2.5 py-1.5 text-xs rounded-lg transition-colors ${
                        selectedProjectId === 'all'
                          ? 'bg-forest-50 text-forest-800 font-semibold'
                          : 'text-ink-700 hover:bg-paper-100'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <Layers className="w-3.5 h-3.5 text-forest-700" />
                        <span>All Projects (Aggregate)</span>
                      </div>
                      {selectedProjectId === 'all' && (
                        <Check className="w-3.5 h-3.5 text-forest-700" />
                      )}
                    </button>

                    <div className="my-1 border-t border-border-subtle" />
                    <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-ink-400">
                      Individual Projects
                    </div>

                    {projects.map((proj) => (
                      <button
                        key={proj.id}
                        onClick={() => {
                          setSelectedProjectId(proj.id);
                          setProjectDropdownOpen(false);
                        }}
                        className={`w-full flex items-center justify-between px-2.5 py-1.5 text-xs rounded-lg transition-colors ${
                          selectedProjectId === proj.id
                            ? 'bg-forest-50 text-forest-800 font-semibold'
                            : 'text-ink-700 hover:bg-paper-100'
                        }`}
                      >
                        <div className="flex items-center gap-2 truncate">
                          <span
                            className={`w-2 h-2 rounded-full ${
                              proj.status === 'healthy' ? 'bg-forest-600' : 'bg-coral-500'
                            }`}
                          />
                          <span className="truncate">{proj.name}</span>
                        </div>
                        <span className="text-[10px] text-ink-400 uppercase font-mono">
                          {proj.environment}
                        </span>
                      </button>
                    ))}

                    <div className="my-1 border-t border-border-subtle" />
                    <button
                      onClick={() => {
                        setProjectDropdownOpen(false);
                        setOnboardingOpen(true);
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-1.5 text-xs text-forest-700 font-medium hover:bg-forest-50 rounded-lg transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add new application</span>
                    </button>
                  </div>
                </>
              )}
            </div>
          )}
        </div>

        {/* Center: Command Palette Trigger & Live Status */}
        <div className="flex items-center gap-3">
          {isLanding ? (
            <div className="hidden xl:flex items-center gap-2 px-3 py-1 rounded-full bg-forest-50 border border-forest-200 text-forest-800 text-xs font-medium shadow-2xs">
              <span className="w-1.5 h-1.5 rounded-full bg-forest-600 animate-calm-pulse" />
              <span>Sentinel 2.4 Live • 99.98% Enterprise SLO</span>
            </div>
          ) : (
            <>
              {/* Command Palette Trigger */}
              <button
                onClick={() => setCommandPaletteOpen(true)}
                className="hidden md:flex items-center gap-2 px-3 py-1.5 text-xs text-ink-400 bg-white border border-border rounded-lg hover:border-ink-400 hover:text-ink-600 transition-all shadow-2xs group w-52 lg:w-64"
              >
                <Search className="w-3.5 h-3.5 text-ink-400 group-hover:text-forest-700 transition-colors" />
                <span className="truncate">Search telemetry, routes...</span>
                <kbd className="ml-auto text-[10px] bg-paper-200 border border-border px-1.5 py-0.5 rounded text-ink-600 font-mono">
                  ⌘K
                </kbd>
              </button>

              {/* Live Ingestion Indicator & Toggle */}
              <button
                onClick={() => setIsLive(!isLive)}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium border transition-all ${
                  isLive
                    ? 'bg-forest-50 border-forest-200 text-forest-800'
                    : 'bg-paper-200 border-border text-ink-500'
                }`}
                title={
                  isLive
                    ? 'Live 24/7 streaming active. Click to pause.'
                    : 'Live streaming paused. Click to resume.'
                }
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    isLive ? 'bg-forest-600 animate-pulse' : 'bg-ink-400'
                  }`}
                />
                <span className="hidden sm:inline font-sans">
                  {isLive ? 'Live Ingestion' : 'Paused'}
                </span>
              </button>

              {/* Platform Health Status Pill & Popover */}
              <div className="relative">
                <button
                  onClick={() => {
                    setHealthOpen(!healthOpen);
                    if (!healthOpen) fetchHealth();
                  }}
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium border bg-white border-border text-ink-700 hover:border-forest-600 transition-all shadow-2xs"
                  title="View SQLite Cluster & System Diagnostics"
                >
                  <Activity className="w-3.5 h-3.5 text-forest-700" />
                  <span className="hidden md:inline font-sans font-medium text-ink-800">
                    Cluster: Healthy
                  </span>
                  <span className="w-1.5 h-1.5 rounded-full bg-forest-600 animate-pulse" />
                </button>

                {healthOpen && (
                  <>
                    <div className="fixed inset-0 z-40" onClick={() => setHealthOpen(false)} />
                    <div className="absolute left-0 mt-2 w-72 bg-white rounded-xl shadow-dropdown border border-border p-3.5 z-50 animate-fadeIn text-xs">
                      <div className="flex items-center justify-between pb-2 border-b border-border-subtle mb-2.5">
                        <div className="flex items-center gap-2">
                          <Database className="w-4 h-4 text-forest-700" />
                          <span className="font-semibold text-ink-900 font-serif">
                            Cluster Diagnostics
                          </span>
                        </div>
                        <span className="px-1.5 py-0.5 rounded text-[10px] bg-forest-50 text-forest-700 font-mono font-bold">
                          {healthData?.database?.journalMode ? `WAL MODE` : 'OPERATIONAL'}
                        </span>
                      </div>

                      <div className="space-y-1.5 text-ink-600 mb-3">
                        <div className="flex justify-between">
                          <span className="text-ink-400">Database Engine:</span>
                          <span className="font-mono text-ink-800 font-medium">
                            {healthData?.database?.engine || 'SQLite 3 WAL'}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-ink-400">Tracked Projects:</span>
                          <span className="font-mono text-ink-800 font-medium">
                            {healthData?.database?.counts?.projects ?? projects.length}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-ink-400">Indexed Logs:</span>
                          <span className="font-mono text-ink-800 font-medium">
                            {healthData?.database?.counts?.logs?.toLocaleString() || '1,800+'}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-ink-400">Distributed Spans:</span>
                          <span className="font-mono text-ink-800 font-medium">
                            {healthData?.database?.counts?.spans?.toLocaleString() || '130+'}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-ink-400">V8 Heap RSS:</span>
                          <span className="font-mono text-ink-800 font-medium">
                            {healthData?.memory?.rssMb ? `${healthData.memory.rssMb} MB` : '120 MB'}
                          </span>
                        </div>
                      </div>

                      <div className="pt-2 border-t border-border-subtle flex gap-2">
                        <a
                          href="/api/v1/schema"
                          target="_blank"
                          rel="noreferrer"
                          className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg bg-paper-100 hover:bg-paper-200 text-ink-700 text-[11px] font-medium transition-colors border border-border"
                        >
                          <FileCode className="w-3 h-3 text-forest-700" />
                          OpenAPI 3.1
                        </a>
                        <a
                          href="/api/v1/health"
                          target="_blank"
                          rel="noreferrer"
                          className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg bg-forest-800 hover:bg-forest-900 text-white text-[11px] font-medium transition-colors"
                        >
                          Health JSON
                        </a>
                      </div>
                    </div>
                  </>
                )}
              </div>

              {/* Time Range Selector */}
              <div className="hidden lg:flex items-center bg-white border border-border rounded-lg p-0.5 shadow-2xs">
                {timeRanges.map((range) => (
                  <button
                    key={range}
                    onClick={() => setTimeRange(range)}
                    className={`px-2 py-0.5 text-xs rounded-md font-medium transition-colors ${
                      timeRange === range
                        ? 'bg-forest-800 text-white font-semibold'
                        : 'text-ink-600 hover:text-ink-900 hover:bg-paper-100'
                    }`}
                  >
                    {range}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>

        {/* Right: Actions, Notifications, & Profile */}
        <div className="flex items-center gap-2 sm:gap-3">
          {isLanding ? (
            <div className="flex items-center gap-2">
              <button
                onClick={() => onOpenAuth?.('login')}
                className="text-xs font-semibold px-3 py-1.5 rounded-lg border border-border bg-white hover:bg-paper-100 text-ink-800 transition-colors shadow-2xs"
              >
                Sign In
              </button>
              <button
                onClick={() => onOpenAuth?.('register')}
                className="text-xs font-semibold px-3 sm:px-3.5 py-1.5 rounded-lg bg-forest-800 hover:bg-forest-900 text-white transition-colors shadow-2xs flex items-center gap-1.5"
              >
                <span>Start Free Project</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <>
              {/* Product Story button */}
              {setIsLanding && (
                <button
                  onClick={() => setIsLanding(true)}
                  className="text-xs font-medium px-2.5 py-1 rounded-lg border border-border bg-white hover:bg-paper-100 text-ink-700 transition-colors flex items-center gap-1.5"
                  title="View Product Story"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-ink-500" />
                  <span className="hidden sm:inline">Product Story</span>
                </button>
              )}

              {/* Simulate Anomaly test button */}
              <button
                onClick={triggerSimulatedAnomaly}
                className="hidden xl:flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded-lg border border-coral-200 bg-coral-50/70 text-coral-700 hover:bg-coral-100/80 transition-colors font-medium"
                title="Inject a realistic anomaly spike to test alerts and AI analysis"
              >
                <Sparkles className="w-3.5 h-3.5 text-coral-600" />
                <span>Simulate Anomaly</span>
              </button>

              {/* Add Project Button - Governed by RBAC */}
              {hasPermission(currentUser.role, 'project:create') && (
                <button
                  onClick={() => setOnboardingOpen(true)}
                  className="flex items-center gap-1 text-xs px-3 py-1.5 rounded-lg bg-forest-800 text-paper-100 hover:bg-forest-900 transition-colors font-medium shadow-sm"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Connect App</span>
                </button>
              )}

              {/* Notifications Bell */}
              <div className="relative">
                <button
                  onClick={() => setNotificationsOpen(!notificationsOpen)}
                  className="relative p-1.5 rounded-lg text-ink-600 hover:text-ink-900 hover:bg-paper-200 transition-colors"
                  aria-label="Notifications"
                >
                  <Bell className="w-4 h-4" />
                  {activeIncidents.length > 0 && (
                    <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-coral-500 animate-pulse" />
                  )}
                </button>

                {notificationsOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-40"
                      onClick={() => setNotificationsOpen(false)}
                    />
                    <div className="absolute right-0 mt-2 w-80 bg-white rounded-xl shadow-dropdown border border-border p-3 z-50 animate-fadeIn">
                      <div className="flex items-center justify-between pb-2 border-b border-border-subtle">
                        <span className="text-xs font-semibold text-ink-900">
                          Operational Alerts ({activeIncidents.length})
                        </span>
                        <span className="text-[10px] text-ink-400">Real-time</span>
                      </div>

                      <div className="divide-y divide-border-subtle max-h-60 overflow-y-auto">
                        {activeIncidents.map((inc) => (
                          <div
                            key={inc.id}
                            onClick={() => {
                              setActiveTab('incidents');
                              setNotificationsOpen(false);
                            }}
                            className="py-2.5 cursor-pointer hover:bg-paper-50 rounded-lg px-2 -mx-1 transition-colors"
                          >
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-semibold text-coral-700">
                                {inc.incidentNumber}
                              </span>
                              <span className="text-[10px] text-ink-400">{inc.startedAt}</span>
                            </div>
                            <p className="text-xs text-ink-800 font-medium mt-0.5 line-clamp-1">
                              {inc.title}
                            </p>
                            <span className="inline-block mt-1 text-[10px] px-1.5 py-0.5 rounded bg-coral-100 text-coral-800">
                              {inc.service}
                            </span>
                          </div>
                        ))}
                      </div>

                      <button
                        onClick={() => {
                          setActiveTab('alerts');
                          setNotificationsOpen(false);
                        }}
                        className="w-full mt-2 pt-2 border-t border-border-subtle text-center text-xs text-forest-700 font-medium hover:underline"
                      >
                        Manage Alert Rules & On-Call →
                      </button>
                    </div>
                  </>
                )}
              </div>

              {/* User Profile Avatar & RBAC Switcher */}
              <div className="relative">
                <button
                  onClick={() => setUserDropdownOpen(!userDropdownOpen)}
                  className="flex items-center gap-2 p-1 rounded-lg hover:bg-paper-200 transition-colors"
                  title={`${currentUser.name} (${currentUser.role})`}
                >
                  <div className="w-7 h-7 rounded-full bg-forest-800 text-paper-100 flex items-center justify-center text-xs font-bold border border-forest-600 shadow-2xs">
                    {currentUser.avatarBg || currentUser.name.substring(0, 2).toUpperCase()}
                  </div>
                  <span className="hidden lg:inline-block text-[11px] font-semibold px-1.5 py-0.5 rounded bg-forest-50 border border-forest-200 text-forest-800">
                    {currentUser.role}
                  </span>
                </button>

                {userDropdownOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-40"
                      onClick={() => setUserDropdownOpen(false)}
                    />
                    <div className="absolute right-0 mt-2 w-72 bg-white rounded-xl shadow-dropdown border border-border p-3 z-50 animate-fadeIn">
                      <div className="pb-2.5 border-b border-border-subtle">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-ink-900">{currentUser.name}</span>
                          <span className="text-[10px] px-1.5 py-0.5 font-semibold rounded bg-forest-100 text-forest-800">
                            {currentUser.role}
                          </span>
                        </div>
                        <span className="text-[11px] text-ink-400 block truncate">
                          {currentUser.email}
                        </span>
                      </div>

                      <div className="py-2">
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-ink-400 px-1 block mb-1.5">
                          Switch Role / Persona (RBAC)
                        </span>
                        <div className="space-y-1">
                          {team.map((member) => (
                            <button
                              key={member.id}
                              onClick={() => {
                                setCurrentUser(member);
                                setUserDropdownOpen(false);
                                addToast({
                                  type: 'info',
                                  title: 'Switched RBAC Role',
                                  message: `Active persona is now ${member.name} (${member.role}). UI actions updated.`,
                                });
                              }}
                              className={`w-full flex items-center justify-between px-2 py-1.5 rounded-lg text-xs transition-colors text-left ${
                                currentUser.id === member.id
                                  ? 'bg-forest-50 text-forest-900 font-semibold'
                                  : 'hover:bg-paper-50 text-ink-700'
                              }`}
                            >
                              <div className="flex items-center gap-2 truncate">
                                <span className="w-5 h-5 rounded-full bg-forest-800 text-white flex items-center justify-center text-[10px] font-bold">
                                  {member.avatarBg}
                                </span>
                                <span className="truncate">{member.name}</span>
                              </div>
                              <span className="text-[10px] text-ink-400 font-normal">
                                {member.role}
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="pt-2 border-t border-border-subtle flex flex-col gap-1">
                        <button
                          onClick={() => {
                            setActiveTab('team');
                            setUserDropdownOpen(false);
                          }}
                          className="w-full text-left px-2 py-1.5 rounded-md text-xs text-forest-800 hover:bg-forest-50 font-medium"
                        >
                          Team & Permissions Management →
                        </button>
                        <button
                          onClick={() => {
                            setActiveTab('settings');
                            setUserDropdownOpen(false);
                          }}
                          className="w-full text-left px-2 py-1.5 rounded-md text-xs text-ink-600 hover:bg-paper-100 font-normal"
                        >
                          Organization Settings
                        </button>
                        <button
                          onClick={() => {
                            if (typeof window !== 'undefined') {
                              localStorage.removeItem('sentinel_session');
                            }
                            if (setIsLanding) setIsLanding(true);
                            setUserDropdownOpen(false);
                          }}
                          className="w-full text-left px-2 py-1.5 rounded-md text-xs text-coral-700 hover:bg-coral-50 font-medium border-t border-border-subtle mt-1 pt-2"
                        >
                          Sign Out
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Mobile Drawer for Landing Page */}
      {isLanding && landingMobileMenuOpen && (
        <div className="md:hidden border-b border-border bg-paper-100/98 backdrop-blur px-4 py-4 space-y-3 animate-fadeIn">
          <nav className="flex flex-col gap-2.5 text-xs font-medium text-ink-800">
            <a
              href="#features"
              onClick={() => setLandingMobileMenuOpen(false)}
              className="px-2 py-1.5 rounded-lg hover:bg-paper-200 transition-colors"
            >
              Features
            </a>
            <a
              href="#quickstart"
              onClick={() => setLandingMobileMenuOpen(false)}
              className="px-2 py-1.5 rounded-lg hover:bg-paper-200 transition-colors"
            >
              SDK Quickstart
            </a>
            <a
              href="#faq"
              onClick={() => setLandingMobileMenuOpen(false)}
              className="px-2 py-1.5 rounded-lg hover:bg-paper-200 transition-colors"
            >
              FAQ
            </a>
            <a
              href="/api/v1/schema"
              target="_blank"
              rel="noreferrer"
              onClick={() => setLandingMobileMenuOpen(false)}
              className="px-2 py-1.5 rounded-lg hover:bg-paper-200 transition-colors flex items-center justify-between"
            >
              <span>OpenAPI 3.1 Documentation</span>
              <ExternalLink className="w-3.5 h-3.5 text-ink-400" />
            </a>
            <a
              href="https://github.com/sentinel/sentinel"
              target="_blank"
              rel="noreferrer"
              onClick={() => setLandingMobileMenuOpen(false)}
              className="px-2 py-1.5 rounded-lg hover:bg-paper-200 transition-colors flex items-center justify-between"
            >
              <span>GitHub Repository</span>
              <span className="px-1.5 py-0.5 rounded bg-paper-200 text-[10px] font-mono text-ink-600 border border-border">
                ★ 14.2k
              </span>
            </a>
          </nav>
          <div className="pt-2 border-t border-border flex flex-col gap-2">
            <button
              onClick={() => {
                setLandingMobileMenuOpen(false);
                onOpenAuth?.('login');
              }}
              className="w-full text-center text-xs font-semibold py-2 rounded-lg border border-border bg-white text-ink-800"
            >
              Sign In
            </button>
            <button
              onClick={() => {
                setLandingMobileMenuOpen(false);
                onOpenAuth?.('register');
              }}
              className="w-full text-center text-xs font-semibold py-2 rounded-lg bg-forest-800 text-white"
            >
              Start Free Project
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
