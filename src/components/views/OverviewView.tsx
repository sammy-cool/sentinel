'use client';

import React, { useState } from 'react';
import { Activity, ArrowUpRight, Plus } from 'lucide-react';
import { useTelemetry } from '@/lib/telemetryContext';
import { hasPermission } from '@/lib/rbac';
import { EmptyStateCard } from '@/components/ui/EmptyStateCard';
import type { ActiveTab, MetricPoint } from '@/types';

const panel = 'min-w-0 rounded-xl bg-white border border-border p-4 sm:p-5 shadow-soft';
const action =
  'inline-flex items-center min-h-11 gap-1 text-xs font-semibold text-forest-700 hover:underline';

function SpanChart({ metrics }: { metrics: MetricPoint[] }) {
  const [hour, setHour] = useState<string>();
  const peak = Math.max(0, ...metrics.map((point) => point.requests));
  if (!peak) {
    return (
      <p className="py-8 text-sm text-ink-600">
        {metrics.length ? 'No spans recorded in these hours.' : 'Hourly totals are unavailable.'}
      </p>
    );
  }
  const selected = metrics.find((point) => point.timestamp === hour) ?? metrics[metrics.length - 1];
  return (
    <div>
      <div className="flex items-center gap-2 justify-between flex-wrap py-2">
        <label htmlFor="span-hour" className="text-xs text-ink-600">
          Hour starting (UTC)
        </label>
        <select
          id="span-hour"
          className="min-h-11 rounded-lg px-2 text-sm border bg-paper-50"
          value={selected.timestamp}
          onChange={(event) => setHour(event.target.value)}
        >
          {metrics.map((point) => (
            <option key={point.timestamp}>{point.timestamp}</option>
          ))}
        </select>
      </div>
      <div
        aria-hidden="true"
        className="flex gap-0.5 sm:gap-1 border-b border-border h-32 bg-paper-50 rounded-t-lg px-1"
      >
        {metrics.map((point) => (
          <div
            key={point.timestamp}
            className="flex-1 flex items-end cursor-crosshair"
            onPointerEnter={() => setHour(point.timestamp)}
            onPointerDown={() => setHour(point.timestamp)}
          >
            <div
              className={`w-full rounded-t-sm ${point === selected ? 'bg-forest-800' : 'bg-forest-400'}`}
              style={{ height: `${(point.requests / peak) * 100}%` }}
            />
          </div>
        ))}
      </div>
      <div className="flex justify-between text-xs text-ink-600 font-mono mt-1">
        <span>{metrics[0].timestamp}</span>
        <span>{metrics[metrics.length - 1].timestamp}</span>
      </div>
      <p className="text-sm text-ink-700 tabular-nums mt-3" aria-live="polite">
        <strong>{selected.requests.toLocaleString()} spans</strong> · {selected.errors} failed
        {selected.requests > 0 && <> · {selected.latency} ms average duration</>}
      </p>
    </div>
  );
}

function WorkspaceSummary() {
  const { metrics, errors, incidents, probes, setActiveTab } = useTelemetry();
  const checked = probes.filter(
    (probe) => probe.lastChecked !== 'Never' && probe.status !== 'pending'
  );
  const active = incidents.filter((item) => item.status !== 'resolved');
  const cards: { label: string; value: string | number; tab: ActiveTab }[] = [
    { label: 'Open incidents', value: active.length, tab: 'incidents' },
    {
      label: 'Active errors',
      value: errors.filter((error) => error.status === 'open' || error.status === 'investigating')
        .length,
      tab: 'errors',
    },
    {
      label: 'Probes up',
      value: checked.length
        ? `${checked.filter((probe) => probe.status === 'up').length} / ${checked.length}`
        : '—',
      tab: 'uptime',
    },
    {
      label: 'Total spans',
      value: metrics.length
        ? metrics.reduce((sum, point) => sum + point.requests, 0).toLocaleString()
        : '—',
      tab: 'traces',
    },
  ];
  return (
    <>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-4">
        {cards.map((card) => (
          <button
            key={card.tab}
            onClick={() => setActiveTab(card.tab)}
            className="min-w-0 px-3 py-4 sm:px-5 rounded-xl bg-white border border-border text-left hover:border-forest-500 transition-colors"
          >
            <span className="flex justify-between items-center gap-1 font-medium text-xs text-ink-600">
              {card.label}
              <ArrowUpRight aria-hidden="true" className="w-3.5 h-3.5 shrink-0" />
            </span>
            <span className="block mt-2 text-2xl sm:text-3xl font-display font-semibold tabular-nums">
              {card.value}
            </span>
          </button>
        ))}
      </div>
      <div className="grid gap-4 xl:grid-cols-3">
        <section className={`${panel} xl:col-span-2`}>
          <h2 className="text-xl font-display font-semibold">Spans per hour</h2>
          <p className="text-xs text-ink-600 mt-1">
            Hourly totals in UTC, including the current partial hour.
          </p>
          <SpanChart metrics={metrics} />
        </section>
        <section className={panel}>
          <h2 className="text-xl font-display font-semibold">Open incidents</h2>
          {!active.length && (
            <p className="text-sm text-ink-600 my-4">No open incidents in this view.</p>
          )}
          {active.slice(0, 3).map((incident) => (
            <button
              key={incident.id}
              className="block w-full border-b border-border text-left py-3"
              onClick={() => setActiveTab('incidents')}
            >
              <span className="text-xs font-semibold text-coral-700">
                {incident.severity} · {incident.incidentNumber}
              </span>
              <span className="block font-medium text-sm leading-snug mt-1">{incident.title}</span>
              <span className="block text-xs text-ink-600 mt-1">
                {incident.service} · {incident.status}
              </span>
            </button>
          ))}
          <button className={action} onClick={() => setActiveTab('incidents')}>
            Incident history →
          </button>
        </section>
      </div>
    </>
  );
}

