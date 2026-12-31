'use client';

import React, { useState } from 'react';
import { useTelemetry } from '@/lib/telemetryContext';
import {
  Palette,
  CheckCircle2,
  AlertTriangle,
  AlertOctagon,
  Clock,
  Sparkles,
  ArrowRight,
  Search,
  Radio,
  Layers,
  RefreshCw,
} from 'lucide-react';

export function DesignSystemView() {
  const { addToast } = useTelemetry();
  const [toggleState, setToggleState] = useState(true);
  const [btnLoading, setBtnLoading] = useState(false);
  const [inputValue, setInputValue] = useState('');

  const handleTestBtn = () => {
    setBtnLoading(true);
    setTimeout(() => {
      setBtnLoading(false);
      addToast({
        type: 'success',
        title: 'Component Interaction Tested',
        message: 'Interactive button transition completed smoothly.',
      });
    }, 1200);
  };

  const colorSwatches = [
    { name: 'Forest 800 (Brand Primary)', hex: '#103623', bg: 'bg-forest-800', text: 'text-white' },
    { name: 'Forest 600 (Accent)', hex: '#1B5637', bg: 'bg-forest-600', text: 'text-white' },
    { name: 'Sage 100 (Badge Pill)', hex: '#E0EEE4', bg: 'bg-forest-100', text: 'text-forest-900' },
    { name: 'Paper 100 (Warm Canvas)', hex: '#FAF9F5', bg: 'bg-paper-100', text: 'text-ink-900' },
    {
      name: 'Coral 700 (Alert / Incident)',
      hex: '#8F2C0D',
      bg: 'bg-coral-700',
      text: 'text-white',
    },
    { name: 'Sand 200 (Warning Accent)', hex: '#F4EFE2', bg: 'bg-sand-200', text: 'text-ink-900' },
    { name: 'Ink 900 (High Contrast Text)', hex: '#17201B', bg: 'bg-ink-900', text: 'text-white' },
    { name: 'Border Subtle', hex: '#DFE3DA', bg: 'bg-border', text: 'text-ink-800' },
  ];

  return (
    <div className="space-y-8 animate-fadeIn pb-16">
      {/* Header */}
      <div className="pb-4 border-b border-border">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-forest-700">
          <Palette className="w-3.5 h-3.5" />
          <span>Workspace style guide</span>
        </div>
        <h1 className="font-display text-2xl sm:text-3xl text-ink-900 font-bold mt-1">
          Design System & Component Showcase
        </h1>
        <p className="text-xs sm:text-sm text-ink-600 mt-1 max-w-2xl leading-relaxed">
          Preview the colors, type and controls used in the workspace. Sample values here do not
          reflect live telemetry.
        </p>
      </div>

      {/* 1. Color Palette Tokens */}
      <div className="p-6 bg-white rounded-xl border border-border shadow-soft space-y-4">
        <div>
          <h3 className="font-display text-base font-bold text-ink-900">Color palette</h3>
          <p className="text-xs text-ink-500">
            The samples pair each background with its text color.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {colorSwatches.map((swatch) => (
            <div
              key={swatch.name}
              className={`p-3.5 rounded-xl border border-border flex flex-col justify-between h-24 ${swatch.bg} ${swatch.text}`}
            >
              <span className="text-xs font-semibold leading-tight">{swatch.name}</span>
              <span className="text-[11px] font-mono opacity-80">{swatch.hex}</span>
            </div>
          ))}
        </div>
      </div>

      {/* 2. Typography Hierarchy */}
      <div className="p-6 bg-white rounded-xl border border-border shadow-soft space-y-4">
        <h3 className="font-display text-base font-bold text-ink-900">
          Typography System (Serif + Sans + Mono)
        </h3>

        <div className="space-y-4 divide-y divide-border-subtle text-xs">
          <div className="pt-2">
            <span className="text-[10px] font-mono uppercase text-ink-400">
              Display Heading 1 — Newsreader Editorial Serif
            </span>
            <div className="font-display text-3xl font-bold text-ink-900 mt-1">
              Deep visibility into web applications with a quiet human touch.
            </div>
          </div>

          <div className="pt-3">
            <span className="text-[10px] font-mono uppercase text-ink-400">
              Interface UI & Body — Plus Jakarta Sans
            </span>
            <div className="text-sm text-ink-700 mt-1 max-w-xl leading-relaxed font-sans">
              Monitor multiple client applications, trace asynchronous database pools, and detect
              anomalies without cognitive exhaustion.
            </div>
          </div>

          <div className="pt-3">
            <span className="text-[10px] font-mono uppercase text-ink-400">
              Data & Code — JetBrains Mono Tabular Numerals
            </span>
            <div className="font-mono text-xs text-forest-900 mt-1 bg-paper-100 p-2.5 rounded-lg border border-border">
              p95: 142.4ms • 99.98% availability • tr_8f9a2b71c49e • HTTP 200 OK
            </div>
          </div>
        </div>
      </div>

      {/* 3. Interactive Buttons, Badges & Toggles */}
      <div className="p-6 bg-white rounded-xl border border-border shadow-soft space-y-6">
        <h3 className="font-display text-base font-bold text-ink-900">
          Interactive Controls, States & Buttons
        </h3>

        {/* Buttons Row */}
        <div>
          <span className="text-xs font-semibold text-ink-700 block mb-2">
            Button Variants & Loading Spinners
          </span>
          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={handleTestBtn}
              disabled={btnLoading}
              className="px-4 py-2 bg-forest-800 hover:bg-forest-900 text-white text-xs font-semibold rounded-lg transition-all shadow-2xs flex items-center gap-2"
            >
              {btnLoading ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>Processing...</span>
                </>
              ) : (
                <span>Primary Forest Button</span>
              )}
            </button>

            <button className="px-4 py-2 bg-paper-100 hover:bg-paper-200 border border-border text-ink-800 text-xs font-medium rounded-lg transition-colors">
              Secondary Paper
            </button>

            <button className="px-4 py-2 bg-coral-50 hover:bg-coral-100 border border-coral-200 text-coral-700 text-xs font-semibold rounded-lg transition-colors">
              Destructive Alert
            </button>

            <button className="px-3 py-2 text-ink-500 hover:text-ink-900 text-xs font-medium transition-colors">
              Ghost Link
            </button>
          </div>
        </div>

        {/* Badges Row */}
        <div>
          <span className="text-xs font-semibold text-ink-700 block mb-2">
            Status Badges & Pills
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-forest-100 text-forest-800 flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-forest-600 animate-pulse" />
              Operational (99.98%)
            </span>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-sand-200 text-ink-900">
              Degraded Latency
            </span>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-coral-100 text-coral-700">
              Critical Incident P1
            </span>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-mono font-medium bg-paper-200 text-ink-700">
              Example release
            </span>
          </div>
        </div>

        {/* Interactive Toggle Switch */}
        <div className="flex items-center gap-3">
          <span className="text-xs font-semibold text-ink-700">Interactive Toggle Switch:</span>
          <button
            aria-label="Example setting"
            role="switch"
            aria-checked={toggleState}
            onClick={() => setToggleState(!toggleState)}
            className="flex items-center justify-center min-w-11 min-h-11 rounded-full"
          >
            <span
              className={`w-11 h-6 flex items-center rounded-full p-1 transition-colors ${toggleState ? 'bg-forest-800' : 'bg-paper-300'}`}
            >
              <span
                className={`bg-white w-4 h-4 rounded-full shadow-md transform transition-transform duration-200 ${
                  toggleState ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </span>
          </button>
          <span className="text-xs text-ink-500 font-mono">
            {toggleState ? 'Enabled (Active)' : 'Disabled'}
          </span>
        </div>
      </div>

      {/* 4. Skeleton Screens & Loading Indicators (Explicit User Requirement) */}
      <div className="p-6 bg-white rounded-xl border border-border shadow-soft space-y-4">
        <div>
          <h3 className="font-display text-base font-bold text-ink-900">
            Skeleton Placeholders & Calming Pulse Loaders
          </h3>
          <p className="text-xs text-ink-500">
            Smooth shimmer placeholders prevent layout shifts while high-volume telemetry chunks
            stream in asynchronously.
          </p>
        </div>

        <div className="p-5 bg-paper-50 rounded-xl border border-border space-y-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg skeleton-shimmer flex-shrink-0" />
            <div className="flex-1 space-y-2">
              <div className="h-3.5 w-1/3 rounded skeleton-shimmer" />
              <div className="h-2.5 w-2/3 rounded skeleton-shimmer" />
            </div>
          </div>

          <div className="pt-2 grid grid-cols-4 gap-2">
            <div className="h-16 rounded-lg skeleton-shimmer" />
            <div className="h-16 rounded-lg skeleton-shimmer" />
            <div className="h-16 rounded-lg skeleton-shimmer" />
            <div className="h-16 rounded-lg skeleton-shimmer" />
          </div>

          <div className="h-20 w-full rounded-lg skeleton-shimmer mt-2" />
        </div>
      </div>
    </div>
  );
}
