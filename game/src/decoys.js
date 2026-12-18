// Decoy coins: the thief's pocket trick. Toss one and it arcs through the
// air, clinks on the floorboards, and the nearest guard within earshot
// leaves its patrol to stare at it — a few seconds of clear corridor,
// bought with one of only three coins per wing.
//
// A coin thrown toward a wall stops at the last open spot before it, so a
// careless toss still lands somewhere a guard can actually walk to.

import {
  TILE, DECOYS_PER_WING, DECOY_THROW_RANGE, DECOY_FLIGHT_SECONDS,
  DECOY_EARSHOT, DECOY_LOOK_SECONDS, dist,
} from './config.js';
import { isSolid } from './levels.js';
import { sendToInvestigate } from './guards.js';

export function makeDecoySystem() {
  return {
    left: DECOYS_PER_WING,
    flying: null, // {x, y, fromX, fromY, toX, toY, t} while a coin is airborne
    landed: [], // {x, y, age} coins resting on the floor, still glittering
    lastLure: null, // {x, y, guardId} of the most recent successful bait
  };
}

function inBounds(level, tx, ty) {
  return tx >= 0 && ty >= 0 && tx < level.w && ty < level.h;
}

// Nearest open floor to a world point, as a pixel position. Used when
// every sampled landing point is inside furniture, so the coin still
// ends up somewhere a guard can walk to instead of inside a wall.
function nearestOpenSpot(level, x, y) {
  const startTx = Math.floor(x / TILE);
  const startTy = Math.floor(y / TILE);
  if (inBounds(level, startTx, startTy) && !isSolid(level, startTx, startTy)) {
    return { x, y };
  }
  const seen = new Set([`${startTx},${startTy}`]);
  const queue = [{ tx: startTx, ty: startTy }];
  let head = 0;
  while (head < queue.length) {
    const cur = queue[head++];
    if (inBounds(level, cur.tx, cur.ty) && !isSolid(level, cur.tx, cur.ty)) {
      return { x: cur.tx * TILE + TILE / 2, y: cur.ty * TILE + TILE / 2 };
    }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.tx + dx;
      const ny = cur.ty + dy;
      if (!inBounds(level, nx, ny) || seen.has(`${nx},${ny}`)) continue;
      seen.add(`${nx},${ny}`);
      queue.push({ tx: nx, ty: ny });
    }
  }
  // No open tile exists in the level at all; keep the throw point so the
  // caller still gets finite coordinates.
  return { x, y };
}

function landingSpot(level, fromX, fromY, toX, toY) {
  // Step back from the wanted point until the coin rests on open floor.
  const steps = 24;
  for (let i = steps; i >= 0; i--) {
    const t = i / steps;
    const x = fromX + (toX - fromX) * t;
    const y = fromY + (toY - fromY) * t;
    const tx = Math.floor(x / TILE);
    const ty = Math.floor(y / TILE);
    if (!inBounds(level, tx, ty)) continue;
    if (!isSolid(level, tx, ty)) return { x, y };
  }
  // Every sample was solid or out of bounds. Fall back to the nearest
  // open tile around the thrower (the thrower's own tile is open in
  // normal play, but never assume it).
  return nearestOpenSpot(level, fromX, fromY);
}

// Throw toward a world point (right-click) or straight ahead (Q/F, when no
// point is given). Returns true when a coin actually left the hand.
export function throwDecoy(sys, level, player, toward = null) {
  if (sys.left <= 0 || sys.flying) return false;
  const wanted = toward ?? {
    x: player.x + Math.cos(player.angle) * DECOY_THROW_RANGE,
    y: player.y + Math.sin(player.angle) * DECOY_THROW_RANGE,
  };
  const spot = landingSpot(level, player.x, player.y, wanted.x, wanted.y);
  if (dist(player.x, player.y, spot.x, spot.y) < 24) return false; // no room to toss
  sys.left -= 1;
  sys.flying = { x: player.x, y: player.y, fromX: player.x, fromY: player.y, toX: spot.x, toY: spot.y, t: 0 };
  return true;
}

// Advance the airborne coin; on landing, bait the nearest guard in earshot.
// Returns {landed: {x, y}, baited: guard|null} on the landing frame, else null.
export function updateDecoys(sys, dt, guards, level) {
  // A negative or non-finite step must never rewind coin ages or flight.
  const step = Number.isFinite(dt) ? Math.max(0, dt) : 0;
  for (const coin of sys.landed) coin.age += step;
  sys.landed = sys.landed.filter((c) => c.age < 14);
  if (!sys.flying) return null;
  const f = sys.flying;
  f.t += step / DECOY_FLIGHT_SECONDS;
  const k = Math.min(1, f.t);
  f.x = f.fromX + (f.toX - f.fromX) * k;
  f.y = f.fromY + (f.toY - f.fromY) * k;
  if (f.t < 1) return null;
  sys.flying = null;
  const landed = { x: f.toX, y: f.toY, age: 0 };
  sys.landed.push(landed);
  let nearest = null;
  let nearestD = DECOY_EARSHOT;
  for (const g of guards) {
    const d = dist(g.x, g.y, landed.x, landed.y);
    if (d < nearestD) { nearestD = d; nearest = g; }
  }
  if (nearest) {
    sendToInvestigate(nearest, level, landed.x, landed.y, 'decoy', DECOY_LOOK_SECONDS);
    sys.lastLure = { x: landed.x, y: landed.y, guardId: nearest.id };
  }
  return { landed, baited: nearest };
}

// Screenshot scenes park a coin mid-lure without simulating the throw.
export function placeLandedDecoy(sys, x, y) {
  sys.landed.push({ x, y, age: 0.6 });
  sys.lastLure = { x, y, guardId: -1 };
}
