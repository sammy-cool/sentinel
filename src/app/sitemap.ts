import type { MetadataRoute } from 'next';
import { publicOrigin } from '@/config/publicSite';

export default function sitemap(): MetadataRoute.Sitemap {
  return [{ url: `${publicOrigin()}/` }];
}
