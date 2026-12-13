// Lantern Deep — game state, movement, combat, pickups and campaign flow.
// Rendering lives in render.js, input in input.js, levels in world.js.

import {
  VIEW, DIFFICULTIES, TOTAL_LEVELS, SCORE, RUN_MODES, GENERATOR_LABELS,
  COMBO_WINDOW_SECONDS, comboMultiplier,
} from './config.js';
import { buildLevel, tileGrid, cellOf } from './world.js';
import { bfsPath, cellIndex, makeRng } from './rng-maze.js';
import {
  drawGame, boardGeometry, cellToPx, titleButtons, selectCells, titleActions,
} from './render.js';
import { createInput } from './input.js';
import { sfx, setMuted, isMuted } from './audio.js';
import {
  gateIsOpen, portalPartner, loreLineFor, medalFor, achievementById,
  TOOLS, toolById, UPGRADES, upgradeById,
  PORTAL_COOLDOWN_SECONDS, PORTAL_TRIGGER_RADIUS,
} from './mechanics.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW.width;
canvas.height = VIEW.height;
const statusEl = document.getElementById('status');

const params = new URLSearchParams(location.search);
// The campaign seed decides every maze. ?seed=N pins it, ?daily=1 (or
// pressing D on the title) uses today's date, so everyone who delves
// today races the same thirty-six mazes — and the same ghost rules.
function dailySeed() {
  const d = new Date();
  return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
}
let campaignSeed = Number(params.get('seed')) || 20261212;
let seedLabel = `seed ${campaignSeed}`;
if (params.get('daily')) {
  campaignSeed = dailySeed();
  seedLabel = `daily delve ${campaignSeed}`;
}

function loadBest() {
  try { return Number(localStorage.getItem('lantern-deep-best')) || 0; }
  catch { return 0; }
}
function saveBest(value) {
  try { localStorage.setItem('lantern-deep-best', String(value)); } catch { /* private mode */ }
}
function loadJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch { return fallback; }
}
function saveJson(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private mode */ }
}

const state = {
  mode: 'title',
  difficulty: DIFFICULTIES.delver,
  levelIndex: 0,
  level: null,
  tiles: null,
  player: { x: 0.5, y: 0.5, faceX: 1, invuln: 0 },
  hearts: 4, maxHearts: 4,
  score: 0, scoreAtLevelStart: 0, best: loadBest(),
  gemsGot: 0, campaignGems: 0, hasKey: false, sigilsGot: 0,
  loreGot: 0, campaignLore: 0, portalCooldown: 0, portalFx: 0,
  lastMedal: '', gateDashArmed: false,
  timeLeft: 0, elapsed: 0, steps: 0, campaignSteps: 0,
  stamina: 1, pulseCooldown: 0, pulseFx: 0, hints: 3,
  hintPath: null, hintUntil: 0,
  particles: [], floaters: [],
  message: '', messageUntil: 0, shake: 0,
  exitUnlocked: false, objective: null,
  autoPath: null, autoStep: 0,
  lanternRadius: 3.9, lanternBoost: 0,
  introUntil: 0, overReason: '', lastTickSecond: -1,
  lockedMessageAt: 0, stepSoundAt: 0,
  // v3 systems: ghost racing, achievements, medals, level select.
  seedLabel,
  achievements: new Set(loadJson('lantern-deep-achievements', [])),
  medals: loadJson('lantern-deep-medals', {}),
  toast: '', toastUntil: 0,
  ghost: null, ghostPos: null, ghostRecord: [], ghostSampleAt: 0,
  hurtThisLevel: false, selectIndex: 0, moveFxAt: 0,
  // v4 systems: combo chain, lantern moth, relic shrines.
  combo: 0, comboTimer: 0,
  moth: { x: 1.5, y: 1.5, angle: 0 }, mothGems: 0, mothFxAt: 0,
  channel: 0, channelShrine: null, relicsGot: 0,
  // v5 systems: keeper tools, upgrade drafts, run modes, new hunters.
  runMode: params.get('mode') && RUN_MODES[params.get('mode')]
    ? params.get('mode') : 'campaign',
  endlessDepth: 0,
  belt: {}, // toolId -> count
  shield: false, freezeTimer: 0, magnetTimer: 0, phaseTimer: 0,
  upgrades: new Set(), draftChoices: [], toolsUsed: 0,
};

let now = 0;

function say(message, seconds = 2.6) {
  state.message = message;
  state.messageUntil = now + seconds;
  if (statusEl) statusEl.textContent = message;
}

// Achievements pay once, toast loudly, and persist across campaigns.
function unlockAchievement(id) {
  if (state.achievements.has(id)) return;
  const def = achievementById(id);
  if (!def) return;
  state.achievements.add(id);
  saveJson('lantern-deep-achievements', [...state.achievements]);
  state.score += SCORE.achievement;
  state.toast = `★ ACHIEVEMENT — ${def.label}: ${def.desc} (+${SCORE.achievement})`;
  state.toastUntil = now + 3.6;
  burst(state.player.x, state.player.y, '#ffd166', 30, 140);
  sfx.sigil();
}

function hasUpgrade(id) { return state.upgrades.has(id); }
function allHunters() {
  const L = state.level;
  return [...L.sentinels, ...L.wisps, ...L.stalkers, ...L.patrollers,
    ...L.ambushers];
}

// Keeper tools: spend from the belt with keys 1-6.
function useTool(index) {
  if (state.mode !== 'playing') return;
  const tool = TOOLS[index];
  if (!tool || !(state.belt[tool.id] > 0)) {
    if (tool) say(`No ${tool.label} on your belt — find one in the maze.`);
    return;
  }
  state.belt[tool.id] -= 1;
  state.toolsUsed += 1;
  unlockAchievement('tool-user');
  const L = state.level;
  if (tool.id === 'frost') {
    state.freezeTimer = 4;
    const frozen = allHunters().filter((e) => !e.gone).length +
      (L.boss && !L.boss.down ? 1 : 0);
    if (frozen >= 5) unlockAchievement('frost-bell');
    burst(state.player.x, state.player.y, '#bfe9ff', 44, 170);
    say(`❄ Frost Bell — ${frozen} hunters frozen for 4s!`, 3);
    sfx.sigil();
  } else if (tool.id === 'flare') {
    L.cells.forEach((c) => L.explored.add(cellIndex(L.cols, c.x, c.y)));
    burst(state.player.x, state.player.y, '#fff3c4', 50, 200);
    say('☀ Chart Flare — the whole maze is charted!', 3);
    sfx.clear();
  } else if (tool.id === 'shield') {
    state.shield = true;
    say('⛨ Aegis Charm raised — the next hit is blocked.', 3);
    sfx.key();
  } else if (tool.id === 'magnet') {
    state.magnetTimer = 8;
    say('🧲 Gem Magnet humming — gems drift to you for 8s.', 3);
    sfx.gem();
  } else if (tool.id === 'sand') {
    state.timeLeft += 25;
    say('⏳ Hourglass Sand — +25 seconds on the clock.', 3);
    sfx.key();
  } else if (tool.id === 'phase') {
    state.phaseTimer = 3;
    say('👻 Phase Boots — walk through walls for 3s!', 3);
    sfx.pulse();
  }
}

// Upgrade draft: after a boss gate, choose 1 of 3 permanent upgrades.
function offerDraft() {
  const pool = UPGRADES.filter((u) => !state.upgrades.has(u.id));
  if (!pool.length) return false;
  const rng = makeRng(campaignSeed * 31 + state.levelIndex * 101 +
    state.upgrades.size * 7 + 5);
  const choices = [];
  const copy = pool.slice();
  while (choices.length < Math.min(3, copy.length)) {
    choices.push(copy.splice(Math.floor(rng() * copy.length), 1)[0]);
  }
  state.draftChoices = choices;
  state.mode = 'draft';
  return true;
}

function chooseDraft(index) {
  const choice = state.draftChoices[index];
  if (!choice) return;
  state.upgrades.add(choice.id);
  state.draftChoices = [];
  addScore(SCORE.draft, state.player, 'UPGRADE DRAFTED');
  unlockAchievement('drafter');
  if (state.upgrades.size >= 6) unlockAchievement('full-build');
  if (choice.id === 'extra-heart') {
    state.maxHearts += 1;
    state.hearts = Math.min(state.maxHearts, state.hearts + 1);
  }
  say(`${choice.icon} ${choice.label} drafted — ${choice.desc}.`, 3.6);
  sfx.clear();
  advanceAfterClear();
}

function advanceAfterClear() {
  state.hearts = Math.min(state.maxHearts, state.hearts + 1);
  if (state.runMode === 'endless') {
    state.endlessDepth += 1;
    if (state.endlessDepth >= 10) unlockAchievement('endless-10');
    addScore(SCORE.endlessDepth, state.player, 'ENDLESS DEPTH');
    campaignSeed += 1; // a fresh maze every depth, forever
    startLevel(state.endlessDepth % TOTAL_LEVELS, true);
  } else {
    startLevel(state.levelIndex + 1, true);
  }
  state.mode = 'intro';
  state.introUntil = now + 1.7;
}

