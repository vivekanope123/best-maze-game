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
  // Two waystone pairs from the deep worlds on: twins share a pairId.
  return level.portals.find((p) => p !== portal &&
    (p.pairId ?? 0) === (portal.pairId ?? 0)) || null;
}

// ---- v5: six keeper tools -------------------------------------------
// Tools are picked up into a 6-slot belt (keys 1-6) and spent when the
// maze is winning: freeze the hunt, flare the chart, shield a hit,
// magnet the gems, pour back time, or phase through one wall.
export const TOOLS = [
  { id: 'frost', icon: '❄', label: 'Frost Bell', desc: 'Freeze every hunter for 4s' },
  { id: 'flare', icon: '☀', label: 'Chart Flare', desc: 'Chart the whole maze at once' },
  { id: 'shield', icon: '⛨', label: 'Aegis Charm', desc: 'Block the next hit entirely' },
  { id: 'magnet', icon: '🧲', label: 'Gem Magnet', desc: 'Pull nearby gems to you for 8s' },
  { id: 'sand', icon: '⏳', label: 'Hourglass Sand', desc: 'Pour 25 seconds back on the clock' },
  { id: 'phase', icon: '👻', label: 'Phase Boots', desc: 'Walk through walls for 3s' },
];
export function toolById(id) { return TOOLS.find((t) => t.id === id) || null; }

// ---- v5: keeper upgrade drafts ---------------------------------------
// Clearing a boss gate earns a draft: choose 1 of 3 permanent upgrades
// for the rest of the campaign. Twelve upgrades, drafted without
// repeats, so every campaign builds a different keeper.
export const UPGRADES = [
  { id: 'bright-lantern', icon: '🏮', label: 'Bright Lantern', desc: '+0.7 lantern radius, always' },
  { id: 'swift-boots', icon: '🥾', label: 'Swift Boots', desc: '+12% move speed' },
  { id: 'deep-lungs', icon: '🫁', label: 'Deep Lungs', desc: 'Dash stamina drains 40% slower' },
  { id: 'strong-pulse', icon: '💥', label: 'Strong Pulse', desc: 'Pulse stuns last twice as long' },
  { id: 'quick-pulse', icon: '⚡', label: 'Quick Pulse', desc: 'Pulse recharges 40% faster' },
  { id: 'extra-heart', icon: '❤', label: 'Second Heart', desc: '+1 max heart, healed now' },
  { id: 'gem-sense', icon: '◆', label: 'Gem Sense', desc: 'Gems pay +50% score' },
  { id: 'combo-grace', icon: '🔥', label: 'Combo Grace', desc: 'Combo window lasts 7s, not 4.5s' },
  { id: 'moth-bond', icon: '🦋', label: 'Moth Bond', desc: 'Moth gathers from twice as far' },
  { id: 'shrine-patience', icon: '🏺', label: 'Shrine Patience', desc: 'Relic channels 40% faster, +10s more' },
  { id: 'hint-pouch', icon: '🧭', label: 'Hint Pouch', desc: '+2 trail hints every maze' },
  { id: 'time-keeper', icon: '⏱', label: 'Time Keeper', desc: '+15s on every maze clock' },
];
export function upgradeById(id) {
  return UPGRADES.find((u) => u.id === id) || null;
}

// Lore tablets: one short line of the Deep's history per tablet, three
// per maze, forty-five across the fifteen-maze campaign. Reading them
// all is the completionist run; each also pays score.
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
  '“The wisps were sparks from the first lantern. They want their fire back.”',
  '“Dawnspire is not the top. It is where down stops meaning anything.”',
  '“Race your own ghost kindly. It knows every wrong turn you took.”',
  '“A gold medal is just a clock that believed in you early.”',
  '“When the sky turns rose, even the Warden looks up.”',
  '“Gloamspire is the dawn, eclipsed. Bring a brighter promise.”',
  '“The moth that follows your lantern is counting your gems. Let it.”',
  '“A relic shrine pays the patient: stand still, in the dark, and mean it.”',
  '“Chains of small bright deeds outshine one great one. Keep the chain.”',
  '“Tidereach locks its doors twice: once for the key, once for the tide.”',
  '“Stalkers hunt by sight. Break the cone, break the hunt.”',
  '“A patroller\'s round is a promise. Learn it, then break it.”',
  '“When the air folds beside you, pulse first and read later.”',
  '“Thornvault roses open only for keepers who bleed politely.”',
  '“Sandclock pours upward. So does every debt down here.”',
  '“Bottled lightning counts seconds out loud. Do not answer.”',
  '“Crystalhollow walls sing the route back — a semitone flat.”',
  '“Six tools on a keeper\'s belt; the seventh is nerve.”',
  '“Draft your upgrades like you draft your route: for the maze ahead.”',
  '“Frost bells do not stop time. They ask it to wait outside.”',
  '“Phase boots remember every wall they crossed. So do the walls.”',
  '“The deep six worlds were charted by keepers who never came up.”',
  '“Lastlight is not the end of the dark. It is the start of morning.”',
  '“Thirty-six mazes, twelve Wardens, one lantern. Keep it lit.”',
];

