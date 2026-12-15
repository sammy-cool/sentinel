'use client';

import React, { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import type { Project } from '@/types';
import { BrandLogo } from '@/components/ui/BrandLogo';

type Snapshot =
  | { status: 'loading' | 'missing' | 'unavailable' | 'denied' }
  | { status: 'ready'; project: Project; updated: Date };

async function readProject(projectId: string, signal: AbortSignal): Promise<Snapshot> {
  const response = await fetch('/api/v1/projects', { cache: 'no-store', signal });
  if (response.status === 401 || response.status === 403) return { status: 'denied' };
  if (!response.ok) return { status: 'unavailable' };
  const { data } = await response.json();
  if (!Array.isArray(data)) return { status: 'unavailable' };
  const project = data.find((p) => p?.id === projectId) ?? data.find((p) => p?.slug === projectId);
  if (!project) return { status: 'missing' };
  if (typeof project.name !== 'string') return { status: 'unavailable' };
  return { status: 'ready', project, updated: new Date() };
}

function useSnapshot(projectId: string) {
  const [snapshot, setSnapshot] = useState<Snapshot>({ status: 'loading' });
  useEffect(() => {
    let disposed = false;
    let timer: number;
    let controller: AbortController;
    async function refresh() {
      controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 10000);
      const result = await readProject(projectId, controller.signal).catch((): Snapshot => ({
        status: 'unavailable',
      }));
      window.clearTimeout(timeout);
      if (disposed) return;
      setSnapshot(result);
      if (result.status === 'ready' || result.status === 'unavailable') {
        timer = window.setTimeout(refresh, result.status === 'ready' ? 5000 : 15000);
      }
    }
    void refresh();
    return () => {
      disposed = true;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [projectId]);
  return snapshot;
}

const messages = {
  loading: 'Loading Sentinel project…',
  missing: 'Project not found. Check the project ID or slug in the link.',
  denied: 'Operator access required. Reload to sign in.',
  unavailable: 'Project data is unavailable. Retrying in 15 seconds.',
};

function metric(value: number, unit: string) {
  return Number.isFinite(value) && value >= 0 ? `${value}${unit}` : 'No data';
}

function ProjectSnapshot({ projectId }: { projectId: string }) {
  const snapshot = useSnapshot(projectId);
  if (snapshot.status !== 'ready') {
    return (
      <p
        role="status"
        className="rounded-xl border border-border bg-white p-5 text-sm text-ink-700"
      >
        {messages[snapshot.status]}
      </p>
    );
  }

  const { project, updated } = snapshot;
  const sampled = Number.isFinite(project.requestRate) && project.requestRate > 0;
  const metrics = [
    ['Request rate', metric(project.requestRate, ' req/s')],
    ['p95 latency', sampled ? metric(project.p95Latency, ' ms') : 'No data'],
    ['Error rate', sampled ? metric(project.errorRate, '%') : 'No data'],
  ];
  return (
    <>
      <header className="space-y-1 break-words">
        <h1 className="font-display text-3xl font-semibold">{project.name}</h1>
        <p className="text-sm text-ink-700">
          {[project.domain, project.environment, project.status === 'paused' && 'Paused']
            .filter((value) => typeof value === 'string' && value)
            .join(' · ')}
        </p>
      </header>
      <dl className="grid gap-3 sm:grid-cols-3">
        {metrics.map(([label, value]) => (
          <div
            key={label}
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-white p-4 sm:block"
          >
            <dt className="text-sm text-ink-700">{label}</dt>
            <dd className="break-all text-xl font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <footer className="flex flex-wrap justify-between gap-2 text-sm text-ink-700">
        <span>Root spans in the last minute</span>
        <time dateTime={updated.toISOString()}>Updated {updated.toLocaleTimeString()}</time>
      </footer>
    </>
  );
}

export function EmbeddedDashboardClient() {
  const params = useParams();
  const id = params?.projectId;
  return (
    <main className="mx-auto max-w-4xl space-y-5 p-4 text-ink-900">
      <BrandLogo size="sm" />
      {typeof id === 'string' && id ? (
        <ProjectSnapshot key={id} projectId={id} />
      ) : (
        <p role="status">{messages.missing}</p>
      )}
    </main>
  );
}
