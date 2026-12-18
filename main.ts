// Moonlit Museum Heist v3 — make.fun hand-in program (Node 22, standard library only).
//
// The game: a top-down stealth heist across 4 Wings guarded by 17 Guards,
// crossed by 10 Laser Traps, with 3 Decoy Coins per Wing in your pocket.
// Slip past vision cones, trip no lasers, and bait guards with decoy coins.
//
// This program copies game/ and screenshots/ into the output directory and
// writes dossier.json there with the vendored make.fun library, exactly the
// bytes the scorer rebuilds. The game itself is the static site under game/:
// open game/index.html in a desktop browser and it plays offline.
//
// Local dry run:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Local play:     node serve.ts   then open http://localhost:8080

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Mirror the gate's caps so a local run fails exactly where the scorer would:
// at most 4 screenshots of 256 KiB, a bounded game tree, bounded paths.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(outDir, { recursive: true });
cpSync(join(repoRoot, 'game'), join(outDir, 'game'), { recursive: true });
mkdirSync(join(outDir, 'screenshots'), { recursive: true });
if (existsSync(join(repoRoot, 'screenshots'))) {
  cpSync(join(repoRoot, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });
}

try {
  writeFileSync(join(outDir, 'dossier.json'), buildDossier(outDir, caps));
  console.log('dossier.json written');
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`no dossier written: ${err.message}`);
  for (const line of explainRefusal(outDir)) console.error(`  ${line}`);
  process.exitCode = 1;
}

// When the library refuses, name the concrete problems a maker can fix:
// missing page, screenshot count/size/type, oversized paths. Short and
// specific beats a bare stack trace at submission time.
function explainRefusal(dir: string): string[] {
  const problems: string[] = [];
  const gameDir = join(dir, 'game');
  const indexPath = join(gameDir, 'index.html');
  if (!existsSync(indexPath)) {
    problems.push('game/index.html is missing — the page a browser opens must sit at the root of game/');
  } else if (lstatSync(indexPath).size > 1024 * 1024) {
    problems.push(`game/index.html is ${lstatSync(indexPath).size} bytes — over the 1 MiB page cap`);
  }
  const shotsDir = join(dir, 'screenshots');
  if (!existsSync(shotsDir)) {
    problems.push('screenshots/ is missing — hand in 3 or 4 PNG/JPEG renders, the first by name is the cover');
  } else {
    const names = readdirSync(shotsDir).filter((n) => !n.startsWith('.')).sort();
    if (names.length === 0) problems.push('screenshots/ holds no image');
    if (names.length > 4) problems.push(`screenshots/ holds ${names.length} files — at most 4: ${names.join(', ')}`);
    for (const name of names) {
      const size = lstatSync(join(shotsDir, name)).size;
      if (size > 262144) problems.push(`screenshots/${name} is ${size} bytes — over the 256 KiB cap`);
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
        problems.push(`screenshots/${name}: names use letters, digits and . _ - (1–128 chars, not starting with . or -)`);
      }
    }
  }
  let entries = 0;
  let bytes = 0;
  const walk = (rel: string): void => {
    for (const entry of readdirSync(rel === '' ? gameDir : join(gameDir, rel), { withFileTypes: true })) {
      entries += 1;
      const path = rel === '' ? entry.name : `${rel}/${entry.name}`;
      if (Buffer.byteLength(path) > 1000) problems.push(`game/${path}: path over 1000 bytes`);
      if (entry.isDirectory()) walk(path);
      else if (entry.isFile()) bytes += lstatSync(join(gameDir, path)).size;
      else problems.push(`game/${path}: not a plain file or directory (links are refused)`);
    }
  };
  if (existsSync(gameDir)) walk('');
  if (entries > 993) problems.push(`game/ holds ${entries} files and directories — over the 993 cap`);
  if (bytes > 50331648) problems.push(`game/ files total ${bytes} bytes — over the 48 MiB cap`);
  return problems;
}
