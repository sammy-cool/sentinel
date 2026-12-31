'use client';

import React, { useState } from 'react';
import { useTelemetry } from '@/lib/telemetryContext';
import { otlpCollectorConfig } from '@/lib/integrationSnippets';
import { repositoryUrl } from '@/config/publicSite';
import {
  Code2,
  Copy,
  Check,
  Terminal,
  Send,
  Sparkles,
  Layers,
  CheckCircle2,
  ExternalLink,
} from 'lucide-react';

export function IntegrationsView() {
  const {
    projects,
    selectedProjectId,
    setSelectedProjectId,
    setOnboardingOpen,
    ingestCustomTelemetry,
    addToast,
    setActiveTab,
  } = useTelemetry();
  const [activeTabSdk, setActiveTabSdk] = useState<'browser' | 'node' | 'otel' | 'rest'>('browser');
  const [copied, setCopied] = useState<string | null>(null);

  const activeProject = projects.find((p) => p.id === selectedProjectId) || projects[0] || null;
  const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
  const projId = activeProject?.id || 'proj-sample';
  const projKey = activeProject?.ingestionKey || 'key-sample';

  // Ingestion Simulator form state
  const [choice, setChoice] = useState<{ project: string; service: string } | null>(null);
  const testService =
    choice?.project === projId ? choice.service : `${activeProject?.slug || 'api'}-service`;
  const [testLevel, setTestLevel] = useState<'INFO' | 'WARN' | 'ERROR'>('INFO');
  const [testMessage, setTestMessage] = useState(
    'Telemetry heartbeat signal dispatched successfully'
  );

  const handleCopy = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      addToast({
        type: 'warning',
        title: 'Clipboard unavailable',
        message: 'Select and copy the snippet manually.',
      });
      return;
    }
    setCopied(id);
    addToast({
      type: 'info',
      title: 'Code Copied to Clipboard',
      message: 'Paste into your project repository.',
    });
    setTimeout(() => setCopied(null), 2000);
  };

  const handleEmitTestSignal = () => {
    ingestCustomTelemetry({
      type: 'DeveloperInteractiveTest',
      service: testService,
      message: testMessage,
      level: testLevel,
    });
  };

  const browserCode = `<script
  src="${origin}/sdk/sentinel.js"
  data-project-id="${projId}"
  data-ingest-key="${projKey}"
  data-api-url="${origin}"
  async
></script>`;

  const nodeCode = `// Install from your local Sentinel checkout (adjust the path if needed).
// npm install ../sentinel/packages/node-sdk

// Set SENTINEL_INGESTION_KEY in the server process environment.
// Load at the top of your CommonJS server entry point.
const { initMonitoring, middleware } = require('@sentinel-observability/node');

initMonitoring({
  projectId: "${projId}",
  ingestionKey: process.env.SENTINEL_INGESTION_KEY,
  endpoint: "${origin}",
  serviceName: "${activeProject?.slug || 'api-service'}"
});

// For Express or Connect, install request instrumentation:
// app.use(middleware());`;

  const otelCode = otlpCollectorConfig(origin, projId);

  const restCode = `# Submit custom telemetry via REST API
# Set SENTINEL_INGESTION_KEY in your shell environment first.
curl --fail-with-body -sS -X POST ${origin}/api/v1/ingest/events \\
  -H "Authorization: Bearer \${SENTINEL_INGESTION_KEY}" \\
  -H "x-sentinel-project-id: ${projId}" \\
  -H "Content-Type: application/json" \\
  -d '{
    "projectId": "${projId}",
    "service": "${activeProject?.slug || 'worker-service'}",
    "event": "order_completed",
    "level": "INFO",
    "attributes": {
      "orderId": "ord_8921",
      "amount": 149.00
    }
  }'`;

  return (
    <div className="space-y-6 animate-fadeIn pb-12">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-border">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-forest-700">
            <Code2 className="w-3.5 h-3.5" />
            <span>Developer SDKs & Integration Tooling</span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl text-ink-900 font-bold mt-1">
            Developer Integrations
          </h1>
          <p className="text-xs sm:text-sm text-ink-600 mt-1 max-w-2xl leading-relaxed">
            Connect a browser script, a Node.js service, an OpenTelemetry Collector, or an HTTP
            client.
          </p>
        </div>

        <button
          onClick={() => setActiveTab('logs')}
          className="flex min-h-11 items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-white text-ink-700 text-xs font-medium hover:bg-paper-100 transition-colors shadow-2xs self-start md:self-auto"
        >
          <span>View Ingested Stream</span>
          <Terminal className="w-3.5 h-3.5 text-forest-700" />
        </button>
      </div>

      <p className="text-sm text-ink-600">
        Treat browser ingestion keys as public. Use server-side collection when the key must stay
        private.{' '}
        <a
          className="font-semibold text-forest-800 underline underline-offset-4"
          href={repositoryUrl + '/tree/main/examples/real-world-store'}
        >
          Try the synthetic local storefront
        </a>
        .
      </p>
      {!activeProject && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-forest-200 bg-forest-50 p-3 text-sm">
          <p className="text-forest-900">
            Example code only. Create a project before sending data.
          </p>
          <button
            type="button"
            className="min-h-11 rounded-lg bg-forest-800 px-3 font-semibold text-white"
            onClick={() => setOnboardingOpen(true)}
          >
            Create project
          </button>
        </div>
      )}

      {/* Code Snippets Box */}
      <div className="min-w-0 p-3 sm:p-6 bg-white rounded-xl border border-border shadow-soft space-y-4">
        {/* Project Target Selector & SDK Tabs */}
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 border-b border-border pb-3">
          <div className="flex flex-wrap min-w-0 items-center gap-2">
            <span className="text-xs text-ink-500 font-medium">Target Application:</span>
            {projects.length > 0 ? (
              <select
                aria-label="Target application"
                value={activeProject?.id || ''}
                onChange={(e) => setSelectedProjectId(e.target.value)}
                className="min-w-0 min-h-11 w-full sm:w-auto max-w-full px-2.5 py-1.5 rounded-lg border border-border bg-paper-50 text-xs font-semibold text-ink-800 focus:outline-none focus:ring-1 focus:ring-forest-600"
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.environment})
                  </option>
                ))}
              </select>
            ) : (
              <span className="text-xs font-mono text-ink-400">Sample Application</span>
            )}
          </div>

          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="grid grid-cols-2 sm:grid-cols-4 w-full min-w-0 gap-1 bg-paper-100 p-1 rounded-lg border border-border-subtle text-xs">
              <button
                aria-pressed={activeTabSdk === 'browser'}
                onClick={() => setActiveTabSdk('browser')}
                className={`min-w-0 min-h-11 px-1 sm:px-2 py-1.5 [overflow-wrap:anywhere] rounded-md font-medium transition-colors ${
                  activeTabSdk === 'browser'
                    ? 'bg-forest-800 text-white font-semibold'
                    : 'text-ink-600 hover:text-ink-900'
                }`}
              >
                Browser script
              </button>
              <button
                aria-pressed={activeTabSdk === 'node'}
                onClick={() => setActiveTabSdk('node')}
                className={`min-w-0 min-h-11 px-1 sm:px-2 py-1.5 [overflow-wrap:anywhere] rounded-md font-medium transition-colors ${
                  activeTabSdk === 'node'
                    ? 'bg-forest-800 text-white font-semibold'
                    : 'text-ink-600 hover:text-ink-900'
                }`}
              >
                Node.js & Express
              </button>
              <button
                aria-pressed={activeTabSdk === 'otel'}
                onClick={() => setActiveTabSdk('otel')}
                className={`min-w-0 min-h-11 px-1 sm:px-2 py-1.5 [overflow-wrap:anywhere] rounded-md font-medium transition-colors ${
                  activeTabSdk === 'otel'
                    ? 'bg-forest-800 text-white font-semibold'
                    : 'text-ink-600 hover:text-ink-900'
                }`}
              >
                OpenTelemetry OTLP
              </button>
              <button
                aria-pressed={activeTabSdk === 'rest'}
                onClick={() => setActiveTabSdk('rest')}
                className={`min-w-0 min-h-11 px-1 sm:px-2 py-1.5 [overflow-wrap:anywhere] rounded-md font-medium transition-colors ${
                  activeTabSdk === 'rest'
                    ? 'bg-forest-800 text-white font-semibold'
                    : 'text-ink-600 hover:text-ink-900'
                }`}
              >
                REST API (cURL)
              </button>
            </div>

            <button
              onClick={() => {
                const code =
                  activeTabSdk === 'browser'
                    ? browserCode
                    : activeTabSdk === 'node'
                      ? nodeCode
                      : activeTabSdk === 'otel'
                        ? otelCode
                        : restCode;
                handleCopy(code, 'tab-code');
              }}
              className="flex min-h-11 items-center gap-1.5 px-3 py-1.5 bg-paper-100 hover:bg-paper-200 border border-border rounded-lg text-xs font-medium text-ink-700 transition-colors"
            >
              {copied === 'tab-code' ? (
                <Check className="w-3.5 h-3.5 text-forest-700" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span>
                {copied === 'tab-code' ? 'Copied' : activeProject ? 'Copy Code' : 'Copy example'}
              </span>
            </button>
          </div>
        </div>

        {activeTabSdk === 'otel' && (
          <p className="text-xs text-ink-700">
            Traces and logs only. Set SENTINEL_INGESTION_KEY in the Collector environment. Use
            uncompressed OTLP JSON; the metrics endpoint does not store data.
          </p>
        )}
        {/* Code display */}
        <div
          role="region"
          aria-label="Integration code"
          tabIndex={0}
          className="min-w-0 bg-forest-950 text-paper-100 p-4 rounded-xl font-mono text-xs overflow-x-auto leading-relaxed shadow-2xs"
        >
          <pre className="text-[11px] leading-relaxed text-paper-200">
            {activeTabSdk === 'browser' && browserCode}
            {activeTabSdk === 'node' && nodeCode}
            {activeTabSdk === 'otel' && otelCode}
            {activeTabSdk === 'rest' && restCode}
          </pre>
        </div>
      </div>

      {/* Interactive Telemetry Ingestion Simulator Console */}
      <div className="min-w-0 p-3 sm:p-6 bg-white rounded-xl border border-border shadow-soft space-y-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-forest-600 animate-pulse" />
            <h3 className="font-display text-base font-semibold text-ink-900">
              Interactive Live Telemetry Ingestion Console
            </h3>
          </div>
          <p className="text-xs text-ink-500 mt-0.5">
            Send a test log to the selected project. This writes test data to that project.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label
              htmlFor="testService"
              className="block text-[11px] font-semibold text-ink-700 mb-1"
            >
              Service Component
            </label>
            <select
              id="testService"
              value={testService}
              onChange={(e) => setChoice({ project: projId, service: e.target.value })}
              className="w-full min-w-0 min-h-11 px-3 py-2 rounded-lg border border-border bg-paper-50 text-xs font-mono text-ink-800"
            >
              <option value={`${activeProject?.slug || 'web'}-app`}>
                {activeProject?.slug || 'web'}-app (Frontend/Client)
              </option>
              <option value={`${activeProject?.slug || 'api'}-service`}>
                {activeProject?.slug || 'api'}-service (Backend API)
              </option>
              <option value={`${activeProject?.slug || 'worker'}-worker`}>
                {activeProject?.slug || 'worker'}-worker (Background Worker)
              </option>
              <option value="database-pool">database-pool (Database Client)</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="testLevel"
              className="block text-[11px] font-semibold text-ink-700 mb-1"
            >
              Severity Level
            </label>
            <select
              id="testLevel"
              value={testLevel}
              onChange={(e) => setTestLevel(e.target.value as any)}
              className="w-full min-w-0 min-h-11 px-3 py-2 rounded-lg border border-border bg-paper-50 text-xs font-mono text-ink-800"
            >
              <option value="INFO">INFO (Normal beacon)</option>
              <option value="WARN">WARN (Warning threshold)</option>
              <option value="ERROR">ERROR (Exception trigger)</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="testMessage"
              className="block text-[11px] font-semibold text-ink-700 mb-1"
            >
              Message Payload
            </label>
            <input
              type="text"
              id="testMessage"
              value={testMessage}
              onChange={(e) => setTestMessage(e.target.value)}
              className="w-full min-h-11 px-3 py-2 rounded-lg border border-border text-xs text-ink-900"
            />
          </div>
        </div>

        <div className="pt-2 flex justify-end">
          <button
            disabled={!activeProject}
            onClick={handleEmitTestSignal}
            className="flex min-h-11 items-center gap-1.5 px-4 py-2 bg-forest-800 hover:bg-forest-900 text-white text-xs font-semibold rounded-lg transition-colors shadow-2xs disabled:opacity-60"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Emit Telemetry Signal</span>
          </button>
        </div>
      </div>
    </div>
  );
}
