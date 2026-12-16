// Level layouts for the museum. Each map is a grid of characters:
//   # wall        C crate (cover)   T plant (cover)   S statue (cover)
//   . floor       , carpet          P player start    J Star Jewel
//   E exit        o gold coin
// Guards are listed separately with patrol styles:
//   loop     — walk the waypoint ring forever
//   pingpong — walk the waypoint list forth and back, pausing at the ends
//   lookout  — stand still and sweep facing between two angles
// Waypoints and starts use tile coordinates (column, row); tile centres are
// converted to pixels by the game when a level loads.

export const LEVELS = [
  {
    name: 'Gallery One — First Night',
    subtitle: 'Two guards, one jewel. Learn the cones.',
    par: 55,
    map: [
      '################################',
      '#P....#......C......#....J.....#',
      '#.....#..T..........#..........#',
      '#..C..#......###....#..S....C..#',
      '#.....#.............#..........#',
      '#.....###..C....T...###..###...#',
      '#..........,,,,,,,,,,,,,,......#',
      '#..S.......,,,,,C,,,,,,,,..o...#',
      '#..........,,,,,,,,,,,,,,......#',
      '#.....###..T....C...###..###...#',
      '#.....#.............#..........#',
      '#..o..#......###....#..C....T..#',
      '#.....#..C..........#..........#',
      '#.....#......T......#....E.....#',
      '################################',
    ],
    guards: [
      { style: 'loop', speed: 1.0, waypoints: [[10, 4], [18, 4], [18, 6], [10, 6]] },
      { style: 'pingpong', speed: 0.95, pause: 1.1, waypoints: [[24, 11], [24, 4]] },
    ],
  },
  {
    name: 'Hall of Statues',
    subtitle: 'Statues make fine hiding places. Mind the lookout.',
    par: 75,
    map: [
      '################################',
      '#P...#....S.....#.......C...J..#',
      '#....#..........#..T...........#',
      '#.C..#..S....C..#.....S.....C..#',
      '#....#..........#####.#####....#',
      '#....#####.#####..........#....#',
      '#.........S......C....T...#..o.#',
      '#..T......,,,,,,,,,,,,,,,,#....#',
      '#.........C,,,,,S,,,,,,C..#....#',
      '#..S......,,,,,,,,,,,,,,,,#....#',
      '#.........T......C....S...#....#',
      '#....#####.#####..........#....#',
      '#....#..C....S..#..C...T..#....#',
      '#.o..#..........#.....S...#..E.#',
      '#....#....T.....#....C....#....#',
      '################################',
    ],
    guards: [
      { style: 'loop', speed: 1.05, waypoints: [[7, 2], [15, 2], [15, 4], [7, 4]] },
      { style: 'pingpong', speed: 1.0, pause: 0.9, waypoints: [[12, 6], [12, 10]] },
      { style: 'lookout', speed: 1.0, at: [28, 8], from: -0.9, to: 0.9, base: Math.PI, period: 4.6 },
      { style: 'pingpong', speed: 0.9, pause: 1.2, waypoints: [[7, 13], [15, 13]] },
    ],
  },
  {
    name: 'The Vault Wing',
    subtitle: 'Five guards. Patience is the only key that fits.',
    par: 100,
    map: [
      '################################',
      '#P....#....C....#....T....#..J.#',
      '#.....#.........#.........#....#',
      '#..T..#..S...C..#..C...S..#..C.#',
      '#.....#####.#####.#####.#####..#',
      '#..........#.........#.........#',
      '#..C....T..#..S...C..#..T...C..#',
      '#..........#.........#.........#',
      '#....###...#####.#####...###...#',
      '#....#...........C...........#.#',
      '#..o.#..T....S.......S....T..#.#',
      '#....#...........C...........#.#',
      '#....###...#####.#####...###...#',
      '#..........#.........#.........#',
      '#..C....S..#..T...C..#..S...T..#',
      '#.....#....#.........#....#..E.#',
      '#..o..#....C....T....C....#....#',
      '################################',
    ],
    guards: [
      { style: 'pingpong', speed: 1.1, pause: 0.7, waypoints: [[8, 2], [15, 2]] },
      { style: 'pingpong', speed: 1.05, pause: 0.8, waypoints: [[22, 5], [22, 13]] },
      { style: 'pingpong', speed: 1.0, pause: 1.0, waypoints: [[13, 15], [19, 15]] },
      { style: 'lookout', speed: 1.15, at: [27, 9], from: -1.1, to: 1.1, base: Math.PI, period: 4.0 },
      { style: 'pingpong', speed: 1.15, pause: 0.6, waypoints: [[8, 9], [15, 9]] },
    ],
  },
];

// Tile characters that block movement and sight.
export const SOLID = new Set(['#', 'C', 'T', 'S']);
// Cover kinds for rendering: crates, plants and statues all hide you.
export const COVER_KIND = { C: 'crate', T: 'plant', S: 'statue' };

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
  return { name: def.name, subtitle: def.subtitle, par: def.par, w, h, tiles, playerStart, jewel, exit, coins, guards: def.guards };
}

export function tileAt(level, tx, ty) {
  if (tx < 0 || ty < 0 || tx >= level.w || ty >= level.h) return '#';
  return level.tiles[ty][tx];
}

export function isSolid(level, tx, ty) {
  return SOLID.has(tileAt(level, tx, ty));
}
