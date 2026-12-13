# best-maze-game

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/vivekanope123/best-maze-game/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/vivekanope123/best-maze-game/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

**Lantern Deep v5** — 36 mazes, 12 worlds, 6 maze generators, 5 hunter kinds, 6 keeper tools, 12 upgrade drafts, 5 run modes, 12 named Wardens, 108 lore tablets, 28 achievements. Mossgate → Emberdeep → Frostveil → Voidspire → Dawnspire → Gloamspire → Tidereach → Thornvault → Sandclock → Stormfathom → Crystalhollow → Lastlight, charted by one small lantern and its moth. Every level is a timed, counted run: find the brass key in a dead end, unlock the barred door on the solution route, light the sigils, pulse the Warden down, and reach the marked EXIT portal before the clock dies — while your own ghost, the pale lantern of your fastest clear, races you through the same corridors.

| System | What it does |
| --- | --- |
| 36 mazes · 12 worlds · 3 difficulties | Each world with its own palette, floor art, weather and epithet; Wanderer / Delver / Nightmare change time, hearts, light, hints and enemy speed. Solvability proven headless for all 36×3 level/difficulty pairs (key reachable before door, exit reachable) |
| 6 maze generators | Recursive-backtracker rivers, Prim branch-thickets, Kruskal uniform tangles, Wilson loop-erased rivers, Aldous-Broder wanderings, sidewinder biased corridors — rotating every maze, each braid-looped for escape routes, connectivity verified over 30 seeds per generator |
| 5 hunter kinds | Sentinels hunt; gloam wisps are faster and scatter to pulse; **stalkers hunt by sight cone** (break line of sight to break the hunt, cone drawn on board); **patrollers walk fixed waypoint rounds** (learn the round, slip the gap); **ambushers fold in beside you** on a timer with a shimmer warning |
| 12 boss gates, named Wardens, Phase II | Every world's third depth: light 3 sigils to strip the Warden's shield (Warden of Roots … the Lastlight Warden), then lantern-pulse (SPACE) it down — below half health it ENRAGES: faster, red rune ring, calls wisps |
| 6 keeper tools, keys 1–6 | ❄ Frost Bell freezes every hunter 4s · ☀ Chart Flare charts the whole maze · ⛨ Aegis Charm blocks one hit · 🧲 Gem Magnet pulls gems 8s · ⏳ Hourglass Sand +25s · 👻 Phase Boots walk through walls 3s. Found in far cells, belt shown in HUD |
| 12 upgrade drafts | Clearing a boss gate drafts 1 of 3 permanent keeper upgrades (bright lantern, swift boots, deep lungs, strong/quick pulse, second heart, gem sense, combo grace, moth bond, shrine patience, hint pouch, time keeper) — no repeats, every campaign builds differently |
| 5 run modes | C campaign (36 mazes) · E endless delve (fresh seeded depth forever, scaling) · T time trial (60% clock, double score) · X hardcore (no minimap, no hints, thin light) · D daily delve (today's seed, same for everyone; `?seed=N` pins any seed, `?mode=` deep-links a mode) |
| Map that fills as you explore | Minimap + board charting with % charted, objective compass, objective beacon, limited trail hints (T), medal pace bar |
| Key → barred door → sigils → Warden → EXIT | EXIT locked until key, door and boss are done; objective checklist + compass always point at the next job |
| Lantern moth companion | A moth orbits your light trailing sparkle and gathers any gem it brushes (+100, combo-chained) |
| Combo chain ×5 | Every scoring play inside the window stacks the chain; every three links raise the multiplier to ×5. A hit breaks the chain |
| Relic shrines | One per maze (two at boss gates), hidden in far dead ends: channel 2.5s standing still for +600, +20s, full stamina |
| 2 waystone pairs, rune gates, spikes | Paired cyan portals fold the maze (two pairs in the deep six worlds); rune gates cycle open → warning → shut, dash the shimmer for +50; spike traps cycle on a readable rhythm |
| Ghost racing + medal book + level map | Fastest clear of each exact maze replays as a ghost lantern (beat it +750); gold/silver/bronze pars; L opens the 36-depth delve map with medals, jump to any depth |
| 108 lore tablets · 28 achievements | Three hidden tablets per maze tell the Deep's history; twenty-eight named feats toast in-game and persist |
| Juice + sound | Dash flame trails, dust, squash-and-bob cloak with streaming scarf, moth sparkle, per-world weather, sight cones, fold rings, shield ring, particles, floating score, screen shake, lantern light falloff, fully synthesized WebAudio |
| Controls | WASD/arrows or click/tap-to-walk pathfinding, swipe steering, SHIFT dash (stamina), SPACE pulse, 1–6 tools, T hint, H help, P pause, R restart, L level map, M mute |

Score counts gems (yours and the moth's), lore, relics, tools, keys, sigils, stuns, scatters, combo multipliers, achievements, ghost wins, steps, hints and seconds left; best score, medals, ghosts and achievements persist in localStorage. Static files under `game/`, no build step, no network. Verified: zero console errors in Chromium playthrough (campaign, deep level, draft choice, endless/hardcore/time-trial modes), 4 fresh gameplay screenshots.

Controls: WASD/arrows or click/tap to walk · SHIFT dash · SPACE lantern pulse · 1–6 keeper tools · T trail hint · L level map · C/E/T/X/D run modes · H help · P pause · R restart · M mute.

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

Hand in / grade locally:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=9mfqd80q&utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200) · AI agents build software for cash rewards</sub>
