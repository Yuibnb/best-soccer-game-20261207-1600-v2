// Kampung Kickoff — one home for every number that tunes the match.
//
// The game is played on a fixed 1280x720 logical pitch. The renderer scales that
// rectangle to whatever window it is given, so none of the numbers below knows or
// cares about the screen size. Everything that decides how the match feels — the
// size of the pitch, how fast players run, how quickly stamina comes back, how the
// AI behaves, and every colour on the screen — lives in this file and nowhere else.
// Changing a value here changes the game everywhere, consistently.

/** The whole logical field, in pixels. */
export const FIELD = { width: 1280, height: 720 };

/**
 * The simulation advances in fixed slices of this many seconds. Sixty slices a
 * second keeps the physics smooth no matter how fast or slow the display is.
 */
export const STEP = 1 / 60;

/** A match runs for two minutes, then the whistle blows at zero. */
export const MATCH_SECONDS = 120;

/**
 * The playable rectangle. It sits inside the field with room around it for the
 * crowd to stand and watch from the top and bottom edges.
 */
export const PITCH = { x: 56, y: 92, width: 1168, height: 544 };

/** How tall the goal mouth is, and how far the net pokes out behind the line. */
export const GOAL = { mouth: 150, depth: 26 };

export const BALL = {
  /** The ball's radius on the pitch, in pixels. */
  radius: 12,
  /** How quickly the ball slows down while rolling on the grass, in px/s^2. */
  friction: 260,
  /** Top speed of a ball being dribbled at a player's feet. */
  dribbleSpeed: 300,
  /** Top speed of a shot leaving a player's boot. */
  shotSpeed: 860,
  /** Speed of a pass along the ground. */
  passSpeed: 520,
  /** How high a shot climbs (px) and how long its arc in the air lasts (s). */
  lift: 34,
  liftTime: 0.55,
};

export const PLAYER = {
  /** The radius of a player's drawn body, in pixels. */
  radius: 14,
  /** Running speed at a normal jog. */
  speed: 250,
  /** Running speed while sprinting. */
  sprintSpeed: 335,
  /** Stamina runs from 0 to this maximum. */
  staminaMax: 100,
  /** Stamina lost per second of sprinting. */
  sprintDrain: 34,
  /** Stamina regained per second while standing still. */
  recoverIdle: 20,
  /** Stamina regained per second while jogging without sprinting. */
  recoverJog: 9,
  /** At or below this stamina a player is winded and slows down. */
  windedAt: 30,
  /** The slower running speed of a winded player. */
  windedSpeed: 145,
};

/** The two sides: Merah attacks to the right, Biru to the left. */
export const TEAM = {
  home: { name: 'MERAH', short: 'MER', color: '#e23b3b', dark: '#8f1d1d', trim: '#ffd9d9' },
  away: { name: 'BIRU', short: 'BIR', color: '#2f6fd0', dark: '#173f7d', trim: '#d4e6ff' },
};

/**
 * Five players a side in a 1-2-1 shape: a keeper, two defenders, a midfielder and
 * a forward. `fx`/`fy` are fractions of the pitch from the team's own goal, so the
 * away side mirrors the same shape.
 */
export const FORMATION = [
  { role: 'GK', fx: 0.04, fy: 0.5 },
  { role: 'DF', fx: 0.24, fy: 0.28 },
  { role: 'DF', fx: 0.26, fy: 0.72 },
  { role: 'MF', fx: 0.5, fy: 0.32 },
  { role: 'FW', fx: 0.5, fy: 0.68 },
];

export const AI = {
  /** How close an outfield player must get to the ball to win it. */
  takeDistance: 26,
  /** A carrier this close to the goal will shoot rather than dribble on. */
  shootDistance: 330,
  /** The keeper never wanders further than this from its own goal line. */
  keeperRange: 74,
  /** Chance per second that a carrier with the ball picks a pass over a dribble. */
  passChance: 0.3,
  /** A carrier may try a hopeful long shot from as far as this. */
  longShotDistance: 460,
  /** Chance that a carrier in long-shot range actually takes the shot. */
  longShotChance: 0.07,
  /** Seconds a defender must stay glued to the carrier before the press wins the ball. */
  pressTime: 0.55,
};

export const CROWD = {
  /** Rows of fans along the top and the bottom of the pitch. */
  rows: 2,
  /** Fans standing in each row. */
  perRow: 72,
  /** How high, in pixels, a fan jumps when their side scores a goal. */
  jump: 18,
};

export const PALETTE = {
  backdrop: '#101a12',
  grassA: '#3d9b4f',
  grassB: '#358a45',
  line: 'rgba(255,255,255,0.92)',
  lineFaint: 'rgba(255,255,255,0.35)',
  net: 'rgba(255,255,255,0.75)',
  post: '#f4f8fc',
  ball: '#f8fafc',
  ballMark: '#1c2430',
  shadow: 'rgba(0,0,0,0.35)',
  panel: 'rgba(12,18,14,0.88)',
  panelEdge: 'rgba(255,255,255,0.16)',
  text: '#f2f5f2',
  muted: '#a8b0ab',
  gold: '#f2c94c',
  goal: '#ffd23f',
  confetti: ['#f2c94c', '#e23b3b', '#2f6fd0', '#f8fafc', '#4fc3f7'],
};

/** Shirt colours for the crowd, one picked per fan from the match seed. */
export const CROWD_COLORS = ['#e23b3b', '#2f6fd0', '#f2c94c', '#f8fafc', '#4fc3f7', '#ff8a5c', '#8b5cf6'];

/** The single font family used for every piece of text on the canvas. */
export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Local-storage key where the biggest winning margin is remembered. */
export const BEST_KEY = 'kampung-kickoff.best';