// Achievements: twenty-eight named feats, persisted across campaigns. Each
// pays score once and toasts in-game; the panel keeps the count, the
// level-select map shows the medals they were earned beside.
export const ACHIEVEMENTS = [
  { id: 'first-key', label: 'Brass Beginning', desc: 'Find your first brass key' },
  { id: 'waystone', label: 'Fold Walker', desc: 'Ride a waystone portal' },
  { id: 'gate-dash', label: 'Nerve of Runes', desc: 'Dash through a closing rune gate' },
  { id: 'wisp-scatter', label: 'Spark Scatterer', desc: 'Pulse a gloam wisp apart' },
  { id: 'warden-down', label: 'Warden Slayer', desc: 'Pulse a Hollow Warden down' },
  { id: 'gold', label: 'Golden Descent', desc: 'Clear a maze at gold-medal pace' },
  { id: 'untouched', label: 'Unsnuffed', desc: 'Clear a maze without taking a hit' },
  { id: 'cartographer', label: 'True Cartographer', desc: 'Clear with 90% of the map charted' },
  { id: 'lorekeeper', label: 'Lorekeeper', desc: 'Read 10 lore tablets in one campaign' },
  { id: 'gem-hoard', label: 'Gem Hoard', desc: 'Gather 40 gems in one campaign' },
  { id: 'ghost-beater', label: 'Faster Than Memory', desc: 'Beat your own ghost to the EXIT' },
  { id: 'dawn', label: 'Dawn Reached', desc: 'Clear the final maze of Dawnspire' },
  { id: 'combo-keeper', label: 'Chain of Bright Deeds', desc: 'Reach a x4 combo multiplier' },
  { id: 'relic-hunter', label: 'Patient in the Dark', desc: 'Channel a relic shrine to its reward' },
  { id: 'moth-friend', label: 'Mothlight', desc: 'Let your lantern moth gather 5 gems' },
  { id: 'gloam-crown', label: 'Eclipse Crowned', desc: 'Clear the final maze of Gloamspire' },
  { id: 'tool-user', label: 'Keeper\'s Belt', desc: 'Spend your first keeper tool' },
  { id: 'frost-bell', label: 'Silence of Frost', desc: 'Freeze five or more hunters at once' },
  { id: 'phase-walker', label: 'Through the Wall', desc: 'Cross a wall in phase boots' },
  { id: 'drafter', label: 'Drafted Keeper', desc: 'Choose your first boss-gate upgrade' },
  { id: 'full-build', label: 'Full Build', desc: 'Draft six upgrades in one campaign' },
  { id: 'stalker-blind', label: 'Out of Sight', desc: 'Pulse a stalker mid-hunt' },
  { id: 'ambush-turned', label: 'Ambush Turned', desc: 'Stun an ambusher within 2s of its fold' },
  { id: 'patrol-breaker', label: 'Round Breaker', desc: 'Stun a patroller on its round' },
  { id: 'deep-six', label: 'Into the Deep Six', desc: 'Clear a maze past Gloamspire' },
  { id: 'lastlight', label: 'Lastlight Kept', desc: 'Clear the final maze of Lastlight' },
  { id: 'endless-10', label: 'Ten Depths Down', desc: 'Reach endless depth 10' },
  { id: 'hardcore-clear', label: 'No Map, No Mercy', desc: 'Clear a maze in hardcore mode' },
];

export function achievementById(id) {
  return ACHIEVEMENTS.find((a) => a.id === id) || null;
}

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
