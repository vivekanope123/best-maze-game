// Lantern Deep — campaign shape, difficulty rules and world palettes.
// One clear job: data the rest of the game reads. No state lives here.

export const VIEW = { width: 1280, height: 720 };
export const BOARD = { x: 26, y: 92, width: 872, height: 590 };
export const PANEL = { x: 922, y: 92, width: 332, height: 590 };

export const DIFFICULTIES = {
  wanderer: {
    id: 'wanderer', label: 'WANDERER', blurb: 'A gentle descent. Long lantern, slow sentinels.',
    timeScale: 1.45, enemyScale: 0.72, enemyBonus: 0, hearts: 5, lantern: 4.6, hints: 5,
  },
  delver: {
    id: 'delver', label: 'DELVER', blurb: 'The intended delve. Every wrong turn costs time.',
    timeScale: 1.0, enemyScale: 1.0, enemyBonus: 1, hearts: 4, lantern: 3.9, hints: 3,
  },
  nightmare: {
    id: 'nightmare', label: 'NIGHTMARE', blurb: 'Thin light, fast wardens, no mercy from the clock.',
    timeScale: 0.78, enemyScale: 1.32, enemyBonus: 2, hearts: 3, lantern: 3.2, hints: 2,
  },
};

// Six worlds, three depths each. Depth 3 of every world is a boss gate:
// three sigils must be lit before the guardian can be hurt. Dawnspire is
// where the delve climbs back toward morning — and Gloamspire, the sixth
// world, is what waits past the dawn: an eclipse-dark crown of the Deep
// where the biggest mazes and the oldest Warden keep the last lanterns.
export const WORLDS = [
  {
    name: 'MOSSGATE', epithet: 'Roots remember every footstep',
    sky: ['#0b241c', '#06130f'], floorA: '#173b2c', floorB: '#143327',
    wall: '#2e6b4f', wallTop: '#57a773', wallEdge: '#0a2016', accent: '#9fe8b1',
    glow: '#ffd98a', gem: '#7df0c2', enemy: '#c8f169',
  },
  {
    name: 'EMBERDEEP', epithet: 'The forge below the world still breathes',
    sky: ['#2a120b', '#140806'], floorA: '#3d2015', floorB: '#351b11',
    wall: '#7a3b22', wallTop: '#c96a35', wallEdge: '#200d06', accent: '#ffb26b',
    glow: '#ffe3a3', gem: '#ffc46b', enemy: '#ff7a59',
  },
  {
    name: 'FROSTVEIL', epithet: 'A drowned cathedral, frozen mid-prayer',
    sky: ['#0d2138', '#060f1d'], floorA: '#1c3a57', floorB: '#18324c',
    wall: '#38648c', wallTop: '#7fb6d9', wallEdge: '#081827', accent: '#bfe9ff',
    glow: '#fff0c2', gem: '#8fe3ff', enemy: '#d7f4ff',
  },
  {
    name: 'VOIDSPIRE', epithet: 'The last lantern burns against the dark',
    sky: ['#1d1033', '#0a0618'], floorA: '#2c1c4d', floorB: '#251842',
    wall: '#54388c', wallTop: '#9a76d9', wallEdge: '#120826', accent: '#d3b8ff',
    glow: '#ffe9a8', gem: '#e2a8ff', enemy: '#ff8fd1',
  },
  {
    name: 'DAWNSPIRE', epithet: 'Climb, and the dark has to let go',
    sky: ['#3a1c2e', '#170a18'], floorA: '#4a2a3a', floorB: '#402435',
    wall: '#8c4a5e', wallTop: '#e89a7d', wallEdge: '#240e1c', accent: '#ffc9a3',
    glow: '#fff3c4', gem: '#ffd166', enemy: '#ff9e7d',
  },
  {
    name: 'GLOAMSPIRE', epithet: 'Past the dawn, the eclipse keeps its own court',
    sky: ['#101826', '#05080f'], floorA: '#1d2a3d', floorB: '#182334',
    wall: '#3d5a7a', wallTop: '#8fd8e8', wallEdge: '#0a121e', accent: '#a8f0ff',
    glow: '#fff6d8', gem: '#7df0ff', enemy: '#c8a8ff',
  },
  {
    name: 'TIDEREACH', epithet: 'The sea below the world keeps its own locks',
    sky: ['#06222b', '#03141a'], floorA: '#123c46', floorB: '#0f323c',
    wall: '#1f6a7a', wallTop: '#4fc3d9', wallEdge: '#06222b', accent: '#8fe8ff',
    glow: '#fff0c2', gem: '#6bf2d9', enemy: '#7dd8ff',
  },
  {
    name: 'THORNVAULT', epithet: 'Every rose down here is a locked door',
    sky: ['#241016', '#120810'], floorA: '#3d1e2c', floorB: '#331826',
    wall: '#7a3350', wallTop: '#d97aa8', wallEdge: '#1c0a12', accent: '#ffb8d9',
    glow: '#ffe9c9', gem: '#ff9ecf', enemy: '#ff7da8',
  },
  {
    name: 'SANDCLOCK', epithet: 'Time pours upward through the hourglass deep',
    sky: ['#2b1f0a', '#171006'], floorA: '#4a3818', floorB: '#403012',
    wall: '#8c6a2e', wallTop: '#e8c476', wallEdge: '#241a08', accent: '#ffe29a',
    glow: '#fff6d8', gem: '#ffd166', enemy: '#ffb26b',
  },
  {
    name: 'STORMFATHOM', epithet: 'Lightning, bottled and buried, still counts the seconds',
    sky: ['#141c33', '#080d1c'], floorA: '#24304f', floorB: '#1e2942',
    wall: '#42598c', wallTop: '#8fb0e8', wallEdge: '#0c1226', accent: '#bcd4ff',
    glow: '#fff3c4', gem: '#a8c8ff', enemy: '#ffe066',
  },
  {
    name: 'CRYSTALHOLLOW', epithet: 'The walls sing back in a brighter key',
    sky: ['#1c1030', '#0d0718'], floorA: '#33204f', floorB: '#2b1b42',
    wall: '#5e3d8c', wallTop: '#b894e8', wallEdge: '#160b26', accent: '#dcc2ff',
    glow: '#fff0e0', gem: '#e8b8ff', enemy: '#9ef0ff',
  },
  {
    name: 'LASTLIGHT', epithet: 'Past eclipse, past dawn: the first morning, kept',
    sky: ['#33200f', '#1a0f06'], floorA: '#54381c', floorB: '#483015',
    wall: '#9a6a35', wallTop: '#ffcf8a', wallEdge: '#2b1a08', accent: '#ffe6b8',
    glow: '#fffaf0', gem: '#fff0a8', enemy: '#ffd166',
  },
];

