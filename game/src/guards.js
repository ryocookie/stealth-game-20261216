// Guard brains and eyes. A guard sees the thief only when all three hold:
// inside the flashlight range, inside the facing cone, and with no wall or
// cover tile crossing the straight line between them. The cone drawn on
// screen is that same test repeated ray by ray, so the picture never lies.
//
// Guards patrol until something pulls them off route: a decoy coin's clink
// or a tripped laser sends the nearest guards to investigate the spot.
// They pathfind across the tile grid, look around, then walk back to their
// patrol — a detour the thief can plan around, not a teleporting threat.

import {
  TILE, GUARD_SPEED, GUARD_TURN, INVESTIGATE_SPEED_MULT,
  VIEW_RANGE, VIEW_HALF_ANGLE, CONE_RAYS,
  DETECT_BASE, DETECT_SNEAK_MULT, DETECT_STILL_MULT, DETECT_DECAY,
  SUSPICIOUS_AT, clamp, angleDiff, dist,
} from './config.js';
import { isSolid } from './levels.js';

export function tileCenter(tx, ty) {
  return { x: tx * TILE + TILE / 2, y: ty * TILE + TILE / 2 };
}

function tileOf(x, y) {
  return { tx: Math.floor(x / TILE), ty: Math.floor(y / TILE) };
}

// Walk the segment in small steps; any sample inside a solid tile blocks it.
export function sightBlocked(level, ax, ay, bx, by) {
  const steps = Math.max(1, Math.ceil(dist(ax, ay, bx, by) / 5));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    if (isSolid(level, Math.floor((ax + (bx - ax) * t) / TILE), Math.floor((ay + (by - ay) * t) / TILE))) return true;
  }
  return false;
}

export function canSee(level, guard, px, py) {
  if (dist(guard.x, guard.y, px, py) > VIEW_RANGE) return false;
  const bearing = Math.atan2(py - guard.y, px - guard.x);
  if (Math.abs(angleDiff(bearing, guard.angle)) > VIEW_HALF_ANGLE) return false;
  return !sightBlocked(level, guard.x, guard.y, px, py);
}

// How far one ray travels before furniture stops it.
export function rayReach(level, x, y, angle, maxDist = VIEW_RANGE) {
  const step = 5;
  for (let d = step; d <= maxDist; d += step) {
    if (isSolid(level, Math.floor((x + Math.cos(angle) * d) / TILE), Math.floor((y + Math.sin(angle) * d) / TILE))) {
      return d - step / 2;
    }
  }
  return maxDist;
}

// The visible cone as a polygon: a fan of ray endpoints clipped by cover.
export function conePolygon(level, guard) {
  const pts = [{ x: guard.x, y: guard.y }];
  for (let i = 0; i <= CONE_RAYS; i++) {
    const a = guard.angle - VIEW_HALF_ANGLE + (2 * VIEW_HALF_ANGLE * i) / CONE_RAYS;
    const d = rayReach(level, guard.x, guard.y, a);
    pts.push({ x: guard.x + Math.cos(a) * d, y: guard.y + Math.sin(a) * d });
  }
  return pts;
}

// Breadth-first path across open tiles, returned as pixel waypoints ending
// exactly on the target. A target inside furniture resolves to the nearest
// open tile beside it, so a coin landing by a crate still draws a guard.
export function findPath(level, fromX, fromY, toX, toY) {
  const start = tileOf(fromX, fromY);
  let goal = tileOf(toX, toY);
  let remapped = false;
  if (isSolid(level, goal.tx, goal.ty)) {
    goal = nearestOpenTile(level, goal.tx, goal.ty) ?? start;
    remapped = true;
  }
  // The exact target point is only a valid final waypoint when its tile
  // is open. A remapped goal ends on the open tile's centre instead, so
  // the guard never tries to walk into the furniture.
  const finalPoint = remapped ? tileCenter(goal.tx, goal.ty) : { x: toX, y: toY };
  const key = (tx, ty) => `${tx},${ty}`;
  const prev = new Map([[key(start.tx, start.ty), null]]);
  const queue = [start];
  let head = 0;
  while (head < queue.length) {
    const cur = queue[head++];
    if (cur.tx === goal.tx && cur.ty === goal.ty) break;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.tx + dx;
      const ny = cur.ty + dy;
      if (prev.has(key(nx, ny)) || isSolid(level, nx, ny)) continue;
      prev.set(key(nx, ny), cur);
      queue.push({ tx: nx, ty: ny });
    }
  }
  if (!prev.has(key(goal.tx, goal.ty))) return [finalPoint];
  const tiles = [];
  let cur = goal;
  while (cur) {
    tiles.push(cur);
    cur = prev.get(key(cur.tx, cur.ty));
  }
  tiles.reverse();
  const pts = tiles.slice(1).map((t) => tileCenter(t.tx, t.ty));
  if (!remapped) {
    pts.push(finalPoint);
  } else if (pts.length === 0) {
    pts.push(finalPoint);
  }
  return pts;
}

