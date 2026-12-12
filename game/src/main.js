// Lantern Deep — game state, movement, combat, pickups and campaign flow.
// Rendering lives in render.js, input in input.js, levels in world.js.

import { VIEW, DIFFICULTIES, TOTAL_LEVELS, SCORE } from './config.js';
import { buildLevel, tileGrid, cellOf } from './world.js';
import { bfsPath, cellIndex, makeRng } from './rng-maze.js';
import { drawGame, boardGeometry, cellToPx, titleButtons } from './render.js';
import { createInput } from './input.js';
import { sfx, setMuted, isMuted } from './audio.js';
import {
  gateIsOpen, portalPartner, loreLineFor, medalFor,
  PORTAL_COOLDOWN_SECONDS, PORTAL_TRIGGER_RADIUS,
} from './mechanics.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW.width;
canvas.height = VIEW.height;
const statusEl = document.getElementById('status');

const params = new URLSearchParams(location.search);
const campaignSeed = Number(params.get('seed')) || 20261212;

function loadBest() {
  try { return Number(localStorage.getItem('lantern-deep-best')) || 0; }
  catch { return 0; }
}
function saveBest(value) {
  try { localStorage.setItem('lantern-deep-best', String(value)); } catch { /* private mode */ }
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
};

let now = 0;

