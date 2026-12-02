// enemies.js — 5 enemy archetypes, telegraphs, Warden shield-arc math, deathReason tagging.
import { DECK, ENEMIES, HATCH_GATES } from './constants.js';
import { clamp, dist, range } from './rng.js';
import { startBackfeed } from './wire.js';
import { damagePlayer } from './player.js';

let nextId = 1;

export function spawnEnemy(G, type, x, y) {
  const s = ENEMIES[type];
  const e = {
    id: nextId++,
    type,
    x,
    y,
    vx: 0,
    vy: 0,
    r: s.r,
    hp: s.hp,
    speed: s.speed,
    t: 0,
    state: 'enter', // enter (telegraph) -> active -> (ram: aim -> charge) / (mortar: lob)
    stateT: 0.75, // hatch telegraph duration on spawn
    angle: 0,
    lunging: false,
    biteT: 0,
    shieldA: 0, // warden shield arc rotation
    dead: false,
    flash: 0,
  };
  G.enemies.push(e);
  return e;
}

// Perimeter hatch gates: spawn points along the deck rim.
export function hatchPoint(G) {
  const side = Math.floor(G.rng() * 4);
  const m = 30;
  if (side === 0) return { x: range(G.rng, DECK.x + m, DECK.x + DECK.w - m), y: DECK.y + 14 };
  if (side === 1) return { x: range(G.rng, DECK.x + m, DECK.x + DECK.w - m), y: DECK.y + DECK.h - 14 };
  if (side === 2) return { x: DECK.x + 14, y: range(G.rng, DECK.y + m, DECK.y + DECK.h - m) };
  return { x: DECK.x + DECK.w - 14, y: range(G.rng, DECK.y + m, DECK.y + DECK.h - m) };
}

// Spawn through the nearest hatch door and flash it open (0.75 s) so the
// door visibly opens when it spawns an enemy.
export function spawnFromHatch(G, type) {
  const hp = hatchPoint(G);
  const e = spawnEnemy(G, type, hp.x, hp.y);
  let best = -1;
  let bd = Infinity;
  for (let i = 0; i < HATCH_GATES.length; i++) {
    const d = (HATCH_GATES[i].x - hp.x) ** 2 + (HATCH_GATES[i].y - hp.y) ** 2;
    if (d < bd) { bd = d; best = i; }
  }
  if (best >= 0) G.hatchFlash[best] = 0.75;
  return e;
}

