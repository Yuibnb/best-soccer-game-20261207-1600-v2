// Kampung Kickoff — the match itself, with no drawing and no browser in it.
//
// This module owns the two teams, the ball, and everything that happens on the
// pitch: passing, pressing, shooting, stamina, goals, the clock, and the crowd's
// excitement. One fixed step at a time, step() moves the match forward and reports
// what happened as bit flags, so whoever calls it can react — a goal banner, a
// sound, a screen change — without this module knowing about screens or sound.
//
// The ball bounces off the pitch walls except through a goal mouth, so play never
// stops for a throw-in. A match lasts two minutes, then it is full time. Nothing
// in here allocates once createWorld has returned; every object the match needs is
// created up front and reused.

import { AI, BALL, CROWD, CROWD_COLORS, FIELD, FORMATION, GOAL, MATCH_SECONDS, PALETTE, PITCH, PLAYER, STEP, TEAM } from './config.js';
import { pick } from './random.js';

/** Bit flags step() returns so the caller knows what just happened. */
export const EVENT_GOAL_HOME = 1;
export const EVENT_GOAL_AWAY = 2;
export const EVENT_FULLTIME = 4;
export const EVENT_SAVE = 8;

/** The two sides, as the team index stored on each player. */
const SIDE_HOME = 0;
const SIDE_AWAY = 1;
/** Seconds of stillness after kickoff before play starts, and of celebration after a goal. */
const KICKOFF_PAUSE = 1.0;
const CELEBRATION_PAUSE = 2.6;
/** A ball moving this fast or faster cannot be trapped; it bounces off a field player. */
const FAST_BALL_SPEED = 600;
/** A ball higher than this flies over everyone's head and cannot be taken. */
const UNREACHABLE_HEIGHT = 18;

/** Keep a number inside a range. */
function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

/** Straight-line distance between two points on the pitch. */
function distanceBetween(x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  return Math.sqrt(dx * dx + dy * dy);
}

