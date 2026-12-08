// Kampung Kickoff's rules and state, with no drawing and no browser in it: the two
// teams, the ball, passing, pressing, shooting, stamina, goals, the clock and the crowd's
// excitement. step() advances one fixed step and returns what happened as bit flags, so
// the caller can react without the world knowing about screens or sound. The ball bounces
// off the pitch walls except through a goal mouth, so the action never stops for a
// throw-in; a match is two minutes, then full time. Nothing here allocates after
// createWorld returns.

import { AI, BALL, CROWD, FIELD, FORMATION, GOAL, MATCH_SECONDS, PITCH, PLAYER, STEP, TEAM } from './config.js';
import { pick } from './random.js';

export const EVENT_GOAL_HOME = 1;
export const EVENT_GOAL_AWAY = 2;
export const EVENT_FULLTIME = 4;
export const EVENT_SAVE = 8;

const HOME = 0;
const AWAY = 1;
const KICKOFF_WAIT = 1.0;
const GOAL_WAIT = 2.6;
/** A ball slower than this can be trapped; faster than this it deflects off a field player. */
const TAKE_SPEED = 600;
/** Above this height the ball flies over everyone and nobody can take it. */
const AIR_HEIGHT = 18;

function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

function distance(ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  return Math.sqrt(dx * dx + dy * dy);
}

