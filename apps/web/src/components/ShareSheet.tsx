'use client';

import * as Dialog from '@radix-ui/react-dialog';
import { useEffect, useMemo, useState } from 'react';
import { encode } from 'uqr';

/** A QR code as an SVG path (dark modules as runs of squares), black on white for any camera. */
function QrCode({ text, label }: { text: string; label: string }) {
  const { size, path } = useMemo(() => {
    const qr = encode(text, { ecc: 'L', border: 2 });
    let d = '';
    qr.data.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        if (!row[x]) continue;
        let n = 1;
        while (row[x + n]) n++;
        d += `M${x} ${y}h${n}v1h-${n}z`;
        x += n - 1;
      }
    });
    return { size: qr.size, path: d };
  }, [text]);
  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      role="img"
      aria-label={label}
      shapeRendering="crispEdges"
      className="block aspect-square w-full rounded-lg bg-white"
    >
      <path d={path} fill="#000" />
    </svg>
  );
}

/**
 * Share a list: a QR code to scan from the other phone, the phone's own share menu ("Send…")
 * and Copy link. `link` is null while it's being made.
 */
export function ShareSheet({
  open,
  onClose,
  title,
  link,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  link: string | null;
}) {
  const [canSend, setCanSend] = useState(false);
  const [local, setLocal] = useState(false);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    setCanSend(typeof navigator.share === 'function');
    setLocal(/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname));
  }, []);

  const copy = async () => {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      window.prompt('Copy the link:', link);
    }
  };
  const send = () => {
    if (link) navigator.share({ title, url: link }).catch(() => {});
  };

  const btn =
    'flex-1 rounded-md border border-border bg-surface px-3 py-2.5 font-semibold hover:bg-surface-2 disabled:opacity-50';

  return (
    <Dialog.Root open={open} onOpenChange={(o) => !o && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/50" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 space-y-4 overflow-y-auto rounded-xl border border-border bg-bg p-4 shadow-xl">
          <div className="flex items-start justify-between gap-2">
            <Dialog.Title className="font-display text-xl font-bold">{title}</Dialog.Title>
            <Dialog.Close className="rounded px-2 py-1 text-muted hover:bg-surface-2">
              Close
            </Dialog.Close>
          </div>
          <Dialog.Description className="text-sm text-muted">
            Point the other phone&apos;s camera at the code. The link opens this list in the app,
            where it can be used as the opponent&apos;s list in a game or saved.
          </Dialog.Description>
          {link ? (
            <QrCode text={link} label="QR code for the list's share link" />
          ) : (
            <div className="flex aspect-square w-full items-center justify-center rounded-lg bg-surface text-muted">
              Making the code…
            </div>
          )}
          {local && (
            <p className="text-sm text-[var(--tone-orange)]">
              This copy of the app runs on this computer (localhost), so another phone can&apos;t
              open the link. Share from the online site instead.
            </p>
          )}
          <div className="flex gap-2">
            {canSend && (
              <button type="button" className={btn} disabled={!link} onClick={send}>
                Send…
              </button>
            )}
            <button type="button" className={btn} disabled={!link} onClick={copy}>
              {copied ? 'Link copied' : 'Copy link'}
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