// Ghost racing: your fastest clear of this exact maze (same seed,
// difficulty and depth) is recorded as a path and replayed as a pale
// lantern racing beside you. Beat it and it becomes you.
function ghostKey(index) {
  return `lantern-deep-ghost-${campaignSeed}-${state.difficulty.id}-${index}`;
}
function loadGhost(index) {
  const g = loadJson(ghostKey(index), null);
  state.ghost = g && Array.isArray(g.points) && g.points.length > 2 ? g : null;
  state.ghostPos = null;
  state.ghostRecord = [];
  state.ghostSampleAt = 0;
}
function ghostPositionAt(elapsed) {
  const g = state.ghost;
  if (!g) return null;
  const pts = g.points;
  if (elapsed >= g.time) {
    const last = pts[pts.length - 1];
    return { x: last[1], y: last[2], done: true };
  }
  // points are [t, x, y] sampled four times a second
  let lo = 0, hi = pts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (pts[mid][0] < elapsed) lo = mid + 1; else hi = mid;
  }
  const b = pts[lo];
  const a = pts[Math.max(0, lo - 1)];
  const span = Math.max(0.001, b[0] - a[0]);
  const f = Math.max(0, Math.min(1, (elapsed - a[0]) / span));
  return { x: a[1] + (b[1] - a[1]) * f, y: a[2] + (b[2] - a[2]) * f, done: false };
}

function burst(cellX, cellY, color, count = 16, power = 90) {
  const geo = boardGeometry(state.level);
  const p = cellToPx(geo, cellX, cellY);
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = (0.3 + Math.random() * 0.7) * power;
    state.particles.push({
      x: p.x, y: p.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30,
      r: 2 + Math.random() * 3, color, life: 0.7, maxLife: 0.7,
    });
  }
}

function floater(cellX, cellY, str, color = '#ffe9a8') {
  const geo = boardGeometry(state.level);
  const p = cellToPx(geo, cellX, cellY);
  state.floaters.push({ x: p.x, y: p.y - 18, str, color, life: 1.1, maxLife: 1.1 });
}

// Combo chain: every scoring play inside the window stacks the chain
// and is paid at the chain's multiplier (x1..x5). Level-clear and ghost
// bonuses are paid flat — they are the prize, not part of the chain.
function addScore(points, at, label) {
  const chained = label && label !== 'CLEAR' && label !== 'GHOST BEATEN' &&
    state.mode === 'playing';
  let paid = points;
  if (chained) {
    state.combo += 1;
    state.comboTimer = hasUpgrade('combo-grace') ? 7 : COMBO_WINDOW_SECONDS;
    const mult = comboMultiplier(state.combo);
    paid = points * mult;
    if (mult >= 4) unlockAchievement('combo-keeper');
    if (at) {
      floater(at.x, at.y,
        `+${paid} ${label}${mult > 1 ? ` ×${mult}` : ''}`,
        mult >= 3 ? '#ffd166' : '#ffe9a8');
    }
  } else if (at && label) {
    floater(at.x, at.y, `+${points} ${label}`);
  }
  if (state.runMode === 'timetrial') paid *= 2;
  state.score += paid;
}

function markExplored() {
  const level = state.level;
  const pc = cellOf(state.player);
  const radius = Math.ceil(state.lanternRadius);
  for (let y = pc.y - radius; y <= pc.y + radius; y++) {
    for (let x = pc.x - radius; x <= pc.x + radius; x++) {
      if (x < 0 || y < 0 || x >= level.cols || y >= level.rows) continue;
      const d = Math.hypot(x + 0.5 - state.player.x, y + 0.5 - state.player.y);
      if (d <= state.lanternRadius * 0.92) {
        level.explored.add(cellIndex(level.cols, x, y));
      }
    }
  }
}

function computeObjective() {
  const level = state.level;
  if (!state.hasKey) return { ...level.key, label: 'KEY' };
  if (level.door && !level.door.open) return { ...level.door, label: 'DOOR' };
  const sigil = level.sigils.find((s) => !s.taken);
  if (sigil) return { ...sigil, label: 'SIGIL' };
  if (level.boss && !level.boss.down) {
    return { x: Math.floor(level.boss.x), y: Math.floor(level.boss.y), label: 'WARDEN' };
  }
  return { ...level.exit, label: 'EXIT' };
}

function refreshDerived() {
  const level = state.level;
  state.exitUnlocked = state.hasKey &&
    (!level.door || level.door.open) &&
    (!level.boss || level.boss.down);
  state.objective = computeObjective();
  state.lanternRadius = state.difficulty.lantern +
    (state.lanternBoost > 0 ? 1.1 : 0) +
    (hasUpgrade('bright-lantern') ? 0.7 : 0) -
    (state.runMode === 'hardcore' ? 0.8 : 0);
}

function startLevel(index, keepScore = true) {
  state.levelIndex = index;
  state.level = buildLevel(index, campaignSeed, state.difficulty);
  state.tiles = tileGrid(state.level).tiles;
  state.player = {
    x: state.level.start.x + 0.5, y: state.level.start.y + 0.5,
    faceX: 1, invuln: 0,
  };
  state.maxHearts = state.difficulty.hearts + (hasUpgrade('extra-heart') ? 1 : 0);
  if (!keepScore) {
    state.belt = {};
    state.shield = false;
    state.upgrades = new Set();
    state.toolsUsed = 0;
    state.endlessDepth = 0;
    state.score = 0;
    state.campaignGems = 0;
    state.campaignSteps = 0;
    state.hearts = state.maxHearts;
  }
  state.scoreAtLevelStart = state.score;
  state.gemsGot = 0;
  state.hasKey = false;
  state.sigilsGot = 0;
  state.loreGot = 0;
  state.portalCooldown = 0;
  state.portalFx = 0;
  state.gateDashArmed = false;
  state.timeLeft = Math.round(state.level.timeLimit *
    (state.runMode === 'timetrial' ? 0.6 : 1)) +
    (hasUpgrade('time-keeper') ? 15 : 0);
  state.level.timeLimit = state.timeLeft;
  state.elapsed = 0;
  state.steps = 0;
  state.stamina = 1;
  state.pulseCooldown = 0;
  state.pulseFx = 0;
  state.hints = state.runMode === 'hardcore' ? 0
    : state.difficulty.hints + (hasUpgrade('hint-pouch') ? 2 : 0);
  state.freezeTimer = 0;
  state.magnetTimer = 0;
  state.phaseTimer = 0;
  state.hintPath = null;
  state.autoPath = null;
  state.particles = [];
  state.floaters = [];
  state.lanternBoost = 0;
  state.lastTickSecond = -1;
  state.hurtThisLevel = false;
  state.combo = 0;
  state.comboTimer = 0;
  state.channel = 0;
  state.channelShrine = null;
  state.relicsGot = 0;
  // The moth starts at your shoulder, wherever the maze begins.
  state.moth = {
    x: state.level.start.x + 1.1, y: state.level.start.y + 0.1, angle: 0,
  };
  state.seedLabel = seedLabel;
  loadGhost(index);
  refreshDerived();
  markExplored();
}

function beginCampaign(fromLevel = 0) {
  state.hearts = state.difficulty.hearts;
  startLevel(fromLevel, false);
  state.mode = 'intro';
  state.introUntil = now + 1.7;
  sfx.click();
  if (state.ghost) {
    say(`Your ghost cleared this maze in ${Math.round(state.ghost.time)}s. Race it.`, 3.2);
  }
}

function restartLevel() {
  state.score = state.scoreAtLevelStart;
  state.hearts = state.difficulty.hearts;
  const index = state.levelIndex;
  startLevel(index, true);
  state.score = state.scoreAtLevelStart;
  state.mode = 'playing';
  say('The lantern is relit. Same maze, wiser feet.');
}

function gameOver(reason) {
  state.mode = 'over';
  state.overReason = reason;
  if (state.score > state.best) {
    state.best = state.score;
    saveBest(state.best);
  }
  sfx.over();
}

function clearLevel() {
  const bonus = SCORE.clear + Math.ceil(state.timeLeft) * SCORE.secondLeft;
  addScore(bonus, state.level.exit, 'CLEAR');
  state.lastMedal = medalFor(state.timeLeft, state.level.timeLimit);
  state.campaignLore += state.loreGot;
  state.campaignGems += state.gemsGot;
  state.campaignSteps += state.steps;
  // Medal book for the level-select map: keep the best per depth.
  const rank = { CLEAR: 0, BRONZE: 1, SILVER: 2, GOLD: 3 };
  const prev = state.medals[state.levelIndex];
  if (!prev || rank[state.lastMedal] > rank[prev]) {
    state.medals[state.levelIndex] = state.lastMedal;
    saveJson('lantern-deep-medals', state.medals);
  }
  // Ghost book: a faster clear replaces the ghost; beating the old
  // one is its own feat.
  if (state.ghost && state.elapsed < state.ghost.time) {
    addScore(SCORE.ghostBeat, state.level.exit, 'GHOST BEATEN');
    unlockAchievement('ghost-beater');
  }
  if (!state.ghost || state.elapsed < state.ghost.time) {
    saveJson(ghostKey(state.levelIndex), {
      time: Math.round(state.elapsed * 10) / 10,
      points: state.ghostRecord,
    });
  }
  if (state.lastMedal === 'GOLD') unlockAchievement('gold');
  if (!state.hurtThisLevel) unlockAchievement('untouched');
  const charted = state.level.explored.size /
    (state.level.cols * state.level.rows);
  if (charted >= 0.9) unlockAchievement('cartographer');
  if (state.campaignLore >= 10) unlockAchievement('lorekeeper');
  if (state.campaignGems >= 40) unlockAchievement('gem-hoard');
  if (state.levelIndex === 14) unlockAchievement('dawn');
  if (state.levelIndex >= 18) unlockAchievement('deep-six');
  if (state.runMode === 'hardcore') unlockAchievement('hardcore-clear');
  if (state.levelIndex === 17) unlockAchievement('gloam-crown');
  if (state.levelIndex >= TOTAL_LEVELS - 1) unlockAchievement('lastlight');
  burst(state.level.exit.x + 0.5, state.level.exit.y + 0.5, '#8cffc1', 42, 150);
  sfx.clear();
  if (state.runMode !== 'endless' && state.levelIndex >= TOTAL_LEVELS - 1) {
    state.mode = 'victory';
    if (state.score > state.best) {
      state.best = state.score;
      saveBest(state.best);
    }
  } else {
    state.mode = 'clear';
  }
}

