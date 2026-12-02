// player.js — LATCH-01 movement, fuse-dash invulnerability, graze halo, lives/credits.
import { DASH_CD, DASH_DIST, DECK, GRAZE_HALO, PAL, PLAYER_R, PLAYER_SPEED } from './constants.js';
import { clamp, dist } from './rng.js';
import { moveVector, pressed } from './input.js';
import { awardGraze } from './scoring.js';

export function createPlayer() {
  return {
    x: DECK.x + DECK.w / 2,
    y: DECK.y + DECK.h / 2 + 120,
    vx: 0,
    vy: 0,
    r: PLAYER_R,
    angle: -Math.PI / 2,
    dashT: 0, // remaining dash travel time
    dashCd: 0, // fuse-dash cooldown
    dashDx: 0,
    dashDy: 0,
    invulnT: 0,
    lives: 3,
    credits: 2,
    grazeT: 0, // graze halo flash timer
    grazeCooldown: 0, // per-enemy graze re-arm
    trail: [], // dash afterimage ribbon: [{x, y, angle, ttl}], newest first
    dead: false,
  };
}

export function updatePlayer(G, dt) {
  const p = G.player;
  const input = G.input;
  if (p.dashCd > 0) p.dashCd -= dt;
  if (p.invulnT > 0) p.invulnT -= dt;
  if (p.grazeT > 0) p.grazeT -= dt;
  if (p.grazeCooldown > 0) p.grazeCooldown -= dt;

  // Fuse Dash: Shift, 110 px invulnerable sidestep along current move dir (or aim).
  if (pressed(input, 'ShiftLeft', 'ShiftRight') && p.dashCd <= 0 && p.dashT <= 0) {
    const mv = moveVector(input);
    let dx = mv.x;
    let dy = mv.y;
    if (dx === 0 && dy === 0) {
      dx = Math.cos(p.angle);
      dy = Math.sin(p.angle);
    }
    p.dashDx = dx;
    p.dashDy = dy;
    p.dashT = 0.16;
    p.dashCd = DASH_CD;
    p.invulnT = Math.max(p.invulnT, 0.22);
    G.audio.whoosh();
  }

  if (p.dashT > 0) {
    p.dashT -= dt;
    const sp = DASH_DIST / 0.16;
    p.x += p.dashDx * sp * dt;
    p.y += p.dashDy * sp * dt;
    // Record the dash path for the cobalt afterimage ribbon (3 steps).
    p.trail.unshift({ x: p.x, y: p.y, angle: p.angle, ttl: 0.3 });
    if (p.trail.length > 3) p.trail.pop();
  } else {
    // Same-frame response: velocity tracks the input vector immediately.
    const mv = moveVector(input);
    p.vx = mv.x * PLAYER_SPEED;
    p.vy = mv.y * PLAYER_SPEED;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }
  p.x = clamp(p.x, DECK.x + p.r, DECK.x + DECK.w - p.r);
  p.y = clamp(p.y, DECK.y + p.r, DECK.y + DECK.h - p.r);
  // Face the mouse (aim direction) so the rig reads as aiming the pins.
  p.angle = Math.atan2(input.mouseY - p.y, input.mouseX - p.x);
  // Dash trail fades (staged entries carry ttl 9, so they survive the
  // capture settle and hold for the screenshot).
  for (const tr of p.trail) tr.ttl -= dt;
  p.trail = p.trail.filter((tr) => tr.ttl > 0);

  // Graze: passing within the 46 px halo of a live threat without damage.
  // Charge lanes are telegraphed threats, NOT graze sources: a ram aims its
  // 900 px lane at the player, so its midpoint sits on the player and would
  // fire a false graze every time.
  if (p.invulnT <= 0 && p.grazeCooldown <= 0) {
    let grazed = false;
    for (const e of G.enemies) {
      if (e.dead) continue;
      if (dist(p.x, p.y, e.x, e.y) < GRAZE_HALO + e.r) {
        grazed = true;
        break;
      }
    }
    if (grazed) {
      awardGraze(G.scoring);
      p.grazeT = 0.5;
      p.grazeCooldown = 1.2;
      G.particles.spawnPopup(p.x, p.y - 30, 'GRAZE +150', '#4ef2ff');
      G.audio.blip(1320, 0.05, 'triangle', 0.1);
    }
  }
}

// Lose a life: 1.2 s recovery invulnerability, 140 px shockwave clears threats,
// Voltage Multiplier drops to x1. Returns true when the run ends.
export function damagePlayer(G, reason) {
  const p = G.player;
  if (p.invulnT > 0 || p.dead) return false;
  p.lives -= 1;
  p.invulnT = 1.2;
  // Losing a life drops the multiplier to x1 and clears the wire, so the
  // tier floor does not bounce it straight back up on the next frame.
  G.scoring.mult = 1;
  G.scoring.wireTier = 1;
  G.scoring.fuseT = 0;
  G.wire.pins = [];
  G.wire.locked = false;
  G.wire.chargeT = 0;
  G.wire.surge = null;
  G.particles.shockwave(p.x, p.y, 140);
  G.audio.klaxon();
  // Clear immediate projectiles/rings in the shockwave.
  G.rings = G.rings.filter((r) => dist(r.x, r.y, p.x, p.y) > 140);
  if (p.lives <= 0) {
    p.dead = true;
    G.deathReason = reason;
    G.state = 'gameover';
    return true;
  }
  return false;
}
