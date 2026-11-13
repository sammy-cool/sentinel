import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || 'https://sentinel.dev'),
  title: 'Sentinel — Observability & Application Monitoring',
  description:
    'A clearer view. A calmer workday. Deep visibility into web apps, servers, APIs, and real user performance with a quiet, human touch.',
  alternates: {
    canonical: '/',
  },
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
    url: 'https://sentinel.dev',
    siteName: 'Sentinel',
    images: [
      {
        url: '/icon.svg',
        width: 512,
        height: 512,
        alt: 'Sentinel Serene Green Brand Mark',
      },
    ],
    locale: 'en_US',
  },
  twitter: {
    card: 'summary',
    title: 'Sentinel — Observability & Application Monitoring',
    description:
      'A clearer view. A calmer workday. Observability for modern engineering teams with zero dark-room glare.',
    images: ['/icon.svg'],
  },
};

export const viewport: Viewport = {
  themeColor: '#FAF9F5',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
};

const structuredSchema = {
  '@context': 'https://schema.org',
  '@type': 'SoftwareApplication',
  name: 'Sentinel',
  applicationCategory: 'DeveloperApplication',
  operatingSystem: 'All',
  offers: {
    '@type': 'Offer',
    price: '0',
    priceCurrency: 'USD',
  },
  description:
    'Full-stack enterprise application observability and telemetry platform with Serene Green aesthetics and zero alert flap storms.',
  author: {
    '@type': 'Organization',
    name: 'Sentinel Observability Inc.',
    url: 'https://sentinel.dev',
  },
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
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredSchema) }}
        />
      </head>
      <body className="bg-background text-ink-900 min-h-screen selection:bg-forest-100 selection:text-forest-900">
        {children}
      </body>
    </html>
  );
}
