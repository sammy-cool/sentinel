import { ImageResponse } from 'next/og';
import { socialImageAlt } from '@/config/publicSite';

export const alt = socialImageAlt;
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

// A typographic product card, not a dashboard screenshot or invented telemetry.
export default function OpenGraphImage() {
  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: '62px 76px',
        backgroundColor: '#FAF9F5',
        color: '#103623',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
        <svg width="56" height="56" viewBox="0 0 48 48" fill="none">
          <rect width="48" height="48" rx="12" fill="#103623" />
          <circle cx="24" cy="24" r="14" stroke="#E0EEE4" strokeWidth="2" strokeDasharray="3 2" />
          <circle cx="24" cy="24" r="9" fill="#1B5637" stroke="#97C5A7" strokeWidth="2" />
          <circle cx="24" cy="24" r="4" fill="#FAF9F5" />
          <path d="M24 6V12M24 36V42M6 24H12M36 24H42" stroke="#97C5A7" strokeWidth="2" />
        </svg>
        <span style={{ fontSize: 34, fontWeight: 700 }}>sentinel</span>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        <div style={{ fontSize: 78, fontWeight: 700, lineHeight: 1.04 }}>
          Find the slow request.
        </div>
        <div style={{ maxWidth: 900, fontSize: 34, color: '#3A5548' }}>
          Self-hosted traces, logs and browser telemetry.
        </div>
      </div>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          borderTop: '2px solid #C8CEC2',
          paddingTop: 20,
          fontSize: 23,
          color: '#1B5637',
        }}
      >
        Open-source · MIT License · Pre-release
      </div>
    </div>,
    size
  );
}
