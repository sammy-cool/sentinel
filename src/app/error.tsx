'use client';

import React, { useEffect } from 'react';
import { AlertTriangle, RotateCcw, Home } from 'lucide-react';

export default function ErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Gracefully report uncaught client-side error to Sentinel ingestion
    try {
      fetch('/api/v1/ingest/errors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: error.name || 'ClientRuntimeError',
          message: error.message || 'An unexpected rendering error occurred',
          stack: error.stack,
          service: 'sentinel-client-ui',
          metadata: { digest: error.digest },
        }),
      }).catch(() => {});
    } catch (_) {}
  }, [error]);

  return (
    <div className="min-h-screen bg-[#FAF9F5] flex flex-col items-center justify-center p-6 text-[#1F2923]">
      <div className="max-w-md w-full bg-white border border-[#E5E2D9] rounded-2xl p-8 shadow-sm text-center">
        <div className="w-14 h-14 rounded-2xl bg-[#FDF2F0] text-[#DF5626] flex items-center justify-center mx-auto mb-5 border border-[#F9DED7]">
          <AlertTriangle className="w-7 h-7" />
        </div>

        <h2 className="text-xl font-serif font-bold text-[#103623] mb-2">Something went wrong</h2>
        <p className="text-sm text-[#526056] mb-6 leading-relaxed">
          Sentinel intercepted an unexpected application exception. The incident has been recorded
          in the telemetry pipeline.
        </p>

        {error.message && (
          <div className="p-3 mb-6 bg-[#FAF9F5] border border-[#E5E2D9] rounded-lg text-left text-xs font-mono text-[#526056] break-all">
            {error.message}
          </div>
        )}

        <div className="flex flex-col sm:flex-row gap-3">
          <button
            onClick={() => reset()}
            className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#103623] text-white text-sm font-medium hover:bg-[#1B5637] transition-colors min-h-[44px]"
          >
            <RotateCcw className="w-4 h-4" />
            Try again
          </button>
          <button
            onClick={() => {
              window.location.href = '/';
            }}
            className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-[#E5E2D9] text-[#1F2923] text-sm font-medium hover:bg-[#F2EFE9] transition-colors min-h-[44px]"
          >
            <Home className="w-4 h-4" />
            Home
          </button>
        </div>
      </div>
    </div>
  );
}
