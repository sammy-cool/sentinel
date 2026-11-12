'use client';

import React, { useState } from 'react';
import { useTelemetry } from '@/lib/telemetryContext';
import { BrandLogo } from '@/components/ui/BrandLogo';
import {
  ArrowRight,
  CheckCircle2,
  Shield,
  Layers,
  Sparkles,
  Zap,
  Globe,
  Server,
  Database,
  Radio,
  FileText,
  Lock,
  ChevronDown,
  Terminal,
  Activity,
  Play,
  Heart,
} from 'lucide-react';

interface LandingPageProps {
  onOpenApp: () => void;
  onOpenAuth?: (mode: 'register' | 'login') => void;
}

export function LandingPageView({ onOpenApp, onOpenAuth }: LandingPageProps) {
  const { setOnboardingOpen, triggerSimulatedAnomaly, projects } = useTelemetry();
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const faqs = [
    {
      q: 'How is Sentinel different from Datadog, New Relic, or Sentry?',
      a: 'Traditional observability tools overwhelm developers with neon dark-mode dashboards, noisy notification floods, and disconnected silos for frontend vs backend. Sentinel unifies browser RUM, Node/container infrastructure, API latency, database connection pools, and synthetic checks into a calm, human-crafted editorial interface with zero dark-theme glare and deterministic AI root-cause analysis.',
    },
    {
      q: 'Can other developers or companies use my Sentinel instance?',
      a: 'Yes! Sentinel is architected from day one as a commercial multi-tenant platform. You can onboard multiple organizations, generate cryptographically scoped ingestion keys per application, and even embed secure read-only dashboards into third-party customer portals.',
    },
    {
      q: 'Does Sentinel support self-hosted air-gapped deployment?',
      a: 'Absolutely. In addition to our managed Cloud SaaS edition, Sentinel ships as a supported Docker Compose and Kubernetes Helm chart distribution for private VPCs where telemetry must remain strictly on-premise.',
    },
    {
      q: 'How does client-side PII protection work?',
      a: 'Our browser and Node.js SDKs scrub sensitive data locally before anything leaves the network boundary. Form inputs, authorization tokens, cookies, and credit cards are masked at the instrumentation layer by default.',
    },
    {
      q: 'Can I send telemetry via OpenTelemetry (OTLP)?',
      a: 'Yes. Sentinel natively accepts standard OTLP HTTP/gRPC traces, metrics, and logs. You do not need to rewrite existing OpenTelemetry collector configurations.',
    },
  ];

  return (
    <div className="bg-background text-ink-900 min-h-screen font-sans selection:bg-forest-100 selection:text-forest-900">
      {/* Top Banner */}
      <div className="bg-forest-800 text-paper-100 text-[11px] py-1.5 px-4 text-center font-medium">
        <span>
          Sentinel 2.4 is live • Zero dark-room fatigue. Deep visibility into distributed web
          applications.
        </span>
      </div>

      {/* Hero Section */}
      <section className="relative pt-16 pb-20 px-4 sm:px-6 max-w-6xl mx-auto text-center space-y-6">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-forest-100 text-forest-800 text-xs font-semibold mb-2">
          <span className="w-1.5 h-1.5 rounded-full bg-forest-600 animate-calm-pulse" />
          <span>Full-Stack Application Observability with a Human Touch</span>
        </div>

        <h1 className="font-display text-4xl sm:text-6xl lg:text-7xl font-bold tracking-tight text-ink-900 max-w-4xl mx-auto leading-[1.08]">
          See the whole picture. <br />
          <span className="italic font-normal text-forest-800">Keep your peace of mind.</span>
        </h1>

        <p className="text-base sm:text-xl text-ink-600 max-w-2xl mx-auto leading-relaxed">
          Deep, holistic monitoring across client browsers, server runtimes, databases, and APIs. No
          frantic alert overload. Clean, quiet, comprehensive.
        </p>

        {/* CTA Buttons */}
        <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
          <button
            onClick={() => (onOpenAuth ? onOpenAuth('register') : onOpenApp())}
            className="w-full sm:w-auto px-6 py-3 bg-forest-800 hover:bg-forest-900 text-white font-semibold text-sm rounded-xl transition-all shadow-md flex items-center justify-center gap-2 group"
          >
            <span>Start Free Project</span>
            <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
          </button>

          <button
            onClick={() => (onOpenAuth ? onOpenAuth('login') : onOpenApp())}
            className="w-full sm:w-auto px-6 py-3 bg-white hover:bg-paper-100 border border-border text-ink-800 font-semibold text-sm rounded-xl transition-all shadow-2xs flex items-center justify-center gap-2"
          >
            <Activity className="w-4 h-4 text-forest-700" />
            <span>Sign In to Workspace</span>
          </button>
        </div>

        {/* Hero Interactive Preview Card */}
        <div className="pt-10 max-w-5xl mx-auto">
          <div className="p-4 sm:p-6 bg-white rounded-2xl border border-border shadow-elevated text-left space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-border">
              <div className="flex items-center gap-3">
                <span className="w-3 h-3 rounded-full bg-forest-600 animate-pulse" />
                <div>
                  <h3 className="font-display text-base sm:text-lg font-bold text-ink-900">
                    {projects[0]?.name || 'Production Storefront & API Fleet'}
                  </h3>
                  <span className="text-xs text-ink-500 font-mono">
                    {projects.length} {projects.length === 1 ? 'Application' : 'Applications'}{' '}
                    Connected • 24/7 Telemetry Streaming
                  </span>
                </div>
              </div>
              <button
                onClick={onOpenApp}
                className="text-xs font-semibold text-forest-800 bg-forest-50 hover:bg-forest-100 border border-forest-200 px-3 py-1.5 rounded-lg flex items-center gap-1.5 self-start sm:self-auto transition-colors"
              >
                <span>Open Full Workspace</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* 4 Quick Stat Pills */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 bg-paper-50 rounded-xl border border-border-subtle">
                <span className="text-[10px] text-ink-500 uppercase font-mono">Uptime SLO</span>
                <div className="font-display text-xl font-bold text-ink-900 mt-0.5 tabular-nums">
                  99.98%
                </div>
                <span className="text-[10px] text-forest-700 font-medium">✓ 6 Global Probes</span>
              </div>
              <div className="p-3 bg-paper-50 rounded-xl border border-border-subtle">
                <span className="text-[10px] text-ink-500 uppercase font-mono">Throughput</span>
                <div className="font-display text-xl font-bold text-ink-900 mt-0.5 tabular-nums">
                  1.48M
                </div>
                <span className="text-[10px] text-forest-700 font-medium">+14.2% Growth</span>
              </div>
              <div className="p-3 bg-paper-50 rounded-xl border border-border-subtle">
                <span className="text-[10px] text-ink-500 uppercase font-mono">p95 Latency</span>
                <div className="font-display text-xl font-bold text-ink-900 mt-0.5 tabular-nums">
                  204ms
                </div>
                <span className="text-[10px] text-ink-500 font-medium">Fast Execution</span>
              </div>
              <div className="p-3 bg-paper-50 rounded-xl border border-border-subtle">
                <span className="text-[10px] text-ink-500 uppercase font-mono">HTTP Errors</span>
                <div className="font-display text-xl font-bold text-coral-700 mt-0.5 tabular-nums">
                  0.08%
                </div>
                <span className="text-[10px] text-coral-600 font-medium">1 Active Incident</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 6 Value Pillars ("Less noise. More understanding.") */}
      <section id="product" className="py-16 px-4 sm:px-6 max-w-6xl mx-auto border-t border-border">
        <div className="text-center max-w-2xl mx-auto mb-12 space-y-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-forest-700 font-mono">
            Full-Stack Observability Architecture
          </span>
          <h2 className="font-display text-3xl sm:text-4xl font-bold text-ink-900">
            Less noise. More understanding.
          </h2>
          <p className="text-sm text-ink-600 leading-relaxed">
            Every layer of your production stack instrumented with lightweight SDKs and unified into
            a single pane of glass.
          </p>
        </div>

        <div id="signals" className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {/* Pillar 1 */}
          <div className="p-6 bg-white rounded-xl border border-border shadow-soft space-y-3">
            <div className="w-10 h-10 rounded-lg bg-forest-50 border border-forest-200 flex items-center justify-center text-forest-800">
              <Globe className="w-5 h-5" />
            </div>
            <h3 className="font-display text-lg font-bold text-ink-900">
              Real User Monitoring (RUM)
            </h3>
            <p className="text-xs text-ink-600 leading-relaxed">
              Track Google Core Web Vitals (LCP, INP, CLS), browser runtime exceptions, slow page
              transitions, and geographical latency with zero PII retention.
            </p>
          </div>

          {/* Pillar 2 */}
          <div className="p-6 bg-white rounded-xl border border-border shadow-soft space-y-3">
            <div className="w-10 h-10 rounded-lg bg-forest-50 border border-forest-200 flex items-center justify-center text-forest-800">
              <Server className="w-5 h-5" />
            </div>
            <h3 className="font-display text-lg font-bold text-ink-900">
              Node.js & Container Fleet
            </h3>
            <p className="text-xs text-ink-600 leading-relaxed">
              Deep V8 engine diagnostics: Resident Set Size (RSS), heap allocated vs used, event
              loop lag, active handles, and garbage collection duration.
            </p>
          </div>

          {/* Pillar 3 */}
          <div className="p-6 bg-white rounded-xl border border-border shadow-soft space-y-3">
            <div className="w-10 h-10 rounded-lg bg-forest-50 border border-forest-200 flex items-center justify-center text-forest-800">
              <Zap className="w-5 h-5" />
            </div>
            <h3 className="font-display text-lg font-bold text-ink-900">
              API Latency & Percentiles
            </h3>
            <p className="text-xs text-ink-600 leading-relaxed">
              Benchmark every endpoint with p50, p95, and p99 percentiles, HTTP status code
              distributions (2xx/4xx/5xx), and timeout frequency alerts.
            </p>
          </div>

          {/* Pillar 4 */}
          <div className="p-6 bg-white rounded-xl border border-border shadow-soft space-y-3">
            <div className="w-10 h-10 rounded-lg bg-forest-50 border border-forest-200 flex items-center justify-center text-forest-800">
              <Database className="w-5 h-5" />
            </div>
            <h3 className="font-display text-lg font-bold text-ink-900">
              Database & Connection Pools
            </h3>
            <p className="text-xs text-ink-600 leading-relaxed">
              Track PostgreSQL connection pool saturation, parameterized slow queries, transaction
              lock contention, and Redis cache hit/miss ratios.
            </p>
          </div>

          {/* Pillar 5 */}
          <div className="p-6 bg-white rounded-xl border border-border shadow-soft space-y-3">
            <div className="w-10 h-10 rounded-lg bg-forest-50 border border-forest-200 flex items-center justify-center text-forest-800">
              <Sparkles className="w-5 h-5" />
            </div>
            <h3 className="font-display text-lg font-bold text-ink-900">
              Sentinel AI & Deterministic RCA
            </h3>
            <p className="text-xs text-ink-600 leading-relaxed">
              Statistical EWMA and MAD change-point anomaly detection coupled with evidence-linked
              LLM reasoning. No guesswork, no destructive actions.
            </p>
          </div>

          {/* Pillar 6 */}
          <div className="p-6 bg-white rounded-xl border border-border shadow-soft space-y-3">
            <div className="w-10 h-10 rounded-lg bg-forest-50 border border-forest-200 flex items-center justify-center text-forest-800">
              <Radio className="w-5 h-5" />
            </div>
            <h3 className="font-display text-lg font-bold text-ink-900">Global Synthetic Uptime</h3>
            <p className="text-xs text-ink-600 leading-relaxed">
              Independent multi-location probes testing availability, TLS certificate expiration
              dates, DNS propagation, and TCP connection timings every 30s.
            </p>
          </div>
        </div>
      </section>

      {/* 3 Simple Steps */}
      <section
        id="quickstart"
        className="py-16 px-4 sm:px-6 max-w-5xl mx-auto border-t border-border"
      >
        <div className="text-center mb-12 space-y-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-forest-700 font-mono">
            Developer Experience First
          </span>
          <h2 className="font-display text-3xl font-bold text-ink-900">
            Start in three simple steps
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="p-5 bg-white rounded-xl border border-border shadow-2xs space-y-2">
            <div className="w-7 h-7 rounded-full bg-forest-800 text-white font-mono font-bold text-xs flex items-center justify-center">
              1
            </div>
            <h4 className="font-display text-base font-bold text-ink-900">
              Install Lightweight SDK
            </h4>
            <div className="bg-paper-100 p-2 rounded font-mono text-[11px] text-forest-900">
              npm i @sentinel-observability/browser
            </div>
            <p className="text-xs text-ink-500 leading-relaxed">
              Or configure standard OpenTelemetry OTLP collectors. Zero heavy dependencies.
            </p>
          </div>

          <div className="p-5 bg-white rounded-xl border border-border shadow-2xs space-y-2">
            <div className="w-7 h-7 rounded-full bg-forest-800 text-white font-mono font-bold text-xs flex items-center justify-center">
              2
            </div>
            <h4 className="font-display text-base font-bold text-ink-900">
              Initialize Credentials
            </h4>
            <div className="bg-paper-100 p-2 rounded font-mono text-[11px] text-forest-900">
              initMonitoring({`{ projectId, key }`})
            </div>
            <p className="text-xs text-ink-500 leading-relaxed">
              Cryptographically isolated keys enforce strict multi-tenant boundary isolation.
            </p>
          </div>

          <div className="p-5 bg-white rounded-xl border border-border shadow-2xs space-y-2">
            <div className="w-7 h-7 rounded-full bg-forest-800 text-white font-mono font-bold text-xs flex items-center justify-center">
              3
            </div>
            <h4 className="font-display text-base font-bold text-ink-900">
              Gain Total Calm Visibility
            </h4>
            <div className="bg-forest-50 p-2 rounded font-mono text-[11px] text-forest-800 font-semibold">
              ✓ 24/7 Signals streaming live
            </div>
            <p className="text-xs text-ink-500 leading-relaxed">
              Watch real-time traces, exceptions, and anomalies stream with zero cognitive stress.
            </p>
          </div>
        </div>
      </section>

      {/* Security & Boundary Isolation Section */}
      <section
        id="security"
        className="py-16 px-4 sm:px-6 max-w-5xl mx-auto border-t border-border"
      >
        <div className="text-center mb-10 space-y-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-forest-700 font-mono">
            Enterprise Security & Zero PII
          </span>
          <h2 className="font-display text-3xl font-bold text-ink-900">
            Engineered for strict privacy boundaries
          </h2>
          <p className="text-sm text-ink-600 max-w-xl mx-auto">
            Sensitive user credentials, authorization tokens, cookies, and payment cards are masked
            at the SDK client boundary before any byte is transmitted.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="p-5 bg-white rounded-xl border border-border shadow-2xs space-y-2.5">
            <div className="w-8 h-8 rounded-lg bg-forest-50 border border-forest-200 flex items-center justify-center text-forest-800">
              <Lock className="w-4 h-4" />
            </div>
            <h4 className="font-display text-base font-bold text-ink-900">
              Client-Side PII Redaction
            </h4>
            <p className="text-xs text-ink-600 leading-relaxed">
              Zero-ReDoS linear regex matching scrubs passwords, session cookies, and credit cards
              prior to transport.
            </p>
          </div>

          <div className="p-5 bg-white rounded-xl border border-border shadow-2xs space-y-2.5">
            <div className="w-8 h-8 rounded-lg bg-forest-50 border border-forest-200 flex items-center justify-center text-forest-800">
              <Shield className="w-4 h-4" />
            </div>
            <h4 className="font-display text-base font-bold text-ink-900">
              Scoped Cryptographic Keys
            </h4>
            <p className="text-xs text-ink-600 leading-relaxed">
              Ingestion keys (`snt_live_*`) are cryptographically scoped to individual applications.
              Zero cross-tenant bleed.
            </p>
          </div>

          <div className="p-5 bg-white rounded-xl border border-border shadow-2xs space-y-2.5">
            <div className="w-8 h-8 rounded-lg bg-forest-50 border border-forest-200 flex items-center justify-center text-forest-800">
              <FileText className="w-4 h-4" />
            </div>
            <h4 className="font-display text-base font-bold text-ink-900">
              Immutable Audit Trails
            </h4>
            <p className="text-xs text-ink-600 leading-relaxed">
              All administrative mutations, role promotions, and incident resolutions are
              cryptographically journaled.
            </p>
          </div>
        </div>
      </section>

      {/* FAQ Accordion ("Good questions. Clear answers.") */}
      <section id="faq" className="py-16 px-4 sm:px-6 max-w-4xl mx-auto border-t border-border">
        <div className="text-center mb-10 space-y-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-forest-700 font-mono">
            Transparency & Clarity
          </span>
          <h2 className="font-display text-3xl font-bold text-ink-900">
            Good questions. Clear answers.
          </h2>
        </div>

        <div className="space-y-3">
          {faqs.map((faq, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div
                key={idx}
                className="rounded-xl border border-border bg-white shadow-2xs overflow-hidden transition-all"
              >
                <button
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  className="w-full p-4 text-left flex items-center justify-between text-sm font-semibold text-ink-900 hover:bg-paper-50 transition-colors cursor-pointer"
                >
                  <span>{faq.q}</span>
                  <ChevronDown
                    className={`w-4 h-4 text-ink-500 transition-transform duration-200 ${
                      isOpen ? 'transform rotate-180' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <div className="px-4 pb-4 text-xs text-ink-600 leading-relaxed border-t border-border-subtle pt-3">
                    {faq.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Figma Banner: "A calmer workday starts with a clearer view." */}
      <section className="py-12 px-4 sm:px-6 max-w-5xl mx-auto">
        <div className="p-8 sm:p-12 rounded-2xl bg-[#E0EEE4] border border-[#CEE4D5] flex flex-col sm:flex-row items-center justify-between gap-6 shadow-sm">
          <div>
            <h3 className="font-serif text-2xl sm:text-3xl font-bold text-[#103623]">
              A calmer workday starts with a clearer view.
            </h3>
            <p className="text-xs sm:text-sm text-[#2E4F3B] mt-1.5">
              Instrument your fleet in 2 minutes. Gain total peace of mind with zero noise.
            </p>
          </div>
          <button
            onClick={() => (onOpenAuth ? onOpenAuth('register') : onOpenApp())}
            className="w-full sm:w-auto px-6 py-3 bg-forest-800 hover:bg-forest-900 text-white font-semibold text-xs rounded-xl transition-all shadow-sm flex items-center justify-center gap-2 cursor-pointer flex-shrink-0"
          >
            <span>Get started</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-border py-12 px-4 sm:px-6 bg-paper-100">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-3">
            <BrandLogo size="md" showTagline />
          </div>

          <div className="flex items-center gap-6 text-xs text-ink-600">
            <a href="#product" className="hover:text-forest-800 transition-colors">
              Product
            </a>
            <a href="#signals" className="hover:text-forest-800 transition-colors">
              Signals
            </a>
            <a href="#security" className="hover:text-forest-800 transition-colors">
              Security
            </a>
            <a
              href="/api/v1/schema"
              target="_blank"
              rel="noreferrer"
              className="hover:text-forest-800 transition-colors"
            >
              Docs
            </a>
            <button
              onClick={() => (onOpenAuth ? onOpenAuth('login') : onOpenApp())}
              className="hover:text-forest-800 transition-colors cursor-pointer"
            >
              Sign in
            </button>
          </div>

          <p className="text-xs text-ink-400 font-mono">
            © 2026 Sentinel Observability Inc. All rights reserved.
          </p>
        </div>
      </footer>
    </div>
  );
}
