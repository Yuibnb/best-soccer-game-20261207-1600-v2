// Kampung Kickoff — the game loop and the wiring.
//
// This is the file index.html loads. It ties the pieces together and nothing
// else: the world owns the match, the renderer owns the pixels, the input owns
// the buttons. This module creates them, runs the loop, and translates between
// them — screens, the clock, the best win, the words a screen reader hears.
//
// The loop runs on requestAnimationFrame but the match advances in fixed slices
// of STEP seconds, so the physics does not care how fast the display is. The
// title screen is a live backdrop: the same world, stepping harmlessly, the
// ball kicked around with no goal counting and the clock never running. A match
// is two minutes; at full time the biggest home win is remembered.
//
// Open ?shot=start, ?shot=play or ?shot=goal and the page paints that screenshot
// scene once instead of starting the loop, so a headless browser can capture it.

import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import {
  createWorld,
  EVENT_FULLTIME,
  EVENT_GOAL_AWAY,
  EVENT_GOAL_HOME,
  EVENT_SAVE,
} from './world.js';
import {
  createRenderer,
  SCREEN_OVER,
  SCREEN_PAUSED,
  SCREEN_PLAY,
  SCREEN_TITLE,
} from './render.js';
import { createInput } from './input.js';
import { stageShot } from './shots.js';

/** The one seed every match starts from, so a fresh page always opens the same way. */
const SEED = 20261207;

const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');
const renderer = createRenderer(canvas);
const input = createInput(canvas, renderer.toField);
const world = createWorld(createRandom(SEED));

/** The biggest home winning margin, remembered across visits. */
let best = 0;
try {
  best = Number(window.localStorage.getItem(BEST_KEY)) || 0;
} catch {
  best = 0;
}

let screen = SCREEN_TITLE;

/** The one line a screen reader announces: the screen, the score, the clock. */
function describeScreen() {
  const state = world.state;
  const clock = `${Math.floor(Math.max(0, Math.ceil(state.clock)) / 60)}:${String(Math.max(0, Math.ceil(state.clock)) % 60).padStart(2, '0')}`;
  if (screen === SCREEN_TITLE) return 'Kampung Kickoff. Press Space or click to kick off.';
  if (screen === SCREEN_PAUSED) return `Paused. Merah ${state.scoreHome}, Biru ${state.scoreAway}.`;
  if (screen === SCREEN_OVER) return `Full time. Merah ${state.scoreHome}, Biru ${state.scoreAway}. Press Space or click to play again.`;
  return `Merah ${state.scoreHome}, Biru ${state.scoreAway}, ${clock} left.`;
}

function announce(text) {
  statusEl.textContent = text;
}

/** A screenshot scene from the address bar: stage it, paint it once, and stop. */
const shot = new URLSearchParams(window.location.search).get('shot');
if (shot === 'start' || shot === 'play' || shot === 'goal') {
  const staged = stageShot(shot, world);
  screen = staged.screen;
  renderer.draw(world.state, screen, best);
  announce(describeScreen());
} else {
  let last = 0;
  let accumulator = 0;

  function frame(now) {
    requestAnimationFrame(frame);
    if (document.hidden) {
      last = now;
      return;
    }
    const dt = Math.min(0.1, (now - last) / 1000 || 0);
    last = now;
    accumulator += dt;

    const tapped = input.takeTapped();
    if (screen === SCREEN_TITLE && (tapped.has('Space') || tapped.has('Click'))) {
      screen = SCREEN_PLAY;
      announce('Kick off! Merah versus Biru.');
    } else if (screen === SCREEN_OVER && (tapped.has('Space') || tapped.has('Click'))) {
      world.reset();
      screen = SCREEN_PLAY;
      announce('Kick off! Merah versus Biru.');
    } else if (screen === SCREEN_PLAY && tapped.has('KeyP')) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (screen === SCREEN_PAUSED && tapped.has('KeyP')) {
      screen = SCREEN_PLAY;
      announce('Back to the match.');
    }

    if (screen === SCREEN_PLAY) {
      while (accumulator >= STEP) {
        accumulator -= STEP;
        const events = world.step(STEP, input.readControl(), false);
        if (events & EVENT_GOAL_HOME) announce('Goal! Merah scores!');
        else if (events & EVENT_GOAL_AWAY) announce('Goal! Biru scores!');
        else if (events & EVENT_SAVE) announce('Saved by the keeper!');
        if (events & EVENT_FULLTIME) {
          screen = SCREEN_OVER;
          const margin = world.state.scoreHome - world.state.scoreAway;
          if (margin > best) {
            best = margin;
            try {
              window.localStorage.setItem(BEST_KEY, String(best));
            } catch {
              // A browser that refuses storage still plays the match.
            }
          }
          announce(describeScreen());
        }
      }
    } else if (screen === SCREEN_TITLE) {
      while (accumulator >= STEP) {
        accumulator -= STEP;
        world.step(STEP, input.readControl(), true);
      }
    }

    renderer.draw(world.state, screen, best);
    if (screen === SCREEN_PLAY) announce(describeScreen());
  }

  announce(describeScreen());
  requestAnimationFrame(frame);
}
