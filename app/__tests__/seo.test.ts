// Public pages are indexable with consistent FollowersInsight metadata; personal report pages are not.
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Metadata } from 'next'

vi.mock('next/font/google', () => {
  const font = () => ({ variable: '', className: '' })
  return { Bricolage_Grotesque: font, Hanken_Grotesk: font, JetBrains_Mono: font }
})
vi.mock('@vercel/analytics/next', () => ({ Analytics: () => null }))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn(), back: vi.fn() }),
  usePathname: () => '/',
}))

const SITE = 'https://followersinsight.example'

afterEach(() => {
  vi.unstubAllEnvs()
  vi.resetModules()
})

async function load<T>(path: string): Promise<T> {
  return (await import(path)) as T
}

const robotsOf = (metadata: Metadata) => metadata.robots as Exclude<Metadata['robots'], string | null | undefined> | undefined

describe('site URL', () => {
  it('prefers NEXT_PUBLIC_SITE_URL, then the Vercel production URL, then localhost', async () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', SITE)
    vi.stubEnv('VERCEL_PROJECT_PRODUCTION_URL', 'project.vercel.app')
    const { getSiteUrl } = await load<typeof import('@/lib/site')>('@/lib/site')
    expect(getSiteUrl().origin).toBe(SITE)
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', '')
    expect(getSiteUrl().origin).toBe('https://project.vercel.app')
    vi.stubEnv('VERCEL_PROJECT_PRODUCTION_URL', '')
    expect(getSiteUrl().origin).toBe('http://localhost:3000')
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'not a url')
    expect(getSiteUrl().origin).toBe('http://localhost:3000')
  })
})

describe('public metadata', () => {
  it('names the product FollowersInsight with title, description, Open Graph and Twitter data', async () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', SITE)
    const { metadata } = await load<{ metadata: Metadata }>('@/app/layout')
    expect(metadata.title).toEqual({ default: 'FollowersInsight – Instagram Data Analyzer & Insights', template: '%s – FollowersInsight' })
    expect(metadata.applicationName).toBe('FollowersInsight')
    expect(metadata.description).toMatch(/^Analyze your Instagram data export privately in your browser\./)
    expect(metadata.metadataBase?.toString()).toBe(`${SITE}/`)
    expect(metadata.openGraph).toMatchObject({ siteName: 'FollowersInsight', type: 'website', url: '/' })
    expect(metadata.twitter).toMatchObject({ card: 'summary_large_image' })
    // The layout never blocks indexing; individual private pages opt out
    expect(metadata.robots).toBeUndefined()
  })

  it('makes no official-Instagram or other-network claims', async () => {
    const site = await load<typeof import('@/lib/site')>('@/lib/site')
    for (const text of [site.SITE_TITLE, site.SITE_DESCRIPTION, site.SITE_TAGLINE]) {
      expect(text).not.toMatch(/official|endorsed|tiktok|facebook|twitter|threads/i)
    }
  })

  it('keeps the homepage indexable with a canonical URL', async () => {
    const { metadata } = await load<{ metadata: Metadata }>('@/app/page')
    expect(metadata.alternates?.canonical).toBe('/')
    expect(metadata.robots).toBeUndefined()
  })

  it.each([
    ['@/app/privacy/page', '/privacy'],
    ['@/app/terms/page', '/terms'],
  ])('keeps %s indexable with its own title and canonical URL', async (path, canonical) => {
    const { metadata } = await load<{ metadata: Metadata }>(path)
    expect(metadata.alternates?.canonical).toBe(canonical)
    expect(typeof metadata.title).toBe('string')
    expect(metadata.description).toContain('FollowersInsight')
    expect(metadata.robots).toBeUndefined()
    expect(metadata.openGraph).toMatchObject({ url: canonical, siteName: 'FollowersInsight', images: [{ url: '/opengraph-image' }] })
  })
})

describe('personal report pages', () => {
  it.each(['@/app/dashboard/page', '@/app/wrapped/page', '@/app/results/page'])('marks %s noindex, nofollow', async (path) => {
    const { metadata } = await load<{ metadata: Metadata }>(path)
    expect(robotsOf(metadata)).toMatchObject({ index: false, follow: false, googleBot: { index: false, follow: false } })
  })

  it('sends X-Robots-Tag: noindex for exactly the private routes', async () => {
    const config = (await load<{ default: { headers: () => Promise<Array<{ source: string; headers: Array<{ key: string; value: string }> }>> } }>('@/next.config.mjs')).default
    const rules = await config.headers()
    const { PRIVATE_ROUTES } = await load<typeof import('@/lib/site')>('@/lib/site')
    expect(rules.map((rule) => rule.source).sort()).toEqual([...PRIVATE_ROUTES].sort())
    for (const rule of rules) expect(rule.headers).toContainEqual({ key: 'X-Robots-Tag', value: 'noindex, nofollow, noimageindex' })
    expect(rules.some((rule) => rule.source === '/')).toBe(false)
  })
})

describe('robots.txt and sitemap', () => {
  it('allows crawling and points to the sitemap', async () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', SITE)
    const robots = (await load<{ default: () => import('next').MetadataRoute.Robots }>('@/app/robots')).default()
    expect(robots.rules).toEqual({ userAgent: '*', allow: '/' })
    expect(robots.sitemap).toBe(`${SITE}/sitemap.xml`)
  })

  it('lists only public pages', async () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', SITE)
    const urls = (await load<{ default: () => import('next').MetadataRoute.Sitemap }>('@/app/sitemap')).default().map((entry) => entry.url)
    expect(urls).toEqual([`${SITE}/`, `${SITE}/privacy`, `${SITE}/terms`])
    for (const route of ['/dashboard', '/wrapped', '/results']) expect(urls.join(' ')).not.toContain(route)
  })
})
