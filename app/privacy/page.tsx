
import type { Metadata } from 'next'
import { Navbar } from '@/components/home/navbar'
import { publicPageOpenGraph } from '@/lib/site'

const pageTitle = 'Privacy Policy'

const pageDescription =
  'Learn how FollowersInsight processes your Instagram data export, profile photos, and stories privately in your browser.'

export const metadata: Metadata = {
  title: pageTitle,
  description: pageDescription,
  alternates: {
    canonical: '/privacy',
  },
  openGraph: publicPageOpenGraph(
    pageTitle,
    pageDescription,
    '/privacy',
  ),
}

const sections = [
  {
    title: 'Summary',
    paragraphs: [
      'FollowersInsight analyzes your Instagram data export directly in your browser. Your ZIP file and its contents are processed on your device and are not uploaded to our application servers.',
    ],
  },
  {
    title: 'What we process',
    paragraphs: [
      'When you select an Instagram data export, your browser reads the ZIP file and processes supported information to generate your dashboard and Wrapped report.',
      'This may include follower and following information, interactions, message metadata, account information, profile photos, and your own exported story photos.',
      'Message content is not displayed or retained as part of the report. Message statistics are based on available metadata, such as timestamps and sender information.',
    ],
  },
  {
    title: 'What we do not collect from your export',
    paragraphs: [
      'We do not ask for your Instagram password or require you to connect your Instagram account.',
      'Your exported ZIP file, messages, extracted photos, and personal report data are not intentionally transmitted to our application servers. Processing takes place locally in your browser.',
    ],
  },
  {
    title: 'What is stored on your device',
    paragraphs: [
      'Your report and extracted media are held temporarily in browser memory while you use FollowersInsight. Extracted images may be displayed using temporary browser object URLs.',
      'Your Instagram ZIP file and generated report are not intentionally saved in local storage or sent to a remote database.',
      'Your light or dark theme preference is saved in your browser local storage so the website can remember your display preference.',
    ],
  },
  {
    title: 'Analytics and cookies',
    paragraphs: [
      'FollowersInsight uses Vercel Analytics to understand general website usage and improve the service. Website analytics are separate from your Instagram export and do not require the application to upload your ZIP file or report data.',
      'Analytics and other website technologies may process technical information associated with website visits. The exact information processed depends on the analytics configuration and browser environment.',
      'We do not use advertising cookies to target you with advertisements.',
    ],
  },
  {
    title: 'Your choices and control',
    paragraphs: [
      'You choose whether to select and process an Instagram export. You can stop using the application at any time by leaving or reloading the page.',
      'Starting a new upload or resetting your report releases the previous report and associated media references managed by the application.',
      'You can clear your browser local storage to remove your saved theme preference.',
    ],
  },
  {
    title: 'Third-party services and links',
    paragraphs: [
      'FollowersInsight may link to external websites, including Instagram, GitHub, and other services. Those websites operate under their own privacy policies and terms.',
      'FollowersInsight is an independent project and is not affiliated with, endorsed by, or sponsored by Instagram or Meta.',
    ],
  },
  {
    title: 'Changes to this policy',
    paragraphs: [
      'This policy may be updated when FollowersInsight introduces new features, changes its processing methods, or updates the services it uses.',
      'Any revised version will be published on this page with an updated revision date.',
    ],
  },
  {
    title: 'Contact',
    paragraphs: [
      'If you have questions about this policy, privacy concerns, or requests regarding the application, contact us at:',
    ],
    email: 'flexflash09@gmail.com',
  },
] as const

export default function PrivacyPage() {
  return (
    <>
      <Navbar />

      <main className="mx-auto max-w-170 px-5 py-20 sm:px-8">
        <header>
          <p className="font-mono text-xs uppercase tracking-[0.2em] text-accent">
            FollowersInsight
          </p>

          <h1 className="mt-3 text-5xl font-semibold tracking-tight">
            Privacy Policy
          </h1>

          <p className="mt-3 text-sm text-text-muted">
            Last updated: December 2026
          </p>

          <p className="mt-6 max-w-2xl leading-7 text-text-muted">
            Your Instagram data is personal. This policy explains what
            FollowersInsight processes, how that processing works, and
            what information may be handled when you visit our website.
          </p>
        </header>

        <div className="mt-12 space-y-9 text-base leading-7 text-text-muted">
          {sections.map((section) => (
            <section key={section.title}>
              <h2 className="text-xl font-semibold text-text">
                {section.title}
              </h2>

              <div className="mt-2 space-y-3">
                {section.paragraphs.map((paragraph) => (
                  <p key={paragraph}>{paragraph}</p>
                ))}

                {'email' in section && (
                  <a
                    href={`mailto:${section.email}`}
                    className="inline-block font-medium text-accent underline-offset-4 transition hover:underline"
                  >
                    {section.email}
                  </a>
                )}
              </div>
            </section>
          ))}
        </div>

        <footer className="mt-14 border-t border-border pt-6">
          <p className="text-sm leading-6 text-text-muted">
            FollowersInsight is an independent tool for exploring
            Instagram data exports. It is not affiliated with,
            endorsed by, or sponsored by Instagram or Meta.
          </p>
        </footer>
      </main>
    </>
  )
}
