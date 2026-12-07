// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between four screens: title, play, paused and full time.
//
// ?seed=N fixes the match's random seed. ?shot=start|play|goal (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets window.__shotReady for a
// screenshot. A shot without a seed uses a fixed one, so its frame is always the same.

import { BEST_KEY, MATCH_SECONDS, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_FULLTIME, EVENT_GOAL_AWAY, EVENT_GOAL_HOME, EVENT_SAVE } from './world.js';
import { ACTION_CONFIRM, ACTION_KICK, ACTION_PAUSE, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;
/** The seed a screenshot scene uses when none is given, so its frame is always the same. */
const SHOT_SEED = 20261207;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam)
  ? seedParam
  : shot
    ? SHOT_SEED
    : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, 0);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas, (x, y) => renderer.toField(x, y));
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes and each goal.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Two minutes, most goals wins.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    const margin = world.state.scoreHome - world.state.scoreAway;
    if (margin > best) {
      best = margin;
      saveBest(best);
    }
    const result = world.state.scoreHome > world.state.scoreAway
      ? 'Merah wins'
      : world.state.scoreAway > world.state.scoreHome
        ? 'Biru wins'
        : 'A draw';
    announce(`Full time. Merah ${world.state.scoreHome}, Biru ${world.state.scoreAway}. ${result}.`);
  }

  function handleActions(actions) {
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function step(actions, click, firstStep) {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, { mx: 0, my: 0, kick: false, sprint: false, clickX: null, clickY: null }, true);
      return;
    }
    const move = input.move();
    const events = world.step(STEP, {
      mx: move.x,
      my: move.y,
      // A kick or a click is a one-shot: it steers only the first step of this frame.
      kick: firstStep && Boolean(actions & ACTION_KICK),
      sprint: input.sprinting(),
      clickX: firstStep && click !== null ? click.x : null,
      clickY: firstStep && click !== null ? click.y : null,
    }, false);
    if (events & EVENT_FULLTIME) endGame();
    else if (events & (EVENT_GOAL_HOME | EVENT_GOAL_AWAY)) {
      const team = events & EVENT_GOAL_HOME ? 'Merah' : 'Biru';
      announce(`Goal! ${team} scores. Merah ${world.state.scoreHome}, Biru ${world.state.scoreAway}.`);
    } else if (events & EVENT_SAVE) {
      announce('Saved by the keeper!');
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    // Read the one-shot presses and the click once per frame; they steer only the
    // first fixed step, so a press is never lost and never counted twice.
    const actions = input.takeActions();
    const click = input.takeClick();
    handleActions(actions);
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      let firstStep = true;
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step(actions, click, firstStep);
        firstStep = false;
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best);
  }

  // Leaving the tab pauses a running game rather than letting the clock run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Kampung Kickoff. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
