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
];

// Every world's Warden has a name and a temper. Below half health each
// one enrages (Phase II): faster, red-ringed, and it calls wisps.
export const WARDEN_NAMES = [
  'WARDEN OF ROOTS', 'WARDEN OF EMBERS', 'WARDEN OF THE DROWNED BELL',
  'WARDEN OF THE HOLLOW', 'WARDEN OF FIRST LIGHT', 'THE ECLIPSE WARDEN',
];

export function levelSpec(index) {
  const world = Math.floor(index / 3);
  const depth = index % 3;
  const boss = depth === 2;
  return {
    index,
    world,
    depth,
    boss,
    label: `${world + 1}-${depth + 1}`,
    cols: 13 + world * 2 + depth * 2 + (boss ? 2 : 0),
    rows: 9 + world + depth + (boss ? 1 : 0),
    sentinels: 1 + world + depth,
    // Gloam wisps join from Emberdeep on: fast, fragile, relentless.
    wisps: world === 0 ? 0 : Math.min(4, world + (boss ? 1 : 0)),
    gems: 6 + world * 2 + depth * 2,
    traps: 2 + world * 2 + depth * 2,
    sigils: boss ? 3 : 0,
    baseTime: 105 + world * 35 + depth * 25 + (boss ? 55 : 0),
    braid: 0.10 + world * 0.03,
  };
}

export const TOTAL_LEVELS = 18;
export const TOTAL_LORE = TOTAL_LEVELS * 3; // three tablets per maze

export const SCORE = {
  gem: 100, key: 250, sigil: 300, oil: 40, heart: 150,
  stun: 60, wispStun: 90, bossHit: 400, bossDown: 1500, clear: 1000,
  secondLeft: 12, lore: 200, portal: 25, gateDash: 50,
  achievement: 500, ghostBeat: 750, relic: 600, mothGem: 100,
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