// Every world's Warden has a name and a temper. Below half health each
// one enrages (Phase II): faster, red-ringed, and it calls wisps.
export const WARDEN_NAMES = [
  'WARDEN OF ROOTS', 'WARDEN OF EMBERS', 'WARDEN OF THE DROWNED BELL',
  'WARDEN OF THE HOLLOW', 'WARDEN OF FIRST LIGHT', 'THE ECLIPSE WARDEN',
  'WARDEN OF THE TIDE-LOCK', 'WARDEN OF THORNS', 'WARDEN OF THE HOURGLASS',
  'WARDEN OF THE BOTTLED STORM', 'WARDEN OF THE SINGING WALLS',
  'THE LASTLIGHT WARDEN',
];

// Six carving algorithms rotate through the campaign, so no two worlds
// solve alike: long rivers (backtracker), branchy thickets (Prim),
// uniform tangles (Kruskal), river-like perfection (Wilson), wandering
// loops (Aldous-Broder) and biased corridors (sidewinder).
export const GENERATORS = [
  'backtracker', 'prim', 'kruskal', 'wilson', 'aldous-broder', 'sidewinder',
];
export const GENERATOR_LABELS = {
  backtracker: 'recursive-backtracker rivers',
  prim: 'Prim branch-thickets',
  kruskal: 'Kruskal uniform tangles',
  wilson: 'Wilson loop-erased rivers',
  'aldous-broder': 'Aldous-Broder wanderings',
  sidewinder: 'sidewinder biased corridors',
};

