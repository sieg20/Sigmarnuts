/**
 * The site's base path: "" normally, "/<repo>" in the GitHub Pages export (next.config.ts).
 * next/link and the router add it themselves; plain fetches and URLs need `withBase`.
 */
export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? '';

export const withBase = (path: string) => `${BASE_PATH}${path}`;
