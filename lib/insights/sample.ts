import type { Insights, Person } from './types'

const adjectives = ['sunny', 'late', 'quiet', 'paper', 'neon', 'urban', 'wild', 'soft', 'north', 'tiny', 'golden', 'velvet']
const nouns = ['fox', 'studio', 'coffee', 'frames', 'roots', 'canvas', 'tide', 'atlas', 'bloom', 'ember', 'cedar', 'pixel']
const separators = ['.', '_', '']

/** Deterministic usernames so server and client render the same thing. */
function people(count: number, offset: number): Person[] {
  return Array.from({ length: count }, (_, i) => {
    const k = i + offset
    const j = ((k % 432) * 7 + 13) % 432
    const round = Math.floor(k / 432)
    const username = `${adjectives[j % 12]}${separators[Math.floor(j / 144) % 3]}${nouns[Math.floor(j / 12) % 12]}${round || ''}`
    return { username }
  })
}

function mulberry32(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function buildHeatmap(): number[][] {
  const rand = mulberry32(2026)
  const hourShape = (h: number) => {
    const evening = Math.exp(-Math.pow((h - 21.5) / 2.6, 2))
    const lunch = 0.45 * Math.exp(-Math.pow((h - 12.8) / 1.6, 2))
    const morning = 0.25 * Math.exp(-Math.pow((h - 8) / 1.5, 2))
    return evening + lunch + morning + 0.03
  }
  const dayFactor = [0.78, 0.74, 0.8, 0.86, 1, 0.95, 0.82]
  return dayFactor.map(f => Array.from({ length: 24 }, (_, h) => Math.min(1, Math.max(0, hourShape(h) * f * (0.82 + rand() * 0.36)))))
}

export const sampleInsights: Insights = {
  account: { username: 'sample.account', year: 2026 },
  followers: 1284,
  following: 612,
  mutuals: 575,
  notFollowingBack: people(37, 0),
  youDontFollowBack: people(709, 211),
  monthly: {
    likes: [128, 176, 150, 208, 196, 248, 330, 274, 218, 186, 160, 157],
    storyReplies: [4, 6, 5, 8, 7, 9, 14, 11, 8, 7, 6, 9],
    messages: [310, 284, 342, 398, 376, 420, 512, 468, 390, 352, 330, 406],
  },
  heatmap: buildHeatmap(),
  stories: { viewed: 3180, reacted: 412, replied: 94 },
  saved: 186,
  topAccounts: [
    { username: 'velvet.atlas', interactions: 214 },
    { username: 'quiet_coffee', interactions: 168 },
    { username: 'golden.tide', interactions: 141 },
    { username: 'northfox', interactions: 97 },
    { username: 'tiny_pixel', interactions: 73 },
  ],
}
