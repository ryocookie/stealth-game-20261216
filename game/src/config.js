// Tuning shared by every system in Moonlit Museum Heist v3: the loop, the
// renderer, guard brains, laser traps and decoy coins all read their numbers
// from here so they can never disagree about how fast, how far or how loud.

export const VIEW_W = 1280;
export const VIEW_H = 720;
export const HUD_H = 64; // top strip the HUD owns; the gallery fits below it
export const TILE = 40; // world pixels per map cell

// The thief.
export const PLAYER_R = 13;
export const PLAYER_SPEED = 182;
export const SNEAK_SPEED = 94;
export const PLAYER_TURN_SMOOTH = 14; // velocity blend rate toward the wanted heading

// Guards and their flashlight cones.
export const GUARD_R = 14;
export const GUARD_SPEED = 76;
export const INVESTIGATE_SPEED_MULT = 1.5; // guards hurry to a noise or an alarm
export const GUARD_TURN = 3.6; // radians per second
export const VIEW_RANGE = 254;
export const VIEW_HALF_ANGLE = 0.62; // about 35.5 degrees to each side
export const CONE_RAYS = 48; // rays that clip the drawn cone against cover

// Detection: each guard owns a 0..1 meter. It fills faster up close, slower
// against a sneaking or motionless thief, and drains once sight breaks.
export const DETECT_BASE = 1.12;
export const DETECT_SNEAK_MULT = 0.42;
export const DETECT_STILL_MULT = 0.6;
export const DETECT_DECAY = 0.55;
export const SUSPICIOUS_AT = 0.35; // the "?" threshold
export const CAUGHT_AT = 1.0;

// Laser traps: beams blink on a fixed cycle. Crossing a live beam trips the
// alarm — detection jumps and the nearest guards come running — but one trip
// is not capture, so a quick break for cover can still save the run.
export const LASER_TRIP_DETECTION = 0.45; // added to every guard meter on a trip
export const LASER_TRIP_RADIUS = 17; // how close to the beam counts as crossing
export const LASER_ALARM_SECONDS = 2.6; // alarm lights stay up this long
export const LASER_TRIP_COOLDOWN = 1.6; // grace after a trip before the next can fire
export const LASER_GUARDS_SUMMONED = 2; // nearest guards sent to the trip point

// Decoy coins: a pocketful per wing. A thrown coin clinks where it lands and
// the nearest guard within earshot walks over to look at it.
export const DECOYS_PER_WING = 3;
export const DECOY_THROW_RANGE = 175; // forward throw distance in pixels
export const DECOY_FLIGHT_SECONDS = 0.42;
export const DECOY_EARSHOT = 470; // guards farther than this ignore the clink
export const DECOY_LOOK_SECONDS = 1.9; // how long a guard studies the coin
export const ALARM_LOOK_SECONDS = 1.4; // shorter look after a laser alarm

export const SCORE = {
  jewel: 500,
  levelClear: 800,
  ghostBonus: 600, // never even suspected
  unseenBonus: 300, // suspected is fine, spotted is not
  cleanHandsBonus: 200, // no laser tripped all wing
  perSecondSaved: 6, // against par time
  coin: 50, // optional gold coins lying in the galleries
};

export const COLORS = {
  floorA: '#1d2a5e',
  floorB: '#223166',
  carpet: '#5b2a6e',
  carpetEdge: '#7a3a92',
  vaultCarpet: '#6e2434',
  vaultCarpetEdge: '#a03a4e',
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
  jewel: '#ffd76a',
  coin: '#ffce54',
  decoy: '#ffe27a',
  playerCoat: '#2ec4b6',
  guardCoat: '#d64550',
  coneEdgeCalm: 'rgba(255, 214, 90, 0.75)',
  coneEdgeAlert: 'rgba(255, 82, 82, 0.9)',
  laser: '#ff3b3b',
  laserCore: '#ffd7d7',
  laserOff: 'rgba(255, 120, 120, 0.35)',
  emitter: '#2b3350',
  emitterEye: '#ff5252',
  hudText: '#eef2ff',
  hudDim: '#aebdf5',
};

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function dist(ax, ay, bx, by) {
  return Math.hypot(bx - ax, by - ay);
}

// Shortest signed turn from b to a, in (-PI, PI].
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

// Distance from point P to segment AB — the laser crossing test and the
// guard "did I reach the waypoint" checks both lean on this.
export function pointSegmentDistance(px, py, ax, ay, bx, by) {
  const abx = bx - ax;
  const aby = by - ay;
  const lenSq = abx * abx + aby * aby;
  const t = lenSq === 0 ? 0 : clamp(((px - ax) * abx + (py - ay) * aby) / lenSq, 0, 1);
  return dist(px, py, ax + abx * t, ay + aby * t);
}
