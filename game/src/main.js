// Moonlit Museum Heist — game loop and state.
// You are a cat burglar in a moonlit museum: cross each gallery, lift the
// Star Jewel from its case, and reach the EXIT without a guard's detection
// meter filling up. Walls, crates, statues and plants block sight, so the
// whole game is about reading patrols and timing dashes between cover.

import {
  VIEW_W, VIEW_H, TILE, PLAYER_R, PLAYER_SPEED, SNEAK_SPEED, PLAYER_ACCEL,
  CAUGHT_AT, SCORE, clamp, dist,
} from './config.js';
import { LEVELS, parseLevel, isSolid } from './levels.js';
import { makeGuard, updateGuard, canSee, tileCenter } from './guards.js';
import { Input } from './input.js';
import { SoundBank } from './sound.js';
import { computeView, toWorld, drawScene } from './render.js';

const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');
const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlayText = document.getElementById('overlay-text');
const overlayButton = document.getElementById('overlay-button');
const levelButtons = document.getElementById('level-buttons');
const soundButton = document.getElementById('sound-button');

const input = new Input(canvas, VIEW_W, VIEW_H);
const sound = new SoundBank();

const params = new URLSearchParams(location.search);
const SHOT = params.get('shot'); // deterministic screenshot scenes

const game = {
  mode: 'title', // title | playing | paused | caught | clear | victory
  levelIndex: 0,
  unlocked: 1,   // how many levels are selectable
  level: null,
  view: null,
  player: null,
  guards: [],
  jewel: null,
  coins: [],
  particles: [],
  t: 0,
  time: 0,
  totalTime: 0,
  score: 0,
  levelStartScore: 0,
  timesSeen: 0,
  everSuspicious: false,
  detection: 0,
  banner: null,
  stepTimer: 0,
  lockedHintAt: -9,
  suspiciousPinged: false,
  shotFrozen: false,
};

// ---------- level setup ----------

function loadLevel(index, keepScore = false) {
  game.levelIndex = index;
  game.level = parseLevel(LEVELS[index]);
  game.view = computeView(game.level);
  const start = tileCenter(game.level.playerStart.tx, game.level.playerStart.ty);
  game.player = {
    x: start.x, y: start.y, vx: 0, vy: 0, angle: 0,
    moving: false, sneaking: false, hasJewel: false, walkPhase: 0,
  };
  game.guards = game.level.guards.map((g, i) => makeGuard(g, i));
  for (const g of game.guards) { g.stepAcc = 0; g.prevX = g.x; g.prevY = g.y; }
  game.jewel = game.level.jewel
    ? { ...tileCenter(game.level.jewel.tx, game.level.jewel.ty), taken: false }
    : null;
  game.coins = game.level.coins.map((c) => ({ ...tileCenter(c.tx, c.ty), taken: false }));
  game.level.exitOpen = false;
  game.particles = [];
  game.time = 0;
  game.timesSeen = 0;
  game.everSuspicious = false;
  game.detection = 0;
  game.suspiciousPinged = false;
  if (!keepScore) { game.score = 0; game.totalTime = 0; }
  game.levelStartScore = game.score;
  showBanner(`${game.level.name} — steal the 💎, reach EXIT`);
}

function showBanner(text, ttl = 3.2) {
  game.banner = { text, ttl };
}

function burst(x, y, color, n = 16, speed = 130) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.35 + Math.random() * 0.75);
    game.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30,
      life: 0.7 + Math.random() * 0.5, maxLife: 1.1,
      size: 2 + Math.random() * 3, color,
    });
  }
}

// ---------- collision ----------

function circleHitsSolid(x, y, r) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return true;
  // Clamp the tile window to the level; tiles outside the map are walls
  // (tileAt also returns '#' out of bounds), so the edge still collides.
  const minTx = Math.max(-1, Math.floor((x - r) / TILE));
  const maxTx = Math.min(game.level.w, Math.floor((x + r) / TILE));
  const minTy = Math.max(-1, Math.floor((y - r) / TILE));
  const maxTy = Math.min(game.level.h, Math.floor((y + r) / TILE));
  for (let ty = minTy; ty <= maxTy; ty++) {
    for (let tx = minTx; tx <= maxTx; tx++) {
      if (!isSolid(game.level, tx, ty)) continue;
      const cx = clamp(x, tx * TILE, tx * TILE + TILE);
      const cy = clamp(y, ty * TILE, ty * TILE + TILE);
      if (dist(x, y, cx, cy) < r) return true;
    }
  }
  return false;
}

