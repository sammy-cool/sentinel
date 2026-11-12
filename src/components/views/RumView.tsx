'use client';

import React from 'react';
import { useTelemetry } from '@/lib/telemetryContext';
import {
  Globe,
  Smartphone,
  Laptop,
  Compass,
  ArrowUpRight,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Sparkles,
  Layers,
} from 'lucide-react';

export function RumView() {
  const { webVitals, setActiveTab } = useTelemetry();

  const slowPages = [
    {
      route: '/checkout/review',
      p75Load: '2.14s',
      fcp: '0.84s',
      sessions: 28400,
      lcpStatus: 'good',
    },
    {
      route: '/catalog/search?category=all',
      p75Load: '1.92s',
      fcp: '0.92s',
      sessions: 94100,
      lcpStatus: 'good',
    },
    {
      route: '/dashboard/reports/export',
      p75Load: '3.42s',
      fcp: '1.45s',
      sessions: 12000,
      lcpStatus: 'needs-improvement',
    },
    {
      route: '/products/[slug]',
      p75Load: '1.18s',
      fcp: '0.48s',
      sessions: 340000,
      lcpStatus: 'good',
    },
    {
      route: '/auth/sso/callback',
      p75Load: '0.64s',
      fcp: '0.31s',
      sessions: 45000,
      lcpStatus: 'good',
    },
  ];

  const browsers = [
    { name: 'Chrome', share: 64.2, avgLatency: '42ms', errors: '0.03%' },
    { name: 'Safari', share: 22.8, avgLatency: '48ms', errors: '0.08%' },
    { name: 'Firefox', share: 7.4, avgLatency: '45ms', errors: '0.02%' },
    { name: 'Edge', share: 5.6, avgLatency: '44ms', errors: '0.04%' },
  ];

  const geoRegions = [
    { region: 'North America (US/CA)', p95Load: '0.94s', sessions: 480000, status: 'Optimal' },
    { region: 'Western Europe (UK/DE/FR)', p95Load: '1.08s', sessions: 320000, status: 'Optimal' },
    { region: 'Asia Pacific (SG/JP/AU)', p95Load: '1.42s', sessions: 190000, status: 'Good' },
    { region: 'South Asia (IN)', p95Load: '1.85s', sessions: 140000, status: 'Good' },
    { region: 'Latin America (BR/MX)', p95Load: '2.10s', sessions: 85000, status: 'Fair' },
  ];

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
            Google Core Web Vitals, browser runtime exceptions, route transition timings, and
            geographic experience metrics captured with zero PII retention.
          </p>
        </div>

        <button
          onClick={() => setActiveTab('errors')}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-white text-ink-700 text-xs font-medium hover:bg-paper-100 transition-colors shadow-2xs self-start md:self-auto"
        >
          <span>View Frontend JS Exceptions</span>
          <ArrowUpRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Core Web Vitals Detailed Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
        {!webVitals || webVitals.length === 0 ? (
          <div className="col-span-full p-8 text-center bg-white rounded-xl border border-border text-xs text-ink-500">
            No Core Web Vitals reported yet. Integrate Sentinel browser snippet to stream LCP, INP,
            and CLS.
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
                Target: {vital.target}
              </div>
            </div>
          ))
        )}
      </div>

      {/* 2-Column: Slow Routes Table & Device/Browser Share */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Cols: Slowest Routes Table */}
        <div className="lg:col-span-2 p-5 bg-white rounded-xl border border-border shadow-soft">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-display text-base font-semibold text-ink-900">
                Top Client-Side Routes & Loading Speed
              </h3>
              <p className="text-xs text-ink-500">
                p75 page transition duration and Largest Contentful Paint per pathname.
              </p>
            </div>
            <span className="text-[11px] text-ink-500 font-mono">Sample: 520k sessions</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-border bg-paper-50 text-ink-500 font-semibold">
                  <th className="py-2.5 px-3">Route Path</th>
                  <th className="py-2.5 px-3">p75 Page Load</th>
                  <th className="py-2.5 px-3">FCP</th>
                  <th className="py-2.5 px-3">Sessions</th>
                  <th className="py-2.5 px-3 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {slowPages.map((page, idx) => (
                  <tr key={idx} className="hover:bg-paper-50/70 transition-colors">
                    <td className="py-2.5 px-3 font-mono font-medium text-ink-800">{page.route}</td>
                    <td className="py-2.5 px-3 font-mono text-ink-900 font-semibold">
                      {page.p75Load}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-ink-600">{page.fcp}</td>
                    <td className="py-2.5 px-3 text-ink-600">{page.sessions.toLocaleString()}</td>
                    <td className="py-2.5 px-3 text-right">
                      <span
                        className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded ${
                          page.lcpStatus === 'good'
                            ? 'bg-forest-100 text-forest-800'
                            : 'bg-sand-200 text-sand-500 font-bold'
                        }`}
                      >
                        {page.lcpStatus === 'good' ? 'Fast' : 'Review'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Right 1 Col: Browser & Device breakdown */}
        <div className="space-y-4">
          <div className="p-5 bg-white rounded-xl border border-border shadow-soft">
            <h3 className="font-display text-base font-semibold text-ink-900 mb-1">
              Browser Share & Error Rate
            </h3>
            <p className="text-xs text-ink-500 mb-4">Real-world client execution environments.</p>

            <div className="space-y-3">
              {browsers.map((b) => (
                <div key={b.name} className="text-xs">
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-semibold text-ink-800">{b.name}</span>
                    <span className="text-ink-500 font-mono">
                      {b.share}% <span className="text-[10px] text-ink-400">({b.avgLatency})</span>
                    </span>
                  </div>
                  <div className="w-full bg-paper-200 h-1.5 rounded-full overflow-hidden">
                    <div
                      className="bg-forest-700 h-full rounded-full"
                      style={{ width: `${b.share}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="p-4 bg-paper-100 rounded-xl border border-border text-xs text-ink-700">
            <div className="font-semibold text-ink-900 mb-1 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-forest-700" />
              <span>Zero-PII Client Instrumentation</span>
            </div>
            <p className="text-[11px] text-ink-600 leading-relaxed">
              Form inputs, authentication headers, cookies, and local identifiers are strictly
              redacted at the browser SDK layer before transmission.
            </p>
          </div>
        </div>
      </div>

      {/* Geographic Latency Section */}
      <div className="p-5 bg-white rounded-xl border border-border shadow-soft">
        <h3 className="font-display text-base font-semibold text-ink-900 mb-1">
          Geographic Experience Distribution
        </h3>
        <p className="text-xs text-ink-500 mb-4">
          Synthetic and real user latency aggregated by continental edge region.
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3">
          {geoRegions.map((geo) => (
            <div
              key={geo.region}
              className="p-3.5 rounded-xl border border-border bg-paper-50 flex flex-col justify-between"
            >
              <div>
                <div className="text-xs font-semibold text-ink-900 leading-tight">{geo.region}</div>
                <div className="mt-2 font-display text-xl font-bold text-ink-900 tabular-nums">
                  {geo.p95Load}
                </div>
              </div>
              <div className="mt-2 pt-2 border-t border-border-subtle flex items-center justify-between text-[10px] text-ink-500">
                <span>{geo.sessions.toLocaleString()} hits</span>
                <span className="font-semibold text-forest-700">{geo.status}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
