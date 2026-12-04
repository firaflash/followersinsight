'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { ArrowUpRight, Menu, X } from 'lucide-react'
import { ThemeToggle } from './theme-toggle'
import { Wordmark } from '@/components/brand/logo'
import { GITHUB_URL } from '@/lib/site'

const links = [
  ['How it works', '/#how-it-works'],
  ['Privacy', '/#privacy'],
  ['FAQ', '/#faq'],
  ['Contact', '/#contact'],
] as const

export function Navbar() {
  const [open, setOpen] = useState(false)
  const triggerRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false)
        triggerRef.current?.focus()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [open])

  const close = () => setOpen(false)

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-bg/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-295 items-center justify-between gap-4 px-5 sm:px-8">
        <Link href="/#main" aria-label="Instagram-Insight home" onClick={close}><Wordmark /></Link>

        <nav className="hidden items-center gap-1 md:flex" aria-label="Primary navigation">
          {links.map(([label, href]) => (
            <Link key={href} href={href} className="rounded-full px-4 py-2 text-sm text-text-muted transition hover:bg-surface hover:text-text">
              {label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-1.5">
          <ThemeToggle />
          <a
            href={GITHUB_URL}
            target="_blank"
            rel="noreferrer"
            className="hidden items-center gap-1.5 rounded-full bg-btn-bg px-4 py-2 text-sm font-medium text-btn-text transition hover:opacity-85 sm:inline-flex"
          >
            GitHub <ArrowUpRight className="size-4" aria-hidden="true" />
          </a>
          <button
            ref={triggerRef}
            type="button"
            className="inline-flex size-10 items-center justify-center rounded-full hover:bg-surface md:hidden"
            aria-expanded={open}
            aria-controls="mobile-navigation"
            aria-label={open ? 'Close menu' : 'Open menu'}
            onClick={() => setOpen(v => !v)}
          >
            {open ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
          </button>
        </div>
      </div>

      {open && (
        <nav id="mobile-navigation" className="border-t border-line bg-bg px-5 py-4 md:hidden" aria-label="Mobile navigation">
          <div className="mx-auto flex max-w-[1180px] flex-col">
            {links.map(([label, href]) => (
              <Link key={href} href={href} onClick={close} className="border-b border-line py-4 font-display text-xl">
                {label}
              </Link>
            ))}
            <a href={GITHUB_URL} target="_blank" rel="noreferrer" onClick={close} className="py-4 font-display text-xl">
              GitHub ↗
            </a>
          </div>
        </nav>
      )}
    </header>
  )
}