function say(message, seconds = 2.6) {
  state.message = message;
  state.messageUntil = now + seconds;
  if (statusEl) statusEl.textContent = message;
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

function addScore(points, at, label) {
  state.score += points;
  if (at && label) floater(at.x, at.y, `+${points} ${label}`);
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
  state.lanternRadius = state.difficulty.lantern + (state.lanternBoost > 0 ? 1.1 : 0);
}

function startLevel(index, keepScore = true) {
  state.levelIndex = index;
  state.level = buildLevel(index, campaignSeed, state.difficulty);
  state.tiles = tileGrid(state.level).tiles;
  state.player = {
    x: state.level.start.x + 0.5, y: state.level.start.y + 0.5,
    faceX: 1, invuln: 0,
  };
  state.maxHearts = state.difficulty.hearts;
  if (!keepScore) {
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
  state.timeLeft = state.level.timeLimit;
  state.elapsed = 0;
  state.steps = 0;
  state.stamina = 1;
  state.pulseCooldown = 0;
  state.pulseFx = 0;
  state.hints = state.difficulty.hints;
  state.hintPath = null;
  state.autoPath = null;
  state.particles = [];
  state.floaters = [];
  state.lanternBoost = 0;
  state.lastTickSecond = -1;
  refreshDerived();
  markExplored();
}

function beginCampaign() {
  state.hearts = state.difficulty.hearts;
  startLevel(0, false);
  state.mode = 'intro';
  state.introUntil = now + 1.7;
  sfx.click();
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
  burst(state.level.exit.x + 0.5, state.level.exit.y + 0.5, '#8cffc1', 42, 150);
  sfx.clear();
  if (state.levelIndex >= TOTAL_LEVELS - 1) {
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
  state.hearts -= 1;
  state.player.invuln = 1.8;
  state.shake = 0.7;
  burst(state.player.x, state.player.y, '#ff5d73', 18, 110);
  sfx.hurt();
  if (state.hearts <= 0) {
    gameOver(source === 'spikes'
      ? 'The spikes keep what the dark began.'
      : 'A sentinel snuffs the lantern.');
  } else {
    say(source === 'spikes' ? 'Spikes! Watch the floor cycle.' : 'A sentinel strikes! Pulse (SPACE) to stun it.');
  }
}

// Circle (in cell units) against wall tiles and the locked door.
function collides(x, y) {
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
  const speed = dashing ? 5.6 : 3.55;
  if (dashing) state.stamina = Math.max(0, state.stamina - dt * 0.55);
  else state.stamina = Math.min(1, state.stamina + dt * 0.34);
  const nx = p.x + dx * speed * dt;
  const ny = p.y + dy * speed * dt;
  let moved = 0;
  if (!collides(nx, p.y)) { moved += Math.abs(nx - p.x); p.x = nx; }
  if (!collides(p.x, ny)) { moved += Math.abs(ny - p.y); p.y = ny; }
  if (dx) p.faceX = dx > 0 ? 1 : -1;
  state.steps += moved;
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
  state.pulseCooldown = 2.2;
  state.pulseFx = 1;
  sfx.pulse();
  burst(state.player.x, state.player.y, '#ffe9a8', 22, 130);
  let stunned = 0;
  for (const enemy of state.level.sentinels) {
    if (Math.hypot(enemy.x - state.player.x, enemy.y - state.player.y) < 2.7) {
      enemy.stun = 3;
      stunned += 1;
      addScore(SCORE.stun, enemy, 'STUN');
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
      if (boss.hp <= 0) {
        boss.down = true;
        addScore(SCORE.bossDown, boss, 'WARDEN DOWN');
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
      addScore(SCORE.gem, gem, 'GEM');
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

function updateEnemy(enemy, dt, isBoss) {
  if (enemy.stun > 0) {
    enemy.stun -= dt;
    return;
  }
  const level = state.level;
  const distToPlayer = Math.hypot(enemy.x - state.player.x, enemy.y - state.player.y);
  enemy.repath -= dt;
  if (enemy.repath <= 0) {
    enemy.repath = 0.75 + Math.random() * 0.4;
    const chaseRange = isBoss
      ? (state.sigilsGot >= level.sigils.length ? 9 : 4.2)
      : 6.5;
    let target;
    if (distToPlayer < chaseRange) target = cellOf(state.player);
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
  const speed = enemy.speed * (distToPlayer < 3 ? 1.12 : 0.82);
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

  for (const enemy of state.level.sentinels) {
    updateEnemy(enemy, dt, false);
    if (Math.hypot(enemy.x - state.player.x, enemy.y - state.player.y) < 0.46) {
      if (state.player.invuln <= 0) enemy.stun = Math.max(enemy.stun, 1.2);
      hurt('sentinel');
    }
  }
  const boss = state.level.boss;
  if (boss && !boss.down) {
    updateEnemy(boss, dt, true);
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
    else if (key === 'h') state.mode = 'help';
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
  if (state.mode === 'clear' && (key === 'enter' || key === ' ')) {
    state.hearts = Math.min(state.difficulty.hearts, state.hearts + 1);
    startLevel(state.levelIndex + 1, true);
    state.mode = 'intro';
    state.introUntil = now + 1.7;
    return;
  }
  if ((state.mode === 'over' || state.mode === 'victory') &&
      (key === 'enter' || key === ' ')) {
    if (state.mode === 'victory') beginCampaign();
    else restartLevel();
    return;
  }
  if (state.mode !== 'playing') return;
  if (key === ' ') pulse();
  else if (key === 't') useHint();
  else if (key === 'r') restartLevel();
}

function onPointerDown(point) {
  if (state.mode === 'title') {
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
  // Chart the v2 systems so a still frame shows them working: both
  // waystone portals, every lore tablet and every rune gate.
  for (const p of [...level.portals, ...level.lore, ...level.gates]) {
    chartAround(level, p.x, p.y, 1);
  }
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
    say('Mossgate — chart the map, find the brass key, mind the rune gate.', 30);
    return;
  }
  if (kind === 'voidspire') {
    // Final world, endgame: sigils lit, Warden down, EXIT beacon open,
    // lore nearly complete — the campaign's last push, still in play.
    state.hearts = 3;
    startLevel(11, false);
    state.score = 19840;
    state.scoreAtLevelStart = 19840;
    state.mode = 'playing';
    const level = state.level;
    level.cells.forEach((c) => level.explored.add(cellIndex(level.cols, c.x, c.y)));
    level.key.taken = true;
    state.hasKey = true;
    if (level.door) level.door.open = true;
    level.sigils.forEach((s) => { s.taken = true; });
    state.sigilsGot = level.sigils.length;
    if (level.boss) level.boss.down = true;
    state.gemsGot = 11;
    level.gems.slice(0, 11).forEach((g) => { g.taken = true; });
    state.loreGot = 2;
    level.lore.slice(0, 2).forEach((t) => { t.taken = true; });
    const at = level.solution[Math.floor(level.solution.length * 0.8)];
    state.player.x = at.x + 0.5;
    state.player.y = at.y + 0.5;
    state.steps = 296;
    state.timeLeft = 131;
    state.hints = 1;
    refreshDerived();
    const target = computeObjective();
    state.hintPath = pathTo(target, false);
    state.hintUntil = 1e9;
    say('Warden down — the EXIT beacon burns green. Run!', 30);
    return;
  }
  if (kind === 'boss') {
    state.hearts = 3;
    startLevel(8, false);
    state.score = 9640;
    state.scoreAtLevelStart = 9640;
    state.mode = 'playing';
    const level = state.level;
    const at = level.solution[Math.floor(level.solution.length * 0.72)];
    state.player.x = at.x + 0.5;
    state.player.y = at.y + 0.5;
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
    level.sigils.forEach((s, i) => { if (i < 2) s.taken = true; });
    state.sigilsGot = 2;
    chartSystems(level);
    state.loreGot = 2;
    level.lore.slice(0, 2).forEach((t) => { t.taken = true; });
    state.gemsGot = 7;
    state.steps = 212;
    state.timeLeft = 154;
    refreshDerived();
    say('Two sigils lit — one remains, and the Warden is shielded.', 30);
    return;
  }
  if (kind === 'win') {
    state.hearts = 3;
    startLevel(11, false);
    state.score = 21480;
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
  // cover / play: mid-delve in Emberdeep, key in hand, door ahead,
  // hint trail drawn, sentinels closing in.
  state.hearts = 3;
  startLevel(kind === 'play' ? 0 : 4, false);
  state.score = kind === 'play' ? 0 : 3840;
  state.scoreAtLevelStart = state.score;
  state.mode = 'playing';
  if (kind === 'play') return;
  const level = state.level;
  const at = level.solution[Math.floor(level.solution.length * 0.46)];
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
  chartSystems(level);
  state.loreGot = 1;
  if (level.lore[0]) level.lore[0].taken = true;
  state.gemsGot = 6;
  level.gems.slice(0, 6).forEach((g) => { g.taken = true; });
  state.steps = 147;
  state.timeLeft = 107;
  state.hints = 2;
  refreshDerived();
  const target = computeObjective();
  state.hintPath = pathTo(target, target.label === 'DOOR');
  state.hintUntil = 1e9;
  say('Key in hand — follow the trail to the barred door.', 30);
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
