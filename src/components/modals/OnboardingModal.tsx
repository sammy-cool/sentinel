'use client';

import React, { useState } from 'react';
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
} from 'lucide-react';

export function OnboardingModal() {
  const { onboardingOpen, setOnboardingOpen, createProject, setSelectedProjectId, setActiveTab, addToast } =
    useTelemetry();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [platform, setPlatform] = useState<Project['platform']>('nextjs');
  const [name, setName] = useState('');
  const [environment, setEnvironment] = useState<Project['environment']>('production');
  const [createdProject, setCreatedProject] = useState<Project | null>(null);
  const [copiedKey, setCopiedKey] = useState(false);
  const [testSent, setTestSent] = useState(false);

  if (!onboardingOpen) return null;

  const platforms: { id: Project['platform']; name: string; desc: string; icon: string }[] = [
    { id: 'nextjs', name: 'Next.js (App / Pages)', desc: 'Full-stack React RUM & Server telemetry', icon: '▲' },
    { id: 'nodejs', name: 'Node.js / Express / NestJS', desc: 'Runtime memory, event loop, HTTP traces', icon: '⬢' },
    { id: 'react', name: 'React (Vite / CRA)', desc: 'Client-side RUM, Core Web Vitals, errors', icon: '⚛' },
    { id: 'python', name: 'Python / FastAPI / Django', desc: 'WSGI/ASGI middleware & DB telemetry', icon: '🐍' },
    { id: 'docker', name: 'Docker / OTLP Collector', desc: 'OpenTelemetry collector container exporter', icon: '🐳' },
    { id: 'go', name: 'Go / Gin / Fiber', desc: 'High-throughput low-overhead gRPC / HTTP', icon: '🐹' },
  ];

  const handleCreate = () => {
    if (!name.trim()) return;
    const proj = createProject(name.trim(), platform, environment);
    setCreatedProject(proj);
    setStep(3);
  };

  const handleCopy = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(true);
    setTimeout(() => setCopiedKey(false), 2000);
  };

  const handleSendTestPing = () => {
    setTestSent(true);
    addToast({
      type: 'success',
      title: 'First Telemetry Signal Received!',
      message: `${createdProject?.name} emitted test beacon via HTTPS POST 200 OK`,
    });
  };

  const handleFinish = () => {
    if (createdProject) {
      setSelectedProjectId(createdProject.id);
      setActiveTab('overview');
    }
    setOnboardingOpen(false);
    // Reset state for next time
    setStep(1);
    setName('');
    setCreatedProject(null);
    setTestSent(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink-900/40 backdrop-blur-sm animate-fadeIn">
      <div className="fixed inset-0" onClick={() => setOnboardingOpen(false)} />

      <div className="relative w-full max-w-xl bg-white rounded-2xl shadow-2xl border border-border overflow-hidden z-10 flex flex-col">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-border bg-paper-50 flex items-center justify-between">
          <div>
            <span className="text-[10px] font-semibold tracking-wider uppercase text-forest-700">
              Project Onboarding Wizard
            </span>
            <h3 className="font-display text-xl text-ink-900 font-semibold mt-0.5">
              {step === 1 && 'Choose your technology stack'}
              {step === 2 && 'Name your project & environment'}
              {step === 3 && 'Your first signal is ready'}
            </h3>
          </div>
          <button
            onClick={() => setOnboardingOpen(false)}
            className="p-1 rounded-lg text-ink-400 hover:text-ink-800 hover:bg-paper-200 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Steps Progress */}
        <div className="flex border-b border-border bg-paper-100 text-xs font-medium">
          <div
            className={`flex-1 py-2 text-center border-r border-border ${
              step >= 1 ? 'text-forest-800 bg-white font-semibold' : 'text-ink-400'
            }`}
          >
            1. Platform
          </div>
          <div
            className={`flex-1 py-2 text-center border-r border-border ${
              step >= 2 ? 'text-forest-800 bg-white font-semibold' : 'text-ink-400'
            }`}
          >
            2. Configure
          </div>
          <div
            className={`flex-1 py-2 text-center ${
              step === 3 ? 'text-forest-800 bg-white font-semibold' : 'text-ink-400'
            }`}
          >
            3. Connect
          </div>
        </div>

        {/* Modal Body */}
        <div className="p-6">
          {step === 1 && (
            <div className="space-y-4">
              <p className="text-xs text-ink-600">
                Select the primary runtime or framework of the application you want to monitor.
              </p>
              <div className="grid grid-cols-2 gap-3">
                {platforms.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => setPlatform(p.id)}
                    className={`p-3.5 rounded-xl border text-left transition-all ${
                      platform === p.id
                        ? 'border-forest-700 bg-forest-50/50 ring-1 ring-forest-600 shadow-2xs'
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
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-ink-800 mb-1">
                  Project Display Name
                </label>
                <input
                  type="text"
                  placeholder="e.g. Acme Mobile API, Global Checkout, Storefront..."
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-border text-xs text-ink-900 focus:outline-none focus:ring-2 focus:ring-forest-600"
                  autoFocus
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink-800 mb-1">
                  Environment
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(['production', 'staging', 'development'] as Project['environment'][]).map(
                    (env) => (
                      <button
                        key={env}
                        type="button"
                        onClick={() => setEnvironment(env)}
                        className={`py-2 px-3 rounded-lg border text-xs capitalize font-medium transition-colors ${
                          environment === env
                            ? 'border-forest-700 bg-forest-50 text-forest-800 font-semibold'
                            : 'border-border text-ink-600 hover:bg-paper-50'
                        }`}
                      >
                        {env}
                      </button>
                    )
                  )}
                </div>
              </div>

              <div className="p-3 bg-paper-100 rounded-lg text-[11px] text-ink-600 leading-relaxed border border-border-subtle">
                <span className="font-semibold text-ink-900">Tenant Isolation Notice:</span> A unique
                ingestion key will be cryptographically minted for this project. Events are strictly
                quarantined to your organization tenant boundary.
              </div>
            </div>
          )}

          {step === 3 && createdProject && (
            <div className="space-y-4">
              <div className="flex items-center gap-2 p-3 bg-forest-50 border border-forest-200 rounded-lg text-forest-900 text-xs">
                <CheckCircle2 className="w-4 h-4 text-forest-700 flex-shrink-0" />
                <span>
                  <strong>{createdProject.name}</strong> created in{' '}
                  <span className="uppercase font-mono">{createdProject.environment}</span> mode.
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
                    className="flex-1 px-3 py-2 bg-paper-100 border border-border rounded-lg text-xs font-mono text-ink-800"
                  />
                  <button
                    onClick={() => handleCopy(createdProject.ingestionKey)}
                    className="flex items-center gap-1.5 px-3 py-2 bg-white border border-border rounded-lg text-xs font-medium text-ink-700 hover:bg-paper-100 transition-colors"
                  >
                    {copiedKey ? <Check className="w-3.5 h-3.5 text-forest-700" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedKey ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
              </div>

              {/* Code Snippet */}
              <div>
                <label className="block text-xs font-semibold text-ink-800 mb-1">
                  Install & Initialize SDK
                </label>
                <div className="bg-forest-950 text-paper-100 p-3.5 rounded-xl font-mono text-xs overflow-x-auto">
                  <div className="text-ink-400 mb-2"># 1. Install SDK package</div>
                  <div className="text-forest-300">
                    npm install @sentinel-observability/{platform === 'nodejs' ? 'node' : 'browser'}
                  </div>
                  <div className="text-ink-400 my-2"># 2. In your application entrypoint:</div>
                  <pre className="text-[11px] leading-relaxed text-paper-200">
{`import { initMonitoring } from '@sentinel-observability/${platform === 'nodejs' ? 'node' : 'browser'}';

initMonitoring({
  projectId: "${createdProject.id}",
  ingestionKey: "${createdProject.ingestionKey}",
  environment: "${createdProject.environment}",
  captureErrors: true,
  captureWebVitals: true,
  captureNetwork: true
});`}
                  </pre>
                </div>
              </div>

              {/* Test verification button */}
              <div className="flex items-center justify-between p-3 bg-paper-100 rounded-lg border border-border">
                <div className="text-xs">
                  <div className="font-semibold text-ink-800">Verify Telemetry Handshake</div>
                  <div className="text-[11px] text-ink-500">
                    {testSent ? 'Signal confirmed 200 OK • Ingestion stream open' : 'Click to send a live mock test ping'}
                  </div>
                </div>
                <button
                  onClick={handleSendTestPing}
                  disabled={testSent}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                    testSent
                      ? 'bg-forest-100 text-forest-800 font-semibold'
                      : 'bg-forest-800 text-white hover:bg-forest-900'
                  }`}
                >
                  {testSent ? '✓ Signal Verified' : 'Send Test Ping'}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-3.5 border-t border-border bg-paper-50 flex items-center justify-between">
          {step > 1 && step < 3 ? (
            <button
              onClick={() => setStep((s) => (s - 1) as any)}
              className="flex items-center gap-1.5 text-xs font-medium text-ink-600 hover:text-ink-900"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Back
            </button>
          ) : (
            <div />
          )}

          {step === 1 && (
            <button
              onClick={() => setStep(2)}
              className="ml-auto flex items-center gap-1.5 px-4 py-2 bg-forest-800 text-white text-xs font-semibold rounded-lg hover:bg-forest-900 transition-colors"
            >
              Next: Configure Project <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}

          {step === 2 && (
            <button
              onClick={handleCreate}
              disabled={!name.trim()}
              className="ml-auto flex items-center gap-1.5 px-4 py-2 bg-forest-800 text-white text-xs font-semibold rounded-lg hover:bg-forest-900 transition-colors disabled:opacity-50"
            >
              Generate Ingestion Key <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}

          {step === 3 && (
            <button
              onClick={handleFinish}
              className="ml-auto flex items-center gap-1.5 px-4 py-2 bg-forest-800 text-white text-xs font-semibold rounded-lg hover:bg-forest-900 transition-colors"
            >
              Open Dashboard View <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