export function createWorld(random) {
  const players = [];
  for (let team = 0; team < 2; team += 1) {
    for (let index = 0; index < FORMATION.length; index += 1) {
      const spot = FORMATION[index];
      const fx = team === HOME ? spot.fx : 1 - spot.fx;
      players.push({
        team,
        role: spot.role,
        number: index + 1,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        faceX: team === HOME ? 1 : -1,
        faceY: 0,
        stamina: PLAYER.staminaMax,
        homeX: PITCH.x + fx * PITCH.width,
        homeY: PITCH.y + spot.fy * PITCH.height,
        controlled: false,
        switchAt: 0,
      });
    }
  }
  const ball = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, owner: -1 };
  const confetti = [];
  for (let index = 0; index < 90; index += 1) {
    confetti.push({ active: false, x: 0, y: 0, vy: 0, drift: 0, size: 0, color: '#fff', spin: 0 });
  }
  const crowd = [];
  for (let row = 0; row < CROWD.rows; row += 1) {
    for (let index = 0; index < CROWD.perRow; index += 1) {
      crowd.push({
        x: PITCH.x + ((index + 0.5) / CROWD.perRow) * PITCH.width,
        top: row === 0,
        color: pick(random, ['#e23b3b', '#2f6fd0', '#f2c94c', '#f8fafc', '#4fc3f7', '#ff8a5c', '#8b5cf6']),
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
    phaseTimer: KICKOFF_WAIT,
    goalTeam: -1,
    crowdExcite: 0,
    elapsed: 0,
    controlled: 0,
    /** How long a defender has stayed on the ball carrier's shoulder. */
    pressure: 0,
    /** Match time when the current carrier took the ball. */
    ownerSince: 0,
    /** Match time of the last kick, so the renderer can flash a kick ring. */
    lastKickAt: -10,
  };

  function goalCenterY() {
    return PITCH.y + PITCH.height / 2;
  }

  function goalMouthTop() {
    return goalCenterY() - GOAL.mouth / 2;
  }

  function goalMouthBottom() {
    return goalCenterY() + GOAL.mouth / 2;
  }

  function placeForKickoff() {
    for (const player of players) {
      player.controlled = false;
      player.x = player.homeX;
      player.y = player.homeY;
      player.vx = 0;
      player.vy = 0;
      player.faceX = player.team === HOME ? 1 : -1;
      player.faceY = 0;
      player.stamina = PLAYER.staminaMax;
    }
    ball.x = PITCH.x + PITCH.width / 2;
    ball.y = goalCenterY();
    ball.z = 0;
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;
    ball.owner = -1;
    state.controlled = players.findIndex((p) => p.team === HOME && p.role === 'FW');
    players[state.controlled].controlled = true;
  }

  function reset() {
    state.scoreHome = 0;
    state.scoreAway = 0;
    state.clock = MATCH_SECONDS;
    state.phase = 'kickoff';
    state.phaseTimer = KICKOFF_WAIT;
    state.goalTeam = -1;
    state.crowdExcite = 0;
    state.elapsed = 0;
    for (const piece of confetti) piece.active = false;
    placeForKickoff();
  }

  function burstConfetti(team) {
    const atGoal = team === HOME ? PITCH.x + PITCH.width : PITCH.x;
    for (const piece of confetti) {
      piece.active = true;
      piece.x = atGoal + (random() - 0.5) * 120;
      piece.y = goalCenterY() + (random() - 0.5) * 200;
      piece.vy = 60 + random() * 140;
      piece.drift = (random() - 0.5) * 60;
      piece.size = 4 + random() * 5;
      piece.color = pick(random, ['#f2c94c', '#e23b3b', '#2f6fd0', '#f8fafc', '#4fc3f7']);
      piece.spin = random() * Math.PI * 2;
    }
  }

  /** Put the match in its goal celebration: score, confetti, a jumping crowd, then kickoff. */
  function scoreGoal(team) {
    if (team === HOME) state.scoreHome += 1;
    else state.scoreAway += 1;
    state.goalTeam = team;
    state.phase = 'goal';
    state.phaseTimer = GOAL_WAIT;
    state.crowdExcite = 1;
    burstConfetti(team);
    ball.owner = -1;
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;
    ball.z = 0;
  }

  function kickBall(from, targetX, targetY, speed, lift) {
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

  function goalTarget(team) {
    return team === HOME
      ? { x: PITCH.x + PITCH.width, y: goalCenterY() }
      : { x: PITCH.x, y: goalCenterY() };
  }

  /** The corner of the mouth farthest from the keeper guarding it: where shots belong. */
  function cornerAim(team) {
    const keeper = players.find((p) => p.team !== team && p.role === 'GK');
    const top = goalMouthTop() + 14;
    const bottom = goalMouthBottom() - 14;
    const far = Math.abs(keeper.y - top) > Math.abs(keeper.y - bottom) ? top : bottom;
    return clamp(far + (random() - 0.5) * 44, goalMouthTop() + 10, goalMouthBottom() - 10);
  }

  function nearestTeammate(player, exclude) {
    let best = null;
    let bestDistance = Infinity;
    for (const other of players) {
      if (other.team !== player.team || other === player || other === exclude) continue;
      const d = distance(player.x, player.y, other.x, other.y);
      if (d < bestDistance) {
        bestDistance = d;
        best = other;
      }
    }
    return best;
  }

  /** The team-mate most advanced toward the opponent's goal within reach: a one-two's target. */
  function forwardMate(player, maxDist) {
    const goalX = goalTarget(player.team).x;
    const dir = player.team === HOME ? 1 : -1;
    let best = null;
    let bestScore = -Infinity;
    for (const other of players) {
      if (other.team !== player.team || other === player) continue;
      const d = distance(player.x, player.y, other.x, other.y);
      if (d > maxDist) continue;
      const progress = (other.x - player.x) * dir - d * 0.3;
      if (progress > bestScore) {
        bestScore = progress;
        best = other;
      }
    }
    return best;
  }

  /** True when an opponent is right on the carrier's shoulder. */
  function isPressed(player) {
    for (const other of players) {
      if (other.team === player.team) continue;
      if (distance(other.x, other.y, player.x, player.y) < 36) return true;
    }
    return false;
  }

  function nearestToBall(team) {
    let best = null;
    let bestDistance = Infinity;
    for (const player of players) {
      if (team !== -1 && player.team !== team) continue;
      const d = distance(player.x, player.y, ball.x, ball.y);
      if (d < bestDistance) {
        bestDistance = d;
        best = player;
      }
    }
    return best;
  }

  /** The home player the human steers: the one with the ball, else the nearest to it. */
  function chooseControlled() {
    if (ball.owner >= 0 && players[ball.owner].team === HOME) {
      return ball.owner;
    }
    const current = players[state.controlled];
    const nearest = nearestToBall(HOME);
    if (nearest === current) return state.controlled;
    // Only hand the controls over when the new player is clearly closer, so the
    // marker does not flicker between two players chasing the same ball.
    const dCurrent = distance(current.x, current.y, ball.x, ball.y);
    const dNearest = distance(nearest.x, nearest.y, ball.x, ball.y);
    if (dNearest + 60 < dCurrent || current.role === 'GK') return players.indexOf(nearest);
    return state.controlled;
  }

  function movePlayer(player, dx, dy, sprint, dt, speedMul = 1) {
    const length = Math.sqrt(dx * dx + dy * dy);
    let speed = PLAYER.speed * speedMul;
    if (player.stamina <= PLAYER.windedAt) speed = PLAYER.windedSpeed * speedMul;
    else if (sprint && player.stamina > 0) speed = PLAYER.sprintSpeed * speedMul;
    // Dribbling slows a player down: the ball is at their feet, not in their hands.
    if (ball.owner === players.indexOf(player)) speed *= 0.85;
    if (length > 0) {
      player.vx = (dx / length) * speed;
      player.vy = (dy / length) * speed;
      player.faceX = dx / length;
      player.faceY = dy / length;
    } else {
      player.vx = 0;
      player.vy = 0;
    }
    player.x = clamp(player.x + player.vx * dt, PITCH.x + PLAYER.radius, PITCH.x + PITCH.width - PLAYER.radius);
    player.y = clamp(player.y + player.vy * dt, PITCH.y + PLAYER.radius, PITCH.y + PITCH.height - PLAYER.radius);
    if (sprint && length > 0 && player.stamina > 0) {
      player.stamina = Math.max(0, player.stamina - PLAYER.sprintDrain * dt);
    } else if (length > 0) {
      player.stamina = Math.min(PLAYER.staminaMax, player.stamina + PLAYER.recoverJog * dt);
    } else {
      player.stamina = Math.min(PLAYER.staminaMax, player.stamina + PLAYER.recoverIdle * dt);
    }
  }

  /** Where an AI player wants to be: its formation anchor, pulled toward the ball. */
  function anchorFor(player) {
    const pull = player.role === 'GK' ? 0.12 : 0.45;
    const x = player.homeX + (ball.x - player.homeX) * pull;
    const y = player.homeY + (ball.y - player.homeY) * pull;
    if (player.role === 'GK') {
      // The keeper holds the middle of its mouth; it does not shadow the carrier,
      // or every shot would fly straight at it. It dives only at a real shot.
      const gx = player.team === HOME ? PITCH.x + 26 : PITCH.x + PITCH.width - 26;
      return { x: gx, y: goalCenterY() };
    }
    return { x: clamp(x, PITCH.x + 20, PITCH.x + PITCH.width - 20), y: clamp(y, PITCH.y + 20, PITCH.y + PITCH.height - 20) };
  }

  function aiMove(player, dt) {
    // The keeper holds its line and shuffles with the ball; it only rushes out
    // when the ball is loose right in front of its goal, and dives at a real shot.
    if (player.role === 'GK') {
      const anchor = anchorFor(player);
      // Rush out only for a loose, slow ball in front of the goal. A fast shot is
      // not chased: the keeper stays on its line and dives at it instead.
      const ballSpeed = Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy);
      const ballNear = ball.owner === -1 && ballSpeed < 300 && distance(player.x, player.y, ball.x, ball.y) < 120;
      if (ballNear) return movePlayer(player, ball.x - player.x, ball.y - player.y, false, dt);
      // A shot on this keeper's goal: dive for where the ball will cross the line.
      // The ball is faster than any keeper, and the dive is slower than a sprint,
      // so a corner shot still beats it while a central one is saved.
      const goalX = player.team === HOME ? PITCH.x : PITCH.x + PITCH.width;
      const towardGoal = player.team === HOME ? ball.vx < -350 : ball.vx > 350;
      if (ball.owner === -1 && towardGoal) {
        const time = (goalX - ball.x) / ball.vx;
        if (time > 0 && time < 0.8) {
          const crossY = clamp(ball.y + ball.vy * time, goalMouthTop() + 8, goalMouthBottom() - 8);
          return movePlayer(player, anchor.x - player.x, crossY - player.y, false, dt, 0.35);
        }
      }
      return movePlayer(player, anchor.x - player.x, anchor.y - player.y, false, dt);
    }
    // The ball carrier dribbles at the opponent's goal; everyone else presses or holds shape.
    if (ball.owner === players.indexOf(player)) {
      const target = goalTarget(player.team);
      // Drift a little toward the open side so the run is not a straight line.
      const openY = ball.y < goalCenterY() ? goalMouthBottom() : goalMouthTop();
      const dx = target.x - player.x;
      const dy = (target.y + (openY - target.y) * 0.3) - player.y;
      return movePlayer(player, dx, dy, true, dt);
    }
    // The outfield player nearest the ball on each side presses it; the rest hold shape.
    const nearest = nearestToBall(player.team);
    if (nearest === player && ball.owner !== players.indexOf(player)) {
      const d = distance(player.x, player.y, ball.x, ball.y);
      if (d > AI.takeDistance) {
        // Sprint all the way in: a press that eases off early never catches a carrier.
        return movePlayer(player, ball.x - player.x, ball.y - player.y, d > 30, dt);
      }
      return movePlayer(player, 0, 0, false, dt);
    }
    // The second-nearest defender does not dive in: when the ball is deep in its own
    // half it drops to cover the lane between the ball and its goal, so the presser
    // cannot be passed around for free.
    if (ball.owner >= 0 && players[ball.owner].team !== player.team) {
      const danger = player.team === 0 ? ball.x < PITCH.x + PITCH.width * 0.38 : ball.x > PITCH.x + PITCH.width * 0.62;
      const mates = players
        .filter((q) => q.team === player.team)
        .sort((a, b) => distance(a.x, a.y, ball.x, ball.y) - distance(b.x, b.y, ball.x, ball.y));
      if (danger && mates[1] === player) {
        const coverX = ball.x + (goalTarget(player.team).x - ball.x) * 0.6;
        const coverY = ball.y + (goalCenterY() - ball.y) * 0.6;
        return movePlayer(player, coverX - player.x, coverY - player.y, false, dt);
      }
    }
    const anchor = anchorFor(player);
    return movePlayer(player, anchor.x - player.x, anchor.y - player.y, false, dt);
  }

  function aiKick(player) {
    // Hold the ball a beat before deciding: a carrier that passes the instant it
    // receives can never be pressed, and pressing is how possession changes hands.
    if (state.elapsed - state.ownerSince < 0.6) return;
    const target = goalTarget(player.team);
    const dGoal = distance(player.x, player.y, target.x, target.y);
    // Shoot when close to the goal; from a bit further out, risk a long shot now and then.
    if (dGoal < AI.shootDistance) {
      kickBall(player, target.x, cornerAim(player.team), BALL.shotSpeed, true);
      return;
    }
    if (dGoal < AI.longShotDistance && random() < AI.longShotChance) {
      // A long-range effort: a bit slower, so the keeper can reach it, but it can surprise.
      kickBall(player, target.x, cornerAim(player.team), BALL.shotSpeed * 0.9, true);
      return;
    }
    // Under pressure, play the one-two: pass quickly to the most advanced mate ahead.
    const mate = isPressed(player) ? forwardMate(player, 460) : nearestTeammate(player, null);
    const dMate = mate ? distance(player.x, player.y, mate.x, mate.y) : Infinity;
    const chance = isPressed(player) ? 0.85 : AI.passChance;
    if (mate && dMate < 460 && random() < chance) {
      // Passes are not perfect: a little error, so a pass can go astray and become
      // a loose ball either side can win.
      kickBall(player, mate.x + (random() - 0.5) * 100, mate.y + (random() - 0.5) * 100, BALL.passSpeed, false);
    }
  }

  function takeBall(player) {
    const speed = Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy);
    if (ball.z > AIR_HEIGHT) return;
    // The keeper catches loose balls from afar, but smothers a hard shot only when close:
    // otherwise every shot would be saved.
    const reach = player.role === 'GK' && speed < TAKE_SPEED ? AI.keeperRange : AI.takeDistance + (player.role === 'GK' ? 4 : 0);
    if (distance(player.x, player.y, ball.x, ball.y) > reach) return;
    if (speed >= TAKE_SPEED) {
      // A hard shot deflects off a field player, but the keeper smothers it: a save.
      if (player.role === 'GK') {
        ball.owner = players.indexOf(player);
        state.ownerSince = state.elapsed;
        ball.vx = 0;
        ball.vy = 0;
        ball.vz = 0;
        ball.z = 0;
        state.saveTeam = player.team;
      } else {
        const dx = ball.x - player.x;
        const dy = ball.y - player.y;
        const length = Math.sqrt(dx * dx + dy * dy) || 1;
        ball.vx = (dx / length) * speed * 0.35;
        ball.vy = (dy / length) * speed * 0.35;
      }
      return;
    }
    ball.owner = players.indexOf(player);
    state.ownerSince = state.elapsed;
    state.pressure = 0;
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;
    ball.z = 0;
  }

  /** A keeper saves a ball crossing the line: near-ground balls within its reach, or any ball right at it. */
  function keeperSave(defendingTeam) {
    const gk = players.find((p) => p.team === defendingTeam && p.role === 'GK');
    if (!gk) return false;
    const lineX = defendingTeam === HOME ? PITCH.x : PITCH.x + PITCH.width;
    const d = distance(gk.x, gk.y, lineX, ball.y);
    if (ball.z < 8 && d < AI.keeperRange) return true;
    if (ball.z < 22 && d < 26) return true;
    return false;
  }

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
    // is there to smother it. Otherwise the ball bounces.
    if (ball.x - BALL.radius < PITCH.x && ball.y > goalMouthTop() && ball.y < goalMouthBottom()) {
      if (keeperSave(HOME)) {
        ball.x = PITCH.x + BALL.radius;
        ball.vx = Math.abs(ball.vx) * 0.4;
        ball.vz = 0;
        ball.z = 0;
        state.saveTeam = HOME;
        return null;
      }
      return 'goal-away';
    }
    if (ball.x + BALL.radius > PITCH.x + PITCH.width && ball.y > goalMouthTop() && ball.y < goalMouthBottom()) {
      if (keeperSave(AWAY)) {
        ball.x = PITCH.x + PITCH.width - BALL.radius;
        ball.vx = -Math.abs(ball.vx) * 0.4;
        ball.vz = 0;
        ball.z = 0;
        state.saveTeam = AWAY;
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
   * One fixed step. `control` steers the human's player: mx/my is the move direction,
   * kick shoots at the opponent's goal, click passes or shoots toward the clicked point,
   * sprint runs faster at the cost of stamina. With `harmless` set (the title screen's
   * backdrop) the ball is kicked around but no goal counts and the clock never runs.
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
        placeForKickoff();
        state.phase = 'kickoff';
        state.phaseTimer = KICKOFF_WAIT;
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
      movePlayer(human, control.mx, control.my, control.sprint, dt);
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
            if (distance(other.x, other.y, owner.x, owner.y) < 24) {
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
        if (owner.team === AWAY) aiKick(owner);
        else if (owner === human && (control.kick || control.clickX !== null)) {
          if (control.clickX !== null) {
            const dGoal = distance(human.x, human.y, goalTarget(HOME).x, goalTarget(HOME).y);
            const far = distance(human.x, human.y, control.clickX, control.clickY) > 240;
            kickBall(human, control.clickX, control.clickY, far || dGoal < 320 ? BALL.shotSpeed : BALL.passSpeed, far);
          } else {
            const target = goalTarget(HOME);
            kickBall(human, target.x, cornerAim(HOME), BALL.shotSpeed, true);
          }
        }
      } else {
        for (const player of players) takeBall(player);
      }
      const result = stepBall(dt);
      if (result === 'goal-home' || result === 'goal-away') {
        if (harmless) {
          placeForKickoff();
        } else {
          const team = result === 'goal-home' ? HOME : AWAY;
          scoreGoal(team);
          events |= team === HOME ? EVENT_GOAL_HOME : EVENT_GOAL_AWAY;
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
