'use client';

import React, { Component, ErrorInfo, ReactNode } from 'react';
import {
  AlertTriangle,
  RefreshCw,
  LayoutDashboard,
  ChevronDown,
  ChevronRight,
  ShieldCheck,
} from 'lucide-react';

interface Props {
  children: ReactNode;
  viewName?: string;
  onResetView?: () => void;
}

interface State {
  hasError: boolean;
  error: Error | null;
  errorInfo: ErrorInfo | null;
  detailsOpen: boolean;
  reported: boolean;
}

/**
 * Granular View Error Boundary for Sentinel Workspaces
 * Implements fault domain isolation so individual view crashes
 * never unmount the top Navbar, Sidebar, or active user session.
 */
export class ViewErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
      errorInfo: null,
      detailsOpen: false,
      reported: false,
    };
  }

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    this.setState({ errorInfo });
    this.reportToSentinel(error, errorInfo);
  }

  private async reportToSentinel(error: Error, errorInfo: ErrorInfo) {
    try {
      if (typeof window !== 'undefined' && !this.state.reported) {
        await fetch('/api/v1/ingest/errors', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: error.message || 'Unknown view render error',
            name: error.name || 'ViewRenderError',
            stack: error.stack || errorInfo.componentStack || '',
            url: window.location.href,
            view: this.props.viewName || 'WorkspaceView',
            handled: false,
            timestamp: new Date().toISOString(),
          }),
        });
        this.setState({ reported: true });
      }
    } catch (_) {
      // Defensive: Prevent secondary logging exceptions
    }
  }

  handleRetry = () => {
    this.setState({ hasError: false, error: null, errorInfo: null, reported: false });
  };

  render() {
    if (this.state.hasError) {
      const { viewName, onResetView } = this.props;
      const { error, errorInfo, detailsOpen, reported } = this.state;

      return (
        <div
          role="alert"
          aria-live="assertive"
          className="w-full my-6 p-6 sm:p-8 rounded-2xl bg-paper-50 border border-border shadow-card animate-fadeIn"
        >
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center shrink-0 text-amber-700 shadow-2xs">
              <AlertTriangle className="w-6 h-6" />
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-serif text-lg font-bold text-ink-900 tracking-tight">
                  View Interruption Isolated
                </h3>
                {viewName && (
                  <span className="px-2 py-0.5 rounded text-[11px] font-mono font-medium bg-paper-200 text-ink-700 border border-border">
                    {viewName}
                  </span>
                )}
                {reported && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-medium bg-forest-50 text-forest-700 border border-forest-200">
                    <ShieldCheck className="w-3 h-3 text-forest-600" />
                    Auto-Captured to Sentinel
                  </span>
                )}
              </div>

              <p className="mt-1.5 text-xs sm:text-sm text-ink-600 leading-relaxed">
                An unexpected exception was caught in this section. Sentinel&apos;s fault-domain
                boundary prevented your workspace navigation, active project, and filters from being
                lost.
              </p>

              {/* Action Buttons */}
              <div className="mt-5 flex items-center gap-3 flex-wrap">
                <button
                  onClick={this.handleRetry}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold bg-forest-800 hover:bg-forest-900 text-white shadow-2xs transition-all active:scale-[0.98]"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Reload Section
                </button>

                {onResetView && (
                  <button
                    onClick={onResetView}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-medium bg-white hover:bg-paper-100 text-ink-800 border border-border shadow-2xs transition-all"
                  >
                    <LayoutDashboard className="w-3.5 h-3.5 text-ink-500" />
                    Return to Overview
                  </button>
                )}

                <button
                  onClick={() => this.setState({ detailsOpen: !detailsOpen })}
                  className="inline-flex items-center gap-1 text-xs text-ink-500 hover:text-ink-800 transition-colors py-2 px-1"
                >
                  {detailsOpen ? (
                    <ChevronDown className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5" />
                  )}
                  <span>{detailsOpen ? 'Hide Diagnostics' : 'Show Diagnostics'}</span>
                </button>
              </div>

              {/* Diagnostics Accordion */}
              {detailsOpen && (
                <div className="mt-4 p-4 rounded-xl bg-paper-100 border border-border font-mono text-[11px] text-ink-800 overflow-x-auto space-y-2">
                  <div className="text-red-700 font-bold">
                    {error?.name}: {error?.message}
                  </div>
                  {error?.stack && (
                    <pre className="text-ink-600 whitespace-pre-wrap leading-tight max-h-48 overflow-y-auto">
                      {error.stack}
                    </pre>
                  )}
                  {errorInfo?.componentStack && (
                    <div className="pt-2 border-t border-border-subtle">
                      <span className="text-ink-500 font-semibold">Component Trace:</span>
                      <pre className="text-ink-600 whitespace-pre-wrap leading-tight max-h-36 overflow-y-auto mt-1">
                        {errorInfo.componentStack}
                      </pre>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
