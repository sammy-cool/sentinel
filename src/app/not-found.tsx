import React from 'react';
import Link from 'next/link';
import { Compass, Home } from 'lucide-react';

export default function NotFound() {
  return (
    <div className="min-h-screen bg-[#FAF9F5] flex flex-col items-center justify-center p-6 text-[#1F2923]">
      <div className="max-w-md w-full bg-white border border-[#E5E2D9] rounded-2xl p-8 shadow-sm text-center">
        <div className="w-14 h-14 rounded-2xl bg-[#E0EEE4] text-[#1B5637] flex items-center justify-center mx-auto mb-5 border border-[#CEE4D5]">
          <Compass className="w-7 h-7" />
        </div>

        <span className="text-xs font-mono font-bold text-[#526056] uppercase tracking-wider">
          404 &bull; Page Not Found
        </span>
        <h1 className="text-2xl font-serif font-bold text-[#103623] mt-2 mb-3">Unknown Route</h1>
        <p className="text-sm text-[#526056] mb-6 leading-relaxed">
          The requested observability dashboard or API view does not exist or has been relocated
          within the telemetry cluster.
        </p>

        <Link
          href="/"
          className="inline-flex items-center justify-center gap-2 w-full px-4 py-2.5 rounded-xl bg-[#103623] text-white text-sm font-medium hover:bg-[#1B5637] transition-colors min-h-[44px]"
        >
          <Home className="w-4 h-4" />
          Return to Sentinel Dashboard
        </Link>
      </div>
    </div>
  );
}
