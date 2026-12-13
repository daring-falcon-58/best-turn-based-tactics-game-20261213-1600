// Lanternfall Wardens — hand-in program (Node 22, standard library only).
// Copies game/ and screenshots/ from this repository to the output
// directory (/output in the grader, MAKEFUN_OUTPUT_DIR elsewhere) and
// writes dossier.json with the kit's buildDossier, byte for byte.
// Deterministic: sorted file walk, no clocks, no randomness — two runs
// write identical bytes.
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

function copyTreeSorted(source: string, destination: string): number {
  let files = 0;
  mkdirSync(destination, { recursive: true });
  for (const entry of readdirSync(source).sort()) {
    const from = join(source, entry);
    const to = join(destination, entry);
    if (statSync(from).isDirectory()) files += copyTreeSorted(from, to);
    else { cpSync(from, to); files++; }
  }
  return files;
}

function requireDirectory(name: string): string {
  const path = join(repoRoot, name);
  if (!existsSync(path) || !statSync(path).isDirectory()) {
    throw new Error('missing ' + name + '/ directory in repository');
  }
  return path;
}

mkdirSync(outputDir, { recursive: true });
for (const name of ['game', 'screenshots']) {
  const destination = join(outputDir, name);
  if (existsSync(destination)) rmSync(destination, { recursive: true, force: true });
}
const gameDir = requireDirectory('game');
if (!existsSync(join(gameDir, 'index.html'))) throw new Error('game/index.html is missing');
const shotNames = readdirSync(requireDirectory('screenshots'))
  .filter(name => /\.(png|jpg|jpeg)$/i.test(name)).sort();
if (shotNames.length < 3 || shotNames.length > 4) {
  throw new Error('screenshots/ must hold 3 or 4 images, found ' + shotNames.length);
}
const gameFiles = copyTreeSorted(gameDir, join(outputDir, 'game'));
const shots = copyTreeSorted(requireDirectory('screenshots'), join(outputDir, 'screenshots'));
const dossier = buildDossier(outputDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
});
writeFileSync(join(outputDir, 'dossier.json'), dossier);
console.log('Lanternfall Wardens: wrote game/ (' + gameFiles + ' files), screenshots/ (' +
  shots + ' files), dossier.json (' + dossier.length + ' bytes) to ' + outputDir);
