import { useId } from 'react'

export function LogoMark({ className = 'size-8' }: { className?: string }) {
  // The mark appears several times per page (header, footer), so its clip path needs a unique id
  const clipId = `logo-lens-${useId()}`
  return (
    <svg viewBox="0 0 512 512" className={className} aria-hidden="true">
      <defs>
        <clipPath id={clipId}><circle cx="198" cy="256" r="118" /></clipPath>
      </defs>
      <rect width="512" height="512" rx="116" fill="#FF4B1F" />
      <circle cx="198" cy="256" r="118" fill="#F6F0E4" />
      <circle cx="314" cy="256" r="118" fill="#F6F0E4" />
      <circle cx="314" cy="256" r="118" fill="#16130F" clipPath={`url(#${clipId})`} />
    </svg>
  )
}

export function Wordmark() {
  return (
    <span className="inline-flex items-center gap-2.5">
      <LogoMark />
      <span className="font-display text-[19px] font-semibold tracking-tight">
        Instagram<span className="text-accent">·</span>Insight
      </span>
    </span>
  )
}