function movePlayer(dt) {
  const p = game.player;
  const axes = input.axes();
  let dx = axes.x;
  let dy = axes.y;
  if (dx === 0 && dy === 0 && input.clickTarget) {
    const w = toWorld(game.view, input.clickTarget.x, input.clickTarget.y);
    const d = dist(p.x, p.y, w.x, w.y);
    if (d < 7) input.clearClick();
    else { dx = (w.x - p.x) / d; dy = (w.y - p.y) / d; }
  }
  const len = Math.hypot(dx, dy);
  p.sneaking = input.sneaking;
  const speed = p.sneaking ? SNEAK_SPEED : PLAYER_SPEED;
  const wantVx = len > 0 ? (dx / len) * speed : 0;
  const wantVy = len > 0 ? (dy / len) * speed : 0;
  const k = clamp((PLAYER_ACCEL * dt) / Math.max(1, speed), 0, 1);
  p.vx += (wantVx - p.vx) * k;
  p.vy += (wantVy - p.vy) * k;
  p.moving = Math.hypot(p.vx, p.vy) > 14;
  if (p.moving) p.angle = Math.atan2(p.vy, p.vx);

  const nx = p.x + p.vx * dt;
  if (!circleHitsSolid(nx, p.y, PLAYER_R)) p.x = nx; else p.vx = 0;
  const ny = p.y + p.vy * dt;
  if (!circleHitsSolid(p.x, ny, PLAYER_R)) p.y = ny; else p.vy = 0;

  if (p.moving) {
    p.walkPhase += dt * (p.sneaking ? 6 : 11);
    game.stepTimer -= dt;
    if (game.stepTimer <= 0) {
      sound.step(p.sneaking);
      game.stepTimer = p.sneaking ? 0.42 : 0.27;
    }
  }
}

// ---------- objectives ----------

function checkObjectives() {
  const p = game.player;
  if (game.jewel && !game.jewel.taken && dist(p.x, p.y, game.jewel.x, game.jewel.y) < 26) {
    game.jewel.taken = true;
    p.hasJewel = true;
    game.level.exitOpen = true;
    game.score += SCORE.jewel;
    sound.jewel();
    burst(game.jewel.x, game.jewel.y, '#ffd76a', 26, 170);
    showBanner('💎 Star Jewel lifted! The EXIT is open — get out unseen!');
  }
  for (const c of game.coins) {
    if (!c.taken && dist(p.x, p.y, c.x, c.y) < 22) {
      c.taken = true;
      game.score += SCORE.coin;
      sound.coin();
      burst(c.x, c.y, '#ffce54', 10, 110);
    }
  }
  const e = game.level.exit;
  if (!e) return;
  const ec = tileCenter(e.tx, e.ty);
  if (dist(p.x, p.y, ec.x, ec.y) < 24) {
    if (p.hasJewel) {
      clearLevel();
    } else if (game.t - game.lockedHintAt > 2.2) {
      game.lockedHintAt = game.t;
      sound.locked();
      showBanner('🔒 Locked! The EXIT opens once you hold the Star Jewel.', 2.2);
    }
  }
}

function clearLevel() {
  const timeBonus = Math.max(0, Math.round((game.level.par - game.time) * SCORE.perSecondSaved));
  const ghost = !game.everSuspicious && game.timesSeen === 0;
  const unseen = game.timesSeen === 0;
  game.score += SCORE.levelClear + timeBonus + (ghost ? SCORE.ghostBonus : unseen ? SCORE.unseenBonus : 0);
  game.totalTime += game.time;
  sound.clear();
  const e = tileCenter(game.level.exit.tx, game.level.exit.ty);
  burst(e.x, e.y, '#39e6a3', 34, 190);
  burst(game.player.x, game.player.y, '#ffe9a8', 20, 140);
  game.unlocked = Math.max(game.unlocked, Math.min(LEVELS.length, game.levelIndex + 2));
  game.lastClear = { timeBonus, ghost, unseen, time: game.time };
  if (game.levelIndex >= LEVELS.length - 1) {
    game.mode = 'victory';
    showVictory();
  } else {
    game.mode = 'clear';
    showClear();
  }
}

function rankFor(score, totalTime, seen) {
  if (seen === 0 && score >= 4200) return 'S — Phantom of the Museum';
  if (score >= 3400) return 'A — Master Thief';
  if (score >= 2500) return 'B — Smooth Operator';
  if (score >= 1600) return 'C — Lucky Burglar';
  return 'D — Noisy but out';
}

