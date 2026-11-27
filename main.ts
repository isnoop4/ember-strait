// Ember Strait's hand-in program (Node 22, standard library only, no network).
//
// The game itself is the static site in game/ beside this file: game/index.html and the ES modules
// under game/src/, which a desktop browser loads offline. This program copies game/ and screenshots/
// to the output directory and writes dossier.json, the summary the judge reads, using the vendored
// make.fun library. Every path is resolved from this file's own location, so it runs from anywhere:
//
//   MAKEFUN_OUTPUT_DIR=/tmp/ember-out node /path/to/main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const ROOT = dirname(fileURLToPath(import.meta.url));
const OUTPUT = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's limits for this competition, as published in the kit.
const LIMITS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function requireDirectory(name: string): string {
  const path = join(ROOT, name);
  if (!existsSync(path) || !statSync(path).isDirectory()) {
    throw new Error(`Ember Strait: missing ${name}/ beside main.ts (looked in ${ROOT})`);
  }
  return path;
}

// Copies one directory of the entry into the output, replacing whatever an earlier run left there,
// so that two runs always produce the same files.
function handIn(name: string): number {
  const from = requireDirectory(name);
  const to = join(OUTPUT, name);
  rmSync(to, { recursive: true, force: true });
  cpSync(from, to, { recursive: true });
  return readdirSync(to, { recursive: true }).length;
}

// Fails early, with a plain message, if the entry on disk could not pass the scorer's gate anyway.
function checkEntry(): void {
  const page = join(requireDirectory('game'), 'index.html');
  if (!existsSync(page)) throw new Error('Ember Strait: game/index.html is missing');
  const shots = readdirSync(requireDirectory('screenshots')).filter((name) => /\.(jpe?g|png)$/i.test(name));
  if (shots.length < 3 || shots.length > LIMITS.screenshots.max) {
    throw new Error(`Ember Strait: screenshots/ holds ${shots.length} pictures; the hand-in takes 3 to ${LIMITS.screenshots.max}`);
  }
  for (const name of shots) {
    const bytes = statSync(join(ROOT, 'screenshots', name)).size;
    if (bytes > LIMITS.screenshots.max_bytes) throw new Error(`Ember Strait: screenshots/${name} is ${bytes} bytes, over the limit`);
  }
}

checkEntry();
mkdirSync(OUTPUT, { recursive: true });
const gameEntries = handIn('game');
const shotCount = handIn('screenshots');
const dossier = buildDossier(OUTPUT, LIMITS);
writeFileSync(join(OUTPUT, 'dossier.json'), dossier);

console.log(`Ember Strait handed in: ${gameEntries} game entries, ${shotCount} screenshots, dossier ${dossier.length} bytes -> ${OUTPUT}`);
