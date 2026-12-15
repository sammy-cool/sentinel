'use client';

import React from 'react';
import { Download, Printer } from 'lucide-react';
import { useTelemetry } from '@/lib/telemetryContext';

type Cell = string | number | undefined;

// CSV quoting handles embedded commas and line breaks. The apostrophe keeps
// spreadsheet programs from evaluating text fields as formulas.
function quoteCell(value: Cell) {
  const text = String(value ?? '');
  const prefix = typeof value === 'string' && /^[=+@-]/.test(text.trimStart()) ? "'" : '';
  return `"${prefix}${text.replaceAll('"', '""')}"`;
}

function downloadCsv(name: string, rows: Cell[][]) {
  const content = rows.map((row) => row.map(quoteCell).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  try {
    link.href = url;
    link.download = `sentinel-${name}-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
  } finally {
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

const action =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-border bg-white px-3 py-2 text-sm font-medium text-forest-800 hover:bg-sage-100 disabled:cursor-not-allowed disabled:text-ink-500 disabled:bg-paper-50';
const panel = 'rounded-xl border border-border bg-white p-4 sm:p-6';

export function ReportsView() {
  const { projects, selectedProjectId, incidents, metrics, probes, auditLogs, addToast } =
    useTelemetry();
  const scope =
    selectedProjectId === 'all'
      ? 'All projects'
      : (projects.find((p) => p.id === selectedProjectId)?.name ?? 'Selected project');
  const observed = metrics.filter((m) => m.requests > 0);
  const spans = observed.reduce((sum, m) => sum + m.requests, 0);
  const failed = observed.reduce((sum, m) => sum + m.errors, 0);
  const unresolved = incidents.filter((i) => i.status !== 'resolved');
  const monitored = probes.filter((p) => p.enabled !== false && p.status !== 'pending');
  const counts = [
    ['Recorded spans', spans || '—'],
    ['Failed spans', spans ? failed : '—'],
    ['Unresolved incidents', incidents.length ? unresolved.length : '—'],
    [
      'Probes down',
      monitored.length
        ? `${monitored.filter((p) => p.status === 'down').length} of ${monitored.length}`
        : '—',
    ],
  ];
  const exportsList = [
    {
      name: 'Incidents',
      file: 'incidents',
      header: [
        'ID',
        'Project',
        'Title',
        'Severity',
        'Status',
        'Service',
        'Started at',
        'Root cause',
      ],
      rows: incidents.map((i) => [
        i.id,
        i.project,
        i.title,
        i.severity,
        i.status,
        i.service,
        i.startedAt,
        i.rootCause,
      ]),
    },
    {
      name: 'Hourly spans',
      file: 'spans',
      header: ['Scope', 'Hour (UTC)', 'Spans', 'Mean duration (ms)', 'Failed spans'],
      rows: observed.map((m) => [scope, m.timestamp, m.requests, m.latency, m.errors]),
    },
    {
      name: 'Workspace activity',
      file: 'activity',
      header: [
        'Timestamp',
        'Project ID',
        'Actor',
        'Role',
        'Action',
        'Target type',
        'Target ID',
        'Details',
      ],
      rows: auditLogs.map((a) => [
        a.createdAt,
        a.projectId,
        a.actorName,
        a.actorRole,
        a.action,
        a.targetType,
        a.targetId,
        a.details,
      ]),
    },
  ];
  function exportRows(file: string, rows: Cell[][]) {
    try {
      downloadCsv(file, rows);
    } catch {
      addToast({
        type: 'error',
        title: 'Could not prepare the CSV',
        message: 'Try again or print this report.',
      });
    }
  }
  return (
    <div className="space-y-5 pb-10 text-ink-900 [overflow-wrap:anywhere]">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-forest-700">{scope}</p>
          <h1 className="mt-1 font-display text-2xl font-bold sm:text-3xl">Operations report</h1>
        </div>
        <button className={action + ' print:hidden'} onClick={() => window.print()}>
          <Printer size={16} aria-hidden="true" />
          Print report
        </button>
      </header>
      <section className={panel}>
        <h2 className="font-display text-lg font-semibold">Telemetry snapshot</h2>
        <p className="mt-1 text-sm text-ink-600">
          Span counts cover the current UTC hour and the previous 23 hours. Incident and probe
          counts reflect the latest loaded records.
        </p>
        <dl className="mt-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
          {counts.map(([label, value]) => (
            <div key={label} className="border-t border-border pt-3">
              <dt className="text-sm text-ink-600">{label}</dt>
              <dd className="mt-1 font-display text-2xl font-bold tabular-nums text-forest-800">
                {value}
              </dd>
            </div>
          ))}
        </dl>
        {!spans && (
          <p className="mt-4 text-sm text-ink-600">
            No recorded spans in this snapshot. Send a trace to start measuring failures and
            duration.
          </p>
        )}
      </section>
      <section className={panel}>
        <h2 className="font-display text-lg font-semibold">Incident review</h2>
        {incidents.length ? (
          <ul className="mt-2 divide-y divide-border">
            {incidents.map((i) => (
              <li key={i.id} className="flex flex-wrap justify-between gap-2 py-3 text-sm">
                <div className="min-w-0">
                  <p className="font-semibold">{i.title}</p>
                  <p className="mt-1 text-ink-600">
                    {i.project} · {i.service} · {i.startedAt}
                  </p>
                </div>
                <span className="font-medium capitalize">
                  {i.severity} · {i.status}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-ink-600">No incidents in this snapshot.</p>
        )}
      </section>
      <section className={panel + ' print:hidden'}>
        <h2 className="font-display text-lg font-semibold">CSV downloads</h2>
        <p className="mt-1 text-sm text-ink-600">
          Downloads include only loaded rows. Hours without spans are omitted. Workspace activity
          includes recent actions across all projects.
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          {exportsList.map(({ name, file, header, rows }) => (
            <button
              key={file}
              disabled={!rows.length}
              className={action}
              onClick={() => exportRows(file, [header, ...rows])}
            >
              <Download size={16} aria-hidden="true" />
              {name} ({rows.length})
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
