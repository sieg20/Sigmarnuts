#!/usr/bin/env node
// Next.js 16's static export writes route segment prefetch data as nested files
// (rules/__next.rules/__PAGE__.txt), but the client requests the dotted name
// (rules/__next.rules.__PAGE__.txt), which a plain static host like GitHub Pages can't map.
// Copy each nested file to its dotted name. Usage: node scripts/flatten-export-segments.mjs <outDir>
import { copyFileSync, readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const out = process.argv[2];
if (!out) throw new Error('usage: flatten-export-segments.mjs <outDir>');

let copied = 0;
function files(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? files(join(dir, e.name)) : [join(dir, e.name)],
  );
}
function walk(dir) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (!e.isDirectory()) continue;
    const path = join(dir, e.name);
    if (e.name.startsWith('__next.')) {
      for (const f of files(path)) {
        copyFileSync(f, join(dir, `${e.name}.${relative(path, f).split(sep).join('.')}`));
        copied++;
      }
    } else walk(path);
  }
}
walk(out);
console.log(`flatten-export-segments: ${copied} files`);
