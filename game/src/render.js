// All drawing: the maze board, lantern light, the map that fills as you
// explore, HUD, side panel and every overlay screen. Pure presentation —
// this file never changes game state.

import {
  VIEW, BOARD, PANEL, DIFFICULTIES, WORLDS, TOTAL_LEVELS, TOTAL_LORE,
  WARDEN_NAMES, COMBO_WINDOW_SECONDS, comboMultiplier, RUN_MODES, GENERATOR_LABELS,
  formatClock, formatScore,
} from './config.js';
import { cellIndex } from './rng-maze.js';
import {
  gateIsOpen, gateIsWarning, gateSecondsToChange, goldParSeconds, ACHIEVEMENTS,
  TOOLS, toolById,
} from './mechanics.js';

export function boardGeometry(level) {
  // One cell is one square on screen; walls are drawn as thick segments
  // on cell edges, so corridors read wide and walls read as walls.
  const cell = Math.min(BOARD.width / level.cols, BOARD.height / level.rows);
  return {
    cell,
    tile: cell / 2,
    ox: BOARD.x + (BOARD.width - cell * level.cols) / 2,
    oy: BOARD.y + (BOARD.height - cell * level.rows) / 2,
  };
}

// Positions are in cell units: cell (cx, cy) centres on (cx + 0.5, cy + 0.5).
export function cellToPx(geo, x, y) {
  return { x: geo.ox + x * geo.cell, y: geo.oy + y * geo.cell };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panelBox(ctx, x, y, w, h, fill = 'rgba(8,14,20,0.82)') {
  roundRect(ctx, x, y, w, h, 14);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,217,138,0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function text(ctx, str, x, y, size, color, align = 'left', weight = 700) {
  ctx.font = `${weight} ${size}px Georgia, 'Times New Roman', serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

function drawHeart(ctx, x, y, r, filled) {
  ctx.beginPath();
  ctx.moveTo(x, y + r * 0.9);
  ctx.bezierCurveTo(x - r * 1.5, y - r * 0.1, x - r * 0.7, y - r * 1.2, x, y - r * 0.35);
  ctx.bezierCurveTo(x + r * 0.7, y - r * 1.2, x + r * 1.5, y - r * 0.1, x, y + r * 0.9);
  ctx.fillStyle = filled ? '#ff5d73' : 'rgba(255,255,255,0.16)';
  ctx.fill();
  if (filled) {
    ctx.beginPath();
    ctx.arc(x - r * 0.35, y - r * 0.45, r * 0.22, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.fill();
  }
}

function drawGem(ctx, x, y, r, color, time, phase) {
  const bob = Math.sin(time * 3 + phase) * r * 0.18;
  const glow = ctx.createRadialGradient(x, y + bob, 0, x, y + bob, r * 2.4);
  glow.addColorStop(0, color + 'aa');
  glow.addColorStop(1, color + '00');
  ctx.fillStyle = glow;
  ctx.fillRect(x - r * 2.4, y + bob - r * 2.4, r * 4.8, r * 4.8);
  ctx.beginPath();
  ctx.moveTo(x, y - r + bob);
  ctx.lineTo(x + r * 0.72, y + bob);
  ctx.lineTo(x, y + r + bob);
  ctx.lineTo(x - r * 0.72, y + bob);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x, y - r + bob);
  ctx.lineTo(x, y + r + bob);
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.stroke();
}

function drawKey(ctx, x, y, r, time) {
  const bob = Math.sin(time * 2.6) * r * 0.15;
  ctx.save();
  ctx.translate(x, y + bob);
  ctx.rotate(-0.5);
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = Math.max(2.5, r * 0.32);
  ctx.beginPath();
  ctx.arc(-r * 0.55, 0, r * 0.52, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-r * 0.05, 0);
  ctx.lineTo(r * 1.15, 0);
  ctx.moveTo(r * 0.78, 0);
  ctx.lineTo(r * 0.78, r * 0.55);
  ctx.moveTo(r * 1.12, 0);
  ctx.lineTo(r * 1.12, r * 0.72);
  ctx.stroke();
  ctx.restore();
}

function drawPortal(ctx, x, y, r, time, unlocked, accent, labelBelow = false) {
  const pulse = 1 + Math.sin(time * 4) * 0.07;
  const glow = ctx.createRadialGradient(x, y, 0, x, y, r * 2.6);
  glow.addColorStop(0, unlocked ? 'rgba(140,255,190,0.75)' : 'rgba(255,120,120,0.45)');
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(x - r * 2.6, y - r * 2.6, r * 5.2, r * 5.2);
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.ellipse(x, y, r * pulse * (1 - i * 0.22), r * 1.25 * pulse * (1 - i * 0.22),
      Math.sin(time * 1.5 + i) * 0.25, 0, Math.PI * 2);
    ctx.strokeStyle = unlocked ? accent : '#ff8f8f';
    ctx.globalAlpha = 0.95 - i * 0.25;
    ctx.lineWidth = 3 - i * 0.6;
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  text(ctx, unlocked ? 'EXIT' : 'EXIT · LOCKED',
    x, labelBelow ? y + r * 1.85 : y - r * 1.75, Math.max(11, r * 0.62),
    unlocked ? '#b8ffd2' : '#ffb3b3', 'center', 800);
}

function drawPlayer(ctx, x, y, r, time, state) {
  const p = state.player;
  if (p.invuln > 0 && Math.floor(time * 14) % 2 === 0) ctx.globalAlpha = 0.35;
  // soft shadow + a walking bob that squashes the cloak as it moves
  ctx.beginPath();
  ctx.ellipse(x, y + r * 1.18, r * 0.85, r * 0.3, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.fill();
  const bob = Math.abs(Math.sin(time * 11)) * r * 0.16 * (p.moving || 0);
  y -= bob;
  // scarf streaming behind the direction of travel
  ctx.beginPath();
  const sway = Math.sin(time * 7) * r * 0.22;
  ctx.moveTo(x - p.faceX * r * 0.3, y - r * 0.75);
  ctx.quadraticCurveTo(x - p.faceX * r * 1.5, y - r * 0.55 + sway,
    x - p.faceX * r * (1.7 + (p.moving || 0) * 0.5), y - r * 0.15 + sway * 1.6);
  ctx.quadraticCurveTo(x - p.faceX * r * 1.1, y - r * 0.2 + sway,
    x - p.faceX * r * 0.25, y - r * 0.35);
  ctx.closePath();
  ctx.fillStyle = '#c9403d';
  ctx.fill();
  // cloak
  ctx.beginPath();
  ctx.moveTo(x, y - r * 1.25);
  ctx.quadraticCurveTo(x + r * 1.05, y - r * 0.2, x + r * 0.85, y + r * 1.15);
  ctx.quadraticCurveTo(x, y + r * 0.8, x - r * 0.85, y + r * 1.15);
  ctx.quadraticCurveTo(x - r * 1.05, y - r * 0.2, x, y - r * 1.25);
  ctx.fillStyle = '#f2b544';
  ctx.fill();
  ctx.strokeStyle = '#8a5a12';
  ctx.lineWidth = 2;
  ctx.stroke();
  // hood + face
  ctx.beginPath();
  ctx.arc(x, y - r * 0.55, r * 0.62, 0, Math.PI * 2);
  ctx.fillStyle = '#c47f1d';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x + p.faceX * r * 0.14, y - r * 0.5, r * 0.42, 0, Math.PI * 2);
  ctx.fillStyle = '#ffe3c2';
  ctx.fill();
  ctx.fillStyle = '#332211';
  ctx.beginPath();
  ctx.arc(x + p.faceX * r * 0.3 - r * 0.16, y - r * 0.55, r * 0.07, 0, Math.PI * 2);
  ctx.arc(x + p.faceX * r * 0.3 + r * 0.16, y - r * 0.55, r * 0.07, 0, Math.PI * 2);
  ctx.fill();
  // lantern in hand
  const lx = x + (p.faceX >= 0 ? 1 : -1) * r * 1.05;
  const ly = y + r * 0.25 + Math.sin(time * 6) * r * 0.08;
  ctx.strokeStyle = '#5c3d0e';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x + (p.faceX >= 0 ? 1 : -1) * r * 0.6, y);
  ctx.lineTo(lx, ly - r * 0.4);
  ctx.stroke();
  roundRect(ctx, lx - r * 0.3, ly - r * 0.42, r * 0.6, r * 0.85, 4);
  ctx.fillStyle = '#3a2a12';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(lx, ly, r * 0.24 + Math.sin(time * 9) * r * 0.03, 0, Math.PI * 2);
  ctx.fillStyle = '#ffe9a8';
  ctx.fill();
  ctx.globalAlpha = 1;
}

function drawSentinel(ctx, x, y, r, time, enemy, color) {
  const wob = Math.sin(time * 5 + enemy.hue * 2) * r * 0.1;
  ctx.beginPath();
  ctx.ellipse(x, y + r * 1.25, r * 0.9, r * 0.28, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fill();
  // writhing tendril skirt: it does not walk, it pours along the floor
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  for (let i = -2; i <= 2; i++) {
    const sway = Math.sin(time * 6 + enemy.hue * 2 + i * 1.4) * r * 0.34;
    ctx.beginPath();
    ctx.moveTo(x + i * r * 0.36, y + r * 0.85 + wob);
    ctx.quadraticCurveTo(x + i * r * 0.42 + sway, y + r * 1.2 + wob,
      x + i * r * 0.5 + sway * 1.5, y + r * 1.5 + wob);
    ctx.globalAlpha = 0.75;
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.beginPath();
  ctx.ellipse(x, y + wob, r * 0.95, r * 1.1, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(16,10,24,0.92)';
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.stroke();
  // horns
  ctx.beginPath();
  ctx.moveTo(x - r * 0.7, y - r * 0.8 + wob);
  ctx.lineTo(x - r * 1.15, y - r * 1.45 + wob);
  ctx.lineTo(x - r * 0.25, y - r * 1.0 + wob);
  ctx.moveTo(x + r * 0.7, y - r * 0.8 + wob);
  ctx.lineTo(x + r * 1.15, y - r * 1.45 + wob);
  ctx.lineTo(x + r * 0.25, y - r * 1.0 + wob);
  ctx.fillStyle = color;
  ctx.fill();
  // eyes: swirls when stunned, slits when hunting
  if (enemy.stun > 0) {
    text(ctx, '@ @', x, y - r * 0.25 + wob, r * 0.85, '#ffe9a8', 'center', 800);
  } else {
    ctx.fillStyle = '#ffdf6b';
    ctx.beginPath();
    ctx.ellipse(x - r * 0.34, y - r * 0.3 + wob, r * 0.16, r * 0.28, 0.3, 0, Math.PI * 2);
    ctx.ellipse(x + r * 0.34, y - r * 0.3 + wob, r * 0.16, r * 0.28, -0.3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(x, y + r * 0.42 + wob, r * 0.34, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.stroke();
}

function drawBoss(ctx, x, y, r, time, boss, state) {
  const shielded = state.sigilsGot < state.level.sigils.length;
  const glow = ctx.createRadialGradient(x, y, 0, x, y, r * 2.8);
  glow.addColorStop(0, shielded ? 'rgba(255,90,90,0.5)' : 'rgba(255,210,110,0.55)');
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(x - r * 2.8, y - r * 2.8, r * 5.6, r * 5.6);
  drawSentinel(ctx, x, y, r, time, { ...boss, hue: 9 }, '#ff6b6b');
  // crown of sigil flames
  for (let i = 0; i < state.level.sigils.length; i++) {
    const a = -Math.PI / 2 + (i - 1) * 0.65;
    const fx = x + Math.cos(a) * r * 1.35;
    const fy = y + Math.sin(a) * r * 1.35 - r * 0.4;
    ctx.beginPath();
    ctx.arc(fx, fy + Math.sin(time * 6 + i * 2) * 2, r * 0.2, 0, Math.PI * 2);
    ctx.fillStyle = i < state.sigilsGot ? '#8cffc1' : '#ff6b6b';
    ctx.fill();
  }
  // rotating rune ring, always turning: the Warden is a mechanism.
  // In Phase II it spins twice as fast and burns red — enraged.
  const enraged = boss.phase2 && !boss.down;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(time * (enraged ? 2.1 : 0.9));
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * r * 1.72, Math.sin(a) * r * 1.72,
      r * (enraged ? 0.14 : 0.1), 0, Math.PI * 2);
    ctx.fillStyle = enraged ? '#ff4040' : shielded ? '#ff8f8f' : '#ffd166';
    ctx.globalAlpha = 0.9;
    ctx.fill();
  }
  ctx.restore();
  ctx.globalAlpha = 1;
  if (enraged) {
    ctx.beginPath();
    ctx.arc(x, y, r * 1.9 + Math.sin(time * 7) * 3, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255,64,64,0.65)';
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }
  if (shielded) {
    ctx.beginPath();
    ctx.arc(x, y, r * 1.55, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255,120,120,0.75)';
    ctx.setLineDash([8, 7]);
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.setLineDash([]);
  }
  // name + health, clamped so a Warden lairing at the board edge
  // never pushes its nameplate off-screen
  const labelX = Math.max(170, Math.min(770, x));
  const wardenName = WARDEN_NAMES[state.level.spec.world] || 'THE HOLLOW WARDEN';
  text(ctx, enraged ? `${wardenName} · ENRAGED` : wardenName,
    labelX, y - r * 2.15, 13, enraged ? '#ff8080' : '#ffb3b3', 'center', 800);
  const bw = r * 3.4;
  roundRect(ctx, labelX - bw / 2, y - r * 1.95, bw, 9, 4);
  ctx.fillStyle = 'rgba(0,0,0,0.65)';
  ctx.fill();
  roundRect(ctx, labelX - bw / 2 + 1.5, y - r * 1.95 + 1.5,
    (bw - 3) * Math.max(0, boss.hp / boss.maxHp), 6, 3);
  ctx.fillStyle = shielded ? '#ff6b6b' : '#ffd166';
  ctx.fill();
}

// A gloam wisp: a stolen spark with a flame tail, eyes fixed on you.
// Fast and fragile — the pulse scatters it, a touch burns you both.
function drawWisp(ctx, x, y, r, time, wisp, geo) {
  for (const t of wisp.trail) {
    const tp = cellToPx(geo, t.x, t.y);
    ctx.globalAlpha = Math.max(0, t.life) * 0.55;
    ctx.beginPath();
    ctx.arc(tp.x, tp.y, r * 0.5 * t.life + 1.5, 0, Math.PI * 2);
    ctx.fillStyle = '#7dd8ff';
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  const flick = 1 + Math.sin(time * 17 + wisp.hue * 3) * 0.14;
  const glow = ctx.createRadialGradient(x, y, 0, x, y, r * 2.5);
  glow.addColorStop(0, 'rgba(168,240,255,0.8)');
  glow.addColorStop(0.45, 'rgba(125,216,255,0.28)');
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(x - r * 2.5, y - r * 2.5, r * 5, r * 5);
  // flame body: teardrop leaning with its flicker
  ctx.beginPath();
  ctx.moveTo(x, y - r * 1.5 * flick);
  ctx.quadraticCurveTo(x + r * 0.85, y - r * 0.2, x + r * 0.6, y + r * 0.75);
  ctx.quadraticCurveTo(x, y + r * 1.05, x - r * 0.6, y + r * 0.75);
  ctx.quadraticCurveTo(x - r * 0.85, y - r * 0.2, x, y - r * 1.5 * flick);
  ctx.fillStyle = '#bffcff';
  ctx.fill();
  ctx.strokeStyle = '#3d9bc9';
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, y + r * 0.18, r * 0.34, 0, Math.PI * 2);
  ctx.fillStyle = '#fff6d8';
  ctx.fill();
  ctx.fillStyle = '#12303f';
  ctx.beginPath();
  ctx.arc(x - r * 0.2, y - r * 0.28, r * 0.09, 0, Math.PI * 2);
  ctx.arc(x + r * 0.2, y - r * 0.28, r * 0.09, 0, Math.PI * 2);
  ctx.fill();
  text(ctx, 'WISP', x, y + r * 1.5, 9, '#a8f0ff', 'center', 800);
}

// Your best clear, replayed: a pale lantern racing the same corridors.
function drawGhost(ctx, x, y, r, time, done) {
  ctx.save();
  ctx.globalAlpha = done ? 0.35 : 0.62;
  const glow = ctx.createRadialGradient(x, y, 0, x, y, r * 2.4);
  glow.addColorStop(0, 'rgba(200,230,255,0.55)');
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(x - r * 2.4, y - r * 2.4, r * 4.8, r * 4.8);
  ctx.beginPath();
  ctx.moveTo(x, y - r * 1.2);
  ctx.quadraticCurveTo(x + r * 1.0, y - r * 0.1, x + r * 0.8, y + r * 1.1);
  ctx.quadraticCurveTo(x, y + r * 0.75, x - r * 0.8, y + r * 1.1);
  ctx.quadraticCurveTo(x - r * 1.0, y - r * 0.1, x, y - r * 1.2);
  ctx.fillStyle = '#cfe8ff';
  ctx.fill();
  ctx.strokeStyle = '#7fb6d9';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, y - r * 0.5, r * 0.4, 0, Math.PI * 2);
  ctx.fillStyle = '#eef7ff';
  ctx.fill();
  ctx.fillStyle = '#33506a';
  ctx.beginPath();
  ctx.arc(x - r * 0.15, y - r * 0.55, r * 0.07, 0, Math.PI * 2);
  ctx.arc(x + r * 0.15, y - r * 0.55, r * 0.07, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  text(ctx, done ? 'GHOST · FINISHED' : 'GHOST', x, y - r * 1.65, 9.5,
    'rgba(191,233,255,0.95)', 'center', 800);
}

// The lantern moth: your companion, wings beating around the light.
// It gathers gems it brushes; the sparkle trail is shed in main.js.
function drawMoth(ctx, x, y, r, time) {
  const glow = ctx.createRadialGradient(x, y, 0, x, y, r * 2.3);
  glow.addColorStop(0, 'rgba(255,233,168,0.75)');
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(x - r * 2.3, y - r * 2.3, r * 4.6, r * 4.6);
  const flap = Math.sin(time * 26) * 0.75;
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(side * (0.5 + flap * 0.55));
    ctx.beginPath();
    ctx.ellipse(side * r * 0.85, -r * 0.25, r * 0.95, r * 0.42, side * -0.5, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,217,138,0.88)';
    ctx.fill();
    ctx.strokeStyle = '#c47f1d';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(side * r * 0.7, r * 0.38, r * 0.62, r * 0.3, side * 0.6, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,180,120,0.8)';
    ctx.fill();
    ctx.restore();
  }
  ctx.beginPath();
  ctx.ellipse(x, y, r * 0.3, r * 0.62, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#5c3d0e';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x, y - r * 0.55, r * 0.3, 0, Math.PI * 2);
  ctx.fillStyle = '#ffe3c2';
  ctx.fill();
  ctx.strokeStyle = '#5c3d0e';
  ctx.lineWidth = 1.4;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(x + side * r * 0.12, y - r * 0.78);
    ctx.quadraticCurveTo(x + side * r * 0.55, y - r * 1.25,
      x + side * r * 0.8, y - r * 1.05 + Math.sin(time * 9 + side) * 2);
    ctx.stroke();
  }
  text(ctx, 'MOTH', x, y + r * 1.35, 9, '#ffd98a', 'center', 800);
}

// A relic shrine: stone pedestal, a relic gem turning above it inside
// a gold ring. While channelled, the ring fills — stand still, mean it.
function drawShrine(ctx, x, y, r, time, shrine, channelFrac) {
  const glow = ctx.createRadialGradient(x, y, 0, x, y, r * 2.4);
  glow.addColorStop(0, 'rgba(255,209,102,0.6)');
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(x - r * 2.4, y - r * 2.4, r * 4.8, r * 4.8);
  // pedestal steps
  ctx.fillStyle = '#4a4238';
  ctx.fillRect(x - r * 0.95, y + r * 0.55, r * 1.9, r * 0.32);
  ctx.fillStyle = '#5d5346';
  ctx.fillRect(x - r * 0.7, y + r * 0.22, r * 1.4, r * 0.36);
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 1.6;
  ctx.strokeRect(x - r * 0.7, y + r * 0.22, r * 1.4, r * 0.36);
  // turning relic gem
  const bob = Math.sin(time * 2.6 + shrine.phase) * r * 0.12;
  ctx.save();
  ctx.translate(x, y - r * 0.45 + bob);
  ctx.rotate(Math.sin(time * 1.8 + shrine.phase) * 0.35);
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.62);
  ctx.lineTo(r * 0.44, 0);
  ctx.lineTo(0, r * 0.62);
  ctx.lineTo(-r * 0.44, 0);
  ctx.closePath();
  ctx.fillStyle = '#ffd166';
  ctx.fill();
  ctx.strokeStyle = '#fff3c4';
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.restore();
  // orbit ring + channel progress
  ctx.beginPath();
  ctx.arc(x, y - r * 0.45, r * 0.92, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255,209,102,0.4)';
  ctx.lineWidth = 2;
  ctx.stroke();
  if (channelFrac > 0) {
    ctx.beginPath();
    ctx.arc(x, y - r * 0.45, r * 0.92, -Math.PI / 2,
      -Math.PI / 2 + channelFrac * Math.PI * 2);
    ctx.strokeStyle = '#ffe9a8';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.stroke();
    text(ctx, `CHANNELING ${Math.round(channelFrac * 100)}%`,
      x, y - r * 1.75, 11, '#ffd166', 'center', 900);
  }
  for (let i = 0; i < 3; i++) {
    const a = time * 2.2 + shrine.phase + i * (Math.PI * 2 / 3);
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * r * 0.92, y - r * 0.45 + Math.sin(a) * r * 0.92,
      2.6, 0, Math.PI * 2);
    ctx.fillStyle = '#ffe9a8';
    ctx.fill();
  }
  text(ctx, 'RELIC SHRINE', x, y + r * 1.3, 9.5, '#ffd166', 'center', 800);
}

// A waystone portal: twin cyan rings, labelled, with orbiting sparks so
// the pair reads as one system across the maze.
function drawWaystonePortal(ctx, x, y, r, time, phase) {
  const glow = ctx.createRadialGradient(x, y, 0, x, y, r * 2.2);
  glow.addColorStop(0, 'rgba(125,240,255,0.55)');
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(x - r * 2.2, y - r * 2.2, r * 4.4, r * 4.4);
  for (let i = 0; i < 2; i++) {
    ctx.beginPath();
    ctx.ellipse(x, y, r * (0.78 - i * 0.24), r * (0.98 - i * 0.3),
      Math.sin(time * 2 + phase + i) * 0.3, 0, Math.PI * 2);
    ctx.strokeStyle = i ? '#d3b8ff' : '#7df0ff';
    ctx.lineWidth = 3 - i;
    ctx.stroke();
  }
  for (let i = 0; i < 3; i++) {
    const a = time * 2.4 + phase + i * (Math.PI * 2 / 3);
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * r * 0.95, y + Math.sin(a) * r * 1.1, 2.6, 0, Math.PI * 2);
    ctx.fillStyle = '#bffcff';
    ctx.fill();
  }
  text(ctx, 'WAYSTONE', x, y + r * 1.45, 9.5, '#7df0ff', 'center', 800);
}

// A lore tablet: carved stone slab with glowing script lines.
function drawLoreTablet(ctx, x, y, r, time) {
  const bob = Math.sin(time * 2 + x) * 1.5;
  roundRect(ctx, x - r * 0.55, y - r * 0.75 + bob, r * 1.1, r * 1.5, 5);
  ctx.fillStyle = '#3d3654';
  ctx.fill();
  ctx.strokeStyle = '#d3b8ff';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(211,184,255,0.85)';
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.moveTo(x - r * 0.34, y - r * 0.38 + i * r * 0.38 + bob);
    ctx.lineTo(x + r * (0.34 - (i % 2) * 0.14), y - r * 0.38 + i * r * 0.38 + bob);
    ctx.stroke();
  }
  text(ctx, 'LORE', x, y + r * 1.12, 9.5, '#d3b8ff', 'center', 800);
}

// A rune gate: stone frame, bars that rise as it shuts, warning shimmer
// and countdown pips so the rhythm is readable at a glance.
function drawRuneGate(ctx, x, y, cellR, time, gate) {
  const open = gateIsOpen(gate, time);
  const warning = gateIsWarning(gate, time);
  const shut = open ? 0 : 1;
  roundRect(ctx, x - cellR * 0.88, y - cellR * 0.95, cellR * 1.76, cellR * 1.9, 6);
  ctx.fillStyle = warning ? 'rgba(90,60,20,0.55)' : 'rgba(20,26,38,0.55)';
  ctx.fill();
  ctx.strokeStyle = warning ? '#ffb26b' : open ? '#8cffc1' : '#ff8f8f';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  for (let i = -2; i <= 2; i++) {
    const bx = x + i * cellR * 0.34;
    const top = y - cellR * 0.95;
    const len = cellR * (0.35 + shut * 1.55);
    ctx.fillStyle = open ? 'rgba(140,255,190,0.75)' : '#c8d6e8';
    ctx.fillRect(bx - 2.2, top, 4.4, len);
    ctx.beginPath();
    ctx.moveTo(bx - 4, top + len);
    ctx.lineTo(bx, top + len + 7);
    ctx.lineTo(bx + 4, top + len);
    ctx.fill();
  }
  const secs = Math.ceil(gateSecondsToChange(gate, time));
  text(ctx, open ? `RUNE GATE ${secs}` : `SHUT ${secs}`,
    x, y + cellR * 1.3, 9.5, warning ? '#ffb26b' : open ? '#8cffc1' : '#ff8f8f',
    'center', 800);
}

// Each world dresses its floors differently, deterministically by cell
// hash: moss tufts, forge cracks, ice shards, void runes, dawn petals.
// Charted ground should look like somewhere, not just a colour.
function drawFloorArt(ctx, worldIndex, c, ox, oy, cell, world, time) {
  const hash = (c.x * 73856093) ^ (c.y * 19349663) ^ (worldIndex * 83492791);
  const kind = Math.abs(hash) % 11;
  if (kind > 4) return;
  const px = ox + (c.x + 0.5) * cell;
  const py = oy + (c.y + 0.5) * cell;
  const u = cell / 44;
  ctx.save();
  ctx.translate(px, py);
  if (worldIndex === 0) { // moss tufts + tiny mushrooms
    ctx.strokeStyle = 'rgba(159,232,177,0.65)';
    ctx.lineWidth = 1.8;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(i * 7 * u, 8 * u);
      ctx.quadraticCurveTo(i * 9 * u, -2 * u, i * 11 * u, -9 * u);
      ctx.stroke();
    }
    if (kind === 0) {
      ctx.beginPath();
      ctx.arc(9 * u, 4 * u, 5 * u, Math.PI, 0);
      ctx.fillStyle = '#e8f5d8';
      ctx.fill();
      ctx.fillRect(7.6 * u, 4 * u, 2.8 * u, 5 * u);
    }
  } else if (worldIndex === 1) { // forge cracks glowing with heat
    const heat = 0.45 + Math.sin(time * 2.4 + c.x + c.y * 2) * 0.3;
    ctx.strokeStyle = `rgba(255,150,70,${heat})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-13 * u, 6 * u);
    ctx.lineTo(-4 * u, 0);
    ctx.lineTo(3 * u, 5 * u);
    ctx.lineTo(13 * u, -3 * u);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-4 * u, 0);
    ctx.lineTo(-1 * u, 10 * u);
    ctx.stroke();
  } else if (worldIndex === 2) { // ice shards + snow sparkle
    ctx.fillStyle = 'rgba(191,233,255,0.75)';
    ctx.beginPath();
    ctx.moveTo(-8 * u, 9 * u);
    ctx.lineTo(-3 * u, -10 * u);
    ctx.lineTo(2 * u, 9 * u);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(1 * u, 9 * u);
    ctx.lineTo(7 * u, -5 * u);
    ctx.lineTo(11 * u, 9 * u);
    ctx.closePath();
    ctx.globalAlpha = 0.6;
    ctx.fill();
    ctx.globalAlpha = 1;
  } else if (worldIndex === 3) { // void runes, slowly breathing
    const pulse = 0.4 + Math.sin(time * 1.8 + c.x * 2 + c.y) * 0.3;
    ctx.strokeStyle = `rgba(211,184,255,${pulse})`;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, 0, 9 * u, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, -9 * u); ctx.lineTo(8 * u, 6 * u); ctx.lineTo(-8 * u, 6 * u);
    ctx.closePath();
    ctx.stroke();
  } else if (worldIndex === 4) { // dawn petals scattered on rose stone
    for (let i = 0; i < 3; i++) {
      const a = (hash >> (i * 4)) % 6;
      ctx.save();
      ctx.translate(Math.cos(a) * 8 * u, Math.sin(a) * 7 * u);
      ctx.rotate(a);
      ctx.beginPath();
      ctx.ellipse(0, 0, 6 * u, 3 * u, 0, 0, Math.PI * 2);
      ctx.fillStyle = i ? 'rgba(255,201,163,0.7)' : 'rgba(255,158,125,0.8)';
      ctx.fill();
      ctx.restore();
    }
  } else { // gloam eclipse rings: a dark disc eating a ring of light
    const pulse = 0.5 + Math.sin(time * 1.6 + c.x + c.y * 3) * 0.3;
    ctx.beginPath();
    ctx.arc(0, 0, 10 * u, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(168,240,255,${pulse})`;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(3 * u, -2 * u, 7.5 * u, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(5,8,15,0.85)';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(-6 * u, 7 * u, 1.8 * u, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(200,168,255,0.9)';
    ctx.fill();
  }
  ctx.restore();
}

// Weather per world, drifting over the board: falling leaves, rising
// forge embers, cathedral snow, void starfall, dawn petal drift and
// Gloamspire's eclipse rain. Deterministic in time, so stills catch it.
function drawWeather(ctx, worldIndex, ox, oy, boardW, boardH, time) {
  const count = 42;
  for (let i = 0; i < count; i++) {
    const seedA = i * 197.3, seedB = i * 131.7;
    let x, y;
    if (worldIndex === 1) { // embers rise
      x = ox + ((seedA + Math.sin(time * 1.3 + i) * 18 + boardW) % boardW);
      y = oy + boardH - ((seedB + time * (26 + (i % 4) * 9)) % boardH);
      ctx.fillStyle = i % 3 ? 'rgba(255,150,70,0.75)' : 'rgba(255,209,102,0.9)';
      ctx.beginPath(); ctx.arc(x, y, 1.8 + (i % 3) * 0.7, 0, Math.PI * 2); ctx.fill();
    } else if (worldIndex === 5) { // eclipse rain: slanted silver streaks
      x = ox + ((seedA + time * 90) % (boardW + 60)) - 30;
      y = oy + ((seedB + time * (150 + (i % 4) * 30)) % boardH);
      ctx.strokeStyle = 'rgba(168,240,255,0.5)';
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 5, y + 15); ctx.stroke();
    } else if (worldIndex === 3) { // void starfall twinkle
      x = ox + (seedA % boardW);
      y = oy + ((seedB + time * 12) % boardH);
      const tw = 0.35 + Math.abs(Math.sin(time * 2.4 + i * 1.7)) * 0.65;
      ctx.fillStyle = `rgba(211,184,255,${tw})`;
      ctx.beginPath(); ctx.arc(x, y, 1.6 + (i % 3) * 0.6, 0, Math.PI * 2); ctx.fill();
    } else { // leaves / snow / petals fall and sway
      x = ox + ((seedA + Math.sin(time * 0.9 + i * 2.1) * 26 + boardW) % boardW);
      y = oy + ((seedB + time * (20 + (i % 4) * 7)) % boardH);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(time * (0.8 + (i % 3) * 0.4) + i);
      ctx.beginPath();
      if (worldIndex === 2) { // snowflake dot with cross
        ctx.fillStyle = 'rgba(230,246,255,0.85)';
        ctx.arc(0, 0, 2.2 + (i % 3) * 0.6, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.ellipse(0, 0, 5, 2.6, 0, 0, Math.PI * 2);
        ctx.fillStyle = worldIndex === 0
          ? 'rgba(159,232,177,0.65)' : 'rgba(255,201,163,0.75)';
        ctx.fill();
      }
      ctx.restore();
    }
  }
}

// v5 hunters: stalkers project a sight cone, patrollers carry a round
// badge, ambushers shimmer with fold-rings. Frozen hunters ice over.
function drawHunter(ctx, x, y, r, time, enemy, state) {
  const frozen = state.freezeTimer > 0;
  if (enemy.kind === 'stalker') {
    const face = enemy.face || 0;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.arc(x, y, r * 7.5, face - 0.85, face + 0.85);
    ctx.closePath();
    ctx.fillStyle = enemy.alert
      ? 'rgba(255,80,80,0.20)' : 'rgba(255,220,120,0.10)';
    ctx.fill();
  }
  if (enemy.kind === 'ambusher') {
    for (let k = 0; k < 3; k++) {
      ctx.beginPath();
      ctx.arc(x, y, r * (1.1 + k * 0.45) + Math.sin(time * 6 + k) * 2,
        0, Math.PI * 2);
      ctx.strokeStyle = `rgba(200,168,255,${0.55 - k * 0.16})`;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }
  const body = {
    stalker: '#ff5d73', patroller: '#ffb26b', ambusher: '#c8a8ff',
  }[enemy.kind] || '#fff';
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = frozen ? '#bfe9ff' : body;
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.55)';
  ctx.lineWidth = 2;
  ctx.stroke();
  const icon = { stalker: '👁', patroller: '🛡', ambusher: '🌀' }[enemy.kind];
  text(ctx, frozen ? '❄' : icon, x, y + 1, r * 1.05, '#10131c', 'center', 900);
  if (enemy.stun > 0) text(ctx, '✦✦', x, y - r * 1.5, 13, '#ffd166', 'center', 900);
  text(ctx, enemy.kind.toUpperCase(), x, y + r * 1.75, 9,
    'rgba(255,255,255,0.75)', 'center', 800);
}

function drawToolPickup(ctx, x, y, r, time, tool) {
  const def = toolById(tool.kind);
  const bob = Math.sin(time * 3 + tool.phase) * 2.5;
  ctx.beginPath();
  ctx.arc(x, y + bob, r, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(20,40,60,0.92)';
  ctx.fill();
  ctx.strokeStyle = '#8fe8ff';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  text(ctx, def.icon, x, y + bob + 1, r * 1.1, '#e8fbff', 'center', 900);
  text(ctx, def.label.toUpperCase(), x, y + r * 1.8, 8.5,
    'rgba(191,233,255,0.9)', 'center', 800);
}

function drawBoard(ctx, state, time) {
  const level = state.level;
  const world = level.world;
  const geo = boardGeometry(level);
  const { cell, ox, oy } = geo;
  const boardW = cell * level.cols;
  const boardH = cell * level.rows;

  panelBox(ctx, BOARD.x - 8, BOARD.y - 8, BOARD.width + 16, BOARD.height + 16,
    'rgba(5,10,14,0.88)');

  ctx.save();
  ctx.beginPath();
  ctx.rect(ox - 4, oy - 4, boardW + 8, boardH + 8);
  ctx.clip();
  if (state.shake > 0) {
    ctx.translate((Math.random() - 0.5) * state.shake * 14,
      (Math.random() - 0.5) * state.shake * 14);
  }

  const exploredCell = (cx, cy) =>
    level.explored.has(cellIndex(level.cols, cx, cy));

  // Floors first: explored ground in the world palette, uncharted ground
  // near-black so the charted map visibly grows across the board too.
  for (const c of level.cells) {
    const seen = exploredCell(c.x, c.y);
    ctx.fillStyle = seen
      ? ((c.x + c.y) % 2 ? world.floorA : world.floorB)
      : '#12202b';
    ctx.fillRect(ox + c.x * cell, oy + c.y * cell, cell + 0.5, cell + 0.5);
    if (seen) drawFloorArt(ctx, level.spec.world, c, ox, oy, cell, world, time);
  }

  // Walls as beveled stone segments on cell edges: a dark base stroke,
  // the wall body, then a lit top edge. Unexplored walls stay faint, so
  // the maze silhouette is visible but only charted ground is readable.
  const wallPass = (width, styleFor, dy = 0) => {
    ctx.lineCap = 'round';
    for (const c of level.cells) {
      const seen = exploredCell(c.x, c.y);
      ctx.strokeStyle = styleFor(seen);
      ctx.lineWidth = width;
      const x0 = ox + c.x * cell, y0 = oy + c.y * cell;
      const x1 = x0 + cell, y1 = y0 + cell;
      ctx.beginPath();
      if (c.walls[0]) { ctx.moveTo(x0, y0 + dy); ctx.lineTo(x1, y0 + dy); }
      if (c.walls[3]) { ctx.moveTo(x0, y0 + dy); ctx.lineTo(x0, y1 + dy); }
      if (c.y === level.rows - 1 && c.walls[2]) {
        ctx.moveTo(x0, y1 + dy); ctx.lineTo(x1, y1 + dy);
      }
      if (c.x === level.cols - 1 && c.walls[1]) {
        ctx.moveTo(x1, y0 + dy); ctx.lineTo(x1, y1 + dy);
      }
      ctx.stroke();
    }
  };
  wallPass(cell * 0.34, (seen) => seen ? world.wallEdge : '#16242f', cell * 0.05);
  wallPass(cell * 0.27, (seen) => seen ? world.wall : '#24384a');
  wallPass(cell * 0.10, (seen) => seen ? world.wallTop : '#33506a', -cell * 0.07);
  // Lit corner posts where charted walls meet: the maze reads built.
  for (const c of level.cells) {
    if (!exploredCell(c.x, c.y)) continue;
    if ((c.walls[0] || c.walls[3]) && (c.x * 3 + c.y * 5) % 4 === 0) {
      const px = ox + c.x * cell, py = oy + c.y * cell;
      ctx.beginPath();
      ctx.arc(px, py, Math.max(2.4, cell * 0.09), 0, Math.PI * 2);
      ctx.fillStyle = world.accent;
      ctx.globalAlpha = 0.55 + Math.sin(time * 3 + c.x + c.y) * 0.25;
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }
  // Ambient motes drifting through charted air, tinted per world.
  for (let i = 0; i < 34; i++) {
    const mx = ox + ((i * 197.3 + time * (7 + (i % 4) * 3)) % Math.max(1, boardW));
    const my = oy + ((i * 131.7 + Math.sin(time * 0.9 + i * 2.1) * 22 + boardH) % Math.max(1, boardH));
    ctx.globalAlpha = 0.14 + (i % 3) * 0.08;
    ctx.beginPath();
    ctx.arc(mx, my, 1.5 + (i % 3) * 0.7, 0, Math.PI * 2);
    ctx.fillStyle = world.accent;
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  drawWeather(ctx, level.spec.world, ox, oy, boardW, boardH, time);

  const at = (cx, cy) => cellToPx(geo, cx + 0.5, cy + 0.5);
  const cellR = cell / 2;

  // start marker
  const sp = at(level.start.x, level.start.y);
  text(ctx, 'START', sp.x, sp.y + cellR * 0.72, 10, 'rgba(255,255,255,0.55)', 'center', 700);

  // traps: spikes rise and fall on a readable cycle
  for (const trap of level.traps) {
    if (!exploredCell(trap.x, trap.y)) continue;
    const p = at(trap.x, trap.y);
    const up = (Math.sin(time * 2.2 + trap.phase) + 1) / 2;
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(p.x - cellR * 0.8, p.y + cellR * 0.45, cellR * 1.6, cellR * 0.22);
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(p.x + i * cellR * 0.5 - cellR * 0.18, p.y + cellR * 0.55);
      ctx.lineTo(p.x + i * cellR * 0.5, p.y + cellR * 0.55 - up * cellR * 0.95);
      ctx.lineTo(p.x + i * cellR * 0.5 + cellR * 0.18, p.y + cellR * 0.55);
      ctx.closePath();
      ctx.fillStyle = up > 0.72 ? '#e8f2ff' : '#8fa3b8';
      ctx.fill();
    }
    if (up > 0.72) text(ctx, '!', p.x, p.y - cellR * 0.85, 13, '#ff8f8f', 'center', 900);
  }

  // hint trail
  if (state.hintPath && time < state.hintUntil) {
    state.hintPath.forEach((c, i) => {
      const p = at(c.x, c.y);
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3.5 + Math.sin(time * 6 - i * 0.5) * 1.2, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,233,168,0.9)';
      ctx.fill();
    });
  }

  // pickups
  for (const gem of level.gems) {
    if (gem.taken || !exploredCell(gem.x, gem.y)) continue;
    const p = at(gem.x, gem.y);
    drawGem(ctx, p.x, p.y, cellR * 0.42, world.gem, time, gem.phase);
  }
  for (const o of level.oil) {
    if (o.taken || !exploredCell(o.x, o.y)) continue;
    const p = at(o.x, o.y);
    roundRect(ctx, p.x - cellR * 0.3, p.y - cellR * 0.42, cellR * 0.6, cellR * 0.9, 6);
    ctx.fillStyle = '#b7791f';
    ctx.fill();
    ctx.strokeStyle = '#ffe9a8';
    ctx.stroke();
    text(ctx, 'OIL', p.x, p.y + cellR * 0.75, 9, '#ffd98a', 'center', 800);
  }
  for (const h of level.hearts) {
    if (h.taken || !exploredCell(h.x, h.y)) continue;
    const p = at(h.x, h.y);
    drawHeart(ctx, p.x, p.y + Math.sin(time * 3) * 2, cellR * 0.42, true);
  }
  if (!level.key.taken && exploredCell(level.key.x, level.key.y)) {
    const p = at(level.key.x, level.key.y);
    drawKey(ctx, p.x, p.y, cellR * 0.55, time);
    text(ctx, 'BRASS KEY', p.x, p.y + cellR * 0.85, 10, '#ffd166', 'center', 800);
  }
  level.sigils.forEach((s, i) => {
    if (s.taken || !exploredCell(s.x, s.y)) return;
    const p = at(s.x, s.y);
    ctx.beginPath();
    ctx.arc(p.x, p.y, cellR * 0.52, 0, Math.PI * 2);
    ctx.strokeStyle = '#8cffc1';
    ctx.lineWidth = 3;
    ctx.stroke();
    text(ctx, '✦', p.x, p.y, cellR * 0.85, '#8cffc1', 'center', 800);
    text(ctx, `SIGIL ${i + 1}`, p.x, p.y + cellR * 0.9, 10, '#8cffc1', 'center', 800);
  });

  // locked door
  if (level.door && !level.door.open) {
    const p = at(level.door.x, level.door.y);
    roundRect(ctx, p.x - cellR * 0.85, p.y - cellR * 0.9, cellR * 1.7, cellR * 1.8, 6);
    ctx.fillStyle = '#4a2f16';
    ctx.fill();
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    for (let i = -1; i <= 1; i++) {
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(p.x + i * cellR * 0.5 - 2, p.y - cellR * 0.9, 4, cellR * 1.8);
    }
    ctx.beginPath();
    ctx.arc(p.x, p.y, cellR * 0.3, 0, Math.PI * 2);
    ctx.fillStyle = '#ffd166';
    ctx.fill();
    text(ctx, '⚿', p.x, p.y + 1, cellR * 0.55, '#4a2f16', 'center', 900);
    text(ctx, 'LOCKED', p.x,
      level.door.y === 0 ? p.y + cellR * 1.25 : p.y - cellR * 1.2,
      10, '#ffd166', 'center', 800);
  }

  // waystone portals, lore tablets and rune gates (v2 systems)
  for (const portal of level.portals) {
    if (!exploredCell(portal.x, portal.y)) continue;
    const p = at(portal.x, portal.y);
    drawWaystonePortal(ctx, p.x, p.y, cellR * 0.62, time, portal.phase);
  }
  for (const tablet of level.lore) {
    if (tablet.taken || !exploredCell(tablet.x, tablet.y)) continue;
    const p = at(tablet.x, tablet.y);
    drawLoreTablet(ctx, p.x, p.y, cellR * 0.55, time);
  }
  for (const gate of level.gates) {
    if (!exploredCell(gate.x, gate.y)) continue;
    const p = at(gate.x, gate.y);
    drawRuneGate(ctx, p.x, p.y, cellR, time, gate);
  }
  for (const shrine of level.shrines) {
    if (shrine.taken || !exploredCell(shrine.x, shrine.y)) continue;
    const p = at(shrine.x, shrine.y);
    drawShrine(ctx, p.x, p.y, cellR * 0.62, time, shrine,
      state.channelShrine === shrine ? state.channel : 0);
  }

  for (const tool of level.tools) {
    if (tool.taken || !exploredCell(tool.x, tool.y)) continue;
    const p = at(tool.x, tool.y);
    drawToolPickup(ctx, p.x, p.y, cellR * 0.55, time, tool);
  }

  const ep = at(level.exit.x, level.exit.y);
  // exit beacon: a light column so the way out is findable across the
  // board once charted, green when open, red while locked
  if (exploredCell(level.exit.x, level.exit.y)) {
    const beam = ctx.createLinearGradient(0, ep.y - cell * 3.2, 0, ep.y);
    beam.addColorStop(0, 'rgba(0,0,0,0)');
    beam.addColorStop(1, state.exitUnlocked
      ? 'rgba(140,255,190,0.4)' : 'rgba(255,120,120,0.3)');
    ctx.fillStyle = beam;
    ctx.fillRect(ep.x - cellR * 0.4, ep.y - cell * 3.2, cellR * 0.8, cell * 3.2);
  }
  drawPortal(ctx, ep.x, ep.y, cellR * 0.72, time, state.exitUnlocked, world.accent,
    level.exit.y === 0);

  for (const enemy of level.sentinels) {
    const c = { x: Math.floor(enemy.x), y: Math.floor(enemy.y) };
    if (!exploredCell(c.x, c.y)) continue;
    const p = cellToPx(geo, enemy.x, enemy.y);
    drawSentinel(ctx, p.x, p.y, cellR * 0.52, time, enemy, world.enemy);
  }
  for (const hunter of [...level.stalkers, ...level.patrollers,
    ...level.ambushers]) {
    const c = { x: Math.floor(hunter.x), y: Math.floor(hunter.y) };
    if (!exploredCell(c.x, c.y)) continue;
    const p = cellToPx(geo, hunter.x, hunter.y);
    drawHunter(ctx, p.x, p.y, cellR * 0.52, time, hunter, state);
  }
  if (level.boss && !level.boss.down) {
    const p = cellToPx(geo, level.boss.x, level.boss.y);
    drawBoss(ctx, p.x, p.y, cellR * 0.78, time, level.boss, state);
  }

  // Objective beacon: a thin light column on the current target once
  // its cell is charted, so the next job is visible across the board.
  if (state.objective && state.mode === 'playing' &&
      exploredCell(state.objective.x, state.objective.y)) {
    const op = at(state.objective.x, state.objective.y);
    const beam = ctx.createLinearGradient(0, op.y - cell * 2.4, 0, op.y);
    beam.addColorStop(0, 'rgba(0,0,0,0)');
    beam.addColorStop(1, 'rgba(255,217,138,0.34)');
    ctx.fillStyle = beam;
    ctx.fillRect(op.x - 3, op.y - cell * 2.4, 6, cell * 2.4);
    ctx.beginPath();
    ctx.arc(op.x, op.y - cell * 0.62 + Math.sin(time * 4) * 3, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = '#ffd98a';
    ctx.fill();
  }

  for (const wisp of level.wisps) {
    if (wisp.gone > 0) continue;
    const c = { x: Math.floor(wisp.x), y: Math.floor(wisp.y) };
    if (!exploredCell(c.x, c.y)) continue;
    const p = cellToPx(geo, wisp.x, wisp.y);
    drawWisp(ctx, p.x, p.y, cellR * 0.44, time, wisp, geo);
  }
  if (state.ghostPos) {
    const gp = cellToPx(geo, state.ghostPos.x, state.ghostPos.y);
    drawGhost(ctx, gp.x, gp.y, cellR * 0.52, time, state.ghostPos.done);
  }

  // lantern pulse ring
  if (state.pulseFx > 0) {
    const p = cellToPx(geo, state.player.x, state.player.y);
    ctx.beginPath();
    ctx.arc(p.x, p.y, (1 - state.pulseFx) * cellR * 6, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(255,233,168,${state.pulseFx * 0.9})`;
    ctx.lineWidth = 4;
    ctx.stroke();
  }

  const pp = cellToPx(geo, state.player.x, state.player.y);
  if (state.shield) {
    ctx.beginPath();
    ctx.arc(pp.x, pp.y, cellR * 0.95 + Math.sin(time * 5) * 2, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(143,232,255,0.9)';
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  if (state.phaseTimer > 0) ctx.globalAlpha = 0.55;
  drawPlayer(ctx, pp.x, pp.y, cellR * 0.55, time, state);
  ctx.globalAlpha = 1;
  const mp = cellToPx(geo, state.moth.x, state.moth.y);
  drawMoth(ctx, mp.x, mp.y, cellR * 0.4, time);

  // particles + floating score text
  for (const pt of state.particles) {
    ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
    ctx.fillStyle = pt.color;
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const f of state.floaters) {
    ctx.globalAlpha = Math.max(0, f.life / f.maxLife);
    text(ctx, f.str, f.x, f.y, 17, f.color, 'center', 800);
  }
  ctx.globalAlpha = 1;

  // lantern light: warm centre, gentle darkness at the edges. The maze
  // stays readable; explored ground is what the minimap remembers.
  const lanternR = state.lanternRadius * cell;
  const dark = ctx.createRadialGradient(pp.x, pp.y, lanternR * 0.25, pp.x, pp.y, lanternR * 1.9);
  dark.addColorStop(0, 'rgba(255,214,140,0.10)');
  dark.addColorStop(0.45, 'rgba(0,0,0,0)');
  dark.addColorStop(1, 'rgba(2,6,10,0.48)');
  ctx.fillStyle = dark;
  ctx.fillRect(ox - 4, oy - 4, boardW + 8, boardH + 8);

  ctx.restore();
  return geo;
}

function drawMinimap(ctx, state, time) {
  const level = state.level;
  const x0 = PANEL.x + 18, y0 = PANEL.y + 46;
  const w = PANEL.width - 36, h = 196;
  panelBox(ctx, PANEL.x, PANEL.y, PANEL.width, 262);
  text(ctx, 'MAP — FILLS AS YOU EXPLORE', PANEL.x + PANEL.width / 2, PANEL.y + 24,
    14, '#ffd98a', 'center', 800);
  const cw = w / level.cols, ch = h / level.rows;
  const cell = Math.min(cw, ch);
  const mx = x0 + (w - cell * level.cols) / 2;
  const my = y0 + (h - cell * level.rows) / 2;
  ctx.fillStyle = '#070d12';
  ctx.fillRect(mx - 3, my - 3, cell * level.cols + 6, cell * level.rows + 6);
  for (const c of level.cells) {
    if (!level.explored.has(cellIndex(level.cols, c.x, c.y))) continue;
    const px = mx + c.x * cell, py = my + c.y * cell;
    ctx.fillStyle = level.world.floorA;
    ctx.fillRect(px, py, cell, cell);
    ctx.fillStyle = level.world.wallTop;
    const t = Math.max(1.6, cell * 0.18);
    if (c.walls[0]) ctx.fillRect(px, py, cell, t);
    if (c.walls[2]) ctx.fillRect(px, py + cell - t, cell, t);
    if (c.walls[3]) ctx.fillRect(px, py, t, cell);
    if (c.walls[1]) ctx.fillRect(px + cell - t, py, t, cell);
  }
  const dot = (cx, cy, color, r = 4) => {
    ctx.beginPath();
    ctx.arc(mx + (cx + 0.5) * cell, my + (cy + 0.5) * cell, r, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    ctx.stroke();
  };
  if (level.explored.has(cellIndex(level.cols, level.exit.x, level.exit.y))) {
    dot(level.exit.x, level.exit.y, '#8cffc1', 5);
  }
  if (!level.key.taken &&
      level.explored.has(cellIndex(level.cols, level.key.x, level.key.y))) {
    dot(level.key.x, level.key.y, '#ffd166', 4);
  }
  if (level.door && !level.door.open) dot(level.door.x, level.door.y, '#c98a3d', 4);
  for (const portal of level.portals) {
    if (level.explored.has(cellIndex(level.cols, portal.x, portal.y))) {
      dot(portal.x, portal.y, '#7df0ff', 4);
    }
  }
  for (const tablet of level.lore) {
    if (!tablet.taken &&
        level.explored.has(cellIndex(level.cols, tablet.x, tablet.y))) {
      dot(tablet.x, tablet.y, '#d3b8ff', 3.5);
    }
  }
  for (const shrine of level.shrines) {
    if (!shrine.taken &&
        level.explored.has(cellIndex(level.cols, shrine.x, shrine.y))) {
      dot(shrine.x, shrine.y, '#ffd166', 4.5);
    }
  }
  const blink = 3.6 + Math.sin(time * 6) * 1.1;
  dot(Math.floor(state.player.x), Math.floor(state.player.y), '#ffe9a8', blink);
  const pct = Math.round(100 * level.explored.size / (level.cols * level.rows));
  text(ctx, `${pct}% charted`, PANEL.x + PANEL.width / 2, PANEL.y + 246,
    13, 'rgba(255,255,255,0.75)', 'center', 700);
}

function objectiveLines(state) {
  const level = state.level;
  const lines = [];
  lines.push({
    done: state.hasKey || (level.door && level.door.open),
    label: level.door ? 'Find the brass key' : 'Find the brass key (opens EXIT)',
  });
  if (level.door) {
    lines.push({ done: level.door.open, label: 'Unlock the barred door' });
  }
  if (level.sigils.length) {
    lines.push({
      done: state.sigilsGot >= level.sigils.length,
      label: `Light sigils  ${state.sigilsGot}/${level.sigils.length}`,
    });
    lines.push({
      done: !level.boss || level.boss.down,
      label: 'Pulse the Hollow Warden down',
    });
  }
  if (level.shrines.length) {
    lines.push({
      done: state.relicsGot >= level.shrines.length,
      label: `Channel relic shrines  ${state.relicsGot}/${level.shrines.length} (+20s)`,
    });
  }
  lines.push({ done: state.mode === 'clear', label: 'Reach the EXIT portal' });
  return lines;
}

function drawPanel(ctx, state, time) {
  if (state.runMode === 'hardcore') {
    panelBox(ctx, PANEL.x, PANEL.y, PANEL.width, 262);
    text(ctx, '💀 HARDCORE', PANEL.x + PANEL.width / 2, PANEL.y + 90, 30,
      '#ff8f8f', 'center', 900);
    text(ctx, 'No minimap. No hints. Thin light.', PANEL.x + PANEL.width / 2,
      PANEL.y + 130, 15, '#f4ecd8', 'center', 700);
    text(ctx, 'The compass and your memory are all you keep.',
      PANEL.x + PANEL.width / 2, PANEL.y + 158, 13,
      'rgba(244,236,216,0.75)', 'center', 600);
  } else {
    drawMinimap(ctx, state, time);
  }
  const y = PANEL.y + 276;
  panelBox(ctx, PANEL.x, y, PANEL.width, 176);
  text(ctx, 'OBJECTIVES', PANEL.x + 18, y + 24, 14, '#ffd98a', 'left', 800);
  const objectives = objectiveLines(state);
  const objStep = objectives.length > 4 ? 15 : objectives.length > 3 ? 18 : 24;
  objectives.forEach((line, i) => {
    const ly = y + 44 + i * objStep;
    text(ctx, line.done ? '✓' : '○', PANEL.x + 22, ly, 16,
      line.done ? '#8cffc1' : 'rgba(255,255,255,0.6)', 'center', 800);
    text(ctx, line.label, PANEL.x + 42, ly, 15,
      line.done ? 'rgba(255,255,255,0.45)' : '#f4ecd8', 'left', 600);
  });
  // compass to the current objective
  const target = state.objective;
  if (target) {
    const dx = target.x + 0.5 - state.player.x;
    const dy = target.y + 0.5 - state.player.y;
    const ang = Math.atan2(dy, dx);
    const cx = PANEL.x + PANEL.width - 52, cy = y + 52;
    ctx.beginPath();
    ctx.arc(cx, cy, 30, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255,217,138,0.5)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(ang);
    ctx.beginPath();
    ctx.moveTo(22, 0); ctx.lineTo(-12, -8); ctx.lineTo(-6, 0); ctx.lineTo(-12, 8);
    ctx.closePath();
    ctx.fillStyle = '#ffd166';
    ctx.fill();
    ctx.restore();
    text(ctx, target.label, cx, cy + 44, 11, '#ffd98a', 'center', 800);
  }
  // Medal pace: the bar drains toward the gold/silver/bronze pars, so
  // every second visibly costs a medal tier.
  const paceY = y + 134;
  const frac = Math.max(0, Math.min(1, state.timeLeft / state.level.timeLimit));
  text(ctx, 'MEDAL PACE', PANEL.x + 18, paceY - 4, 11, '#ffd98a', 'left', 800);
  roundRect(ctx, PANEL.x + 110, paceY - 10, PANEL.width - 128, 11, 5);
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fill();
  roundRect(ctx, PANEL.x + 110, paceY - 10, (PANEL.width - 128) * frac, 11, 5);
  ctx.fillStyle = frac >= 0.45 ? '#ffd166' : frac >= 0.28 ? '#cfd8e3'
    : frac >= 0.12 ? '#d98a4b' : '#ff8f8f';
  ctx.fill();
  for (const par of [0.45, 0.28, 0.12]) {
    const px = PANEL.x + 110 + (PANEL.width - 128) * par;
    ctx.fillStyle = 'rgba(0,0,0,0.7)';
    ctx.fillRect(px - 1, paceY - 12, 2, 15);
  }
  const ghostLine = state.ghost
    ? `👻 ghost best ${formatClock(state.ghost.time)}${state.ghostPos && state.ghostPos.done ? ' — it finished first!' : ' — race it'}`
    : '👻 no ghost yet — clear this maze to set one';
  text(ctx, ghostLine, PANEL.x + 18, paceY + 16, 12, 'rgba(191,233,255,0.92)', 'left', 700);
  text(ctx, `★ achievements ${state.achievements.size}/${ACHIEVEMENTS.length} · ${state.seedLabel}`,
    PANEL.x + 18, paceY + 34, 12, 'rgba(255,217,138,0.9)', 'left', 700);
  const ly2 = y + 188;
  panelBox(ctx, PANEL.x, ly2, PANEL.width, PANEL.height - (ly2 - PANEL.y));
  text(ctx, 'LEGEND · CONTROLS', PANEL.x + 18, ly2 + 18, 13, '#ffd98a', 'left', 800);
  const belt = TOOLS.map((t, i) =>
    `${i + 1}${t.icon}${state.belt[t.id] ? `×${state.belt[t.id]}` : '·'}`).join(' ');
  text(ctx, `BELT ${belt}${state.shield ? '  ⛨SHIELD' : ''}${state.freezeTimer > 0 ? '  ❄FROZEN' : ''}`,
    PANEL.x + 18, ly2 + 32, 12, '#8fe8ff', 'left', 800);
  text(ctx, `⬆ upgrades ${state.upgrades.size}/12 · ${RUN_MODES[state.runMode].label}${state.runMode === 'endless' ? ` depth ${state.endlessDepth + 1}` : ''}`,
    PANEL.x + 18, ly2 + 46, 11.5, '#ffd98a', 'left', 700);
  const rows = [
    ['◆ gem +100 · ▤ lore +200', '⚿ key opens door'],
    ['👁 stalker: sight cone', '🛡 patroller: fixed round'],
    ['🌀 ambusher folds in', '☄ wisp: pulse scatters'],
    ['1-6 spend keeper tools', 'Boss clear = upgrade draft'],
    ['WASD / arrows move', 'SHIFT dash · SPACE pulse'],
    ['Click / tap: walk there', 'T hint · L map · H help'],
    ['P pause · R restart', 'E endless · X hardcore'],
  ];
  rows.forEach((row, i) => {
    text(ctx, row[0], PANEL.x + 18, ly2 + 62 + i * 10.8, 10.5, 'rgba(244,236,216,0.88)', 'left', 600);
    text(ctx, row[1], PANEL.x + 176, ly2 + 62 + i * 10.8, 10.5, 'rgba(244,236,216,0.88)', 'left', 600);
  });
}

function drawTopBar(ctx, state) {
  const level = state.level;
  panelBox(ctx, 18, 14, VIEW.width - 36, 64, 'rgba(8,14,20,0.9)');
  text(ctx, '🏮 LANTERN DEEP', 38, 46, 25, '#ffd98a', 'left', 900);
  text(ctx, `${level.world.name} ${level.spec.label}${level.spec.boss ? ' · BOSS GATE' : ''}`,
    330, 38, 17, level.world.accent, 'left', 800);
  text(ctx, `${level.world.epithet} · ${GENERATOR_LABELS[level.spec.generator]}`,
    330, 60, 11.5, 'rgba(255,255,255,0.6)', 'left', 600);
  const urgent = state.timeLeft <= 20 && state.mode === 'playing';
  text(ctx, `⏱ ${formatClock(state.timeLeft)}`, 700, 46, 27,
    urgent ? '#ff8f8f' : '#f4ecd8', 'center', 900);
  text(ctx, `SCORE ${formatScore(state.score)}`, 828, 46, 19, '#f4ecd8', 'center', 800);
  for (let i = 0; i < state.maxHearts; i++) {
    drawHeart(ctx, 918 + i * 24, 46, 10, i < state.hearts);
  }
  text(ctx, `◆ ${state.gemsGot}/${level.gems.length}  ⚿ ${state.hasKey ? 'KEY' : '—'}  ✦ ${state.sigilsGot}/${level.sigils.length || 0}  ▤ ${state.loreGot}/${level.lore.length}  🏺 ${state.relicsGot}/${level.shrines.length}  · ${Math.floor(state.steps)} steps`,
    1246, 38, 11.5, 'rgba(244,236,216,0.9)', 'right', 700);
  text(ctx, `★ gold medal: finish with ${formatClock(goldParSeconds(level.timeLimit))} left`,
    1246, 58, 11.5, state.timeLeft >= goldParSeconds(level.timeLimit)
      ? '#ffd166' : 'rgba(255,255,255,0.45)', 'right', 700);
}

export function titleButtons() {
  return Object.values(DIFFICULTIES).map((d, i) => ({
    id: d.id, x: 330 + i * 215, y: 452, w: 195, h: 86, label: d.label, blurb: d.blurb,
  }));
}

export function titleActions() {
  return [
    { id: 'l', x: 430, y: 586, w: 200, h: 34, label: '🗺 LEVEL MAP (L)' },
    { id: 'd', x: 650, y: 586, w: 200, h: 34, label: '☀ DAILY DELVE (D)' },
  ];
}

// Level-select map: six worlds down, three depths across, medal book
// shown on every cleared depth. Any depth can be entered directly.
export function selectCells() {
  const cells = [];
  for (let i = 0; i < TOTAL_LEVELS; i++) {
    const row = Math.floor(i / 3);
    const col = i % 3;
    cells.push({
      index: i, x: 470 + col * 190, y: 152 + row * 38, w: 172, h: 33,
    });
  }
  return cells;
}

function drawSelect(ctx, state, time) {
  overlayShade(ctx, 0.78);
  panelBox(ctx, 240, 78, 800, 564, 'rgba(7,13,18,0.96)');
  text(ctx, '🗺 THE DELVE MAP', VIEW.width / 2, 114, 34, '#ffd98a', 'center', 900);
  text(ctx, 'Thirty-six mazes · twelve worlds · six generators · medals and ghosts per depth',
    VIEW.width / 2, 140, 14.5, 'rgba(244,236,216,0.85)', 'center', 600);
  const medalIcon = { GOLD: '🥇 GOLD', SILVER: '🥈 SILVER', BRONZE: '🥉 BRONZE', CLEAR: '✓ CLEAR' };
  const worldTag = ['world 1', 'world 2', 'world 3', 'world 4',
    'the climb home', 'past the dawn', 'the deep six', 'thorns',
    'hourglass', 'bottled storm', 'singing walls', 'first morning'];
  for (let w = 0; w < WORLDS.length; w++) {
    const wy = 152 + w * 38 + 17;
    text(ctx, WORLDS[w].name, 452, wy - 4, 13.5, WORLDS[w].accent, 'right', 900);
    text(ctx, worldTag[w], 452, wy + 11, 9.5,
      'rgba(255,255,255,0.55)', 'right', 600);
  }
  for (const cell of selectCells()) {
    const world = WORLDS[Math.floor(cell.index / 3)];
    const depth = cell.index % 3;
    const active = state.selectIndex === cell.index;
    const medal = state.medals[cell.index];
    roundRect(ctx, cell.x, cell.y, cell.w, cell.h, 12);
    ctx.fillStyle = active ? 'rgba(255,209,102,0.24)' : 'rgba(255,255,255,0.06)';
    ctx.fill();
    ctx.strokeStyle = active ? '#ffd166' : world.accent + '88';
    ctx.lineWidth = active ? 3 : 1.5;
    ctx.stroke();
    text(ctx, `${Math.floor(cell.index / 3) + 1}-${depth + 1}${depth === 2 ? ' · BOSS' : ''} ${medal ? medalIcon[medal] : ''}`,
      cell.x + cell.w / 2, cell.y + 17, 13, active ? '#ffd98a' : '#f4ecd8', 'center', 900);
    text(ctx, medal ? '' : '— uncharted —',
      cell.x + cell.w / 2, cell.y + 29, 10,
      medal ? '#ffd166' : 'rgba(255,255,255,0.5)', 'center', 700);
  }
  text(ctx, `★ achievements ${state.achievements.size}/${ACHIEVEMENTS.length} · ${state.difficulty.label} · ${state.seedLabel}`,
    VIEW.width / 2, 618, 13, 'rgba(255,217,138,0.9)', 'center', 700);
  text(ctx, 'Arrows / WASD choose · ENTER delve there · ESC title',
    VIEW.width / 2, 636, 13.5, '#8cffc1', 'center', 800);
}

function overlayShade(ctx, alpha = 0.72) {
  ctx.fillStyle = `rgba(3,7,11,${alpha})`;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
}

function drawTitle(ctx, state, time) {
  overlayShade(ctx, 0.62);
  panelBox(ctx, 250, 92, 780, 536, 'rgba(7,13,18,0.94)');
  text(ctx, '🏮', VIEW.width / 2, 150 + Math.sin(time * 2) * 4, 44, '#ffd98a', 'center');
  text(ctx, 'LANTERN DEEP', VIEW.width / 2, 205, 58, '#ffd98a', 'center', 900);
  text(ctx, 'Thirty-six mazes. Twelve worlds. One small light against the Hollow.',
    VIEW.width / 2, 248, 18, '#f4ecd8', 'center', 600);
  const features = [
    '36 mazes · 12 worlds · 6 generators (Prim, Kruskal, Wilson, Aldous-Broder…)',
    '5 hunters: sentinels, wisps, sight-cone stalkers, patrollers, ambushers.',
    '6 keeper tools on keys 1-6 · 12 upgrade drafts after every boss gate.',
    '108 lore tablets · 28 achievements · ghost racing · moth · combo ×5.',
    'Modes: C campaign · E endless · T time trial · X hardcore · D daily.',
  ];
  features.forEach((f, i) =>
    text(ctx, f, VIEW.width / 2, 292 + i * 27, 15.5, 'rgba(244,236,216,0.88)', 'center', 600));
  text(ctx, 'CHOOSE YOUR DESCENT', VIEW.width / 2, 424, 15, levelAccent(state), 'center', 800);
  for (const b of titleButtons()) {
    const active = state.difficulty.id === b.id;
    roundRect(ctx, b.x, b.y, b.w, b.h, 12);
    ctx.fillStyle = active ? 'rgba(255,209,102,0.22)' : 'rgba(255,255,255,0.06)';
    ctx.fill();
    ctx.strokeStyle = active ? '#ffd166' : 'rgba(255,255,255,0.35)';
    ctx.lineWidth = active ? 3 : 1.5;
    ctx.stroke();
    text(ctx, b.label, b.x + b.w / 2, b.y + 26, 19, active ? '#ffd98a' : '#f4ecd8', 'center', 900);
    wrapText(ctx, b.blurb, b.x + b.w / 2, b.y + 56, b.w - 22, 12.5, 'rgba(244,236,216,0.8)');
  }
  text(ctx, 'Click a difficulty (or press 1 / 2 / 3), then ENTER to descend',
    VIEW.width / 2, 562, 16, '#8cffc1', 'center', 800);
  for (const b of titleActions()) {
    roundRect(ctx, b.x, b.y, b.w, b.h, 10);
    ctx.fillStyle = 'rgba(255,255,255,0.07)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,217,138,0.55)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    text(ctx, b.label, b.x + b.w / 2, b.y + b.h / 2, 14, '#ffd98a', 'center', 800);
  }
  if (state.best > 0) {
    text(ctx, `Best campaign score: ${formatScore(state.best)} · ★ ${state.achievements.size}/${ACHIEVEMENTS.length} achievements`,
      VIEW.width / 2, 640, 13.5, 'rgba(255,255,255,0.65)', 'center', 600);
  }
}

function levelAccent(state) { return state.level.world.accent; }

function wrapText(ctx, str, x, y, maxW, size, color) {
  ctx.font = `600 ${size}px Georgia, serif`;
  const words = str.split(' ');
  const lines = [];
  let line = '';
  for (const w of words) {
    if (ctx.measureText(`${line} ${w}`).width > maxW && line) {
      lines.push(line); line = w;
    } else line = line ? `${line} ${w}` : w;
  }
  if (line) lines.push(line);
  lines.forEach((l, i) => text(ctx, l, x, y + i * (size + 3), size, color, 'center', 600));
}

function drawHelp(ctx) {
  overlayShade(ctx, 0.78);
  panelBox(ctx, 330, 78, 620, 564, 'rgba(7,13,18,0.96)');
  text(ctx, 'HOW TO DELVE', VIEW.width / 2, 118, 32, '#ffd98a', 'center', 900);
  const rows = [
    ['Move', 'WASD / arrow keys — or click / tap a corridor to walk there'],
    ['Dash', 'Hold SHIFT (stamina refills; dashing past a sentinel is risky)'],
    ['Lantern pulse', 'SPACE — stuns sentinels; hurts the Warden once sigils are lit'],
    ['Trail hint', 'T — spends a hint to draw the route to your objective'],
    ['Goal', 'Brass key → barred door → EXIT portal, before the clock dies'],
    ['Boss gates', 'Light all 3 sigils, then pulse the Warden down — it enrages at half health'],
    ['Waystones', 'Step on a cyan waystone to arrive at its twin across the maze'],
    ['Rune gates', 'They cycle open/shut on a countdown — wait, or dash through for +50'],
    ['Gloam wisps', 'Fast sparks from Emberdeep on — pulse scatters them, touch burns'],
    ['Lantern moth', 'Your moth orbits the light and gathers gems it brushes'],
    ['Relic shrines', 'Stand on a shrine and channel: +600, +20s, stamina restored'],
    ['Combo chain', 'Scoring plays inside 4.5s stack a multiplier up to ×5'],
    ['Ghost racing', 'Your fastest clear replays as a pale lantern; beat it for +750'],
    ['Keeper tools', 'Keys 1-6: frost bell, chart flare, aegis, magnet, sand, phase boots'],
    ['Upgrade drafts', 'Clear a boss gate, draft 1 of 3 permanent keeper upgrades (12 total)'],
    ['New hunters', 'Stalkers hunt by sight cone; patrollers walk rounds; ambushers fold in'],
    ['Run modes', 'C campaign · E endless · T time trial · X hardcore · D daily delve'],
    ['Lore + medals', '3 lore tablets per maze (108 total); medal pace bar races the pars'],
    ['Map + daily', 'L opens the delve map (medals per depth); D is today\'s daily seed'],
    ['Costs', 'Spikes, sentinels and the clock all take hearts or time'],
    ['Pause / restart', 'P pauses · R restarts the level · M mutes · H closes this'],
  ];
  rows.forEach((row, i) => {
    text(ctx, row[0], 380, 148 + i * 23, 13.5, '#ffd98a', 'left', 800);
    wrapTextLeft(ctx, row[1], 545, 148 + i * 23, 370, 12);
  });
  text(ctx, 'Press H or click anywhere to return', VIEW.width / 2, 624, 15, '#8cffc1', 'center', 700);
}

function wrapTextLeft(ctx, str, x, y, maxW, size) {
  ctx.font = `600 ${size}px Georgia, serif`;
  const words = str.split(' ');
  let line = '';
  let ly = y - 8;
  for (const w of words) {
    if (ctx.measureText(`${line} ${w}`).width > maxW && line) {
      text(ctx, line, x, ly, size, '#f4ecd8', 'left', 600);
      ly += size + 4; line = w;
    } else line = line ? `${line} ${w}` : w;
  }
  if (line) text(ctx, line, x, ly, size, '#f4ecd8', 'left', 600);
}

function drawEndPanel(ctx, state, heading, sub, lines, prompt, color) {
  overlayShade(ctx, 0.66);
  panelBox(ctx, 360, 150, 560, 420, 'rgba(7,13,18,0.95)');
  text(ctx, heading, VIEW.width / 2, 212, 40, color, 'center', 900);
  text(ctx, sub, VIEW.width / 2, 254, 16, '#f4ecd8', 'center', 600);
  lines.forEach((line, i) => {
    text(ctx, line[0], 460, 305 + i * 36, 16, 'rgba(244,236,216,0.75)', 'left', 600);
    text(ctx, line[1], 820, 305 + i * 36, 17, '#ffd98a', 'right', 800);
  });
  text(ctx, prompt, VIEW.width / 2, 530, 17, '#8cffc1', 'center', 800);
}

export function drawGame(ctx, state, time) {
  const world = state.level.world;
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  grad.addColorStop(0, world.sky[0]);
  grad.addColorStop(1, world.sky[1]);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  // drifting embers / spores behind everything
  for (let i = 0; i < 46; i++) {
    const ex = ((i * 173 + time * (9 + i % 5)) % VIEW.width);
    const ey = (i * 97 + Math.sin(time * 0.7 + i) * 16 + VIEW.height) % VIEW.height;
    ctx.globalAlpha = 0.16 + (i % 4) * 0.05;
    ctx.beginPath();
    ctx.arc(ex, ey, 1.6 + (i % 3), 0, Math.PI * 2);
    ctx.fillStyle = world.accent;
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  drawTopBar(ctx, state);
  drawBoard(ctx, state, time);
  drawPanel(ctx, state, time);

  // stamina + pulse cooldown + hints, under the board
  const bx = BOARD.x, by = BOARD.y + BOARD.height + 18;
  text(ctx, 'STAMINA', bx, by + 6, 11, 'rgba(255,255,255,0.65)', 'left', 800);
  roundRect(ctx, bx + 74, by, 170, 11, 5);
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fill();
  roundRect(ctx, bx + 74, by, 170 * state.stamina, 11, 5);
  ctx.fillStyle = '#8cffc1';
  ctx.fill();
  text(ctx, state.pulseCooldown <= 0 ? 'PULSE READY (SPACE)' : 'pulse charging…',
    bx + 270, by + 6, 12, state.pulseCooldown <= 0 ? '#ffe9a8' : 'rgba(255,255,255,0.55)', 'left', 800);
  text(ctx, `Trail hints: ${state.hints} (T)`, bx + 470, by + 6, 12.5, '#f4ecd8', 'left', 700);
  text(ctx, state.difficulty.label, bx + 600, by + 6, 12.5, world.accent, 'left', 800);
  // Combo meter: chain count, multiplier and the draining window.
  const mult = comboMultiplier(state.combo);
  const comboFrac = Math.max(0, Math.min(1,
    state.comboTimer / COMBO_WINDOW_SECONDS));
  text(ctx, state.combo > 0 ? `🔥 COMBO ×${mult} · chain ${state.combo}` : '🔥 combo ×1',
    bx + 700, by + 6, 12.5, mult >= 3 ? '#ffd166' : 'rgba(244,236,216,0.75)',
    'left', 900);
  roundRect(ctx, bx + 700, by + 13, 172, 5, 2);
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fill();
  if (state.combo > 0) {
    roundRect(ctx, bx + 700, by + 13, 172 * comboFrac, 5, 2);
    ctx.fillStyle = mult >= 3 ? '#ffd166' : '#ff9e7d';
    ctx.fill();
  }
  text(ctx, 'H help · P pause · R restart', VIEW.width - 26, by + 6, 12,
    'rgba(255,255,255,0.6)', 'right', 600);

  if (state.message && time < state.messageUntil) {
    const w = Math.max(340, state.message.length * 10.5);
    panelBox(ctx, 462 - w / 2, 624, w, 44, 'rgba(7,13,18,0.92)');
    text(ctx, state.message, 462, 647, 17, '#ffe9a8', 'center', 800);
  }

  if (state.mode === 'intro') {
    overlayShade(ctx, 0.45);
    text(ctx, `${world.name}  ${state.level.spec.label}`, VIEW.width / 2, 300, 52, '#ffd98a', 'center', 900);
    text(ctx, world.epithet, VIEW.width / 2, 345, 19, '#f4ecd8', 'center', 600);
    text(ctx, state.level.spec.boss
      ? 'BOSS GATE — light 3 sigils, then pulse the Warden down'
      : 'Find the brass key, open the way, reach the EXIT',
    VIEW.width / 2, 385, 17, world.accent, 'center', 800);
  }
  if (state.toast && time < state.toastUntil) {
    const tw = Math.max(420, state.toast.length * 9.2);
    panelBox(ctx, 462 - tw / 2, 100, tw, 42, 'rgba(40,30,8,0.94)');
    text(ctx, state.toast, 462, 122, 15.5, '#ffd166', 'center', 800);
  }
  if (state.mode === 'draft') {
    overlayShade(ctx, 0.78);
    text(ctx, '⬆ KEEPER UPGRADE DRAFT', VIEW.width / 2, 210, 40, '#ffd98a', 'center', 900);
    text(ctx, 'The Warden falls. Choose one upgrade for the rest of the campaign.',
      VIEW.width / 2, 250, 17, '#f4ecd8', 'center', 600);
    state.draftChoices.forEach((u, k) => {
      const x = 300 + k * 240;
      panelBox(ctx, x, 300, 220, 200, 'rgba(10,18,26,0.97)');
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 2;
      roundRect(ctx, x, 300, 220, 200, 14);
      ctx.stroke();
      text(ctx, u.icon, x + 110, 360, 44, '#ffd98a', 'center', 900);
      text(ctx, u.label, x + 110, 408, 19, '#ffd98a', 'center', 900);
      wrapText(ctx, u.desc, x + 110, 440, 190, 14, '#f4ecd8');
      text(ctx, `press ${k + 1}`, x + 110, 478, 14, '#8cffc1', 'center', 800);
    });
    text(ctx, `Upgrades drafted: ${state.upgrades.size}/12`,
      VIEW.width / 2, 545, 15, 'rgba(255,217,138,0.9)', 'center', 700);
  }
  if (state.mode === 'title') drawTitle(ctx, state, time);
  if (state.mode === 'select') drawSelect(ctx, state, time);
  if (state.mode === 'help') drawHelp(ctx);
  if (state.mode === 'paused') {
    overlayShade(ctx, 0.6);
    text(ctx, 'PAUSED', VIEW.width / 2, 330, 48, '#ffd98a', 'center', 900);
    text(ctx, 'P or click to resume · R restart level · H help',
      VIEW.width / 2, 380, 17, '#f4ecd8', 'center', 700);
  }
  if (state.mode === 'clear') {
    drawEndPanel(ctx, state, 'LEVEL CLEAR ✦',
      `${world.name} ${state.level.spec.label} charted and escaped`,
      [
        ['Medal', state.lastMedal || 'CLEAR'],
        ['Time left', formatClock(state.timeLeft)],
        ['Gems · lore', `${state.gemsGot}/${state.level.gems.length} · ${state.loreGot}/${state.level.lore.length}`],
        ['Steps taken', String(Math.floor(state.steps))],
        ['Map charted', `${Math.round(100 * state.level.explored.size / (state.level.cols * state.level.rows))}%`],
        ['Score', formatScore(state.score)],
      ],
      'ENTER — descend to the next maze', '#8cffc1');
  }
  if (state.mode === 'over') {
    drawEndPanel(ctx, state, 'THE LIGHT GOES OUT',
      state.overReason || 'The Hollow keeps another lantern.',
      [
        ['Reached', `${world.name} ${state.level.spec.label}`],
        ['Gems', `${state.gemsGot} / ${state.level.gems.length}`],
        ['Steps taken', String(Math.floor(state.steps))],
        ['Score', formatScore(state.score)],
        ['Best', formatScore(Math.max(state.best, state.score))],
      ],
      'ENTER — try this maze again · ESC — title', '#ff8f8f');
  }
  if (state.mode === 'victory') {
    drawEndPanel(ctx, state, '🏮 LASTLIGHT KEPT',
      'All thirty-six mazes charted, Mossgate to Lastlight. The lantern comes home.',
      [
        ['Final score', formatScore(state.score)],
        ['Difficulty', state.difficulty.label],
        ['Total steps', String(Math.floor(state.campaignSteps))],
        ['Gems · lore gathered', `${state.campaignGems} · ${state.campaignLore}/${TOTAL_LORE}`],
        ['Achievements', `${state.achievements.size}/${ACHIEVEMENTS.length}`],
        ['Best score', formatScore(Math.max(state.best, state.score))],
      ],
      'ENTER — delve again · ESC — title', '#ffd98a');
  }
}
