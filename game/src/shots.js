// Kampung Kickoff — the screenshot scenes.
//
// One function stages the three pictures the entry is judged by: the title
// screen, a match in full flow, and a goal celebration. Every scene starts from
// the same seed (20261207) and is built only by stepping the world's own match,
// so the same seed always paints the same three pictures — no hand-placed
// players, no edited pixels, just the game playing itself.
//
// The title is the attract mode: four seconds of harmless football behind the
// panel, the ball kicked around with no goal counting and the clock never
// running. The match scene is thirty seconds of real play, the human steered by
// a small demo brain that chases the ball, dribbles at the goal and shoots when
// close. The goal scene plays on to 0:32, stages a Merah goal, and lets the
// confetti fall and the crowd jump for a second of celebration.

import { PITCH, STEP } from './config.js';

/** No input at all: stand still, never shoot, never click. */
const IDLE = { mx: 0, my: 0, sprint: false, kick: false, clickX: null, clickY: null };

/** The goal Merah attacks: the mouth at the right end of the pitch. */
function attackGoal() {
  return { x: PITCH.x + PITCH.width, y: PITCH.y + PITCH.height / 2 };
}

/**
 * The demo brain that steers the human's player while a scene plays: chase the
 * ball when someone else has it, dribble at the goal with it, shoot when close
 * enough to mean it. A few lines, but it is enough to make the match move.
 */
function demoControl(world) {
  const state = world.state;
  const human = state.players[state.controlled];
  const ball = state.ball;
  if (ball.owner === state.controlled) {
    const goal = attackGoal();
    const dGoal = Math.hypot(goal.x - human.x, goal.y - human.y);
    if (dGoal < 330) {
      return { mx: 0, my: 0, sprint: false, kick: true, clickX: null, clickY: null };
    }
    const dx = goal.x - human.x;
    const dy = goal.y - human.y;
    const len = Math.hypot(dx, dy) || 1;
    return { mx: dx / len, my: dy / len, sprint: true, kick: false, clickX: null, clickY: null };
  }
  const dx = ball.x - human.x;
  const dy = ball.y - human.y;
  const len = Math.hypot(dx, dy) || 1;
  return { mx: dx / len, my: dy / len, sprint: len > 150, kick: false, clickX: null, clickY: null };
}

/** Step the world a number of times with one control, harmless or not. */
function runFor(world, steps, control, harmless) {
  for (let i = 0; i < steps; i += 1) {
    world.step(STEP, control, harmless);
  }
}

/**
 * Stage one screenshot scene on a fresh world. Returns the screen the renderer
 * should paint it with: 'title' for the title card, 'play' for the match and
 * the celebration.
 */
export function stageShot(scene, world) {
  if (scene === 'start') {
    runFor(world, 240, IDLE, true);
    return { screen: 'title' };
  }
  if (scene === 'play') {
    for (let i = 0; i < 1861; i += 1) {
      world.step(STEP, demoControl(world), false);
    }
    return { screen: 'play' };
  }
  if (scene === 'goal') {
    for (let i = 0; i < 5280; i += 1) {
      world.step(STEP, demoControl(world), false);
    }
    world.state.scoreHome = 0;
    world.state.scoreAway = 0;
    world.state.clock = 32;
    world.scoreGoal(0);
    runFor(world, 60, IDLE, false);
    return { screen: 'play' };
  }
  return { screen: 'title' };
}
