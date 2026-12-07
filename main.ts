// Kampung Kickoff's hand-in (Node 22, standard library only). The game is this directory's
// game/ folder, plain static files a desktop browser loads offline (game/index.html and its
// ES modules, no library and no network request), and this program hands it in: it copies
// game/ and screenshots/ from beside this file to /output and writes /output/dossier.json,
// the summary the judge reads, with the vendored make.fun library.
//
// Serve it locally with `node serve.ts`, then open http://localhost:8080.
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { closeSync, cpSync, existsSync, lstatSync, mkdirSync, openSync, readSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DOSSIER_MAX_BYTES, DOSSIER_MAX_IMAGES, DossierError, GAME_PATH_MAX_BYTES, INDEX_HTML_MAX_BYTES, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

// The scorer's own caps: only text_max_bytes shapes the bytes; the rest refuse an entry the
// scorer would refuse (more than 4 screenshots or one over 256 KiB; more than 993 files in
// game/ or 48 MiB of game files, in all, or a path under game/ over 1000 bytes).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};
try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(refusalReport(out, caps, err));
  process.exitCode = 1;
}

// ---- what main.ts prints when buildDossier refuses ----

/** One line per problem this entry would hit, so the maker can fix it before submitting. */
function findRefusals(dir: string, caps: DossierCaps): string[] {
  const problems: string[] = [];
  const count = (n: number): string => n.toLocaleString('en-US');

  const gameDir = join(dir, 'game');
  let game: { path: string; bytes: number }[] = [];
  try {
    const stack = [''];
    let entries = 0;
    while (stack.length > 0) {
      const rel = stack.pop()!;
      const base = rel === '' ? gameDir : join(gameDir, rel);
      for (const entry of readdirSync(base, { withFileTypes: true })) {
        const path = rel === '' ? entry.name : `${rel}/${entry.name}`;
        if (Buffer.byteLength(path) > caps.game_path_max_bytes) {
          problems.push(`dossier cap: game/${path} is a path of ${count(Buffer.byteLength(path))} bytes (max ${count(caps.game_path_max_bytes)})`);
        }
        entries += 1;
        const full = join(gameDir, path);
        const stat = lstatSync(full);
        if (stat.isDirectory()) stack.push(path);
        else if (stat.isFile()) game.push({ path, bytes: stat.size });
        else problems.push(`dossier: game/${path} is a symbolic link or special file (game/ holds plain files and directories only)`);
      }
    }
    if (entries > caps.game_max_files) problems.push(`dossier cap: game/ has ${count(entries)} files and directories (max ${count(caps.game_max_files)})`);
    const total = game.reduce((sum, file) => sum + file.bytes, 0);
    if (total > caps.game_max_bytes) problems.push(`dossier cap: game/'s files come to ${count(total)} bytes (max ${count(caps.game_max_bytes)})`);
  } catch {
    problems.push('dossier: game/ is missing or cannot be read (it is a directory of static files, its index.html at its root)');
    game = [];
  }
  const index = game.find((file) => file.path === 'index.html');
  if (index === undefined) problems.push('dossier: game/index.html is missing (the page a browser opens, at game/\'s root)');
  else if (index.bytes > INDEX_HTML_MAX_BYTES) problems.push(`dossier cap: game/index.html is ${count(index.bytes)} bytes (max ${count(INDEX_HTML_MAX_BYTES)})`);

  const shotsDir = join(dir, 'screenshots');
  try {
    const shots = readdirSync(shotsDir, { withFileTypes: true })
      .filter((entry) => entry.isFile() && !entry.name.startsWith('.'))
      .map((entry) => entry.name)
      .sort();
    const maxShots = Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
    const maxShotBytes = Math.min(caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
    if (shots.length === 0) problems.push('dossier: screenshots/ holds no image (the first by name is the cover)');
    if (shots.length > maxShots) problems.push(`dossier cap: screenshots/ has ${count(shots.length)} files (max ${count(maxShots)}): ${shots.join(', ')}`);
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const seenShots = new Set<string>();
    for (const name of shots) {
      const path = join(shotsDir, name);
      const lower = name.toLowerCase();
      if (seenShots.has(lower)) {
        problems.push(`dossier: screenshots/${name} duplicates another screenshot name ignoring case (names must differ even on case-insensitive filesystems)`);
      } else {
        seenShots.add(lower);
      }
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
        problems.push(`dossier: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
      }
      if (lstatSync(path).size > maxShotBytes) problems.push(`dossier cap: screenshots/${name} is ${count(lstatSync(path).size)} bytes (max ${count(maxShotBytes)})`);
      const head = Buffer.alloc(8);
      const fd = openSync(path, 'r');
      try {
        readSync(fd, head, 0, 8, 0);
      } finally {
        closeSync(fd);
      }
      if (!head.equals(png) && !(head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff)) {
        problems.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG (screenshots/ holds only the images)`);
      }
    }
  } catch {
    problems.push('dossier: screenshots/ is missing or not a directory (it holds your PNG or JPEG screenshots, the first by name the cover)');
  }
  return problems;
}

/** What main.ts prints on stderr when buildDossier refuses: every refusal it can find, then buildDossier's own words. */
function refusalReport(dir: string, caps: DossierCaps, err: Error): string {
  let found: string[] = [];
  try {
    found = findRefusals(dir, caps);
  } catch {
    // A file that went away mid-walk: buildDossier's own words below still name what it refused.
  }
  if (found.length === 0) return `main.ts: no dossier.json written: ${err.message}`;
  return [
    `main.ts: no dossier.json written: buildDossier refuses this entry (${found.length === 1 ? '1 reason' : `${found.length} reasons`}):`,
    ...found.map((line) => `  ${line}`),
    `(buildDossier stopped at the first it met: ${err.message})`,
  ].join('\n');
}
