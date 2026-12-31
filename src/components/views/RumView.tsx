'use client';

import React from 'react';
import { useTelemetry } from '@/lib/telemetryContext';
import { Globe, ArrowUpRight, Layers } from 'lucide-react';

export function RumView() {
  const { webVitals, setActiveTab, selectedProjectId, projects } = useTelemetry();
  const currentProject = projects.find((p) => p.id === selectedProjectId);
  const hasVitals = webVitals.length > 0;

  return (
    <div className="space-y-6 animate-fadeIn pb-12">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-border">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-forest-700">
            <Globe className="w-3.5 h-3.5" />
            <span>Frontend Experience Observability</span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl text-ink-900 font-bold mt-1">
            Real User Monitoring (RUM)
          </h1>
          <p className="text-xs sm:text-sm text-ink-600 mt-1 max-w-2xl leading-relaxed">
            Recorded browser performance measurements. Values summarize stored samples, not the 75th
            percentile of visits.
          </p>
        </div>

        <button
          onClick={() => setActiveTab('errors')}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-white text-ink-700 text-xs font-medium hover:bg-paper-100 transition-colors shadow-2xs self-start md:self-auto"
        >
          <span>Open error explorer</span>
          <ArrowUpRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Core Web Vitals Detailed Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
        {!hasVitals ? (
          <div className="col-span-full p-6 sm:p-8 text-center bg-white rounded-2xl border border-border shadow-soft flex flex-col items-center max-w-2xl mx-auto">
            <div className="w-12 h-12 rounded-xl bg-forest-50 border border-forest-200 flex items-center justify-center text-forest-800 mb-3">
              <Globe className="w-6 h-6" />
            </div>
            <h2 className="text-base font-semibold text-ink-900">
              No Core Web Vitals reported yet for{' '}
              {currentProject ? currentProject.name : 'this workspace'}
            </h2>
            <p className="text-xs text-ink-600 mt-1 max-w-md">
              Connect a browser or web vitals collector to see measurements from real visits.
            </p>
            <button
              onClick={() => setActiveTab('integrations')}
              className="mt-4 min-h-11 rounded-lg bg-forest-900 px-4 text-sm font-semibold text-white hover:bg-forest-800 focus-visible:ring-2 focus-visible:ring-forest-600 focus-visible:ring-offset-2"
            >
              View browser setup
            </button>
          </div>
        ) : (
          webVitals.map((vital) => (
            <div
              key={vital.name}
              className="p-4 rounded-xl bg-white border border-border shadow-soft flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between text-xs text-ink-500 font-medium">
                  <span className="font-semibold text-ink-800">{vital.name}</span>
                  <span className="text-[10px] font-semibold text-forest-700 bg-forest-50 px-1.5 py-0.5 rounded">
                    {vital.status}
                  </span>
                </div>
                <div className="mt-2 font-display text-2xl font-bold text-ink-900 tabular-nums">
                  {vital.value}
                  <span className="text-xs font-normal text-ink-500 ml-1 font-sans">
                    {vital.unit}
                  </span>
                </div>
                <div className="text-[11px] text-ink-500 mt-1 leading-snug">
                  {vital.description}
                </div>
              </div>
              <div className="mt-3 pt-2.5 border-t border-border-subtle text-[10px] text-ink-400 font-mono">
                Target: {vital.target} · Sample average
              </div>
            </div>
          ))
        )}
      </div>

      <div className="p-6 bg-white rounded-xl border border-border shadow-soft">
        <div className="flex items-center gap-2">
          <Layers className="w-5 h-5 text-forest-700" />
          <h2 className="font-display text-base font-semibold text-ink-900">Measurement scope</h2>
        </div>
        <p className="mt-2 text-sm text-ink-600 leading-relaxed">
          Browser, device, session, geographic and route-level breakdowns are not currently
          available. Server trace durations are not browser paint times.
        </p>
      </div>
    </div>
  );
}
