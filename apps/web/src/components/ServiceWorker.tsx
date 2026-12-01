'use client';

import { useEffect } from 'react';
import { withBase } from '@/lib/base-path';

/** Registers the offline service worker in production builds only (it would cache dev assets). */
export function ServiceWorker() {
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    if (process.env.NODE_ENV !== 'production') {
      // A worker left by a production run on the same address would serve stale dev assets.
      void navigator.serviceWorker
        .getRegistrations()
        .then((rs) => rs.forEach((r) => void r.unregister()));
      return;
    }
    navigator.serviceWorker.register(withBase('/sw.js'), { scope: withBase('/') }).catch(() => {
      // Offline support is optional; the app works without it.
    });
  }, []);
  return null;
}
