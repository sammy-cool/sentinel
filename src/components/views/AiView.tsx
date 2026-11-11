'use client';

import React, { useState } from 'react';
import { useTelemetry } from '@/lib/telemetryContext';
import {
  Sparkles,
  Search,
  Send,
  CheckCircle2,
  AlertTriangle,
  Layers,
  ArrowRight,
  ShieldCheck,
  Bot,
  User,
  Clock,
} from 'lucide-react';

interface ChatMessage {
  id: string;
  sender: 'ai' | 'user';
  text: string;
  evidence?: { title: string; type: string; link: string }[];
}

export function AiView() {
  const { incidents, metrics, errors } = useTelemetry();
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'm-1',
      sender: 'ai',
      text: 'Good afternoon. I am Sentinel SRE Intelligence. I have synthesized 1.48M telemetry events across your 5 connected services. An active anomaly was detected at 14:08 UTC following deployment v2.14.0. How can I assist your investigation?',
    },
    {
      id: 'm-2',
      sender: 'user',
      text: 'What caused the p95 latency surge in the Core API Gateway at 14:10 UTC?',
    },
    {
      id: 'm-3',
      sender: 'ai',
      text: `Based on verified telemetry correlation:
1. At 14:00 UTC, release v2.14.0 was deployed with changes to inventory decrement logic in order-service.
2. At 14:08 UTC, PostgreSQL connection pool utilization climbed rapidly from 36% to 84% (42/50 connections occupied).
3. The lack of an index on order status caused lock contention, leading to database acquisition timeouts.
4. Concurrently, upstream payment calls to Stripe timed out after 5000ms, resulting in 504 Gateway Timeouts for 34 user checkout sessions.

Hypothesis Confidence: 89% (Evidence-grounded).
Recommended Remediation:
• Roll back commit 4a7f9b or apply the missing composite index on orders(user_id, status).
• Temporarily increase PostgreSQL pool max connections from 50 to 75.`,
      evidence: [
        { title: 'Metric: http.latency.p95 spiked to 340ms', type: 'Metric', link: 'api' },
        { title: 'Log: pg-pool utilization reached 84%', type: 'Log', link: 'logs' },
        { title: 'Error: GatewayTimeoutException (48 occurrences)', type: 'Error', link: 'errors' },
        { title: 'Trace: tr_3c2d1e0f9a8b (Stripe socket timeout)', type: 'Trace', link: 'traces' },
      ],
    },
  ]);

  const [input, setInput] = useState('');

  const handleSend = () => {
    if (!input.trim()) return;

    const userMsg: ChatMessage = {
      id: `usr-${Date.now()}`,
      sender: 'user',
      text: input,
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');

    // Simulated reasoned response
    setTimeout(() => {
      const aiReply: ChatMessage = {
        id: `ai-${Date.now()}`,
        sender: 'ai',
        text: `Analysis for "${input}":
Telemetry analysis across the last 60 minutes indicates normal operation in 4 of 5 services. Only the Core API Gateway is exhibiting elevated event loop lag (8.4ms) and connection pool saturation.

No destructive actions are executed automatically. All findings link directly to ingested traces and structured logs.`,
        evidence: [
          { title: 'Fleet Node: api-gateway-01 (62% CPU, 8.4ms lag)', type: 'Server', link: 'servers' },
          { title: 'PostgreSQL: 18 active connections', type: 'Database', link: 'database' },
        ],
      };
      setMessages((prev) => [...prev, aiReply]);
    }, 600);
  };

  return (
    <div className="space-y-6 animate-fadeIn pb-12">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-border">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-forest-700">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Deterministic Statistical Models & Grounded LLM RCA</span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl text-ink-900 font-bold mt-1">
            Sentinel AI & Anomaly Detection
          </h1>
          <p className="text-xs sm:text-sm text-ink-600 mt-1 max-w-2xl leading-relaxed">
            Evidence-based root cause synthesis. Combines EWMA time-series change-point detection with read-only LLM reasoning. No hallucinated metrics, zero destructive actions.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-forest-800 bg-forest-50 border border-forest-200 px-3 py-1.5 rounded-lg flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-forest-700" />
            <span>Read-Only Privacy Guard Active</span>
          </span>
        </div>
      </div>

      {/* 3 Statistical Anomaly Detection Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Anomaly 1 */}
        <div className="p-4 bg-coral-50/60 rounded-xl border border-coral-200 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-coral-800">Latency Surge (MAD &gt; 3.5σ)</span>
              <span className="text-[10px] font-mono text-coral-700 bg-coral-100 px-1.5 py-0.5 rounded">
                Active
              </span>
            </div>
            <p className="text-xs text-ink-800 mt-1.5 leading-relaxed">
              Core API Gateway p95 latency deviated by +142% above rolling 24h seasonal baseline.
            </p>
          </div>
          <div className="mt-3 pt-2 border-t border-coral-200/80 text-[10px] text-ink-500 font-mono">
            Algorithm: Median Absolute Deviation (MAD)
          </div>
        </div>

        {/* Anomaly 2 */}
        <div className="p-4 bg-white rounded-xl border border-border shadow-soft flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-ink-800">Database Lock Wait Drift</span>
              <span className="text-[10px] font-mono text-forest-700 bg-forest-50 px-1.5 py-0.5 rounded">
                Nominal
              </span>
            </div>
            <p className="text-xs text-ink-600 mt-1.5 leading-relaxed">
              PostgreSQL lock wait duration stabilized under 12ms following initial checkout surge.
            </p>
          </div>
          <div className="mt-3 pt-2 border-t border-border-subtle text-[10px] text-ink-400 font-mono">
            Algorithm: Exponentially Weighted Moving Average (EWMA)
          </div>
        </div>

        {/* Anomaly 3 */}
        <div className="p-4 bg-white rounded-xl border border-border shadow-soft flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-ink-800">Client Memory Leak Guard</span>
              <span className="text-[10px] font-mono text-forest-700 bg-forest-50 px-1.5 py-0.5 rounded">
                Nominal
              </span>
            </div>
            <p className="text-xs text-ink-600 mt-1.5 leading-relaxed">
              Browser RUM reports steady DOM node counts on /products routes with zero leak signatures.
            </p>
          </div>
          <div className="mt-3 pt-2 border-t border-border-subtle text-[10px] text-ink-400 font-mono">
            Algorithm: Linear Regression Slope Check
          </div>
        </div>
      </div>

      {/* Interactive AI Investigation Chat Console */}
      <div className="p-5 bg-white rounded-xl border border-border shadow-soft flex flex-col h-[520px]">
        {/* Chat Header */}
        <div className="flex items-center justify-between pb-3 border-b border-border">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-forest-800 text-white flex items-center justify-center">
              <Sparkles className="w-4 h-4 text-forest-200" />
            </div>
            <div>
              <h3 className="text-xs font-bold text-ink-900">Sentinel SRE Investigation Partner</h3>
              <span className="text-[10px] text-ink-500">
                Evidence-grounded • PII sanitized • Model: Anthropic Claude 3.5 Sonnet / OpenAI GPT-4o
              </span>
            </div>
          </div>
          <span className="text-[10px] font-mono text-forest-700 bg-forest-50 px-2 py-0.5 rounded border border-forest-200">
            Self-Hosted & SaaS Ready
          </span>
        </div>

        {/* Messages Stream */}
        <div className="flex-1 overflow-y-auto p-3 space-y-4 my-2">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex items-start gap-3 ${
                msg.sender === 'user' ? 'justify-end' : 'justify-start'
              }`}
            >
              {msg.sender === 'ai' && (
                <div className="w-6 h-6 rounded-md bg-forest-800 text-white flex items-center justify-center flex-shrink-0 mt-0.5">
                  <Bot className="w-3.5 h-3.5" />
                </div>
              )}

              <div
                className={`max-w-xl p-3.5 rounded-xl text-xs leading-relaxed ${
                  msg.sender === 'user'
                    ? 'bg-forest-800 text-white rounded-tr-xs'
                    : 'bg-paper-50 text-ink-900 border border-border-subtle rounded-tl-xs shadow-2xs'
                }`}
              >
                <div className="whitespace-pre-wrap">{msg.text}</div>

                {/* Evidence citations */}
                {msg.evidence && (
                  <div className="mt-3 pt-2.5 border-t border-border-subtle/80 space-y-1.5">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-ink-500">
                      Telemetry Evidence Citations:
                    </span>
                    <div className="grid grid-cols-1 gap-1">
                      {msg.evidence.map((ev, i) => (
                        <div
                          key={i}
                          className="flex items-center justify-between p-1.5 bg-white rounded border border-border text-[11px] font-mono"
                        >
                          <span className="text-ink-800 truncate">{ev.title}</span>
                          <span className="text-[10px] text-forest-700 font-semibold px-1 rounded bg-forest-50 ml-2">
                            {ev.type}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {msg.sender === 'user' && (
                <div className="w-6 h-6 rounded-md bg-sand-400 text-ink-900 flex items-center justify-center flex-shrink-0 mt-0.5 text-[10px] font-bold">
                  AR
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Chat Input Bar */}
        <div className="pt-3 border-t border-border flex items-center gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSend()}
            placeholder="Ask AI to investigate an incident, explain slow queries, or correlate deployments..."
            className="flex-1 px-3.5 py-2.5 bg-paper-50 border border-border rounded-lg text-xs text-ink-900 focus:outline-none focus:ring-2 focus:ring-forest-600"
          />
          <button
            onClick={handleSend}
            className="p-2.5 bg-forest-800 hover:bg-forest-900 text-white rounded-lg transition-colors flex-shrink-0"
            aria-label="Send query"
          >
            <Send className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
