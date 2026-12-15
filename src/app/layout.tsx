import type { Metadata, Viewport } from 'next';
import './globals.css';

import { publicOrigin } from '@/config/publicSite';

export const metadata: Metadata = {
  metadataBase: new URL(publicOrigin()),
  title: 'Sentinel',
  manifest: '/manifest.json',
  icons: { icon: '/icon.svg', apple: '/icon.svg' },
};

export const viewport: Viewport = {
  themeColor: '#FAF9F5',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
      </head>
      <body className="bg-background text-ink-900 min-h-screen selection:bg-forest-100 selection:text-forest-900">
        {children}
      </body>
    </html>
  );
}