function hurt(source) {
  if (state.player.invuln > 0 || state.mode !== 'playing') return;
  if (state.shield) {
    state.shield = false;
    state.player.invuln = 1.8;
    burst(state.player.x, state.player.y, '#8fe8ff', 26, 140);
    say('⛨ The Aegis Charm shatters — hit blocked!');
    sfx.stun();
    return;
  }
  state.hearts -= 1;
  state.hurtThisLevel = true;
  state.channel = 0; // a hit breaks any relic channel
  state.channelShrine = null;
  state.combo = 0; // …and the combo chain with it
  state.comboTimer = 0;
  state.player.invuln = 1.8;
  state.shake = 0.7;
  burst(state.player.x, state.player.y, '#ff5d73', 18, 110);
  sfx.hurt();
  if (state.hearts <= 0) {
    gameOver(source === 'spikes'
      ? 'The spikes keep what the dark began.'
      : 'A sentinel snuffs the lantern.');
  } else {
    say(source === 'spikes' ? 'Spikes! Watch the floor cycle.'
      : source === 'wisp' ? 'A gloam wisp burns you — pulse (SPACE) scatters them!'
      : 'A sentinel strikes! Pulse (SPACE) to stun it.');
  }
}

// Circle (in cell units) against wall tiles and the locked door.
function collides(x, y) {
  if (state.phaseTimer > 0) {
    const level = state.level;
    return x < 0.3 || y < 0.3 || x > level.cols - 0.3 || y > level.rows - 0.3;
  }
  const level = state.level;
  const tw = level.cols * 2 + 1;
  // Cell-unit centre (cx + 0.5) is tile-grid centre (2cx + 1.5).
  const tx = x * 2 + 0.5, ty = y * 2 + 0.5, r = 0.36;
  for (let gy = Math.floor(ty - r); gy <= Math.floor(ty + r); gy++) {
    for (let gx = Math.floor(tx - r); gx <= Math.floor(tx + r); gx++) {
      if (gx < 0 || gy < 0 || gx >= tw || gy >= level.rows * 2 + 1) return true;
      if (state.tiles[gy * tw + gx] !== 1) continue;
      const nx = Math.max(gx, Math.min(tx, gx + 1));
      const ny = Math.max(gy, Math.min(ty, gy + 1));
      if (Math.hypot(tx - nx, ty - ny) < r) return true;
    }
  }
  const door = level.door;
  if (door && !door.open) {
    if (Math.hypot(x - (door.x + 0.5), y - (door.y + 0.5)) < 0.62) return true;
  }
  // A shut rune gate bars its cell — unless you are already inside it,
  // so a gate closing on you never traps you: you can always walk out.
  for (const gate of level.gates) {
    if (gateIsOpen(gate, now)) continue;
    const inside = Math.hypot(state.player.x - (gate.x + 0.5),
      state.player.y - (gate.y + 0.5)) < 0.62;
    if (!inside &&
        Math.hypot(x - (gate.x + 0.5), y - (gate.y + 0.5)) < 0.62) return true;
  }
  return false;
}

function movePlayer(dx, dy, dt) {
  const p = state.player;
  const dashing = input.dashing() && state.stamina > 0.02 && (dx || dy);
  const speed = (dashing ? 5.6 : 3.55) * (hasUpgrade('swift-boots') ? 1.12 : 1);
  if (dashing) state.stamina = Math.max(0, state.stamina - dt * (hasUpgrade('deep-lungs') ? 0.33 : 0.55));
  else state.stamina = Math.min(1, state.stamina + dt * 0.34);
  const nx = p.x + dx * speed * dt;
  const ny = p.y + dy * speed * dt;
  let moved = 0;
  if (!collides(nx, p.y)) { moved += Math.abs(nx - p.x); p.x = nx; }
  if (!collides(p.x, ny)) { moved += Math.abs(ny - p.y); p.y = ny; }
  if (dx) p.faceX = dx > 0 ? 1 : -1;
  state.steps += moved;
  p.moving = moved > 0 ? Math.min(1, (p.moving || 0) + dt * 6)
    : Math.max(0, (p.moving || 0) - dt * 8);
  // Juice: a dash leaves a lantern-flame trail, plain steps kick dust.
  if (moved > 0 && now - state.moveFxAt > (dashing ? 0.03 : 0.16)) {
    state.moveFxAt = now;
    const geo = boardGeometry(state.level);
    const px = cellToPx(geo, p.x, p.y);
    state.particles.push({
      x: px.x - dx * 10, y: px.y + 12 - dy * 6,
      vx: -dx * (dashing ? 60 : 12), vy: dashing ? -26 : -8,
      r: dashing ? 5 : 3, color: dashing ? '#ffd166' : 'rgba(220,200,160,0.8)',
      life: dashing ? 0.42 : 0.5, maxLife: 0.5,
    });
  }
  if (moved > 0 && now - state.stepSoundAt > 0.24) {
    state.stepSoundAt = now;
    sfx.step();
  }
  return moved;
}

function pathTo(target, allowDoorCell = false) {
  const level = state.level;
  const blocked = new Set();
  if (level.door && !level.door.open && !allowDoorCell) {
    blocked.add(cellIndex(level.cols, level.door.x, level.door.y));
  }
  // Click-to-walk and hint trails route around waystones: stepping on
  // one is a deliberate choice, never an auto-path surprise. (If the
  // target IS a waystone cell, allow it.)
  for (const portal of level.portals) {
    if (!(portal.x === target.x && portal.y === target.y)) {
      blocked.add(cellIndex(level.cols, portal.x, portal.y));
    }
  }
  const path = bfsPath(level.cells, level.cols, level.rows,
    cellOf(state.player), target, blocked);
  if (path) return path;
  // A waystone on the only corridor: better a route through it than none.
  const doorOnly = new Set();
  if (level.door && !level.door.open && !allowDoorCell) {
    doorOnly.add(cellIndex(level.cols, level.door.x, level.door.y));
  }
  return bfsPath(level.cells, level.cols, level.rows,
    cellOf(state.player), target, doorOnly);
}

function walkTo(cell) {
  const level = state.level;
  const isDoor = level.door && cell.x === level.door.x && cell.y === level.door.y;
  const path = pathTo(cell, isDoor);
  if (!path || path.length < 2) {
    if (isDoor && !state.hasKey) say('Barred shut. The brass key is somewhere behind you.');
    return;
  }
  state.autoPath = path;
  state.autoStep = 1;
}

function followAutoPath(dt) {
  if (!state.autoPath) return false;
  const target = state.autoPath[state.autoStep];
  if (!target) { state.autoPath = null; return false; }
  const tx = target.x + 0.5, ty = target.y + 0.5;
  const dx = tx - state.player.x, dy = ty - state.player.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 0.09) {
    state.autoStep += 1;
    if (state.autoStep >= state.autoPath.length) state.autoPath = null;
    return true;
  }
  movePlayer(dx / dist, dy / dist, dt);
  return true;
}