function nearestOpenTile(level, tx, ty) {
  const inBounds = (x, y) => x >= 0 && y >= 0 && x < level.w && y < level.h;
  const seen = new Set([`${tx},${ty}`]);
  const queue = [{ tx, ty }];
  let head = 0;
  while (head < queue.length) {
    const cur = queue[head++];
    if (inBounds(cur.tx, cur.ty) && !isSolid(level, cur.tx, cur.ty)) return cur;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.tx + dx;
      const ny = cur.ty + dy;
      if (!inBounds(nx, ny) || seen.has(`${nx},${ny}`)) continue;
      seen.add(`${nx},${ny}`);
      queue.push({ tx: nx, ty: ny });
    }
  }
  return null;
}

export function makeGuard(def, index) {
  const g = {
    id: index,
    style: def.style,
    baseSpeed: GUARD_SPEED * (def.speed ?? 1),
    pauseTime: def.pause ?? 0,
    x: 0, y: 0, angle: 0,
    waypoints: (def.waypoints ?? []).map(([tx, ty]) => tileCenter(tx, ty)),
    wpIndex: 0,
    dir: 1,
    pauseLeft: 0,
    walkPhase: Math.random() * Math.PI * 2,
    alert: 0,
    seesPlayer: false,
    state: 'calm', // calm | suspicious | alert (from the detection meter)
    mode: 'patrol', // patrol | investigate | look | return
    marker: null, // '?' or '!' shown over the head, or null
    path: [],
    pathIndex: 0,
    lookTimer: 0,
    lookSeconds: 1.5,
    lookBase: 0,
    investigateKind: null, // 'decoy' | 'alarm'
    stepAcc: 0,
    prevX: 0, prevY: 0,
    sweep: def.style === 'lookout'
      ? { base: def.base ?? 0, from: def.from ?? -0.8, to: def.to ?? 0.8, period: Number.isFinite(def.period) && def.period > 0 ? def.period : 5, t: Math.random() * 3, post: tileCenter(def.at[0], def.at[1]) }
      : null,
  };
  if (def.style === 'lookout') {
    g.x = g.sweep.post.x;
    g.y = g.sweep.post.y;
    g.angle = g.sweep.base;
  } else if (g.waypoints.length > 0) {
    g.x = g.waypoints[0].x;
    g.y = g.waypoints[0].y;
    const next = g.waypoints[1 % g.waypoints.length];
    g.angle = Math.atan2(next.y - g.y, next.x - g.x);
    g.wpIndex = 1 % g.waypoints.length;
  }
  g.prevX = g.x;
  g.prevY = g.y;
  return g;
}

// Send a guard to look at a spot: a decoy's landing point ('?') or the
// place a laser was tripped ('!'). Replaces any current detour.
export function sendToInvestigate(g, level, x, y, kind, lookSeconds) {
  g.mode = 'investigate';
  g.investigateKind = kind;
  g.lookSeconds = lookSeconds;
  g.path = findPath(level, g.x, g.y, x, y);
  g.pathIndex = 0;
  g.pauseLeft = 0;
}

function turnToward(g, targetAngle, dt) {
  const diff = angleDiff(targetAngle, g.angle);
  g.angle += clamp(diff, -GUARD_TURN * dt, GUARD_TURN * dt);
  return Math.abs(diff) < 0.05;
}

// Walk one step along the current path. Returns true when the path is done.
function followPath(g, dt, speed) {
  if (g.pathIndex >= g.path.length) return true;
  const target = g.path[g.pathIndex];
  const d = dist(g.x, g.y, target.x, target.y);
  if (d < 5) {
    g.pathIndex += 1;
    return g.pathIndex >= g.path.length;
  }
  const want = Math.atan2(target.y - g.y, target.x - g.x);
  turnToward(g, want, dt);
  if (Math.abs(angleDiff(want, g.angle)) < 0.65) {
    const step = Math.min(d, speed * dt);
    g.x += Math.cos(want) * step;
    g.y += Math.sin(want) * step;
    g.walkPhase += dt * 9.5;
  }
  return false;
}

function nearestWaypointIndex(g) {
  let best = 0;
  let bestD = Infinity;
  g.waypoints.forEach((wp, i) => {
    const d = dist(g.x, g.y, wp.x, wp.y);
    if (d < bestD) { bestD = d; best = i; }
  });
  return best;
}

function beginReturn(g, level) {
  g.mode = 'return';
  g.investigateKind = null;
  if (g.style === 'lookout') {
    g.path = findPath(level, g.x, g.y, g.sweep.post.x, g.sweep.post.y);
  } else if (g.waypoints.length > 0) {
    const wp = g.waypoints[nearestWaypointIndex(g)];
    g.path = findPath(level, g.x, g.y, wp.x, wp.y);
  } else {
    g.path = [];
  }
  g.pathIndex = 0;
}

