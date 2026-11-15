'use client';

import React, { useState } from 'react';
import { LucideIcon, Sparkles, Copy, Check } from 'lucide-react';

interface EmptyStateCardProps {
  icon: LucideIcon;
  title: string;
  description: string;
  primaryAction?: {
    label: string;
    onClick: () => void;
    icon?: LucideIcon;
  };
  secondaryAction?: {
    label: string;
    onClick: () => void;
    icon?: LucideIcon;
  };
  codeSnippet?: string;
  onLoadDemo?: () => void;
  showDemoButton?: boolean;
  headingLevel?: 'h2' | 'h3';
}

export function EmptyStateCard({
  icon: Icon,
  title,
  description,
  primaryAction,
  secondaryAction,
  codeSnippet,
  onLoadDemo,
  showDemoButton = true,
  headingLevel = 'h2',
}: EmptyStateCardProps) {
  const HeadingTag = headingLevel;
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    if (!codeSnippet) return;
    navigator.clipboard.writeText(codeSnippet);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="p-8 sm:p-12 text-center rounded-2xl border border-dashed border-border bg-paper-50/70 max-w-2xl mx-auto my-6 animate-fadeIn">
      <div className="w-14 h-14 rounded-2xl bg-forest-50 border border-forest-200/80 flex items-center justify-center mx-auto mb-4 text-forest-800 shadow-sm">
        <Icon className="w-7 h-7 text-forest-700" />
      </div>

      <HeadingTag className="font-display text-lg sm:text-xl font-bold text-ink-900">
        {title}
      </HeadingTag>
      <p className="text-xs sm:text-sm text-ink-600 mt-2 max-w-lg mx-auto leading-relaxed">
        {description}
      </p>

      {codeSnippet && (
        <div className="mt-5 text-left bg-forest-950 text-paper-100 rounded-xl p-3.5 text-xs font-mono relative border border-forest-800/60 shadow-soft">
          <button
            onClick={handleCopy}
            className="absolute top-2.5 right-2.5 p-1.5 rounded-lg bg-forest-800/80 hover:bg-forest-700 text-paper-200 transition-colors flex items-center gap-1 text-[11px]"
            title="Copy command"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-forest-300" />
                <span className="text-forest-300">Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>Copy</span>
              </>
            )}
          </button>
          <pre className="overflow-x-auto pr-16">{codeSnippet}</pre>
        </div>
      )}

      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        {primaryAction && (
          <button
            onClick={primaryAction.onClick}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-forest-900 hover:bg-forest-800 text-white text-xs font-semibold shadow-soft flex items-center gap-2 transition-all active:scale-[0.98]"
          >
            {primaryAction.icon && <primaryAction.icon className="w-4 h-4" />}
            <span>{primaryAction.label}</span>
          </button>
        )}

        {secondaryAction && (
          <button
            onClick={secondaryAction.onClick}
            className="min-h-[44px] px-4 py-2.5 rounded-xl bg-white border border-border hover:bg-paper-100 text-ink-800 text-xs font-semibold shadow-sm flex items-center gap-2 transition-colors active:scale-[0.98]"
          >
            {secondaryAction.icon && <secondaryAction.icon className="w-4 h-4" />}
            <span>{secondaryAction.label}</span>
          </button>
        )}

        {showDemoButton && onLoadDemo && (
          <button
            onClick={onLoadDemo}
            className="min-h-[44px] px-4 py-2.5 rounded-xl bg-forest-50 border border-forest-200 hover:bg-forest-100 text-forest-900 text-xs font-semibold shadow-sm flex items-center gap-2 transition-colors active:scale-[0.98]"
            title="Load sample traces, errors and metrics for evaluation"
          >
            <Sparkles className="w-3.5 h-3.5 text-forest-600" />
            <span>Load Demo Sandbox</span>
          </button>
        )}
      </div>
    </div>
  );
}
