'use client';

import React, { useState } from 'react';
import { useTelemetry } from '@/lib/telemetryContext';
import { LogLevel } from '@/types';
import {
  FileText,
  Search,
  Filter,
  Play,
  X,
  Copy,
  Check,
  Sparkles,
  ArrowUpRight,
} from 'lucide-react';

export function LogsView() {
  const {
    logs,
    isLive,
    setIsLive,
    ingestCustomTelemetry,
    setActiveTab,
    addToast,
    isSandboxMode,
    loadDemoSandbox,
  } = useTelemetry();
  const [levelFilter, setLevelFilter] = useState<string>('ALL');
  const [serviceFilter, setServiceFilter] = useState<string>('ALL');
  const [searchFilter, setSearchFilter] = useState<string>('');
  const [selectedLogId, setSelectedLogId] = useState<string | null>(null);
  const selectedLog = logs.find((log) => log.id === selectedLogId);
  const [copiedTrace, setCopiedTrace] = useState(false);

  // Dynamically extract all services reporting logs
  const availableServices = [
    'ALL',
    ...Array.from(new Set(logs.map((l) => l.service))).filter(Boolean),
  ];

  const filteredLogs = logs.filter((log) => {
    if (levelFilter !== 'ALL' && log.level !== levelFilter) return false;
    if (serviceFilter !== 'ALL' && log.service !== serviceFilter) return false;
    if (
      searchFilter &&
      ![
        log.message,
        log.service,
        log.traceId,
        log.spanId,
        JSON.stringify(log.attributes ?? {}),
      ].some((value) => value?.toLowerCase().includes(searchFilter.toLowerCase()))
    ) {
      return false;
    }
    return true;
  });

  const handleCopyTrace = async (traceId: string) => {
    try {
      await navigator.clipboard.writeText(traceId);
    } catch {
      addToast({
        type: 'error',
        title: 'Could not copy trace ID',
        message: 'Select and copy the ID manually.',
      });
      return;
    }
    setCopiedTrace(true);
    addToast({
      type: 'info',
      title: 'Trace ID Copied',
      message: traceId,
    });
    setTimeout(() => setCopiedTrace(false), 2000);
  };

  const levelStyles: Record<LogLevel, string> = {
    INFO: 'bg-paper-200 text-ink-700',
    WARN: 'bg-sand-200 text-ink-900 font-bold',
    ERROR: 'bg-coral-100 text-coral-700 font-bold',
    DEBUG: 'bg-paper-100 text-ink-500',
  };

  return (
    <div className="space-y-6 animate-fadeIn pb-12">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-border">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-forest-700">
            <FileText className="w-3.5 h-3.5" />
            <span>Centralized Structured Telemetry Stream</span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl text-ink-900 font-bold mt-1">
            Logs Explorer
          </h1>
          <p className="text-xs sm:text-sm text-ink-600 mt-1 max-w-2xl leading-relaxed">
            Explore recorded structured logs and inspect trace IDs when provided by your
            instrumentation.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setIsLive(!isLive)}
            aria-pressed={isLive}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
              isLive
                ? 'bg-forest-50 border-forest-200 text-forest-800'
                : 'bg-white border-border text-ink-600'
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                isLive ? 'bg-forest-600 animate-pulse' : 'bg-ink-400'
              }`}
            />
            <span>{isLive ? 'Live Stream Active' : 'Stream Paused'}</span>
          </button>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="p-4 bg-white rounded-xl border border-border shadow-soft flex flex-col md:flex-row items-stretch md:items-center gap-3">
        {/* Search */}
        <div className="relative min-w-0 flex-1">
          <Search className="w-4 h-4 text-ink-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchFilter}
            onChange={(e) => setSearchFilter(e.target.value)}
            aria-label="Search log messages, services, trace IDs and attributes"
            placeholder="Search log messages, trace IDs, IP addresses..."
            className="w-full pl-9 pr-3 py-2 bg-paper-50 rounded-lg border border-border text-xs text-ink-900 focus:outline-none focus:ring-2 focus:ring-forest-600 font-mono"
          />
        </div>

        {/* Service selector */}
        <div className="flex min-w-0 max-w-full md:max-w-60 items-center gap-1.5 bg-paper-100 px-3 py-1.5 rounded-lg border border-border-subtle text-xs">
          <Filter className="w-3.5 h-3.5 text-ink-500" />
          <span className="text-ink-600 font-medium">Service:</span>
          <select
            aria-label="Filter logs by service"
            value={serviceFilter}
            onChange={(e) => setServiceFilter(e.target.value)}
            className="min-w-0 w-full bg-white border border-border rounded px-2 py-1 text-xs text-ink-900 font-mono font-medium focus:outline-none focus:ring-1 focus:ring-forest-600"
          >
            {availableServices.map((svc) => (
              <option key={svc} value={svc}>
                {svc === 'ALL' ? 'All Services' : svc}
              </option>
            ))}
          </select>
        </div>

        {/* Level filter tabs */}
        <div className="flex flex-wrap items-center gap-1 bg-paper-100 p-1 rounded-lg border border-border-subtle text-xs">
          {['ALL', 'INFO', 'WARN', 'ERROR', 'DEBUG'].map((lvl) => (
            <button
              key={lvl}
              onClick={() => setLevelFilter(lvl)}
              aria-pressed={levelFilter === lvl}
              className={`px-2.5 py-1 rounded-md font-mono font-medium transition-colors ${
                levelFilter === lvl
                  ? 'bg-forest-800 text-white font-semibold'
                  : 'text-ink-600 hover:text-ink-900'
              }`}
            >
              {lvl}
            </button>
          ))}
        </div>

        {/* Quick ingest button */}
        <button
          onClick={() =>
            ingestCustomTelemetry({
              type: 'ApplicationLog',
              service: 'api-gateway',
              message: 'Manual probe generated from Logs Explorer UI',
              level: 'INFO',
            })
          }
          className="flex items-center gap-1 text-xs px-3 py-2 bg-paper-100 hover:bg-paper-200 rounded-lg text-ink-700 font-medium transition-colors"
        >
          <Play className="w-3 h-3 fill-current" />
          <span>Emit Test Log</span>
        </button>
      </div>

      {/* Log Feed & Inspector Drawer Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 min-w-0">
        {/* Left 2 Cols: The Log Stream */}
        <div
          className={`${
            selectedLog ? 'lg:col-span-2' : 'lg:col-span-3'
          } min-w-0 bg-white rounded-xl border border-border shadow-soft overflow-hidden transition-all`}
        >
          <div className="px-4 py-2.5 bg-paper-50 border-b border-border flex items-center justify-between text-xs text-ink-500 font-mono">
            <span>Showing {filteredLogs.length} events</span>
            <span>Sorted by timestamp (DESC)</span>
          </div>

          <div
            role="region"
            aria-label="Log events"
            tabIndex={0}
            className="divide-y divide-border-subtle font-mono text-xs max-h-[640px] overflow-y-auto"
          >
            {filteredLogs.length === 0 ? (
              <div className="p-12 text-center text-ink-500 font-sans">
                <FileText className="w-8 h-8 text-ink-300 mx-auto mb-2" />
                <p className="text-sm font-medium text-ink-700">No logs matching query</p>
                <p className="text-xs text-ink-400 mt-1">
                  Try adjusting your filters or click Emit Test Log
                </p>
                {!isSandboxMode && loadDemoSandbox && (
                  <button
                    onClick={loadDemoSandbox}
                    className="mt-4 px-3 py-1.5 rounded-lg bg-forest-50 border border-forest-200 text-forest-800 text-[11px] font-semibold hover:bg-forest-100 transition-colors inline-flex items-center gap-1.5 cursor-pointer shadow-2xs"
                  >
                    <Sparkles className="w-3 h-3 text-forest-600" />
                    <span>Load Demo Logs</span>
                  </button>
                )}
              </div>
            ) : (
              filteredLogs.map((log) => {
                const isSelected = selectedLog?.id === log.id;
                return (
                  <button
                    type="button"
                    key={log.id}
                    id={`log-row-${log.id}`}
                    aria-pressed={isSelected}
                    onClick={() => setSelectedLogId(log.id)}
                    className={`w-full min-w-0 text-left p-3 cursor-pointer grid grid-cols-[auto_minmax(0,1fr)] sm:flex sm:items-start gap-2 transition-colors ${
                      isSelected
                        ? 'bg-forest-50/70'
                        : log.level === 'ERROR'
                          ? 'bg-coral-50/30 hover:bg-coral-50/60'
                          : 'hover:bg-paper-50'
                    }`}
                  >
                    <span className="col-span-2 text-[11px] text-ink-500 whitespace-nowrap pt-0.5">
                      {log.timestamp}
                    </span>

                    <span
                      className={`text-[10px] px-1.5 py-0.5 rounded font-bold uppercase whitespace-nowrap ${
                        levelStyles[log.level]
                      }`}
                    >
                      {log.level}
                    </span>

                    <span className="text-forest-800 font-semibold text-[11px] min-w-0 [overflow-wrap:anywhere] bg-forest-50 px-1 rounded">
                      {log.service}
                    </span>

                    <span className="col-span-2 min-w-0 text-ink-900 flex-1 [overflow-wrap:anywhere] font-sans text-xs">
                      {log.message}
                    </span>

                    {log.traceId && (
                      <span className="text-[10px] text-ink-400 font-mono hidden sm:inline whitespace-nowrap">
                        {log.traceId.substring(0, 8)}...
                      </span>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right 1 Col: Selected Log Detail Inspector Drawer */}
        {selectedLog && (
          <div className="min-w-0 [overflow-wrap:anywhere] p-5 bg-white rounded-xl border border-border shadow-soft flex flex-col justify-between space-y-4 animate-fadeIn">
            <div>
              <div className="flex items-center justify-between pb-3 border-b border-border">
                <span className="text-xs uppercase font-mono tracking-wider text-forest-700 font-bold">
                  Structured Event Inspector
                </span>
                <button
                  aria-label="Close log inspector"
                  onClick={() => {
                    document.getElementById(`log-row-${selectedLog.id}`)?.focus();
                    setSelectedLogId(null);
                  }}
                  className="p-1 rounded text-ink-400 hover:text-ink-800 hover:bg-paper-100"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="mt-4 space-y-3 text-xs">
                <div>
                  <span className="text-[10px] uppercase font-mono text-ink-400">Timestamp</span>
                  <div className="font-mono text-ink-900 font-semibold">
                    {selectedLog.timestamp}
                  </div>
                </div>

                <div>
                  <span className="text-[10px] uppercase font-mono text-ink-400">
                    Severity Level
                  </span>
                  <div className="mt-0.5">
                    <span
                      className={`text-[10px] px-2 py-0.5 rounded font-bold ${levelStyles[selectedLog.level]}`}
                    >
                      {selectedLog.level}
                    </span>
                  </div>
                </div>

                <div>
                  <span className="text-[10px] uppercase font-mono text-ink-400">
                    Source Service
                  </span>
                  <div className="font-mono text-ink-900 font-medium">{selectedLog.service}</div>
                </div>

                <div>
                  <span className="text-[10px] uppercase font-mono text-ink-400">
                    Message Payload
                  </span>
                  <div className="p-2.5 bg-paper-50 rounded-lg border border-border-subtle text-ink-900 font-sans text-xs mt-0.5 leading-relaxed">
                    {selectedLog.message}
                  </div>
                </div>

                {selectedLog.traceId && (
                  <div>
                    <span className="text-[10px] uppercase font-mono text-ink-400">
                      Distributed Trace Link
                    </span>
                    <div className="flex items-center gap-2 mt-0.5">
                      <span className="min-w-0 [overflow-wrap:anywhere] font-mono text-xs text-forest-800 bg-forest-50 px-2 py-1 rounded border border-forest-200">
                        {selectedLog.traceId}
                      </span>
                      <button
                        onClick={() => handleCopyTrace(selectedLog.traceId!)}
                        className="p-1 text-ink-500 hover:text-ink-800 rounded bg-paper-100"
                        aria-label="Copy Trace ID"
                        title="Copy Trace ID"
                      >
                        {copiedTrace ? (
                          <Check className="w-3.5 h-3.5 text-forest-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                )}

                <div>
                  <span className="text-[10px] uppercase font-mono text-ink-400">
                    Structured Attributes JSON
                  </span>
                  <pre
                    role="region"
                    aria-label="Structured attributes JSON"
                    tabIndex={0}
                    className="p-2.5 bg-paper-100 rounded-lg text-[11px] font-mono text-ink-800 overflow-x-auto mt-0.5 max-h-40"
                  >
                    {JSON.stringify(selectedLog.attributes, null, 2)}
                  </pre>
                </div>
              </div>
            </div>

            <button
              onClick={() => setActiveTab('traces')}
              className="w-full py-2 bg-forest-800 hover:bg-forest-900 text-white text-xs font-semibold rounded-lg flex items-center justify-center gap-1.5 transition-colors shadow-2xs"
            >
              <span>Open trace explorer</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
