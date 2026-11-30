import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Realmforge',
    short_name: 'Realmforge',
    description: 'Age of Sigmar rules browser, list builder and battle companion.',
    start_url: '/',
    display: 'standalone',
    background_color: '#121110',
    theme_color: '#121110',
    icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }],
  };
}
