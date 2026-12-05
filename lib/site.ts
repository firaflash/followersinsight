// TODO: Replace these values before launch.
export const GITHUB_URL = 'https://github.com/firaflash/followersinsight'
export const CONTACT_EMAIL = 'flexflash09@gmail.com'
export const LICENSE_NAME = 'MIT License'

export const SITE_NAME = 'FollowersInsight'
export const SITE_TAGLINE = 'Your Instagram data, understood.'
export const SITE_TITLE = 'FollowersInsight – Instagram Data Analyzer & Insights'
export const SITE_DESCRIPTION =
  'Analyze your Instagram data export privately in your browser. Explore followers, following, engagement, messages, and stories with clear visual insights—without uploading your export.'

/**
 * Canonical origin for metadata, sitemap and robots. No production domain is committed to the
 * repository, so it comes from the environment:
 *   1. NEXT_PUBLIC_SITE_URL (set this to the production domain, e.g. https://example.com)
 *   2. VERCEL_PROJECT_PRODUCTION_URL (provided automatically by Vercel builds)
 *   3. http://localhost:3000 for local development
 */
export function getSiteUrl(): URL {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL?.trim()
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim()
  const candidate = explicit || (vercel ? `https://${vercel}` : 'http://localhost:3000')
  try {
    return new URL(candidate)
  } catch {
    return new URL('http://localhost:3000')
  }
}

/**
 * Open Graph data for a public page. A page's `openGraph` replaces the layout's as a whole, so
 * every field is set here rather than inherited.
 */
export function publicPageOpenGraph(title: string, description: string, path: string) {
  return {
    type: 'website' as const,
    siteName: SITE_NAME,
    locale: 'en_US',
    title: `${title} – ${SITE_NAME}`,
    description,
    url: path,
    // Setting openGraph on a page drops the inherited app/opengraph-image, so reference it explicitly
    images: [{ url: '/opengraph-image', width: 1200, height: 630, alt: `${SITE_NAME} — ${SITE_TAGLINE}` }],
  }
}

/** Routes that render one person's private report; never indexed. */
export const PRIVATE_ROUTES = ['/dashboard', '/wrapped', '/results'] as const

/** Robots metadata for personalized report pages. */
export const PRIVATE_ROBOTS = {
  index: false,
  follow: false,
  nocache: true,
  googleBot: { index: false, follow: false, noimageindex: true },
} as const
