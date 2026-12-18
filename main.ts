// Lantern Duel — make.fun hand-in program (Node 22+, standard library only).
//
// The game is the static site in game/ beside this file (index.html + ES modules +
// one stylesheet, no libraries, no network). This program copies game/ and
// screenshots/ into the output directory (MAKEFUN_OUTPUT_DIR, else /output) and
// writes dossier.json there with the vendored make.fun library — that dossier is
// what the judge reads.
//
// Grader conditions shape the copy: the repo may be mounted read-only (files 0444)
// with the working directory elsewhere, so every path is resolved from this file's
// own URL, and files are written fresh (read bytes -> writeFileSync) instead of
// cpSync, which would preserve the read-only modes into the output and make any
// later write fail. Fresh writes land with normal writable modes, and re-running
// over an existing output simply overwrites identical bytes.

import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

/** Recursively copy a directory tree, writing every file fresh and writable. */
function copyTreeFresh(from: string, to: string): void {
  mkdirSync(to, { recursive: true });
  for (const entry of readdirSync(from, { withFileTypes: true })) {
    const src = join(from, entry.name);
    const dst = join(to, entry.name);
    if (entry.isDirectory()) copyTreeFresh(src, dst);
    else if (entry.isFile()) writeFileSync(dst, readFileSync(src));
    // Symlinks and special files are not part of this entry; skip them.
  }
}

mkdirSync(out, { recursive: true });
copyTreeFresh(join(here, 'game'), join(out, 'game'));
if (existsSync(join(here, 'screenshots'))) {
  copyTreeFresh(join(here, 'screenshots'), join(out, 'screenshots'));
} else {
  mkdirSync(join(out, 'screenshots'), { recursive: true });
}

// The scorer's caps: at most 4 screenshots of 256 KiB, a bounded game tree,
// and a text budget for the dossier itself.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log('Lantern Duel handed in: game/, screenshots/ and dossier.json written.');
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`dossier refused: ${err.message}`);
    process.exitCode = 1;
  } else {
    throw err;
  }
}
