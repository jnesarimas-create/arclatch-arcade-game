// wire.js — Brass Anchor Pins, live tension wire, voltage charge, Backfeed Surge, Snap Shear.
import { CHARGE_MAX, CONDUITS, CONDUIT_BOOST, CONDUIT_R, ENEMIES, PIN_MAX, SHEAR_HALF, SURGE_SPEED, WIRE_MAX, WIRE_MIN } from './constants.js';
import { clamp, dist, distToSegment } from './rng.js';
import { voltageTier } from './constants.js';
import { shearPayout } from './scoring.js';

export function createWire() {
  return {
    pins: [], // [{x, y}] max 2
    chargeT: 0, // 0..CHARGE_MAX while the Arc-Wire is locked
    locked: false,
    surge: null, // {t: 0..1 along wire, from cutter toward player} or null
    surgeFrom: null, // enemy that started the surge
    aimX: 0,
    aimY: 0,
  };
}

export function wireLength(wire) {
  if (wire.pins.length < 2) return 0;
  return dist(wire.pins[0].x, wire.pins[0].y, wire.pins[1].x, wire.pins[1].y);
}

// Plant a pin at the mouse aim point (left-click). A 3rd pin recycles the oldest.
export function plantPin(G) {
  const wire = G.wire;
  const x = clamp(G.input.mouseX, 40, 1240);
  const y = clamp(G.input.mouseY, 92, 760);
  if (wire.pins.length >= PIN_MAX) wire.pins.shift();
  wire.pins.push({ x, y });
  wire.chargeT = 0;
  wire.locked = wire.pins.length === 2;
  G.audio.clank();
  G.particles.sparks(x, y, 10, '#d89b2b');
}

// Charge the locked Arc-Wire; the wire's tier is a FLOOR for the multiplier,
// never an overwrite: grazes stack above the tier and the Combo Fuse protects
// that bonus until it empties (tickFuse drops the mult back to the tier).
export function tickWire(G, dt) {
  const wire = G.wire;
  if (wire.locked) {
    // Overcharge Conduit: stretching the Arc-Wire across a conduit ring
    // boosts charge rate +35% and arcs secondary sparks off the pad.
    let rate = 1;
    const [a, b] = wire.pins;
    for (let i = 0; i < CONDUITS.length; i++) {
      if (distToSegment(CONDUITS[i].x, CONDUITS[i].y, a.x, a.y, b.x, b.y) < CONDUIT_R + 12) {
        rate = CONDUIT_BOOST;
        G.conduitHot[i] = 0.5;
      }
    }
    wire.chargeT = Math.min(CHARGE_MAX, wire.chargeT + dt * rate);
    const tier = voltageTier(wireLength(wire), wire.chargeT);
    G.scoring.wireTier = tier;
    if (tier > G.scoring.mult) {
      G.scoring.mult = tier;
      G.scoring.peakMult = Math.max(G.scoring.peakMult, tier);
      if (tier >= 10) G.scoring.fuseT = 4.0;
    }
  } else {
    wire.chargeT = 0;
    G.scoring.wireTier = 1;
  }
  // Conduit arc glow decays.
  if (G.conduitHot) {
    for (let i = 0; i < G.conduitHot.length; i++) {
      if (G.conduitHot[i] > 0) G.conduitHot[i] -= dt;
    }
  }
  // Backfeed Surge travels along the wire toward the player at 420 px/s.
  if (wire.surge) {
    const len = wireLength(wire);
    wire.surge.t += (SURGE_SPEED * dt) / Math.max(1, len);
    if (wire.surge.t >= 1) {
      // Surge reached the rig: the cutter's bite lands unless the player snapped.
      wire.surge = null;
      G.playerDamage('BACKFEED SURGE');
    }
  }
}