function pulse() {
  if (state.mode !== 'playing' || state.pulseCooldown > 0) return;
  state.pulseCooldown = hasUpgrade('quick-pulse') ? 1.32 : 2.2;
  state.pulseFx = 1;
  sfx.pulse();
  burst(state.player.x, state.player.y, '#ffe9a8', 22, 130);
  let stunned = 0;
  for (const enemy of state.level.sentinels) {
    if (Math.hypot(enemy.x - state.player.x, enemy.y - state.player.y) < 2.7) {
      enemy.stun = hasUpgrade('strong-pulse') ? 6 : 3;
      stunned += 1;
      addScore(SCORE.stun, enemy, 'STUN');
    }
  }
  // Wisps are fragile: the pulse scatters one outright. It re-forms
  // at its home cell a few seconds later, so the scatter buys a route.
  for (const wisp of state.level.wisps) {
    if (wisp.gone > 0) continue;
    if (Math.hypot(wisp.x - state.player.x, wisp.y - state.player.y) < 3.0) {
      wisp.gone = 6;
      wisp.path = [];
      stunned += 1;
      addScore(SCORE.wispStun, wisp, 'WISP SCATTERED');
      burst(wisp.x, wisp.y, '#a8f0ff', 26, 150);
      unlockAchievement('wisp-scatter');
    }
  }
  for (const [list, score, label, ach] of [
    [state.level.stalkers, SCORE.stalkerStun, 'STALKER STUNNED', 'stalker-blind'],
    [state.level.patrollers, SCORE.patrollerStun, 'PATROLLER STUNNED', 'patrol-breaker'],
    [state.level.ambushers, SCORE.ambusherStun, 'AMBUSHER STUNNED', 'ambush-turned'],
  ]) {
    for (const enemy of list) {
      if (Math.hypot(enemy.x - state.player.x, enemy.y - state.player.y) < 2.9) {
        enemy.stun = hasUpgrade('strong-pulse') ? 6 : 3;
        enemy.alert = 0;
        stunned += 1;
        addScore(score, enemy, label);
        burst(enemy.x, enemy.y, '#ffd166', 20, 130);
        if (enemy.kind === 'ambusher' && now - enemy.foldedAt < 2) {
          unlockAchievement(ach);
        } else if (enemy.kind !== 'ambusher') {
          unlockAchievement(ach);
        }
      }
    }
  }
  if (stunned) sfx.stun();
  const boss = state.level.boss;
  if (boss && !boss.down &&
      Math.hypot(boss.x - state.player.x, boss.y - state.player.y) < 3.1) {
    if (state.sigilsGot < state.level.sigils.length) {
      say('The Warden is shielded — light every sigil first!');
      sfx.locked();
    } else {
      boss.hp -= 1;
      boss.stun = 1.4;
      state.shake = 0.55;
      burst(boss.x, boss.y, '#ffd166', 30, 160);
      addScore(SCORE.bossHit, boss, 'WARDEN HIT');
      sfx.bossHit();
      // Phase II: below half health the Warden enrages — a third
      // faster, rune ring burning red, and a pair of gloam wisps
      // called to its side. The last pulses are the dangerous ones.
      if (!boss.phase2 && boss.hp > 0 && boss.hp * 2 <= boss.maxHp) {
        boss.phase2 = true;
        boss.speed *= 1.35;
        state.shake = 0.9;
        burst(boss.x, boss.y, '#ff6b6b', 48, 190);
        for (let i = 0; i < 2; i++) {
          state.level.wisps.push({
            x: boss.x + (i ? 1.4 : -1.4), y: boss.y + 0.8,
            home: { x: Math.floor(boss.x), y: Math.floor(boss.y) },
            kind: 'wisp', path: [], step: 0, stun: 0, repath: i * 0.3,
            hue: 7 + i, gone: 0, trail: [],
            speed: 2.3 * state.difficulty.enemyScale,
          });
        }
        say('The Warden ENRAGES — faster, and it calls wisps to its side!', 3.6);
        sfx.bossHit();
      }
      if (boss.hp <= 0) {
        boss.down = true;
        addScore(SCORE.bossDown, boss, 'WARDEN DOWN');
        unlockAchievement('warden-down');
        burst(boss.x, boss.y, '#8cffc1', 60, 190);
        say('The Hollow Warden falls. The EXIT is open!', 3.4);
      } else {
        say(`The Warden reels — ${boss.hp} pulse${boss.hp === 1 ? '' : 's'} to go!`);
      }
    }
  }
  refreshDerived();
}

function useHint() {
  if (state.mode !== 'playing') return;
  if (state.hints <= 0) {
    say('No trail hints left. The compass still points true.');
    sfx.locked();
    return;
  }
  const target = computeObjective();
  const path = pathTo(target, target.label === 'DOOR');
  if (!path) {
    say('No route to draw yet — explore a little further.');
    return;
  }
  state.hints -= 1;
  state.hintPath = path;
  state.hintUntil = now + 4.5;
  say(`Trail drawn to the ${target.label}. ${state.hints} hint${state.hints === 1 ? '' : 's'} left.`);
  sfx.key();
}

function checkPickups() {
  const level = state.level;
  const near = (item) =>
    Math.hypot(item.x + 0.5 - state.player.x, item.y + 0.5 - state.player.y) < 0.58;

  for (const gem of level.gems) {
    if (!gem.taken && near(gem)) {
      gem.taken = true;
      state.gemsGot += 1;
      addScore(hasUpgrade('gem-sense') ? 150 : SCORE.gem, gem, 'GEM');
      burst(gem.x + 0.5, gem.y + 0.5, level.world.gem, 12, 80);
      sfx.gem();
    }
  }
  if (!level.key.taken && near(level.key)) {
    level.key.taken = true;
    state.hasKey = true;
    addScore(SCORE.key, level.key, 'KEY');
    burst(level.key.x + 0.5, level.key.y + 0.5, '#ffd166', 20, 100);
    say(level.door ? 'Brass key found! Now the barred door.' : 'Brass key found! The EXIT can open.');
    sfx.key();
    unlockAchievement('first-key');
  }
  for (const sigil of level.sigils) {
    if (!sigil.taken && near(sigil)) {
      sigil.taken = true;
      state.sigilsGot += 1;
      addScore(SCORE.sigil, sigil, 'SIGIL');
      burst(sigil.x + 0.5, sigil.y + 0.5, '#8cffc1', 26, 120);
      say(state.sigilsGot >= level.sigils.length
        ? 'All sigils lit — the Warden can be hurt. Pulse it (SPACE)!'
        : `Sigil lit (${state.sigilsGot}/${level.sigils.length}).`);
      sfx.sigil();
    }
  }
  for (const o of level.oil) {
    if (!o.taken && near(o)) {
      o.taken = true;
      state.lanternBoost = 25;
      addScore(SCORE.oil, o, 'OIL');
      say('Lantern oil — your light reaches further for a while.');
      sfx.gem();
    }
  }
  for (const h of level.hearts) {
    if (!h.taken && near(h)) {
      h.taken = true;
      state.hearts = Math.min(state.maxHearts, state.hearts + 1);
      addScore(SCORE.heart, h, 'HEART');
      burst(h.x + 0.5, h.y + 0.5, '#ff5d73', 16, 90);
      sfx.key();
    }
  }
  for (const tool of level.tools) {
    if (!tool.taken && near(tool)) {
      tool.taken = true;
      state.belt[tool.kind] = (state.belt[tool.kind] || 0) + 1;
      const def = toolById(tool.kind);
      addScore(SCORE.tool, tool, def.label.toUpperCase());
      burst(tool.x + 0.5, tool.y + 0.5, '#8fe8ff', 18, 100);
      say(`${def.icon} ${def.label} on your belt (key ${TOOLS.indexOf(def) + 1}) — ${def.desc}.`, 3.2);
      sfx.key();
    }
  }
  const door = level.door;
  if (door && !door.open && state.hasKey &&
      Math.hypot(door.x + 0.5 - state.player.x, door.y + 0.5 - state.player.y) < 1.25) {
    door.open = true;
    burst(door.x + 0.5, door.y + 0.5, '#ffd166', 24, 110);
    say('The barred door grinds open.');
    sfx.door();
  }
  // Lore tablets: score, a line of the Deep's history, and the
  // completionist counter (36 across the campaign).
  for (const tablet of level.lore) {
    if (!tablet.taken && near(tablet)) {
      tablet.taken = true;
      state.loreGot += 1;
      addScore(SCORE.lore, tablet, 'LORE');
      burst(tablet.x + 0.5, tablet.y + 0.5, '#d3b8ff', 18, 95);
      say(`Lore ${state.loreGot}/${level.lore.length} — ${loreLineFor(state.levelIndex, tablet.index)}`, 4.2);
      sfx.sigil();
    }
  }
  // Waystone portals: step on one, arrive at its twin across the maze.
  // The cooldown keeps the arrival stone from bouncing you straight back.
  if (state.portalCooldown <= 0) {
    for (const portal of level.portals) {
      if (Math.hypot(portal.x + 0.5 - state.player.x,
          portal.y + 0.5 - state.player.y) < PORTAL_TRIGGER_RADIUS) {
        const twin = portalPartner(level, portal);
        if (!twin) break;
        burst(state.player.x, state.player.y, '#7df0ff', 26, 130);
        state.player.x = twin.x + 0.5;
        state.player.y = twin.y + 0.5;
        state.autoPath = null;
        state.portalCooldown = PORTAL_COOLDOWN_SECONDS;
        state.portalFx = 1;
        addScore(SCORE.portal, twin, 'WAYSTONE');
        burst(state.player.x, state.player.y, '#7df0ff', 26, 130);
        markExplored();
        say('The waystone folds the maze — you arrive at its twin.');
        sfx.pulse();
        unlockAchievement('waystone');
        break;
      }
    }
  }
  // Dashing through a rune gate in its warning shimmer pays a bonus:
  // the gate rewards nerve, not just patience.
  const pcNow = cellOf(state.player);
  const inGate = level.gates.some((g) => g.x === pcNow.x && g.y === pcNow.y);
  if (inGate && input.dashing()) state.gateDashArmed = true;
  if (!inGate && state.gateDashArmed) {
    state.gateDashArmed = false;
    addScore(SCORE.gateDash, pcNow, 'GATE DASH');
    say('Through the rune gate before it shut! +50');
    unlockAchievement('gate-dash');
  }
  for (const trap of level.traps) {
    const pc = cellOf(state.player);
    const up = Math.sin(now * 2.2 + trap.phase) > 0.44;
    if (up && pc.x === trap.x && pc.y === trap.y) hurt('spikes');
  }
  const exitDist = Math.hypot(
    level.exit.x + 0.5 - state.player.x, level.exit.y + 0.5 - state.player.y);
  if (exitDist < 0.62) {
    if (state.exitUnlocked) clearLevel();
    else if (now - state.lockedMessageAt > 2.4) {
      state.lockedMessageAt = now;
      const why = !state.hasKey ? 'It needs the brass key.'
        : level.door && !level.door.open ? 'The barred door still stands.'
        : 'The Warden still guards it.';
      say(`The EXIT is locked. ${why}`);
      sfx.locked();
    }
  }
  refreshDerived();
}

