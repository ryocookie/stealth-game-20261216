// The four wings of the moonlit museum, as data. Each map is a grid of
// characters, 32 cells wide:
//
//   # wall        C crate (cover)   T plant (cover)   S statue (cover)
//   . floor       , carpet          P player start    J Star Jewel
//   E exit        o gold coin (bonus points)
//
// Guards ride along as patrol definitions in tile coordinates:
//   loop     — walk the waypoint ring forever
//   pingpong — walk the list forth and back, pausing to scan at the ends
//   lookout  — stand at a post and sweep facing between two angles
//
// Laser traps are beams strung between two wall tiles (the emitters). Each
// blinks on its own cycle: `period` seconds per cycle, lit for `on` of them,
// starting `phase` seconds into the cycle. Crossing a lit beam trips the
// alarm; crossing while it is dark is safe.
//
// The title-screen numbers are counted from this data (see STATS below), so
// the advertised wing/guard/laser totals always match the shipped game.

import { TILE, DECOYS_PER_WING } from './config.js';

export const LEVELS = [
  {
    name: 'Gallery One — First Night',
    subtitle: 'Two guards, one jewel. Learn the cones.',
    par: 55,
    carpet: 'purple',
    map: [
      '################################',
      '#P....C..#....T.....#....J.....#',
      '#........#..........#..........#',
      '#..T.....#..C....S..#..C....T..#',
      '#.....##.#..........#..........#',
      '#........#..T....C..###.####...#',
      '#..C.....#..........#..........#',
      '#........#####.#####....T..o...#',
      '#....T.......,,,,,,,,,,,,......#',
      '#..S.....#####.#####....C......#',
      '#........#..........#..........#',
      '#..o.....#....C.....#..S....E..#',
      '#........#..T.......#..........#',
      '#.....C..#......C...#.....o....#',
      '################################',
    ],
    guards: [
      { style: 'loop', speed: 1.0, waypoints: [[11, 2], [18, 2], [18, 6], [11, 6]] },
      { style: 'pingpong', speed: 0.95, pause: 1.1, waypoints: [[26, 7], [26, 12]] },
    ],
    lasers: [],
  },
  {
    name: 'Hall of Statues',
    subtitle: 'Statues make fine hiding places. Mind the beams.',
    par: 80,
    carpet: 'purple',
    map: [
      '################################',
      '#P......#.......S......#..J....#',
      '#..C....#..............#.......#',
      '#.......#...S....S.....#..C....#',
      '#..T....#####.#####....#.......#',
      '#...................#..#...T...#',
      '#..S....#..C.....C..#..#.......#',
      '#.......#...........#..#####.###',
      '#...#####.#####.#####..........#',
      '#.......#...........#..C....S..#',
      '#..C.......T.....T..#..........#',
      '#.......#...........#..#####.###',
      '#..T....#####.#####....#.......#',
      '#.......#......S....#..#...E...#',
      '#.o.....#...........#..#..o....#',
      '################################',
    ],
    guards: [
      { style: 'loop', speed: 1.05, waypoints: [[12, 5], [16, 5], [16, 7], [12, 7]] },
      { style: 'pingpong', speed: 1.0, pause: 0.9, waypoints: [[14, 9], [14, 11]] },
      { style: 'lookout', speed: 1.0, at: [26, 9], from: -0.9, to: 0.9, base: Math.PI, period: 4.6 },
      { style: 'pingpong', speed: 0.9, pause: 1.2, waypoints: [[11, 14], [18, 14]] },
    ],
    lasers: [
      // Across the middle doorway of the statue hall (gap in the y=8 wall).
      { a: [14, 8], b: [16, 8], period: 3.6, on: 1.9, phase: 0.4 },
      // Across the lower doorway back into the entry side (gap in the y=12 wall).
      { a: [12, 12], b: [14, 12], period: 4.0, on: 2.0, phase: 1.7 },
    ],
  },
  {
    // A serpentine of four bands. Each dividing wall has two doors; one
    // door per wall carries a laser, so every crossing is a choice between
    // the watched door and the beamed one.
    name: 'The Vault Wing',
    subtitle: 'Five guards, three beams. Patience is the only key.',
    par: 105,
    carpet: 'purple',
    map: [
      '################################',
      '#P....C......T........S...J....#',
      '#..........C........C..........#',
      '#..T.......S.....T........C....#',
      '#####.##################.#######',
      '#......C..........T.....S......#',
      '#..S.......C...................#',
      '#......T........S......C....T..#',
      '#..........C..........o........#',
      '#########.################.#####',
      '#....T..........C......S.......#',
      '#..C......S...........T.....C..#',
      '#..........T.....C..........o..#',
      '######.##################.######',
      '#......C......T......S.........#',
      '#..o.......S......C.......E....#',
      '#.....T..........C......T......#',
      '################################',
    ],
    guards: [
      { style: 'loop', speed: 1.1, waypoints: [[2, 1], [5, 1], [5, 2], [2, 2]] },
      { style: 'pingpong', speed: 1.05, pause: 0.8, waypoints: [[14, 6], [26, 6]] },
      { style: 'lookout', speed: 1.15, at: [28, 8], from: -1.1, to: 1.1, base: Math.PI, period: 4.0 },
      { style: 'pingpong', speed: 1.05, pause: 0.9, waypoints: [[20, 10], [20, 12]] },
      { style: 'pingpong', speed: 1.1, pause: 0.7, waypoints: [[23, 14], [29, 14]] },
    ],
    lasers: [
      // Right-hand door of the first dividing wall (y=4).
      { a: [23, 4], b: [25, 4], period: 3.4, on: 1.8, phase: 0.2 },
      // Left-hand door of the second dividing wall (y=9).
      { a: [8, 9], b: [10, 9], period: 3.8, on: 2.0, phase: 1.1 },
      // Right-hand door of the third dividing wall (y=13), above the exit band.
      { a: [24, 13], b: [26, 13], period: 4.2, on: 2.1, phase: 2.3 },
    ],
  },
  {
    // The jewel sits in a walled vault at the centre of the wing. All four
    // vault doors carry a laser, and a fifth beam guards the exit room —
    // every way in and out is timed, watched, or both.
    name: 'The Laser Vault',
    subtitle: 'Six guards. Five beams. One very smug jewel.',
    par: 120,
    carpet: 'vault',
    map: [
      '################################',
      '#P....C.....#.......T....#.....#',
      '#....................C...#..o..#',
      '#..T.....S..#..C.....S...#.....#',
      '#...........#............#####.#',
      '#..C....T...#.....T......#.....#',
      '#...........#####.#######......#',
      '#..S....C...#....J...#...C..T..#',
      '#....................#.........#',
      '#....T......#..S..C.....S......#',
      '#...........#........#.........#',
      '#..C....S...#####.####...C.....#',
      '#...........#..........#.......#',
      '#..o....T...#..C....T..#...E...#',
      '#......................#.......#',
      '#.....C.....#....S.....#####.###',
      '#..T........#..........#...o...#',
      '################################',
    ],
    guards: [
      { style: 'loop', speed: 1.1, waypoints: [[14, 2], [19, 2], [19, 4], [14, 4]] },
      { style: 'pingpong', speed: 1.05, pause: 0.8, waypoints: [[6, 3], [6, 9]] },
      { style: 'lookout', speed: 1.15, at: [14, 8], from: -0.8, to: 0.8, base: 0, period: 3.8 },
      { style: 'loop', speed: 1.05, waypoints: [[14, 12], [19, 12], [19, 14], [14, 14]] },
      { style: 'pingpong', speed: 1.1, pause: 0.7, waypoints: [[27, 7], [27, 10]] },
      { style: 'pingpong', speed: 1.15, pause: 0.6, waypoints: [[25, 16], [29, 16]] },
    ],
    lasers: [
      // North vault door (gap in the y=6 wall, above the jewel).
      { a: [16, 6], b: [18, 6], period: 3.2, on: 1.7, phase: 0.0 },
      // South vault door (gap in the y=11 wall).
      { a: [16, 11], b: [18, 11], period: 3.6, on: 1.9, phase: 0.9 },
      // West vault door (gap in the x=12 wall at y=8).
      { a: [12, 7], b: [12, 9], period: 3.4, on: 1.8, phase: 1.8 },
      // East vault door (gap in the x=21 wall at y=9).
      { a: [21, 8], b: [21, 10], period: 3.8, on: 2.0, phase: 0.5 },
      // Exit-room door (gap in the y=15 wall).
      { a: [27, 15], b: [29, 15], period: 4.0, on: 2.0, phase: 2.6 },
    ],
  },
];

