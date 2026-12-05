import { ImageResponse } from 'next/og'
import { SITE_NAME, SITE_TAGLINE } from '@/lib/site'

export const alt = `${SITE_NAME} — ${SITE_TAGLINE} A private, browser-based analyzer for Instagram data exports.`
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'

// Static social card for the public pages. Uses only system fonts so it renders at build time
// without fetching anything.
export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '72px 80px',
          background: '#16130f',
          color: '#f3eee4',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 22 }}>
          <svg width="76" height="76" viewBox="0 0 512 512">
            <rect width="512" height="512" rx="116" fill="#FF4B1F" />
            <circle cx="198" cy="256" r="118" fill="#F6F0E4" />
            <circle cx="314" cy="256" r="118" fill="#F6F0E4" />
            <path d="M256 153.24A118 118 0 0 1 256 358.76A118 118 0 0 1 256 153.24z" fill="#16130F" />
          </svg>
          {/* One word: Satori lays out sibling text as separate flex items, so close the gap */}
          <div style={{ display: 'flex', fontSize: 44, fontWeight: 700, letterSpacing: -1 }}>
            <span>Followers</span>
            <span style={{ color: '#ff6a3d', marginLeft: -11 }}>Insight</span>
          </div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
          <div style={{ fontSize: 84, fontWeight: 700, lineHeight: 1.02, letterSpacing: -3 }}>{SITE_TAGLINE}</div>
          <div style={{ fontSize: 34, color: '#a39b8d', lineHeight: 1.35, maxWidth: 940 }}>
            Explore followers, engagement, messages and stories from your Instagram data export, privately in your browser.
          </div>
        </div>
        <div style={{ display: 'flex', fontSize: 24, color: '#a39b8d' }}>
          Independent tool · Not affiliated with Instagram or Meta
        </div>
      </div>
    ),
    size,
  )
}