// The lantern moth: a companion that orbits your light, sheds sparkle,
// and gathers any gem it brushes — a second pair of hands that turns
// near-miss detours into score. It never fights and cannot be hurt.
function updateMoth(dt) {
  const moth = state.moth;
  moth.angle += dt * 2.1;
  const tx = state.player.x + Math.cos(moth.angle) * 1.15;
  const ty = state.player.y + Math.sin(moth.angle) * 0.9 - 0.35;
  const k = Math.min(1, dt * 3.2);
  moth.x += (tx - moth.x) * k;
  moth.y += (ty - moth.y) * k;
  if (now - state.mothFxAt > 0.09) {
    state.mothFxAt = now;
    const geo = boardGeometry(state.level);
    const p = cellToPx(geo, moth.x, moth.y);
    state.particles.push({
      x: p.x, y: p.y, vx: (Math.random() - 0.5) * 16, vy: 12 + Math.random() * 14,
      r: 1.8, color: 'rgba(255,233,168,0.9)', life: 0.55, maxLife: 0.55,
    });
  }
  for (const gem of state.level.gems) {
    if (gem.taken) continue;
    if (Math.hypot(gem.x + 0.5 - moth.x, gem.y + 0.5 - moth.y) < (hasUpgrade('moth-bond') ? 1.05 : 0.52)) {
      gem.taken = true;
      state.gemsGot += 1;
      state.mothGems += 1;
      addScore(SCORE.mothGem, gem, 'MOTH GEM');
      burst(gem.x + 0.5, gem.y + 0.5, state.level.world.gem, 12, 80);
      sfx.gem();
      if (state.mothGems >= 5) unlockAchievement('moth-friend');
    }
  }
}

// Relic shrines pay the patient: stand on the shrine and channel for
// 2.5 seconds — standing still while the maze hunts — for score,
// twenty seconds of clock and a full stamina bar. Step off and the
// channel bleeds away; get hit and it breaks.
const CHANNEL_SECONDS = 2.5;
function updateShrines(dt) {
  const level = state.level;
  const shrine = level.shrines.find((s) => !s.taken &&
    Math.hypot(s.x + 0.5 - state.player.x, s.y + 0.5 - state.player.y) < 0.62);
  if (shrine) {
    if (state.channelShrine !== shrine) {
      state.channelShrine = shrine;
      state.channel = Math.min(state.channel, 0.01);
      say('Channeling the relic shrine — hold still…', 2.2);
    }
    state.channel += dt / (hasUpgrade('shrine-patience') ? CHANNEL_SECONDS * 0.6 : CHANNEL_SECONDS);
    if (Math.random() < dt * 22) {
      burst(shrine.x + 0.5, shrine.y + 0.5, '#ffd166', 2, 55);
    }
    if (state.channel >= 1) {
      shrine.taken = true;
      state.channel = 0;
      state.channelShrine = null;
      state.relicsGot += 1;
      state.timeLeft += hasUpgrade('shrine-patience') ? 30 : 20;
      state.stamina = 1;
      addScore(SCORE.relic, shrine, 'RELIC');
      burst(shrine.x + 0.5, shrine.y + 0.5, '#ffd166', 44, 170);
      say('Relic claimed! +20 seconds, stamina restored.', 3.2);
      sfx.sigil();
      unlockAchievement('relic-hunter');
    }
  } else {
    state.channel = Math.max(0, state.channel - dt * 0.7);
    if (state.channel === 0) state.channelShrine = null;
  }
}

function updateEnemy(enemy, dt, isBoss) {
  const level = state.level;
  // Never let a hunter drift off the board (Phase II wisps spawn beside
  // the Warden, who may lair at the edge): pathfinding assumes in-grid.
  enemy.x = Math.max(0.5, Math.min(level.cols - 0.5, enemy.x));
  enemy.y = Math.max(0.5, Math.min(level.rows - 0.5, enemy.y));
  if (enemy.stun > 0) {
    enemy.stun -= dt;
    return;
  }
  const distToPlayer = Math.hypot(enemy.x - state.player.x, enemy.y - state.player.y);
  enemy.repath -= dt;
  if (enemy.repath <= 0) {
    enemy.repath = 0.75 + Math.random() * 0.4;
    // Stalkers hunt by sight cone: they only chase inside their facing
    // cone with clear corridor sight; patrollers hold their round
    // unless you stray close; ambushers always know roughly where.
    let seesPlayer = true;
    if (enemy.kind === 'stalker') {
      const angTo = Math.atan2(state.player.y - enemy.y,
        state.player.x - enemy.x);
      let diff = Math.abs(angTo - (enemy.face || 0)) % (Math.PI * 2);
      if (diff > Math.PI) diff = Math.PI * 2 - diff;
      seesPlayer = diff < 0.85 && distToPlayer < 7.5;
      enemy.alert = seesPlayer ? 1 : Math.max(0, (enemy.alert || 0) - 0.4);
    }
    const chaseRange = isBoss
      ? (state.sigilsGot >= level.sigils.length ? 9 : 4.2)
      : enemy.kind === 'wisp' ? 9.5
      : enemy.kind === 'stalker' ? (seesPlayer ? 7.5 : 1.6)
      : enemy.kind === 'patroller' ? 2.6
      : enemy.kind === 'ambusher' ? 8 : 6.5;
    let target;
    if (distToPlayer < chaseRange) target = cellOf(state.player);
    else if (enemy.kind === 'patroller' && enemy.posts) {
      const post = enemy.posts[enemy.postIndex % enemy.posts.length];
      if (Math.hypot(enemy.x - (post.x + 0.5), enemy.y - (post.y + 0.5)) < 0.7) {
        enemy.postIndex += 1;
      }
      target = enemy.posts[enemy.postIndex % enemy.posts.length];
    }
    else if (isBoss) target = enemy.home;
    else {
      const rng = makeRng(Math.floor(now * 10) + enemy.home.x * 31 + enemy.home.y);
      target = {
        x: Math.max(0, Math.min(level.cols - 1, enemy.home.x + Math.floor(rng() * 7) - 3)),
        y: Math.max(0, Math.min(level.rows - 1, enemy.home.y + Math.floor(rng() * 7) - 3)),
      };
    }
    const path = bfsPath(level.cells, level.cols, level.rows,
      cellOf(enemy), target, new Set());
    if (path && path.length > 1) {
      enemy.path = path;
      enemy.step = 1;
    }
  }
  const target = enemy.path[enemy.step];
  if (!target) return;
  const tx = target.x + 0.5, ty = target.y + 0.5;
  const dx = tx - enemy.x, dy = ty - enemy.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 0.08) {
    enemy.step += 1;
    return;
  }
  const speed = enemy.speed * (distToPlayer < 3 ? 1.12 : 0.82) *
    (enemy.alert ? 1.25 : 1);
  enemy.face = Math.atan2(dy, dx);
  enemy.x += (dx / dist) * speed * dt;
  enemy.y += (dy / dist) * speed * dt;
}