export function createWorld(random) {
  // ---- the cast: ten players, one ball, confetti, and the crowd ----

  const players = [];
  for (let side = 0; side < 2; side += 1) {
    for (let slotIndex = 0; slotIndex < FORMATION.length; slotIndex += 1) {
      const slot = FORMATION[slotIndex];
      // The away side mirrors the same shape from the opposite goal.
      const fx = side === SIDE_HOME ? slot.fx : 1 - slot.fx;
      players.push({
        team: side,
        role: slot.role,
        number: slotIndex + 1,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        faceX: side === SIDE_HOME ? 1 : -1,
        faceY: 0,
        stamina: PLAYER.staminaMax,
        homeX: PITCH.x + fx * PITCH.width,
        homeY: PITCH.y + slot.fy * PITCH.height,
        controlled: false,
        switchAt: 0,
      });
    }
  }

  const ball = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, owner: -1 };

  // Ninety pieces of confetti, all asleep until a goal wakes them.
  const confetti = [];
  for (let index = 0; index < 90; index += 1) {
    confetti.push({ active: false, x: 0, y: 0, vy: 0, drift: 0, size: 0, color: '#fff', spin: 0 });
  }

  // The crowd stands in rows above and below the pitch. Each fan's shirt colour
  // and sway phase come from the seeded random, so the same seed draws the same crowd.
  const crowd = [];
  for (let row = 0; row < CROWD.rows; row += 1) {
    for (let index = 0; index < CROWD.perRow; index += 1) {
      crowd.push({
        x: PITCH.x + ((index + 0.5) / CROWD.perRow) * PITCH.width,
        top: row === 0,
        color: pick(random, CROWD_COLORS),
        phase: random() * Math.PI * 2,
      });
    }
  }

  const state = {
    players,
    ball,
    confetti,
    crowd,
    scoreHome: 0,
    scoreAway: 0,
    clock: MATCH_SECONDS,
    phase: 'kickoff',
    phaseTimer: KICKOFF_PAUSE,
    goalTeam: -1,
    crowdExcite: 0,
    elapsed: 0,
    controlled: 0,
    /** How long a defender has stayed glued to the ball carrier. */
    pressure: 0,
    /** Match time when the current carrier took the ball. */
    ownerSince: 0,
    /** Match time of the last kick, so the renderer can flash a kick ring. */
    lastKickAt: -10,
  };

  // ---- goal geometry ----

  /** The height of the middle of the goal mouth. */
  function goalMiddleY() {
    return PITCH.y + PITCH.height / 2;
  }

  function mouthTopY() {
    return goalMiddleY() - GOAL.mouth / 2;
  }

  function mouthBottomY() {
    return goalMiddleY() + GOAL.mouth / 2;
  }

  // ---- kickoff and reset ----

  /** Put every player on its formation spot and the ball on the centre spot. */
  function lineUpForKickoff() {
    for (const footballer of players) {
      footballer.controlled = false;
      footballer.x = footballer.homeX;
      footballer.y = footballer.homeY;
      footballer.vx = 0;
      footballer.vy = 0;
      footballer.faceX = footballer.team === SIDE_HOME ? 1 : -1;
      footballer.faceY = 0;
      footballer.stamina = PLAYER.staminaMax;
    }
    ball.x = PITCH.x + PITCH.width / 2;
    ball.y = goalMiddleY();
    ball.z = 0;
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;
    ball.owner = -1;
    // The human starts in charge of the home forward.
    state.controlled = players.findIndex((p) => p.team === SIDE_HOME && p.role === 'FW');
    players[state.controlled].controlled = true;
  }

  /** Start a fresh match: scores, clock and crowd back to zero, then kickoff. */
  function reset() {
    state.scoreHome = 0;
    state.scoreAway = 0;
    state.clock = MATCH_SECONDS;
    state.phase = 'kickoff';
    state.phaseTimer = KICKOFF_PAUSE;
    state.goalTeam = -1;
    state.crowdExcite = 0;
    state.elapsed = 0;
    for (const piece of confetti) piece.active = false;
    lineUpForKickoff();
  }

  // ---- goals and kicks ----

  /** Wake all the confetti over the goal that was just scored in. */
  function launchConfetti(scoringSide) {
    const atGoal = scoringSide === SIDE_HOME ? PITCH.x + PITCH.width : PITCH.x;
    for (const piece of confetti) {
      piece.active = true;
      piece.x = atGoal + (random() - 0.5) * 120;
      piece.y = goalMiddleY() + (random() - 0.5) * 200;
      piece.vy = 60 + random() * 140;
      piece.drift = (random() - 0.5) * 60;
      piece.size = 4 + random() * 5;
      piece.color = pick(random, PALETTE.confetti);
      piece.spin = random() * Math.PI * 2;
    }
  }

  /** Record a goal: the score, the celebration, the jumping crowd, then kickoff. */
  function scoreGoal(scoringSide) {
    if (scoringSide === SIDE_HOME) state.scoreHome += 1;
    else state.scoreAway += 1;
    state.goalTeam = scoringSide;
    state.phase = 'goal';
    state.phaseTimer = CELEBRATION_PAUSE;
    state.crowdExcite = 1;
    launchConfetti(scoringSide);
    ball.owner = -1;
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;
    ball.z = 0;
  }

  /** Send the ball flying from a player's foot toward a target point. */
  function strikeBall(from, targetX, targetY, speed, lift) {
    state.lastKickAt = state.elapsed;
    const dx = targetX - from.x;
    const dy = targetY - from.y;
    const length = Math.sqrt(dx * dx + dy * dy) || 1;
    ball.owner = -1;
    ball.vx = (dx / length) * speed;
    ball.vy = (dy / length) * speed;
    if (lift) {
      ball.z = 1;
      ball.vz = (2 * BALL.lift) / BALL.liftTime;
    } else {
      ball.z = 0;
      ball.vz = 0;
    }
  }

  /** The centre of the goal a side attacks. */
  function attackGoal(side) {
    return side === SIDE_HOME
      ? { x: PITCH.x + PITCH.width, y: goalMiddleY() }
      : { x: PITCH.x, y: goalMiddleY() };
  }

  /**
   * The height to aim a shot at: the corner of the mouth farthest from the keeper
   * guarding it, with a little wobble so not every shot lands in the same spot.
   */
  function farCornerHeight(side) {
    const keeper = players.find((p) => p.team !== side && p.role === 'GK');
    const top = mouthTopY() + 14;
    const bottom = mouthBottomY() - 14;
    const far = Math.abs(keeper.y - top) > Math.abs(keeper.y - bottom) ? top : bottom;
    return clamp(far + (random() - 0.5) * 44, mouthTopY() + 10, mouthBottomY() - 10);
  }

  // ---- finding team-mates and the ball ----

  /** The closest team-mate of a player, ignoring one player if asked. */
  function closestTeammate(footballer, exclude) {
    let best = null;
    let bestDistance = Infinity;
    for (const other of players) {
      if (other.team !== footballer.team || other === footballer || other === exclude) continue;
      const d = distanceBetween(footballer.x, footballer.y, other.x, other.y);
      if (d < bestDistance) {
        bestDistance = d;
        best = other;
      }
    }
    return best;
  }

  /**
   * The team-mate most advanced toward the opponent's goal within reach — the
   * target of a quick one-two pass. Advancing counts more than being close.
   */
  function furthestForwardTeammate(footballer, maxDist) {
    const goalX = attackGoal(footballer.team).x;
    const dir = footballer.team === SIDE_HOME ? 1 : -1;
    let best = null;
    let bestScore = -Infinity;
    for (const other of players) {
      if (other.team !== footballer.team || other === footballer) continue;
      const d = distanceBetween(footballer.x, footballer.y, other.x, other.y);
      if (d > maxDist) continue;
      const progress = (other.x - footballer.x) * dir - d * 0.3;
      if (progress > bestScore) {
        bestScore = progress;
        best = other;
      }
    }
    return best;
  }

  /** True when an opponent is right on a carrier's shoulder. */
  function hasDefenderClose(footballer) {
    for (const other of players) {
      if (other.team === footballer.team) continue;
      if (distanceBetween(other.x, other.y, footballer.x, footballer.y) < 36) return true;
    }
    return false;
  }

  /** The player of a side nearest the ball (either side when side is -1). */
  function closestPlayerToBall(side) {
    let best = null;
    let bestDistance = Infinity;
    for (const footballer of players) {
      if (side !== -1 && footballer.team !== side) continue;
      const d = distanceBetween(footballer.x, footballer.y, ball.x, ball.y);
      if (d < bestDistance) {
        bestDistance = d;
        best = footballer;
      }
    }
    return best;
  }

  /**
   * The home player the human steers: whoever has the ball, otherwise the nearest
   * to it. Control only changes hands when the new player is clearly closer, so the
   * marker does not flicker between two players chasing the same ball.
   */
  function chooseControlled() {
    if (ball.owner >= 0 && players[ball.owner].team === SIDE_HOME) {
      return ball.owner;
    }
    const current = players[state.controlled];
    const nearest = closestPlayerToBall(SIDE_HOME);
    if (nearest === current) return state.controlled;
    const dCurrent = distanceBetween(current.x, current.y, ball.x, ball.y);
    const dNearest = distanceBetween(nearest.x, nearest.y, ball.x, ball.y);
    if (dNearest + 60 < dCurrent || current.role === 'GK') return players.indexOf(nearest);
    return state.controlled;
  }

  // ---- moving players ----

  /**
   * Run a player in a direction for one step, at a speed that depends on stamina
   * and on whether the ball is at their feet. Sprinting drains stamina; jogging
   * refills it slowly and standing still refills it fastest.
   */
  function moveFootballer(footballer, dx, dy, sprint, dt, speedMul = 1) {
    const length = Math.sqrt(dx * dx + dy * dy);
    let speed = PLAYER.speed * speedMul;
    if (footballer.stamina <= PLAYER.windedAt) speed = PLAYER.windedSpeed * speedMul;
    else if (sprint && footballer.stamina > 0) speed = PLAYER.sprintSpeed * speedMul;
    // Dribbling slows a player down: the ball is at their feet, not in their hands.
    if (ball.owner === players.indexOf(footballer)) speed *= 0.85;
    if (length > 0) {
      footballer.vx = (dx / length) * speed;
      footballer.vy = (dy / length) * speed;
      footballer.faceX = dx / length;
      footballer.faceY = dy / length;
    } else {
      footballer.vx = 0;
      footballer.vy = 0;
    }
    footballer.x = clamp(footballer.x + footballer.vx * dt, PITCH.x + PLAYER.radius, PITCH.x + PITCH.width - PLAYER.radius);
    footballer.y = clamp(footballer.y + footballer.vy * dt, PITCH.y + PLAYER.radius, PITCH.y + PITCH.height - PLAYER.radius);
    if (sprint && length > 0 && footballer.stamina > 0) {
      footballer.stamina = Math.max(0, footballer.stamina - PLAYER.sprintDrain * dt);
    } else if (length > 0) {
      footballer.stamina = Math.min(PLAYER.staminaMax, footballer.stamina + PLAYER.recoverJog * dt);
    } else {
      footballer.stamina = Math.min(PLAYER.staminaMax, footballer.stamina + PLAYER.recoverIdle * dt);
    }
  }

  /**
   * Where an AI player wants to be: its formation anchor, pulled toward the ball.
   * The keeper is special — it holds the middle of its mouth and never shadows the
   * carrier, or every shot would fly straight at it. It dives only at a real shot.
   */
  function holdingSpot(footballer) {
    const pull = footballer.role === 'GK' ? 0.12 : 0.45;
    const x = footballer.homeX + (ball.x - footballer.homeX) * pull;
    const y = footballer.homeY + (ball.y - footballer.homeY) * pull;
    if (footballer.role === 'GK') {
      const gx = footballer.team === SIDE_HOME ? PITCH.x + 26 : PITCH.x + PITCH.width - 26;
      return { x: gx, y: goalMiddleY() };
    }
    return { x: clamp(x, PITCH.x + 20, PITCH.x + PITCH.width - 20), y: clamp(y, PITCH.y + 20, PITCH.y + PITCH.height - 20) };
  }

  /** Steer one AI player for a step: keeper, carrier, presser, cover, or shape. */
  function aiMove(footballer, dt) {
    // The keeper holds its line and shuffles with the ball. It only rushes out
    // when the ball is loose right in front of its goal, and dives at a real shot.
    if (footballer.role === 'GK') {
      const anchor = holdingSpot(footballer);
      // Rush out only for a loose, slow ball in front of the goal. A fast shot is
      // not chased: the keeper stays on its line and dives at it instead.
      const ballSpeed = Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy);
      const ballNear = ball.owner === -1 && ballSpeed < 300 && distanceBetween(footballer.x, footballer.y, ball.x, ball.y) < 120;
      if (ballNear) return moveFootballer(footballer, ball.x - footballer.x, ball.y - footballer.y, false, dt);
      // A shot on this keeper's goal: dive for where the ball will cross the line.
      // The ball is faster than any keeper, and the dive is slower than a sprint,
      // so a corner shot still beats it while a central one is saved.
      const goalX = footballer.team === SIDE_HOME ? PITCH.x : PITCH.x + PITCH.width;
      const towardGoal = footballer.team === SIDE_HOME ? ball.vx < -350 : ball.vx > 350;
      if (ball.owner === -1 && towardGoal) {
        const time = (goalX - ball.x) / ball.vx;
        if (time > 0 && time < 0.8) {
          const crossY = clamp(ball.y + ball.vy * time, mouthTopY() + 8, mouthBottomY() - 8);
          return moveFootballer(footballer, anchor.x - footballer.x, crossY - footballer.y, false, dt, 0.35);
        }
      }
      return moveFootballer(footballer, anchor.x - footballer.x, anchor.y - footballer.y, false, dt);
    }
    // The ball carrier dribbles at the opponent's goal; everyone else presses or holds shape.
    if (ball.owner === players.indexOf(footballer)) {
      const target = attackGoal(footballer.team);
      // Drift a little toward the open side so the run is not a straight line.
      const openY = ball.y < goalMiddleY() ? mouthBottomY() : mouthTopY();
      const dx = target.x - footballer.x;
      const dy = (target.y + (openY - target.y) * 0.3) - footballer.y;
      return moveFootballer(footballer, dx, dy, true, dt);
    }
    // The outfield player nearest the ball on each side presses it; the rest hold shape.
    const nearest = closestPlayerToBall(footballer.team);
    if (nearest === footballer && ball.owner !== players.indexOf(footballer)) {
      const d = distanceBetween(footballer.x, footballer.y, ball.x, ball.y);
      if (d > AI.takeDistance) {
        // Sprint all the way in: a press that eases off early never catches a carrier.
        return moveFootballer(footballer, ball.x - footballer.x, ball.y - footballer.y, d > 30, dt);
      }
      return moveFootballer(footballer, 0, 0, false, dt);
    }
    // The second-nearest defender does not dive in: when the ball is deep in its own
    // half it drops to cover the lane between the ball and its goal, so the presser
    // cannot be passed around for free.
    if (ball.owner >= 0 && players[ball.owner].team !== footballer.team) {
      const danger = footballer.team === 0 ? ball.x < PITCH.x + PITCH.width * 0.38 : ball.x > PITCH.x + PITCH.width * 0.62;
      const mates = players
        .filter((q) => q.team === footballer.team)
        .sort((a, b) => distanceBetween(a.x, a.y, ball.x, ball.y) - distanceBetween(b.x, b.y, ball.x, ball.y));
      if (danger && mates[1] === footballer) {
        const coverX = ball.x + (attackGoal(footballer.team).x - ball.x) * 0.6;
        const coverY = ball.y + (goalMiddleY() - ball.y) * 0.6;
        return moveFootballer(footballer, coverX - footballer.x, coverY - footballer.y, false, dt);
      }
    }
    const anchor = holdingSpot(footballer);
    return moveFootballer(footballer, anchor.x - footballer.x, anchor.y - footballer.y, false, dt);
  }

  // ---- kicking, taking, and saving ----

  /** Decide what an AI carrier does with the ball: shoot, risk a long shot, or pass. */
  function aiKick(footballer) {
    // Hold the ball a beat before deciding: a carrier that passes the instant it
    // receives can never be pressed, and pressing is how possession changes hands.
    if (state.elapsed - state.ownerSince < 0.6) return;
    const target = attackGoal(footballer.team);
    const dGoal = distanceBetween(footballer.x, footballer.y, target.x, target.y);
    // Shoot when close to the goal; from a bit further out, risk a long shot now and then.
    if (dGoal < AI.shootDistance) {
      strikeBall(footballer, target.x, farCornerHeight(footballer.team), BALL.shotSpeed, true);
      return;
    }
    if (dGoal < AI.longShotDistance && random() < AI.longShotChance) {
      // A long-range effort: a bit slower, so the keeper can reach it, but it can surprise.
      strikeBall(footballer, target.x, farCornerHeight(footballer.team), BALL.shotSpeed * 0.9, true);
      return;
    }
    // Under pressure, play the one-two: pass quickly to the most advanced mate ahead.
    const mate = hasDefenderClose(footballer) ? furthestForwardTeammate(footballer, 460) : closestTeammate(footballer, null);
    const dMate = mate ? distanceBetween(footballer.x, footballer.y, mate.x, mate.y) : Infinity;
    const chance = hasDefenderClose(footballer) ? 0.85 : AI.passChance;
    if (mate && dMate < 460 && random() < chance) {
      // Passes are not perfect: a little error, so a pass can go astray and become
      // a loose ball either side can win.
      strikeBall(footballer, mate.x + (random() - 0.5) * 100, mate.y + (random() - 0.5) * 100, BALL.passSpeed, false);
    }
  }

  /**
   * Let a player take a loose ball — or deal with a fast one. A slow ball is
   * trapped and owned. A hard shot deflects off a field player, but the keeper
   * smothers it: that counts as a save.
   */
  function takeBall(footballer) {
    const speed = Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy);
    if (ball.z > UNREACHABLE_HEIGHT) return;
    // The keeper catches loose balls from afar, but smothers a hard shot only when close:
    // otherwise every shot would be saved.
    const reach = footballer.role === 'GK' && speed < FAST_BALL_SPEED ? AI.keeperRange : AI.takeDistance + (footballer.role === 'GK' ? 4 : 0);
    if (distanceBetween(footballer.x, footballer.y, ball.x, ball.y) > reach) return;
    if (speed >= FAST_BALL_SPEED) {
      if (footballer.role === 'GK') {
        ball.owner = players.indexOf(footballer);
        state.ownerSince = state.elapsed;
        ball.vx = 0;
        ball.vy = 0;
        ball.vz = 0;
        ball.z = 0;
        state.saveTeam = footballer.team;
      } else {
        const dx = ball.x - footballer.x;
        const dy = ball.y - footballer.y;
        const length = Math.sqrt(dx * dx + dy * dy) || 1;
        ball.vx = (dx / length) * speed * 0.35;
        ball.vy = (dy / length) * speed * 0.35;
      }
      return;
    }
    ball.owner = players.indexOf(footballer);
    state.ownerSince = state.elapsed;
    state.pressure = 0;
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;
    ball.z = 0;
  }

  /**
   * A keeper saves a ball crossing the line: a near-ground ball within its reach,
   * or any ball right at it.
   */
  function keeperSave(defendingSide) {
    const gk = players.find((p) => p.team === defendingSide && p.role === 'GK');
    if (!gk) return false;
    const lineX = defendingSide === SIDE_HOME ? PITCH.x : PITCH.x + PITCH.width;
    const d = distanceBetween(gk.x, gk.y, lineX, ball.y);
    if (ball.z < 8 && d < AI.keeperRange) return true;
    if (ball.z < 22 && d < 26) return true;
    return false;
  }

  /**
   * Move the ball for one step and say what happened: a goal for either side, or
   * nothing. A ball with an owner rides at the owner's feet; a loose ball rolls,
   * slows on the grass, and arcs through the air when it was lifted.
   */
  function stepBall(dt) {
    if (ball.owner >= 0) {
      const owner = players[ball.owner];
      const ahead = 16;
      ball.x = owner.x + owner.faceX * ahead;
      ball.y = owner.y + owner.faceY * ahead;
      ball.z = 0;
      return;
    }
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    const speed = Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy);
    if (speed > 0) {
      const slow = Math.max(0, speed - BALL.friction * dt);
      ball.vx = (ball.vx / speed) * slow;
      ball.vy = (ball.vy / speed) * slow;
    }
    if (ball.z > 0 || ball.vz !== 0) {
      ball.z += ball.vz * dt;
      ball.vz -= (4 * BALL.lift) / (BALL.liftTime * BALL.liftTime) * dt;
      if (ball.z <= 0) {
        ball.z = 0;
        ball.vz = 0;
      }
    }
    // A goal first: the ball crossed the line inside the mouth, unless the keeper
    // is there to smother it. Otherwise the ball bounces off the walls.
    if (ball.x - BALL.radius < PITCH.x && ball.y > mouthTopY() && ball.y < mouthBottomY()) {
      if (keeperSave(SIDE_HOME)) {
        ball.x = PITCH.x + BALL.radius;
        ball.vx = Math.abs(ball.vx) * 0.4;
        ball.vz = 0;
        ball.z = 0;
        state.saveTeam = SIDE_HOME;
        return null;
      }
      return 'goal-away';
    }
    if (ball.x + BALL.radius > PITCH.x + PITCH.width && ball.y > mouthTopY() && ball.y < mouthBottomY()) {
      if (keeperSave(SIDE_AWAY)) {
        ball.x = PITCH.x + PITCH.width - BALL.radius;
        ball.vx = -Math.abs(ball.vx) * 0.4;
        ball.vz = 0;
        ball.z = 0;
        state.saveTeam = SIDE_AWAY;
        return null;
      }
      return 'goal-home';
    }
    if (ball.x - BALL.radius < PITCH.x) {
      ball.x = PITCH.x + BALL.radius;
      ball.vx = Math.abs(ball.vx);
    } else if (ball.x + BALL.radius > PITCH.x + PITCH.width) {
      ball.x = PITCH.x + PITCH.width - BALL.radius;
      ball.vx = -Math.abs(ball.vx);
    }
    if (ball.y - BALL.radius < PITCH.y) {
      ball.y = PITCH.y + BALL.radius;
      ball.vy = Math.abs(ball.vy);
    } else if (ball.y + BALL.radius > PITCH.y + PITCH.height) {
      ball.y = PITCH.y + PITCH.height - BALL.radius;
      ball.vy = -Math.abs(ball.vy);
    }
    return null;
  }

  /**
   * One fixed step. `control` steers the human's player: mx/my is the move
   * direction, kick shoots at the opponent's goal, click passes or shoots toward
   * the clicked point, sprint runs faster at the cost of stamina. With `harmless`
   * set (the title screen's backdrop) the ball is kicked around but no goal counts
   * and the clock never runs.
   */
  function step(dt, control, harmless) {
    let events = 0;
    state.elapsed += dt;
    if (state.crowdExcite > 0) state.crowdExcite = Math.max(0, state.crowdExcite - dt * 0.25);
    for (const piece of confetti) {
      if (!piece.active) continue;
      piece.y += piece.vy * dt;
      piece.x += piece.drift * dt;
      piece.spin += dt * 6;
      if (piece.y > FIELD.height + 20) piece.active = false;
    }

    if (state.phase === 'kickoff') {
      state.phaseTimer -= dt;
      if (state.phaseTimer <= 0) state.phase = 'play';
    } else if (state.phase === 'goal') {
      state.phaseTimer -= dt;
      if (state.phaseTimer <= 0) {
        lineUpForKickoff();
        state.phase = 'kickoff';
        state.phaseTimer = KICKOFF_PAUSE;
        state.goalTeam = -1;
      }
    } else if (state.phase === 'play' && !harmless) {
      state.clock -= dt;
      if (state.clock <= 0) {
        state.clock = 0;
        state.phase = 'fulltime';
        events |= EVENT_FULLTIME;
      }
    }

    const playing = state.phase === 'play' || harmless;
    if (playing) {
      // The human's player, then the AI for everyone else.
      const controlledIndex = chooseControlled();
      if (controlledIndex !== state.controlled) {
        players[state.controlled].controlled = false;
        state.controlled = controlledIndex;
        players[state.controlled].controlled = true;
      }
      const human = players[state.controlled];
      moveFootballer(human, control.mx, control.my, control.sprint, dt);
      for (let index = 0; index < players.length; index += 1) {
        if (index !== state.controlled) aiMove(players[index], dt);
      }
      // A carrier shoots or passes; a loose ball is there for the taking.
      if (ball.owner >= 0) {
        const owner = players[ball.owner];
        // Pressing wins the ball back: a defender who catches the carrier's shoulder
        // takes it at once, so possession changes hands instead of one side
        // passing forever. The carrier gets a brief moment to control a fresh ball.
        if (owner.role !== 'GK' && state.elapsed - state.ownerSince > 0.3) {
          // Pressing is a contest, not an instant steal: the defender must stay on the
          // carrier's shoulder for pressTime seconds before the ball comes loose.
          let presser = null;
          for (const other of players) {
            if (other.team === owner.team) continue;
            if (distanceBetween(other.x, other.y, owner.x, owner.y) < 24) {
              presser = other;
              break;
            }
          }
          if (presser) {
            state.pressure += dt;
            if (state.pressure > AI.pressTime) {
              ball.owner = players.indexOf(presser);
              state.ownerSince = state.elapsed;
              state.pressure = 0;
              ball.vx = 0;
              ball.vy = 0;
              ball.vz = 0;
              ball.z = 0;
            }
          } else {
            state.pressure = 0;
          }
        }
        if (owner.team === SIDE_AWAY) aiKick(owner);
        else if (owner === human && (control.kick || control.clickX !== null)) {
          if (control.clickX !== null) {
            const dGoal = distanceBetween(human.x, human.y, attackGoal(SIDE_HOME).x, attackGoal(SIDE_HOME).y);
            const far = distanceBetween(human.x, human.y, control.clickX, control.clickY) > 240;
            strikeBall(human, control.clickX, control.clickY, far || dGoal < 320 ? BALL.shotSpeed : BALL.passSpeed, far);
          } else {
            const target = attackGoal(SIDE_HOME);
            strikeBall(human, target.x, farCornerHeight(SIDE_HOME), BALL.shotSpeed, true);
          }
        }
      } else {
        for (const footballer of players) takeBall(footballer);
      }
      const result = stepBall(dt);
      if (result === 'goal-home' || result === 'goal-away') {
        if (harmless) {
          lineUpForKickoff();
        } else {
          const scoringSide = result === 'goal-home' ? SIDE_HOME : SIDE_AWAY;
          scoreGoal(scoringSide);
          events |= scoringSide === SIDE_HOME ? EVENT_GOAL_HOME : EVENT_GOAL_AWAY;
        }
      }
      // A keeper that smothered a shot tells the caller, so it can be announced.
      if (state.saveTeam !== undefined) {
        events |= EVENT_SAVE;
        state.saveTeam = undefined;
      }
    }
    return events;
  }

  reset();
  return { state, reset, step, scoreGoal, chooseControlled };
}