// Snap the Arc-Wire into a 54 px Plasma Shear Corridor. Kills every enemy whose
// centre lies within 27 px of the wire segment (Warden: only through the rear core).
export function detonateArcWire(G) {
  const wire = G.wire;
  if (!wire.locked || wire.pins.length < 2) return null;
  const [a, b] = wire.pins;
  const kills = [];
  for (const e of G.enemies) {
    if (e.dead) continue;
    const d = distToSegment(e.x, e.y, a.x, a.y, b.x, b.y);
    if (d > SHEAR_HALF + e.r * 0.4) continue;
    if (e.type === 'warden') {
      // Warden shields block the shear except through the exposed rear core.
      if (!wardenCoreExposed(G, e, a, b)) continue;
      e.hp -= 1;
      G.particles.sparks(e.x, e.y, 14, '#ffb02e');
      if (e.hp > 0) continue; // shielded hit: damage but no kill yet
    }
    // Dying, not instantly gone: the enemy renders white-flashed for 0.12 s so
    // the capture catches it mid-slice inside the shear corridor.
    e.dying = true;
    e.dieT = 0;
    kills.push(e);
    // Spread the 18 gold sparks along the gash (Rev 12): all 18 at the
    // exact centre pile into a gold fleck in the frozen capture.
    const bl = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const ax = (b.x - a.x) / bl, ay = (b.y - a.y) / bl;
    for (let i = 0; i < 18; i++) {
      const off = (G.rng() < 0.5 ? -1 : 1) * (10 + G.rng() * (e.r + 20));
      G.particles.sparks(e.x + ax * off, e.y + ay * off, 1, '#ffd166');
    }
  }
  // Per-kill points callout only for a lone kill: a multi-shear already
  // shows its total (TRIPLE SHEAR +6,840), and per-kill labels would
  // overlap the GRAZE callout in the cover shot.
  if (kills.length === 1) {
    const k = kills[0];
    G.particles.spawnPopup(k.x, k.y - 20, `+${ENEMIES[k.type].score * G.scoring.mult}`, '#ffd23e');
  }
  // A cutter killed mid-lunge is a COUNTER-SHEAR (+400).
  const counter = kills.some((k) => k.type === 'cutter' && k.lunging);
  const payout = shearPayout(G.scoring, kills);
  if (counter) {
    G.scoring.score += 400;
    G.particles.spawnPopup(G.player.x, G.player.y - 46, 'COUNTER-SHEAR +400', '#e5ff3b');
  }
  // Slag Cores spawn from multi-shear kills.
  for (const k of kills) {
    if (kills.length >= 2) {
      G.cores.push({ x: k.x, y: k.y, vx: (G.rng() - 0.5) * 120, vy: (G.rng() - 0.5) * 120, t: 0, dead: false });
    }
  }
  // Shear FX: 45 ms hitstop + ribbon + shake. The ribbon lasts 0.25 s so
  // the capture (a few frames after the snap) still catches it bright.
  // pins: the two detonation endpoints — the renderer draws chunky glowing
  // Brass Anchor Pins there (Rev 5 fix — Rev 4 cleared wire.pins on
  // detonation, so the frozen cover had no pins at the beam ends).
  G.shearFx = { t: 0.25, x1: a.x, y1: a.y, x2: b.x, y2: b.y, pins: [{ x: a.x, y: a.y }, { x: b.x, y: b.y }] };
  // Leave a cooling plasma scorch scar along the sheared wire.
  G.scars.push({ x1: a.x, y1: a.y, x2: b.x, y2: b.y, age: 0, maxAge: 10 });
  G.hitstopT = 0.045;
  G.particles.shake(0.18, 5);
  G.audio.snap();
  // Clear the surge: snapping first beats the bite.
  wire.surge = null;
  wire.pins = [];
  wire.locked = false;
  wire.chargeT = 0;
  if (kills.length >= 2) {
    // Float the callout cleanly ABOVE the beam in open dark space (Rev 5
    // fix — Rev 4 spawned it at the wire midpoint, on the beam): offset it
    // 88 px along the up-pointing normal of the wire (Rev 7 — 56 px left
    // the digits sitting on the middle enemy's VFX) and clamp it clear of
    // the HUD bar. Warm gold glow behind the text so it lifts off the
    // detonation plumes.
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    let nx = -dy / len;
    let ny = dx / len;
    if (ny > 0) { nx = -nx; ny = -ny; }
    const midX = (a.x + b.x) / 2 + nx * 88;
    const midY = Math.max(90, (a.y + b.y) / 2 + ny * 88);
    G.particles.spawnPopup(midX, midY, `${payout.label} +${payout.total.toLocaleString('en-US')}`, '#ffd23e', '#ffb02e');
  }
  return { kills, payout, counter };
}

// Warden rear core: exposed when the shear segment crosses the rear 100° arc
// (opposite the Warden's facing), i.e. the wire passes behind the shield arcs.
export function wardenCoreExposed(G, warden, a, b) {
  const rearAngle = warden.angle + Math.PI;
  // Sample points along the wire; the core counts as hit if any sample lands in
  // the rear cone within the Warden's radius.
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    const x = a.x + (b.x - a.x) * t;
    const y = a.y + (b.y - a.y) * t;
    const d = dist(x, y, warden.x, warden.y);
    if (d > warden.r + 6) continue;
    let ang = Math.atan2(y - warden.y, x - warden.x) - rearAngle;
    while (ang > Math.PI) ang -= Math.PI * 2;
    while (ang < -Math.PI) ang += Math.PI * 2;
    if (Math.abs(ang) < 0.9) return true;
  }
  return false;
}

// A VOLT-CUTTER bites the wire: starts a Backfeed Surge from the bite point.
export function startBackfeed(G, cutter) {
  const wire = G.wire;
  if (!wire.locked || wire.surge) return;
  wire.surge = { t: 0 };
  wire.surgeFrom = cutter;
  G.audio.surge();
}