// Tiles that stop movement and sight alike: walls and the three kinds of cover.
export const SOLID = new Set(['#', 'C', 'T', 'S']);
export const COVER_KIND = { C: 'crate', T: 'plant', S: 'statue' };

// Advertised totals, counted from the data above — never typed by hand.
export const STATS = {
  wings: LEVELS.length,
  guards: LEVELS.reduce((n, lv) => n + lv.guards.length, 0),
  lasers: LEVELS.reduce((n, lv) => n + lv.lasers.length, 0),
  decoysPerWing: DECOYS_PER_WING,
};

export function statsLine() {
  return `${STATS.wings} Wings · ${STATS.guards} Guards · ${STATS.lasers} Laser Traps · ${STATS.decoysPerWing} Decoy Coins per Wing`;
}

export const TWIST_LINE = 'Slip past vision cones, trip no lasers, and bait guards with decoy coins.';

function tileCentre(tx, ty) {
  return { x: tx * TILE + TILE / 2, y: ty * TILE + TILE / 2 };
}

// Turn a level definition into the runtime shape: a tile grid with the
// special markers lifted out, plus pixel positions for jewel, exit, coins
// and laser emitters.
export function parseLevel(def) {
  const rows = def.map;
  const h = rows.length;
  const w = rows[0].length;
  const tiles = [];
  let playerStart = { tx: 1, ty: 1 };
  let jewel = null;
  let exit = null;
  const coins = [];
  for (let y = 0; y < h; y++) {
    const row = [];
    for (let x = 0; x < w; x++) {
      const ch = rows[y][x] ?? '#';
      if (ch === 'P') { playerStart = { tx: x, ty: y }; row.push('.'); }
      else if (ch === 'J') { jewel = { tx: x, ty: y }; row.push('.'); }
      else if (ch === 'E') { exit = { tx: x, ty: y }; row.push('E'); }
      else if (ch === 'o') { coins.push({ tx: x, ty: y }); row.push('.'); }
      else row.push(ch);
    }
    tiles.push(row);
  }
  const lasers = (def.lasers ?? []).map((lz, i) => ({
    id: i,
    a: tileCentre(lz.a[0], lz.a[1]),
    b: tileCentre(lz.b[0], lz.b[1]),
    aTile: { tx: lz.a[0], ty: lz.a[1] },
    bTile: { tx: lz.b[0], ty: lz.b[1] },
    period: lz.period,
    onSeconds: lz.on,
    phase: lz.phase,
    lit: false,
  }));
  return {
    name: def.name,
    subtitle: def.subtitle,
    par: def.par,
    carpet: def.carpet ?? 'purple',
    w, h, tiles, playerStart, jewel, exit, coins, lasers,
    guards: def.guards,
    exitOpen: false,
  };
}

export function tileAt(level, tx, ty) {
  if (tx < 0 || ty < 0 || tx >= level.w || ty >= level.h) return '#';
  return level.tiles[ty][tx];
}

export function isSolid(level, tx, ty) {
  return SOLID.has(tileAt(level, tx, ty));
}
