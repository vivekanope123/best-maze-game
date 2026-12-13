// Level construction: where the exit, key, locked door, sigils, gems,
// traps, sentinels, waystone portals, lore tablets, rune gates and the
// boss guardian stand, and why each is reachable.

import { levelSpec, WORLDS } from './config.js';
import {
  makeRng, shuffle, carveWith, bfsDistances, bfsPath,
  cellIndex, deadEnds,
} from './rng-maze.js';
import { TOOLS } from './mechanics.js';

function farthestCell(dist, cols, rows, exclude = new Set()) {
  let best = { x: cols - 1, y: rows - 1 };
  let bestD = -1;
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const i = cellIndex(cols, x, y);
      if (exclude.has(i)) continue;
      if (dist[i] > bestD) { bestD = dist[i]; best = { x, y }; }
    }
  }
  return best;
}

function pickSpread(rng, candidates, count, minGap) {
  const chosen = [];
  for (const c of shuffle(rng, candidates)) {
    if (chosen.length >= count) break;
    if (chosen.every((o) => Math.abs(o.x - c.x) + Math.abs(o.y - c.y) >= minGap)) {
      chosen.push(c);
    }
  }
  // Relax the spacing rather than ship a level short of its pickups.
  for (const c of shuffle(rng, candidates)) {
    if (chosen.length >= count) break;
    if (!chosen.some((o) => o.x === c.x && o.y === c.y)) chosen.push(c);
  }
  return chosen;
}

