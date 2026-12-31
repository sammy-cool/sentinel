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
    fields: 'resourceSpans',
    format: 'OTLP',
    question: 'Where did the request slow down?',
    detail:
      'Open a trace and compare span durations. Start with the longest operation, then inspect its child spans.',
  },
  {
    label: 'Logs',
    icon: FileText,
    path: '/v1/logs',
    fields: 'resourceLogs',
    format: 'OTLP',
    question: 'What did the service report?',
    detail:
      'Check warnings and errors from the same service. Include a trace ID in each log record to match it to a request.',
  },
  {
    label: 'Errors',
    icon: Braces,
    path: '/api/v1/ingest/errors',
    fields: 'projectId, message',
    format: 'Sentinel',
    question: 'Which line failed?',
    detail:
      'Start with the exception message. When the app sends a stack trace, use the file and line number to find the failing call.',
  },
  {
    label: 'Web vitals',
    icon: Globe,
    path: '/api/v1/ingest/vitals',
    fields: 'projectId, name, value',
    format: 'Sentinel',
    question: 'How did the page feel to visitors?',
    detail:
      'Check Largest Contentful Paint for slow loading and Cumulative Layout Shift for elements that move while a page loads.',
  },
];

function SignalGuide() {
  const [selection, select] = useState(signals[0]);
  const otlp = selection.format === 'OTLP';
  return (
    <section
      id="signals"
      tabIndex={-1}
      aria-labelledby="guide-heading"
      className="min-w-0 scroll-mt-24 overflow-hidden rounded-2xl border border-border bg-white shadow-elevated"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-4 sm:px-7">
        <h2 id="guide-heading" className="text-base font-semibold">
          Signal guide
        </h2>
        <span className="font-mono text-xs text-ink-600">HTTP / JSON</span>
      </div>
      <div role="group" aria-label="Select a signal" className="grid grid-cols-2 gap-2 p-4 sm:p-6">
        {signals.map((signal) => {
          const { label, icon: Icon } = signal;
          return (
            <button
              key={label}
              aria-pressed={selection.label === label}
              aria-controls="signal-instructions"
              onClick={() => select(signal)}
              className="flex min-h-14 items-center gap-2 rounded-lg border border-sage-600 px-2 text-sm font-medium hover:bg-forest-50 aria-pressed:border-forest-800 aria-pressed:bg-forest-800 aria-pressed:hover:bg-forest-900 aria-pressed:text-white sm:px-4"
            >
              <Icon aria-hidden="true" className="h-4 w-4 shrink-0" />
              {label}
            </button>
          );
        })}
      </div>
      <div
        id="signal-instructions"
        aria-live="polite"
        aria-atomic="true"
        className="border-t border-forest-200 bg-forest-100 p-5 text-forest-900 sm:min-h-80 sm:p-7"
      >
        <h3 className="font-display text-2xl font-medium leading-tight sm:text-3xl">
          {selection.question}
        </h3>
        <p className="mt-3 text-sm leading-relaxed">{selection.detail}</p>
        <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-forest-300 pt-4 font-mono text-sm">
          <span className="font-semibold">POST</span>
          <code className="break-all">{selection.path}</code>
        </div>
        <dl className="mt-3 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 text-sm [overflow-wrap:anywhere]">
          <dt>Header</dt>
          <dd className="font-mono">{otlp ? 'X-Sentinel-Key' : 'Authorization (Bearer)'}</dd>
          <dt>{selection.format} JSON</dt>
          <dd className="font-mono">{selection.fields}</dd>
        </dl>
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
              <span className="h-px w-8 bg-forest-500" /> Self-hosted monitoring
            </p>
            <h1 className="font-display text-[clamp(2.75rem,6vw,5rem)] font-semibold leading-[1.03] tracking-tight">
              A slow request.
              <br />
              <em className="font-normal text-forest-700">Where did the time go?</em>
            </h1>
            <p className="mt-6 max-w-lg text-base leading-relaxed text-ink-700 sm:text-lg">
              Sentinel helps web developers find slow requests. Compare the time spent in each
              service, read its logs and check page load times in the browser.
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
              Pre-release · Opening the workspace requires operator credentials.
            </p>
            <a
              href="/demo.html"
              className="mt-2 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-forest-800 underline underline-offset-4"
            >
              View sample telemetry <ArrowRight aria-hidden="true" className="h-4 w-4" />
            </a>
          </div>
          <SignalGuide />
        </div>
        <section
          id="getting-started"
          tabIndex={-1}
          className="grid scroll-mt-20 gap-6 border-t border-border py-12 md:grid-cols-2 md:py-16"
        >
          <h2 className="font-display text-4xl tracking-tight text-forest-800">
            Send your first trace
          </h2>
          <ol className="list-decimal space-y-4 pl-5 leading-relaxed text-ink-700 marker:font-mono marker:text-forest-700">
            <li>
              In your own Sentinel workspace, open Projects. Create a project for a test service and
              copy its ingestion key.
            </li>
            <li>
              Set your OpenTelemetry exporter to HTTP with JSON and no compression. Send traces to{' '}
              <code>/v1/traces</code> on your Sentinel host with the project ingestion key in{' '}
              <code className="break-all">X-Sentinel-Key</code>.
            </li>
            <li>
              Make a request to the service. Open Traces and look for the operation you just ran.
            </li>
            <li>
              Read the{' '}
              <a
                className="font-semibold text-forest-800 underline underline-offset-4"
                href={repositoryUrl + '#run-locally'}
              >
                local setup guide
              </a>{' '}
              to start your own instance, or use the{' '}
              <a
                className="font-semibold text-forest-800 underline underline-offset-4"
                href={repositoryUrl + '#server-and-collector-integrations'}
              >
                Node and Collector instructions
              </a>
              .
            </li>
          </ol>
        </section>
        <section
          id="security"
          tabIndex={-1}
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
              Use the project ingestion key for every signal. Keep it on the server and send data
              over HTTPS. The operator password grants access to the entire workspace.
            </p>
            <a
              href={repositoryUrl + '/blob/main/SECURITY.md'}
              className="inline-flex min-h-11 items-center gap-2 font-semibold text-forest-800 underline underline-offset-4"
            >
              Security policy <ArrowUpRight aria-hidden="true" className="h-4 w-4" />
            </a>
          </div>
        </section>
        <section
          aria-labelledby="capabilities-heading"
          className="grid gap-6 border-t border-border py-12 md:grid-cols-2 md:py-16"
        >
          <h2
            id="capabilities-heading"
            className="font-display text-4xl tracking-tight text-forest-800"
          >
            What does Sentinel support?
          </h2>
          <dl className="space-y-5 leading-relaxed text-ink-700">
            <div>
              <dt className="font-semibold text-ink-900">Is Sentinel open source?</dt>
              <dd className="mt-1">
                Yes. Sentinel is self-hosted, MIT-licensed application monitoring software. Run it
                with Node.js or Docker; it stores telemetry in local SQLite or remote Turso.
              </dd>
            </div>
            <div>
              <dt className="font-semibold text-ink-900">Can I use OpenTelemetry?</dt>
              <dd className="mt-1">
                Sentinel accepts selected OTLP/HTTP JSON trace and log fields, along with its own
                HTTP ingestion endpoints for errors and browser performance. It does not accept
                Protobuf ingestion or persist OTLP metrics.
              </dd>
            </div>
            <div>
              <dt className="font-semibold text-ink-900">Can other team members sign in?</dt>
              <dd className="mt-1">
                The current pre-release uses one shared operator credential. It does not provide
                separate user accounts or tenant isolation. Use private test data and separate
                instances for separate trust boundaries.
              </dd>
            </div>
            <div>
              <dt className="font-semibold text-ink-900">
                Where can I check the technical details?
              </dt>
              <dd className="mt-1">
                Read the{' '}
                <a
                  className="font-semibold text-forest-800 underline underline-offset-4"
                  href={repositoryUrl + '/blob/main/docs/ARCHITECTURE.md'}
                >
                  architecture and operating limits
                </a>{' '}
                before connecting a service.
              </dd>
            </div>
          </dl>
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
