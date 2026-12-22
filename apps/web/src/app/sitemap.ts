import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/site';

/** Only the landing is public; every other page requires login. */
export default function sitemap(): MetadataRoute.Sitemap {
  return [{ url: `${SITE_URL}/`, changeFrequency: 'weekly', priority: 1 }];
}
