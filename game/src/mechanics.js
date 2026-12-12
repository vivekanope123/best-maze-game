// Lantern Deep v2 mechanics: paired waystone portals, collectible lore
// tablets and cycling rune gates. Pure rules data + timing helpers; the
// level builder (world.js) places them, main.js applies them, render.js
// draws them. One clear job: what the new systems are and when they act.

// Two waystones per maze, linked: step on one, arrive at the other.
// A short cooldown stops the arrival stone bouncing you straight back.
export const PORTAL_COOLDOWN_SECONDS = 1.6;
export const PORTAL_TRIGGER_RADIUS = 0.42;

// Rune gates stand on the solution route and cycle on a readable rhythm:
// open, warning shimmer, shut. Waiting is the cost; dashing through as
// they close is the skill. Each gate is offset so they never sync.
export const GATE_CYCLE_SECONDS = 7.2;
export const GATE_OPEN_FRACTION = 0.58;
export const GATE_WARN_FRACTION = 0.46;

export function gatePhase(gate, time) {
  const t = ((time + gate.offset) % GATE_CYCLE_SECONDS) / GATE_CYCLE_SECONDS;
  return t; // 0..1 around the cycle
}

export function gateIsOpen(gate, time) {
  return gatePhase(gate, time) < GATE_OPEN_FRACTION;
}

export function gateIsWarning(gate, time) {
  const t = gatePhase(gate, time);
  return t >= GATE_WARN_FRACTION && t < GATE_OPEN_FRACTION;
}

// Seconds until the gate next changes state, for the countdown pips.
export function gateSecondsToChange(gate, time) {
  const t = gatePhase(gate, time);
  const next = t < GATE_OPEN_FRACTION ? GATE_OPEN_FRACTION : 1;
  return (next - t) * GATE_CYCLE_SECONDS;
}

export function portalPartner(level, portal) {
  return level.portals.find((p) => p !== portal) || null;
}

// Lore tablets: one short line of the Deep's history per tablet, three
// per maze, thirty-six across the campaign. Reading them all is the
// completionist run; each also pays score and a little lantern oil time.
export const LORE_LINES = [
  '“We charted Mossgate first. The roots moved our chalk by morning.”',
  '“A lantern is a promise: this much dark, and no more.”',
  '“The sentinels were wardens once. Then the sigils went out.”',
  '“Brass keys, barred doors — the Deep loves a locked shortcut.”',
  '“Emberdeep forges its own walls. Stand still and hear them grow.”',
  '“Waystones remember both ends of every journey. Step kindly.”',
  '“Rune gates breathe. Count the breath, then run.”',
  '“Spikes are just the floor, remembering teeth.”',
  '“Frostveil was a cathedral before the water learned to climb.”',
  '“Three sigils lit, and even the Warden casts a shadow.”',
  '“The Hollow is not empty. It is full of unlit lanterns.”',
  '“Voidspire: the last stair, and the dark leaning close to listen.”',
];

export function loreLineFor(levelIndex, tabletIndex) {
  return LORE_LINES[(levelIndex * 3 + tabletIndex) % LORE_LINES.length];
}

// Medal par: finishing with this much clock left earns the medal. The
// HUD shows the gold target so every run is raced against something.
export function medalFor(timeLeft, timeLimit) {
  if (timeLeft >= timeLimit * 0.45) return 'GOLD';
  if (timeLeft >= timeLimit * 0.28) return 'SILVER';
  if (timeLeft >= timeLimit * 0.12) return 'BRONZE';
  return 'CLEAR';
}

export function goldParSeconds(timeLimit) {
  return Math.ceil(timeLimit * 0.45);
}
