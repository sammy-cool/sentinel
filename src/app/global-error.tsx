'use client';

import React from 'react';
import { AlertCircle, RotateCcw } from 'lucide-react';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body className="bg-[#FAF9F5] text-[#1F2923] antialiased">
        <div className="min-h-screen flex flex-col items-center justify-center p-6 text-center">
          <div className="max-w-md w-full bg-white border border-[#E5E2D9] rounded-2xl p-8 shadow-sm">
            <div className="w-14 h-14 rounded-2xl bg-[#FDF2F0] text-[#DF5626] flex items-center justify-center mx-auto mb-5 border border-[#F9DED7]">
              <AlertCircle className="w-7 h-7" />
            </div>
            <h1 className="text-2xl font-serif font-bold text-[#103623] mb-2">
              Critical System Interruption
            </h1>
            <p className="text-sm text-[#526056] mb-6 leading-relaxed">
              A root layout failure was caught safely by Sentinel Global Error Shield. The telemetry
              cluster remains fully operational.
            </p>
            <button
              onClick={() => reset()}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#103623] text-white text-sm font-medium hover:bg-[#1B5637] transition-colors min-h-[44px]"
            >
              <RotateCcw className="w-4 h-4" />
              Reload Application
            </button>
          </div>
        </div>
      </body>
    </html>
  );
}
