import type { MetadataRoute } from 'next';
import { withBase } from '@/lib/base-path';

export const dynamic = 'force-static';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Realmforge',
    short_name: 'Realmforge',
    description: 'Age of Sigmar rules browser, list builder and battle companion.',
    start_url: withBase('/'),
    scope: withBase('/'),
    display: 'standalone',
    background_color: '#121110',
    theme_color: '#121110',
    icons: [{ src: withBase('/icon.svg'), sizes: 'any', type: 'image/svg+xml', purpose: 'any' }],
  };
}
