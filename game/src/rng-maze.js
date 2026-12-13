// Seeded randomness, maze carving and breadth-first pathfinding.
// Pure functions only, so the same code can be logic-tested headlessly.

export function makeRng(seed) {
  let a = (seed >>> 0) || 1;
  return function next() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle(rng, list) {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// Directions in wall order: north, east, south, west.
export const DIRS = [
  { x: 0, y: -1, wall: 0, opposite: 2 },
  { x: 1, y: 0, wall: 1, opposite: 3 },
  { x: 0, y: 1, wall: 2, opposite: 0 },
  { x: -1, y: 0, wall: 3, opposite: 1 },
];

export function cellIndex(cols, x, y) { return y * cols + x; }

// Recursive-backtracker maze, then a light "braid" pass knocks through a few
// extra walls so loops exist: a wrong turn can be escaped, at a time cost,
// instead of always forcing a full backtrack.
export function carveMaze(cols, rows, rng, braid = 0.12) {
  const cells = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      cells.push({ x, y, walls: [true, true, true, true], seen: false });
    }
  }
  const stack = [cells[0]];
  cells[0].seen = true;
  while (stack.length) {
    const cur = stack[stack.length - 1];
    const options = [];
    for (const d of DIRS) {
      const nx = cur.x + d.x, ny = cur.y + d.y;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      const next = cells[cellIndex(cols, nx, ny)];
      if (!next.seen) options.push({ d, next });
    }
    if (!options.length) { stack.pop(); continue; }
    const { d, next } = options[Math.floor(rng() * options.length)];
    cur.walls[d.wall] = false;
    next.walls[d.opposite] = false;
    next.seen = true;
    stack.push(next);
  }
  for (const cell of cells) {
    if (rng() > braid) continue;
    const closed = DIRS.filter((d) => {
      const nx = cell.x + d.x, ny = cell.y + d.y;
      return cell.walls[d.wall] && nx >= 0 && ny >= 0 && nx < cols && ny < rows;
    });
    if (!closed.length) continue;
    const d = closed[Math.floor(rng() * closed.length)];
    cell.walls[d.wall] = false;
    cells[cellIndex(cols, cell.x + d.x, cell.y + d.y)].walls[d.opposite] = false;
  }
  return cells;
}

export function openNeighbours(cells, cols, rows, x, y) {
  const cell = cells[cellIndex(cols, x, y)];
  const out = [];
  for (const d of DIRS) {
    if (cell.walls[d.wall]) continue;
    const nx = x + d.x, ny = y + d.y;
    if (nx >= 0 && ny >= 0 && nx < cols && ny < rows) out.push({ x: nx, y: ny });
  }
  return out;
}

// Breadth-first distances from one cell. `blocked` is a Set of cell indexes
// treated as impassable (a locked door cell, for example).
export function bfsDistances(cells, cols, rows, from, blocked = new Set()) {
  const dist = new Array(cols * rows).fill(-1);
  const prev = new Array(cols * rows).fill(-1);
  const queue = [from];
  dist[cellIndex(cols, from.x, from.y)] = 0;
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    const cd = dist[cellIndex(cols, cur.x, cur.y)];
    for (const n of openNeighbours(cells, cols, rows, cur.x, cur.y)) {
      const ni = cellIndex(cols, n.x, n.y);
      if (dist[ni] !== -1 || blocked.has(ni)) continue;
      dist[ni] = cd + 1;
      prev[ni] = cellIndex(cols, cur.x, cur.y);
      queue.push(n);
    }
  }
  return { dist, prev };
}

export function bfsPath(cells, cols, rows, from, to, blocked = new Set()) {
  const { dist, prev } = bfsDistances(cells, cols, rows, from, blocked);
  const target = cellIndex(cols, to.x, to.y);
  if (dist[target] < 0) return null;
  const path = [];
  let at = target;
  while (at !== -1) {
    path.push({ x: at % cols, y: Math.floor(at / cols) });
    at = prev[at];
  }
  return path.reverse();
}

