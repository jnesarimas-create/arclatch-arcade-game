// scoring.js — Voltage Multiplier, Graze rewards, Multi-Shear chains, Slag Cores, HI.
import { COMBO_FUSE_MAX, CORE_MAGNET, ENEMIES } from './constants.js';
import { clamp, dist } from './rng.js';

export function createScoring() {
  let hi = 0;
  try {
    hi = Number(localStorage.getItem('arclatch-hi') || 0) || 0;
  } catch {
    hi = 0;
  }
  return {
    score: 0,
    hi,
    mult: 1,
    wireTier: 1, // floor from the locked Arc-Wire (length + charge); grazes stack above it
    fuseT: 0, // Combo Fuse bar, 0..COMBO_FUSE_MAX seconds remaining
    bestShear: 0,
    peakMult: 1,
    grazeCount: 0,
    coresCollected: 0,
  };
}

export function saveHi(scoring) {
  try {
    if (scoring.score > scoring.hi) {
      scoring.hi = scoring.score;
      localStorage.setItem('arclatch-hi', String(scoring.hi));
    }
  } catch {
    // localStorage unavailable (headless/file): HI stays in memory.
  }
}

// Award points for a kill, applying the current multiplier.
export function awardKill(scoring, type, mult) {
  const base = ENEMIES[type].score;
  const pts = base * mult;
  scoring.score += pts;
  return pts;
}

// Graze: close call without damage. +150, +1 multiplier, fuse reset.
export function awardGraze(scoring) {
  scoring.score += 150;
  scoring.mult = clamp(scoring.mult + 1, 1, 12);
  scoring.peakMult = Math.max(scoring.peakMult, scoring.mult);
  scoring.fuseT = COMBO_FUSE_MAX;
  scoring.grazeCount += 1;
  return 150;
}

// Multi-shear payout: slicing N>=2 in one snap multiplies that snap's score by N.
export function shearPayout(scoring, kills) {
  const n = kills.length;
  if (n === 0) return { total: 0, label: '' };
  let total = 0;
  for (const k of kills) total += ENEMIES[k.type].score * scoring.mult;
  if (n >= 2) total *= n;
  scoring.score += total;
  if (n > scoring.bestShear) scoring.bestShear = n;
  const label = n >= 5 ? 'MEGA SHEAR' : n === 4 ? 'QUAD SHEAR' : n === 3 ? 'TRIPLE SHEAR' : n === 2 ? 'DOUBLE SHEAR' : '';
  return { total, label };
}

// Combo Fuse decay; when it empties the multiplier falls back to the
// locked wire's tier (x1 with no wire), NOT to x1 unconditionally — a graze
// bonus above the wire tier is what the fuse protects.
export function tickFuse(scoring, dt) {
  if (scoring.fuseT > 0) {
    scoring.fuseT -= dt;
    if (scoring.fuseT <= 0) {
      scoring.fuseT = 0;
      scoring.mult = scoring.wireTier;
    }
  }
}

// Slag Cores: magnet-pull within 120 px, +250 each on pickup.
export function updateCores(G, dt) {
  for (const c of G.cores) {
    const d = dist(c.x, c.y, G.player.x, G.player.y);
    if (d < CORE_MAGNET && d > 1) {
      const pull = 520 * (1 - d / CORE_MAGNET) + 120;
      c.vx += ((G.player.x - c.x) / d) * pull * dt;
      c.vy += ((G.player.y - c.y) / d) * pull * dt;
    }
    c.vx *= 0.92;
    c.vy *= 0.92;
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    c.t += dt;
    if (d < G.player.r + 12) {
      c.dead = true;
      G.scoring.score += 250;
      G.scoring.coresCollected += 1;
      G.particles.spawnPopup(c.x, c.y - 18, '+250', '#ffd23e');
      G.audio.blip(880, 0.06, 'sine', 0.12);
    }
  }
  G.cores = G.cores.filter((c) => !c.dead);
}

export function formatScore(n) {
  // Zero-padded 6-digit score with a comma separator (014,850) so the HUD
  // reads like the popups and the Game Over card (Rev 5 fix — Rev 4 showed
  // bare 014850 / 034200).
  const s = String(Math.floor(n)).padStart(6, '0');
  return s.length > 3 ? s.slice(0, s.length - 3) + ',' + s.slice(-3) : s;
}
