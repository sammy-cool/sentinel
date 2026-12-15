'use client';

import React, { useEffect, useState } from 'react';
import { RefreshCw, Trash2 } from 'lucide-react';
import { useTelemetry } from '@/lib/telemetryContext';
import { hasPermission } from '@/lib/rbac';
import type { DatabaseBackup } from '@/types';

const endpoint = '/api/v1/admin/backup';
type Snapshot = {
  database: {
    status: string;
    engine: string;
    dbSizeFormatted: string;
    counts: Record<string, number>;
  };
  atomicMethod: string;
  backups: DatabaseBackup[];
};

async function loadSnapshot(signal: AbortSignal): Promise<Snapshot> {
  const response = await fetch(endpoint, { signal, cache: 'no-store' });
  const result = await response.json();
  if (
    !response.ok ||
    !result.success ||
    result.data?.database?.status !== 'connected' ||
    !Array.isArray(result.data.backups)
  )
    throw new Error('Diagnostics unavailable');
  return result.data;
}

function StorageSummary({ database }: { database: Snapshot['database'] }) {
  const entries = [
    ['Storage engine', database.engine],
    ['Database size', database.dbSizeFormatted],
    ['Projects', database.counts?.projects],
    ['Logs', database.counts?.logs],
    ['Spans', database.counts?.spans],
    ['Error groups', database.counts?.errors],
  ];
  return (
    <dl className="grid gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-2 xl:grid-cols-3">
      {entries.map(([label, value]) => (
        <div key={label} className="bg-white p-4">
          <dt className="text-sm text-ink-600">{label}</dt>
          <dd className="mt-2 text-lg font-semibold tabular-nums break-words">
            {value?.toLocaleString() ?? 'Unavailable'}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function Backups({ snapshot, refresh }: { snapshot: Snapshot; refresh: () => void }) {
  const { currentUser, addToast } = useTelemetry();
  const [busy, setBusy] = useState(false);
  const allowed = hasPermission(currentUser.role, 'settings:prune');
  if (snapshot.atomicMethod !== 'VACUUM INTO')
    return <p>Manage backups and restores through your database provider.</p>;

  async function change(backup?: DatabaseBackup) {
    if (!allowed || busy) return;
    if (backup && !window.confirm('Permanently delete ' + backup.filename + '?')) return;
    setBusy(true);
    try {
      const url = backup ? endpoint + '?id=' + encodeURIComponent(backup.id) : endpoint;
      const response = await fetch(url, { method: backup ? 'DELETE' : 'POST' });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error('Backup operation failed');
      addToast({ type: 'success', title: backup ? 'Backup deleted' : 'Backup created' });
      refresh();
    } catch {
      addToast({
        type: 'error',
        title: 'Could not confirm the backup change',
        message: 'Refresh the list before trying again.',
      });
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <p>
        SQLite creates a snapshot on this server using <code>VACUUM INTO</code>. Creating a snapshot
        keeps the ten newest backups. Store a separate copy off this server.
      </p>
      {allowed && (
        <button
          disabled={busy}
          onClick={() => change()}
          className="min-h-11 px-4 bg-forest-800 hover:bg-forest-900 rounded-lg text-white font-semibold disabled:opacity-60"
        >
          Create backup
        </button>
      )}
      {!snapshot.backups.length && <p>No backup records returned.</p>}
      <ul className="divide-y divide-border">
        {snapshot.backups.map((backup) => (
          <li key={backup.id} className="flex items-center gap-3 py-3">
            <div className="flex-1 min-w-0">
              <p className="font-mono break-all text-xs text-ink-900">{backup.filename}</p>
              <p className="mt-1">
                {new Date(backup.createdAt).toLocaleString()} · {backup.sizeFormatted}
              </p>
            </div>
            {allowed && (
              <button
                disabled={busy}
                onClick={() => change(backup)}
                aria-label={'Delete ' + backup.filename}
                className="grid place-items-center w-11 h-11 text-coral-700 hover:bg-coral-50 rounded-lg"
              >
                <Trash2 aria-hidden="true" size={18} />
              </button>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}

export function DatabaseView() {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [failed, setFailed] = useState(false);
  const [revision, setRevision] = useState(0);
  function refresh() {
    setSnapshot(null);
    setFailed(false);
    setRevision((value) => value + 1);
  }
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    let active = true;
    loadSnapshot(controller.signal)
      .then((data) => {
        if (active) setSnapshot(data);
      })
      .catch(() => {
        if (active) setFailed(true);
      })
      .finally(() => clearTimeout(timer));
    return () => {
      active = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [revision]);
  return (
    <div className="space-y-6 pb-12">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h1 className="font-display text-3xl font-bold">Database &amp; storage</h1>
          <p className="text-sm mt-1 text-ink-600">
            Storage totals include all projects in this workspace.
          </p>
        </div>
        <button
          onClick={refresh}
          className="inline-flex gap-2 items-center rounded-lg min-h-11 border border-border px-4 text-sm font-semibold text-forest-700"
        >
          <RefreshCw size={16} aria-hidden="true" />
          Refresh
        </button>
      </div>
      {failed && <p role="alert">Could not load storage diagnostics. Refresh to try again.</p>}
      {!failed && !snapshot && <p role="status">Loading storage diagnostics…</p>}
      {snapshot && (
        <>
          <StorageSummary database={snapshot.database} />
          <section className="rounded-xl border border-border p-5 space-y-4 bg-white text-sm text-ink-600">
            <h2 className="font-display text-xl font-bold text-ink-900">Database backups</h2>
            <Backups snapshot={snapshot} refresh={refresh} />
          </section>
        </>
      )}
    </div>
  );
}
