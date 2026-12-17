// All drawing for Moonlit Museum Heist. The whole level is scaled to fit
// the canvas under the HUD strip, so a screenshot always shows the full
// gallery: floor plan, vision cones, cover, jewel and exit at a glance.

import { VIEW_W, VIEW_H, HUD_H, TILE, COLORS, fmtTime, clamp } from './config.js';
import { conePolygon } from './guards.js';
import { COVER_KIND } from './levels.js';

// Fit transform: world pixels -> canvas pixels.
export function computeView(level) {
  const worldW = level.w * TILE;
  const worldH = level.h * TILE;
  const scale = Math.min(VIEW_W / worldW, (VIEW_H - HUD_H) / worldH);
  const ox = (VIEW_W - worldW * scale) / 2;
  const oy = HUD_H + (VIEW_H - HUD_H - worldH * scale) / 2;
  return { scale, ox, oy, worldW, worldH };
}

export function toWorld(view, cx, cy) {
  return { x: (cx - view.ox) / view.scale, y: (cy - view.oy) / view.scale };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawTiles(ctx, level, t) {
  for (let y = 0; y < level.h; y++) {
    for (let x = 0; x < level.w; x++) {
      const ch = level.tiles[y][x];
      const px = x * TILE;
      const py = y * TILE;
      if (ch === '#') continue; // walls drawn later, above cones' floor layer
      const checker = (x + y) % 2 === 0;
      ctx.fillStyle = ch === ',' ? COLORS.carpet : checker ? COLORS.floorA : COLORS.floorB;
      ctx.fillRect(px, py, TILE, TILE);
      ctx.strokeStyle = 'rgba(10,16,44,0.35)';
      ctx.lineWidth = 1;
      ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
      if (ch === ',') {
        ctx.strokeStyle = COLORS.carpetEdge;
        ctx.strokeRect(px + 5.5, py + 5.5, TILE - 11, TILE - 11);
      }
      if (ch === 'E') drawExit(ctx, px, py, t, level.exitOpen);
    }
  }
}

function drawExit(ctx, px, py, t, open) {
  const pulse = 0.5 + 0.5 * Math.sin(t * 3.2);
  ctx.save();
  if (open) {
    const glow = ctx.createRadialGradient(px + 20, py + 20, 4, px + 20, py + 20, 52);
    glow.addColorStop(0, `rgba(57,230,163,${0.42 + 0.22 * pulse})`);
    glow.addColorStop(1, 'rgba(57,230,163,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(px - 32, py - 32, TILE + 64, TILE + 64);
  }
  // Big, high-contrast sign: readable even when the screenshot is shrunk.
  ctx.fillStyle = open ? '#0d5c3a' : '#3a4670';
  roundRect(ctx, px + 2, py + 2, TILE - 4, TILE - 4, 7);
  ctx.fill();
  ctx.strokeStyle = open ? '#5ff2b6' : '#b9c8f2';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = open ? '#d8fff0' : '#e6edff';
  ctx.font = 'bold 14px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('EXIT', px + 20, py + 14);
  ctx.font = '17px sans-serif';
  ctx.fillText(open ? '🚪' : '🔒', px + 20, py + 30);
  ctx.restore();
}

// Exit beacon, drawn above the floor once the jewel is lifted: a column of
// green light with expanding rings, so "escape is open" reads at a glance
// from anywhere in the gallery. Locked exits get a small steady marker.
function drawExitBeacon(ctx, level, t) {
  if (!level.exit) return;
  const cx = level.exit.tx * TILE + TILE / 2;
  const cy = level.exit.ty * TILE + TILE / 2;
  ctx.save();
  if (level.exitOpen) {
    // light column rising from the doorway
    const beam = ctx.createLinearGradient(cx, cy - 86, cx, cy + 10);
    beam.addColorStop(0, 'rgba(95,242,182,0)');
    beam.addColorStop(1, 'rgba(95,242,182,0.46)');
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(cx - 9, cy + 8);
    ctx.lineTo(cx - 20, cy - 86);
    ctx.lineTo(cx + 20, cy - 86);
    ctx.lineTo(cx + 9, cy + 8);
    ctx.closePath();
    ctx.fill();
    // two pulsing rings spreading across the floor
    for (let i = 0; i < 2; i++) {
      const phase = (t * 0.55 + i * 0.5) % 1;
      const r = 16 + phase * 56;
      ctx.strokeStyle = `rgba(95,242,182,${0.8 * (1 - phase)})`;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.ellipse(cx, cy + 6, r, r * 0.42, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(216,255,240,0.9)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(cx, cy + 6, 17, 8, 0, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    ctx.strokeStyle = 'rgba(185,200,242,0.55)';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.ellipse(cx, cy + 6, 18, 9, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.restore();
}

function drawWallsAndCover(ctx, level) {
  for (let y = 0; y < level.h; y++) {
    for (let x = 0; x < level.w; x++) {
      const ch = level.tiles[y][x];
      const px = x * TILE;
      const py = y * TILE;
      if (ch === '#') {
        ctx.fillStyle = COLORS.wall;
        ctx.fillRect(px, py, TILE, TILE);
        ctx.fillStyle = COLORS.wallTop;
        ctx.fillRect(px, py, TILE, 7);
        ctx.strokeStyle = COLORS.wallEdge;
        ctx.lineWidth = 1.5;
        ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
        ctx.fillStyle = 'rgba(255,255,255,0.10)';
        ctx.fillRect(px + 6, py + 12, 10, 4);
        ctx.fillRect(px + 24, py + 24, 10, 4);
      } else if (COVER_KIND[ch]) {
        drawCover(ctx, COVER_KIND[ch], px, py);
      }
    }
  }
}

function drawCover(ctx, kind, px, py) {
  ctx.save();
  // soft shadow so cover reads as a solid object you can hide behind
  ctx.fillStyle = 'rgba(4,8,24,0.35)';
  ctx.beginPath();
  ctx.ellipse(px + 21, py + 34, 16, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  if (kind === 'crate') {
    ctx.fillStyle = COLORS.crate;
    roundRect(ctx, px + 4, py + 4, 32, 32, 4);
    ctx.fill();
    ctx.strokeStyle = COLORS.crateDark;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(px + 4, py + 4); ctx.lineTo(px + 36, py + 36);
    ctx.moveTo(px + 36, py + 4); ctx.lineTo(px + 4, py + 36);
    ctx.stroke();
    ctx.strokeRect(px + 4, py + 17, 32, 1);
  } else if (kind === 'plant') {
    ctx.fillStyle = '#8a5a34';
    roundRect(ctx, px + 12, py + 24, 16, 12, 3);
    ctx.fill();
    ctx.fillStyle = COLORS.plant;
    for (const [dx, dy, r] of [[20, 14, 11], [11, 20, 8], [29, 20, 8], [20, 23, 9]]) {
      ctx.beginPath();
      ctx.arc(px + dx, py + dy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = COLORS.plantDark;
    ctx.beginPath();
    ctx.arc(px + 16, py + 16, 5, 0, Math.PI * 2);
    ctx.fill();
  } else { // statue on a pedestal
    ctx.fillStyle = COLORS.pedestal;
    roundRect(ctx, px + 8, py + 26, 24, 10, 3);
    ctx.fill();
    ctx.strokeStyle = COLORS.statueDark;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = COLORS.statue;
    ctx.beginPath(); // robed figure: head + tapered body
    ctx.arc(px + 20, py + 9, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(px + 13, py + 26);
    ctx.lineTo(px + 16, py + 14);
    ctx.lineTo(px + 24, py + 14);
    ctx.lineTo(px + 27, py + 26);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = COLORS.statueDark;
    ctx.stroke();
  }
  ctx.restore();
}

// Patrol routes, drawn faintly on the floor under the cones: dashed lines
// through each guard's waypoints (closed for loops), a dot on every
// waypoint, and for lookouts a thin arc marking the sweep they scan.
// Learning these routes is the game, so the floor itself teaches them.
function drawPatrolRoutes(ctx, guards) {
  ctx.save();
  ctx.lineWidth = 2;
  for (const g of guards) {
    if (g.sweep) {
      const a0 = g.sweep.base + g.sweep.from;
      const a1 = g.sweep.base + g.sweep.to;
      ctx.strokeStyle = 'rgba(150,190,255,0.38)';
      ctx.setLineDash([4, 5]);
      ctx.beginPath();
      ctx.arc(g.x, g.y, 58, a0, a1);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = 'rgba(150,190,255,0.20)';
      ctx.beginPath();
      ctx.moveTo(g.x, g.y);
      ctx.lineTo(g.x + Math.cos(a0) * 58, g.y + Math.sin(a0) * 58);
      ctx.moveTo(g.x, g.y);
      ctx.lineTo(g.x + Math.cos(a1) * 58, g.y + Math.sin(a1) * 58);
      ctx.stroke();
      continue;
    }
    if (!g.waypoints || g.waypoints.length < 2) continue;
    ctx.strokeStyle = 'rgba(150,190,255,0.34)';
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(g.waypoints[0].x, g.waypoints[0].y);
    for (let i = 1; i < g.waypoints.length; i++) ctx.lineTo(g.waypoints[i].x, g.waypoints[i].y);
    if (g.style === 'loop') ctx.closePath();
    ctx.stroke();
    ctx.setLineDash([]);
    for (const wp of g.waypoints) {
      ctx.fillStyle = 'rgba(190,215,255,0.55)';
      ctx.beginPath();
      ctx.arc(wp.x, wp.y, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(20,32,80,0.65)';
      ctx.beginPath();
      ctx.arc(wp.x, wp.y, 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawCone(ctx, level, guard) {
  const pts = conePolygon(level, guard);
  const alert = guard.state !== 'calm' || guard.alert > 0.05;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  const grad = ctx.createRadialGradient(guard.x, guard.y, 8, guard.x, guard.y, 252);
  if (alert) {
    grad.addColorStop(0, 'rgba(255,96,96,0.55)');
    grad.addColorStop(1, 'rgba(255,96,96,0.10)');
  } else {
    grad.addColorStop(0, 'rgba(255,220,110,0.52)');
    grad.addColorStop(1, 'rgba(255,220,110,0.10)');
  }
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = alert ? COLORS.coneEdgeAlert : COLORS.coneEdgeCalm;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.restore();
}

// Top-down character with readable facing: broad shoulders, a head pushed
// toward the facing side, then a guard's peaked cap or the thief's mask
// and trailing scarf. Drawn in local space where +x is "forward".
function drawPerson(ctx, x, y, angle, coat, skin, r, bob, sneaking, isGuard) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(4,8,24,0.42)';
  ctx.beginPath();
  ctx.ellipse(1, r * 0.9, r * 0.95, r * 0.34, 0, 0, Math.PI * 2);
  ctx.fill();
  const squash = sneaking ? 0.88 : 1;
  ctx.scale(1, squash);
  ctx.translate(0, bob);
  ctx.rotate(angle);
  ctx.strokeStyle = 'rgba(6,10,30,0.6)';
  ctx.lineWidth = 2;
  // shoulders: two bumps either side of the body, wider than the torso
  ctx.fillStyle = coat;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(-r * 0.08, side * r * 0.82, r * 0.46, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  // torso
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // chest shading so the front reads against the back
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.beginPath();
  ctx.arc(r * 0.18, 0, r * 0.62, -1.15, 1.15);
  ctx.closePath();
  ctx.fill();
  // head, offset forward
  const hx = r * 0.52;
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.arc(hx, 0, r * 0.44, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  if (isGuard) {
    // peaked cap: navy dome + brim sticking out over the face + gold badge
    ctx.fillStyle = '#27335f';
    ctx.beginPath();
    ctx.arc(hx, 0, r * 0.47, -Math.PI * 0.62, Math.PI * 0.62);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(hx + r * 0.44, 0, r * 0.30, r * 0.40, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffd76a';
    ctx.beginPath();
    ctx.arc(hx + r * 0.10, 0, r * 0.13, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // thief: dark mask band with eye slits + a bright scarf trailing behind
    ctx.fillStyle = '#ff6b9d';
    ctx.beginPath();
    ctx.moveTo(-r * 0.55, -r * 0.30);
    ctx.lineTo(-r * 1.35, -r * 0.55);
    ctx.lineTo(-r * 1.05, 0);
    ctx.lineTo(-r * 1.35, r * 0.55);
    ctx.lineTo(-r * 0.55, r * 0.30);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#123332';
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.arc(hx, 0, r * 0.44, -0.95, 0.95);
    ctx.stroke();
    ctx.fillStyle = '#123332';
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(hx + r * 0.30, side * r * 0.17, r * 0.07, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawGuard(ctx, g, t) {
  const bob = Math.sin(g.walkPhase) * 1.6;
  drawPerson(ctx, g.x, g.y, g.angle, COLORS.guardCoat, '#ffd9c9', 14, bob, false, true);
  // flashlight dot at the cone origin
  ctx.fillStyle = '#fff3b0';
  ctx.beginPath();
  ctx.arc(g.x + Math.cos(g.angle) * 12, g.y + Math.sin(g.angle) * 12, 3, 0, Math.PI * 2);
  ctx.fill();
  // suspicion / alert marker + per-guard meter
  if (g.alert > 0.03) {
    const bx = g.x;
    const by = g.y - 30;
    ctx.save();
    ctx.fillStyle = 'rgba(8,12,34,0.8)';
    roundRect(ctx, bx - 17, by - 9, 34, 9, 4);
    ctx.fill();
    ctx.fillStyle = g.alert > 0.65 ? '#ff5252' : '#ffb84d';
    roundRect(ctx, bx - 15, by - 7, 30 * clamp(g.alert, 0, 1), 5, 2);
    ctx.fill();
    ctx.font = 'bold 17px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = g.state === 'alert' ? '#ff5252' : '#ffd76a';
    ctx.strokeStyle = 'rgba(6,10,30,0.8)';
    ctx.lineWidth = 3;
    const mark = g.state === 'alert' ? '!' : '?';
    const wob = Math.sin(t * 8) * 1.5;
    ctx.strokeText(mark, bx, by - 14 + wob);
    ctx.fillText(mark, bx, by - 14 + wob);
    ctx.restore();
  }
}

function drawPlayer(ctx, p, t) {
  const bob = p.moving ? Math.sin(p.walkPhase) * 1.8 : Math.sin(t * 2.2) * 0.7;
  drawPerson(ctx, p.x, p.y, p.angle, COLORS.playerCoat, '#ffe9c9', 13, bob, p.sneaking, false);
  if (p.hasJewel) { // the jewel glints in the thief's hand
    const jx = p.x + Math.cos(p.angle) * 15;
    const jy = p.y + Math.sin(p.angle) * 15;
    ctx.fillStyle = COLORS.jewel;
    ctx.save();
    ctx.translate(jx, jy);
    ctx.rotate(Math.PI / 4);
    ctx.fillRect(-4, -4, 8, 8);
    ctx.restore();
  }
  if (p.sneaking) {
    ctx.fillStyle = 'rgba(190,220,255,0.85)';
    ctx.font = '11px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('sneaking', p.x, p.y - 22);
  }
}

function drawJewel(ctx, jewel, t) {
  if (!jewel || jewel.taken) return;
  const pulse = 0.5 + 0.5 * Math.sin(t * 3.6);
  ctx.save();
  const glow = ctx.createRadialGradient(jewel.x, jewel.y, 2, jewel.x, jewel.y, 40);
  glow.addColorStop(0, `rgba(255,215,106,${0.45 + 0.25 * pulse})`);
  glow.addColorStop(1, 'rgba(255,215,106,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(jewel.x - 40, jewel.y - 40, 80, 80);
  // pedestal light ring on the floor + orbiting sparkles, so the prize
  // glitters from across the room
  ctx.strokeStyle = `rgba(255,215,106,${0.55 + 0.3 * pulse})`;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.ellipse(jewel.x, jewel.y + 13, 22 + 3 * pulse, 8 + pulse, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#fff3b0';
  for (let i = 0; i < 4; i++) {
    const a = t * 1.7 + (i * Math.PI) / 2;
    const sx = jewel.x + Math.cos(a) * 24;
    const sy = jewel.y + Math.sin(a) * 13 - 6;
    const s = 2.2 + 1.6 * Math.abs(Math.sin(t * 3 + i * 1.7));
    ctx.beginPath();
    ctx.moveTo(sx, sy - s * 1.8);
    ctx.lineTo(sx + s * 0.45, sy - s * 0.45);
    ctx.lineTo(sx + s * 1.8, sy);
    ctx.lineTo(sx + s * 0.45, sy + s * 0.45);
    ctx.lineTo(sx, sy + s * 1.8);
    ctx.lineTo(sx - s * 0.45, sy + s * 0.45);
    ctx.lineTo(sx - s * 1.8, sy);
    ctx.lineTo(sx - s * 0.45, sy - s * 0.45);
    ctx.closePath();
    ctx.fill();
  }
  // display case
  ctx.fillStyle = 'rgba(160,190,255,0.16)';
  roundRect(ctx, jewel.x - 15, jewel.y - 15, 30, 30, 5);
  ctx.fill();
  ctx.strokeStyle = 'rgba(200,220,255,0.75)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  // diamond
  ctx.translate(jewel.x, jewel.y + Math.sin(t * 2.4) * 2);
  ctx.fillStyle = COLORS.jewel;
  ctx.beginPath();
  ctx.moveTo(0, -11);
  ctx.lineTo(8, -3);
  ctx.lineTo(0, 11);
  ctx.lineTo(-8, -3);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#b8860b';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-8, -3); ctx.lineTo(8, -3);
  ctx.moveTo(0, -11); ctx.lineTo(0, 11);
  ctx.stroke();
  ctx.restore();
  ctx.save();
  ctx.fillStyle = '#ffe9a8';
  ctx.font = 'bold 11px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('💎 STAR JEWEL', jewel.x, jewel.y - 24);
  ctx.restore();
}

function drawCoins(ctx, coins, t) {
  for (const c of coins) {
    if (c.taken) continue;
    const sq = Math.abs(Math.cos(t * 3 + c.x * 0.05));
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.scale(0.35 + 0.65 * sq, 1);
    ctx.fillStyle = COLORS.coin;
    ctx.beginPath();
    ctx.arc(0, 0, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#b8860b';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#8a6108';
    ctx.font = 'bold 10px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('$', 0, 0.5);
    ctx.restore();
  }
}

function drawParticles(ctx, particles) {
  for (const p of particles) {
    ctx.save();
    ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawHud(ctx, s) {
  ctx.save();
  ctx.fillStyle = 'rgba(8,13,36,0.92)';
  ctx.fillRect(0, 0, VIEW_W, HUD_H);
  ctx.strokeStyle = '#3b4f9e';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, HUD_H);
  ctx.lineTo(VIEW_W, HUD_H);
  ctx.stroke();

  ctx.textBaseline = 'middle';
  ctx.fillStyle = COLORS.hudText;
  ctx.font = 'bold 19px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`🌙 ${s.levelName}`, 16, 20);
  ctx.font = '13px "Trebuchet MS", sans-serif';
  ctx.fillStyle = COLORS.hudDim;
  ctx.fillText(s.objective, 16, 44);

  ctx.textAlign = 'right';
  ctx.fillStyle = COLORS.hudText;
  ctx.font = 'bold 19px "Trebuchet MS", sans-serif';
  ctx.fillText(`⏱ ${fmtTime(s.time)}   ⭐ ${s.score}`, VIEW_W - 16, 20);
  ctx.font = '13px "Trebuchet MS", sans-serif';
  ctx.fillStyle = COLORS.hudDim;
  const seenText = s.timesSeen === 0 ? 'never spotted ✨' : `spotted ×${s.timesSeen}`;
  ctx.fillText(`Level ${s.levelIndex + 1}/${s.levelCount} · ${seenText} · par ${fmtTime(s.par)}`, VIEW_W - 16, 44);

  // Detection meter in the middle.
  const mw = 260;
  const mx = VIEW_W / 2 - mw / 2;
  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.hudDim;
  ctx.font = '11px "Trebuchet MS", sans-serif';
  ctx.fillText(s.detection > 0.65 ? '⚠ ALMOST SEEN!' : s.detection > 0.05 ? '👁 detection' : '👁 unseen', VIEW_W / 2, 16);
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  roundRect(ctx, mx, 26, mw, 13, 6);
  ctx.fill();
  const det = clamp(s.detection, 0, 1);
  if (det > 0.005) {
    ctx.fillStyle = det > 0.65 ? '#ff5252' : det > 0.35 ? '#ffb84d' : '#ffd76a';
    roundRect(ctx, mx + 2, 28, (mw - 4) * det, 9, 4);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1;
  roundRect(ctx, mx, 26, mw, 13, 6);
  ctx.stroke();
  // jewel status chip
  ctx.font = 'bold 12px "Trebuchet MS", sans-serif';
  ctx.fillStyle = s.hasJewel ? '#8ff5c8' : '#ffd76a';
  ctx.fillText(s.hasJewel ? '💎 jewel in hand → EXIT open' : '💎 jewel still in its case', VIEW_W / 2, 52);
  ctx.restore();
}

function drawBanner(ctx, s) {
  if (!s.banner) return;
  ctx.save();
  ctx.globalAlpha = clamp(s.banner.ttl / 0.4, 0, 1);
  ctx.fillStyle = 'rgba(8,13,36,0.85)';
  const w = 560;
  roundRect(ctx, VIEW_W / 2 - w / 2, HUD_H + 14, w, 44, 12);
  ctx.fill();
  ctx.strokeStyle = '#ffd76a';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#ffe9a8';
  ctx.font = 'bold 17px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(s.banner.text, VIEW_W / 2, HUD_H + 37);
  ctx.restore();
}

function drawCaughtFlash(ctx, s) {
  if (s.mode !== 'caught') return;
  ctx.save();
  ctx.fillStyle = `rgba(255,40,40,${0.14 + 0.08 * Math.sin(s.t * 10)})`;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.restore();
}

export function drawScene(ctx, s) {
  const { level, view, t } = s;
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  ctx.fillStyle = '#070d24';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  ctx.save();
  ctx.translate(view.ox, view.oy);
  ctx.scale(view.scale, view.scale);
  drawTiles(ctx, level, t);
  drawPatrolRoutes(ctx, s.guards);
  for (const g of s.guards) drawCone(ctx, level, g);
  drawCoins(ctx, s.coins, t);
  drawJewel(ctx, s.jewel, t);
  drawWallsAndCover(ctx, level);
  drawExitBeacon(ctx, level, t);
  for (const g of s.guards) drawGuard(ctx, g, t);
  drawPlayer(ctx, s.player, t);
  drawParticles(ctx, s.particles);
  ctx.restore();

  // soft vignette for the moonlit mood
  const vig = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.42, VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.95);
  vig.addColorStop(0, 'rgba(2,4,14,0)');
  vig.addColorStop(1, 'rgba(2,4,14,0.42)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  drawCaughtFlash(ctx, s);
  drawHud(ctx, s);
  drawBanner(ctx, s);
}