export function deadEnds(cells, cols, rows) {
  return cells.filter((c) => c.walls.filter(Boolean).length === 3)
    .map((c) => ({ x: c.x, y: c.y }));
}

// ---- v5: five more carving algorithms -------------------------------
// Every generator returns the same cell shape as carveMaze and carves a
// perfect maze (every cell reachable), then the shared braid pass knocks
// through a few extra walls for escape loops. The campaign rotates all
// six algorithms so route-reading never becomes one habit.

function blankCells(cols, rows) {
  const cells = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      cells.push({ x, y, walls: [true, true, true, true], seen: false });
    }
  }
  return cells;
}

function knock(cells, cols, cell, d) {
  cell.walls[d.wall] = false;
  cells[cellIndex(cols, cell.x + d.x, cell.y + d.y)].walls[d.opposite] = false;
}

function braidPass(cells, cols, rows, rng, braid) {
  for (const cell of cells) {
    if (rng() > braid) continue;
    const closed = DIRS.filter((d) => {
      const nx = cell.x + d.x, ny = cell.y + d.y;
      return cell.walls[d.wall] && nx >= 0 && ny >= 0 && nx < cols && ny < rows;
    });
    if (!closed.length) continue;
    knock(cells, cols, cell, closed[Math.floor(rng() * closed.length)]);
  }
  return cells;
}

function neighboursOf(cells, cols, rows, cell) {
  const out = [];
  for (const d of DIRS) {
    const nx = cell.x + d.x, ny = cell.y + d.y;
    if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
    out.push({ d, next: cells[cellIndex(cols, nx, ny)] });
  }
  return out;
}

// Prim: grow from a frontier of walls — branchy thickets, many short
// dead ends, no single long river to follow home.
export function carvePrim(cols, rows, rng, braid = 0.12) {
  const cells = blankCells(cols, rows);
  const start = cells[Math.floor(rng() * cells.length)];
  start.seen = true;
  let frontier = neighboursOf(cells, cols, rows, start)
    .map(({ d, next }) => ({ from: start, d, to: next }));
  while (frontier.length) {
    const i = Math.floor(rng() * frontier.length);
    const { from, d, to } = frontier[i];
    frontier.splice(i, 1);
    if (to.seen) continue;
    knock(cells, cols, from, d);
    to.seen = true;
    for (const n of neighboursOf(cells, cols, rows, to)) {
      if (!n.next.seen) frontier.push({ from: to, d: n.d, to: n.next });
    }
  }
  return braidPass(cells, cols, rows, rng, braid);
}

// Kruskal: shuffle every wall, knock through any that joins two
// separate regions — a uniform tangle with no centre of gravity.
export function carveKruskal(cols, rows, rng, braid = 0.12) {
  const cells = blankCells(cols, rows);
  const parent = cells.map((_, i) => i);
  const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const walls = [];
  for (const cell of cells) {
    for (const d of [DIRS[1], DIRS[2]]) { // east + south cover all walls
      const nx = cell.x + d.x, ny = cell.y + d.y;
      if (nx < cols && ny < rows) walls.push({ cell, d });
    }
  }
  for (const { cell, d } of shuffle(rng, walls)) {
    const a = find(cellIndex(cols, cell.x, cell.y));
    const b = find(cellIndex(cols, cell.x + d.x, cell.y + d.y));
    if (a === b) continue;
    parent[a] = b;
    knock(cells, cols, cell, d);
  }
  cells.forEach((c) => { c.seen = true; });
  return braidPass(cells, cols, rows, rng, braid);
}

