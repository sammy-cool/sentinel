'use client';

import React, { useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Braces,
  FileText,
  Globe,
  GitBranch,
  ShieldCheck,
} from 'lucide-react';
import { repositoryUrl } from '@/config/publicSite';
import { BrandLogo } from '@/components/ui/BrandLogo';

const signals = [
  {
    label: 'Traces',
    icon: GitBranch,
    path: '/v1/traces',
    question: 'Where did the request slow down?',
    detail:
      'Open a trace and compare span durations. Start with the longest operation, then inspect its child spans.',
  },
  {
    label: 'Logs',
    icon: FileText,
    path: '/v1/logs',
    question: 'What did the service report?',
    detail:
      'Check warnings and errors from the same service. Include a trace ID in each log record to match it to a request.',
  },
  {
    label: 'Errors',
    icon: Braces,
    path: '/api/v1/ingest/errors',
    question: 'Which line failed?',
    detail:
      'Start with the exception message. When the app sends a stack trace, use the file and line number to find the failing call.',
  },
  {
    label: 'Web vitals',
    icon: Globe,
    path: '/api/v1/ingest/vitals',
    question: 'How did the page feel to visitors?',
    detail:
      'Check Largest Contentful Paint for slow loading and Cumulative Layout Shift for elements that move while a page loads.',
  },
];

function SignalGuide() {
  const [selection, select] = useState(signals[0]);
  return (
    <section
      id="signals"
      aria-labelledby="guide-heading"
      className="min-w-0 scroll-mt-24 overflow-hidden rounded-2xl border border-border bg-white shadow-elevated"
    >
      <div className="flex items-center justify-between gap-2 border-b border-border px-5 py-4 sm:px-7">
        <h2 id="guide-heading" className="text-sm font-semibold">
          Signal guide
        </h2>
        <span className="font-mono text-xs text-ink-600">HTTP / JSON</span>
      </div>
      <div role="group" aria-label="Select a signal" className="grid grid-cols-2 gap-2 p-4 sm:p-6">
        {signals.map(({ label, icon: Icon }, i) => (
          <button
            key={label}
            aria-pressed={selection.label === label}
            onClick={() => select(signals[i])}
            className="flex min-h-14 items-center gap-2 rounded-lg border border-border px-2 text-sm font-medium hover:border-forest-500 aria-pressed:border-forest-800 aria-pressed:bg-forest-800 aria-pressed:text-white sm:px-4"
          >
            <Icon aria-hidden="true" className="h-4 w-4 shrink-0" />
            {label}
          </button>
        ))}
      </div>
      <div
        aria-live="polite"
        aria-atomic="true"
        className="border-t border-forest-200 bg-forest-100 p-5 text-forest-900 sm:min-h-60 sm:p-7"
      >
        <h3 className="font-display text-2xl font-medium leading-tight sm:text-3xl">
          {selection.question}
        </h3>
        <p className="mt-3 text-sm leading-relaxed">{selection.detail}</p>
        <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-forest-300 pt-4 font-mono text-xs">
          <span className="font-semibold">POST</span>
          <code className="break-all">{selection.path}</code>
        </div>
      </div>
    </section>
  );
}

export function LandingPageView() {
  return (
    <>
      <main id="product" tabIndex={-1} className="mx-auto max-w-6xl scroll-mt-20 px-4 sm:px-6">
        <div className="grid items-center gap-10 py-12 sm:py-16 lg:grid-cols-[1.1fr_1fr] lg:gap-16 lg:py-24">
          <div>
            <p className="mb-6 flex items-center gap-3 font-mono text-xs uppercase tracking-wider text-forest-700">
              <span className="h-px w-8 bg-forest-500" /> Open-source monitoring
            </p>
            <h1 className="font-display text-[clamp(2.75rem,6vw,5rem)] font-semibold leading-[1.03] tracking-tight">
              A slow request.
              <br />
              <em className="font-normal text-forest-700">Where did the time go?</em>
            </h1>
            <p className="mt-6 max-w-lg text-base leading-relaxed text-ink-700 sm:text-lg">
              Follow a request across services in Sentinel. Compare span timings, read the logs and
              check what visitors experienced in the browser.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm font-semibold">
              <a
                className="inline-flex min-h-12 items-center gap-3 rounded-lg bg-forest-800 px-5 text-white hover:bg-forest-900"
                href={repositoryUrl}
              >
                Get the source <ArrowUpRight aria-hidden="true" className="h-4 w-4" />
              </a>
              <a
                className="inline-flex min-h-12 items-center gap-2 text-forest-800 hover:underline underline-offset-4"
                href="/dashboard"
              >
                Open workspace <ArrowRight aria-hidden="true" className="h-4 w-4" />
              </a>
            </div>
            <p className="mt-4 text-sm text-ink-600">
              Pre-release software. Workspace access is for operators.
            </p>
          </div>
          <SignalGuide />
        </div>
        <section className="grid gap-6 border-t border-border py-12 md:grid-cols-2 md:py-16">
          <h2 className="font-display text-4xl tracking-tight text-forest-800">
            Send your first trace
          </h2>
          <ol className="list-decimal space-y-4 pl-5 leading-relaxed text-ink-700 marker:font-mono marker:text-forest-700">
            <li>Open Projects in your workspace and create a project for a test service.</li>
            <li>
              Configure your OpenTelemetry exporter for HTTP with JSON. Send traces to{' '}
              <code>/v1/traces</code> on your Sentinel host with the project ingestion key in{' '}
              <code className="break-all">X-Sentinel-Key</code>.
            </li>
            <li>
              Make a request to the service. Open Traces and look for the operation you just ran.
            </li>
          </ol>
        </section>
        <section
          id="security"
          className="grid scroll-mt-20 gap-6 border-t border-border py-12 md:grid-cols-2 md:py-16"
        >
          <h2 className="flex items-start gap-3 font-display text-4xl tracking-tight text-forest-800">
            <ShieldCheck className="mt-1 shrink-0" aria-hidden="true" />
            Before you connect
          </h2>
          <div className="space-y-4 leading-relaxed text-ink-700">
            <p>
              Start with non-sensitive test data. Remove personal details, cookies and credentials
              before exporting logs or spans.
            </p>
            <p>
              Keep operator credentials separate from project keys. Use HTTPS and restrict access to
              the workspace to trusted operators.
            </p>
            <a
              href={repositoryUrl + '/blob/main/SECURITY.md'}
              className="inline-flex min-h-11 items-center gap-2 font-semibold text-forest-800 underline underline-offset-4"
            >
              Security policy <ArrowUpRight aria-hidden="true" className="h-4 w-4" />
            </a>
          </div>
        </section>
      </main>
      <footer className="border-t border-border bg-paper-200">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-6 text-sm sm:px-6">
          <BrandLogo size="sm" />
          <a
            className="inline-flex min-h-11 items-center hover:underline"
            href={repositoryUrl + '/blob/main/LICENSE'}
          >
            MIT License
          </a>
        </div>
      </footer>
    </>
  );
}