// ---------- overlays ----------

function setOverlay(title, text, buttonLabel, showLevels = false) {
  overlayTitle.textContent = title;
  overlayText.textContent = text;
  overlayButton.textContent = buttonLabel;
  overlay.classList.remove('hidden');
  levelButtons.innerHTML = '';
  if (showLevels) {
    LEVELS.forEach((lv, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = `${i + 1}. ${lv.name.split('—')[0].trim()}`;
      b.disabled = i >= game.unlocked;
      b.addEventListener('click', () => { sound.click(); startLevel(i, false); });
      levelButtons.appendChild(b);
    });
  }
}

function hideOverlay() { overlay.classList.add('hidden'); }

function showTitle() {
  game.mode = 'title';
  setOverlay(
    '🌙 Moonlit Museum Heist',
    'Three galleries. One Star Jewel each. Guards everywhere.\n' +
    'Stay out of the yellow vision cones — hide behind crates, statues and plants, ' +
    'hold Shift to sneak, and slip out the EXIT with the jewel.\n' +
    'If a detection meter fills, you are caught!',
    'Start the heist',
    true,
  );
}

function showClear() {
  const c = game.lastClear;
  const style = c.ghost ? '👻 Ghost! Never even suspected. +600' : c.unseen ? '✨ Unseen bonus +300' : `Spotted ×${game.timesSeen} — still out!`;
  setOverlay(
    '🎉 Gallery cleared!',
    `${game.level.name} — time ${Math.floor(c.time / 60)}:${String(Math.floor(c.time % 60)).padStart(2, '0')} (par ${game.level.par}s, time bonus +${c.timeBonus})\n` +
    `${style}\nScore so far: ${game.score}`,
    'Next gallery →',
  );
}

function showCaught() {
  setOverlay(
    '🚨 Caught!',
    `A guard spotted you in ${game.level.name}.\n` +
    'Tip: break line of sight behind cover and let the meter drain, or sneak with Shift to slow it down.',
    'Try again (R)',
  );
}

function showVictory() {
  const rank = rankFor(game.score, game.totalTime, game.timesSeen);
  setOverlay(
    '🏆 The perfect heist!',
    `All three Star Jewels stolen.\nFinal score: ${game.score} · total time ${Math.floor(game.totalTime / 60)}:${String(Math.floor(game.totalTime % 60)).padStart(2, '0')}\n` +
    `Rank: ${rank}`,
    'Play again',
    true,
  );
}

function showPause() {
  setOverlay('⏸ Paused', 'The museum holds its breath…', 'Resume (P)');
}

function startLevel(index, keepScore) {
  loadLevel(index, keepScore);
  game.mode = 'playing';
  hideOverlay();
  sound.ensure();
}

overlayButton.addEventListener('click', () => {
  sound.click();
  if (game.mode === 'title' || game.mode === 'victory') startLevel(0, false);
  else if (game.mode === 'clear') startLevel(game.levelIndex + 1, true);
  else if (game.mode === 'caught') startLevel(game.levelIndex, true);
  else if (game.mode === 'paused') { game.mode = 'playing'; hideOverlay(); }
});

document.getElementById('pause-button').addEventListener('click', () => togglePause());
document.getElementById('restart-button').addEventListener('click', () => restartLevel());
soundButton.addEventListener('click', () => toggleSound());

function togglePause() {
  if (game.mode === 'playing') { game.mode = 'paused'; showPause(); }
  else if (game.mode === 'paused') { game.mode = 'playing'; hideOverlay(); }
}
function restartLevel() {
  if (game.mode === 'title') return;
  game.score = game.levelStartScore;
  startLevel(game.levelIndex, true);
}
function toggleSound() {
  const on = sound.toggle();
  soundButton.textContent = on ? 'Sound: on (M)' : 'Sound: off (M)';
}

input.on('pause', togglePause);
input.on('restart', restartLevel);
input.on('mute', toggleSound);
input.on('confirm', () => {
  if (game.mode !== 'playing' && !overlay.classList.contains('hidden')) overlayButton.click();
});

// ---------- update ----------

