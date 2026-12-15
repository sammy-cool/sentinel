import type { Metadata } from 'next';
import { LandingClient } from '@/components/LandingClient';
import { repositoryUrl, publicOrigin } from '@/config/publicSite';

const title = 'Sentinel | Application monitoring for web teams';
const description =
  'Investigate slow requests and application errors with traces, logs and browser performance data. Explore Sentinel, an open-source monitoring workspace.';

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: '/' },
  openGraph: { title, description, type: 'website', url: '/', siteName: 'Sentinel' },
  twitter: { card: 'summary', title, description },
};

const schema = {
  '@context': 'https://schema.org',
  '@type': 'SoftwareSourceCode',
  name: 'Sentinel',
  url: publicOrigin(),
  codeRepository: repositoryUrl,
  programmingLanguage: 'TypeScript',
  description,
};

export default function Home() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(schema).replace(/</g, '\\u003c') }}
      />
      <LandingClient />
    </>
  );
}
