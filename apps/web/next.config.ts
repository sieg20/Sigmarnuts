import type { NextConfig } from 'next';

/**
 * PAGES_BASE_PATH set (e.g. "/Sigmarnuts", or "" for a site at the domain root) switches to a
 * static export in `out/` for GitHub Pages (see .github/workflows/pages.yml). Unset, it's the
 * normal Next.js server build used by `npm start` and "Start Realmforge.bat".
 */
const pagesBase = process.env.PAGES_BASE_PATH;
const basePath = pagesBase?.replace(/\/+$/, '') ?? '';

const config: NextConfig = {
  // Workspace packages export TypeScript source (see docs/DECISIONS.md).
  transpilePackages: ['@aos/aos-data', '@aos/bsdata', '@aos/roster'],
  reactStrictMode: true,
  env: { NEXT_PUBLIC_BASE_PATH: basePath },
  ...(pagesBase !== undefined && {
    // Writes the site to apps/web/out. It also replaces .next, so scripts/needs-build.mjs
    // treats an export build as stale for `npm start`.
    output: 'export',
    basePath: basePath || undefined,
    // GitHub Pages serves folders (rules/index.html) reliably; "rules.html" next to a "rules/"
    // folder is ambiguous.
    trailingSlash: true,
  }),
};

export default config;