// Five run modes wrap the same 36 mazes five different ways.
export const RUN_MODES = {
  campaign: { id: 'campaign', label: 'CAMPAIGN', blurb: '36 mazes, 12 worlds, upgrade drafts' },
  endless: { id: 'endless', label: 'ENDLESS DELVE', blurb: 'Depth after depth, scaling forever' },
  timetrial: { id: 'timetrial', label: 'TIME TRIAL', blurb: '60% clock, double score' },
  hardcore: { id: 'hardcore', label: 'HARDCORE', blurb: 'No minimap, no hints, thin light' },
  daily: { id: 'daily', label: 'DAILY DELVE', blurb: "Today's seed, same for everyone" },
};

export function levelSpec(index) {
  const world = Math.floor(index / 3);
  const depth = index % 3;
  const boss = depth === 2;
  // Size tier cycles every six worlds so late worlds stay readable on
  // the board while their menagerie keeps growing.
  const tier = world % 6;
  const cycle = Math.floor(world / 6); // 0 = first six worlds, 1 = deep six
  return {
    index,
    world,
    depth,
    boss,
    label: `${world + 1}-${depth + 1}`,
    generator: GENERATORS[index % GENERATORS.length],
    cols: 13 + tier * 2 + depth * 2 + (boss ? 2 : 0) + cycle * 2,
    rows: 9 + tier + depth + (boss ? 1 : 0) + cycle,
    sentinels: Math.min(8, 1 + tier + depth + cycle * 2),
    // Gloam wisps join from Emberdeep on: fast, fragile, relentless.
    wisps: world === 0 ? 0 : Math.min(5, tier + (boss ? 1 : 0) + cycle),
    // v5 menagerie: stalkers hunt by sight cone, patrollers walk fixed
    // waypoint rounds, ambushers fold in beside you on a timer.
    stalkers: world >= 2 ? Math.min(4, 1 + Math.floor((world - 2) / 2) + (boss ? 1 : 0)) : 0,
    patrollers: world >= 1 ? Math.min(4, 1 + Math.floor(world / 3) + (boss ? 1 : 0)) : 0,
    ambushers: world >= 4 ? Math.min(3, 1 + Math.floor((world - 4) / 3)) : 0,
    gems: 6 + tier * 2 + depth * 2 + cycle * 4,
    traps: 2 + tier * 2 + depth * 2 + cycle * 2,
    tools: 3 + (boss ? 1 : 0) + cycle,
    sigils: boss ? 3 : 0,
    baseTime: 105 + tier * 35 + depth * 25 + (boss ? 55 : 0) + cycle * 30,
    braid: 0.10 + tier * 0.03,
  };
}

export const TOTAL_LEVELS = 36;
export const TOTAL_LORE = TOTAL_LEVELS * 3; // three tablets per maze

export const SCORE = {
  gem: 100, key: 250, sigil: 300, oil: 40, heart: 150,
  stun: 60, wispStun: 90, bossHit: 400, bossDown: 1500, clear: 1000,
  secondLeft: 12, lore: 200, portal: 25, gateDash: 50,
  achievement: 500, ghostBeat: 750, relic: 600, mothGem: 100,
  tool: 80, stalkerStun: 120, patrollerStun: 100, ambusherStun: 160,
  draft: 300, endlessDepth: 400,
};

// Combo chain: scoring plays inside the window stack the chain; every
// three links raise the multiplier, up to x5. Let the window lapse and
// the chain — and the multiplier — falls back to x1.
export const COMBO_WINDOW_SECONDS = 4.5;
export const COMBO_MAX_MULTIPLIER = 5;
export function comboMultiplier(chain) {
  return Math.min(COMBO_MAX_MULTIPLIER, 1 + Math.floor(chain / 3));
}

export function formatClock(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function formatScore(n) {
  return Math.round(n).toLocaleString('en-US');
}
