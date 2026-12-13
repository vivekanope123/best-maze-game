# best-maze-game

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/vivekanope123/best-maze-game/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/vivekanope123/best-maze-game/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

**Lantern Deep** — fifteen mazes across five worlds (Mossgate, Emberdeep, Frostveil, Voidspire, Dawnspire), charted by one small lantern. Every level is a timed, counted run: find the brass key in a dead end, unlock the barred door on the solution route, and reach the marked EXIT portal before the clock dies — while your own ghost, the pale lantern of your fastest clear, races you through the same corridors.

| System | What it does |
| --- | --- |
| 15 mazes · 5 worlds · 3 difficulties | Mossgate → Dawnspire, each world with its own palette, floor art (moss tufts, forge cracks, ice shards, void runes, dawn petals) and epithet; Wanderer / Delver / Nightmare change time, hearts, light, hints and enemy speed |
| Map that fills as you explore | Minimap + board charting with % charted, objective compass, objective beacon, limited trail hints (T) |
| Key → barred door → EXIT | Key always reachable before the door (solvability proven for all 15×3 level/difficulty pairs); EXIT locked until key, door and boss are done |
| Boss gates ×5 | Every world's third depth: light 3 sigils to strip the Hollow Warden's shield, then lantern-pulse (SPACE) it down under its rotating rune ring |
| Sentinels + gloam wisps | Sentinels hunt with tendril skirts; wisps (Emberdeep on) are faster, hunt from further, leave flame trails — pulse scatters them, a touch burns you both |
| Waystone portals | Paired cyan portals fold the maze for route gambles; auto-path routes around them unless you choose otherwise |
| Rune gates | Cycle open → warning shimmer → shut on countdown pips; dash through the shimmer for +50 |
| Ghost racing | Your fastest clear of each exact maze (seed + difficulty + depth) replays as a ghost lantern; beat it for +750 and it becomes you |
| Medal pace + level map | Gold/silver/bronze pars with a draining pace bar in the HUD; L opens the delve map — all 15 depths with your medal book, jump straight to any depth |
| 45 lore tablets · 12 achievements | Three hidden tablets per maze tell the Deep's history; twelve named feats (Fold Walker, Spark Scatterer, Faster Than Memory…) toast in-game and persist |
| Daily delve | D (or `?daily=1`) seeds all fifteen mazes from today's date — same mazes for everyone today; `?seed=N` pins any seed |
| Juice + sound | Dash flame trails, dust, squash-and-bob cloak with streaming scarf, particles, floating score, screen shake, ambient motes, lantern light falloff, fully synthesized WebAudio |
| Controls | WASD/arrows or click/tap-to-walk pathfinding, swipe steering, SHIFT dash (stamina), SPACE pulse, T hint, H help, P pause, R restart, L level map, M mute |

Score counts gems, lore, keys, sigils, stuns, wisp scatters, achievements, ghost wins, steps, hints and seconds left; best score, medals, ghosts and achievements persist in localStorage. Static files under `game/`, no build step, no network.

Controls: WASD/arrows or click/tap to walk · SHIFT dash · SPACE lantern pulse · T trail hint · L level map · D daily delve · H help · P pause · R restart · M mute.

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