function patrolStep(g, dt) {
  if (g.style === 'lookout') {
    g.sweep.t += dt;
    // A non-positive sweep period has no cycle to advance; hold the
    // lookout at the middle of its arc instead of dividing by zero.
    if (!Number.isFinite(g.sweep.period) || g.sweep.period <= 0) {
      g.angle = g.sweep.base + (g.sweep.from + g.sweep.to) / 2;
      return;
    }
    const k = (Math.sin((g.sweep.t / g.sweep.period) * Math.PI * 2) + 1) / 2;
    g.angle = g.sweep.base + g.sweep.from + (g.sweep.to - g.sweep.from) * k;
    return;
  }
  if (g.waypoints.length === 0) return;
  if (g.pauseLeft > 0) {
    g.pauseLeft -= dt;
    g.angle += Math.sin(g.walkPhase * 0.7) * 0.55 * dt; // scanning at the turnaround
    return;
  }
  const target = g.waypoints[g.wpIndex];
  const d = dist(g.x, g.y, target.x, target.y);
  if (d < 4) {
    if (g.style === 'loop') {
      g.wpIndex = (g.wpIndex + 1) % g.waypoints.length;
    } else {
      if (g.wpIndex === g.waypoints.length - 1 && g.dir > 0) { g.dir = -1; g.pauseLeft = g.pauseTime; }
      else if (g.wpIndex === 0 && g.dir < 0) { g.dir = 1; g.pauseLeft = g.pauseTime; }
      g.wpIndex = clamp(g.wpIndex + g.dir, 0, g.waypoints.length - 1);
    }
    return;
  }
  const want = Math.atan2(target.y - g.y, target.x - g.x);
  turnToward(g, want, dt);
  if (Math.abs(angleDiff(want, g.angle)) < 0.5) {
    const step = Math.min(d, g.baseSpeed * dt);
    g.x += Math.cos(want) * step;
    g.y += Math.sin(want) * step;
    g.walkPhase += dt * 9;
  }
}

// `alertFloor` holds the meter up while a laser alarm burns: the trip
// spike stays visible instead of draining away before it can be read.
export function updateGuard(g, dt, level, player, frozen, alertFloor = 0) {
  if (frozen) return; // screenshot scenes pose guards by hand

  if (g.mode === 'investigate') {
    if (followPath(g, dt, g.baseSpeed * INVESTIGATE_SPEED_MULT)) {
      g.mode = 'look';
      g.lookTimer = g.lookSeconds;
      g.lookBase = g.angle;
    }
  } else if (g.mode === 'look') {
    g.lookTimer -= dt;
    g.angle = g.lookBase + Math.sin((g.lookSeconds - g.lookTimer) * 2.3) * 0.85;
    if (g.lookTimer <= 0) beginReturn(g, level);
  } else if (g.mode === 'return') {
    if (followPath(g, dt, g.baseSpeed * 1.15)) {
      g.mode = 'patrol';
      if (g.style !== 'lookout' && g.waypoints.length > 0) {
        g.wpIndex = (nearestWaypointIndex(g) + 1) % g.waypoints.length;
        g.dir = 1;
      }
    }
  } else {
    patrolStep(g, dt);
  }

  // Vision and the detection meter.
  g.seesPlayer = canSee(level, g, player.x, player.y);
  if (g.seesPlayer) {
    const closeness = 1 - dist(g.x, g.y, player.x, player.y) / VIEW_RANGE;
    let rate = DETECT_BASE * (0.35 + 1.15 * closeness * closeness);
    if (player.sneaking) rate *= DETECT_SNEAK_MULT;
    if (!player.moving) rate *= DETECT_STILL_MULT;
    if (g.investigateKind === 'alarm') rate *= 1.25; // an alarmed guard stares harder
    g.alert = clamp(g.alert + rate * dt, 0, 1);
    // Once half-sure, the guard tracks the thief with its cone — break the
    // line of sight and the meter drains, keep standing there and it fills.
    if (g.alert > 0.5) turnToward(g, Math.atan2(player.y - g.y, player.x - g.x), dt);
  } else {
    g.alert = Math.max(alertFloor, clamp(g.alert - DETECT_DECAY * dt, 0, 1));
  }
  g.state = g.alert >= 0.999 ? 'alert' : g.alert >= SUSPICIOUS_AT ? 'suspicious' : 'calm';
  g.marker = (g.mode === 'investigate' || g.mode === 'look')
    ? (g.investigateKind === 'alarm' ? '!' : '?')
    : g.state === 'alert' ? '!' : g.state === 'suspicious' ? '?' : null;
}
