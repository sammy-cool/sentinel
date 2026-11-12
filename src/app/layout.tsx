import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Sentinel — Observability & Application Monitoring',
  description:
    'A clearer view. A calmer workday. Deep visibility into web apps, servers, APIs, and real user performance with a quiet, human touch.',
  manifest: '/manifest.json',
  icons: {
    icon: '/icon.svg',
    apple: '/icon.svg',
  },
  keywords: [
    'observability',
    'APM',
    'monitoring',
    'real user monitoring',
    'synthetic checks',
    'error tracking',
    'logs explorer',
    'distributed tracing',
    'Next.js',
    'OpenTelemetry',
  ],
  authors: [{ name: 'Sentinel Observability' }],
  openGraph: {
    title: 'Sentinel — Observability & Application Monitoring',
    description:
      'A clearer view. A calmer workday. Observability for modern engineering teams with zero dark-room glare.',
    type: 'website',
    siteName: 'Sentinel',
  },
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
