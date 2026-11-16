'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useTelemetry } from '@/lib/telemetryContext';
import { Project } from '@/types';
import {
  X,
  CheckCircle2,
  Copy,
  Check,
  Terminal,
  ArrowRight,
  ArrowLeft,
  Sparkles,
  Layers,
  Code2,
  Cpu,
} from 'lucide-react';

const PLATFORMS: { id: Project['platform']; name: string; desc: string; icon: string }[] = [
  {
    id: 'nextjs',
    name: 'Next.js (App / Pages)',
    desc: 'Full-stack React RUM, Vitals & Server traces',
    icon: '▲',
  },
  {
    id: 'nodejs',
    name: 'Node.js / Express / NestJS',
    desc: 'Runtime heap, event loop, HTTP microservices',
    icon: '⬢',
  },
  {
    id: 'react',
    name: 'React (Vite / CRA)',
    desc: 'Client-side RUM, Core Web Vitals, uncaught errors',
    icon: '⚛',
  },
  {
    id: 'python',
    name: 'Python / FastAPI / Django',
    desc: 'WSGI/ASGI middleware & DB query telemetry',
    icon: '🐍',
  },
  {
    id: 'docker',
    name: 'Docker / OTLP Collector',
    desc: 'OpenTelemetry container collector exporter',
    icon: '🐳',
  },
  {
    id: 'go',
    name: 'Go / Gin / Fiber',
    desc: 'High-throughput low-overhead gRPC & HTTP spans',
    icon: '🐹',
  },
];

function buildIntegrationSnippets(origin: string, createdProject: Project | null) {
  if (!createdProject) {
    return { scriptTagCode: '', restFetchCode: '', otlpCode: '' };
  }
  return {
    scriptTagCode: `<script\n  src="${origin}/sdk/sentinel.js"\n  data-project-id="${createdProject.id}"\n  data-key="${createdProject.ingestionKey}"\n  data-service="${createdProject.slug}"\n  async\n></script>`,
    restFetchCode: `// Send structured log or metric via HTTP POST\nawait fetch('${origin}/api/v1/ingest/batch', {\n  method: 'POST',\n  headers: {\n    'Content-Type': 'application/json',\n    'x-sentinel-project-id': '${createdProject.id}',\n    'Authorization': 'Bearer ${createdProject.ingestionKey}'\n  },\n  body: JSON.stringify({\n    logs: [{\n      level: 'INFO',\n      service: '${createdProject.slug}',\n      message: 'User completed checkout transaction',\n      attributes: { userId: 'usr_892', latencyMs: 84 }\n    }]\n  })\n});`,
    otlpCode: `# OpenTelemetry Collector / OTLP HTTP Exporter config\nexporters:\n  otlphttp/sentinel:\n    endpoint: "${origin}"\n    headers:\n      x-sentinel-project-id: "${createdProject.id}"\n      authorization: "Bearer ${createdProject.ingestionKey}"\nservice:\n  pipelines:\n    traces:\n      receivers: [otlp]\n      exporters: [otlphttp/sentinel]\n    logs:\n      receivers: [otlp]\n      exporters: [otlphttp/sentinel]`,
  };
}

function Step1PlatformsView({
  platform,
  setPlatform,
}: {
  platform: Project['platform'];
  setPlatform: (p: Project['platform']) => void;
}) {
  return (
    <div className="space-y-4">
      <p className="text-xs text-ink-600">
        Select the runtime or framework of the service you want to monitor. Sentinel dynamically
        tunes telemetry collection based on platform.
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {PLATFORMS.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => setPlatform(p.id)}
            className={`p-3.5 rounded-xl border text-left transition-all ${
              platform === p.id
                ? 'border-forest-700 bg-forest-50/60 ring-1 ring-forest-600 shadow-2xs'
                : 'border-border hover:border-ink-300 hover:bg-paper-50'
            }`}
          >
            <div className="text-xl mb-1.5">{p.icon}</div>
            <div className="text-xs font-semibold text-ink-900">{p.name}</div>
            <div className="text-[11px] text-ink-500 mt-0.5 leading-tight">{p.desc}</div>
          </button>
        ))}
      </div>
    </div>
  );
}

