// waves.js — wave director, hatch telegraphs,
import { DECK } from './constants.js';
import { waveComp } from './constants.js';
import { spawnEnemy, spawnFromHatch } from './enemies.js';
import { range } from './rng.js';

export function createWaves() {
  return {
    wave: 1,
    spawnQueue: [], // [{type, delay}] pending spawns for the current wave
    spawnT: 0,
    betweenT: 0, // breather between waves
    bannerT: 0,
    bannerText: '',
  };
}

export function startWave(G, n) {
  G.waves.wave = n;
  G.waves.spawnQueue = [];
  const comp = waveComp(n);
  let delay = 0.4;
  for (const [type, count] of comp) {
    for (let i = 0; i < count; i++) {
      G.waves.spawnQueue.push({ type, delay });
      delay += 0.55;
    }
  }
  // Wave 6+ adds +8% spawn cadence per wave
  const cadence = Math.max(0.3, 0.55 * Math.pow(0.92, Math.max(0, n - 5)));
  G.waves.spawnQueue.forEach((s, i) => { s.delay = 0.4 + i * cadence; });
  G.waves.bannerText = `WAVE ${String(n).padStart(2, '0')}`;
  G.waves.bannerT = 1.6;
  G.audio.klaxon();
}

export function updateWaves(G, dt) {
  const wv = G.waves;
  if (wv.bannerT > 0) wv.bannerT -= dt;
  // Hatch door flashes decay (0.75 s open
  for (const k of Object.keys(G.hatchFlash)) {
    G.hatchFlash[k] -= dt;
    if (G.hatchFlash[k] <= 0) delete G.hatchFlash[k];
  }
  if (wv.spawnQueue.length > 0) {
    wv.spawnT += dt;
    while (wv.spawnQueue.length > 0 && wv.spawnQueue[0].delay <= wv.spawnT) {
      const s = wv.spawnQueue.shift();
      spawnFromHatch(G, s.type);
    }
  } else if (G.enemies.length === 0 && G.state === 'play') {
    // Wave cleared: breather, then the next
    wv.betweenT += dt;
    if (wv.betweenT > 1.4) {
      wv.betweenT = 0;
      wv.spawnT = 0;
      startWave(G, wv.wave + 1);
    }
  }
}

