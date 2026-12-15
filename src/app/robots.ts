import type { MetadataRoute } from 'next';
import { publicOrigin } from '@/config/publicSite';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/api/', '/v1/'],
    },
    sitemap: `${publicOrigin()}/sitemap.xml`,
  };
}
