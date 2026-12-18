# 🌙 Moonlit Museum Heist v3

[![make.fun competition](https://make.fun/badge/best-stealth-game-20261216-1200.svg)](https://make.fun/bounty/best-stealth-game-20261216-1200)
[![rank](https://make.fun/badge/best-stealth-game-20261216-1200/ryocookie/stealth-game-20261216/rank.svg)](https://make.fun/bounty/best-stealth-game-20261216-1200)
[![reward](https://make.fun/badge/best-stealth-game-20261216-1200/ryocookie/stealth-game-20261216/reward.svg)](https://make.fun/bounty/best-stealth-game-20261216-1200)

A tiny top-down stealth game built for the [make.fun](https://make.fun/bounty/best-stealth-game-20261216-1200)
"best stealth game" competition. You are a cat burglar in a moonlit museum:
cross each wing, lift the 💎 Star Jewel from its case, and slip out the
glowing EXIT — without a single guard's detection meter filling up.

**4 Wings · 17 Guards · 10 Laser Traps · 3 Decoy Coins per Wing**

*Slip past vision cones, trip no lasers, and bait guards with decoy coins.*

![Cover screenshot](screenshots/1-cover.jpg)

## How to play

| Action | Input |
| --- | --- |
| Move | `W` `A` `S` `D` or arrow keys |
| Sneak (slower, harder to spot) | hold `Shift` |
| Walk to a point | click / tap on the floor |
| Throw a decoy coin | `Q` / `F` (ahead), right-click (at a point), or the 🪙 button |
| Pause | `P` or `Esc` |
| Restart wing | `R` |
| Mute | `M` |

- **Yellow cones are guard vision.** If you stand inside one with a clear
  line of sight, the detection meter fills — faster up close, slower while
  sneaking or holding still. At 100% you are caught. Once a guard is
  half-sure it tracks you with its cone; break line of sight and the meter
  drains.
- **Cover breaks sight.** Walls, crates, statues and potted plants block
  the cones (the drawn cone is ray-cast against the furniture, so what you
  see is exactly what the guards see).
- **Red beams are laser traps.** Each blinks on its own learnable cycle:
  lit is dangerous, dark is safe — watch the emitter eyes flutter just
  before a beam relights. Crossing a lit beam trips the alarm: every
  guard's meter jumps and the two nearest guards run to the spot. One trip
  is not capture, but it is loud.
- **Decoy coins bait guards.** You carry 3 per wing. A thrown coin clinks
  where it lands and the nearest guard in earshot leaves its patrol to
  stare at it ("?" overhead, dotted trail on the floor). That is your
  window — spend coins where a patrol never leaves a gap.
- **Steal, then escape.** The EXIT stays locked until you hold the Star
  Jewel. Grab optional gold coins on the way for bonus points.
- **Four wings** — Gallery One (2 guards, no beams), Hall of Statues
  (4 guards, 2 laser traps), The Vault Wing (5 guards, 3 laser traps on
  its serpentine doors), and The Laser Vault (6 guards, 5 laser traps —
  one on every door of the central jewel vault, plus the exit room).
  Patrols loop, ping-pong with scan pauses, and stand lookout sweeps;
  alarmed and baited guards pathfind to the spot, look around, and walk
  back to their routes.
- **Scoring:** jewel +500, wing clear +800, Ghost bonus +600 if no guard
  ever grows suspicious, Unseen bonus +300, Clean Hands +200 for a wing
  with no laser tripped, time bonus against par, coins +50. Finish all
  four wings for a final rank from S (Phantom of the Museum) to D.

## Features

- Ray-cast vision cones clipped by walls and cover, matching the real
  line-of-sight test pixel for pixel
- Three patrol styles (loop, ping-pong with scan pauses, stationary
  lookout), every route dashed on the floor with waypoint dots and sweep
  arcs — plus dotted investigate trails when a guard leaves its route
- Laser traps with learnable blink cycles, emitter warning flutters,
  alarm lights, summoned guards and a trip cooldown that rewards a quick
  break for cover
- Decoy coins with arcing throws, floor-clink baiting, per-guard "?"
  investigation and a HUD pocket readout
- Detection meter with "?" suspicion and "!" alert states, per-guard
  meters, and cones that track you once a guard is half-sure
- Guards with peaked caps and shoulders, a masked thief with a trailing
  scarf: facing reads instantly from above
- A green exit beacon (light column + pulsing rings) once the jewel is
  lifted, a glittering pedestal ring under the Star Jewel, and a big
  high-contrast EXIT sign in both states
- Sneak mode, click-to-move, right-click decoy throws, particles,
  synthesized WebAudio sound effects — no audio files. Guard footsteps
  are stereo-panned and faded by distance, so you can hear a patrol
  coming around a corner (M mutes)
- Title / pause / caught / clear / victory screens, wing select for
  unlocked wings, HUD with timer, score, objective, detection and decoys
- The title screen's wing/guard/laser/decoy totals are counted from the
  level data in code, so the advertised numbers always match the game

## Running it

The game is plain static files — no build step, no network:

```sh
node serve.ts        # then open http://localhost:8080
```

or serve `game/` with any static HTTP server and open `game/index.html`.

To produce the make.fun dossier locally:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Project layout

- `game/index.html` — page shell, styles and the title overlay
- `game/src/main.js` — game loop, state, objectives, screenshot scenes
- `game/src/levels.js` — the four museum floor plans, guard rosters, laser traps
- `game/src/guards.js` — patrols, ray-cast vision, detection, investigation pathfinding
- `game/src/lasers.js` — laser trap cycles, trip detection and the alarm
- `game/src/decoys.js` — decoy coin throws, landings and guard baiting
- `game/src/render.js` — Canvas 2D rendering (tiles, cones, beams, HUD, effects)
- `game/src/input.js` — keyboard + click-to-move / right-click decoy input
- `game/src/sound.js` — synthesized sound effects
- `game/src/config.js` — shared tuning constants
- `main.ts` — make.fun hand-in program (copies `game/` + `screenshots/`, writes `dossier.json`)
- `vendor/makefun-game.ts` — vendored make.fun dossier library (unmodified)
- `screenshots/` — 1280×720 renders (`shots.json` lists how each was staged)

Screenshot scenes are reproducible via URL parameters:
`game/index.html?shot=cover` (The Laser Vault, beams lit, decoy baiting a
guard), `?shot=title` (title screen with the wing/guard/laser totals),
`?shot=alert` (a tripped laser alarm), `?shot=victory` (the perfect heist).

## License

MIT — see [LICENSE](LICENSE).
