# 🌙 Moonlit Museum Heist

[![make.fun competition](https://make.fun/badge/best-stealth-game-20261216-1200.svg)](https://make.fun/bounty/best-stealth-game-20261216-1200)
[![rank](https://make.fun/badge/best-stealth-game-20261216-1200/ryocookie/stealth-game-20261216/rank.svg)](https://make.fun/bounty/best-stealth-game-20261216-1200)
[![reward](https://make.fun/badge/best-stealth-game-20261216-1200/ryocookie/stealth-game-20261216/reward.svg)](https://make.fun/bounty/best-stealth-game-20261216-1200)

A tiny top-down stealth game built for the [make.fun](https://make.fun/bounty/best-stealth-game-20261216-1200)
"best stealth game" competition. You are a cat burglar in a moonlit museum:
cross each gallery, lift the 💎 Star Jewel from its case, and slip out the
glowing EXIT — without a single guard's detection meter filling up.

![Cover screenshot](screenshots/1-cover.jpg)

## How to play

| Action | Input |
| --- | --- |
| Move | `W` `A` `S` `D` or arrow keys |
| Sneak (slower, harder to spot) | hold `Shift` |
| Walk to a point | click / tap on the floor |
| Pause | `P` or `Esc` |
| Restart level | `R` |
| Mute | `M` |

- **Yellow cones are guard vision.** If you stand inside one with a clear
  line of sight, the detection meter fills — faster up close, slower while
  sneaking or holding still. At 100% you are caught.
- **Cover breaks sight.** Walls, crates, statues and potted plants block the
  cones (the drawn cone is ray-cast against the furniture, so what you see
  is exactly what the guards see). Crouch behind a crate and the cone can
  wash right over you.
- **Steal, then escape.** The EXIT stays locked until you hold the Star
  Jewel. Grab optional gold coins on the way for bonus points.
- **Three galleries** — Gallery One (2 guards), Hall of Statues (4 guards,
  including a rotating lookout), and The Vault Wing (5 guards) — with
  looping patrols, ping-pong patrols that pause and scan, and lookout sweeps.
- **Scoring:** jewel +500, gallery clear +800, Ghost bonus +600 if no guard
  ever grows suspicious, Unseen bonus +300, time bonus against par, coins
  +50. Finish all three for a final rank from S (Phantom of the Museum) to D.

## Features

- Ray-cast vision cones clipped by walls and cover, matching the real
  line-of-sight test pixel for pixel
- Three patrol styles (loop, ping-pong with scan pauses, stationary lookout),
  with every route dashed on the floor — waypoint dots and lookout sweep
  arcs included — so patrols can be learned at a glance
- Detection meter with "?" suspicion and "!" alert states, per-guard meters
- Guards with peaked caps and shoulders, a masked thief with a trailing
  scarf: facing reads instantly from above
- A green exit beacon (light column + pulsing rings) once the jewel is
  lifted, a glittering pedestal ring under the Star Jewel, and a big
  high-contrast EXIT sign in both states
- Sneak mode, click-to-move, particles, synthesized WebAudio sound effects
  — no audio files. Guard footsteps are stereo-panned and faded by
  distance, so you can hear a patrol coming around a corner (M mutes)
- Title / pause / caught / clear / victory screens, level select for
  unlocked galleries, HUD with timer, score and objective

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

- `game/index.html` — page shell and styles
- `game/src/main.js` — game loop, state, objectives, screenshot scenes
- `game/src/levels.js` — the three museum floor plans and guard rosters
- `game/src/guards.js` — patrols, ray-cast vision, detection
- `game/src/render.js` — Canvas 2D rendering (tiles, cones, HUD, effects)
- `game/src/input.js` — keyboard + click-to-move input
- `game/src/sound.js` — synthesized sound effects
- `game/src/config.js` — shared tuning constants
- `main.ts` — make.fun hand-in program (copies `game/` + `screenshots/`, writes `dossier.json`)
- `vendor/makefun-game.ts` — vendored make.fun dossier library (unmodified)
- `screenshots/` — 1280×720 renders (`shots.json` lists how each was staged)

Screenshot scenes are reproducible via URL parameters, e.g.
`game/index.html?shot=cover`, `?shot=hidden`, `?shot=alert`, `?shot=clear`.

## License

MIT — see [LICENSE](LICENSE).
