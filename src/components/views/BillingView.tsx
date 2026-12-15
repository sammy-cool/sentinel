'use client';

import React from 'react';
import { repositoryUrl } from '@/config/publicSite';
import { useTelemetry } from '@/lib/telemetryContext';

export function BillingView() {
  const { logs, errors, traces, probes } = useTelemetry();
  const counts = [
    ['Logs', logs.length],
    ['Error groups', errors.length],
    ['Traces', traces.length],
    ['Probes', probes.length],
  ] as const;

  return (
    <div className="space-y-6 pb-12">
      <header className="border-b border-border pb-4">
        <h1 className="font-display text-2xl font-bold text-ink-900 sm:text-3xl">
          Billing & hosting
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-700">
          Sentinel is MIT licensed. This installation has no subscription or billing service. Check
          your hosting and database providers for charges.
        </p>
      </header>
      <section>
        <h2 className="font-display text-lg font-semibold">Dashboard snapshot</h2>
        <p className="mt-1 text-sm text-ink-700">
          These counts cover only the records loaded in this dashboard. Use your provider’s usage
          report for storage and traffic totals.
        </p>
        <dl className="mt-4 grid grid-cols-2 gap-4 rounded-xl border border-border bg-white p-5 md:grid-cols-4">
          {counts.map(([label, count]) => (
            <div key={label}>
              <dt className="text-sm text-ink-700">{label}</dt>
              <dd className="mt-1 text-2xl font-semibold tabular-nums text-forest-800">
                {count.toLocaleString()}
              </dd>
            </div>
          ))}
        </dl>
      </section>
      <section>
        <h2 className="font-display text-lg font-semibold">Self-hosting</h2>
        <p className="mt-1 text-sm text-ink-700">
          Run Docker Compose with a persistent SQLite volume or configure Turso for remote storage.
          Back up the current database before switching.
        </p>
        <a
          className="inline-flex min-h-11 items-center text-sm font-semibold text-forest-800 underline underline-offset-4"
          href={repositoryUrl + '#deployment'}
        >
          Read the deployment guide
        </a>
      </section>
    </div>
  );
}
