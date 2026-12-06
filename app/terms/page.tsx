
import type { Metadata } from 'next'
import Link from 'next/link'
import { Navbar } from '@/components/home/navbar'
import { publicPageOpenGraph } from '@/lib/site'

const pageTitle = 'Terms of Use'

const pageDescription =
  'Read the terms and conditions for using FollowersInsight, an independent, open-source tool for analyzing Instagram data exports.'

export const metadata: Metadata = {
  title: pageTitle,
  description: pageDescription,
  alternates: {
    canonical: '/terms',
  },
  openGraph: publicPageOpenGraph(
    pageTitle,
    pageDescription,
    '/terms',
  ),
}

const sections = [
  {
    title: '1. About FollowersInsight',
    paragraphs: [
      'FollowersInsight is an independent, open-source application that helps users explore and understand information contained in their Instagram data exports.',
      'The application processes supported export files in your browser and generates reports, statistics, and visualizations based on the information available in those files.',
    ],
  },
  {
    title: '2. Acceptance of these terms',
    paragraphs: [
      'By accessing or using FollowersInsight, you agree to these Terms of Use. If you do not agree with these terms, please do not use the application.',
      'You are responsible for ensuring that your use of the application complies with applicable laws and regulations.',
    ],
  },
  {
    title: '3. Acceptable use',
    paragraphs: [
      'You may use FollowersInsight for personal, educational, and other lawful purposes.',
      'You should only process Instagram data exports belonging to you or data that you have appropriate permission and legal authority to analyze.',
      'You must not use the application to violate another person’s privacy, misuse personal information, harass others, or engage in unlawful activity.',
      'You must not attempt to disrupt, damage, exploit, or interfere with the website or its infrastructure.',
    ],
  },
  {
    title: '4. Your data and responsibility',
    paragraphs: [
      'You are responsible for the files you choose to process and for ensuring that you have the necessary rights or permissions to use them.',
      'FollowersInsight is designed to process your Instagram export locally in your browser. You remain responsible for keeping your original export secure and for protecting access to your device.',
      'You should avoid using shared or public devices when processing exports containing personal information.',
    ],
  },
  {
    title: '5. Accuracy and limitations',
    paragraphs: [
      'Reports and statistics are generated from the information available in your Instagram export. FollowersInsight does not independently verify the accuracy or completeness of that information.',
      'Results may be incomplete or differ from information displayed inside Instagram. This can happen when an export covers only part of your history, excludes certain information, or contains unsupported or unreadable files.',
      'Some features may be unavailable when the required information is missing from your export.',
      'FollowersInsight does not guarantee that every statistic, interaction, account relationship, or activity record will be detected or interpreted correctly.',
    ],
  },
  {
    title: '6. Availability and changes',
    paragraphs: [
      'FollowersInsight is provided on an as-available basis. We may modify, improve, suspend, or discontinue features at any time.',
      'We do not guarantee uninterrupted access, permanent availability, or compatibility with every browser, device, or future Instagram export format.',
      'We may update the application and these terms as the project develops. The revision date on this page indicates when the terms were last updated.',
    ],
  },
  {
    title: '7. Open-source license',
    paragraphs: [
      'FollowersInsight is an open-source project released under the MIT License.',
      'The source code is available on GitHub. Use, modification, and redistribution of the source code are governed by the MIT License and its conditions.',
    ],
    link: {
      href: 'https://github.com/firaflash/followersinsight',
      label: 'View FollowersInsight on GitHub',
    },
  },
  {
    title: '8. Third-party services',
    paragraphs: [
      'FollowersInsight may rely on third-party services for website hosting, analytics, or other operational purposes.',
      'External websites and services linked from FollowersInsight are operated independently and are subject to their own terms and privacy policies.',
      'We are not responsible for the availability, content, or practices of third-party services.',
    ],
  },
  {
    title: '9. Disclaimer of warranties',
    paragraphs: [
      'FollowersInsight is provided “as is” and “as available”, without warranties of any kind, whether express or implied, to the extent permitted by applicable law.',
      'We do not warrant that the application will be error-free, uninterrupted, secure in every environment, or suitable for every particular purpose.',
    ],
  },
  {
    title: '10. Limitation of liability',
    paragraphs: [
      'To the extent permitted by applicable law, the developers and contributors of FollowersInsight are not liable for indirect, incidental, special, consequential, or punitive damages arising from the use of, or inability to use, the application.',
      'Nothing in these terms excludes or limits liability where such exclusion or limitation is prohibited by applicable law.',
    ],
  },
  {
    title: '11. Instagram and Meta disclaimer',
    paragraphs: [
      'FollowersInsight is an independent project. It is not affiliated with, endorsed by, sponsored by, or officially connected to Instagram or Meta Platforms, Inc.',
      'Instagram and Meta are trademarks of their respective owners.',
    ],
  },
  {
    title: '12. Changes and contact',
    paragraphs: [
      'We may revise these Terms of Use as FollowersInsight evolves. Continued use of the application after revised terms are published constitutes acceptance of the updated terms, to the extent permitted by applicable law.',
      'If you have questions, concerns, or feedback about these terms, contact us at:',
    ],
    email: 'flexflash09@gmail.com',
  },
] as const

export default function TermsPage() {
  return (
    <>
      <Navbar />

      <main className="mx-auto max-w-170 px-5 py-20 sm:px-8">
        <header>
          <p className="font-mono text-xs uppercase tracking-[0.2em] text-accent">
            FollowersInsight
          </p>

          <h1 className="mt-3 text-5xl font-semibold tracking-tight">
            Terms of Use
          </h1>

          <p className="mt-3 text-sm text-text-muted">
            Last updated: December 2026
          </p>

          <p className="mt-6 max-w-2xl leading-7 text-text-muted">
            These terms explain the conditions for using FollowersInsight,
            an independent tool for exploring your Instagram data exports.
            Please read them before using the application.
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

                {'link' in section && (
                  <Link
                    href={section.link.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-block font-medium text-accent underline-offset-4 transition hover:underline"
                  >
                    {section.link.label}
                  </Link>
                )}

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
            FollowersInsight is an independent, open-source project.
            It is not affiliated with, endorsed by, or sponsored by
            Instagram or Meta.
          </p>

          <p className="mt-3 text-sm text-text-muted">
            <Link
              href="/privacy"
              className="font-medium text-accent underline-offset-4 hover:underline"
            >
              Read our Privacy Policy
            </Link>
          </p>
        </footer>
      </main>
    </>
  )
}
