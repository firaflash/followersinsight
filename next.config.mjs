/** @type {import('next').NextConfig} */
const nextConfig = {
  typescript: {
    ignoreBuildErrors: true,
  },
  images: {
    unoptimized: true,
  },
  // Personalized report pages must never be indexed. The pages also set robots metadata; the
  // header covers crawlers that read headers only.
  async headers() {
    const noindex = [{ key: 'X-Robots-Tag', value: 'noindex, nofollow, noimageindex' }]
    return ['/dashboard', '/wrapped', '/results'].map((source) => ({ source, headers: noindex }))
  },
}

export default nextConfig