export function buildLevel(index, seed, difficulty) {
  const spec = levelSpec(index);
  const rng = makeRng(seed * 7919 + index * 104729 + 17);
  const { cols, rows } = spec;
  const cells = carveWith(spec.generator, cols, rows, rng, spec.braid);
  const start = { x: 0, y: rows - 1 };
  const fromStart = bfsDistances(cells, cols, rows, start);
  const exit = farthestCell(fromStart.dist, cols, rows);
  const solution = bfsPath(cells, cols, rows, start, exit) || [start, exit];
  const used = new Set([
    cellIndex(cols, start.x, start.y),
    cellIndex(cols, exit.x, exit.y),
  ]);
  const mark = (p) => used.add(cellIndex(cols, p.x, p.y));
  const free = (p) => !used.has(cellIndex(cols, p.x, p.y));

  // A locked door sits on the solution route about three-fifths along.
  // The brass key is then placed in a dead end reachable WITHOUT passing
  // that door, so the level is always solvable in the intended order:
  // explore, find the key, come back, unlock, push on to the exit.
  let door = null;
  let key = null;
  const doorAt = solution[Math.floor(solution.length * 0.58)];
  if (doorAt && solution.length > 10) {
    const blocked = new Set([cellIndex(cols, doorAt.x, doorAt.y)]);
    const reachable = bfsDistances(cells, cols, rows, start, blocked);
    const keySpots = deadEnds(cells, cols, rows).filter((p) =>
      free(p) && !(p.x === doorAt.x && p.y === doorAt.y) &&
      reachable.dist[cellIndex(cols, p.x, p.y)] >= 5);
    if (keySpots.length) {
      keySpots.sort((a, b) =>
        reachable.dist[cellIndex(cols, b.x, b.y)] -
        reachable.dist[cellIndex(cols, a.x, a.y)]);
      key = keySpots[Math.floor(rng() * Math.min(3, keySpots.length))];
      door = { x: doorAt.x, y: doorAt.y, open: false };
      mark(door); mark(key);
    }
  }
  if (!key) {
    // Short maze fallback: the key simply unlocks the exit portal itself.
    const spots = deadEnds(cells, cols, rows).filter(free);
    key = spots.length ? spots[Math.floor(rng() * spots.length)] : { x: cols - 1, y: 0 };
    mark(key);
  }

  const allCells = cells.map((c) => ({ x: c.x, y: c.y }));
  const farCells = allCells.filter((p) =>
    free(p) && fromStart.dist[cellIndex(cols, p.x, p.y)] >= 6);

  const sigils = spec.sigils
    ? pickSpread(rng, farCells, spec.sigils, Math.floor(cols / 3))
    : [];
  sigils.forEach(mark);

  const gemSpots = shuffle(rng, [
    ...deadEnds(cells, cols, rows).filter(free),
    ...farCells.filter(free),
  ]);
  const gems = pickSpread(rng, gemSpots, spec.gems, 3)
    .map((p) => ({ ...p, taken: false, phase: rng() * Math.PI * 2 }));
  gems.forEach(mark);

  const trapSpots = solution.filter((p, i) =>
    i > 4 && i < solution.length - 3 && free(p));
  const traps = pickSpread(rng, trapSpots, spec.traps, 4)
    .map((p) => ({ ...p, phase: rng() * Math.PI * 2 }));
  traps.forEach(mark);

  const oil = pickSpread(rng, farCells.filter(free), 2, 6)
    .map((p) => ({ ...p, taken: false }));
  oil.forEach(mark);
  const hearts = pickSpread(rng, farCells.filter(free), spec.boss ? 2 : 1, 8)
    .map((p) => ({ ...p, taken: false }));
  hearts.forEach(mark);

  // Waystone portals: a linked pair, one in the maze's near half and one
  // deep in the far half, both off the solution route so they are a
  // route choice (shortcut or gamble), never a requirement. Solvability
  // never depends on them: the key/door/exit chain above stands alone.
  const portalNear = pickSpread(rng, allCells.filter((p) => {
    const d = fromStart.dist[cellIndex(cols, p.x, p.y)];
    return free(p) && d >= 4 && d <= Math.max(8, solution.length * 0.4);
  }), 1, 0);
  portalNear.forEach(mark);
  const portalFar = pickSpread(rng, farCells.filter((p) =>
    free(p) && fromStart.dist[cellIndex(cols, p.x, p.y)] >= solution.length * 0.62), 1, 0);
  portalFar.forEach(mark);
  const portals = [...portalNear, ...portalFar].map((p, i) => ({
    ...p, id: i, pairId: 0, phase: rng() * Math.PI * 2,
  }));
  // Deep worlds (past Gloamspire) fold twice: a second waystone pair,
  // cross-linked so route gambles chain across the whole maze.
  if (spec.world >= 6) {
    const extra = pickSpread(rng, allCells.filter((p) => free(p) &&
      fromStart.dist[cellIndex(cols, p.x, p.y)] >= 5), 2, 9);
    extra.forEach(mark);
    extra.forEach((p, i) => portals.push({
      ...p, id: portals.length, pairId: 1, phase: rng() * Math.PI * 2,
    }));
  }

  // Lore tablets hide in dead ends the solution never visits: the
  // completionist detour, three per maze.
  const loreSpots = deadEnds(cells, cols, rows).filter(free);
  const lore = pickSpread(rng, loreSpots.length >= 3 ? loreSpots : farCells.filter(free), 3, 4)
    .map((p, i) => ({ ...p, taken: false, index: i }));
  lore.forEach(mark);

  // Relic shrines: one per maze (two at a boss gate), hidden in far
  // dead ends. Standing on the shrine channels its relic — seconds of
  // standing still while sentinels hunt — for score, time and stamina.
  // Optional, never required: the key/door/exit chain stands alone.
  const shrineSpots = deadEnds(cells, cols, rows).filter((p) =>
    free(p) && fromStart.dist[cellIndex(cols, p.x, p.y)] >= 7);
  const shrines = pickSpread(
    rng, shrineSpots.length ? shrineSpots : farCells.filter(free),
    spec.boss ? 2 : 1, 8,
  ).map((p, i) => ({ ...p, taken: false, phase: rng() * Math.PI * 2, id: i }));
  shrines.forEach(mark);

  // Rune gates cycle on the solution route past the door: timing gates
  // that cost seconds if mistimed. Offsets stagger their rhythms.
  const gateSpots = solution.filter((p, i) =>
    i > solution.length * 0.3 && i < solution.length - 4 && free(p));
  const gates = pickSpread(rng, gateSpots, spec.world >= 2 ? 3 : 2, 5)
    .map((p, i) => ({ ...p, offset: i * 2.7 + rng() * 1.5 }));
  gates.forEach(mark);

  const sentinelCount = spec.sentinels + difficulty.enemyBonus;
  const sentinelSpots = pickSpread(
    rng,
    farCells.filter((p) => free(p) &&
      !(p.x === exit.x && p.y === exit.y)),
    sentinelCount, 5,
  );
  const sentinels = sentinelSpots.map((p, i) => ({
    x: p.x + 0.5, y: p.y + 0.5, home: { ...p }, kind: 'sentinel',
    path: [], step: 0, stun: 0, repath: i * 0.37, hue: i,
    speed: (1.28 + spec.world * 0.18) * difficulty.enemyScale,
  }));

  // Gloam wisps: a second enemy kind from Emberdeep on. Much faster
  // than sentinels and they hunt from further away, but a lantern
  // pulse scatters one for a long while and a touch dissipates it
  // (it re-forms at its home cell seconds later). They turn the
  // dash from a convenience into the escape tool it should be.
  const wispSpots = pickSpread(
    rng,
    farCells.filter((p) => free(p) &&
      !sentinelSpots.some((s) => s.x === p.x && s.y === p.y)),
    spec.wisps, 6,
  );
  const wisps = wispSpots.map((p, i) => ({
    x: p.x + 0.5, y: p.y + 0.5, home: { ...p }, kind: 'wisp',
    path: [], step: 0, stun: 0, repath: i * 0.23, hue: i + 3,
    gone: 0, trail: [],
    speed: (2.15 + spec.world * 0.12) * difficulty.enemyScale,
  }));

  // Keeper tools: six kinds scattered to far cells; the belt holds one
  // of each, spent with keys 1-6 when the maze is winning.
  const toolKinds = shuffle(rng, TOOLS.map((t) => t.id));
  const toolSpots = pickSpread(rng, farCells.filter(free), spec.tools, 5);
  const tools = toolSpots.map((p, i) => ({
    ...p, kind: toolKinds[i % toolKinds.length], taken: false,
    phase: rng() * Math.PI * 2,
  }));
  tools.forEach(mark);

  const occupied = new Set([
    ...sentinelSpots, ...wispSpots,
  ].map((p) => cellIndex(cols, p.x, p.y)));
  const hunterSpots = (count, gap) => pickSpread(rng,
    farCells.filter((p) => free(p) &&
      !occupied.has(cellIndex(cols, p.x, p.y))), count, gap)
    .map((p) => { occupied.add(cellIndex(cols, p.x, p.y)); return p; });

  // Stalkers hunt by sight cone: fast in a straight corridor stare,
  // blind behind their own back. Break line of sight to break the hunt.
  const stalkers = hunterSpots(spec.stalkers, 7).map((p, i) => ({
    x: p.x + 0.5, y: p.y + 0.5, home: { ...p }, kind: 'stalker',
    path: [], step: 0, stun: 0, repath: i * 0.31, hue: i + 6,
    face: rng() * Math.PI * 2, alert: 0,
    speed: (1.72 + spec.world * 0.07) * difficulty.enemyScale,
  }));
  // Patrollers walk fixed waypoint rounds between four posts and only
  // break round when you stray close — learn the round, slip the gap.
  const patrollers = hunterSpots(spec.patrollers, 8).map((p, i) => {
    const posts = pickSpread(rng, allCells.filter((q) =>
      Math.abs(q.x - p.x) + Math.abs(q.y - p.y) >= 4 &&
      Math.abs(q.x - p.x) + Math.abs(q.y - p.y) <= 11), 3, 4);
    return {
      x: p.x + 0.5, y: p.y + 0.5, home: { ...p }, kind: 'patroller',
      path: [], step: 0, stun: 0, repath: i * 0.41, hue: i + 9,
      posts: [{ ...p }, ...posts], postIndex: 0,
      speed: (1.42 + spec.world * 0.06) * difficulty.enemyScale,
    };
  });
  // Ambushers fold through the dark: every few seconds one appears a
  // few cells from you with a shimmer of warning. Pulse it fast.
  const ambushers = hunterSpots(spec.ambushers, 9).map((p, i) => ({
    x: p.x + 0.5, y: p.y + 0.5, home: { ...p }, kind: 'ambusher',
    path: [], step: 0, stun: 0, repath: i * 0.53, hue: i + 12,
    foldTimer: 5 + i * 2.5 + rng() * 3, foldedAt: -99,
    speed: (1.55 + spec.world * 0.07) * difficulty.enemyScale,
  }));

  // The guardian waits two cells short of the exit on the solution route,
  // close enough that the final approach is always a confrontation.
  let boss = null;
  if (spec.boss) {
    const lair = solution[Math.max(2, solution.length - 3)];
    boss = {
      x: lair.x + 0.5, y: lair.y + 0.5, home: { ...lair },
      hp: 3 + spec.world, maxHp: 3 + spec.world,
      path: [], step: 0, stun: 0, repath: 0,
      speed: 1.85 * difficulty.enemyScale, down: false,
      // Phase II: below half health the Warden enrages — faster, and
      // it calls a pair of gloam wisps to its side, once.
      phase2: false,
    };
  }

  return {
    spec,
    world: WORLDS[spec.world],
    cols, rows, cells, start, exit, solution,
    door, key: { ...key, taken: false },
    sigils: sigils.map((p) => ({ ...p, taken: false })),
    gems, traps, oil, hearts, sentinels, wisps, boss, portals, lore, gates,
    shrines, tools, stalkers, patrollers, ambushers,
    timeLimit: Math.round(spec.baseTime * difficulty.timeScale),
    explored: new Set(),
  };
}

// Tile grid for collision and rendering: cell (cx, cy) centres on tile
// (2cx+1, 2cy+1); open passages carve the tile between two cells.
export function tileGrid(level) {
  const tw = level.cols * 2 + 1;
  const th = level.rows * 2 + 1;
  const tiles = new Uint8Array(tw * th).fill(1);
  for (const cell of level.cells) {
    tiles[(cell.y * 2 + 1) * tw + cell.x * 2 + 1] = 0;
    if (!cell.walls[1]) tiles[(cell.y * 2 + 1) * tw + cell.x * 2 + 2] = 0;
    if (!cell.walls[2]) tiles[(cell.y * 2 + 2) * tw + cell.x * 2 + 1] = 0;
  }
  return { tiles, tw, th };
}

export function cellOf(pos) {
  return {
    x: Math.max(0, Math.floor(pos.x)),
    y: Math.max(0, Math.floor(pos.y)),
  };
}
