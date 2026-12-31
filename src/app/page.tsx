import type { Metadata } from 'next';
import { LandingClient } from '@/components/LandingClient';
import {
  repositoryUrl,
  publicOrigin,
  publicTitle as title,
  publicDescription as description,
  socialImageAlt,
} from '@/config/publicSite';

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: '/' },
  openGraph: { title, description, type: 'website', url: '/', siteName: 'Sentinel' },
  twitter: {
    card: 'summary_large_image',
    title,
    description,
    images: [{ url: '/opengraph-image', alt: socialImageAlt }],
  },
};

const schema = {
  '@context': 'https://schema.org',
  '@type': 'SoftwareSourceCode',
  '@id': `${publicOrigin()}/#source`,
  name: 'Sentinel',
  url: publicOrigin(),
  codeRepository: repositoryUrl,
  programmingLanguage: 'TypeScript',
  runtimePlatform: 'Node.js 24',
  license: repositoryUrl + '/blob/main/LICENSE',
  isAccessibleForFree: true,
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