function update(dt) {
  state.shake = Math.max(0, state.shake - dt * 1.8);
  state.pulseFx = Math.max(0, state.pulseFx - dt * 2.4);
  for (const pt of state.particles) {
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vy += 130 * dt;
    pt.life -= dt;
  }
  state.particles = state.particles.filter((p) => p.life > 0);
  for (const f of state.floaters) {
    f.y -= 34 * dt;
    f.life -= dt;
  }
  state.floaters = state.floaters.filter((f) => f.life > 0);

  if (state.mode === 'intro' && now >= state.introUntil) state.mode = 'playing';
  if (state.mode !== 'playing') return;

  state.elapsed += dt;
  state.timeLeft -= dt;
  state.pulseCooldown = Math.max(0, state.pulseCooldown - dt);
  state.portalCooldown = Math.max(0, state.portalCooldown - dt);
  state.portalFx = Math.max(0, state.portalFx - dt * 1.8);
  state.lanternBoost = Math.max(0, state.lanternBoost - dt);
  state.freezeTimer = Math.max(0, state.freezeTimer - dt);
  state.magnetTimer = Math.max(0, state.magnetTimer - dt);
  if (state.phaseTimer > 0) {
    state.phaseTimer = Math.max(0, state.phaseTimer - dt);
    const pc = cellOf(state.player);
    const cell = state.level.cells[pc.y * state.level.cols + pc.x];
    if (cell && cell.walls.filter(Boolean).length >= 2 &&
        Math.hypot(state.player.x - (pc.x + 0.5),
          state.player.y - (pc.y + 0.5)) > 0.42) {
      unlockAchievement('phase-walker');
    }
  }
  if (state.magnetTimer > 0) {
    for (const gem of state.level.gems) {
      if (gem.taken) continue;
      const gx = gem.x + 0.5, gy = gem.y + 0.5;
      const d = Math.hypot(gx - state.player.x, gy - state.player.y);
      if (d < 3.2 && d > 0.05) {
        gem.x += ((state.player.x - gx) / d) * dt * 2.4;
        gem.y += ((state.player.y - gy) / d) * dt * 2.4;
      }
    }
  }
  state.player.invuln = Math.max(0, state.player.invuln - dt);
  refreshDerived();

  const whole = Math.ceil(state.timeLeft);
  if (whole <= 10 && whole >= 1 && whole !== state.lastTickSecond) {
    state.lastTickSecond = whole;
    sfx.tick();
  }
  if (state.timeLeft <= 0) {
    state.timeLeft = 0;
    gameOver('The clock dies, and the maze keeps its exit.');
    return;
  }

  const axis = input.axis();
  if (axis.x || axis.y) {
    state.autoPath = null;
    movePlayer(axis.x, axis.y, dt);
  } else {
    followAutoPath(dt);
  }
  markExplored();
  checkPickups();
  if (state.mode !== 'playing') return;

  // Combo window: let it lapse and the chain falls back to x1.
  if (state.comboTimer > 0) {
    state.comboTimer -= dt;
    if (state.comboTimer <= 0) state.combo = 0;
  }
  updateMoth(dt);
  updateShrines(dt);

  // Ghost: sample our own run four times a second, replay the best.
  if (state.elapsed - state.ghostSampleAt >= 0.25) {
    state.ghostSampleAt = state.elapsed;
    state.ghostRecord.push([
      Math.round(state.elapsed * 100) / 100,
      Math.round(state.player.x * 100) / 100,
      Math.round(state.player.y * 100) / 100,
    ]);
  }
  state.ghostPos = ghostPositionAt(state.elapsed);

  const frozen = state.freezeTimer > 0;
  for (const enemy of state.level.sentinels) {
    if (!frozen) updateEnemy(enemy, dt, false);
    if (Math.hypot(enemy.x - state.player.x, enemy.y - state.player.y) < 0.46) {
      if (state.player.invuln <= 0) enemy.stun = Math.max(enemy.stun, 1.2);
      hurt('sentinel');
    }
  }
  for (const wisp of state.level.wisps) {
    if (wisp.gone > 0) {
      wisp.gone -= dt;
      if (wisp.gone <= 0) {
        wisp.x = wisp.home.x + 0.5;
        wisp.y = wisp.home.y + 0.5;
        burst(wisp.x, wisp.y, '#a8f0ff', 14, 80);
      }
      continue;
    }
    // Flame trail: the wisp writes its speed across the corridor.
    wisp.trail.push({ x: wisp.x, y: wisp.y, life: 0.45 });
    if (wisp.trail.length > 26) wisp.trail.shift();
    for (const t of wisp.trail) t.life -= dt;
    wisp.trail = wisp.trail.filter((t) => t.life > 0);
    if (!frozen) updateEnemy(wisp, dt, false);
    if (Math.hypot(wisp.x - state.player.x, wisp.y - state.player.y) < 0.42) {
      // A touch burns — and burns the wisp out with it.
      if (state.player.invuln <= 0) {
        wisp.gone = 5;
        burst(wisp.x, wisp.y, '#ffb26b', 22, 130);
      }
      hurt('wisp');
    }
  }
  for (const hunter of [...state.level.stalkers,
    ...state.level.patrollers, ...state.level.ambushers]) {
    if (hunter.kind === 'ambusher' && !frozen) {
      hunter.foldTimer -= dt;
      if (hunter.foldTimer <= 0) {
        hunter.foldTimer = 7 + Math.random() * 4;
        hunter.foldedAt = now;
        const ang = Math.random() * Math.PI * 2;
        hunter.x = Math.max(0.5, Math.min(state.level.cols - 0.5,
          state.player.x + Math.cos(ang) * 3.2));
        hunter.y = Math.max(0.5, Math.min(state.level.rows - 0.5,
          state.player.y + Math.sin(ang) * 3.2));
        hunter.path = [];
        burst(hunter.x, hunter.y, '#c8a8ff', 30, 150);
        say('🌀 An ambusher folds in beside you — pulse it!', 2.4);
        sfx.locked();
      }
    }
    if (!frozen) updateEnemy(hunter, dt, false);
    if (Math.hypot(hunter.x - state.player.x,
        hunter.y - state.player.y) < 0.46) {
      if (state.player.invuln <= 0) hunter.stun = Math.max(hunter.stun, 1.2);
      hurt(hunter.kind);
    }
  }
  const boss = state.level.boss;
  if (boss && !boss.down) {
    if (!frozen) updateEnemy(boss, dt, true);
    if (Math.hypot(boss.x - state.player.x, boss.y - state.player.y) < 0.78) {
      hurt('warden');
    }
  }
}

function setDifficulty(id) {
  state.difficulty = DIFFICULTIES[id];
  state.hearts = state.difficulty.hearts;
  startLevel(state.levelIndex, state.mode !== 'title');
  if (state.mode === 'title') state.mode = 'title';
  refreshDerived();
  markExplored();
}

function onKey(key) {
  if (key === 'm') {
    setMuted(!isMuted());
    say(isMuted() ? 'Sound off.' : 'Sound on.');
    return;
  }
  if (state.mode === 'title') {
    if (key === '1') setDifficulty('wanderer');
    else if (key === '2') setDifficulty('delver');
    else if (key === '3') setDifficulty('nightmare');
    else if (key === 'enter' || key === ' ') beginCampaign();
    else if (key === 'e') { state.runMode = 'endless'; beginCampaign(); say('♾ ENDLESS DELVE — depth after depth, scaling forever.', 3.4); }
    else if (key === 't') { state.runMode = 'timetrial'; beginCampaign(); say('⏱ TIME TRIAL — 60% clock, double score.', 3.4); }
    else if (key === 'x') { state.runMode = 'hardcore'; beginCampaign(); say('💀 HARDCORE — no minimap, no hints, thin light.', 3.4); }
    else if (key === 'c') { state.runMode = 'campaign'; beginCampaign(); }
    else if (key === 'h') state.mode = 'help';
    else if (key === 'l') state.mode = 'select';
    else if (key === 'd') {
      campaignSeed = dailySeed();
      state.runMode = 'daily';
      seedLabel = `daily delve ${campaignSeed}`;
      beginCampaign();
      say(`Daily delve ${campaignSeed} — same mazes for everyone today.`, 3.4);
    }
    return;
  }
  if (state.mode === 'select') {
    const col = state.selectIndex % 3;
    const row = Math.floor(state.selectIndex / 3);
    if (key === 'arrowright' || key === 'd') {
      state.selectIndex = row * 3 + Math.min(2, col + 1);
    } else if (key === 'arrowleft' || key === 'a') {
      state.selectIndex = row * 3 + Math.max(0, col - 1);
    } else if (key === 'arrowdown' || key === 's') {
      state.selectIndex = Math.min(TOTAL_LEVELS - 1, state.selectIndex + 3);
    } else if (key === 'arrowup' || key === 'w') {
      state.selectIndex = Math.max(0, state.selectIndex - 3);
    } else if (key === 'enter' || key === ' ') {
      beginCampaign(state.selectIndex);
    } else if (key === 'escape' || key === 'l') {
      state.mode = 'title';
    }
    return;
  }
  if (key === 'h') {
    state.mode = state.mode === 'help' ? 'playing' : 'help';
    return;
  }
  if (state.mode === 'help') return;
  if (key === 'p' || key === 'escape') {
    if (state.mode === 'playing') state.mode = 'paused';
    else if (state.mode === 'paused') state.mode = 'playing';
    else if (state.mode === 'over' || state.mode === 'victory') {
      startLevel(0, false);
      state.mode = 'title';
    }
    return;
  }
  if (state.mode === 'intro' && (key === 'enter' || key === ' ')) {
    state.mode = 'playing';
    return;
  }
  if (state.mode === 'draft') {
    if (key === '1' || key === '2' || key === '3') chooseDraft(Number(key) - 1);
    return;
  }
  if (state.mode === 'clear' && (key === 'enter' || key === ' ')) {
    // Boss gates pay a keeper upgrade draft before the next world.
    if (state.level.spec.boss && offerDraft()) return;
    advanceAfterClear();
    return;
  }
  if ((state.mode === 'over' || state.mode === 'victory') &&
      (key === 'enter' || key === ' ')) {
    if (state.mode === 'victory') beginCampaign();
    else restartLevel();
    return;
  }
  if (state.mode !== 'playing') return;
  if (key >= '1' && key <= '6') useTool(Number(key) - 1);
  else if (key === ' ') pulse();
  else if (key === 't') useHint();
  else if (key === 'r') restartLevel();
  else if (key === 'l') state.mode = 'select';
}

