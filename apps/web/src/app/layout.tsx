import type { Metadata, Viewport } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Providers } from '@/components/Providers';
import { withBase } from '@/lib/base-path';
import { SearchDialog } from '@/components/SearchDialog';
import { ServiceWorker } from '@/components/ServiceWorker';
import { ThemeToggle, themeInitScript } from '@/components/ThemeToggle';
import { getGlossary, getManifest } from '@/lib/data';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'Realmforge', template: '%s · Realmforge' },
  description: 'Age of Sigmar rules browser, list builder and battle companion.',
  applicationName: 'Realmforge',
  icons: { icon: withBase('/icon.svg') },
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f6f4ef' },
    { media: '(prefers-color-scheme: dark)', color: '#121110' },
  ],
};

export default function RootLayout({ children }: { children: ReactNode }) {
  const manifest = getManifest();
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="min-h-dvh">
        <ServiceWorker />
        <Providers glossary={getGlossary()}>
          <header className="sticky top-0 z-40 border-b border-border bg-bg/90 backdrop-blur print:hidden">
            <div className="mx-auto flex h-14 max-w-6xl items-center gap-1 px-3 sm:gap-2 sm:px-4">
              <Link href="/" className="mr-1 font-display text-lg font-bold tracking-wide sm:mr-2">
                Realm<span className="text-accent">forge</span>
              </Link>
              <nav className="flex items-center gap-1 text-sm">
                {/* The logo already links home: on phones this link makes room for Play. */}
                <Link
                  href="/"
                  className="hidden rounded-md px-2 py-1.5 text-muted hover:bg-surface-2 hover:text-text sm:block sm:px-2.5"
                >
                  Factions
                </Link>
                <Link
                  href="/rules"
                  className="rounded-md px-2 py-1.5 text-muted hover:bg-surface-2 hover:text-text sm:px-2.5"
                >
                  Rules
                </Link>
                <Link
                  href="/lists"
                  className="rounded-md px-2 py-1.5 text-muted hover:bg-surface-2 hover:text-text sm:px-2.5"
                >
                  Lists
                </Link>
                <Link
                  href="/play"
                  className="rounded-md px-2 py-1.5 text-muted hover:bg-surface-2 hover:text-text sm:px-2.5"
                >
                  Play
                </Link>
              </nav>
              <div className="ml-auto flex items-center gap-1">
                <SearchDialog />
                <ThemeToggle />
              </div>
            </div>
          </header>
          <main className="mx-auto max-w-6xl px-4 pb-16 pt-6 print:max-w-none print:p-0">
            {children}
          </main>
          <footer className="border-t border-border py-6 text-center text-xs text-muted print:hidden">
            Unofficial fan project, not affiliated with Games Workshop. Rules data from{' '}
            <a className="text-link underline" href="https://github.com/opengameproject/aos-data">
              opengameproject/aos-data
            </a>{' '}
            @ {manifest.dataCommit}.
          </footer>
        </Providers>
      </body>
    </html>
  );
}