export function updateEnemies(G, dt) {
  const p = G.player;
  for (const e of G.enemies) {
    if (e.dead) continue;
    e.t += dt;
    if (e.flash > 0) e.flash -= dt;
    // Dying (sheared): freeze for 0.12 s so the slice reads, then remove.
    if (e.dying) {
      e.dieT += dt;
      if (e.dieT > 0.12) e.dead = true;
      continue;
    }
    if (e.state === 'enter') {
      e.stateT -= dt;
      if (e.stateT <= 0) e.state = 'active';
      continue;
    }
    const d = dist(e.x, e.y, p.x, p.y);
    const angToPlayer = Math.atan2(p.y - e.y, p.x - e.x);

    if (e.type === 'beetle') {
      // Chaser: steers toward the rig.
      e.angle = angToPlayer;
      e.vx = Math.cos(e.angle) * e.speed;
      e.vy = Math.sin(e.angle) * e.speed;
      e.x += e.vx * dt;
      e.y += e.vy * dt;
    } else if (e.type === 'cutter') {
      // Wire-Biter: lunges at the rig; near a locked Arc-Wire it bites and surges.
      e.angle = angToPlayer;
      const sp = e.lunging ? e.speed * 1.9 : e.speed;
      e.vx = Math.cos(e.angle) * sp;
      e.vy = Math.sin(e.angle) * sp;
      e.x += e.vx * dt;
      e.y += e.vy * dt;
      e.lunging = d < 170;
      if (G.wire.locked && d < 130 && !G.wire.surge) {
        e.biteT += dt;
        if (e.biteT > 0.45) {
          startBackfeed(G, e);
          e.biteT = 0;
        }
      } else {
        e.biteT = 0;
      }
    } else if (e.type === 'ram') {
      // Telegraphed Charger: locks a 36 px Charge Lane for 0.85 s, then rockets.
      if (e.state === 'active') {
        e.state = 'aim';
        e.stateT = 0.85;
        e.aimAngle = angToPlayer;
        G.lanes.push({ x1: e.x, y1: e.y, x2: e.x + Math.cos(e.aimAngle) * 900, y2: e.y + Math.sin(e.aimAngle) * 900, t: 0, dur: 0.85 });
        G.audio.telegraph();
      } else if (e.state === 'aim') {
        e.stateT -= dt;
        e.angle = e.aimAngle;
        if (e.stateT <= 0) {
          e.state = 'charge';
          e.vx = Math.cos(e.aimAngle) * e.speed;
          e.vy = Math.sin(e.aimAngle) * e.speed;
          G.audio.ram();
        }
      } else if (e.state === 'charge') {
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        if (e.x < DECK.x + e.r || e.x > DECK.x + DECK.w - e.r || e.y < DECK.y + e.r || e.y > DECK.y + DECK.h - e.r) {
          e.state = 'active';
          e.x = clamp(e.x, DECK.x + e.r, DECK.x + DECK.w - e.r);
          e.y = clamp(e.y, DECK.y + e.r, DECK.y + DECK.h - e.r);
        }
      }
    } else if (e.type === 'mortar') {
      // Area Denier: drifts slowly, lobs shells onto expanding Hazard Rings.
      e.angle = angToPlayer;
      e.x += Math.cos(e.angle) * e.speed * dt;
      e.y += Math.sin(e.angle) * e.speed * dt;
      e.stateT -= dt;
      if (e.stateT <= 0) {
        e.stateT = range(G.rng, 2.2, 3.0);
        const tx = clamp(p.x + range(G.rng, -90, 90), DECK.x + 40, DECK.x + DECK.w - 40);
        const ty = clamp(p.y + range(G.rng, -90, 90), DECK.y + 40, DECK.y + DECK.h - 40);
        G.rings.push({ x: tx, y: ty, r: 8, maxR: 72, t: 0, fuse: 1.1, armed: false });
        G.audio.lob();
      }
    } else if (e.type === 'warden') {
      // Wave Captain: slow advance, rotating titanium shield arcs, amber rear core.
      e.angle = angToPlayer;
      e.shieldA += dt * 0.9;
      e.x += Math.cos(e.angle) * e.speed * dt;
      e.y += Math.sin(e.angle) * e.speed * dt;
      e.stateT -= dt;
      if (e.stateT <= 0) {
        e.stateT = range(G.rng, 2.6, 3.4);
        // Warden spawns a pair of beetles as escorts.
        spawnFromHatch(G, 'beetle');
      }
    }
    e.x = clamp(e.x, DECK.x + e.r * 0.5, DECK.x + DECK.w - e.r * 0.5);
    e.y = clamp(e.y, DECK.y + e.r * 0.5, DECK.y + DECK.h - e.r * 0.5);

    // Contact with the rig hurts (unless dashing/invulnerable).
    if (!p.dead && p.invulnT <= 0 && p.dashT <= 0 && d < e.r + p.r - 2) {
      damagePlayer(G, enemyDeathName(e.type));
      // Knock the enemy back so it does not chain-hit during recovery.
      e.x -= Math.cos(angToPlayer) * 30;
      e.y -= Math.sin(angToPlayer) * 30;
    }
  }
  G.enemies = G.enemies.filter((e) => !e.dead);
}

export function enemyDeathName(type) {
  if (type === 'beetle') return 'SLAG-BEETLE IMPACT';
  if (type === 'cutter') return 'VOLT-CUTTER BITE';
  if (type === 'ram') return 'ANVIL-RAM CHARGE';
  if (type === 'mortar') return 'KILN-MORTAR SHELL';
  if (type === 'warden') return 'FURNACE WARDEN CRUSH';
  return 'FOUNDRY HAZARD';
}

// Hazard rings expand to 72 px over 1.1 s, then leave a 2.5 s molten slag patch.
export function updateHazards(G, dt) {
  for (const r of G.rings) {
    r.t += dt;
    // Clamp so staged negative t (rings re-timed for capture latency)
    // never yields a negative radius (canvas arc would throw).
    r.r = Math.max(2, 8 + (r.maxR - 8) * Math.min(1, r.t / r.fuse));
    if (r.t >= r.fuse && !r.armed) {
      r.armed = true;
      G.patches.push({ x: r.x, y: r.y, r: r.maxR, t: 0, dur: 2.5 });
      G.particles.sparks(r.x, r.y, 12, '#ff3b4e');
      G.audio.thud();
    }
  }
  G.rings = G.rings.filter((r) => r.t < r.fuse + 0.15);
  for (const patch of G.patches) {
    patch.t += dt;
    const p = G.player;
    if (!p.dead && p.invulnT <= 0 && p.dashT <= 0 && dist(p.x, p.y, patch.x, patch.y) < patch.r) {
      damagePlayer(G, 'MOLTEN SLAG');
    }
  }
  G.patches = G.patches.filter((pt) => pt.t < pt.dur);
  for (const lane of G.lanes) lane.t += dt;
  G.lanes = G.lanes.filter((l) => l.t < l.dur + 0.1);
}
