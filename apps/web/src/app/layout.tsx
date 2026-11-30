import type { Metadata, Viewport } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Providers } from '@/components/Providers';
import { SearchDialog } from '@/components/SearchDialog';
import { ServiceWorker } from '@/components/ServiceWorker';
import { ThemeToggle, themeInitScript } from '@/components/ThemeToggle';
import { getGlossary, getManifest } from '@/lib/data';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'Realmforge', template: '%s · Realmforge' },
  description: 'Age of Sigmar rules browser, list builder and battle companion.',
  applicationName: 'Realmforge',
  icons: { icon: '/icon.svg' },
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
          <header className="sticky top-0 z-40 border-b border-border bg-bg/90 backdrop-blur">
            <div className="mx-auto flex h-14 max-w-6xl items-center gap-2 px-4">
              <Link href="/" className="mr-2 font-display text-lg font-bold tracking-wide">
                Realm<span className="text-accent">forge</span>
              </Link>
              <nav className="flex items-center gap-1 text-sm">
                <Link
                  href="/"
                  className="rounded-md px-2.5 py-1.5 text-muted hover:bg-surface-2 hover:text-text"
                >
                  Factions
                </Link>
                <Link
                  href="/rules"
                  className="rounded-md px-2.5 py-1.5 text-muted hover:bg-surface-2 hover:text-text"
                >
                  Rules
                </Link>
              </nav>
              <div className="ml-auto flex items-center gap-1">
                <SearchDialog />
                <ThemeToggle />
              </div>
            </div>
          </header>
          <main className="mx-auto max-w-6xl px-4 pb-16 pt-6">{children}</main>
          <footer className="border-t border-border py-6 text-center text-xs text-muted">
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
