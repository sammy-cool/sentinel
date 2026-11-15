'use client';

import React, { useState } from 'react';
import { useTelemetry } from '@/lib/telemetryContext';
import { Incident } from '@/types';
import { hasPermission } from '@/lib/rbac';
import {
  AlertTriangle,
  Clock,
  CheckCircle2,
  Users,
  Shield,
  Layers,
  Sparkles,
  ArrowRight,
  GitCommit,
  Check,
  FileText,
} from 'lucide-react';

export function IncidentsView() {
  const {
    incidents,
    currentUser,
    acknowledgeIncident,
    resolveIncident,
    setActiveTab,
    isSandboxMode,
    loadDemoSandbox,
  } = useTelemetry();
  const [selectedIncident, setSelectedIncident] = useState<Incident | null>(
    incidents && incidents.length > 0 ? incidents[0] : null
  );

  React.useEffect(() => {
    if (!selectedIncident && incidents.length > 0) {
      setSelectedIncident(incidents[0]);
    } else if (selectedIncident && !incidents.find((i) => i.id === selectedIncident.id)) {
      setSelectedIncident(incidents[0] || null);
    }
  }, [incidents, selectedIncident]);

  const canAcknowledge = hasPermission(currentUser.role, 'incident:acknowledge');
  const canResolve = hasPermission(currentUser.role, 'incident:resolve');

  const timelineEvents = [
    {
      time: '14:00 UTC',
      type: 'deploy',
      title: 'Production Deployment v2.14.0',
      desc: 'Commit 4a7f9b by Devon Patel: Updated checkout inventory concurrency lock logic.',
    },
    {
      time: '14:08 UTC',
      type: 'anomaly',
      title: 'Latency Spike Detected',
      desc: 'EWMA baseline engine detected API p95 latency jumped from 140ms to 340ms.',
    },
    {
      time: '14:12 UTC',
      type: 'metric',
      title: 'DB Connection Pool Saturation',
      desc: 'Active PostgreSQL pool utilization surged to 84% (42/50 connections occupied).',
    },
    {
      time: '14:15 UTC',
      type: 'error',
      title: 'Cascade Payment Gateway Timeouts',
      desc: 'Stripe socket read timeouts exceeded 5000ms threshold for 34 checkout sessions.',
    },
    {
      time: '14:18 UTC',
      type: 'action',
      title: 'Responder Acknowledged',
      desc: 'Sarah Lin (On-Call SRE) assigned and initiated rollback evaluation.',
    },
  ];

  return (
    <div className="space-y-6 animate-fadeIn pb-12">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-border">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-coral-700">
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>Incident Command & Investigation</span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl text-ink-900 font-bold mt-1">
            Incident Investigation
          </h1>
          <p className="text-xs sm:text-sm text-ink-600 mt-1 max-w-2xl leading-relaxed">
            Multi-signal incident correlation connecting deployment events, telemetry anomalies,
            affected user sessions, and verified root causes.
          </p>
        </div>

        <button
          onClick={() => setActiveTab('ai')}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-forest-200 bg-forest-50 text-forest-800 text-xs font-medium hover:bg-forest-100 transition-colors shadow-2xs self-start md:self-auto"
        >
          <Sparkles className="w-3.5 h-3.5 text-forest-700" />
          <span>Generate AI Post-Mortem Report</span>
        </button>
      </div>

      {/* Incident Selection Tabs */}
      <div className="flex items-center gap-3 overflow-x-auto pb-1">
        {!incidents || incidents.length === 0 ? (
          <div className="w-full p-8 text-center bg-white rounded-xl border border-border shadow-soft text-ink-500">
            <CheckCircle2 className="w-6 h-6 text-forest-600 mx-auto mb-1" />
            <p className="text-xs font-medium text-ink-700">Zero active incidents recorded</p>
            <p className="text-[11px] text-ink-400 mt-0.5">
              All monitored endpoints and services operating within nominal SLA.
            </p>
            {!isSandboxMode && loadDemoSandbox && (
              <button
                onClick={loadDemoSandbox}
                className="mt-3 px-3 py-1.5 rounded-lg bg-forest-50 border border-forest-200 text-forest-800 text-[11px] font-semibold hover:bg-forest-100 transition-colors inline-flex items-center gap-1.5 cursor-pointer shadow-2xs"
              >
                <Sparkles className="w-3 h-3 text-forest-600" />
                <span>Load Demo Incident</span>
              </button>
            )}
          </div>
        ) : (
          incidents.map((inc) => {
            const isSelected = selectedIncident?.id === inc.id;
            const isResolved = inc.status === 'resolved';

            return (
              <button
                key={inc.id}
                onClick={() => setSelectedIncident(inc)}
                className={`p-3.5 rounded-xl border text-left w-full sm:min-w-[280px] transition-all ${
                  isSelected
                    ? 'border-coral-700 bg-coral-50/60 shadow-soft ring-1 ring-coral-700'
                    : 'border-border bg-white hover:border-ink-300'
                }`}
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono font-bold text-coral-800">{inc.incidentNumber}</span>
                  <span
                    className={`text-[10px] font-bold px-1.5 py-0.2 rounded uppercase ${
                      isResolved ? 'bg-forest-100 text-forest-800' : 'bg-coral-100 text-coral-800'
                    }`}
                  >
                    {inc.status}
                  </span>
                </div>
                <h4 className="text-xs font-semibold text-ink-900 mt-1 truncate">{inc.title}</h4>
                <div className="mt-2 text-[11px] text-ink-500 font-mono">
                  {inc.project} • {inc.duration} duration
                </div>
              </button>
            );
          })
        )}
      </div>

      {/* Selected Incident Deep Investigation Workspace */}
      {selectedIncident && (
        <div className="p-6 bg-white rounded-xl border border-border shadow-soft space-y-6">
          {/* Title & Action Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-border">
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs font-bold text-coral-700 bg-coral-50 px-2 py-0.5 rounded border border-coral-200">
                  {selectedIncident.incidentNumber}
                </span>
                <span className="text-xs font-semibold px-2 py-0.5 rounded bg-coral-100 text-coral-800">
                  Severity {selectedIncident.severity}
                </span>
                <span className="text-xs text-ink-400 font-mono">
                  Started {selectedIncident.startedAt}
                </span>
              </div>
              <h2 className="font-display text-xl sm:text-2xl font-bold text-ink-900 mt-1">
                {selectedIncident.title}
              </h2>
            </div>

            <div className="flex items-center gap-2">
              {selectedIncident.status === 'open' && canAcknowledge && (
                <button
                  onClick={() => acknowledgeIncident(selectedIncident.id)}
                  className="px-3.5 py-1.5 bg-paper-200 hover:bg-paper-300 text-ink-800 text-xs font-semibold rounded-lg transition-colors"
                >
                  Acknowledge
                </button>
              )}
              {selectedIncident.status !== 'resolved' && canResolve && (
                <button
                  onClick={() => resolveIncident(selectedIncident.id)}
                  className="px-4 py-1.5 bg-forest-800 hover:bg-forest-900 text-white text-xs font-semibold rounded-lg transition-colors flex items-center gap-1.5 shadow-2xs"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Mark Resolved</span>
                </button>
              )}
              {!canResolve && (
                <span className="text-[11px] text-ink-400 font-mono px-2 py-1 bg-paper-100 rounded border border-border">
                  Role: {currentUser.role} (Read-only on incidents)
                </span>
              )}
            </div>
          </div>

          {/* Root Cause Hypothesis Card */}
          <div className="p-4 bg-sand-50 rounded-xl border border-sand-200">
            <div className="flex items-center gap-2 text-xs font-semibold text-sand-500 uppercase tracking-wider">
              <Sparkles className="w-4 h-4 text-sand-500" />
              <span>Correlated Root Cause Analysis</span>
            </div>
            <p className="text-xs text-ink-900 font-medium mt-1.5 leading-relaxed">
              {selectedIncident.rootCause}
            </p>
            <div className="mt-3 pt-2 border-t border-sand-200/80 flex items-center justify-between text-[11px] text-ink-600 font-mono">
              <span>Assignee: {selectedIncident.assignee}</span>
              <span>Evidence points: {selectedIncident.evidenceCount} verified signals</span>
            </div>
          </div>

          {/* Incident Timeline */}
          <div>
            <h3 className="font-display text-base font-semibold text-ink-900 mb-4">
              Chronological Incident Evidence Timeline
            </h3>

            <div className="relative pl-6 space-y-6 before:content-[''] before:absolute before:left-2 before:top-2 before:bottom-2 before:w-0.5 before:bg-border">
              {timelineEvents.map((evt, idx) => (
                <div key={idx} className="relative">
                  {/* Bullet */}
                  <div className="absolute -left-6 top-1 w-4 h-4 rounded-full bg-white border-2 border-forest-700 flex items-center justify-center">
                    <span className="w-1.5 h-1.5 rounded-full bg-forest-700" />
                  </div>

                  <div>
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-mono font-bold text-ink-900">{evt.time}</span>
                      <span className="text-[10px] uppercase font-mono px-1.5 py-0.2 rounded bg-paper-200 text-ink-600">
                        {evt.type}
                      </span>
                      <span className="font-semibold text-ink-900">{evt.title}</span>
                    </div>
                    <p className="text-xs text-ink-600 mt-1 leading-relaxed">{evt.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
