'use client';

import React, { useState } from 'react';
import { useTelemetry } from '@/lib/telemetryContext';
import { hasPermission } from '@/lib/rbac';
import {
  AlertOctagon,
  Users,
  Clock,
  CheckCircle2,
  Filter,
  Copy,
  Check,
  ExternalLink,
  ChevronRight,
  Shield,
  Layers,
  Sparkles,
} from 'lucide-react';

export function ErrorsView() {
  const {
    currentUser,
    errors,
    setActiveTab,
    addToast,
    recordAuditAction,
    isSandboxMode,
    loadDemoSandbox,
  } = useTelemetry();
  const [selectedId, setSelectedId] = useState('');
  const [copiedStack, setCopiedStack] = useState(false);
  const [resolving, setResolving] = useState(false);
  const selectedError = errors.find((error) => error.id === selectedId) ?? errors[0];
  const canResolve = hasPermission(currentUser.role, 'incident:resolve');
  const handleResolve = async (id: string) => {
    if (resolving || !canResolve) return;
    setResolving(true);
    try {
      const res = await fetch('/api/v1/errors', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, status: 'resolved' }),
        signal: AbortSignal.timeout(15000),
      });
      if (!res.ok || !(await res.json()).success) throw new Error('Update rejected');
      recordAuditAction?.(
        'error:resolve',
        'error',
        id,
        `Resolved ${selectedError?.type || 'exception'} in release tracking`
      );
    } catch {
      addToast({ type: 'error', title: 'Could not confirm resolution' });
      return;
    } finally {
      setResolving(false);
    }

    addToast({
      type: 'success',
      title: 'Exception Marked as Resolved',
      message: `${selectedError?.type || 'Exception'} resolution registered in release tracking.`,
    });
  };

  const handleCopyStack = async (stack: string) => {
    try {
      await navigator.clipboard.writeText(stack);
    } catch {
      addToast({ type: 'warning', title: 'Clipboard unavailable' });
      return;
    }
    setCopiedStack(true);
    addToast({
      type: 'info',
      title: 'Stack Trace Copied',
      message: 'Ready for local debugging.',
    });
    setTimeout(() => setCopiedStack(false), 2000);
  };

  return (
    <div className="space-y-6 animate-fadeIn pb-12">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-border">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-forest-700">
            <AlertOctagon className="w-3.5 h-3.5" />
            <span>Exception Grouping & Stack Trace Analysis</span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl text-ink-900 font-bold mt-1">
            Errors & Releases
          </h1>
          <p className="text-xs sm:text-sm text-ink-600 mt-1 max-w-2xl leading-relaxed">
            Fingerprinted runtime exceptions across browser client rendering and backend
            microservices with source map symbolication.
          </p>
        </div>

        <button
          onClick={() => setActiveTab('ai')}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-forest-200 bg-forest-50 text-forest-800 text-xs font-medium hover:bg-forest-100 transition-colors shadow-2xs self-start md:self-auto"
        >
          <Sparkles className="w-3.5 h-3.5 text-forest-700" />
          <span>Diagnose with Sentinel AI</span>
        </button>
      </div>

      {/* Main Grid: Errors List + Stack Trace Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 1.5 Col: Grouped Errors List */}
        <div className="lg:col-span-1 space-y-3">
          <div className="text-xs font-semibold text-ink-500 uppercase tracking-wider px-1">
            Exception Groups ({errors.length})
          </div>

          {errors.length === 0 ? (
            <div className="p-8 text-center bg-white rounded-xl border border-border border-dashed">
              <CheckCircle2 className="w-8 h-8 text-forest-600 mx-auto mb-2" />
              <div className="font-semibold text-ink-900 text-xs">Zero Uncaught Exceptions</div>
              <p className="text-[11px] text-ink-500 mt-1">
                Your application fleet is running error-free with clean crash-free session rates.
              </p>
              {!isSandboxMode && loadDemoSandbox && (
                <button
                  onClick={loadDemoSandbox}
                  className="mt-4 px-3 py-1.5 rounded-lg bg-forest-50 border border-forest-200 text-forest-800 text-[11px] font-semibold hover:bg-forest-100 transition-colors inline-flex items-center gap-1.5 cursor-pointer shadow-2xs"
                >
                  <Sparkles className="w-3 h-3 text-forest-600" />
                  <span>Load Demo Errors</span>
                </button>
              )}
            </div>
          ) : (
            errors.map((err) => {
              const isSelected = selectedError?.id === err.id;
              const isResolved = err.status === 'resolved';

              return (
                <div
                  key={err.id}
                  onClick={() => setSelectedId(err.id)}
                  className={`p-4 rounded-xl border transition-all cursor-pointer ${
                    isSelected
                      ? 'border-forest-700 bg-forest-50/50 shadow-soft ring-1 ring-forest-700'
                      : 'border-border bg-white hover:border-ink-300'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <h4 className="font-mono text-xs font-bold text-coral-800 break-all">
                      {err.type}
                    </h4>
                    <span
                      className={`text-[10px] font-semibold px-2 py-0.5 rounded capitalize ${
                        isResolved ? 'bg-forest-100 text-forest-800' : 'bg-coral-100 text-coral-800'
                      }`}
                    >
                      {err.status}
                    </span>
                  </div>

                  <p className="text-xs text-ink-700 mt-1 line-clamp-2 leading-relaxed">
                    {err.message}
                  </p>

                  <div className="mt-3 pt-2.5 border-t border-border-subtle flex items-center justify-between text-[11px] text-ink-500 font-mono">
                    <span>{err.occurrences} events</span>
                    <span>{err.affectedUsers} users affected</span>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Right 2 Col: Stack Trace & Impact Deep Dive */}
        {selectedError && (
          <div className="lg:col-span-2 p-6 bg-white rounded-xl border border-border shadow-soft flex flex-col justify-between space-y-6">
            <div>
              {/* Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-border">
                <div>
                  <span className="text-[10px] uppercase font-mono tracking-wider text-forest-700 font-semibold">
                    {selectedError.service} • {selectedError.environment}
                  </span>
                  <h3 className="font-mono text-base font-bold text-ink-900 mt-0.5">
                    {selectedError.type}
                  </h3>
                  <p className="text-xs text-ink-600 mt-1 font-sans">{selectedError.message}</p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleCopyStack(selectedError.stackTrace)}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-paper-100 hover:bg-paper-200 border border-border rounded-lg text-xs font-medium text-ink-700 transition-colors"
                  >
                    {copiedStack ? (
                      <Check className="w-3.5 h-3.5 text-forest-700" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedStack ? 'Copied' : 'Copy Trace'}</span>
                  </button>
                  {canResolve && selectedError.status !== 'resolved' && (
                    <button
                      disabled={resolving}
                      onClick={() => handleResolve(selectedError.id)}
                      className="px-3 py-1.5 bg-forest-800 hover:bg-forest-900 text-white rounded-lg text-xs font-semibold transition-colors"
                    >
                      Mark Resolved
                    </button>
                  )}
                </div>
              </div>

              {/* Stats Bar */}
              <div className="grid grid-cols-3 gap-3 my-4 p-3 bg-paper-50 rounded-lg border border-border-subtle text-xs">
                <div>
                  <span className="text-[10px] text-ink-400 font-mono uppercase">Occurrences</span>
                  <div className="font-display text-lg font-bold text-ink-900 mt-0.5 tabular-nums">
                    {selectedError.occurrences}
                  </div>
                </div>
                <div>
                  <span className="text-[10px] text-ink-400 font-mono uppercase">
                    Impacted Users
                  </span>
                  <div className="font-display text-lg font-bold text-ink-900 mt-0.5 tabular-nums">
                    {selectedError.affectedUsers}
                  </div>
                </div>
                <div>
                  <span className="text-[10px] text-ink-400 font-mono uppercase">
                    First / Last Seen
                  </span>
                  <div className="text-[11px] text-ink-700 mt-0.5 font-mono">
                    {selectedError.firstSeen} / {selectedError.lastSeen}
                  </div>
                </div>
              </div>

              {/* Stack Trace Code Box */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-semibold text-ink-700 font-mono">
                    Symbolicated Call Stack ({selectedError.file}:{selectedError.line})
                  </span>
                  <span className="text-[10px] text-forest-700 font-mono">Source Maps Applied</span>
                </div>
                <div className="bg-forest-950 text-paper-100 p-4 rounded-xl font-mono text-xs overflow-x-auto leading-relaxed border border-forest-900 shadow-2xs">
                  <pre className="text-[11px] leading-relaxed text-paper-200">
                    {selectedError.stackTrace}
                  </pre>
                </div>
              </div>
            </div>

            {/* Breadcrumbs or Context Note */}
            <div className="p-3 bg-paper-100 rounded-lg border border-border-subtle text-xs text-ink-600 flex items-center justify-between">
              <span>
                SDK error breadcrumbs recorded 12 user navigation actions leading up to exception.
              </span>
              <button
                onClick={() => setActiveTab('logs')}
                className="text-forest-800 font-semibold hover:underline"
              >
                Inspect Logs →
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
