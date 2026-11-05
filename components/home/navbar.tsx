'use client'

import { useEffect, useRef, useState } from 'react'
import { Code2, Menu, X } from 'lucide-react'
import { ThemeToggle } from './theme-toggle'
import { GITHUB_URL } from '@/lib/site'

const links = [
  ['How it works', '#how-it-works'],
  ['Privacy', '#privacy'],
  ['About', '#about'],
  ['Contact', '#contact'],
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

  const closeMenu = () => setOpen(false)

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-bg">
      <div className="mx-auto flex min-h-16 max-w-[1120px] items-center justify-between gap-4 px-4 sm:px-6">
        <a href="#top" className="ig-text text-[22px] font-bold tracking-[-.02em]" onClick={closeMenu}>
          Instagram-Insight
        </a>
        <nav className="hidden items-center gap-6 text-sm text-text-muted md:flex" aria-label="Primary navigation">
          {links.map(([label, href]) => <a key={href} href={href} className="hover:text-text">{label}</a>)}
        </nav>
        <div className="flex items-center gap-2">
          <a href={GITHUB_URL} target="_blank" rel="noreferrer" className="hidden items-center gap-2 rounded-full border border-line px-3 py-2 text-sm hover:bg-surface sm:flex">
            <Code2 aria-hidden="true" /> GitHub
          </a>
          <ThemeToggle />
          <button
            ref={triggerRef}
            type="button"
            className="inline-flex size-10 items-center justify-center rounded-full border border-line md:hidden"
            aria-expanded={open}
            aria-controls="mobile-navigation"
            aria-label={open ? 'Close menu' : 'Open menu'}
            onClick={() => setOpen(value => !value)}
          >
            {open ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
          </button>
        </div>
      </div>
      {open && (
        <nav id="mobile-navigation" className="border-t border-line bg-bg px-4 py-4 md:hidden" aria-label="Mobile navigation">
          <div className="mx-auto flex max-w-[1120px] flex-col gap-1">
            {links.map(([label, href]) => <a key={href} href={href} className="rounded-lg px-3 py-3 text-text-muted hover:bg-surface hover:text-text" onClick={closeMenu}>{label}</a>)}
            <a href={GITHUB_URL} target="_blank" rel="noreferrer" className="rounded-lg px-3 py-3 text-text-muted hover:bg-surface hover:text-text" onClick={closeMenu}>GitHub</a>
          </div>
        </nav>
      )}
    </header>
  )
}
