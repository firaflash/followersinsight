import type { MetadataRoute } from 'next'
import { getSiteUrl } from '@/lib/site'

// Private report routes are deliberately NOT disallowed here: they carry `noindex` (meta tag and
// X-Robots-Tag header), and crawlers must be allowed to fetch a page to see its noindex. They hold
// no server-rendered personal data either way: reports exist only in the visitor's browser.
export default function robots(): MetadataRoute.Robots {
  const site = getSiteUrl()
  return {
    rules: { userAgent: '*', allow: '/' },
    sitemap: new URL('/sitemap.xml', site).toString(),
  }
}
