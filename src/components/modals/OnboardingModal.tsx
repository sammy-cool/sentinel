'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useTelemetry } from '@/lib/telemetryContext';
import { Project } from '@/types';
import { otlpCollectorConfig } from '@/lib/integrationSnippets';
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
    scriptTagCode: `<script\n  src="${origin}/sdk/sentinel.js"\n  data-project-id="${createdProject.id}"\n  data-ingest-key="${createdProject.ingestionKey}"\n  data-api-url="${origin}"\n  async\n></script>`,
    restFetchCode: `// Set SENTINEL_INGESTION_KEY in your server environment.\n// Send a structured log via HTTP POST (from an async server function).\nawait fetch(${JSON.stringify(origin + '/api/v1/ingest/batch')}, {\n  method: 'POST',\n  headers: {\n    'Content-Type': 'application/json',\n    'x-sentinel-project-id': ${JSON.stringify(createdProject.id)},\n    'Authorization': 'Bearer ' + process.env.SENTINEL_INGESTION_KEY\n  },\n  body: JSON.stringify({\n    logs: [{\n      level: 'INFO',\n      service: ${JSON.stringify(createdProject.slug)},\n      message: 'User completed checkout transaction',\n      attributes: { userId: 'usr_892', latencyMs: 84 }\n    }]\n  })\n});`,
    otlpCode: otlpCollectorConfig(origin, createdProject.id),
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
        Select the runtime or framework of the service you want to monitor.
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {PLATFORMS.map((p) => (
          <button
            key={p.id}
            aria-pressed={platform === p.id}
            type="button"
            onClick={() => setPlatform(p.id)}
            className={`p-3.5 rounded-xl border text-left transition-all ${
              platform === p.id
                ? 'border-forest-700 bg-forest-50/60 ring-1 ring-forest-600 shadow-2xs'
                : 'border-border hover:border-ink-300 hover:bg-paper-50'
            }`}
          >
            <div aria-hidden="true" className="text-xl mb-1.5">
              {p.icon}
            </div>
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
        <label
          htmlFor="project-display-name"
          className="block text-xs font-semibold text-ink-800 mb-1"
        >
          Project Display Name
        </label>
        <input
          type="text"
          id="project-display-name"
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
        <p className="block text-xs font-semibold text-ink-800 mb-1">Environment</p>
        <div
          role="group"
          aria-label="Environment"
          className="grid grid-cols-1 sm:grid-cols-3 gap-2"
        >
          {(['production', 'staging', 'development'] as Project['environment'][]).map((env) => (
            <button
              key={env}
              aria-pressed={environment === env}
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
        Anyone with the ingestion key can submit telemetry to this project. The pre-release
        workspace uses a shared operator credential, not separate user accounts or tenant isolation.
        Start with non-sensitive test data.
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
  busy,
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
  busy: boolean;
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
          <strong className="break-all">{createdProject.name}</strong> created in{' '}
          <span className="uppercase font-mono font-semibold">{createdProject.environment}</span>{' '}
          mode.
        </span>
      </div>

      <div>
        <label
          htmlFor="project-ingestion-key"
          className="block text-xs font-semibold text-ink-800 mb-1"
        >
          Project Ingestion Key
        </label>
        <div className="flex items-center gap-2">
          <input
            type="text"
            id="project-ingestion-key"
            readOnly
            value={createdProject.ingestionKey}
            className="min-w-0 flex-1 px-3 py-2 bg-paper-100 border border-border rounded-lg text-xs font-mono text-ink-800 selection:bg-forest-100"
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
          <span className="block text-xs font-semibold text-ink-800">Integration method</span>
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

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-1 p-1 bg-paper-100 rounded-lg text-xs font-semibold mb-2">
          <button
            type="button"
            aria-pressed={snippetTab === 'script'}
            onClick={() => setSnippetTab('script')}
            className={`flex-1 py-1 px-2 rounded-md transition-all ${
              snippetTab === 'script'
                ? 'bg-white text-forest-800 shadow-2xs font-bold'
                : 'text-ink-600 hover:text-ink-900 font-medium'
            }`}
          >
            Browser script
          </button>
          <button
            type="button"
            aria-pressed={snippetTab === 'rest'}
            onClick={() => setSnippetTab('rest')}
            className={`flex-1 py-1 px-2 rounded-md transition-all ${
              snippetTab === 'rest'
                ? 'bg-white text-forest-800 shadow-2xs font-bold'
                : 'text-ink-600 hover:text-ink-900 font-medium'
            }`}
          >
            REST
          </button>
          <button
            type="button"
            aria-pressed={snippetTab === 'otlp'}
            onClick={() => setSnippetTab('otlp')}
            className={`flex-1 py-1 px-2 rounded-md transition-all ${
              snippetTab === 'otlp'
                ? 'bg-white text-forest-800 shadow-2xs font-bold'
                : 'text-ink-600 hover:text-ink-900 font-medium'
            }`}
          >
            OpenTelemetry
          </button>
        </div>

        {snippetTab === 'script' && (
          <p className="mb-2 text-xs text-ink-700">
            The browser script exposes the ingestion key to visitors. Use a dedicated project for
            browser data and allow your site’s origin in Sentinel.
          </p>
        )}
        {snippetTab === 'otlp' && (
          <p className="mb-2 text-xs text-ink-700">
            Set SENTINEL_INGESTION_KEY in the Collector environment. Sentinel accepts uncompressed
            OTLP JSON traces and logs; OTLP metrics storage is not supported.
          </p>
        )}
        <div className="bg-forest-950 text-paper-100 p-3.5 rounded-xl font-mono text-xs overflow-x-auto max-h-48">
          <pre className="text-[11px] leading-relaxed text-paper-200">
            {snippetTab === 'script' && scriptTagCode}
            {snippetTab === 'rest' && restFetchCode}
            {snippetTab === 'otlp' && otlpCode}
          </pre>
        </div>
      </div>

      {/* Test verification button */}
      <div className="flex flex-wrap gap-2 items-center justify-between p-3 bg-paper-100 rounded-lg border border-border">
        <div className="text-xs">
          <div className="font-semibold text-ink-800">Verify Telemetry Handshake</div>
          <div className="text-[11px] text-ink-500">
            {testSent ? 'One test log accepted' : 'Send one test log from this dashboard'}
          </div>
        </div>
        <button
          type="button"
          onClick={handleSendTestPing}
          disabled={testSent || busy}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all shadow-2xs ${
            testSent
              ? 'bg-forest-100 text-forest-800 font-bold border border-forest-300'
              : 'bg-forest-800 text-white hover:bg-forest-900'
          }`}
        >
          {testSent ? '✓ Signal Verified' : busy ? 'Sending…' : 'Send Test Ping'}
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
  const [busy, setBusy] = useState(false);
  const [testSent, setTestSent] = useState(false);
  const [snippetTab, setSnippetTab] = useState<SnippetTab>('script');

  const panel = React.useRef<HTMLDialogElement>(null);
  const heading = React.useRef<HTMLHeadingElement>(null);
  const [problem, setProblem] = useState('');
  const handleClose = useCallback(() => {
    if (busy) return;
    panel.current?.close?.();
    if (document.activeElement === document.body) document.getElementById('workspace')?.focus();
    setOnboardingOpen(false);
    // Reset state for next time
    setStep(1);
    setName('');
    setCreatedProject(null);
    setTestSent(false);
    setProblem('');
    setCopiedKey(false);
    setCopiedSnippet(false);
    setEnvironment('production');
    setSnippetTab('script');
    setPlatform('nextjs');
  }, [setOnboardingOpen, busy]);

  useEffect(() => {
    const dialog = panel.current;
    if (!onboardingOpen || !dialog) return;
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.open = true;
    return () => {
      dialog.close?.();
      document.body.style.overflow = originalOverflow;
    };
  }, [onboardingOpen]);

  useEffect(() => {
    if (onboardingOpen && step !== 2) heading.current?.focus();
  }, [onboardingOpen, step]);

  if (!onboardingOpen) return null;

  const handleCreate = async () => {
    if (busy || !name.trim()) return;
    setProblem('');
    setBusy(true);
    const proj = await createProject(name.trim(), platform, environment);
    setBusy(false);
    if (!proj) {
      setProblem('Could not create the project. Check the project name and try again.');
      return;
    }
    setCreatedProject(proj);
    setStep(3);
  };

  const handleCopy = async (text: string, type: CopyType) => {
    setProblem('');
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      setProblem('Clipboard unavailable. Select the text and copy it manually.');
      addToast({
        type: 'warning',
        title: 'Clipboard unavailable',
        message: 'Select the text and copy it manually.',
      });
      return;
    }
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
    if (!createdProject || busy || testSent) return;
    setProblem('');
    setBusy(true);
    try {
      const response = await fetch('/api/v1/ingest/batch', {
        method: 'POST',
        signal: AbortSignal.timeout(15000),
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
              service: createdProject.slug,
              message: 'Test ping from Sentinel onboarding',
              attributes: { handshake: true },
            },
          ],
        }),
      });
      if (!response.ok || (await response.json()).ingested !== 1) throw new Error('Ping rejected');
      setTestSent(true);
      addToast({
        type: 'success',
        title: 'Telemetry Signal Verified',
        message: `Sentinel accepted a test log for ${createdProject.name}.`,
      });
    } catch {
      setProblem('Could not confirm the test log. Check the project key and try again.');
      addToast({
        type: 'error',
        title: 'Test ping could not be confirmed',
        message: 'Check the project key and try again.',
      });
    } finally {
      setBusy(false);
    }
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
    <dialog
      ref={panel}
      className="m-auto max-w-2xl w-[calc(100%-1.5rem)] max-h-[94dvh] rounded-2xl p-0 bg-transparent backdrop:bg-ink-900/40 backdrop:backdrop-blur-sm [&_button]:min-h-11 [&_button]:min-w-11 [&_input]:min-h-11"
      onCancel={(event) => {
        event.preventDefault();
        handleClose();
      }}
      onKeyDown={(event) => {
        if ((event.ctrlKey || event.metaKey) && event.key === 'k') {
          event.preventDefault();
          event.stopPropagation();
        }
      }}
      aria-modal="true"
      aria-labelledby="onboarding-modal-title"
    >
      <div className="fixed inset-0" onClick={handleClose} aria-hidden="true" />

      <div className="relative w-full max-w-2xl max-h-[94dvh] bg-white rounded-2xl shadow-2xl border border-border overflow-hidden z-10 flex flex-col">
        {/* Modal Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-border bg-paper-50 flex items-center justify-between shrink-0">
          <div>
            <span className="text-[10px] font-semibold tracking-wider uppercase text-forest-700">
              Project Onboarding Wizard
            </span>
            <h3
              ref={heading}
              tabIndex={-1}
              id="onboarding-modal-title"
              className="font-display text-lg sm:text-xl text-ink-900 font-semibold mt-0.5"
            >
              {step === 1 && 'Choose your technology stack'}
              {step === 2 && 'Name your project & environment'}
              {step === 3 && 'Connect telemetry stream'}
            </h3>
          </div>
          <button
            disabled={busy}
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
            aria-current={step === 1 ? 'step' : undefined}
            className={`flex-1 py-2 text-center border-r border-border transition-colors ${
              step >= 1 ? 'text-forest-800 bg-white font-semibold' : 'text-ink-400'
            }`}
          >
            1. Platform
          </div>
          <div
            aria-current={step === 2 ? 'step' : undefined}
            className={`flex-1 py-2 text-center border-r border-border transition-colors ${
              step >= 2 ? 'text-forest-800 bg-white font-semibold' : 'text-ink-400'
            }`}
          >
            2. Configure
          </div>
          <div
            aria-current={step === 3 ? 'step' : undefined}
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
              busy={busy}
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

        {problem && (
          <p role="alert" className="text-sm text-coral-700 px-5 py-2">
            {problem}
          </p>
        )}
        {/* Modal Footer - Sticky */}
        <div className="px-5 sm:px-6 py-3.5 border-t border-border bg-paper-50 flex items-center justify-between shrink-0">
          {step > 1 && step < 3 ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setProblem('');
                setStep(1);
              }}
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
              disabled={busy || !name.trim()}
              className="ml-auto flex items-center gap-1.5 px-4 py-2 bg-forest-800 text-white text-xs font-semibold rounded-lg hover:bg-forest-900 transition-colors disabled:opacity-50 shadow-2xs"
            >
              {busy ? 'Creating project…' : 'Generate Ingestion Key'}{' '}
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}

          {step === 3 && (
            <button
              type="button"
              disabled={busy}
              onClick={handleFinish}
              className="ml-auto flex items-center gap-1.5 px-4 py-2 bg-forest-800 text-white text-xs font-semibold rounded-lg hover:bg-forest-900 transition-colors shadow-2xs"
            >
              Open Dashboard View <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </dialog>
  );
}
