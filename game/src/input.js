// Kampung Kickoff — keyboard and mouse.
//
// One place owns every button the game listens to. WASD and the arrow keys steer
// the human's player, Space shoots, Shift sprints, P pauses, and a mouse click
// passes or shoots toward the clicked point on the pitch. The world never sees a
// key or a pixel — it only sees the control object this module hands it each
// frame, so the match and the keyboard stay strangers.
//
// A tap (Space, P, or a click) is a discrete event: it is reported once, then
// forgotten, so holding Space does not shoot every frame and a click does not
// keep passing forever. The directions and the sprint are levels, read fresh
// from the keys still held down.

/** Which keys move the player, and in which pitch direction. */
const MOVE_KEYS = {
  KeyW: [0, -1],
  ArrowUp: [0, -1],
  KeyS: [0, 1],
  ArrowDown: [0, 1],
  KeyA: [-1, 0],
  ArrowLeft: [-1, 0],
  KeyD: [1, 0],
  ArrowRight: [1, 0],
};

/** Make the input for a canvas: canvas for clicks, toField turns a pointer into pitch coordinates. */
export function createInput(canvas, toField) {
  const held = new Set();
  const tapped = new Set();
  let kickQueued = false;
  let clickQueued = null;

  function onKeyDown(event) {
    if (event.repeat) return;
    const code = event.code;
    held.add(code);
    if (code === 'Space') {
      kickQueued = true;
      tapped.add('Space');
    } else if (code === 'KeyP') {
      tapped.add('KeyP');
    }
    if (code === 'Space' || Object.prototype.hasOwnProperty.call(MOVE_KEYS, code)) {
      event.preventDefault();
    }
  }

  function onKeyUp(event) {
    held.delete(event.code);
  }

  function onPointerDown(event) {
    clickQueued = toField(event.clientX, event.clientY);
    tapped.add('Click');
  }

  function onBlur() {
    held.clear();
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('pointerdown', onPointerDown);

  /**
   * The control for one world step: mx/my is the move direction (unit length or
   * zero), sprint runs faster at the cost of stamina, kick shoots at the goal,
   * clickX/clickY passes or shoots toward the clicked point. The momentary kick
   * and click are consumed here, so they fire once.
   */
  function readControl() {
    let mx = 0;
    let my = 0;
    for (const code of held) {
      const dir = MOVE_KEYS[code];
      if (dir) {
        mx += dir[0];
        my += dir[1];
      }
    }
    const length = Math.hypot(mx, my);
    if (length > 1) {
      mx /= length;
      my /= length;
    }
    const sprint = held.has('ShiftLeft') || held.has('ShiftRight');
    const kick = kickQueued;
    const click = clickQueued;
    kickQueued = false;
    clickQueued = null;
    return {
      mx,
      my,
      sprint,
      kick,
      clickX: click ? click.x : null,
      clickY: click ? click.y : null,
    };
  }

  /** The discrete taps since the last poll — 'Space', 'KeyP', 'Click'. Clears on read. */
  function takeTapped() {
    const out = new Set(tapped);
    tapped.clear();
    return out;
  }

  return { readControl, takeTapped };
}
