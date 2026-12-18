// Moonlit Museum Heist v3 — game loop and state.
//
// You are a cat burglar working four wings of a moonlit museum. Each wing
// holds one Star Jewel: lift it and slip out the EXIT unseen. Guards patrol
// with flashlight cones that cover and walls clip honestly; laser traps
// blink across the doorways and scream when crossed; and a pocketful of
// decoy coins can pull a guard off its route at the perfect moment.
//
// 4 Wings · 17 Guards · 10 Laser Traps · 3 Decoy Coins per Wing
// Slip past vision cones, trip no lasers, and bait guards with decoy coins.

import {
  VIEW_W, VIEW_H, TILE, PLAYER_R, PLAYER_SPEED, SNEAK_SPEED, PLAYER_TURN_SMOOTH,
  CAUGHT_AT, SCORE, DECOYS_PER_WING, LASER_TRIP_DETECTION, clamp, dist,
} from './config.js';
import { LEVELS, STATS, statsLine, TWIST_LINE, parseLevel, isSolid } from './levels.js';
import { makeGuard, updateGuard, canSee, sendToInvestigate, tileCenter } from './guards.js';
import { makeLaserSystem, updateLasers, laserStateAt, alarmActive } from './lasers.js';
import { makeDecoySystem, throwDecoy, updateDecoys, placeLandedDecoy } from './decoys.js';
import { Input } from './input.js';
import { SoundBank } from './sound.js';
import { computeView, toWorld, drawScene } from './render.js';

const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');
const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlayStats = document.getElementById('overlay-stats');
const overlayTwist = document.getElementById('overlay-twist');
const overlayText = document.getElementById('overlay-text');
const overlayButton = document.getElementById('overlay-button');
const levelButtons = document.getElementById('level-buttons');
const soundButton = document.getElementById('sound-button');
const decoyButton = document.getElementById('decoy-button');

const input = new Input(canvas, VIEW_W, VIEW_H);
const sound = new SoundBank();

const params = new URLSearchParams(location.search);
const SHOT = params.get('shot'); // deterministic screenshot scenes