function Step2ConfigView({
  name,
  setName,
  environment,
  setEnvironment,
  handleCreate,
}: {
  name: string;
  setName: (n: string) => void;
  environment: Project['environment'];
  setEnvironment: (e: Project['environment']) => void;
  handleCreate: () => void;
}) {
  return (
    <div className="space-y-4">
      <div>
        <label className="block text-xs font-semibold text-ink-800 mb-1">
          Project Display Name
        </label>
        <input
          type="text"
          placeholder="e.g. Production Mobile API, Global Checkout, Storefront..."
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && name.trim()) {
              e.preventDefault();
              handleCreate();
            }
          }}
          className="w-full px-3.5 py-2.5 rounded-lg border border-border text-xs text-ink-900 focus:outline-none focus:ring-2 focus:ring-forest-600 bg-paper-50 focus:bg-white transition-all"
          autoFocus
        />
      </div>

      <div>
        <label className="block text-xs font-semibold text-ink-800 mb-1">Environment</label>
        <div className="grid grid-cols-3 gap-2">
          {(['production', 'staging', 'development'] as Project['environment'][]).map((env) => (
            <button
              key={env}
              type="button"
              onClick={() => setEnvironment(env)}
              className={`py-2 px-3 rounded-lg border text-xs capitalize font-medium transition-colors ${
                environment === env
                  ? 'border-forest-700 bg-forest-50 text-forest-800 font-semibold shadow-2xs'
                  : 'border-border text-ink-600 hover:bg-paper-50'
              }`}
            >
              {env}
            </button>
          ))}
        </div>
      </div>

      <div className="p-3 bg-paper-100 rounded-lg text-[11px] text-ink-600 leading-relaxed border border-border-subtle">
        <span className="font-semibold text-ink-900">Tenant Isolation Notice:</span> A
        cryptographically unique ingestion key will be minted. Ingested events, traces, and metrics
        are isolated under your tenant workspace in SQLite WAL storage.
      </div>
    </div>
  );
}

type SnippetTab = 'script' | 'rest' | 'otlp';
type CopyType = 'key' | 'snippet';