function onPointerDown(point) {
  if (state.mode === 'select') {
    const cell = selectCells().find((b) =>
      point.x >= b.x && point.x <= b.x + b.w &&
      point.y >= b.y && point.y <= b.y + b.h);
    if (cell) {
      if (state.selectIndex === cell.index) beginCampaign(cell.index);
      else state.selectIndex = cell.index;
    }
    return;
  }
  if (state.mode === 'title') {
    const action = titleActions().find((b) =>
      point.x >= b.x && point.x <= b.x + b.w &&
      point.y >= b.y && point.y <= b.y + b.h);
    if (action) { onKey(action.id); return; }
    const button = titleButtons().find((b) =>
      point.x >= b.x && point.x <= b.x + b.w &&
      point.y >= b.y && point.y <= b.y + b.h);
    if (button) {
      if (state.difficulty.id === button.id) beginCampaign();
      else {
        setDifficulty(button.id);
        say(`${state.difficulty.label} chosen — click again or press ENTER.`);
      }
    }
    return;
  }
  if (state.mode === 'help' || state.mode === 'paused') {
    state.mode = 'playing';
    return;
  }
  if (state.mode === 'intro') { state.mode = 'playing'; return; }
  if (state.mode === 'draft') {
    const i = state.draftChoices.findIndex((_, k) =>
      point.x >= 300 + k * 240 && point.x <= 520 + k * 240 &&
      point.y >= 300 && point.y <= 500);
    if (i >= 0) chooseDraft(i);
    return;
  }
  if (state.mode === 'clear') { onKey('enter'); return; }
  if (state.mode === 'over' || state.mode === 'victory') { onKey('enter'); return; }
  if (state.mode !== 'playing') return;
  const geo = boardGeometry(state.level);
  const cell = {
    x: Math.floor((point.x - geo.ox) / geo.cell),
    y: Math.floor((point.y - geo.oy) / geo.cell),
  };
  if (cell.x >= 0 && cell.y >= 0 &&
      cell.x < state.level.cols && cell.y < state.level.rows) {
    walkTo(cell);
  }
}

const input = createInput(canvas, {
  onKey,
  onPointerDown,
  onPointerDrag(point, start) {
    // A swipe steers: nudge an auto-walk two cells in the swipe direction.
    if (state.mode !== 'playing') return;
    const dx = point.x - start.x, dy = point.y - start.y;
    if (Math.hypot(dx, dy) < 46) return;
    const pc = cellOf(state.player);
    const target = Math.abs(dx) > Math.abs(dy)
      ? { x: pc.x + Math.sign(dx) * 2, y: pc.y }
      : { x: pc.x, y: pc.y + Math.sign(dy) * 2 };
    target.x = Math.max(0, Math.min(state.level.cols - 1, target.x));
    target.y = Math.max(0, Math.min(state.level.rows - 1, target.y));
    walkTo(target);
    start.x = point.x;
    start.y = point.y;
  },
  onPointerUp() { /* tap-to-walk already fired on pointerdown */ },
});

// Deterministic staging for screenshots: real game states, arranged so a
// still frame shows the systems working. All four shots are gameplay:
// ?shot=cover|mossgate|boss|voidspire (title/win kept for debugging).
function chartAround(level, cx, cy, r) {
  for (let y = cy - r; y <= cy + r; y++) {
    for (let x = cx - r; x <= cx + r; x++) {
      if (x >= 0 && y >= 0 && x < level.cols && y < level.rows) {
        level.explored.add(cellIndex(level.cols, x, y));
      }
    }
  }
}

function chartSystems(level) {
  // Chart the v2/v4 systems so a still frame shows them working: both
  // waystone portals, every lore tablet, rune gate and relic shrine.
  for (const p of [...level.portals, ...level.lore, ...level.gates,
    ...level.shrines, ...level.tools]) {
    chartAround(level, p.x, p.y, 1);
  }
}

// Stage the v3 systems into a still frame: wisps and a sentinel close
// in, the ghost races alongside, a pulse ring and score floaters hang
// in the air, and an achievement toast crowns the board.
function stageJuice(level, toastText) {
  const px = state.player.x, py = state.player.y;
  // Staged frames hold still for the camera: no spike/enemy hit may
  // reset the combo or flash the player mid-shot.
  state.player.invuln = 99;
  const clampX = (v) => Math.max(0.6, Math.min(level.cols - 0.6, v));
  const clampY = (v) => Math.max(0.6, Math.min(level.rows - 0.6, v));
  level.wisps.slice(0, 3).forEach((w, i) => {
    w.gone = 0;
    w.x = clampX(px + [-2.4, 2.8, 1.6][i]);
    w.y = clampY(py + [-1.2, -2.0, 2.2][i]);
    w.trail = Array.from({ length: 14 }, (_, k) => ({
      x: w.x - (14 - k) * 0.09 * (i - 1 || 1),
      y: w.y + Math.sin(k * 0.8 + i) * 0.14,
      life: 0.45 * (k / 14),
    }));
  });
  level.sentinels.slice(0, 2).forEach((e, i) => {
    e.x = clampX(px + [3.4, -3.6][i]);
    e.y = clampY(py + [1.4, 2.4][i]);
    e.stun = i === 0 ? 2 : 0;
  });
  state.ghost = { time: 187, points: [[0, px - 2, py + 1], [187, level.exit.x, level.exit.y]] };
  state.ghostPos = { x: px - 1.7, y: py + 1.15, done: false };
  state.pulseFx = 0.72;
  state.achievements = new Set(['first-key', 'waystone', 'gate-dash',
    'wisp-scatter', 'warden-down', 'gold', 'lorekeeper', 'combo-keeper',
    'relic-hunter', 'moth-friend']);
  state.toast = toastText;
  state.toastUntil = 1e9;
  // v4 systems mid-flight: combo chain at x4 with a full window, and
  // the lantern moth at the player's shoulder trailing sparkle.
  state.combo = 11;
  state.comboTimer = 4.5;
  state.moth = { x: px + 1.15, y: py - 0.75, angle: 0.6 };
  state.mothGems = 4;
  const geo = boardGeometry(level);
  for (let k = 0; k < 12; k++) {
    const p = cellToPx(geo, state.moth.x - k * 0.09, state.moth.y + k * 0.05);
    state.particles.push({
      x: p.x, y: p.y, vx: -8, vy: 16, r: 2,
      color: 'rgba(255,233,168,0.95)', life: 0.55, maxLife: 0.55,
    });
  }
  // v5 systems on show: full tool belt, drafted upgrades, and the new
  // hunters closing in — stalker cone lit, ambusher mid-fold.
  state.belt = { frost: 1, flare: 1, shield: 1, magnet: 2, sand: 1, phase: 1 };
  state.shield = true;
  state.upgrades = new Set(['bright-lantern', 'swift-boots', 'combo-grace',
    'moth-bond', 'strong-pulse', 'gem-sense']);
  const clampHX = (v) => Math.max(0.6, Math.min(level.cols - 0.6, v));
  const clampHY = (v) => Math.max(0.6, Math.min(level.rows - 0.6, v));
  level.stalkers.slice(0, 2).forEach((e, i) => {
    e.x = clampHX(px + [-4.2, 4.6][i]);
    e.y = clampHY(py + [-2.6, 2.8][i]);
    e.face = Math.atan2(py - e.y, px - e.x);
    e.alert = 1;
  });
  level.patrollers.slice(0, 2).forEach((e, i) => {
    e.x = clampHX(px + [5.2, -5.4][i]);
    e.y = clampHY(py + [-3.4, 0.8][i]);
  });
  level.ambushers.slice(0, 1).forEach((e) => {
    e.x = clampHX(px + 2.6);
    e.y = clampHY(py - 2.8);
    e.foldedAt = now;
  });
  burst(px, py - 1, '#ffd166', 18, 110);
  floater(px + 1, py - 1.4, '+360 WISP SCATTERED ×4', '#ffd166');
  floater(px - 1.6, py - 2.0, '+1200 SIGIL ×4', '#8cffc1');
  floater(px + 1.7, py + 0.6, '+400 MOTH GEM ×4', '#ffe9a8');
}

// Pick the solution cell nearest the board centre in a progress band,
// so staged frames put the action (and lantern light) mid-board.
function centreStageCell(level, loFrac, hiFrac) {
  const sol = level.solution;
  let best = sol[Math.floor(sol.length * loFrac)];
  let bestD = 1e9;
  for (let i = Math.floor(sol.length * loFrac);
       i < Math.floor(sol.length * hiFrac); i++) {
    const c = sol[i];
    const d = Math.hypot(c.x - level.cols / 2, c.y - level.rows / 2);
    if (d < bestD) { bestD = d; best = c; }
  }
  return best;
}

