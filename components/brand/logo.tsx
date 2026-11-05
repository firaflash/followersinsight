export function LogoMark({ className = 'size-8' }: { className?: string }) {
  return (
    <svg viewBox="0 0 512 512" className={className} aria-hidden="true">
      <defs>
        <clipPath id="logo-lens"><circle cx="198" cy="256" r="118" /></clipPath>
      </defs>
      <rect width="512" height="512" rx="116" fill="#FF4B1F" />
      <circle cx="198" cy="256" r="118" fill="#F6F0E4" />
      <circle cx="314" cy="256" r="118" fill="#F6F0E4" />
      <circle cx="314" cy="256" r="118" fill="#16130F" clipPath="url(#logo-lens)" />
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
