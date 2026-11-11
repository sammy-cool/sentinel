'use client';

import React, { useState } from 'react';
import { useTelemetry } from '@/lib/telemetryContext';
import {
  BookOpen,
  Globe,
  Download,
  ExternalLink,
  CheckCircle2,
  Clock,
  Shield,
  Layers,
} from 'lucide-react';

export function ReportsView() {
  const { projects, addToast } = useTelemetry();
  const [downloading, setDownloading] = useState(false);

  const handleExport = (format: string) => {
    setDownloading(true);
    setTimeout(() => {
      setDownloading(false);
      addToast({
        type: 'success',
        title: `SLA Report Exported (${format.toUpperCase()})`,
        message: 'Monthly uptime and error budget statistics ready for download.',
      });
    }, 600);
  };

  return (
    <div className="space-y-6 animate-fadeIn pb-12">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-border">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-forest-700">
            <BookOpen className="w-3.5 h-3.5" />
            <span>Public Status Pages & Compliance SLA Reports</span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl text-ink-900 font-bold mt-1">
            Reports & Status Pages
          </h1>
          <p className="text-xs sm:text-sm text-ink-600 mt-1 max-w-2xl leading-relaxed">
            Host public or password-protected status pages under custom subdomains and generate verified SLA compliance reports.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => handleExport('pdf')}
            disabled={downloading}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-white text-ink-700 text-xs font-medium hover:bg-paper-100 transition-colors shadow-2xs"
          >
            <Download className="w-3.5 h-3.5 text-forest-700" />
            <span>{downloading ? 'Compiling...' : 'Export SLA Report (PDF)'}</span>
          </button>
        </div>
      </div>

      {/* Public Status Page Live Preview Card */}
      <div className="p-6 bg-white rounded-xl border border-border shadow-soft space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-border">
          <div>
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-forest-600 animate-pulse" />
              <h3 className="font-display text-lg font-bold text-ink-900">
                All Systems Operational
              </h3>
            </div>
            <p className="text-xs text-ink-500 mt-0.5">
              Published at <strong>status.acme.co</strong> (Custom domain with automated SSL)
            </p>
          </div>

          <a
            href="https://status.acme.co"
            target="_blank"
            rel="noreferrer"
            onClick={(e) => {
              e.preventDefault();
              addToast({
                type: 'info',
                title: 'Status Page Preview',
                message: 'Opening public status page in preview mode.',
              });
            }}
            className="flex items-center gap-1.5 text-xs text-forest-800 font-semibold hover:underline"
          >
            <span>Visit Status Page</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>

        {/* Status Components */}
        <div className="divide-y divide-border-subtle border border-border rounded-lg overflow-hidden text-xs">
          {projects.map((p) => (
            <div
              key={p.id}
              className="p-3 bg-paper-50/50 flex items-center justify-between hover:bg-paper-50 transition-colors"
            >
              <span className="font-medium text-ink-900">{p.name}</span>
              <span className="flex items-center gap-1.5 text-forest-700 font-semibold text-[11px]">
                <CheckCircle2 className="w-3.5 h-3.5 text-forest-600" />
                Operational ({p.uptime}%)
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* SLA / SLO Overview Card */}
      <div className="p-6 bg-white rounded-xl border border-border shadow-soft space-y-4">
        <h3 className="font-display text-base font-semibold text-ink-900">
          Monthly SLA & Error Budget Status
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className="p-3.5 rounded-lg bg-paper-50 border border-border-subtle">
            <span className="text-ink-500 font-mono text-[10px] uppercase">Service Level Target</span>
            <div className="font-display text-xl font-bold text-ink-900 mt-1">99.90% Monthly</div>
            <div className="text-[11px] text-ink-500 mt-0.5">Permitted downtime: 43.2 mins</div>
          </div>

          <div className="p-3.5 rounded-lg bg-paper-50 border border-border-subtle">
            <span className="text-ink-500 font-mono text-[10px] uppercase">Actual Availability</span>
            <div className="font-display text-xl font-bold text-forest-800 mt-1">99.98% Achieved</div>
            <div className="text-[11px] text-forest-700 mt-0.5">Zero SLA breach penalties</div>
          </div>

          <div className="p-3.5 rounded-lg bg-paper-50 border border-border-subtle">
            <span className="text-ink-500 font-mono text-[10px] uppercase">Error Budget Remaining</span>
            <div className="font-display text-xl font-bold text-forest-800 mt-1">82.4% Remaining</div>
            <div className="text-[11px] text-ink-500 mt-0.5">35.6 minutes budget left</div>
          </div>
        </div>
      </div>
    </div>
  );
}
