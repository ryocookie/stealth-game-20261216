// Guard behaviour and vision. A guard sees the player when three things are
// all true: the player is within range, inside the facing cone, and the
// straight line between them crosses no wall or cover tile. The drawn cone is
// the same test done ray by ray, so what you see is exactly what they see.

import {
  TILE, GUARD_SPEED, GUARD_TURN, VIEW_RANGE, VIEW_HALF_ANGLE, CONE_RAYS,
  DETECT_BASE, DETECT_SNEAK_MULT, DETECT_STILL_MULT, DETECT_DECAY,
  SUSPICIOUS_AT, clamp, angleDiff, dist,
} from './config.js';
import { isSolid } from './levels.js';

export function tileCenter(tx, ty) {
  return { x: tx * TILE + TILE / 2, y: ty * TILE + TILE / 2 };
}

// Sample along the segment every few pixels; blocked if any sample lands in
// a solid tile. The endpoints themselves sit in open tiles, so sampling the
// interior is enough.
export function lineBlocked(level, ax, ay, bx, by) {
  const d = dist(ax, ay, bx, by);
  const steps = Math.max(1, Math.ceil(d / 6));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const x = ax + (bx - ax) * t;
    const y = ay + (by - ay) * t;
    if (isSolid(level, Math.floor(x / TILE), Math.floor(y / TILE))) return true;
  }
  return false;
}

export function canSee(level, guard, px, py) {
  const d = dist(guard.x, guard.y, px, py);
  if (d > VIEW_RANGE) return false;
  const toPlayer = Math.atan2(py - guard.y, px - guard.x);
  if (Math.abs(angleDiff(toPlayer, guard.angle)) > VIEW_HALF_ANGLE) return false;
  return !lineBlocked(level, guard.x, guard.y, px, py);
}

// How far a single ray travels before it hits something solid (or runs out).
export function rayDistance(level, x, y, angle, maxDist = VIEW_RANGE) {
  const step = 5;
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  for (let d = step; d <= maxDist; d += step) {
    const rx = x + dx * d;
    const ry = y + dy * d;
    if (isSolid(level, Math.floor(rx / TILE), Math.floor(ry / TILE))) return d - step / 2;
  }
  return maxDist;
}

// The cone polygon: fan of ray endpoints clipped by the museum furniture.
export function conePolygon(level, guard) {
  const pts = [{ x: guard.x, y: guard.y }];
  for (let i = 0; i <= CONE_RAYS; i++) {
    const a = guard.angle - VIEW_HALF_ANGLE + (2 * VIEW_HALF_ANGLE * i) / CONE_RAYS;
    const d = rayDistance(level, guard.x, guard.y, a);
    pts.push({ x: guard.x + Math.cos(a) * d, y: guard.y + Math.sin(a) * d });
  }
  return pts;
}

export function makeGuard(def, index) {
  const g = {
    id: index,
    style: def.style,
    speed: GUARD_SPEED * (def.speed ?? 1),
    pauseTime: def.pause ?? 0,
    x: 0, y: 0, angle: 0,
    waypoints: (def.waypoints ?? []).map(([tx, ty]) => tileCenter(tx, ty)),
    wpIndex: 0,
    dir: 1,
    pauseLeft: 0,
    walkPhase: Math.random() * Math.PI * 2,
    alert: 0,          // this guard's share of detection, 0..1
    seesPlayer: false,
    state: 'calm',     // calm | suspicious | alert
    sweep: def.style === 'lookout'
      ? { base: def.base ?? 0, from: def.from ?? -0.8, to: def.to ?? 0.8, period: def.period ?? 5, t: Math.random() * 3 }
      : null,
  };
  if (def.style === 'lookout') {
    const c = tileCenter(def.at[0], def.at[1]);
    g.x = c.x; g.y = c.y;
    g.angle = g.sweep.base;
  } else if (g.waypoints.length) {
    g.x = g.waypoints[0].x;
    g.y = g.waypoints[0].y;
    const next = g.waypoints[1 % g.waypoints.length];
    g.angle = Math.atan2(next.y - g.y, next.x - g.x);
    g.wpIndex = 1 % g.waypoints.length;
  }
  return g;
}

function turnToward(g, targetAngle, dt) {
  const diff = angleDiff(targetAngle, g.angle);
  const maxTurn = GUARD_TURN * dt;
  g.angle += clamp(diff, -maxTurn, maxTurn);
  return Math.abs(diff) < 0.05;
}

export function updateGuard(g, dt, level, player, frozen) {
  if (frozen) { g.seesPlayer = false; return; }

  if (g.style === 'lookout') {
    g.sweep.t += dt;
    const k = (Math.sin((g.sweep.t / g.sweep.period) * Math.PI * 2) + 1) / 2;
    g.angle = g.sweep.base + g.sweep.from + (g.sweep.to - g.sweep.from) * k;
  } else if (g.waypoints.length) {
    if (g.pauseLeft > 0) {
      g.pauseLeft -= dt;
      // While paused at a turnaround, slowly scan left and right.
      g.angle += Math.sin(g.walkPhase * 0.7) * 0.5 * dt;
    } else {
      const target = g.waypoints[g.wpIndex];
      const d = dist(g.x, g.y, target.x, target.y);
      if (d < 4) {
        advanceWaypoint(g);
      } else {
        const want = Math.atan2(target.y - g.y, target.x - g.x);
        const facing = turnToward(g, want, dt);
        if (facing || Math.abs(angleDiff(want, g.angle)) < 0.5) {
          const step = Math.min(d, g.speed * dt);
          g.x += Math.cos(want) * step;
          g.y += Math.sin(want) * step;
          g.walkPhase += dt * 9;
        }
      }
    }
  }

  // Vision + detection. The meter rises faster up close, slower when the
  // player sneaks or holds still, and drains away when line of sight breaks.
  g.seesPlayer = canSee(level, g, player.x, player.y);
  if (g.seesPlayer) {
    const d = dist(g.x, g.y, player.x, player.y);
    const closeness = 1 - d / VIEW_RANGE; // 1 at arm's length, 0 at the edge
    let rate = DETECT_BASE * (0.35 + 1.15 * closeness * closeness);
    if (player.sneaking) rate *= DETECT_SNEAK_MULT;
    if (!player.moving) rate *= DETECT_STILL_MULT;
    g.alert = clamp(g.alert + rate * dt, 0, 1);
  } else {
    g.alert = clamp(g.alert - DETECT_DECAY * dt, 0, 1);
  }
  g.state = g.alert >= 0.999 ? 'alert' : g.alert >= SUSPICIOUS_AT ? 'suspicious' : 'calm';
}

function advanceWaypoint(g) {
  if (g.style === 'loop') {
    g.wpIndex = (g.wpIndex + 1) % g.waypoints.length;
  } else { // pingpong
    const atEnd = g.wpIndex === g.waypoints.length - 1;
    const atStart = g.wpIndex === 0;
    if (atEnd && g.dir > 0) { g.dir = -1; g.pauseLeft = g.pauseTime; }
    else if (atStart && g.dir < 0) { g.dir = 1; g.pauseLeft = g.pauseTime; }
    g.wpIndex = clamp(g.wpIndex + g.dir, 0, g.waypoints.length - 1);
  }
}
