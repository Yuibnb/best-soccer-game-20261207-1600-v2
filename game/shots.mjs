// Regenerates the three entry screenshots (shots/1-start.png, 2-play.png, 3-goal.png)
// as real renders of this game's code. Deterministic: the same seed (20261207) always
// gives byte-identical PNGs. No browser needed — it drives the game's own world, shots
// and renderer modules through a minimal DOM shim on @napi-rs/canvas.
//
// Usage (from the game/ folder that contains index.html and src/):
//   npm install @napi-rs/canvas dejavu-fonts-ttf
//   node shots.mjs
// Set SHOT_SRC to the src folder if shots.mjs lives elsewhere.

import { createCanvas, GlobalFonts } from '@napi-rs/canvas';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
GlobalFonts.registerFromPath(join(here, 'node_modules/dejavu-fonts-ttf/ttf/DejaVuSans.ttf'), 'DejaVu Sans');
GlobalFonts.registerFromPath(join(here, 'node_modules/dejavu-fonts-ttf/ttf/DejaVuSans-Bold.ttf'), 'DejaVu Sans Bold');

const OUT = join(here, 'shots');
mkdirSync(OUT, { recursive: true });

const canvas = createCanvas(1280, 720);
canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: 1280, height: 720, right: 1280, bottom: 720 });
const status = { textContent: '' };

globalThis.window = {
  devicePixelRatio: 1,
  innerWidth: 1280,
  innerHeight: 720,
  addEventListener() {},
  location: { search: '' },
  localStorage: { getItem: () => null, setItem() {} },
};
globalThis.document = {
  getElementById: (id) => (id === 'game' ? canvas : status),
  addEventListener() {},
  hidden: false,
};
globalThis.requestAnimationFrame = () => {};

const SRC = process.env.SHOT_SRC || join(here, 'src');
const { createRandom } = await import(`${SRC}/random.js`);
const { createWorld } = await import(`${SRC}/world.js`);
const { createRenderer } = await import(`${SRC}/render.js`);
const { stageShot } = await import(`${SRC}/shots.js`);

const renderer = createRenderer(canvas);
const names = { start: '1-start', play: '2-play', goal: '3-goal' };
for (const scene of ['start', 'play', 'goal']) {
  const world = createWorld(createRandom(20261207));
  const staged = stageShot(scene, world);
  renderer.draw(world.state, staged.screen, 0);
  renderer.draw(world.state, staged.screen, 0);
  const file = join(OUT, `${names[scene]}.png`);
  writeFileSync(file, canvas.toBuffer('image/png'));
  console.log(`${file} score=${world.state.scoreHome}-${world.state.scoreAway} phase=${world.state.phase}`);
}
