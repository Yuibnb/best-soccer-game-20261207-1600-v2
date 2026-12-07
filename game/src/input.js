// Keyboard and mouse input for Kampung Kickoff. Held keys steer the controlled player in
// eight directions; one-shot presses (start, pause, kick) are queued as bit flags and taken
// once by the loop, so a press between two frames is never lost and never counted twice.
// The mouse aims: its position is read in pitch coordinates, and a click is a one-shot
// pass or shot toward the clicked point.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_KICK = 4;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const KICK = new Set(['Space']);
const CONFIRM = new Set(['Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const SPRINT = new Set(['ShiftLeft', 'ShiftRight']);

export function createInput(target, toField) {
  let up = false;
  let down = false;
  let left = false;
  let right = false;
  let sprint = false;
  let actions = 0;
  let click = null;
  let mouseX = 0;
  let mouseY = 0;

  window.addEventListener('keydown', (event) => {
    if (UP.has(event.code)) up = true;
    else if (DOWN.has(event.code)) down = true;
    else if (LEFT.has(event.code)) left = true;
    else if (RIGHT.has(event.code)) right = true;
    else if (SPRINT.has(event.code)) sprint = true;
    else if (KICK.has(event.code)) {
      if (!event.repeat) actions |= ACTION_KICK;
    } else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (UP.has(event.code)) up = false;
    else if (DOWN.has(event.code)) down = false;
    else if (LEFT.has(event.code)) left = false;
    else if (RIGHT.has(event.code)) right = false;
    else if (SPRINT.has(event.code)) sprint = false;
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    up = false;
    down = false;
    left = false;
    right = false;
    sprint = false;
  });
  target.addEventListener('pointermove', (event) => {
    const point = toField(event.clientX, event.clientY);
    mouseX = point.x;
    mouseY = point.y;
  });
  target.addEventListener('pointerdown', (event) => {
    const point = toField(event.clientX, event.clientY);
    mouseX = point.x;
    mouseY = point.y;
    click = { x: point.x, y: point.y };
    actions |= ACTION_CONFIRM;
  });

  return {
    /** The steering direction, each axis -1, 0 or 1. */
    move() {
      return { x: (right ? 1 : 0) - (left ? 1 : 0), y: (down ? 1 : 0) - (up ? 1 : 0) };
    },
    /** True while a sprint key is held. */
    sprinting() {
      return sprint;
    },
    /** The mouse position in pitch coordinates. */
    mouse() {
      return { x: mouseX, y: mouseY };
    },
    /** The clicked point in pitch coordinates, once; null when no click is waiting. */
    takeClick() {
      const taken = click;
      click = null;
      return taken;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
