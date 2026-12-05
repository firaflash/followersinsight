import type { MetadataRoute } from 'next'
import { getSiteUrl } from '@/lib/site'

// Only genuinely public pages. Report pages (/dashboard, /wrapped, /results) are personal and noindex.
export default function sitemap(): MetadataRoute.Sitemap {
  const site = getSiteUrl()
  return [
    { url: new URL('/', site).toString(), changeFrequency: 'monthly', priority: 1 },
    { url: new URL('/privacy', site).toString(), changeFrequency: 'yearly', priority: 0.3 },
    { url: new URL('/terms', site).toString(), changeFrequency: 'yearly', priority: 0.3 },
  ]
}