function stageShot(kind) {
  if (kind === 'title') {
    startLevel(0, false);
    state.mode = 'title';
    return;
  }
  if (kind === 'mossgate') {
    // First maze, early delve: map half-charted, key route visible,
    // waystone and lore tablet already found.
    state.hearts = 4;
    startLevel(0, false);
    state.score = 650;
    state.scoreAtLevelStart = 650;
    state.mode = 'playing';
    const level = state.level;
    const at = level.solution[Math.floor(level.solution.length * 0.38)];
    state.player.x = at.x + 0.5;
    state.player.y = at.y + 0.5;
    level.solution.slice(0, Math.floor(level.solution.length * 0.62))
      .forEach((c) => chartAround(level, c.x, c.y, 2));
    chartSystems(level);
    chartAround(level, level.key.x, level.key.y, 1);
    state.gemsGot = 3;
    level.gems.slice(0, 3).forEach((g) => { g.taken = true; });
    state.loreGot = 1;
    if (level.lore[0]) level.lore[0].taken = true;
    state.steps = 84;
    state.timeLeft = 118;
    refreshDerived();
    stageJuice(level, '★ ACHIEVEMENT — Fold Walker: ride a waystone portal (+500)');
    level.wisps = []; // Mossgate has no wisps yet; keep the frame honest
    say('Mossgate — chart the map, find the brass key, mind the rune gate.', 30);
    return;
  }
  if (kind === 'gloamspire' || kind === 'voidspire') {
    // Sixth world, first depth: eclipse-dark Gloamspire, the player
    // mid-channel on a relic shrine while the combo chain burns —
    // standing still in the dark, on purpose, for +600 and +20s.
    state.hearts = 3;
    startLevel(15, false);
    state.score = 27460;
    state.scoreAtLevelStart = 27460;
    state.mode = 'playing';
    const level = state.level;
    level.cells.forEach((c) => level.explored.add(cellIndex(level.cols, c.x, c.y)));
    level.key.taken = true;
    state.hasKey = true;
    if (level.door) level.door.open = true;
    state.gemsGot = 12;
    level.gems.slice(0, 12).forEach((g) => { g.taken = true; });
    state.loreGot = 2;
    level.lore.slice(0, 2).forEach((t) => { t.taken = true; });
    const shrine = level.shrines[0];
    if (shrine) {
      state.player.x = shrine.x + 0.5;
      state.player.y = shrine.y + 0.5;
      state.channel = 0.68;
      state.channelShrine = shrine;
    }
    state.steps = 388;
    state.timeLeft = 214;
    state.hints = 2;
    refreshDerived();
    const target = computeObjective();
    state.hintPath = pathTo(target, false);
    state.hintUntil = 1e9;
    stageJuice(level, '★ ACHIEVEMENT — Patient in the Dark: channel a relic shrine (+500)');
    // stageJuice parks the moth by the player; keep the channel ring.
    if (shrine) { state.channel = 0.68; state.channelShrine = shrine; }
    say('Gloamspire — channeling the relic shrine. Hold still…', 30);
    return;
  }
  if (kind === 'boss') {
    state.hearts = 3;
    startLevel(8, false);
    state.score = 9640;
    state.scoreAtLevelStart = 9640;
    state.mode = 'playing';
    const level = state.level;
    // Mid-board staging: keep the fight clear of the toast and edges.
    let at = centreStageCell(level, 0.45, 0.85);
    let bestD = 1e9;
    const sol = level.solution;
    for (let i = Math.floor(sol.length * 0.2); i < Math.floor(sol.length * 0.95); i++) {
      const c = sol[i];
      // Prefer mid-board; heavily penalise the toast strip and edges.
      let d = Math.hypot(c.x - level.cols / 2, c.y - level.rows / 2);
      if (c.y < 3) d += 30;
      if (c.y > level.rows - 4) d += 12;
      if (c.x > level.cols - 7) d += 12;
      if (c.x < 3) d += 8;
      if (d < bestD) { bestD = d; at = c; }
    }
    state.player.x = at.x + 0.5;
    state.player.y = at.y + 0.5;
    if (level.boss) {
      level.boss.x = Math.min(level.cols - 0.6, at.x + 3.6);
      level.boss.y = Math.max(1.6, at.y - 1.4);
      // Phase II enrage on show: below half health, red rune ring.
      level.boss.hp = 2;
      level.boss.phase2 = true;
    }
    level.solution.forEach((c) => {
      for (let y = c.y - 3; y <= c.y + 3; y++) {
        for (let x = c.x - 3; x <= c.x + 3; x++) {
          if (x >= 0 && y >= 0 && x < level.cols && y < level.rows) {
            level.explored.add(cellIndex(level.cols, x, y));
          }
        }
      }
    });
    level.key.taken = true;
    state.hasKey = true;
    if (level.door) level.door.open = true;
    level.sigils.forEach((s) => { s.taken = true; });
    state.sigilsGot = level.sigils.length;
    chartSystems(level);
    state.loreGot = 2;
    level.lore.slice(0, 2).forEach((t) => { t.taken = true; });
    state.gemsGot = 7;
    state.steps = 212;
    state.timeLeft = 154;
    refreshDerived();
    stageJuice(level, '★ ACHIEVEMENT — Chain of Bright Deeds: reach a x4 combo (+500)');
    say('The Warden ENRAGES at half health — faster, wisps called!', 30);
    return;
  }
  if (kind === 'draft') {
    state.hearts = 4;
    startLevel(20, false);
    state.score = 41260;
    state.mode = 'playing';
    state.upgrades = new Set(['bright-lantern', 'swift-boots', 'gem-sense']);
    offerDraft();
    return;
  }
  if (kind === 'win') {
    state.hearts = 3;
    startLevel(35, false);
    state.score = 91480;
    state.campaignSteps = 2864;
    state.campaignGems = 74;
    state.gemsGot = 11;
    state.steps = 318;
    state.timeLeft = 96;
    const level = state.level;
    level.cells.forEach((c) => level.explored.add(cellIndex(level.cols, c.x, c.y)));
    level.key.taken = true;
    state.hasKey = true;
    if (level.door) level.door.open = true;
    level.sigils.forEach((s) => { s.taken = true; });
    state.sigilsGot = level.sigils.length;
    if (level.boss) level.boss.down = true;
    state.player.x = level.exit.x + 0.5;
    state.player.y = level.exit.y + 0.5;
    refreshDerived();
    state.mode = 'victory';
    return;
  }
  // cover / play: the Gloamspire boss gate at full tilt — sigils lit,
  // the Eclipse Warden enraged in Phase II, wisps closing, ghost
  // racing, moth gathering, combo at x4, trail drawn. The densest
  // honest frame the game can show.
  state.hearts = 3;
  startLevel(kind === 'play' ? 0 : 35, false);
  state.score = kind === 'play' ? 0 : 38920;
  state.scoreAtLevelStart = state.score;
  state.mode = 'playing';
  if (kind === 'play') return;
  const level = state.level;
  const at = centreStageCell(level, 0.35, 0.8);
  state.player.x = at.x + 0.5;
  state.player.y = at.y + 0.5;
  level.solution.slice(0, Math.floor(level.solution.length * 0.78)).forEach((c) => {
    for (let y = c.y - 2; y <= c.y + 2; y++) {
      for (let x = c.x - 2; x <= c.x + 2; x++) {
        if (x >= 0 && y >= 0 && x < level.cols && y < level.rows) {
          level.explored.add(cellIndex(level.cols, x, y));
        }
      }
    }
  });
  // Chart the route to the key's dead end too, so the minimap tells the
  // whole story as one connected charted region.
  const keyRoute = bfsPath(level.cells, level.cols, level.rows,
    level.start, level.key, new Set()) || [];
  keyRoute.forEach((c) => {
    for (let y = c.y - 1; y <= c.y + 1; y++) {
      for (let x = c.x - 1; x <= c.x + 1; x++) {
        if (x >= 0 && y >= 0 && x < level.cols && y < level.rows) {
          level.explored.add(cellIndex(level.cols, x, y));
        }
      }
    }
  });
  level.key.taken = true;
  state.hasKey = true;
  if (level.door) level.door.open = true;
  level.sigils.forEach((sg) => { sg.taken = true; });
  state.sigilsGot = level.sigils.length;
  if (level.boss) {
    level.boss.hp = 3;
    level.boss.phase2 = true; // enraged: red ring, wisps called
    // Bring the Warden into frame beside the player for the cover.
    level.boss.x = state.player.x + 3.1;
    level.boss.y = state.player.y - 1.6;
  }
  chartSystems(level);
  level.cells.forEach((c) => level.explored.add(cellIndex(level.cols, c.x, c.y)));
  state.loreGot = 2;
  level.lore.slice(0, 2).forEach((t) => { t.taken = true; });
  state.gemsGot = 13;
  level.gems.slice(0, 13).forEach((g) => { g.taken = true; });
  state.steps = 341;
  state.timeLeft = 168;
  state.hints = 2;
  refreshDerived();
  const target = computeObjective();
  state.hintPath = pathTo(target, false);
  state.hintUntil = 1e9;
  stageJuice(level, '★ ACHIEVEMENT — Mothlight: your moth gathered 5 gems (+500)');
  say('Lastlight boss gate — the Lastlight Warden enrages. Pulse it down!', 30);
}

startLevel(0, false);
state.mode = 'title';
const shot = params.get('shot');
if (shot) stageShot(shot);

let last = performance.now();
function frame(timestamp) {
  const dt = Math.min(0.05, (timestamp - last) / 1000);
  last = timestamp;
  now = timestamp / 1000;
  update(dt);
  drawGame(ctx, state, now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Exposed for headless verification (scripted playthroughs, screenshots).
window.LANTERN_DEEP = {
  state, startLevel, beginCampaign, walkTo, pulse, useHint,
  pathTo, computeObjective,
};
