// The screenshot scenes behind ?shot=start|play|goal. Each one plays the real rules
// forward from a fresh world for a fixed number of steps, steered by a simple autopilot
// (chase the ball, dribble at the goal, shoot when close), so the frame is what a short
// game really looks like and the same seed always gives the same frame. The goal scene
// plays until a goal is scored; if the autopilot cannot score in time, a goal is staged
// so the celebration always shows.

import { GOAL, PITCH, STEP } from './config.js';
import { EVENT_GOAL_AWAY, EVENT_GOAL_HOME } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 4;
const PLAY_SECONDS = 32;
const GOAL_LIMIT_SECONDS = 90;
/** How close the autopilot gets to the goal before it shoots. */
const SHOOT_RANGE = 320;

/** The autopilot's control for one step: chase the ball, shoot when in range. */
function autopilot(state) {
  const human = state.players[state.controlled];
  const ball = state.ball;
  const goalX = PITCH.x + PITCH.width;
  const goalY = PITCH.y + PITCH.height / 2;
  const control = { mx: 0, my: 0, kick: false, sprint: false, clickX: null, clickY: null };
  const dx = ball.x - human.x;
  const dy = ball.y - human.y;
  const ballDistance = Math.sqrt(dx * dx + dy * dy);
  if (ball.owner === state.controlled) {
    // Dribble at the goal and shoot once the mouth is in range.
    const gx = goalX - human.x;
    const gy = goalY - human.y;
    const goalDistance = Math.sqrt(gx * gx + gy * gy);
    control.mx = gx / (goalDistance || 1);
    control.my = gy / (goalDistance || 1);
    control.sprint = goalDistance > 200;
    if (goalDistance < SHOOT_RANGE) control.kick = true;
    return control;
  }
  if (ballDistance > 30) {
    control.mx = dx / (ballDistance || 1);
    control.my = dy / (ballDistance || 1);
    control.sprint = ballDistance > 280;
  }
  return control;
}

/**
 * Set `world` to the named scene (start, play or goal; any other name is start) and return
 * the screen to draw over it.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'goal') {
    for (let index = 0; index < START_SECONDS / STEP; index += 1) {
      world.step(STEP, { mx: 0, my: 0, kick: false, sprint: false, clickX: null, clickY: null }, true);
    }
    return { screen: SCREEN_TITLE };
  }
  if (name === 'goal') {
    for (let index = 0; index < GOAL_LIMIT_SECONDS / STEP; index += 1) {
      const events = world.step(STEP, autopilot(world.state), false);
      if (events & (EVENT_GOAL_HOME | EVENT_GOAL_AWAY)) {
        return { screen: SCREEN_PLAY };
      }
      if (world.state.phase === 'fulltime') break;
    }
    // The autopilot could not score in time: stage a home goal so the celebration shows.
    world.scoreGoal(0);
    return { screen: SCREEN_PLAY };
  }
  for (let index = 0; index < PLAY_SECONDS / STEP; index += 1) {
    const events = world.step(STEP, autopilot(world.state), false);
    if (world.state.phase === 'fulltime') break;
    if (events & (EVENT_GOAL_HOME | EVENT_GOAL_AWAY)) {
      // Let the celebration run out, then keep playing so the shot shows live action.
      for (let wait = 0; wait < 3 / STEP && world.state.phase === 'goal'; wait += 1) {
        world.step(STEP, autopilot(world.state), false);
      }
    }
  }
  return { screen: world.state.phase === 'fulltime' ? SCREEN_OVER : SCREEN_PLAY };
}