export function OverviewView() {
  const {
    projects,
    selectedProjectId,
    currentUser,
    setActiveTab,
    setOnboardingOpen,
    webVitals,
    servers,
    isLive,
    isSandboxMode,
    loadDemoSandbox,
  } = useTelemetry();
  const project = projects.find((item) => item.id === selectedProjectId);
  return (
    <div className="space-y-4 sm:space-y-6 [overflow-wrap:anywhere]">
      <div className="flex flex-wrap gap-2 items-center justify-between">
        <div className="min-w-0">
          <p className="text-xs font-medium text-forest-700">
            {selectedProjectId === 'all'
              ? `All projects (${projects.length})`
              : (project?.name ?? 'Project unavailable')}
            {!isLive && ' · Refresh paused'}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold mt-1 tracking-tight">
            Workspace Overview
          </h1>
        </div>
        <div className="flex flex-wrap gap-4">
          <button className={action} onClick={() => setActiveTab('ai')}>
            Incident analysis →
          </button>
          <button className={action} onClick={() => setActiveTab('reports')}>
            Reports →
          </button>
        </div>
      </div>
      {projects.length === 0 ? (
        <EmptyStateCard
          icon={Activity}
          title="Connect an application"
          description="Create a project to get its ingestion key and send your first trace."
          primaryAction={
            hasPermission(currentUser.role, 'project:create')
              ? { label: 'Create project', onClick: () => setOnboardingOpen(true), icon: Plus }
              : undefined
          }
          onLoadDemo={loadDemoSandbox}
          showDemoButton={!isSandboxMode && hasPermission(currentUser.role, 'settings:prune')}
        />
      ) : (
        <>
          <WorkspaceSummary />
          <section className={panel}>
            <h2 className="font-display text-xl font-semibold">Web Vitals</h2>
            {webVitals.length ? (
              <dl className="mt-3 grid grid-cols-2 sm:grid-cols-5 gap-3">
                {webVitals.map((vital) => (
                  <div key={vital.name}>
                    <dt className="text-xs text-ink-600">Mean {vital.name}</dt>
                    <dd className="font-semibold tabular-nums">
                      {vital.value} {vital.unit}
                    </dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="mt-2 text-sm text-ink-600">No browser measurements yet.</p>
            )}
            <button className={action} onClick={() => setActiveTab('rum')}>
              Real user monitoring →
            </button>
          </section>
          <section className={panel}>
            <h2 className="font-display text-xl font-semibold">Workspace servers</h2>
            <p className="text-xs text-ink-600 mt-1">
              Across all projects · {servers.length} reporting
            </p>
            <ul className="mt-2 divide-y divide-border">
              {servers.slice(0, 5).map((server) => (
                <li
                  key={server.id}
                  className="flex items-center justify-between flex-wrap gap-2 py-2 text-sm"
                >
                  <span className="font-medium">{server.name}</span>
                  <span className="text-ink-600 tabular-nums">
                    CPU {server.cpuPercent}% · RAM {server.ramPercent}%
                  </span>
                </li>
              ))}
            </ul>
            <button className={action} onClick={() => setActiveTab('servers')}>
              Server metrics →
            </button>
          </section>
        </>
      )}
    </div>
  );
}
