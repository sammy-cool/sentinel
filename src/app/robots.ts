import { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://sentinel.dev';

  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', '/api/v1/schema', '/api/v1/health'],
        disallow: ['/api/v1/admin/'],
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}
