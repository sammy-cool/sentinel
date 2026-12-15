'use client';

import { useState } from 'react';
import { hasPermission } from '@/lib/rbac';
import { useTelemetry } from '@/lib/telemetryContext';

const action =
  'inline-flex min-h-11 items-center rounded-lg border border-border bg-white px-4 text-sm font-semibold text-forest-800 hover:bg-sage-100 disabled:opacity-60';

type Review = {
  provider: string;
  severity: string;
  category: string;
  time: string;
  sample: number;
};

export function AiView() {
  const { selectedProjectId } = useTelemetry();
  return <TriagePanel key={selectedProjectId} />;
}

function TriagePanel() {
  const { errors, incidents, traces, currentUser, setActiveTab, addToast } = useTelemetry();
  const [review, setReview] = useState<Review | null>(null);
  const [pending, setPending] = useState(false);
  const [evaluating, setEvaluating] = useState(false);
  const [query, setQuery] = useState('');
  const [failure, setFailure] = useState(false);
  const canEvaluate = hasPermission(currentUser.role, 'alert:manage');
  const durations = traces
    .map((t) => t.durationMs)
    .filter((d) => Number.isFinite(d) && d >= 0)
    .sort((a, b) => a - b);
  const p95 = durations[Math.ceil(durations.length * 0.95) - 1];
  const openErrors = errors.filter((e) => e.status === 'open' || e.status === 'investigating');
  const unresolved = incidents.filter((i) => i.status !== 'resolved');

  async function evaluate() {
    if (
      !canEvaluate ||
      evaluating ||
      !window.confirm('Run all workspace probes and alert rules? This can send notifications.')
    )
      return;
    setEvaluating(true);
    try {
      const response = await fetch('/api/v1/alerts/evaluate', {
        method: 'POST',
        signal: AbortSignal.timeout(30000),
      });
      if (!response.ok || (await response.json()).status !== 'success')
        throw new Error('Evaluation failed');
      addToast({ type: 'success', title: 'Alert evaluation complete' });
    } catch {
      addToast({
        type: 'error',
        title: 'Could not confirm evaluation',
        message: 'Check incident history before retrying.',
      });
    } finally {
      setEvaluating(false);
    }
  }

  async function analyze() {
    if (pending || !durations.length) return;
    setPending(true);
    setFailure(false);
    setReview(null);
    const time = new Date().toLocaleString();
    try {
      const response = await fetch('/api/v1/ai/triage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(20000),
        body: JSON.stringify({
          query: query.trim(),
          p95Latency: p95,
          openErrorsCount: openErrors.length,
          activeIncidentsCount: unresolved.length,
        }),
      });
      if (!response.ok) throw new Error('Triage unavailable');
      const data = await response.json();
      if (!data.success || typeof data.category !== 'string' || typeof data.severity !== 'string')
        throw new Error('Incomplete response');
      setReview({
        provider: data.provider === 'typesafe-ai' ? 'TypeSafe AI' : 'Local threshold rules',
        category: data.category.replaceAll('_', ' '),
        severity: data.severity,
        time,
        sample: durations.length,
      });
    } catch {
      setFailure(true);
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="space-y-6 pb-10">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-5">
        <div>
          <h1 className="font-display text-3xl font-bold">Incident triage</h1>
          <p className="mt-2 text-sm text-ink-700">
            Review recent traces and open issues before escalating.
          </p>
        </div>
        {canEvaluate && (
          <button className={action} disabled={evaluating} onClick={evaluate}>
            {evaluating ? 'Evaluating…' : 'Evaluate Alert Rules'}
          </button>
        )}
      </header>
      <div className="grid gap-3 sm:grid-cols-3">
        <button
          className="rounded-xl border border-border bg-white p-5 text-left hover:bg-paper-50"
          onClick={() => setActiveTab('traces')}
        >
          <span className="text-sm text-ink-700">Sample p95</span>
          <strong className="my-2 block text-2xl">{durations.length ? p95 + ' ms' : '—'}</strong>
          <span className="text-sm text-forest-700">{durations.length} recent traces</span>
        </button>
        <button
          className="rounded-xl border border-border bg-white p-5 text-left hover:bg-paper-50"
          onClick={() => setActiveTab('errors')}
        >
          <span className="text-sm text-ink-700">Open error groups</span>
          <strong className="my-2 block text-2xl">{openErrors.length}</strong>
          <span className="text-sm text-forest-700">Review exceptions</span>
        </button>
        <button
          className="rounded-xl border border-border bg-white p-5 text-left hover:bg-paper-50"
          onClick={() => setActiveTab('incidents')}
        >
          <span className="text-sm text-ink-700">Unresolved incidents</span>
          <strong className="my-2 block text-2xl">{unresolved.length}</strong>
          <span className="text-sm text-forest-700">View incidents</span>
        </button>
      </div>
      <form
        className="max-w-3xl space-y-4 rounded-xl border border-border bg-white p-5"
        onSubmit={(event) => {
          event.preventDefault();
          void analyze();
        }}
      >
        <label htmlFor="triage-question" className="block font-semibold">
          Investigation notes (optional)
        </label>
        <textarea
          id="triage-question"
          aria-describedby="triage-privacy"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          disabled={pending}
          maxLength={1000}
          className="min-h-24 w-full rounded-lg border border-border p-3 text-sm"
        />
        <p id="triage-privacy" className="text-sm leading-relaxed text-ink-700">
          When configured, TypeSafe AI receives your notes and the summary metrics above. Keep
          secrets and personal data out. Local rules use only the metrics if the provider is
          unavailable.
        </p>
        {!durations.length && (
          <p className="text-sm">No trace durations available. Collect a trace to run triage.</p>
        )}
        <button
          className="min-h-11 rounded-lg bg-forest-800 px-5 text-sm font-semibold text-white disabled:opacity-70"
          disabled={pending || !durations.length}
        >
          {pending ? 'Reviewing…' : 'Suggest priority'}
        </button>
        {failure && <p role="alert">Triage unavailable. Check your connection or sign in again.</p>}
        <div role="status">
          {review && (
            <div className="space-y-2 rounded-lg bg-sage-50 p-4 text-sm text-forest-900">
              <p>
                {review.provider} · {review.time} · {review.sample} traces
              </p>
              <p className="text-lg font-semibold">
                {review.severity} · {review.category}
              </p>
              <p>
                Suggested classification only. Check the underlying traces and errors to confirm the
                cause.
              </p>
            </div>
          )}
        </div>
      </form>
    </div>
  );
}