function update(dt) {
  game.t += dt;
  if (game.banner) {
    game.banner.ttl -= dt;
    if (game.banner.ttl <= 0) game.banner = null;
  }
  for (const p of game.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 160 * dt;
    p.life -= dt;
  }
  game.particles = game.particles.filter((p) => p.life > 0);

  if (game.mode !== 'playing') return;
  game.time += dt;

  // Screenshot scenes freeze the player too, so a placed sneak pose and
  // facing survive to the captured frame instead of being overwritten
  // by live input.
  if (!game.shotFrozen) movePlayer(dt);
  for (const g of game.guards) updateGuard(g, dt, game.level, game.player, game.shotFrozen);
  // Guard footsteps: every stride-length of patrol movement makes a soft
  // step, panned and faded by where the guard stands relative to you.
  if (!game.shotFrozen) {
    for (const g of game.guards) {
      g.stepAcc += dist(g.prevX, g.prevY, g.x, g.y);
      g.prevX = g.x; g.prevY = g.y;
      if (g.stepAcc >= 36) {
        g.stepAcc = 0;
        const d = dist(g.x, g.y, game.player.x, game.player.y);
        const pan = clamp((g.x - game.player.x) / 280, -1, 1);
        sound.guardStep(d, pan, g.id);
      }
    }
  }

  game.detection = Math.max(0, ...game.guards.map((g) => g.alert));
  const anySuspicious = game.guards.some((g) => g.state === 'suspicious');
  if (anySuspicious) {
    game.everSuspicious = true;
    if (!game.suspiciousPinged) { sound.suspicious(); game.suspiciousPinged = true; }
  } else if (game.detection < 0.1) {
    game.suspiciousPinged = false;
  }

  if (game.detection >= CAUGHT_AT) {
    game.timesSeen += 1;
    game.mode = 'caught';
    sound.alert();
    sound.caught();
    burst(game.player.x, game.player.y, '#ff5252', 22, 150);
    showCaught();
    return;
  }
  checkObjectives();
}

function sceneState() {
  return {
    level: game.level,
    view: game.view,
    t: game.t,
    mode: game.mode,
    player: game.player,
    guards: game.guards,
    jewel: game.jewel,
    coins: game.coins,
    particles: game.particles,
    levelName: game.level.name,
    levelIndex: game.levelIndex,
    levelCount: LEVELS.length,
    par: game.level.par,
    time: game.time,
    score: game.score,
    timesSeen: game.timesSeen,
    detection: game.detection,
    hasJewel: game.player.hasJewel,
    banner: game.banner,
    objective: game.player.hasJewel
      ? 'Objective: reach the glowing EXIT — stay unseen!'
      : 'Objective: steal the 💎 Star Jewel, then escape.',
  };
}

let lastTs = performance.now();
function frame(ts) {
  const rawDt = (ts - lastTs) / 1000;
  const dt = Number.isFinite(rawDt) ? clamp(rawDt, 0, 0.05) : 0;
  lastTs = ts;
  update(dt);
  drawScene(ctx, sceneState());
  requestAnimationFrame(frame);
}

// ---------- screenshot scenes (?shot=…) ----------
// Each scene freezes a hand-placed moment so screenshots are deterministic:
// guards and the player stand exactly where the story needs them.

function placeGuard(g, tx, ty, angle, alert = 0) {
  const c = tileCenter(tx, ty);
  g.x = c.x; g.y = c.y; g.angle = angle; g.alert = alert;
  g.state = alert >= 0.999 ? 'alert' : alert >= 0.35 ? 'suspicious' : 'calm';
  g.seesPlayer = alert > 0;
}

function placePlayer(tx, ty, angle = 0, sneaking = false, hasJewel = false) {
  const c = tileCenter(tx, ty);
  game.player.x = c.x; game.player.y = c.y;
  game.player.angle = angle;
  game.player.sneaking = sneaking;
  game.player.moving = false;
  game.player.hasJewel = hasJewel;
  if (hasJewel && game.jewel) { game.jewel.taken = true; game.level.exitOpen = true; }
}

