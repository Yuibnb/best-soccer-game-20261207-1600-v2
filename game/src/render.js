// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// pitch is scaled to fit the window and centred, the margin filled with the backdrop
// colour. Flat shapes and canvas text for the scoreboard and the panels. The ball reads at
// speed through a motion trail, and a hard shot climbs off the grass: the ball is drawn
// above its shadow while it is in the air.

import { BALL, CROWD, FIELD, GOAL, PALETTE, PITCH, PLAYER, TEAM } from './config.js';
import { FONT } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

/** The scoreboard's size and the crowd strip's depth, in pitch pixels. */
const BOARD = { width: 660, height: 84, top: 10 };
const CROWD_STRIP = 34;
const PANEL = { width: 640, top: 150, line: 36, bottom: 76 };

function cachedLabel(prefix) {
  let value = null;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const clockLabel = cachedLabel('');
  const scoreLabel = cachedLabel('');

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align) {
    if (!fonts.has(size)) fonts.set(size, `${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  /** Convert a pointer's client coordinates into pitch coordinates. */
  function toField(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const ratio = window.devicePixelRatio || 1;
    const backingX = (clientX - rect.left) * ratio;
    const backingY = (clientY - rect.top) * ratio;
    return {
      x: (backingX - view.x) / view.scale,
      y: (backingY - view.y) / view.scale,
    };
  }

  function goalCenterY() {
    return PITCH.y + PITCH.height / 2;
  }

  function drawPitch() {
    // Mowing stripes, then the white markings: boundary, halfway line, centre circle and
    // spot, penalty boxes and spots, and the corner arcs.
    const stripes = 12;
    for (let index = 0; index < stripes; index += 1) {
      context.fillStyle = index % 2 === 0 ? PALETTE.grassA : PALETTE.grassB;
      context.fillRect(PITCH.x + (index * PITCH.width) / stripes, PITCH.y, PITCH.width / stripes, PITCH.height);
    }
    context.strokeStyle = PALETTE.line;
    context.lineWidth = 5;
    context.strokeRect(PITCH.x, PITCH.y, PITCH.width, PITCH.height);
    context.beginPath();
    context.moveTo(PITCH.x + PITCH.width / 2, PITCH.y);
    context.lineTo(PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height);
    context.stroke();
    context.beginPath();
    context.arc(PITCH.x + PITCH.width / 2, goalCenterY(), 74, 0, Math.PI * 2);
    context.stroke();
    context.fillStyle = PALETTE.line;
    context.beginPath();
    context.arc(PITCH.x + PITCH.width / 2, goalCenterY(), 5, 0, Math.PI * 2);
    context.fill();
    const boxW = 150;
    const boxH = 300;
    const boxY = goalCenterY() - boxH / 2;
    context.strokeRect(PITCH.x, boxY, boxW, boxH);
    context.strokeRect(PITCH.x + PITCH.width - boxW, boxY, boxW, boxH);
    const sixW = 62;
    const sixH = 180;
    const sixY = goalCenterY() - sixH / 2;
    context.strokeRect(PITCH.x, sixY, sixW, sixH);
    context.strokeRect(PITCH.x + PITCH.width - sixW, sixY, sixW, sixH);
    context.beginPath();
    context.arc(PITCH.x + 104, goalCenterY(), 4, 0, Math.PI * 2);
    context.arc(PITCH.x + PITCH.width - 104, goalCenterY(), 4, 0, Math.PI * 2);
    context.fill();
    // The penalty arcs, bulging out of each box toward midfield.
    context.beginPath();
    context.arc(PITCH.x + 104, goalCenterY(), 58, -Math.PI / 3.4, Math.PI / 3.4);
    context.stroke();
    context.beginPath();
    context.arc(PITCH.x + PITCH.width - 104, goalCenterY(), 58, Math.PI - Math.PI / 3.4, Math.PI + Math.PI / 3.4);
    context.stroke();
    const corners = [
      [PITCH.x, PITCH.y, 0],
      [PITCH.x + PITCH.width, PITCH.y, Math.PI / 2],
      [PITCH.x + PITCH.width, PITCH.y + PITCH.height, Math.PI],
      [PITCH.x, PITCH.y + PITCH.height, -Math.PI / 2],
    ];
    for (const [cx, cy, start] of corners) {
      context.beginPath();
      context.arc(cx, cy, 18, start, start + Math.PI / 2);
      context.stroke();
    }
  }

  function drawGoals() {
    const top = goalCenterY() - GOAL.mouth / 2;
    const bottom = goalCenterY() + GOAL.mouth / 2;
    // Nets stick out past each end line, drawn as a faint grid.
    context.fillStyle = 'rgba(255,255,255,0.10)';
    context.fillRect(PITCH.x - GOAL.depth, top, GOAL.depth, GOAL.mouth);
    context.fillRect(PITCH.x + PITCH.width, top, GOAL.depth, GOAL.mouth);
    context.strokeStyle = PALETTE.net;
    context.lineWidth = 1;
    for (let y = top; y <= bottom; y += 9) {
      context.beginPath();
      context.moveTo(PITCH.x - GOAL.depth, y);
      context.lineTo(PITCH.x, y);
      context.moveTo(PITCH.x + PITCH.width, y);
      context.lineTo(PITCH.x + PITCH.width + GOAL.depth, y);
      context.stroke();
    }
    // The posts and crossbars, bright white so the mouth reads at a glance.
    context.strokeStyle = PALETTE.post;
    context.lineWidth = 5;
    context.beginPath();
    context.moveTo(PITCH.x, top);
    context.lineTo(PITCH.x - GOAL.depth, top);
    context.lineTo(PITCH.x - GOAL.depth, bottom);
    context.lineTo(PITCH.x, bottom);
    context.moveTo(PITCH.x + PITCH.width, top);
    context.lineTo(PITCH.x + PITCH.width + GOAL.depth, top);
    context.lineTo(PITCH.x + PITCH.width + GOAL.depth, bottom);
    context.lineTo(PITCH.x + PITCH.width, bottom);
    context.stroke();
  }

  function drawCrowd(state) {
    const time = state.elapsed;
    for (const fan of state.crowd) {
      const jump = state.crowdExcite > 0
        ? Math.max(0, Math.sin(time * 9 + fan.phase)) * CROWD.jump * state.crowdExcite
        : Math.sin(time * 2 + fan.phase) * 1.5;
      const y = fan.top
        ? PITCH.y - CROWD_STRIP + 14 - jump
        : PITCH.y + PITCH.height + CROWD_STRIP - 14 - jump;
      // While a side celebrates, the whole crowd flashes gold and jumps hard.
      context.fillStyle = state.crowdExcite > 0.25 ? PALETTE.goal : fan.color;
      context.beginPath();
      context.arc(fan.x, y, 6, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawConfetti(state) {
    for (const piece of state.confetti) {
      if (!piece.active) continue;
      context.save();
      context.translate(piece.x, piece.y);
      context.rotate(piece.spin);
      context.fillStyle = piece.color;
      context.fillRect(-piece.size / 2, -piece.size / 4, piece.size, piece.size / 2);
      context.restore();
    }
  }

  function drawPlayers(state) {
    for (const player of state.players) {
      const team = player.team === 0 ? TEAM.home : TEAM.away;
      // A soft shadow grounds the player, and the kit colour reads from across the pitch.
      context.fillStyle = PALETTE.shadow;
      context.beginPath();
      context.ellipse(player.x + 3, player.y + PLAYER.radius * 0.7, PLAYER.radius * 0.9, PLAYER.radius * 0.35, 0, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = team.color;
      context.beginPath();
      context.arc(player.x, player.y, PLAYER.radius, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = team.dark;
      context.lineWidth = 3;
      context.stroke();
      context.fillStyle = team.trim;
      context.font = `bold 13px ${FONT}`;
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.fillText(String(player.number), player.x, player.y + 0.5);
      // The human's player wears a white ring and a stamina bar, so it is never lost.
      if (player.controlled) {
        context.strokeStyle = '#ffffff';
        context.lineWidth = 3;
        context.beginPath();
        context.arc(player.x, player.y, PLAYER.radius + 6, 0, Math.PI * 2);
        context.stroke();
        const barW = 40;
        const barX = player.x - barW / 2;
        const barY = player.y + PLAYER.radius + 8;
        context.fillStyle = 'rgba(0,0,0,0.55)';
        context.fillRect(barX - 1, barY - 1, barW + 2, 7);
        context.fillStyle = player.stamina > 22 ? '#7ee787' : '#f2c94c';
        context.fillRect(barX, barY, barW * (player.stamina / 100), 5);
      }
    }
  }

  function drawBall(state) {
    const ball = state.ball;
    // A kick flashes a ring that expands and fades, so a shot reads the moment it leaves the foot.
    const sinceKick = state.elapsed - (state.lastKickAt ?? -10);
    if (sinceKick >= 0 && sinceKick < 0.3) {
      const t = sinceKick / 0.3;
      context.strokeStyle = `rgba(255,210,63,${0.8 * (1 - t)})`;
      context.lineWidth = 4 * (1 - t) + 1;
      context.beginPath();
      context.arc(ball.x, ball.y, BALL.radius + 6 + t * 46, 0, Math.PI * 2);
      context.stroke();
    }
    // A fading trail behind a fast ball, so it reads at speed.
    const speed = Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy);
    if (speed > 200) {
      const steps = 4;
      for (let index = steps; index >= 1; index -= 1) {
        const t = index / (steps + 1);
        context.fillStyle = `rgba(248,250,252,${0.10 * (1 - t)})`;
        context.beginPath();
        context.arc(ball.x - (ball.vx / speed) * 14 * index, ball.y - (ball.vy / speed) * 14 * index, BALL.radius * (1 - t * 0.4), 0, Math.PI * 2);
        context.fill();
      }
    }
    // The shadow stays on the grass; the ball climbs above it while the shot is in the air.
    context.fillStyle = PALETTE.shadow;
    context.beginPath();
    context.ellipse(ball.x, ball.y + BALL.radius * 0.6, BALL.radius, BALL.radius * 0.4, 0, 0, Math.PI * 2);
    context.fill();
    const drawY = ball.y - ball.z;
    context.fillStyle = PALETTE.ball;
    context.beginPath();
    context.arc(ball.x, drawY, BALL.radius, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = PALETTE.ballMark;
    context.lineWidth = 2;
    context.stroke();
    context.fillStyle = PALETTE.ballMark;
    context.beginPath();
    context.arc(ball.x, drawY, 3, 0, Math.PI * 2);
    context.fill();
  }

  function formatClock(seconds) {
    const total = Math.max(0, Math.ceil(seconds));
    const minutes = Math.floor(total / 60);
    const rest = total % 60;
    return `${minutes}:${String(rest).padStart(2, '0')}`;
  }

  function drawScoreboard(state) {
    const x = (FIELD.width - BOARD.width) / 2;
    const y = BOARD.top;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, BOARD.width, BOARD.height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(x, y, BOARD.width, BOARD.height);
    context.textBaseline = 'middle';
    text(TEAM.home.short, x + 30, y + BOARD.height / 2, 34, TEAM.home.color, 'left');
    text(TEAM.away.short, x + BOARD.width - 30, y + BOARD.height / 2, 34, TEAM.away.color, 'right');
    const score = `${state.scoreHome} : ${state.scoreAway}`;
    text(scoreLabel(score), FIELD.width / 2 - 44, y + BOARD.height / 2 - 2, 46, PALETTE.text, 'center');
    // The match clock rides inside the board, gold, right of the score.
    text(clockLabel(formatClock(state.clock)), FIELD.width / 2 + 74, y + BOARD.height / 2 - 2, 34, PALETTE.gold, 'center');
    // A GOAL! banner over the pitch while the crowd celebrates.
    if (state.phase === 'goal') {
      const team = state.goalTeam === 0 ? TEAM.home : TEAM.away;
      context.textBaseline = 'middle';
      text('GOAL!', FIELD.width / 2, FIELD.height / 2 - 40, 84, PALETTE.goal, 'center');
      text(`${team.name} scores!`, FIELD.width / 2, FIELD.height / 2 + 24, 30, PALETTE.text, 'center');
    }
  }

  function drawPanel(title, lines, prompt) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, PANEL.width, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(x, y, PANEL.width, height);
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 78, 48, PALETTE.text, 'center');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + PANEL.top + index * PANEL.line, 22, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 40, 24, PALETTE.gold, 'center');
  }

  /** Paint one frame: the pitch, the crowd, the players and the ball, then the scoreboard or a panel. */
  function draw(state, screen, best) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawPitch();
    drawGoals();
    drawCrowd(state);
    drawPlayers(state);
    drawBall(state);
    drawConfetti(state);
    drawScoreboard(state);
    if (screen === SCREEN_TITLE) {
      drawPanel('Kampung Kickoff', [
        'Five-a-side football on the village pitch.',
        'Steer with WASD or the arrow keys. Space shoots,',
        'click to pass, Shift sprints (mind your stamina).',
        'Two minutes, most goals wins.',
        best > 0 ? `Biggest win so far: ${best} goals.` : '',
      ], 'Press Space or click to kick off');
    } else if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', ['The match waits for you.'], 'Press P to resume');
    } else if (screen === SCREEN_OVER) {
      const winner = state.scoreHome > state.scoreAway ? TEAM.home.name
        : state.scoreAway > state.scoreHome ? TEAM.away.name : null;
      drawPanel('Full time', [
        `${TEAM.home.name} ${state.scoreHome} : ${state.scoreAway} ${TEAM.away.name}`,
        winner ? `${winner} wins the Kampung Cup!` : 'A draw under the village lights.',
      ], 'Press Space or click to play again');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, toField };
}
