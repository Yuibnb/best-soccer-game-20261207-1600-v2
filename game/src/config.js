// Kampung Kickoff: every tuning number and colour in one place. The pitch is a fixed
// 1280x720 logical area; the renderer scales it to the window, so no rule below depends
// on the screen size. The scoreboard is a panel over the top of the pitch.
export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second what the display's rate. */
export const STEP = 1 / 60;

/** A match lasts two minutes; the clock counts down and the match ends at zero. */
export const MATCH_SECONDS = 120;

/** The pitch rectangle, inset from the field edges so the crowd has room around it. */
export const PITCH = { x: 56, y: 92, width: 1168, height: 544 };

/** The goal mouth height and how deep the net sticks out past the line. */
export const GOAL = { mouth: 150, depth: 26 };

export const BALL = {
  radius: 11,
  /* How fast the ball slows on the grass, in px/s^2. */
  friction: 260,
  /* The fastest a dribbled ball moves, and the fastest a shot can leave a foot. */
  dribbleSpeed: 300,
  shotSpeed: 860,
  passSpeed: 520,
  /* A shot's lift: how high (in px) the ball climbs and how long the arc lasts. */
  lift: 34,
  liftTime: 0.55,
};

export const PLAYER = {
  radius: 14,
  /* Base running speed; sprinting is faster but drains stamina. */
  speed: 250,
  sprintSpeed: 335,
  /* Stamina (0-100): sprinting drains it, standing still refills it fastest. */
  staminaMax: 100,
  sprintDrain: 34,
  recoverIdle: 20,
  recoverJog: 9,
  /* Below this stamina a player is winded and runs slower. */
  windedAt: 30,
  windedSpeed: 145,
};

export const TEAM = {
  home: { name: 'MERAH', short: 'MER', color: '#e23b3b', dark: '#8f1d1d', trim: '#ffd9d9' },
  away: { name: 'BIRU', short: 'BIR', color: '#2f6fd0', dark: '#173f7d', trim: '#d4e6ff' },
};

/** Five a side: one keeper and four outfield players, in a 1-2-1 shape. */
export const FORMATION = [
  { role: 'GK', fx: 0.04, fy: 0.5 },
  { role: 'DF', fx: 0.24, fy: 0.28 },
  { role: 'DF', fx: 0.26, fy: 0.72 },
  { role: 'MF', fx: 0.5, fy: 0.32 },
  { role: 'FW', fx: 0.5, fy: 0.68 },
];

export const AI = {
  /** How close an outfield player gets before it can take the ball. */
  takeDistance: 26,
  /** How close a player must be to shoot at the goal. */
  shootDistance: 330,
  /** The keeper never stays further than this from its goal line. */
  keeperRange: 74,
  /** How often (per second) an AI carrier decides to pass instead of dribbling. */
  passChance: 0.3,
  /** A carrier may also launch a risky long shot from up to this far away. */
  longShotDistance: 460,
  longShotChance: 0.04,
  /** How long (seconds) a defender must stay on the carrier before the press wins the ball. */
  pressTime: 0.55,
};

export const CROWD = {
  rows: 2,
  /** Fans per row along the top and the bottom of the pitch. */
  perRow: 72,
  /** How high a fan jumps when its side scores, in px. */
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

/** The crowd's shirt colours, picked per fan from the seed. */
export const CROWD_COLORS = ['#e23b3b', '#2f6fd0', '#f2c94c', '#f8fafc', '#4fc3f7', '#ff8a5c', '#8b5cf6'];

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best (biggest winning margin) is kept between visits (this browser only). */
export const BEST_KEY = 'kampung-kickoff.best';