const game = {
  mode: 'title', // title | playing | paused | caught | clear | victory
  levelIndex: 0,
  unlocked: 1,
  level: null,
  view: null,
  player: null,
  guards: [],
  lasers: null,
  decoys: null,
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
  decoyHinted: false,
  shotFrozen: false,
  lastClear: null,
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
  game.guards = game.level.guards.map((def, i) => makeGuard(def, i));
  game.lasers = makeLaserSystem(game.level);
  game.decoys = makeDecoySystem();
  game.jewel = game.level.jewel
    ? { ...tileCenter(game.level.jewel.tx, game.level.jewel.ty), taken: false }
    : null;
  game.coins = game.level.coins.map((c) => ({ ...tileCenter(c.tx, c.ty), taken: false }));
  game.particles = [];
  game.time = 0;
  game.timesSeen = 0;
  game.everSuspicious = false;
  game.detection = 0;
  game.suspiciousPinged = false;
  if (!keepScore) { game.score = 0; game.totalTime = 0; }
  game.levelStartScore = game.score;
  const laserNote = game.lasers.beams.length > 0 ? ` · ${game.lasers.beams.length} laser traps` : '';
  showBanner(`${game.level.name} — steal the 💎, reach EXIT${laserNote}`);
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

// ---------- movement ----------

function circleHitsSolid(x, y, r) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return true;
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
  const k = clamp(PLAYER_TURN_SMOOTH * dt, 0, 1);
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

// ---------- decoys and lasers ----------

function tryThrowDecoy() {
  if (game.mode !== 'playing' || game.shotFrozen) return;
  const target = input.takeDecoyTarget();
  const toward = target ? toWorld(game.view, target.x, target.y) : null;
  if (throwDecoy(game.decoys, game.level, game.player, toward)) {
    sound.decoyThrow();
  } else {
    sound.decoyEmpty();
    if (game.decoys.left <= 0) showBanner('🪙 No decoy coins left in this wing!', 2.0);
  }
}

function onDecoyLanded(event) {
  sound.decoyClink();
  burst(event.landed.x, event.landed.y, '#ffe27a', 10, 100);
  if (event.baited && !game.decoyHinted) {
    game.decoyHinted = true;
    showBanner('🪙 Clink! A guard is coming to look — slip past now!', 2.6);
  }
}

function onLaserTrip(trip) {
  sound.laserTrip();
  burst(trip.x, trip.y, '#ff5252', 22, 170);
  showBanner('🚨 LASER TRIPPED! Guards are coming — break away!', 2.6);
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
  const cleanHands = game.lasers.trips === 0;
  game.score += SCORE.levelClear + timeBonus
    + (ghost ? SCORE.ghostBonus : unseen ? SCORE.unseenBonus : 0)
    + (cleanHands ? SCORE.cleanHandsBonus : 0);
  game.totalTime += game.time;
  sound.clear();
  const e = tileCenter(game.level.exit.tx, game.level.exit.ty);
  burst(e.x, e.y, '#39e6a3', 34, 190);
  burst(game.player.x, game.player.y, '#ffe9a8', 20, 140);
  game.unlocked = Math.max(game.unlocked, Math.min(LEVELS.length, game.levelIndex + 2));
  game.lastClear = { timeBonus, ghost, unseen, cleanHands, time: game.time, trips: game.lasers.trips };
  if (game.levelIndex >= LEVELS.length - 1) {
    game.mode = 'victory';
    showVictory();
  } else {
    game.mode = 'clear';
    showClear();
  }
}

function rankFor(score, seen) {
  if (seen === 0 && score >= 7800) return 'S — Phantom of the Museum';
  if (score >= 6200) return 'A — Master Thief';
  if (score >= 4600) return 'B — Smooth Operator';
  if (score >= 3000) return 'C — Lucky Burglar';
  return 'D — Noisy but out';
}

// ---------- overlays ----------

function setOverlay(title, text, buttonLabel, showLevels = false) {
  overlayTitle.textContent = title;
  overlayStats.textContent = statsLine();
  overlayTwist.textContent = TWIST_LINE;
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

function hideOverlay() {
  overlay.classList.add('hidden');
}

function fmtClock(sec) {
  return `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
}

function showTitle() {
  game.mode = 'title';
  setOverlay(
    '🌙 Moonlit Museum Heist',
    'Four wings. One Star Jewel each. Guards, cones and laser beams everywhere.\n' +
    'Stay out of the yellow vision cones — hide behind crates, statues and plants, hold Shift to sneak. ' +
    'Red laser beams blink: cross only while dark, or the alarm sends guards running. ' +
    'Toss a decoy coin (Q, or right-click) to pull a guard off patrol, then slip out the EXIT with the jewel.\n' +
    'If a detection meter fills, you are caught!',
    'Start the heist',
    true,
  );
}

function showClear() {
  const c = game.lastClear;
  const lines = [
    `${game.level.name} — time ${fmtClock(c.time)} (par ${game.level.par}s, time bonus +${c.timeBonus})`,
    c.ghost ? '👻 Ghost! Never even suspected. +600' : c.unseen ? '✨ Unseen bonus +300' : `Spotted ×${game.timesSeen} — still out!`,
    c.cleanHands ? '👐 Clean hands — no laser tripped. +200' : `Lasers tripped ×${c.trips} — the beams remember.`,
    `Score so far: ${game.score} · decoys left: ${game.decoys.left}`,
  ];
  setOverlay('🎉 Wing cleared!', lines.join('\n'), 'Next wing →');
}

function showCaught() {
  setOverlay(
    '🚨 Caught!',
    `A guard spotted you in ${game.level.name}.\n` +
    'Tip: break line of sight behind cover and let the meter drain, sneak with Shift to slow it, ' +
    'time the laser beams, or toss a decoy coin (Q) to pull a guard away.',
    'Try again (R)',
  );
}

function showVictory() {
  const rank = rankFor(game.score, game.timesSeen);
  setOverlay(
    '🏆 The perfect heist!',
    `All ${STATS.wings} Star Jewels stolen — ${STATS.guards} guards outwitted, ${STATS.lasers} laser traps slipped.\n` +
    `Final score: ${game.score} · total time ${fmtClock(game.totalTime)}\n` +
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
  game.shotFrozen = false;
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
decoyButton.addEventListener('click', () => tryThrowDecoy());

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
input.on('decoy', tryThrowDecoy);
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
  if (game.shotFrozen) return; // screenshot scenes hold their pose

  movePlayer(dt);

  const decoyEvent = updateDecoys(game.decoys, dt, game.guards, game.level);
  if (decoyEvent) onDecoyLanded(decoyEvent);

  const trip = updateLasers(game.lasers, dt, game.player, game.guards, game.level);
  if (trip) onLaserTrip(trip);

  const alertFloor = alarmActive(game.lasers) ? LASER_TRIP_DETECTION : 0;
  for (const g of game.guards) updateGuard(g, dt, game.level, game.player, false, alertFloor);

  // Guard footsteps: every stride-length of patrol movement makes a soft
  // step, panned and faded by where the guard stands relative to you.
  for (const g of game.guards) {
    g.stepAcc += dist(g.prevX, g.prevY, g.x, g.y);
    g.prevX = g.x;
    g.prevY = g.y;
    if (g.stepAcc >= 36) {
      g.stepAcc = 0;
      const d = dist(g.x, g.y, game.player.x, game.player.y);
      const pan = clamp((g.x - game.player.x) / 280, -1, 1);
      sound.guardStep(d, pan, g.id);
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
    lasers: game.lasers,
    decoys: game.decoys,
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
    alarm: alarmActive(game.lasers),
    laserTrips: game.lasers.trips,
    decoysLeft: game.decoys.left,
    decoysTotal: DECOYS_PER_WING,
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
// guards, beams and coins stand exactly where the story needs them.

function placeGuard(g, tx, ty, angle, alert = 0) {
  const c = tileCenter(tx, ty);
  g.x = c.x;
  g.y = c.y;
  g.angle = angle;
  g.alert = alert;
  g.state = alert >= 0.999 ? 'alert' : alert >= 0.35 ? 'suspicious' : 'calm';
  g.seesPlayer = alert > 0.5;
  g.mode = 'patrol';
  g.marker = g.state === 'alert' ? '!' : g.state === 'suspicious' ? '?' : null;
  g.prevX = g.x;
  g.prevY = g.y;
}

function poseInvestigate(g, tx, ty, kind) {
  const c = tileCenter(tx, ty);
  sendToInvestigate(g, game.level, c.x, c.y, kind, 2);
  g.marker = kind === 'alarm' ? '!' : '?';
}

function placePlayer(tx, ty, angle = 0, sneaking = false, hasJewel = false) {
  const c = tileCenter(tx, ty);
  game.player.x = c.x;
  game.player.y = c.y;
  game.player.angle = angle;
  game.player.sneaking = sneaking;
  game.player.moving = false;
  game.player.hasJewel = hasJewel;
  if (hasJewel && game.jewel) {
    game.jewel.taken = true;
    game.level.exitOpen = true;
  }
}

function refreshLaserFlags(clock) {
  game.lasers.clock = clock;
  for (const beam of game.lasers.beams) {
    const state = laserStateAt(beam, clock);
    beam.lit = game.lasers.forceLit || state.lit;
    beam.untilChange = state.untilChange;
  }
}

function applyShot(name) {
  game.shotFrozen = true;
  if (name === 'cover') {
    // The Laser Vault mid-heist: every beam lit, a decoy coin baiting the
    // west guard off patrol, the thief sneaking below it toward the vault.
    loadLevel(3, true);
    game.mode = 'playing';
    hideOverlay();
    game.score = 2600;
    game.time = 64;
    game.lasers.forceLit = true;
    refreshLaserFlags(0);
    game.decoys.left = DECOYS_PER_WING - 1;
    const coinAt = tileCenter(10, 6);
    placeLandedDecoy(game.decoys, coinAt.x, coinAt.y);
    placeGuard(game.guards[0], 16, 3, Math.PI / 2);
    placeGuard(game.guards[1], 7, 6, 0, 0.18);
    poseInvestigate(game.guards[1], 10, 6, 'decoy');
    placeGuard(game.guards[2], 14, 8, 0);
    placeGuard(game.guards[3], 16, 13, -Math.PI / 2);
    placeGuard(game.guards[4], 27, 8, Math.PI / 2);
    placeGuard(game.guards[5], 27, 16, Math.PI);
    placePlayer(11, 10, 0.2, true);
    game.detection = 0.18;
    showBanner('Bait the guard — slip the lasers', 99);
  } else if (name === 'title') {
    // Title screen over Gallery One, stats line and twist in full view.
    loadLevel(0, true);
    placeGuard(game.guards[0], 14, 3, Math.PI / 2);
    placeGuard(game.guards[1], 26, 9, -Math.PI / 2);
    placePlayer(1, 1, 0);
    showTitle();
  } else if (name === 'alert') {
    // The north vault beam just tripped: alarm lights up, two guards
    // converging on the thief, the vault lookout's meter nearly full.
    loadLevel(3, true);
    game.mode = 'playing';
    hideOverlay();
    game.score = 3100;
    game.time = 71;
    game.lasers.forceLit = true;
    refreshLaserFlags(0);
    game.lasers.alarmLeft = 2.6;
    game.lasers.trips = 1;
    placeGuard(game.guards[0], 15, 3, Math.PI / 2, 0.6);
    poseInvestigate(game.guards[0], 17, 5, 'alarm');
    placeGuard(game.guards[1], 6, 6, 0, 0.3);
    placeGuard(game.guards[2], 14, 8, -Math.PI / 2, 0.78);
    placeGuard(game.guards[3], 16, 12, -Math.PI / 2, 0.55);
    poseInvestigate(game.guards[3], 17, 5, 'alarm');
    placeGuard(game.guards[4], 27, 9, Math.PI, 0.2);
    placeGuard(game.guards[5], 26, 16, -Math.PI / 2);
    placePlayer(17, 5, Math.PI / 2, false);
    game.detection = 0.78;
    game.timesSeen = 1;
    game.everSuspicious = true;
    burst(game.player.x, game.player.y, '#ff5252', 14, 130);
    showBanner('🚨 LASER TRIPPED — break away!', 99);
  } else if (name === 'victory') {
    // Jewel in hand at the open EXIT, the vault behind, rank on screen.
    loadLevel(3, true);
    game.score = 8600;
    game.totalTime = 342;
    game.time = 96;
    game.decoys.left = 1;
    refreshLaserFlags(0.2);
    placeGuard(game.guards[0], 14, 2, 0);
    placeGuard(game.guards[1], 6, 4, Math.PI / 2);
    placeGuard(game.guards[2], 14, 8, Math.PI);
    placeGuard(game.guards[3], 14, 14, Math.PI);
    placeGuard(game.guards[4], 27, 7, -Math.PI / 2);
    placeGuard(game.guards[5], 25, 16, 0);
    placePlayer(27, 13, 0, false, true);
    const ec = tileCenter(game.level.exit.tx, game.level.exit.ty);
    burst(ec.x, ec.y, '#39e6a3', 26, 160);
    burst(game.player.x, game.player.y, '#ffd76a', 18, 120);
    game.mode = 'victory';
    showVictory();
  }
}

// ---------- test hooks (automated play-test) ----------

window.__stealth = {
  state() {
    return {
      mode: game.mode,
      levelIndex: game.levelIndex,
      levelCount: LEVELS.length,
      score: game.score,
      time: game.time,
      detection: game.detection,
      timesSeen: game.timesSeen,
      hasJewel: game.player?.hasJewel ?? false,
      exitOpen: game.level?.exitOpen ?? false,
      player: game.player
        ? { x: game.player.x, y: game.player.y, angle: game.player.angle, moving: game.player.moving, sneaking: game.player.sneaking }
        : null,
      guards: game.guards.map((g) => ({
        x: g.x, y: g.y, angle: g.angle, alert: g.alert, seesPlayer: g.seesPlayer,
        state: g.state, mode: g.mode, marker: g.marker, investigateKind: g.investigateKind,
      })),
      jewel: game.jewel ? { x: game.jewel.x, y: game.jewel.y, taken: game.jewel.taken } : null,
      exit: game.level?.exit ? tileCenter(game.level.exit.tx, game.level.exit.ty) : null,
      lasers: game.lasers.beams.map((b) => ({
        lit: b.lit, untilChange: b.untilChange, ax: b.a.x, ay: b.a.y, bx: b.b.x, by: b.b.y,
      })),
      alarm: alarmActive(game.lasers),
      laserTrips: game.lasers.trips,
      decoysLeft: game.decoys.left,
      decoysTotal: DECOYS_PER_WING,
      decoyFlying: !!game.decoys.flying,
      landedDecoys: game.decoys.landed.map((c) => ({ x: c.x, y: c.y })),
      totals: { ...STATS },
      statsLine: statsLine(),
    };
  },
  start(index = 0, keepScore = false) { startLevel(index, keepScore); },
  next() { overlayButton.click(); },
  teleport(tx, ty) {
    const c = tileCenter(tx, ty);
    game.player.x = c.x;
    game.player.y = c.y;
    game.player.vx = 0;
    game.player.vy = 0;
  },
  teleportPx(x, y) {
    game.player.x = x;
    game.player.y = y;
    game.player.vx = 0;
    game.player.vy = 0;
  },
  setGuard(i, tx, ty, angle, alert) { placeGuard(game.guards[i], tx, ty, angle, alert ?? game.guards[i].alert); },
  guardSees(i) { return canSee(game.level, game.guards[i], game.player.x, game.player.y); },
  throwDecoy() { tryThrowDecoy(); },
  throwDecoyAt(x, y) { return throwDecoy(game.decoys, game.level, game.player, { x, y }); },
  setLaserClock(t) { refreshLaserFlags(t); },
  forceLasersLit(v) {
    game.lasers.forceLit = !!v;
    refreshLaserFlags(game.lasers.clock);
  },
  tileCenter,
  levels: LEVELS.length,
};

// ---------- boot ----------

loadLevel(0, false);
if (SHOT) applyShot(SHOT);
else showTitle();
requestAnimationFrame(frame);