function applyShot(name) {
  game.shotFrozen = true;
  game.mode = 'playing';
  hideOverlay();
  game.score = 1250;
  game.time = 23;
  if (name === 'cover') {
    // Cover: The Vault Wing mid-heist — all five guards on patrol, cones
    // clipped by cover, patrol routes dashed on the floor, jewel glittering
    // top-right, locked EXIT bottom-right, thief sneaking past a statue.
    loadLevel(2, true);
    game.score = 2100; game.time = 58;
    placeGuard(game.guards[0], 12, 2, 0);
    placeGuard(game.guards[1], 22, 9, -Math.PI / 2);
    placeGuard(game.guards[2], 16, 15, Math.PI);
    placeGuard(game.guards[3], 27, 9, Math.PI);
    placeGuard(game.guards[4], 10, 9, 0);
    placePlayer(14, 10, 0.25, true);
    showBanner('Learn the patrols — slip between the cones', 99);
  } else if (name === 'hidden') {
    // The thief crouches behind a crate while a cone washes over it.
    loadLevel(0, true);
    game.score = 700; game.time = 31;
    placeGuard(game.guards[0], 12, 3, Math.PI / 2);
    placeGuard(game.guards[1], 24, 5, Math.PI / 2);
    // crate at (11,5): player just below it, inside cone range but hidden
    placePlayer(11, 6, -Math.PI / 2, true);
    showBanner('Hidden: the cone washes over the crate', 99);
  } else if (name === 'alert') {
    // Caught in the open: meter nearly full, guard suspicious.
    loadLevel(1, true);
    game.score = 1800; game.time = 47;
    placeGuard(game.guards[0], 12, 6, Math.PI / 2, 0.82);
    placeGuard(game.guards[1], 20, 8, -Math.PI / 2, 0.2);
    placeGuard(game.guards[2], 28, 8, Math.PI, 0);
    placeGuard(game.guards[3], 11, 12, 0, 0);
    placePlayer(12, 8, -Math.PI / 2, false);
    game.detection = 0.82;
    game.timesSeen = 1;
    game.everSuspicious = true;
    showBanner('⚠ Spotted! Break line of sight — now!', 99);
  } else if (name === 'clear') {
    // Jewel in hand, one step from the open exit beacon in the Vault Wing;
    // every guard is behind the thief, facing away.
    loadLevel(2, true);
    game.score = 3400; game.time = 88;
    placeGuard(game.guards[0], 12, 2, 0);
    placeGuard(game.guards[1], 22, 12, -Math.PI / 2);
    placeGuard(game.guards[2], 16, 15, Math.PI);
    placeGuard(game.guards[3], 27, 9, -Math.PI / 2);
    placeGuard(game.guards[4], 10, 9, Math.PI);
    placePlayer(28, 15, 0, false, true);
    const ec = tileCenter(game.level.exit.tx, game.level.exit.ty);
    burst(ec.x, ec.y, '#39e6a3', 26, 160);
    burst(game.player.x, game.player.y, '#ffd76a', 18, 120);
    showBanner('💎 Jewel in hand — EXIT open!', 99);
  } else if (name === 'title') {
    loadLevel(0, true);
    game.shotFrozen = false;
    showTitle();
  }
}

// ---------- test hooks (automated play-test) ----------

window.__stealth = {
  state() {
    return {
      mode: game.mode,
      levelIndex: game.levelIndex,
      score: game.score,
      time: game.time,
      detection: game.detection,
      timesSeen: game.timesSeen,
      hasJewel: game.player?.hasJewel ?? false,
      exitOpen: game.level?.exitOpen ?? false,
      player: game.player ? { x: game.player.x, y: game.player.y, moving: game.player.moving, sneaking: game.player.sneaking } : null,
      guards: game.guards.map((g) => ({ x: g.x, y: g.y, angle: g.angle, alert: g.alert, seesPlayer: g.seesPlayer, state: g.state })),
      jewel: game.jewel ? { x: game.jewel.x, y: game.jewel.y, taken: game.jewel.taken } : null,
      exit: game.level?.exit ? tileCenter(game.level.exit.tx, game.level.exit.ty) : null,
    };
  },
  start(index = 0) { startLevel(index, false); },
  teleport(tx, ty) {
    const c = tileCenter(tx, ty);
    game.player.x = c.x; game.player.y = c.y;
    game.player.vx = 0; game.player.vy = 0;
  },
  teleportPx(x, y) {
    game.player.x = x; game.player.y = y;
    game.player.vx = 0; game.player.vy = 0;
  },
  setGuard(i, tx, ty, angle) { placeGuard(game.guards[i], tx, ty, angle, game.guards[i].alert); },
  guardSees(i) { return canSee(game.level, game.guards[i], game.player.x, game.player.y); },
  tileCenter,
  levels: LEVELS.length,
};

// ---------- boot ----------

loadLevel(0, false);
if (SHOT) applyShot(SHOT);
else showTitle();
requestAnimationFrame(frame);
