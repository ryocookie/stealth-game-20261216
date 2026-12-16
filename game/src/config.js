// Shared tuning for Moonlit Museum Heist. Everything the game loop, the
// renderer and the guard brain need to agree on lives here.

export const VIEW_W = 1280;
export const VIEW_H = 720;
export const HUD_H = 64;          // top strip reserved for the HUD
export const TILE = 40;           // pixels per grid cell

export const PLAYER_R = 13;
export const PLAYER_SPEED = 178;  // px/s walking
export const SNEAK_SPEED = 92;    // px/s sneaking (Shift)
export const PLAYER_ACCEL = 1600;

export const GUARD_R = 14;
export const GUARD_SPEED = 74;    // patrol px/s
export const GUARD_TURN = 3.4;    // rad/s facing turn rate
export const VIEW_RANGE = 252;    // vision cone reach in px
export const VIEW_HALF_ANGLE = 0.62; // ~35.5 degrees each side
export const CONE_RAYS = 46;      // rays used to clip the drawn cone

// Detection meter fills 0..1. Rate scales with closeness and player noise.
export const DETECT_BASE = 1.15;      // per second at point blank, walking
export const DETECT_SNEAK_MULT = 0.42;
export const DETECT_STILL_MULT = 0.62;
export const DETECT_DECAY = 0.55;     // per second when unseen
export const SUSPICIOUS_AT = 0.35;    // "?" threshold
export const CAUGHT_AT = 1.0;

export const SCORE = {
  jewel: 500,
  levelClear: 800,
  ghostBonus: 600,      // never raised suspicion
  unseenBonus: 300,     // never fully spotted (suspicion allowed)
  perSecondSaved: 6,    // vs par time
  coin: 50,
};

export const COLORS = {
  floorA: '#1d2a5e',
  floorB: '#223166',
  floorEdge: '#141f47',
  carpet: '#5b2a6e',
  carpetEdge: '#7a3a92',
  wall: '#3d4f96',
  wallTop: '#5a70c4',
  wallEdge: '#232f66',
  crate: '#a9713d',
  crateDark: '#7d5027',
  plant: '#2e9e62',
  plantDark: '#1c6b40',
  statue: '#9fb2d8',
  statueDark: '#68799f',
  pedestal: '#6b7bb0',
  exit: '#39e6a3',
  exitLocked: '#5a6a8f',
  jewel: '#ffd76a',
  coin: '#ffce54',
  player: '#ffe9a8',
  playerCoat: '#2ec4b6',
  guard: '#ff8a7a',
  guardCoat: '#d64550',
  coneCalm: 'rgba(255, 214, 90, 0.30)',
  coneEdgeCalm: 'rgba(255, 214, 90, 0.75)',
  coneAlert: 'rgba(255, 82, 82, 0.38)',
  coneEdgeAlert: 'rgba(255, 82, 82, 0.9)',
  hudText: '#eef2ff',
  hudDim: '#aebdf5',
};

export function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
export function lerp(a, b, t) { return a + (b - a) * t; }
export function dist(ax, ay, bx, by) { return Math.hypot(bx - ax, by - ay); }
export function angleDiff(a, b) {
  let d = (a - b) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}
export function fmtTime(sec) {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
