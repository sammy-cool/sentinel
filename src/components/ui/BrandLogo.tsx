import React from 'react';

interface BrandLogoProps {
  className?: string;
  size?: 'sm' | 'md' | 'lg';
  showTagline?: boolean;
  showVersion?: boolean;
}

export function BrandLogo({
  className = '',
  size = 'md',
  showTagline = false,
  showVersion = false,
}: BrandLogoProps) {
  const iconSizes = {
    sm: 'w-6 h-6',
    md: 'w-8 h-8',
    lg: 'w-10 h-10',
  };

  const textSizes = {
    sm: 'text-base font-semibold',
    md: 'text-xl font-bold',
    lg: 'text-2xl font-bold',
  };

  return (
    <div className={`flex items-center gap-2.5 ${className}`}>
      {/* Sentinel Emblem: Forest shield with golden aperture */}
      <div
        className={`${iconSizes[size]} rounded-lg bg-forest-800 flex items-center justify-center text-paper-100 shadow-sm relative overflow-hidden flex-shrink-0`}
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          className="w-5 h-5 text-paper-100"
          stroke="currentColor"
          strokeWidth="2"
        >
          <circle cx="12" cy="12" r="8" stroke="#A8D0B5" strokeWidth="1.5" strokeDasharray="2 2" />
          <circle cx="12" cy="12" r="5" fill="#14422A" stroke="#97C5A7" strokeWidth="1.5" />
          <circle cx="12" cy="12" r="2" fill="#FAF9F5" />
          <path
            d="M12 2v3M12 19v3M2 12h3M19 12h3"
            stroke="#97C5A7"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </svg>
      </div>
      <div>
        <div className="flex items-center gap-2">
          <span className={`tracking-tight text-ink-900 font-sans ${textSizes[size]}`}>
            sentinel
          </span>
          {showVersion && (
            <span className="text-[10px] uppercase tracking-wider font-semibold px-1.5 py-0.5 rounded bg-forest-100 text-forest-700">
              v2.4
            </span>
          )}
        </div>
        {showTagline && (
          <p className="text-xs text-ink-500 font-normal">A clearer view. A calmer workday.</p>
        )}
      </div>
    </div>
  );
}
