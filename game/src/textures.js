// textures.js — procedural offscreen foundry deck, baked once (seeded PRNG).
import { CONDUIT_R, CONDUITS, DECK, GRATE_XS, HATCH_GATES, PAL } from './constants.js';
import { mulberry32, range } from './rng.js';

const TEX_SEED = 20261202;

function shade(hex, amt) {
  // amt > 0 lightens, < 0 darkens; returns an rgb() string.
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, Math.max(0, (n >> 16) + amt));
  const g = Math.min(255, Math.max(0, ((n >> 8) & 0xff) + amt));
  const b = Math.min(255, Math.max(0, (n & 0xff) + amt));
  return `rgb(${r},${g},${b})`;
}

export function buildDeckTexture() {
  const rng = mulberry32(TEX_SEED);
  const cv = document.createElement('canvas');
  cv.width = 1280;
  cv.height = 800;
  const c = cv.getContext('2d');

  // Base floor.
  c.fillStyle = PAL.floor;
  c.fillRect(0, 0, 1280, 800);

  // Machined seam plates: 6 x 4 plates with per-plate brightness jitter and
  // a diagonal brushed gradient so no two plates read as the same flat fill.
  const plateW = 200;
  const plateH = 167;
  for (let gx = 0; gx < 6; gx++) {
    for (let gy = 0; gy < 4; gy++) {
      const x = DECK.x + gx * plateW;
      const y = DECK.y + gy * plateH;
      const jitter = Math.floor(range(rng, -5, 6));
      const base = (gx + gy) % 2 === 0 ? shade(PAL.floorAlt, jitter) : shade(PAL.floor, jitter);
      c.fillStyle = base;
      c.fillRect(x, y, plateW, plateH);
      // Brushed diagonal sheen, alternating direction per plate.
      const grad = c.createLinearGradient(x, y, x + plateW, y + plateH);
      if ((gx + gy) % 2 === 0) {
        grad.addColorStop(0, 'rgba(255,255,255,0.03)');
        grad.addColorStop(0.5, 'rgba(255,255,255,0.005)');
        grad.addColorStop(1, 'rgba(0,0,0,0.04)');
      } else {
        grad.addColorStop(0, 'rgba(0,0,0,0.04)');
        grad.addColorStop(0.5, 'rgba(255,255,255,0.005)');
        grad.addColorStop(1, 'rgba(255,255,255,0.03)');
      }
      c.fillStyle = grad;
      c.fillRect(x, y, plateW, plateH);
    }
  }

  // Brushed steel grain: short horizontal strokes in slightly
  // lighter/darker steel, brass and rust, plus a few vertical scratches.
  // Rev 4: alpha cut ~45% (0.006–0.019) so the floor reads cleanly and the
  // foreground combat carries the PNG entropy, not the deck noise.
  for (let i = 0; i < 500; i++) {
    const x = range(rng, DECK.x, DECK.x + DECK.w);
    const y = range(rng, DECK.y, DECK.y + DECK.h);
    const len = range(rng, 8, 48);
    const roll = rng();
    c.globalAlpha = range(rng, 0.006, 0.019);
    if (roll < 0.55) c.strokeStyle = '#c8d2e0';
    else if (roll < 0.85) c.strokeStyle = '#05070c';
    else if (roll < 0.95) c.strokeStyle = '#d89b2b';
    else c.strokeStyle = '#8a4a22';
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + len, y);
    c.stroke();
  }
  for (let i = 0; i < 100; i++) {
    const x = range(rng, DECK.x, DECK.x + DECK.w);
    const y = range(rng, DECK.y, DECK.y + DECK.h);
    const len = range(rng, 6, 30);
    c.globalAlpha = range(rng, 0.006, 0.014);
    c.strokeStyle = rng() < 0.5 ? '#c8d2e0' : '#05070c';
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x, y + len);
    c.stroke();
  }
  // Rust / oil speckles for colour entropy.
  for (let i = 0; i < 100; i++) {
    const x = range(rng, DECK.x, DECK.x + DECK.w);
    const y = range(rng, DECK.y, DECK.y + DECK.h);
    c.globalAlpha = range(rng, 0.025, 0.06);
    c.fillStyle = rng() < 0.5 ? '#7a4a22' : '#4a3a1a';
    c.beginPath();
    c.arc(x, y, range(rng, 1, 2.4), 0, Math.PI * 2);
    c.fill();
  }
  c.globalAlpha = 1;

  // Seam lines with a 1 px bevel highlight (machined edge).
  c.strokeStyle = PAL.seam;
  c.lineWidth = 2;
  for (let gx = 1; gx < 6; gx++) {
    c.beginPath();
    c.moveTo(DECK.x + gx * plateW, DECK.y);
    c.lineTo(DECK.x + gx * plateW, DECK.y + DECK.h);
    c.stroke();
  }
  for (let gy = 1; gy < 4; gy++) {
    c.beginPath();
    c.moveTo(DECK.x, DECK.y + gy * plateH);
    c.lineTo(DECK.x + DECK.w, DECK.y + gy * plateH);
    c.stroke();
  }
  c.strokeStyle = 'rgba(200,210,224,0.14)';
  c.lineWidth = 1;
  for (let gx = 1; gx < 6; gx++) {
    c.beginPath();
    c.moveTo(DECK.x + gx * plateW + 2, DECK.y);
    c.lineTo(DECK.x + gx * plateW + 2, DECK.y + DECK.h);
    c.stroke();
  }
  for (let gy = 1; gy < 4; gy++) {
    c.beginPath();
    c.moveTo(DECK.x, DECK.y + gy * plateH + 2);
    c.lineTo(DECK.x + DECK.w, DECK.y + gy * plateH + 2);
    c.stroke();
  }

  // Bolt rivets at plate corners: dark ring, steel mid, specular dot.
  for (let gx = 0; gx <= 6; gx++) {
    for (let gy = 0; gy <= 4; gy++) {
      const x = DECK.x + gx * plateW;
      const y = DECK.y + gy * plateH;
      c.fillStyle = '#0b0e14';
      c.beginPath();
      c.arc(x, y, 4.5, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#3a4358';
      c.beginPath();
      c.arc(x, y, 3, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#c8d2e0';
      c.beginPath();
      c.arc(x - 1, y - 1, 1, 0, Math.PI * 2);
      c.fill();
    }
  }

  // Recessed furnace floor grates: baked recess + slot shadows only; glowing bars are per-frame (drawVents).
  for (const gx of GRATE_XS) {
    for (const gy of [DECK.y + 16, DECK.y + DECK.h - 16]) {
      c.fillStyle = '#0a0e16';
      c.beginPath();
      c.roundRect(gx - 48, gy - 8, 96, 16, 4);
      c.fill();
      c.fillStyle = '#05070a';
      for (let i = 0; i < 4; i++) {
        c.fillRect(gx - 38 + i * 20, gy - 4, 12, 8);
      }
    }
  }

  // Perimeter safety-stripe rails: each wall gets its own straight striped band.
  const stripe = 14;
  c.save();
  c.beginPath();
  c.rect(DECK.x - 16, DECK.y - 16, DECK.w + 32, DECK.h + 32);
  c.rect(DECK.x, DECK.y, DECK.w, DECK.h);
  c.clip('evenodd');
  // Top + bottom bands: vertical brass bars, 14 px on / 14 px off.
  for (let x = DECK.x - 40; x < DECK.x + DECK.w + 40; x += stripe * 2) {
    c.fillStyle = PAL.railBrass;
    c.fillRect(x, DECK.y - 16, stripe, 16);
    c.fillRect(x, DECK.y + DECK.h, stripe, 16);
  }
  // Left + right bands: horizontal brass bars, 14 px on / 14 px off
  // (between the top and bottom bands so the corners stay clean).
  for (let y = DECK.y; y < DECK.y + DECK.h; y += stripe * 2) {
    c.fillStyle = PAL.railBrass;
    c.fillRect(DECK.x - 16, y, 16, stripe);
    c.fillRect(DECK.x + DECK.w, y, 16, stripe);
  }
  c.restore();
  c.strokeStyle = PAL.railDark;
  c.lineWidth = 4;
  c.strokeRect(DECK.x - 16, DECK.y - 16, DECK.w + 32, DECK.h + 32);
  // Chamfer highlight on the rail's outer top edge, shadow on its bottom edge.
  c.strokeStyle = 'rgba(255,220,140,0.55)';
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(DECK.x - 16, DECK.y - 16);
  c.lineTo(DECK.x + DECK.w + 16, DECK.y - 16);
  c.stroke();
  c.strokeStyle = 'rgba(0,0,0,0.5)';
  c.beginPath();
  c.moveTo(DECK.x - 16, DECK.y + DECK.h + 16);
  c.lineTo(DECK.x + DECK.w + 16, DECK.y + DECK.h + 16);
  c.stroke();

  // Corner arc pylons: quarter-circle plates with a glowing amber lamp.
  const corners = [
    [DECK.x - 16, DECK.y - 16, 0],
    [DECK.x + DECK.w + 16, DECK.y - 16, Math.PI / 2],
    [DECK.x + DECK.w + 16, DECK.y + DECK.h + 16, Math.PI],
    [DECK.x - 16, DECK.y + DECK.h + 16, -Math.PI / 2],
  ];
  for (const [cx, cy, a0] of corners) {
    c.save();
    c.beginPath();
    c.moveTo(cx, cy);
    c.arc(cx, cy, 30, a0, a0 + Math.PI / 2);
    c.closePath();
    c.fillStyle = '#232938';
    c.fill();
    c.strokeStyle = PAL.railBrass;
    c.lineWidth = 2;
    c.stroke();
    c.restore();
    const lx = cx + Math.cos(a0 + Math.PI / 4) * 18;
    const ly = cy + Math.sin(a0 + Math.PI / 4) * 18;
    c.save();
    c.shadowColor = '#ffb02e';
    c.shadowBlur = 12;
    c.fillStyle = '#ffb02e';
    c.beginPath();
    c.arc(lx, ly, 4, 0, Math.PI * 2);
    c.fill();
    c.restore();
    c.fillStyle = '#fff3c4';
    c.beginPath();
    c.arc(lx - 1, ly - 1, 1.5, 0, Math.PI * 2);
    c.fill();
  }

  // Perimeter spawn hatch doors: baked recess + frame + unlit strobe slots; shutters are dynamic.
  for (const g of HATCH_GATES) {
    const w = g.o === 'h' ? 56 : 16;
    const h = g.o === 'h' ? 16 : 56;
    c.fillStyle = '#070a10';
    c.beginPath();
    c.roundRect(g.x - w / 2, g.y - h / 2, w, h, 3);
    c.fill();
    c.strokeStyle = '#3a4358';
    c.lineWidth = 1.5;
    c.stroke();
    // Unlit amber strobe slots (two short bars across the recess).
    c.fillStyle = '#4a3410';
    if (g.o === 'h') {
      c.fillRect(g.x - 18, g.y - 2, 12, 4);
      c.fillRect(g.x + 6, g.y - 2, 12, 4);
    } else {
      c.fillRect(g.x - 2, g.y - 18, 4, 12);
      c.fillRect(g.x - 2, g.y + 6, 4, 12);
    }
  }

  // Floor Overcharge Conduits: brass-ringed capacitor pads, ring + pad baked.
  for (const cd of CONDUITS) {
    c.save();
    c.strokeStyle = '#8a6d1f';
    c.lineWidth = 4;
    c.beginPath();
    c.arc(cd.x, cd.y, CONDUIT_R, 0, Math.PI * 2);
    c.stroke();
    c.strokeStyle = PAL.railBrass;
    c.lineWidth = 2;
    c.beginPath();
    c.arc(cd.x, cd.y, CONDUIT_R - 3, 0, Math.PI * 2);
    c.stroke();
    c.fillStyle = '#0d111a';
    c.beginPath();
    c.arc(cd.x, cd.y, CONDUIT_R - 6, 0, Math.PI * 2);
    c.fill();
    // Capacitor coil ticks + centre node.
    c.strokeStyle = '#2a3247';
    c.lineWidth = 2;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      c.beginPath();
      c.moveTo(cd.x + Math.cos(a) * 30, cd.y + Math.sin(a) * 30);
      c.lineTo(cd.x + Math.cos(a) * 38, cd.y + Math.sin(a) * 38);
      c.stroke();
    }
    c.fillStyle = '#3a2c00';
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      c.beginPath();
      c.arc(cd.x + Math.cos(a) * CONDUIT_R, cd.y + Math.sin(a) * CONDUIT_R, 2.5, 0, Math.PI * 2);
      c.fill();
    }
    c.globalAlpha = 0.25;
    c.strokeStyle = '#ffb02e';
    c.lineWidth = 2;
    c.beginPath();
    c.arc(cd.x, cd.y, 18, 0, Math.PI * 2);
    c.stroke();
    c.globalAlpha = 1;
    c.fillStyle = '#ffb02e';
    c.beginPath();
    c.arc(cd.x, cd.y, 5, 0, Math.PI * 2);
    c.fill();
    c.restore();
  }

  // Recessed floor power-bus channels (Rev 10): conduit to hazard wall; pips per-frame.
  for (const cd of CONDUITS) {
    const x0 = cd.x < 640 ? DECK.x : cd.x + CONDUIT_R;
    const x1 = cd.x < 640 ? cd.x - CONDUIT_R : DECK.x + DECK.w;
    c.fillStyle = '#0a0e16';
    c.beginPath();
    c.roundRect(x0, cd.y - 7, x1 - x0, 14, 4);
    c.fill();
    c.strokeStyle = 'rgba(200,210,224,0.12)';
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(x0 + 2, cd.y - 6);
    c.lineTo(x1 - 2, cd.y - 6);
    c.stroke();
    c.strokeStyle = 'rgba(0,0,0,0.45)';
    c.beginPath();
    c.moveTo(x0 + 2, cd.y + 6);
    c.lineTo(x1 - 2, cd.y + 6);
    c.stroke();
  }

  // Crisp corner industrial bay brackets around the center plate (Rev 10).
  c.save();
  c.globalAlpha = 0.5;
  c.strokeStyle = '#3a4358';
  c.lineWidth = 3;
  for (const [bx, by, sx, sy] of [[440, 259, 1, 1], [840, 259, -1, 1], [440, 593, 1, -1], [840, 593, -1, -1]]) {
    c.beginPath();
    c.moveTo(bx + sx * 22, by);
    c.lineTo(bx, by);
    c.lineTo(bx, by + sy * 22);
    c.stroke();
  }
  c.restore();

  // Machined floor stencil: recessed grate cross-treads (alpha <= 0.14); label is per-frame.
  c.save();
  c.globalAlpha = 0.12;
  c.strokeStyle = '#3a4358';
  c.lineWidth = 2;
  for (const cd of CONDUITS) {
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      c.beginPath();
      c.moveTo(cd.x + Math.cos(a) * 56, cd.y + Math.sin(a) * 56);
      c.lineTo(cd.x + Math.cos(a) * 68, cd.y + Math.sin(a) * 68);
      c.stroke();
    }
  }
  for (const tx of [520, 760]) {
    c.beginPath(); c.moveTo(tx - 14, 426); c.lineTo(tx + 14, 426); c.stroke();
    c.beginPath(); c.moveTo(tx, 412); c.lineTo(tx, 440); c.stroke();
  }
  c.restore();

  // Warm furnace glow + overhead radial vignette (kept gentle: strong gradients bloat the PNG).
  const warm = c.createRadialGradient(640, 40, 20, 640, 40, 460);
  warm.addColorStop(0, 'rgba(255,122,26,0.05)');
  warm.addColorStop(0.5, 'rgba(255,122,26,0.018)');
  warm.addColorStop(1, 'rgba(255,122,26,0)');
  c.fillStyle = warm;
  c.fillRect(0, 0, 1280, 800);
  const vig = c.createRadialGradient(640, 380, 300, 640, 380, 760);
  vig.addColorStop(0, 'rgba(4,6,10,0)');
  vig.addColorStop(0.6, 'rgba(4,6,10,0.04)');
  vig.addColorStop(1, 'rgba(4,6,10,0.17)');
  c.fillStyle = vig;
  c.fillRect(0, 0, 1280, 800);

  return cv;
}
