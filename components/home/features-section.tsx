import { Bookmark, Heart, MessageCircle, Sparkles, Users } from 'lucide-react'

const items = [
  { icon: Users, title: 'Social Circle', text: 'Who does not follow you back, and who you do not follow back.', span: 'md:col-span-4 md:row-span-2', big: true },
  { icon: Heart, title: 'Likes', text: 'How much you liked, and when.', span: 'md:col-span-2' },
  { icon: Sparkles, title: 'Story interactions', text: 'Stories you reacted to and replied to.', span: 'md:col-span-2' },
  { icon: MessageCircle, title: 'Conversations', text: 'How active your chats were, from timing and counts only.', span: 'md:col-span-3' },
  { icon: Bookmark, title: 'Saved posts', text: 'What you saved.', span: 'md:col-span-3' },
]

export function FeaturesSection() {
  return (
    <section id="features" className="mx-auto max-w-[1180px] px-5 py-24 sm:px-8">
      <p className="font-mono text-xs uppercase tracking-[0.2em] text-accent">What you&apos;ll see</p>
      <h2 className="mt-3 max-w-[640px] text-4xl font-semibold leading-[1.05] sm:text-5xl">Five sections, straight from your export.</h2>
      <div className="mt-12 grid gap-4 md:grid-cols-6">
        {items.map(({ icon: Icon, title, text, span, big }, i) => (
          <div
            key={title}
            className={`${span} group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-line p-6 transition hover:-translate-y-0.5 hover:border-text ${big ? 'bg-text text-bg md:min-h-[280px] md:p-8' : 'bg-paper'}`}
          >
            <div className="flex items-center justify-between">
              <span className={`flex size-11 items-center justify-center rounded-full ${big ? 'bg-accent text-accent-ink' : 'bg-surface'}`}>
                <Icon className="size-5" aria-hidden="true" />
              </span>
              <span className={`font-mono text-xs ${big ? 'text-bg/60' : 'text-text-muted'}`}>0{i + 1}</span>
            </div>
            <div className="mt-10">
              <h3 className={`font-semibold ${big ? 'text-3xl' : 'text-xl'}`}>{title}</h3>
              <p className={`mt-2 max-w-[44ch] ${big ? 'text-bg/70' : 'text-text-muted'}`}>{text}</p>
            </div>
          </div>
        ))}
      </div>
      <p className="mt-6 text-sm text-text-muted">What you see depends on what your export includes.</p>
    </section>
  )
}