// Wilson: loop-erased random walks — statistically perfect mazes with
// long, river-like solution routes that punish greedy compass-following.
export function carveWilson(cols, rows, rng, braid = 0.12) {
  const cells = blankCells(cols, rows);
  const first = cells[Math.floor(rng() * cells.length)];
  first.seen = true;
  let remaining = cells.length - 1;
  while (remaining > 0) {
    let walkStart = cells.find((c) => !c.seen);
    const path = [walkStart];
    const inPath = new Map([[cellIndex(cols, walkStart.x, walkStart.y), 0]]);
    let cur = walkStart;
    while (!cur.seen) {
      const options = neighboursOf(cells, cols, rows, cur);
      const { next } = options[Math.floor(rng() * options.length)];
      const ni = cellIndex(cols, next.x, next.y);
      if (inPath.has(ni) && !next.seen) {
        // Erase the loop: rewind the walk to the revisited cell.
        const cut = inPath.get(ni);
        for (let k = path.length - 1; k > cut; k--) {
          inPath.delete(cellIndex(cols, path[k].x, path[k].y));
        }
        path.length = cut + 1;
        cur = next;
        continue;
      }
      path.push(next);
      inPath.set(ni, path.length - 1);
      cur = next;
    }
    for (let k = 0; k < path.length - 1; k++) {
      const a = path[k], b = path[k + 1];
      const d = DIRS.find((dd) => a.x + dd.x === b.x && a.y + dd.y === b.y);
      knock(cells, cols, a, d);
      if (!a.seen) { a.seen = true; remaining -= 1; }
    }
  }
  return braidPass(cells, cols, rows, rng, braid);
}

// Aldous-Broder: a blind random walk carving into every new cell it
// stumbles on — wandering, organic, full of almost-loops.
export function carveAldousBroder(cols, rows, rng, braid = 0.12) {
  const cells = blankCells(cols, rows);
  let cur = cells[Math.floor(rng() * cells.length)];
  cur.seen = true;
  let seen = 1;
  let guard = cols * rows * 400;
  while (seen < cells.length && guard-- > 0) {
    const options = neighboursOf(cells, cols, rows, cur);
    const { d, next } = options[Math.floor(rng() * options.length)];
    if (!next.seen) {
      knock(cells, cols, cur, d);
      next.seen = true;
      seen += 1;
    }
    cur = next;
  }
  // Guard exhausted (vanishingly rare): finish with a backtracker sweep
  // from any unseen cell so the maze is still perfect.
  for (const cell of cells) {
    if (cell.seen) continue;
    const seenNeighbour = neighboursOf(cells, cols, rows, cell)
      .find(({ next }) => next.seen);
    if (seenNeighbour) {
      knock(cells, cols, cell, seenNeighbour.d);
      cell.seen = true;
    }
  }
  return braidPass(cells, cols, rows, rng, braid);
}

// Sidewinder: row-by-row runs with random northward escapes — biased
// corridors and a strong horizontal grain to read against.
export function carveSidewinder(cols, rows, rng, braid = 0.12) {
  const cells = blankCells(cols, rows);
  for (let y = 0; y < rows; y++) {
    let run = [];
    for (let x = 0; x < cols; x++) {
      const cell = cells[cellIndex(cols, x, y)];
      cell.seen = true;
      run.push(cell);
      const atEast = x === cols - 1;
      const closeRun = atEast || (y > 0 && rng() < 0.42);
      if (closeRun) {
        if (y > 0) {
          const member = run[Math.floor(rng() * run.length)];
          knock(cells, cols, member, DIRS[0]); // north
        }
        run = [];
      } else {
        knock(cells, cols, cell, DIRS[1]); // east
      }
    }
  }
  return braidPass(cells, cols, rows, rng, braid);
}

export const CARVERS = {
  backtracker: carveMaze,
  prim: carvePrim,
  kruskal: carveKruskal,
  wilson: carveWilson,
  'aldous-broder': carveAldousBroder,
  sidewinder: carveSidewinder,
};

export function carveWith(algorithm, cols, rows, rng, braid = 0.12) {
  return (CARVERS[algorithm] || carveMaze)(cols, rows, rng, braid);
}
