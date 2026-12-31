'use client';

import React from 'react';
import { useTelemetry } from '@/lib/telemetryContext';
import { CheckCircle2, AlertTriangle, AlertOctagon, Info, X } from 'lucide-react';

export function ToastContainer() {
  const { toasts, removeToast } = useTelemetry();

  if (toasts.length === 0) return null;

  return (
    <div className="fixed left-3 right-3 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] sm:left-auto sm:w-full sm:right-5 lg:bottom-5 z-50 flex flex-col gap-2.5 max-w-sm pointer-events-none">
      {toasts.map((toast) => {
        const icons = {
          success: <CheckCircle2 className="w-4 h-4 text-forest-600 flex-shrink-0" />,
          warning: <AlertTriangle className="w-4 h-4 text-coral-600 flex-shrink-0" />,
          error: <AlertOctagon className="w-4 h-4 text-coral-700 flex-shrink-0" />,
          info: <Info className="w-4 h-4 text-ink-600 flex-shrink-0" />,
        };

        const borders = {
          success: 'border-forest-200 bg-white/95',
          warning: 'border-coral-200 bg-coral-50/95',
          error: 'border-coral-300 bg-coral-50/95',
          info: 'border-ink-200 bg-white/95',
        };

        return (
          <div
            key={toast.id}
            className={`pointer-events-auto p-3.5 rounded-lg border shadow-elevated flex items-start gap-3 backdrop-blur-sm transition-all duration-200 transform translate-y-0 ${borders[toast.type]}`}
          >
            <div className="mt-0.5">{icons[toast.type]}</div>
            <div role={toast.type === 'error' ? 'alert' : 'status'} className="flex-1 min-w-0">
              <h5 className="text-xs font-semibold text-ink-900">{toast.title}</h5>
              {toast.message && (
                <p className="text-[11px] text-ink-600 mt-0.5 leading-relaxed break-words">
                  {toast.message}
                </p>
              )}
            </div>
            <button
              onClick={() => removeToast(toast.id)}
              className="min-w-11 min-h-11 flex items-center justify-center text-ink-500 hover:text-ink-700 p-0.5 rounded transition-colors"
              aria-label="Dismiss"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