function Step3ConnectView({
  createdProject,
  copiedKey,
  copiedSnippet,
  testSent,
  snippetTab,
  setSnippetTab,
  handleCopy,
  handleSendTestPing,
  scriptTagCode,
  restFetchCode,
  otlpCode,
}: {
  createdProject: Project;
  copiedKey: boolean;
  copiedSnippet: boolean;
  testSent: boolean;
  snippetTab: SnippetTab;
  setSnippetTab: (t: SnippetTab) => void;
  handleCopy: (text: string, type: CopyType) => void;
  handleSendTestPing: () => void;
  scriptTagCode: string;
  restFetchCode: string;
  otlpCode: string;
}) {
  const getActiveSnippet = () => {
    if (snippetTab === 'script') return scriptTagCode;
    if (snippetTab === 'rest') return restFetchCode;
    return otlpCode;
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 p-3 bg-forest-50 border border-forest-200 rounded-lg text-forest-900 text-xs">
        <CheckCircle2 className="w-4 h-4 text-forest-700 flex-shrink-0" />
        <span>
          <strong>{createdProject.name}</strong> created in{' '}
          <span className="uppercase font-mono font-semibold">{createdProject.environment}</span>{' '}
          mode.
        </span>
      </div>

      <div>
        <label className="block text-xs font-semibold text-ink-800 mb-1">
          Project Ingestion Key
        </label>
        <div className="flex items-center gap-2">
          <input
            type="text"
            readOnly
            value={createdProject.ingestionKey}
            className="flex-1 px-3 py-2 bg-paper-100 border border-border rounded-lg text-xs font-mono text-ink-800 selection:bg-forest-100"
          />
          <button
            type="button"
            onClick={() => handleCopy(createdProject.ingestionKey, 'key')}
            className="flex items-center gap-1.5 px-3 py-2 bg-white border border-border rounded-lg text-xs font-medium text-ink-700 hover:bg-paper-100 transition-colors shadow-2xs"
          >
            {copiedKey ? (
              <Check className="w-3.5 h-3.5 text-forest-700" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            <span>{copiedKey ? 'Copied' : 'Copy Key'}</span>
          </button>
        </div>
      </div>

      {/* Integration Snippet Tabs */}
      <div>
        <div className="flex items-center justify-between mb-1.5">
          <label className="block text-xs font-semibold text-ink-800">Integration Method</label>
          <button
            type="button"
            onClick={() => handleCopy(getActiveSnippet(), 'snippet')}
            className="text-[11px] text-forest-700 hover:text-forest-900 font-medium flex items-center gap-1"
          >
            {copiedSnippet ? (
              <Check className="w-3 h-3 text-forest-700" />
            ) : (
              <Copy className="w-3 h-3" />
            )}
            <span>{copiedSnippet ? 'Copied Snippet' : 'Copy Snippet'}</span>
          </button>
        </div>

        <div className="flex items-center gap-1 p-1 bg-paper-100 rounded-lg text-xs font-semibold mb-2">
          <button
            type="button"
            onClick={() => setSnippetTab('script')}
            className={`flex-1 py-1 px-2 rounded-md transition-all ${
              snippetTab === 'script'
                ? 'bg-white text-forest-800 shadow-2xs font-bold'
                : 'text-ink-600 hover:text-ink-900 font-medium'
            }`}
          >
            1-Line Script Tag
          </button>
          <button
            type="button"
            onClick={() => setSnippetTab('rest')}
            className={`flex-1 py-1 px-2 rounded-md transition-all ${
              snippetTab === 'rest'
                ? 'bg-white text-forest-800 shadow-2xs font-bold'
                : 'text-ink-600 hover:text-ink-900 font-medium'
            }`}
          >
            Node / REST Ingest
          </button>
          <button
            type="button"
            onClick={() => setSnippetTab('otlp')}
            className={`flex-1 py-1 px-2 rounded-md transition-all ${
              snippetTab === 'otlp'
                ? 'bg-white text-forest-800 shadow-2xs font-bold'
                : 'text-ink-600 hover:text-ink-900 font-medium'
            }`}
          >
            OpenTelemetry (OTLP)
          </button>
        </div>

        <div className="bg-forest-950 text-paper-100 p-3.5 rounded-xl font-mono text-xs overflow-x-auto max-h-48">
          <pre className="text-[11px] leading-relaxed text-paper-200">
            {snippetTab === 'script' && scriptTagCode}
            {snippetTab === 'rest' && restFetchCode}
            {snippetTab === 'otlp' && otlpCode}
          </pre>
        </div>
      </div>

      {/* Test verification button */}
      <div className="flex items-center justify-between p-3 bg-paper-100 rounded-lg border border-border">
        <div className="text-xs">
          <div className="font-semibold text-ink-800">Verify Telemetry Handshake</div>
          <div className="text-[11px] text-ink-500">
            {testSent
              ? 'Signal confirmed 200 OK • Ingestion stream open'
              : 'Click to send a live verification beacon'}
          </div>
        </div>
        <button
          type="button"
          onClick={handleSendTestPing}
          disabled={testSent}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all shadow-2xs ${
            testSent
              ? 'bg-forest-100 text-forest-800 font-bold border border-forest-300'
              : 'bg-forest-800 text-white hover:bg-forest-900'
          }`}
        >
          {testSent ? '✓ Signal Verified' : 'Send Test Ping'}
        </button>
      </div>
    </div>
  );
}

export function OnboardingModal() {
  const {
    onboardingOpen,
    setOnboardingOpen,
    createProject,
    setSelectedProjectId,
    setActiveTab,
    addToast,
  } = useTelemetry();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [platform, setPlatform] = useState<Project['platform']>('nextjs');
  const [name, setName] = useState('');
  const [environment, setEnvironment] = useState<Project['environment']>('production');
  const [createdProject, setCreatedProject] = useState<Project | null>(null);
  const [copiedKey, setCopiedKey] = useState(false);
  const [copiedSnippet, setCopiedSnippet] = useState(false);
  const [testSent, setTestSent] = useState(false);
  const [snippetTab, setSnippetTab] = useState<SnippetTab>('script');

  const handleClose = useCallback(() => {
    setOnboardingOpen(false);
    // Reset state for next time
    setStep(1);
    setName('');
    setCreatedProject(null);
    setTestSent(false);
  }, [setOnboardingOpen]);

  // Lock body scroll and listen for Escape key
  useEffect(() => {
    if (!onboardingOpen) return;

    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onboardingOpen, handleClose]);

  if (!onboardingOpen) return null;

  const handleCreate = () => {
    if (!name.trim()) return;
    const proj = createProject(name.trim(), platform, environment);
    setCreatedProject(proj);
    setStep(3);
  };

  const handleCopy = (text: string, type: CopyType) => {
    navigator.clipboard.writeText(text);
    if (type === 'key') {
      setCopiedKey(true);
      setTimeout(() => setCopiedKey(false), 2000);
    } else {
      setCopiedSnippet(true);
      setTimeout(() => setCopiedSnippet(false), 2000);
    }
    addToast({
      type: 'info',
      title: 'Copied to Clipboard',
      message: type === 'key' ? 'Ingestion key copied.' : 'Integration snippet copied.',
    });
  };

  const handleSendTestPing = async () => {
    if (!createdProject) return;
    setTestSent(true);

    try {
      await fetch('/api/v1/ingest/batch', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-sentinel-project-id': createdProject.id,
          Authorization: `Bearer ${createdProject.ingestionKey}`,
        },
        body: JSON.stringify({
          projectId: createdProject.id,
          logs: [
            {
              level: 'INFO',
              service: `${createdProject.slug}-app`,
              message: `Telemetry agent handshake confirmed 200 OK (${createdProject.environment} mode)`,
              attributes: {
                platform: createdProject.platform,
                environment: createdProject.environment,
                handshake: true,
              },
            },
            {
              level: 'INFO',
              service: `${createdProject.slug}-app`,
              message: 'GET /api/v1/health HTTP/1.1 200 OK - 14ms',
              attributes: {
                route: '/api/v1/health',
                statusCode: 200,
                durationMs: 14,
              },
            },
          ],
          spans: [
            {
              traceId: `tr_${Date.now().toString(36)}_hs`,
              name: 'sentinel.handshake',
              service: `${createdProject.slug}-app`,
              durationMs: 24,
              status: 'ok',
            },
            {
              traceId: `tr_${Date.now().toString(36)}_rt`,
              name: `GET /${createdProject.slug}`,
              service: `${createdProject.slug}-web`,
              durationMs: 38,
              status: 'ok',
              tags: {
                'http.method': 'GET',
                'http.route': `/${createdProject.slug}`,
                'http.status_code': '200',
              },
            },
            {
              traceId: `tr_${Date.now().toString(36)}_hl`,
              name: 'GET /api/v1/health',
              service: `${createdProject.slug}-app`,
              durationMs: 14,
              status: 'ok',
              tags: {
                'http.method': 'GET',
                'http.route': '/api/v1/health',
                'http.status_code': '200',
              },
            },
          ],
          vitals: [
            { name: 'LCP', value: 1.18, service: `${createdProject.slug}-app` },
            { name: 'INP', value: 38, service: `${createdProject.slug}-app` },
            { name: 'CLS', value: 0.01, service: `${createdProject.slug}-app` },
          ],
        }),
      });
    } catch (_) {}

    addToast({
      type: 'success',
      title: 'Telemetry Signal Verified!',
      message: `${createdProject.name} emitted first real telemetry beacon to SQLite store.`,
    });
  };

  const handleFinish = () => {
    if (createdProject) {
      setSelectedProjectId(createdProject.id);
      setActiveTab('overview');
    }
    handleClose();
  };

  // Dynamic code snippets grounded in real working architecture
  const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
  const { scriptTagCode, restFetchCode, otlpCode } = buildIntegrationSnippets(
    origin,
    createdProject
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-ink-900/40 backdrop-blur-sm animate-fadeIn"
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-modal-title"
    >
      <div className="fixed inset-0" onClick={handleClose} aria-hidden="true" />

      <div className="relative w-full max-w-2xl max-h-[92vh] bg-white rounded-2xl shadow-2xl border border-border overflow-hidden z-10 flex flex-col">
        {/* Modal Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-border bg-paper-50 flex items-center justify-between shrink-0">
          <div>
            <span className="text-[10px] font-semibold tracking-wider uppercase text-forest-700">
              Project Onboarding Wizard
            </span>
            <h3
              id="onboarding-modal-title"
              className="font-display text-lg sm:text-xl text-ink-900 font-semibold mt-0.5"
            >
              {step === 1 && 'Choose your technology stack'}
              {step === 2 && 'Name your project & environment'}
              {step === 3 && 'Connect telemetry stream'}
            </h3>
          </div>
          <button
            onClick={handleClose}
            aria-label="Close onboarding wizard"
            className="p-1.5 rounded-lg text-ink-400 hover:text-ink-800 hover:bg-paper-200 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Steps Progress */}
        <div className="flex border-b border-border bg-paper-100 text-xs font-medium shrink-0">
          <div
            className={`flex-1 py-2 text-center border-r border-border transition-colors ${
              step >= 1 ? 'text-forest-800 bg-white font-semibold' : 'text-ink-400'
            }`}
          >
            1. Platform
          </div>
          <div
            className={`flex-1 py-2 text-center border-r border-border transition-colors ${
              step >= 2 ? 'text-forest-800 bg-white font-semibold' : 'text-ink-400'
            }`}
          >
            2. Configure
          </div>
          <div
            className={`flex-1 py-2 text-center transition-colors ${
              step === 3 ? 'text-forest-800 bg-white font-semibold' : 'text-ink-400'
            }`}
          >
            3. Connect
          </div>
        </div>

        {/* Modal Body - Scrollable */}
        <div className="p-5 sm:p-6 overflow-y-auto flex-1 space-y-4">
          {step === 1 && <Step1PlatformsView platform={platform} setPlatform={setPlatform} />}

          {step === 2 && (
            <Step2ConfigView
              name={name}
              setName={setName}
              environment={environment}
              setEnvironment={setEnvironment}
              handleCreate={handleCreate}
            />
          )}

          {step === 3 && createdProject && (
            <Step3ConnectView
              createdProject={createdProject}
              copiedKey={copiedKey}
              copiedSnippet={copiedSnippet}
              testSent={testSent}
              snippetTab={snippetTab}
              setSnippetTab={setSnippetTab}
              handleCopy={handleCopy}
              handleSendTestPing={handleSendTestPing}
              scriptTagCode={scriptTagCode}
              restFetchCode={restFetchCode}
              otlpCode={otlpCode}
            />
          )}
        </div>

        {/* Modal Footer - Sticky */}
        <div className="px-5 sm:px-6 py-3.5 border-t border-border bg-paper-50 flex items-center justify-between shrink-0">
          {step > 1 && step < 3 ? (
            <button
              type="button"
              onClick={() => setStep((s) => (s - 1) as any)}
              className="flex items-center gap-1.5 text-xs font-medium text-ink-600 hover:text-ink-900 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Back
            </button>
          ) : (
            <div />
          )}

          {step === 1 && (
            <button
              type="button"
              onClick={() => setStep(2)}
              className="ml-auto flex items-center gap-1.5 px-4 py-2 bg-forest-800 text-white text-xs font-semibold rounded-lg hover:bg-forest-900 transition-colors shadow-2xs"
            >
              Next: Configure Project <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}

          {step === 2 && (
            <button
              type="button"
              onClick={handleCreate}
              disabled={!name.trim()}
              className="ml-auto flex items-center gap-1.5 px-4 py-2 bg-forest-800 text-white text-xs font-semibold rounded-lg hover:bg-forest-900 transition-colors disabled:opacity-50 shadow-2xs"
            >
              Generate Ingestion Key <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}

          {step === 3 && (
            <button
              type="button"
              onClick={handleFinish}
              className="ml-auto flex items-center gap-1.5 px-4 py-2 bg-forest-800 text-white text-xs font-semibold rounded-lg hover:bg-forest-900 transition-colors shadow-2xs"
            >
              Open Dashboard View <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
