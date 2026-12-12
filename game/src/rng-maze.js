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
