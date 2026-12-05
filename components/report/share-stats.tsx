'use client'

import { useCallback, useMemo, useState } from 'react'
import { Share2 } from 'lucide-react'
import type { InsightReport } from '@/lib/insights/types'
import { renderShareCard } from '@/lib/share/render-share-card'
import type { ShareCardSize } from '@/lib/share/share-image'
import { ShareImageDialog } from './share-dialog'

export function ShareStats({ report }: { report: InsightReport }) {
  const [open, setOpen] = useState(false)
  const close = useCallback(() => setOpen(false), [])
  const render = useCallback(
    (canvas: HTMLCanvasElement, size: ShareCardSize) => renderShareCard(canvas, report, size),
    [report],
  )
  const meta = useMemo(
    () => ({
      fileBase: 'followersinsight',
      title: 'My Instagram insights',
      text: 'My Instagram insights, built privately with FollowersInsight.',
    }),
    [],
  )

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex h-11 items-center gap-2 rounded-full bg-accent px-5 font-semibold text-accent-ink transition hover:brightness-95"
      >
        <Share2 className="size-4" aria-hidden="true" /> Share your stats
      </button>

      <ShareImageDialog
        open={open}
        onClose={close}
        title="Share your stats"
        description="Save a ready-to-post image for your feed or Instagram story."
        previewAlt="Preview of the story share image with your followers, following, mutuals and engagement totals"
        render={render}
        meta={meta}
      />
    </>
  )
}