// ---- Deterministic ?shot= staging (capture
export function stageShot(G, shot) {
  const p = G.player;
  const s = G.scoring;
  G.enemies = [];
  G.cores = [];
  G.patches = [];
  G.rings = [];
  G.lanes = [];
  G.scars = [];
  G.particles.clear();
  G.wire.pins = [];
  G.wire.locked = false;
  G.wire.chargeT = 0;
  G.wire.surge = null;
  p.invulnT = 0;
  p.dashT = 0;
  p.dashCd = 0;
  p.trail = [];
  G.hatchOpen = [];
  G.hatchFlash = {};
  G.busLit = null; // staged Conduit power-bus energy (Rev 12)
  G.backfeedPeak = false; // staged tether: pin the Backfeed pulse at peak
  G.mortarLock = false; // staged warden: pin the mortar ring fuses (Rev 16)

  if (shot === 'cover') {
    // Wave 03, frame-2 TRIPLE SHEAR (+6,840 at
    s.score = 8010; s.hi = Math.max(s.hi, 28400); s.mult = 6; s.fuseT = 3.0;
    s.bestShear = 3; // run's best chain so far: the TRIPLE SHEAR itself
    p.lives = 3; p.credits = 2; p.x = 806; p.y = 626;
    p.grazeCooldown = 1.2;
    G.particles.spawnPopup(p.x - 20, p.y - 50, 'GRAZE +150', '#4ef2ff');
    G.waves.wave = 3;
    G.wire.pins = [{ x: 350, y: 530 }, { x: 980, y: 435 }];
    G.wire.locked = true;
    G.wire.chargeT = 1.05; // 75% fuse
    G.conduitHot = [0, 0.5]; // right conduit lit (wire pin #2 lands on its pad)
    G.busLit = { conduit: 1, color: 'amber' }; // right bus surging (Rev 12)
    // Two beetles + one cutter on the wire
    for (const [bx, by] of [[570, 497], [728, 473]]) {
      const b = spawnEnemy(G, 'beetle', bx, by);
      b.state = 'active'; b.speed = 0;
    }
    const cut = spawnEnemy(G, 'cutter', 886, 449);
    cut.state = 'active'; cut.lunging = true; cut.speed = 0;
    // Anvil-Ram locking a charge lane
    const ram = spawnEnemy(G, 'ram', 1010, 620);
    ram.state = 'aim'; ram.stateT = 0.85; ram.aimAngle = Math.atan2(700 - 620, 700 - 1010);
    G.lanes.push({ x1: 1010, y1: 620, x2: 700, y2: 700, t: 0.3, dur: 0.85 });
    // Upper deck: 2 beetles + 1 mortar top, 1
    for (const [bx, by] of [[600, 200], [750, 170], [170, 230]]) {
      const b = spawnEnemy(G, 'beetle', bx, by);
      b.state = 'active'; b.speed = 0;
    }
    const cut2 = spawnEnemy(G, 'cutter', 300, 170);
    cut2.state = 'active'; cut2.speed = 0;
    cut2.angle = 1.43; // diving toward the left Anchor Pin (350,530)
    const mortar = spawnEnemy(G, 'mortar', 1050, 200);
    mortar.state = 'active'; mortar.speed = 0; mortar.stateT = 99;
    mortar.lobArc = { x: 950, y: 300 };
    G.rings.push({ x: 950, y: 300, r: 8, maxR: 72, t: 0.3, fuse: 1.1, armed: false });
    G.hatchOpen = [0, 1, 2];
    // Three gold Slag Cores near the player
    G.cores.push(
      { x: 720, y: 620, vx: 0, vy: 0, t: 0, dead: false },
      { x: 860, y: 620, vx: 0, vy: 0, t: 0, dead: false },
      { x: 900, y: 580, vx: 0, vy: 0, t: 0, dead: false },
    );
    // Rev 17: glowing Slag Core + cooling scorch moved rightward out of
    // the bright amber trench into the open dark steel bay (x 290-355),
    // clear of the left Conduit and Pin #1, so both pop on dark steel.
    G.cores.push({ x: 322, y: 610, vx: 0, vy: 0, t: 0, dead: false });
    G.scars.push({ x1: 290, y1: 640, x2: 355, y2: 605, age: 2.0, maxAge: 10 });
    p.grazeT = 0.5; // crisp GRAZE +150 halo
    G.shearPending = true; // capture triggers Space next frame; shear fires on frame 2
    G.freezeAfterShear = true; // freeze the snap frame for the screenshot
    // Dash ribbon: rig dashed down-right off
    p.trail = [
      { x: 824, y: 608, angle: -2.45, ttl: 9 },
      { x: 848, y: 634, angle: -2.45, ttl: 9 },
      { x: 872, y: 660, angle: -2.45, ttl: 9 },
    ];
  } else if (shot === 'tether') {
    // Wave 02, Pin #1 planted; cutter bites at
    s.score = 3400; s.hi = Math.max(s.hi, 28400); s.mult = 3; s.fuseT = 3.3;
    s.bestShear = 2; // run's best chain so far: a DOUBLE SHEAR in Wave 01
    p.lives = 3; p.credits = 2; p.x = 560; p.y = 600;
    G.waves.wave = 2;
    G.wire.pins = [{ x: 340, y: 440 }];
    G.wire.locked = false;
    G.aimTarget = { x: 1020, y: 426 }; // Pin #2 landing spot: right Conduit pad
    // 3 beetles straddling the aim line
    for (const [bx, by] of [[615, 428], [700, 436], [785, 424]]) {
      const b = spawnEnemy(G, 'beetle', bx, by);
      b.state = 'active'; b.speed = 0;
    }
    const cut = spawnEnemy(G, 'cutter', 429, 505);
    cut.state = 'active'; cut.lunging = true; cut.speed = 0;
    G.backfeedPeak = true; // lock the surge orb + chevrons at peak contrast
    G.busLit = { conduit: 1, color: 'cyan' }; // right bus locked on (Rev 12)
    // One beetle emerging from the open top
    const eb = spawnEnemy(G, 'beetle', 640, 135);
    eb.state = 'active'; eb.speed = 0;
    // One beetle emerging from the open
    const eb2 = spawnEnemy(G, 'beetle', 240, 700);
    eb2.state = 'active'; eb2.speed = 0;
    // Rev 14: 2 drones in the empty bays +
    for (const [bx, by] of [[1100, 220], [1100, 660]]) {
      const d = spawnEnemy(G, 'beetle', bx, by);
      d.state = 'active'; d.speed = 0;
      d.angle = Math.atan2(600 - by, 560 - bx);
    }
    G.cores.push({ x: 936, y: 606, vx: 0, vy: 0, t: 0, dead: false }); // Rev 15: 14 px up-left off the scorch scar
    G.scars.push({ x1: 900, y1: 640, x2: 1010, y2: 600, age: 2.0, maxAge: 10 });
    // Hatch doors open: top gate, bottom-left
    G.hatchOpen = [1, 3, 6];
  } else if (shot === 'warden') {
    // Wave 05: x10 OVERLOAD wire behind the
    s.score = 34200; s.hi = Math.max(s.hi, 34200); s.mult = 10; s.fuseT = 4.0;
    s.bestShear = 4; // run's best chain so far: a QUAD SHEAR in Wave 04
    p.lives = 2; p.credits = 2; p.x = 468; p.y = 576;
    G.waves.wave = 5;
    const warden = spawnEnemy(G, 'warden', 860, 380);
    warden.state = 'active'; warden.angle = Math.atan2(576 - 380, 468 - 860);
    warden.hp = 4; // boss at 4/6 HP: the Boss HP bar reads 4/6 filled
    // Two frozen escort beetles flanking the
    for (const [bx, by] of [[650, 185], [1000, 560]]) {
      const b = spawnEnemy(G, 'beetle', bx, by);
      b.state = 'active';
      b.angle = Math.atan2(485 - by, 735 - bx);
      b.speed = 0;
    }
    // KILN-MORTAR upper-left, frozen so it
    const mortar = spawnEnemy(G, 'mortar', 180, 180);
    mortar.state = 'active'; mortar.speed = 0; mortar.stateT = 99;
    mortar.lobArc = { x: 260, y: 300 };
    // Staged shieldA -0.09 puts the wire
    warden.shieldA = -0.09;
    warden.stateT = 99;
    warden.speed = 0;
    // Overload Arc-Wire threaded behind the
    G.wire.pins = [{ x: 652, y: 265 }, { x: 1110, y: 466 }];
    G.wire.locked = true;
    G.wire.chargeT = 1.4; // white-hot OVERLOAD
    G.busLit = { conduit: 1, color: 'amber' }; // right bus surging (Rev 12)
    // Rev 16: two mortar rings pinned live at 0.4/0.2.
    G.mortarLock = true;
    G.rings.push({ x: 260, y: 300, r: 8, maxR: 72, t: 0.7, fuse: 1.1, armed: false });
    G.rings.push({ x: 380, y: 620, r: 8, maxR: 72, t: 0.9, fuse: 1.1, armed: false });
    // Rev 17: freshly dropped gold Slag Core + fading plasma scorch in
    // the quiet mid-left bay between the left Conduit (260,426) and the
    // 0.4 mortar ring (260,300) — clear of both (ring r~49, conduit r=46).
    G.cores.push({ x: 340, y: 375, vx: 0, vy: 0, t: 0, dead: false });
    G.scars.push({ x1: 315, y1: 395, x2: 365, y2: 368, age: 2.0, maxAge: 10 });
    // Rev 7: grazeT staged at 9 — 0.5 decayed
    p.grazeT = 9;
    p.grazeCooldown = 9;
    // Rev 6: callout anchors above-left of
    G.particles.spawnPopup(p.x - 40, p.y - 50, 'GRAZE +300', '#4ef2ff');
    // Staged popup life 2.0 so it is at full
    G.particles.popups[G.particles.popups.length - 1].life = 2.0;
    // Hatch doors open: top-left, left rail,
    G.hatchOpen = [0, 6, 8];
    p.trail = [
      { x: 446, y: 587, angle: -0.46, ttl: 9 },
      { x: 423, y: 598, angle: -0.46, ttl: 9 },
      { x: 401, y: 610, angle: -0.46, ttl: 9 },
    ];
  } else if (shot === 'gameover') {
    // Wave 06, game over card over the exact
    s.score = 48650; s.hi = Math.max(s.hi, 48650); s.mult = 1; s.fuseT = 0;
    s.bestShear = 5; s.peakMult = 12;
    p.lives = 0; p.credits = 0; p.dead = true;
    p.x = 900; p.y = 640;
    G.waves.wave = 6;
    G.deathReason = 'ANVIL-RAM CHARGE';
    const ram = spawnEnemy(G, 'ram', 960, 660);
    ram.state = 'charge'; ram.aimAngle = Math.atan2(640 - 660, 900 - 960);
    ram.angle = ram.aimAngle;
    G.lanes.push({ x1: 960, y1: 660, x2: 700, y2: 620, t: 0.7, dur: 0.85 });
    // Frozen Wave 06 combat around the kill
    for (const [type, ex, ey] of [['beetle', 220, 320], ['cutter', 1100, 300], ['beetle', 300, 690], ['mortar', 1100, 690]]) {
      const e = spawnEnemy(G, type, ex, ey);
      e.state = 'active'; e.speed = 0;
      e.angle = Math.atan2(640 - ey, 900 - ex);
      if (type === 'mortar') e.stateT = 99;
    }
    // One surviving pin + broken tether wire,
    G.wire.pins = [{ x: 700, y: 640 }];
    G.brokenWire = { x1: 700, y1: 640, x2: 587, y2: 705 };
    // Scattered glowing Slag Cores (clear of
    G.cores.push(
      { x: 500, y: 600, vx: 0, vy: 0, t: 0, dead: false },
      { x: 1050, y: 500, vx: 0, vy: 0, t: 0, dead: false },
      { x: 350, y: 450, vx: 0, vy: 0, t: 0, dead: false },
    );
    G.particles.shockwave(p.x, p.y, 90);
    G.state = 'gameover';
  }
  G.t = 0;
}
