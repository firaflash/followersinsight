// Opt-in benchmark: ZIP_BENCH=1 pnpm vitest run lib/export/__tests__/zip-processing.bench.test.ts
//
// Builds an export-shaped archive (many media entries + one large JSON file, last in the archive)
// in memory and reports wall time, the longest JSON.parse call and the longest event-loop gap seen
// by a 1 ms interval timer. This runs in Node inside a Vitest worker: it shows how long the
// JavaScript thread is blocked, not browser main-thread behaviour (no rendering, input handling,
// browser file I/O or timer clamping). Browser numbers need browser measurements.
import { afterEach, describe, expect, it } from 'vitest'
import { strToU8, zipSync, type Zippable } from 'fflate'
import { extractZipJson } from '../zip-processing'

const MEDIA_ENTRIES = 20_000
const FOLLOWERS = 200_000
const LARGE_PARSE_CHARS = 1_000_000

function exportFixture(): Blob {
  const files: Zippable = {}
  for (let i = 0; i < MEDIA_ENTRIES; i++) files[`media/posts/2024/img_${i}.jpg`] = [new Uint8Array(64), { level: 0 }]
  const followers = Array.from({ length: FOLLOWERS }, (_, i) => ({
    title: '',
    string_list_data: [{ href: `https://www.instagram.com/user_${i}`, value: `user_${i}`, timestamp: 1700000000 + i }],
  }))
  files['connections/followers_and_following/followers_1.json'] = strToU8(JSON.stringify(followers))
  return new Blob([zipSync(files)])
}

/** Records the longest gap between ticks of a 1 ms interval until stopped. */
function startGapMonitor() {
  let longest = 0
  let last = performance.now()
  const timer = setInterval(() => {
    const now = performance.now()
    longest = Math.max(longest, now - last)
    last = now
  }, 1)
  return {
    // Let the timer fire once more first, otherwise a block right before the awaited work
    // resolves (here: parsing the last file) is never observed
    async stop(): Promise<number> {
      await new Promise((resolve) => setTimeout(resolve, 5))
      clearInterval(timer)
      return longest
    },
  }
}

const originalParse = JSON.parse

afterEach(() => {
  JSON.parse = originalParse
})

describe.skipIf(!process.env.ZIP_BENCH)('extractZipJson benchmark', () => {
  it('processes an export-shaped archive', async () => {
    const blob = exportFixture()
    let longestParse = 0
    JSON.parse = function (text: string, reviver?: Parameters<typeof JSON.parse>[1]): unknown {
      const started = performance.now()
      try {
        return originalParse(text, reviver)
      } finally {
        if (text.length > LARGE_PARSE_CHARS) longestParse = Math.max(longestParse, performance.now() - started)
      }
    }

    for (let run = 0; run < 3; run++) {
      longestParse = 0
      const monitor = startGapMonitor()
      const started = performance.now()
      const result = await extractZipJson(blob, { onFile: () => undefined })
      const elapsed = performance.now() - started
      const longestGap = await monitor.stop()

      expect(result.summary.extracted).toBe(1)
      // The monitor must see at least the parse it is supposed to catch
      expect(longestGap).toBeGreaterThanOrEqual(longestParse)
      process.stdout.write(
        `run ${run}: ${(blob.size / 1e6).toFixed(1)} MB zip, ${MEDIA_ENTRIES + 1} entries, ` +
          `${(result.summary.totalBytes / 1e6).toFixed(1)} MB JSON -> ${elapsed.toFixed(0)} ms total, ` +
          `longest JSON.parse ${longestParse.toFixed(0)} ms, longest event-loop gap ${longestGap.toFixed(0)} ms\n`,
      )
    }
  }, 120_000)
})
