// renderer.js — foundry deck, sprites, VFX.
import { CONDUITS, CONDUIT_R, DECK, ENEMIES, GRAZE_HALO, GRATE_XS, HATCH_GATES, PAL, SUB_BAYS } from './constants.js';

// Shared canvas font shorthand (Rev 13).
const F = (w, s) => `${w} ${s}px "Trebuchet MS", Verdana, sans-serif`;
// Shared shadow setup (Rev 13): replaces
function SH(ctx, c, b) { ctx.shadowColor = c; ctx.shadowBlur = b; }
import { clamp, mulberry32 } from './rng.js';

function outline(ctx, width) {
  ctx.lineWidth = width;
  ctx.strokeStyle = PAL.outline;
  ctx.lineJoin = 'round';
}

// Jagged lightning bolt: 6-9 displaced
function drawLightningBolt(ctx, x1, y1, x2, y2, rng, color, width, disp) {
  const dx = x2 - x1, dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len, ny = dx / len;
  const segs = 6 + Math.floor(rng() * 4);
  const pts = [[x1, y1]];
  for (let i = 1; i < segs; i++) {
    const t = i / segs;
    const off = (rng() - 0.5) * disp * 2;
    pts.push([x1 + dx * t + nx * off, y1 + dy * t + ny * off]);
  }
  pts.push([x2, y2]);
  const trace = (w, col, a) => {
    ctx.save();
    ctx.globalAlpha = a;
    ctx.strokeStyle = col;
    ctx.lineWidth = w;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.stroke();
    ctx.restore();
  };
  trace(width * 2.6, color, 0.35);
  trace(width * 1.4, color, 0.7);
  trace(width * 0.7, '#ffffff', 0.95);
}

// Detached comet tail (Rev 20): tapered
function cometTail(ctx, ox, oy, a, len) {
  const tx = ox - Math.cos(a) * len, ty = oy - Math.sin(a) * len;
  const g = ctx.createLinearGradient(ox, oy, tx, ty);
  g.addColorStop(0, 'rgba(255,138,61,0.95)');
  g.addColorStop(0.55, 'rgba(255,90,31,0.55)');
  g.addColorStop(1, 'rgba(255,90,31,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(ox + Math.cos(a + 1.35) * 7, oy + Math.sin(a + 1.35) * 7);
  ctx.lineTo(tx, ty);
  ctx.lineTo(ox + Math.cos(a - 1.35) * 7, oy + Math.sin(a - 1.35) * 7);
  ctx.closePath();
  ctx.fill();
}

// Wave-keyed light pools under the
function drawVentWash(ctx, G) {
  const wave = G.waves.wave;
  const col = wave <= 2 ? '78,242,255' : wave <= 4 ? '255,176,46' : '255,59,78';
  ctx.save();
  for (const gx of GRATE_XS) {
    for (const gy of [DECK.y + 16, DECK.y + DECK.h - 16]) {
      const g = ctx.createRadialGradient(gx, gy, 8, gx, gy, 120);
      g.addColorStop(0, `rgba(${col},0.064)`);
      g.addColorStop(1, `rgba(${col},0)`);
      ctx.fillStyle = g;
      ctx.fillRect(gx - 120, gy - 120, 240, 240);
    }
  }
  if (wave === 2 || wave === 3 || wave >= 5) { ctx.save(); ctx.translate(640, 100); ctx.scale(460, 210); const fg = ctx.createRadialGradient(0, 0, 0, 0, 0, 1); fg.addColorStop(0, `rgba(${waveGlow(G)},${wave === 6 ? 0.11 : 0.09})`); fg.addColorStop(1, `rgba(${waveGlow(G)},0)`); ctx.fillStyle = fg; ctx.fillRect(-1, -1, 2, 2); ctx.restore(); }
  ctx.restore();
}

function drawFloorSeal(ctx) {
  const b = SUB_BAYS.find((s) => s.seal);
  if (!b) return;
  const cx = b.x + b.w / 2, cy = b.y + b.h / 2, r = b.w / 2;
  ctx.save();
  ctx.fillStyle = '#05080e';
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(200,210,224,0.22)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, cy, r - 1, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = 'rgba(190,208,236,0.5)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.arc(cx, cy, r - 1, Math.PI * 1.2, Math.PI * 1.8); ctx.stroke();
  ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(cx, cy, r - 8, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle='rgba(143,176,216,0.28)';ctx.lineWidth=1;ctx.beginPath();ctx.arc(cx,cy,r-8,Math.PI*1.1,Math.PI*1.9);ctx.stroke();
  ctx.strokeStyle = '#3a4358'; ctx.lineWidth = 2;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * (r - 16), cy + Math.sin(a) * (r - 16));
    ctx.lineTo(cx + Math.cos(a) * (r - 9), cy + Math.sin(a) * (r - 9));
    ctx.stroke();
  }
  ctx.restore();
}

function drawBayStencil(ctx, G) {
  const b = SUB_BAYS.find((s) => s.seal);
  const cx = b ? b.x + b.w / 2 : 640, cy = b ? b.y + b.h / 2 : 600;
  ctx.save();
  ctx.font = F(700, 15);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(0,0,0,0.65)';
  ctx.fillText(`BAY ${String(G.waves.wave).padStart(2, '0')}`, cx, cy + 1);
  ctx.globalAlpha = 0.95;
  ctx.fillStyle = '#6f8bb2';
  ctx.fillText(`BAY ${String(G.waves.wave).padStart(2, '0')}`, cx, cy);
  ctx.restore();
}

// Indicator pips on the power-bus channels
function drawBusPips(ctx, G) {
  const { bar } = ventColors(G.waves.wave);
  ctx.save();
  ctx.globalAlpha = 0.55;
  ctx.fillStyle = bar;
  for (const cd of CONDUITS) {
    const dir = cd.x < 640 ? -1 : 1;
    for (let k = 0; k < 3; k++) ctx.fillRect(cd.x + dir * (70 + k * 60) - 2, cd.y - 2, 4, 4);
  }
  // Rev 19: center-trunk pips along the
  ctx.globalAlpha = G.busLit && G.busLit.conduit === 1 ? 0.95 : 0.55;
  for (let k = 0; k < 5; k++) ctx.fillRect(700 + k * 60 - 2, 426 - 2, 4, 4);
  ctx.globalAlpha = 1; ctx.fillStyle = '#1c2534'; ctx.fillRect(635, 421, 10, 10);
  ctx.fillStyle = '#55637c'; ctx.fillRect(635, 421, 10, 1);
  ctx.fillStyle = '#0a0e16'; ctx.fillRect(635, 430, 10, 1);
  ctx.fillStyle = `rgb(${waveGlow(G)})`; ctx.fillRect(639, 425, 3, 3);
  ctx.restore();
}

// Open-hatch light cones (Rev 12): drawn
function drawHatchCones(ctx, G) {
  for (let i = 0; i < HATCH_GATES.length; i++) {
    const g = HATCH_GATES[i];
    const staged = (G.hatchOpen || []).includes(i);
    const flash = (G.hatchFlash && G.hatchFlash[i]) || 0;
    const open = staged ? 1 : Math.min(1, flash / 0.75);
    if (open <= 0.25) continue;
    const near = G.enemies.some((e) => !e.dead && !e.dying && Math.hypot(e.x - g.x, e.y - g.y) < 80);
    if (!near) continue;
    const ox = g.o === 'h' ? 0 : (g.x < 640 ? 1 : -1);
    const oy = g.o === 'h' ? (g.y < 400 ? 1 : -1) : 0;
    const px = -oy, py = ox;
    const fx = g.x + ox * 42, fy = g.y + oy * 42;
    const cg = ctx.createLinearGradient(g.x, g.y, fx, fy);
    cg.addColorStop(0, `rgba(255,176,46,${0.22 * open})`);
    cg.addColorStop(1, 'rgba(255,176,46,0)');
    ctx.save();
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.moveTo(g.x + px * 15, g.y + py * 15);
    ctx.lineTo(fx + px * 26, fy + py * 26);
    ctx.lineTo(fx - px * 26, fy - py * 26);
    ctx.lineTo(g.x - px * 15, g.y - py * 15);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

// Energized Conduit power-bus pulse (Rev
function drawBusEnergy(ctx, G) {
  {const c=CONDUITS[0];ctx.save();ctx.strokeStyle='rgba(255,224,140,0.32)';ctx.lineWidth=1;ctx.beginPath();ctx.arc(c.x,c.y,CONDUIT_R-4,Math.PI*1.1,Math.PI*1.9);ctx.stroke();ctx.restore();}
  const lit = G.busLit;
  if (!lit) return;
  const cd = CONDUITS[lit.conduit];
  const dir = cd.x < 640 ? -1 : 1;
  const x0 = cd.x + dir * (CONDUIT_R + 4);
  const x1 = cd.x < 640 ? DECK.x + 6 : DECK.x + DECK.w - 6;
  const col = lit.color === 'cyan' ? '78,242,255' : '255,176,46';
  const g = ctx.createLinearGradient(x0, cd.y, x1, cd.y);
  g.addColorStop(0, `rgba(${col},0.5)`);
  g.addColorStop(1, `rgba(${col},0.04)`);
  ctx.save();
  ctx.fillStyle = g;
  ctx.fillRect(Math.min(x0, x1), cd.y - 5, Math.abs(x1 - x0), 10);
  if (lit.conduit === 1) { const tg = ctx.createLinearGradient(640, cd.y, cd.x - CONDUIT_R, cd.y); tg.addColorStop(0, `rgba(${col},0.06)`); tg.addColorStop(1, `rgba(${col},0.32)`); ctx.fillStyle = tg; ctx.fillRect(640, cd.y - 4, cd.x - CONDUIT_R - 640, 8); }
  ctx.fillStyle = `rgba(${col},0.95)`;
  for (let k = 0; k < 3; k++) ctx.fillRect(cd.x + dir * (70 + k * 60) - 2, cd.y - 2, 4, 4);
  // Terminal coupler (Rev 13): 4x10 px
  const cc = lit.color === 'cyan' ? '#38e8ff' : '#ffd166';
  ctx.globalAlpha = 0.35;
  ctx.fillStyle = cc;
  ctx.fillRect(x1 - 3, cd.y - 6, 6, 12);
  ctx.globalAlpha = 1;
  ctx.fillRect(x1 - 2, cd.y - 5, 4, 10);
  if (lit.conduit === 1) { ctx.strokeStyle = lit.color === 'cyan' ? '#d8f6ff' : '#ffe9b0'; ctx.lineWidth = 1.5; ctx.globalAlpha = 0.9; ctx.beginPath(); ctx.arc(cd.x, cd.y, CONDUIT_R - 4, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke(); }
  ctx.restore();
}

function drawBossHeat(ctx, G) {
  const w = G.enemies.find((e) => e.type === 'warden' && !e.dead);
  if (!w) return;
  const g = ctx.createRadialGradient(w.x, w.y, 4, w.x, w.y, 120);
  g.addColorStop(0, 'rgba(255,110,40,0.52)');
  g.addColorStop(0.5, 'rgba(255,90,30,0.36)');
  g.addColorStop(1, 'rgba(255,110,40,0)');
  ctx.save();
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(w.x, w.y, 120, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// Rev 14: wave-keyed sub-floor glow color
function waveGlow(G) {
  const w = G.waves.wave;
  return w === 2 ? '78,242,255' : w === 3 ? '255,176,46' : w >= 5 ? '255,90,40' : '255,176,46';
}

// Rev 16: luminous wave-colored sub-floor
function drawSubFloorGlow(ctx, G) {
  const rgb = waveGlow(G);
  const hot = G.waves.wave >= 6 ? 1.75 : rgb === '255,90,40' ? 1.4 : 1;
  ctx.save();
  for (const b of SUB_BAYS) {
    if (b.seal) continue;
    const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    const r = Math.hypot(b.w, b.h) / 2;
    const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, r);
    g.addColorStop(0, `rgba(${rgb},${(0.30 * hot).toFixed(3)})`);
    g.addColorStop(0.6, `rgba(${rgb},${(0.13 * hot).toFixed(3)})`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(b.x, b.y, b.w, b.h);
    // Rev 17: glowing core strips in 3
    const g1 = b.x + b.w / 3, g2 = b.x + (2 * b.w) / 3;
    const segs = [[b.x + 12, g1 - 5], [g1 + 5, g2 - 5], [g2 + 5, b.x + b.w - 12]];
    for (let ly = b.y + 16; ly < b.y + b.h - 10; ly += 22) {
      const cent = 1 - 0.45 * Math.abs(ly + 14 - cy) / (b.h / 2);
      for (const [sx0, sx1] of segs) {
        ctx.fillStyle = `rgba(${rgb},${(0.30 * cent * hot).toFixed(3)})`;
        ctx.fillRect(sx0, ly + 8, sx1 - sx0, 12);
        ctx.fillStyle = `rgba(${rgb},${(0.55 * cent * hot).toFixed(3)})`;
        ctx.fillRect(sx0, ly + 13, sx1 - sx0, 2);
      }
    }
  }
  ctx.restore();
}

// Rev 14: additive light pools — shear
function drawLightPools(ctx, G) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const pool = (x, y, r, rgb, a) => {
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, `rgba(${rgb},${a})`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  };
  if (G.shearFx && G.shearFx.t > 0) {
    const { x1, y1, x2, y2 } = G.shearFx;
    for (const t of [0.25, 0.5, 0.75]) pool(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, 80, '78,242,255', 0.32);
    for (const p of G.shearFx.pins) pool(p.x, p.y, 55, '78,242,255', 0.3);
  }
  for (const p of G.wire.pins) pool(p.x, p.y, 55, waveGlow(G), 0.3);
  if (G.state === 'gameover') pool(G.player.x, G.player.y, 110, '255,122,26', 0.35);
  ctx.restore();
}

function drawEmbers(ctx, G) {
  const rng = mulberry32(0xe14b);
  const rgb = waveGlow(G);
  ctx.save();
  ctx.shadowColor = `rgba(${rgb},1)`;
  ctx.shadowBlur = 5;
  for (let i = 0; i < 34; i++) {
    const x = 60 + rng() * 1160, y = 110 + rng() * 630;
    ctx.globalAlpha = 0.35 + rng() * 0.55;
    ctx.fillStyle = rng() < 0.75 ? '#ffb02e' : '#ffe9b0';
    ctx.beginPath(); ctx.arc(x, y, 1 + rng() * 1.6, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

export function drawDeck(ctx, G) {
  // Deck, sub-floor glow, cones, vents,
  ctx.drawImage(G.deckTex, 0, 0);
  drawFloorSeal(ctx);
  drawSubFloorGlow(ctx, G);
  drawHatchCones(ctx, G);
  drawVents(ctx, G);
  drawBusPips(ctx, G);
  drawBusEnergy(ctx, G);
  drawBossHeat(ctx, G);
  drawLightPools(ctx, G);
  drawVentWash(ctx, G);
  drawBayStencil(ctx, G);
  drawWaveGlow(ctx, G);
  drawEmbers(ctx, G);
  drawHatchDoors(ctx, G);
  drawScars(ctx, G);
}

// Wave-keyed vent glow: 4 bars per grate,
function ventColors(wave) {
  if (wave <= 2) return { bar: '#4ef2ff', top: '#bff6ff' };
  if (wave <= 4) return { bar: '#ffb02e', top: '#ffe9b0' };
  return { bar: '#ff3b4e', top: '#ff8a9a' };
}
function drawVents(ctx, G) {
  const { bar, top } = ventColors(G.waves.wave);
  ctx.save();
  // Restamp the housings (Rev 12): baked
  for (const gx of GRATE_XS) {
    for (const gy of [DECK.y + 16, DECK.y + DECK.h - 16]) {
      ctx.fillStyle = '#0a0e16';
      ctx.beginPath();
      ctx.roundRect(gx - 48, gy - 8, 96, 16, 4);
      ctx.fill();
      ctx.fillStyle = '#05070a';
      for (let i = 0; i < 4; i++) ctx.fillRect(gx - 38 + i * 20, gy - 4, 12, 8);
    }
  }
  SH(ctx, bar, 9);
  ctx.fillStyle = bar;
  for (const gx of GRATE_XS) {
    for (const gy of [DECK.y + 16, DECK.y + DECK.h - 16]) {
      for (let i = 0; i < 4; i++) ctx.fillRect(gx - 38 + i * 20, gy - 4, 12, 8);
    }
  }
  ctx.shadowBlur = 0;
  ctx.fillStyle = top;
  for (const gx of GRATE_XS) {
    for (const gy of [DECK.y + 16, DECK.y + DECK.h - 16]) {
      for (let i = 0; i < 4; i++) ctx.fillRect(gx - 38 + i * 20, gy - 4, 12, 3);
    }
  }
  ctx.restore();
}

export function drawLobArcs(ctx, G) {
  for (const e of G.enemies) {
    if (e.type !== 'mortar' || !e.lobArc || e.dead) continue;
    const mx = e.x + Math.cos(e.angle) * 24;
    const my = e.y + Math.sin(e.angle) * 24;
    const tx = e.lobArc.x;
    const ty = e.lobArc.y;
    const cx = (mx + tx) / 2;
    const cy = Math.min(my, ty) - 40;
    ctx.save();
    ctx.setLineDash([7, 6]);
    ctx.strokeStyle = 'rgba(255,176,46,0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(mx, my);
    ctx.quadraticCurveTo(cx, cy, tx, ty);
    ctx.stroke();
    ctx.setLineDash([]);
    SH(ctx, '#ff7a1a', 12);
    ctx.fillStyle = '#ffb02e';
    ctx.beginPath();
    ctx.arc(mx, my, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(mx, my, 2, 0, Math.PI * 2);
    ctx.fill();
    const qp = (t) => {
      const u = 1 - t;
      return [u * u * mx + 2 * u * t * cx + t * t * tx, u * u * my + 2 * u * t * cy + t * t * ty];
    };
    const dot = (x, y, r, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); };
    for (const [tt, rr, aa] of [[0.42, 2, 0.4], [0.5, 2.6, 0.55]]) {
      const [qx, qy] = qp(tt);
      ctx.globalAlpha = aa;
      dot(qx, qy, rr, '#ff8a3d');
    }
    const [sx, sy] = qp(0.55);
    ctx.globalAlpha = 0.9;
    SH(ctx, '#ff5a1f', 10);
    dot(sx, sy, 6.5, '#ff5a1f');
    ctx.shadowBlur = 0;
    dot(sx, sy, 4, '#fff3c4');
    dot(sx, sy, 2, '#ffffff');
    ctx.restore();
  }
}

function drawWaveGlow(ctx, G) {
  const wave = G.waves.wave;
  ctx.save();
  if (wave <= 2) {
    const g = ctx.createRadialGradient(640, 92, 20, 640, 92, 420);
    g.addColorStop(0, 'rgba(90,150,255,0.03)');
    g.addColorStop(1, 'rgba(90,150,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 1280, 800);
  } else if (wave <= 4) {
    const g = ctx.createRadialGradient(640, 92, 20, 640, 92, 520);
    g.addColorStop(0, 'rgba(255,176,46,0.05)');
    g.addColorStop(1, 'rgba(255,176,46,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 1280, 800);
    const g2 = ctx.createRadialGradient(640, 760, 20, 640, 760, 420);
    g2.addColorStop(0, 'rgba(78,242,255,0.025)');
    g2.addColorStop(1, 'rgba(78,242,255,0)');
    ctx.fillStyle = g2;
    ctx.fillRect(0, 0, 1280, 800);
  } else {
    for (const [cx, cy] of [[40, 92], [1240, 92], [40, 760], [1240, 760]]) {
      const g = ctx.createRadialGradient(cx, cy, 10, cx, cy, 240);
      g.addColorStop(0, 'rgba(255,60,40,0.07)');
      g.addColorStop(1, 'rgba(255,60,40,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 1280, 800);
    }
    const g = ctx.createRadialGradient(640, 92, 20, 640, 92, 480);
    g.addColorStop(0, 'rgba(255,122,26,0.04)');
    g.addColorStop(1, 'rgba(255,122,26,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 1280, 800);
  }
  ctx.restore();
}

function drawHatchDoors(ctx, G) {
  for (let i = 0; i < HATCH_GATES.length; i++) {
    const g = HATCH_GATES[i];
    const staged = (G.hatchOpen || []).includes(i);
    const flash = (G.hatchFlash && G.hatchFlash[i]) || 0;
    const open = staged ? 1 : Math.min(1, flash / 0.75);
    const slide = open * 24;
    ctx.save();
    ctx.fillStyle = '#1a2030';
    ctx.strokeStyle = PAL.railBrass;
    ctx.lineWidth = 1.5;
    if (g.o === 'h') {
      ctx.beginPath();
      ctx.roundRect(g.x - 14 - slide, g.y - 7, 14, 14, 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.roundRect(g.x + slide, g.y - 7, 14, 14, 2);
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.roundRect(g.x - 7, g.y - 14 - slide, 14, 14, 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.roundRect(g.x - 7, g.y + slide, 14, 14, 2);
      ctx.fill();
      ctx.stroke();
    }
    if (open > 0.25) {
      ctx.save();
      ctx.globalAlpha = 0.25 + 0.4 * open;
      SH(ctx, '#ffb02e', 6);
      ctx.fillStyle = '#ffb02e';
      if (g.o === 'h') {
        ctx.fillRect(g.x - 18, g.y - 2, 12, 4);
        ctx.fillRect(g.x + 6, g.y - 2, 12, 4);
      } else {
        ctx.fillRect(g.x - 2, g.y - 18, 4, 12);
        ctx.fillRect(g.x - 2, g.y + 6, 4, 12);
      }
      ctx.restore();
    }
    ctx.restore();
  }
}

export function drawScars(ctx, G) {
  for (const s of G.scars) {
    const cool = 1 - s.age / s.maxAge;
    const dx = s.x2 - s.x1;
    const dy = s.y2 - s.y1;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    ctx.save();
    const mx = (s.x1 + s.x2) / 2, my = (s.y1 + s.y2) / 2;
    const lens = (w) => {
      ctx.beginPath();
      ctx.moveTo(s.x1, s.y1);
      ctx.quadraticCurveTo(mx + nx * w * 2, my + ny * w * 2, s.x2, s.y2);
      ctx.quadraticCurveTo(mx - nx * w * 2, my - ny * w * 2, s.x1, s.y1);
      ctx.closePath();
    };
    ctx.globalAlpha = 0.55 + 0.25 * cool;
    ctx.fillStyle = '#0a0705';
    lens(4);
    ctx.fill();
    ctx.globalAlpha = 0.75 * cool + 0.1;
    ctx.fillStyle = '#ff6a1a';
    lens(1.5);
    ctx.fill();
    ctx.globalAlpha = 0.9 * cool;
    ctx.fillStyle = '#ffb347';
    for (let i = 0; i < 4; i++) {
      const frng = mulberry32(((s.x1 * 31 + s.y1 * 17 + i * 101) >>> 0));
      const t = frng();
      const ex = s.x1 + dx * t + (frng() - 0.5) * 10;
      const ey = s.y1 + dy * t + (frng() - 0.5) * 10;
      ctx.beginPath();
      ctx.arc(ex, ey, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawShadow(ctx, x, y, rx, ry) {
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.38)';
  ctx.beginPath();
  ctx.ellipse(x + 3, y + ry * 0.7, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawPatchesRings(ctx, G) {
  for (const pt of G.patches) {
    const a = 0.55 * (1 - pt.t / pt.dur) + 0.15;
    const g = ctx.createRadialGradient(pt.x, pt.y, 2, pt.x, pt.y, pt.r);
    g.addColorStop(0, `rgba(255,243,196,${a})`);
    g.addColorStop(0.35, `rgba(255,176,46,${a * 0.9})`);
    g.addColorStop(0.7, `rgba(255,90,30,${a * 0.75})`);
    g.addColorStop(1, 'rgba(255,90,30,0)');
    ctx.globalAlpha = 1;
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = a * 0.9;
    ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.r * 0.82, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#fff3c4';
    ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.r * 0.3, 0, Math.PI * 2); ctx.fill();
    const srng = mulberry32(((pt.x * 31 + pt.y * 17) >>> 0));
    for (let i = 0; i < 8; i++) {
      const sa = srng() * Math.PI * 2, sd = pt.r * (0.85 + srng() * 0.35);
      ctx.globalAlpha = a * (0.5 + srng() * 0.5);
      ctx.fillStyle = srng() < 0.5 ? '#ffb02e' : '#ffe9b0';
      ctx.beginPath(); ctx.arc(pt.x + Math.cos(sa) * sd, pt.y + Math.sin(sa) * sd, 1.5 + srng() * 1.5, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  let minLeft = Infinity;
  for (const r of G.rings) if (r.t < r.fuse) minLeft = Math.min(minLeft, r.fuse - r.t);
  for (const r of G.rings) {
    const grow = r.t / r.fuse;
    ctx.save();
    ctx.beginPath();
    ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
    ctx.clip();
    ctx.globalAlpha = 0.22 + 0.30 * grow;
    ctx.fillStyle = PAL.crimson;
    ctx.fillRect(r.x - r.r, r.y - r.r, r.r * 2, r.r * 2);
    ctx.globalAlpha = 0.35;
    ctx.strokeStyle = '#ff8a9a';
    ctx.lineWidth = 2;
    for (let d = -r.r * 2; d < r.r * 2; d += 11) {
      ctx.beginPath();
      ctx.moveTo(r.x - r.r + d, r.y - r.r);
      ctx.lineTo(r.x - r.r + d + r.r * 2, r.y + r.r);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(r.x - r.r + d, r.y + r.r);
      ctx.lineTo(r.x - r.r + d + r.r * 2, r.y - r.r);
      ctx.stroke();
    }
    ctx.restore();
    ctx.save();
    ctx.globalAlpha = 0.95;
    ctx.strokeStyle = '#ffb02e';
    ctx.lineWidth = 5;
    SH(ctx, '#ff7a1a', 10);
    ctx.beginPath();
    ctx.arc(r.x, r.y, r.r * 0.62, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * grow);
    ctx.stroke();
    ctx.restore();
    ctx.save();
    ctx.globalAlpha = 0.9;
    ctx.strokeStyle = PAL.crimson;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    if (r.t < r.fuse) {
      const left = r.fuse - r.t;
      if (left <= 0.35 && left === minLeft) {
        ctx.globalAlpha = 0.9;
        ctx.strokeStyle = '#fff3c4';
        ctx.lineWidth = 5;
        SH(ctx, '#ff7a1a', 16);
        ctx.beginPath();
        ctx.arc(r.x, r.y, r.r - 2, 0, Math.PI * 2);
        ctx.stroke();
        ctx.shadowBlur = 0;
        ctx.strokeStyle = 'rgba(255,122,26,0.9)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(r.x, r.y, 34, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 0.55;
        ctx.fillStyle = '#fff3c4';
        ctx.beginPath();
        ctx.arc(r.x, r.y, 34, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#0b0e14';
      ctx.font = F(700, 18);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.strokeText(left.toFixed(1), r.x, r.y);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(left.toFixed(1), r.x, r.y);
    }
  }
}

export function drawLanes(ctx, G) {
  for (const lane of G.lanes) {
    const pulse = 0.55 + 0.45 * Math.sin(G.t * 14);
    ctx.save();
    ctx.globalAlpha = 0.75 * pulse + 0.2;
    ctx.strokeStyle = PAL.chargeLane;
    ctx.lineWidth = 10;
    ctx.setLineDash([16, 12]);
    ctx.beginPath();
    ctx.moveTo(lane.x1, lane.y1);
    ctx.lineTo(lane.x2, lane.y2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 0.9;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(lane.x1, lane.y1);
    ctx.lineTo(lane.x2, lane.y2);
    ctx.stroke();
    const la = Math.atan2(lane.y2 - lane.y1, lane.x2 - lane.x1);
    for (const t of [0.3, 0.55, 0.8]) {
      const cx = lane.x1 + (lane.x2 - lane.x1) * t;
      const cy = lane.y1 + (lane.y2 - lane.y1) * t;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(la);
      ctx.globalAlpha = 0.95;
      ctx.strokeStyle = '#ff2a3c';
      ctx.lineWidth = 5;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(-6, -8);
      ctx.lineTo(3, 0);
      ctx.lineTo(-6, 8);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-6, -8);
      ctx.lineTo(3, 0);
      ctx.lineTo(-6, 8);
      ctx.stroke();
      ctx.restore();
    }
    ctx.globalAlpha = 0.3;
    ctx.strokeStyle = '#ffb02e';
    ctx.lineWidth = 2;
    for (const t of [0.2, 0.45, 0.7]) {
      const sx = lane.x1 + (lane.x2 - lane.x1) * t;
      const sy = lane.y1 + (lane.y2 - lane.y1) * t;
      const ux = Math.cos(la), uy = Math.sin(la);
      ctx.beginPath();
      ctx.moveTo(sx - ux * 8, sy - uy * 8);
      ctx.lineTo(sx + ux * 8, sy + uy * 8);
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawPinFlash(ctx, G, pin) {
  ctx.save();
  ctx.globalAlpha = 0.6;
  ctx.strokeStyle = PAL.railBrass;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(pin.x, pin.y, 22, 0, Math.PI * 2);
  ctx.stroke();
  const haloR = 30 + Math.sin(G.t * 5) * 3;
  ctx.globalAlpha = 0.45 + 0.2 * Math.sin(G.t * 5);
  ctx.strokeStyle = '#bff6ff';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(pin.x, pin.y, haloR, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 1;
  const drng = mulberry32(((pin.x * 31 + pin.y * 17) >>> 0));
  for (let k = 0; k < 4; k++) {
    const a = drng() * Math.PI * 2;
    const r1 = 19 + drng() * 4, r2 = r1 + 12 + drng() * 10;
    drawLightningBolt(ctx, pin.x + Math.cos(a) * r1, pin.y + Math.sin(a) * r1,
      pin.x + Math.cos(a) * r2, pin.y + Math.sin(a) * r2, drng, '#eafcff', 1.5, 4);
  }
  SH(ctx, '#bff6ff', 10);
  ctx.fillStyle = '#8a6d1f';
  outline(ctx, 3);
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const px = pin.x + Math.cos(a) * 18;
    const py = pin.y + Math.sin(a) * 18;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.fillStyle = PAL.railBrass;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const px = pin.x + Math.cos(a) * 14;
    const py = pin.y + Math.sin(a) * 14;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#3a2c00';
  for (const [bx, by] of [[0, -14], [14, 0], [0, 14], [-14, 0]]) {
    ctx.beginPath();
    ctx.arc(pin.x + bx, pin.y + by, 2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.save();
  SH(ctx, '#bff6ff', 10);
  ctx.fillStyle = '#bff6ff';
  ctx.beginPath();
  ctx.roundRect(pin.x - 3, pin.y - 10, 6, 20, 3);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(pin.x, pin.y - 4, 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawWire(ctx, G) {
  const wire = G.wire;
  const p = G.player;
  if (wire.pins.length === 1 && G.state === 'play') {
    const pin = wire.pins[0];
    ctx.save();
    const ax = G.input.mouseX - pin.x, ay = G.input.mouseY - pin.y;
    const al = Math.hypot(ax, ay) || 1, nx = -ay / al, ny = ax / al;
    ctx.strokeStyle = 'rgba(78,242,255,0.13)';
    ctx.lineWidth = 50;
    ctx.beginPath();
    ctx.moveTo(pin.x, pin.y);
    ctx.lineTo(G.input.mouseX, G.input.mouseY);
    ctx.stroke();
    ctx.setLineDash([2, 9]);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1;
    for (const s of [-25, 25]) {
      ctx.beginPath();
      ctx.moveTo(pin.x + nx * s, pin.y + ny * s);
      ctx.lineTo(G.input.mouseX + nx * s, G.input.mouseY + ny * s);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = 3;
    for (const t of [0.3, 0.5, 0.74]) {
      const cx = pin.x + ax * t, cy = pin.y + ay * t;
      let oc = false; for (const e of G.enemies) if (!e.dead && !e.dying && Math.hypot(e.x - cx, e.y - cy) < 24) { oc = true; break; } if (oc) continue;
      const ux = ax / al, uy = ay / al;
      ctx.beginPath();
      ctx.moveTo(cx - ux * 9 + nx * 8, cy - uy * 9 + ny * 8);
      ctx.lineTo(cx + ux * 7, cy + uy * 7);
      ctx.lineTo(cx - ux * 9 - nx * 8, cy - uy * 9 - ny * 8);
      ctx.stroke();
    }
    ctx.strokeStyle = '#ffb02e';
    ctx.lineWidth = 2.5;
    for (const e of G.enemies) {
      if (e.dead || e.dying) continue;
      const t = Math.max(0, Math.min(1, ((e.x - pin.x) * ax + (e.y - pin.y) * ay) / (al * al)));
      const px = pin.x + ax * t, py = pin.y + ay * t;
      if (Math.hypot(e.x - px, e.y - py) < 25) {
        const h = 26, a = 9;
        ctx.beginPath();
        for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
          ctx.moveTo(e.x + sx * h, e.y + sy * h - sy * a);
          ctx.lineTo(e.x + sx * h, e.y + sy * h);
          ctx.lineTo(e.x + sx * h - sx * a, e.y + sy * h);
        }
        ctx.stroke();
      }
    }
    ctx.setLineDash([14, 10]);
    ctx.strokeStyle = 'rgba(255,176,46,0.3)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(pin.x, pin.y);
    ctx.lineTo(G.input.mouseX, G.input.mouseY);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(pin.x, pin.y);
    ctx.lineTo(G.input.mouseX, G.input.mouseY);
    ctx.stroke();
    ctx.setLineDash([]);
    const pulse = 14 + Math.sin(G.t * 6) * 2;
    ctx.globalAlpha = 0.45 + 0.3 * Math.sin(G.t * 6);
    ctx.strokeStyle = PAL.railBrass;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(G.input.mouseX, G.input.mouseY, pulse + 5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = PAL.railBrass;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(G.input.mouseX, G.input.mouseY, 14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(G.input.mouseX - 20, G.input.mouseY);
    ctx.lineTo(G.input.mouseX - 8, G.input.mouseY);
    ctx.moveTo(G.input.mouseX + 8, G.input.mouseY);
    ctx.lineTo(G.input.mouseX + 20, G.input.mouseY);
    ctx.moveTo(G.input.mouseX, G.input.mouseY - 20);
    ctx.lineTo(G.input.mouseX, G.input.mouseY - 8);
    ctx.moveTo(G.input.mouseX, G.input.mouseY + 8);
    ctx.lineTo(G.input.mouseX, G.input.mouseY + 20);
    ctx.stroke();
    ctx.restore();
  }
  if (wire.pins.length === 1 && G.state !== 'gameover') {
    const pin = wire.pins[0];
    const dx = p.x - pin.x;
    const dy = p.y - pin.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    ctx.save();
    SH(ctx, '#ffb02e', 6);
    ctx.strokeStyle = '#d89b2b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(pin.x + nx * 2.5, pin.y + ny * 2.5);
    ctx.lineTo(p.x + nx * 2.5, p.y + ny * 2.5);
    ctx.stroke();
    ctx.strokeStyle = PAL.wireAmber;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(pin.x - nx * 2.5, pin.y - ny * 2.5);
    ctx.lineTo(p.x - nx * 2.5, p.y - ny * 2.5);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#ffe9b0';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(pin.x, pin.y);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    for (const [t, seed] of [[0.18, 0xc0a1], [0.32, 0xc0a2]]) {
      const mx = pin.x + dx * t, my = pin.y + dy * t;
      drawLightningBolt(ctx, mx - dx * 0.06, my - dy * 0.06, mx + dx * 0.06, my + dy * 0.06,
        mulberry32(seed), '#eafcff', 2, 9);
    }
    ctx.restore();
  }
  if (wire.pins.length === 2) {
    const [a, b] = wire.pins;
    const mult = G.scoring.mult;
    const tier = mult >= 10 ? 3 : mult >= 4 ? 2 : 1;
    const col = tier === 3 ? '#fff3c4' : tier === 2 ? PAL.wire : PAL.wireAmber;
    const coreW = tier === 3 ? 7 : tier === 2 ? 5 : 4;
    const glowW = tier === 3 ? 16 : tier === 2 ? 12 : 8;
    // Rev 18: golden floor light wash
    if (tier === 3) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      const wl = Math.hypot(b.x - a.x, b.y - a.y);
      ctx.translate(mx, my);
      ctx.rotate(Math.atan2(b.y - a.y, b.x - a.x));
      ctx.scale(wl / 2 + 70, 64);
      const wg2 = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      wg2.addColorStop(0, 'rgba(255,210,62,0.20)');
      wg2.addColorStop(0.65, 'rgba(255,210,62,0.07)');
      wg2.addColorStop(1, 'rgba(255,210,62,0)');
      ctx.fillStyle = wg2;
      ctx.beginPath(); ctx.arc(0, 0, 1, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    ctx.save();
    if (tier === 3) {
      const pulse = 0.6 + 0.4 * Math.sin(G.t * 8);
      for (const pin of [a, b]) {
        const grad = ctx.createRadialGradient(pin.x, pin.y, 2, pin.x, pin.y, 30);
        grad.addColorStop(0, `rgba(255,243,196,${0.85 * pulse})`);
        grad.addColorStop(0.4, `rgba(255,210,62,${0.45 * pulse})`);
        grad.addColorStop(1, 'rgba(255,210,62,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(pin.x, pin.y, 30, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    SH(ctx, col, tier === 3 ? 26 : 18);
    ctx.strokeStyle = col;
    ctx.lineWidth = glowW;
    ctx.globalAlpha = 0.55;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = col;
    ctx.lineWidth = coreW;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = tier === 3 ? '#ffffff' : 'rgba(255,255,255,0.85)';
    ctx.lineWidth = tier === 3 ? 3 : 1.5;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.restore();
    if (wire.surge) {
      const sx = a.x + (b.x - a.x) * wire.surge.t;
      const sy = a.y + (b.y - a.y) * wire.surge.t;
      ctx.save();
      SH(ctx, '#ff2020', 16);
      ctx.fillStyle = '#ff2020';
      ctx.beginPath();
      ctx.arc(sx, sy, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(sx, sy, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
  for (const pin of wire.pins) {
    ctx.save();
    ctx.globalAlpha = 0.5;
    ctx.strokeStyle = PAL.railBrass;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(pin.x, pin.y, 22, 0, Math.PI * 2);
    ctx.stroke();
    const haloR = 26 + Math.sin(G.t * 5) * 2.5;
    ctx.globalAlpha = 0.30 + 0.15 * Math.sin(G.t * 5);
    ctx.beginPath();
    ctx.arc(pin.x, pin.y, haloR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
    SH(ctx, '#ff7a1a', 6);
    ctx.fillStyle = '#ff7a1a';
    for (const [ex, ey] of [[-26, -13], [24, -18], [-21, 19], [27, 12]]) {
      ctx.beginPath();
      ctx.arc(pin.x + ex, pin.y + ey, 2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.shadowBlur = 0;
    SH(ctx, PAL.railBrass, 6);
    ctx.fillStyle = '#8a6d1f';
    outline(ctx, 3);
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const px = pin.x + Math.cos(a) * 18;
      const py = pin.y + Math.sin(a) * 18;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = PAL.railBrass;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const px = pin.x + Math.cos(a) * 14;
      const py = pin.y + Math.sin(a) * 14;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#3a2c00';
    for (const [bx, by] of [[0, -14], [14, 0], [0, 14], [-14, 0]]) {
      ctx.beginPath();
      ctx.arc(pin.x + bx, pin.y + by, 2, 0, Math.PI * 2);
      ctx.fill();
    }
    const coilCol = wire.locked ? '#4ef2ff' : '#ffb02e';
    ctx.save();
    SH(ctx, coilCol, 6);
    ctx.fillStyle = coilCol;
    ctx.beginPath();
    ctx.roundRect(pin.x - 3, pin.y - 10, 6, 20, 3);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(pin.x, pin.y - 4, 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  if (G.shearFx && G.shearFx.t > 0) {
    const a = G.shearFx;
    const fade = clamp(a.t / 0.25, 0, 1);
    const alpha = Math.min(1, fade * 1.6);
    ctx.save();
    const dx = a.x2 - a.x1;
    const dy = a.y2 - a.y1;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    // Rev 18: elliptical stretched radial
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const mx = (a.x1 + a.x2) / 2, my = (a.y1 + a.y2) / 2;
    ctx.translate(mx, my);
    ctx.rotate(Math.atan2(dy, dx));
    ctx.scale(len / 2 + 85, 78);
    const wg = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    wg.addColorStop(0, `rgba(78,242,255,${alpha * 0.25})`);
    wg.addColorStop(0.7, `rgba(78,242,255,${alpha * 0.08})`);
    wg.addColorStop(1, 'rgba(78,242,255,0)');
    ctx.fillStyle = wg;
    ctx.beginPath(); ctx.arc(0, 0, 1, 0, Math.PI * 2); ctx.fill();
    for (const p of a.pins) {
      const hg = ctx.createRadialGradient(p.x, p.y, 2, p.x, p.y, 55);
      hg.addColorStop(0, `rgba(78,242,255,${alpha * 0.18})`);
      hg.addColorStop(1, 'rgba(78,242,255,0)');
      ctx.globalAlpha = 1;
      ctx.fillStyle = hg;
      ctx.beginPath(); ctx.arc(p.x, p.y, 55, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    ctx.globalAlpha = alpha * 0.38;
    ctx.strokeStyle = PAL.wire;
    ctx.lineWidth = 48;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(a.x1, a.y1);
    ctx.lineTo(a.x2, a.y2);
    ctx.stroke();
    ctx.globalAlpha = alpha * 0.5;
    ctx.strokeStyle = '#bff6ff';
    ctx.lineWidth = 22;
    ctx.beginPath();
    ctx.moveTo(a.x1, a.y1);
    ctx.lineTo(a.x2, a.y2);
    ctx.stroke();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(a.x1, a.y1);
    ctx.lineTo(a.x2, a.y2);
    ctx.stroke();
    ctx.globalAlpha = alpha * 0.9;
    for (let f = 0; f < 3; f++) {
      const frng = mulberry32(((a.x1 * 31 + a.y1 * 17 + a.x2 * 13 + a.y2 * 7 + f * 101) >>> 0));
      const t0 = 0.15 + frng() * 0.7;
      const bx = a.x1 + dx * t0;
      const by = a.y1 + dy * t0;
      const side = frng() < 0.5 ? -1 : 1;
      const reach = 12 + frng() * 12;
      drawLightningBolt(ctx, bx, by, bx + nx * side * reach, by + ny * side * reach, frng, '#eafcff', 1.5, 5);
    }
    for (let i = 0; i < 16; i++) {
      const srng = mulberry32(((a.x1 * 7 + a.y1 * 13 + i * 7919) >>> 0));
      const t0 = i < 8 ? 0.08 + i * 0.05 : 0.62 + (i - 8) * 0.05;
      const ax = a.x1 + dx * t0, ay = a.y1 + dy * t0;
      let ex = ax, ey = ay, best = 1e9;
      for (const e of G.enemies) { if (!e.dying) continue; const d = Math.hypot(ax - e.x, ay - e.y); if (d < best) { best = d; ex = e.x; ey = e.y; } }
      const ra = Math.atan2(ay - ey, ax - ex) + (srng() - 0.5) * 1.1, rr = 45 + srng() * 90;
      const sx = ex + Math.cos(ra) * rr, sy = ey + Math.sin(ra) * rr;
      const da = ra;
      const len = 10 + srng() * 12, px = Math.cos(da), py = Math.sin(da);
      const scol = i % 2 === 0 ? '#bff6ff' : '#ffd166';
      ctx.save(); ctx.globalAlpha = alpha * 0.95; SH(ctx, scol, 6); ctx.fillStyle = scol;
      ctx.beginPath();
      ctx.moveTo(sx - py * 2.0, sy + px * 2.0);
      ctx.lineTo(sx + px * len - py * 0.4, sy + py * len + px * 0.4);
      ctx.lineTo(sx + px * len + py * 0.4, sy + py * len - px * 0.4);
      ctx.lineTo(sx + py * 2.0, sy - px * 2.0);
      ctx.closePath(); ctx.fill(); ctx.restore();
    }
    drawLightningBolt(ctx, a.x1, a.y1, a.x2, a.y2, mulberry32(424242), '#4ef2ff', 3, 6);
    for (const e of G.enemies) {
      if (!e.dying) continue;
      const srng = mulberry32(((e.x * 47 + e.y * 29) >>> 0));
      const baseA = Math.atan2(ny, nx);
      for (let k = 0; k < 16; k++) {
        const sa = baseA + (srng() < 0.5 ? 0 : Math.PI) + (srng() - 0.5) * 2.4;
        const r0 = e.r + 2;
        const r1 = e.r + 16 + srng() * 34;
        const col = k % 3 === 0 ? '#4ef2ff' : k % 3 === 1 ? '#ffd166' : '#ff5a1f';
        const px = -Math.sin(sa), py = Math.cos(sa);
        const bx = e.x + Math.cos(sa) * r0, by = e.y + Math.sin(sa) * r0;
        const tx = e.x + Math.cos(sa) * r1, ty = e.y + Math.sin(sa) * r1;
        ctx.globalAlpha = alpha * 0.9;
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.moveTo(bx - px * 2.6, by - py * 2.6);
        ctx.lineTo(tx, ty);
        ctx.lineTo(bx + px * 2.6, by + py * 2.6);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#fff3c4';
        ctx.beginPath();
        ctx.arc(bx, by, 1.6, 0, Math.PI * 2);
        ctx.fill();
        if (k % 3 === 0) {
          ctx.beginPath();
          ctx.arc(tx + Math.cos(sa) * 3, ty + Math.sin(sa) * 3, 2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      let dg = ctx.createRadialGradient(e.x, e.y, 2, e.x, e.y, 44);
      dg.addColorStop(0, 'rgba(255,90,31,0.55)');
      dg.addColorStop(0.55, 'rgba(255,122,26,0.28)');
      dg.addColorStop(1, 'rgba(255,90,31,0)');
      ctx.globalAlpha = alpha * 0.9;
      ctx.fillStyle = dg;
      ctx.beginPath();
      ctx.arc(e.x, e.y, 44, 0, Math.PI * 2);
      ctx.fill();
      dg = ctx.createRadialGradient(e.x, e.y, 2, e.x, e.y, 16);
      dg.addColorStop(0, 'rgba(255,255,255,0.8)');
      dg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.globalAlpha = alpha * 0.9;
      ctx.fillStyle = dg;
      ctx.beginPath();
      ctx.arc(e.x, e.y, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.translate(e.x, e.y);
      ctx.rotate(Math.atan2(dy, dx));
      const sg = ctx.createLinearGradient(-e.r - 6, 0, e.r + 30, 0);
      sg.addColorStop(0, 'rgba(255,255,255,0.95)');
      sg.addColorStop(0.35, 'rgba(255,243,176,0.95)');
      sg.addColorStop(1, 'rgba(255,90,31,0.9)');
      // One solid tapered ribbon (Rev 11):
      ctx.globalAlpha = alpha * 0.95;
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.moveTo(-e.r - 6, -14);
      ctx.lineTo(e.r + 30, 0);
      ctx.lineTo(-e.r - 6, 13);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }
  if (G.shearFx && G.shearFx.t > 0 && G.shearFx.pins) {
    for (const pin of G.shearFx.pins) drawPinFlash(ctx, G, pin);
  }
  // Backfeed warning: lunging cutter biting
  const cutter = G.enemies.find((e) => e.type === 'cutter' && e.lunging && !e.dead);
  if (cutter && wire.pins.length === 1) {
    const dx = p.x - cutter.x;
    const dy = p.y - cutter.y;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len;
    const uy = dy / len;
    const pulse = G.backfeedPeak ? 0.95 : 0.55 + 0.4 * Math.sin(G.t * 8);
    ctx.save();
    // Crimson Backfeed surge pulse ON the
    ctx.globalAlpha = pulse;
    SH(ctx, '#ff2020', 12);
    ctx.strokeStyle = '#ff2020';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(cutter.x + ux * 10, cutter.y + uy * 10);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cutter.x + ux * 10, cutter.y + uy * 10);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    ctx.shadowBlur = 0;
    // Warning node at the cutter's mandible
    ctx.globalAlpha = pulse;
    SH(ctx, '#ff2020', 14);
    ctx.fillStyle = '#ff2020';
    ctx.beginPath();
    ctx.arc(cutter.x + ux * 22, cutter.y + uy * 22, 6, 0, Math.PI * 2);
    ctx.fill();
    SH(ctx, '#ffffff', 10);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cutter.x + ux * 22, cutter.y + uy * 22, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    const la = Math.atan2(dy, dx);
    for (const t of [0.25, 0.45, 0.62]) {
      const cx = cutter.x + dx * t;
      const cy = cutter.y + dy * t;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(la);
      ctx.globalAlpha = pulse;
      ctx.lineJoin = 'round';
      ctx.fillStyle = '#ff2244';
      ctx.beginPath();
      ctx.moveTo(-7, -9);
      ctx.lineTo(5, 0);
      ctx.lineTo(-7, 9);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(-2, -4);
      ctx.lineTo(2, 0);
      ctx.lineTo(-2, 4);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    const ox = cutter.x + dx * 0.67;
    const oy = cutter.y + dy * 0.67;
    ctx.globalAlpha = pulse;
    SH(ctx, '#ff1e42', 16);
    ctx.fillStyle = '#ff1e42';
    ctx.beginPath();
    ctx.arc(ox, oy, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ox, oy, 3.5, 0, Math.PI * 2);
    ctx.fill();
    const brng = mulberry32(((cutter.x * 19 + cutter.y * 23) >>> 0));
    const perp = Math.atan2(uy, ux) + Math.PI / 2;
    for (let k = 0; k < 8; k++) {
      const ba = perp + (k % 2 ? 1 : -1) * (0.15 + brng() * 0.55);
      const bl = 18 + brng() * 8;
      drawLightningBolt(ctx, cutter.x + ux * 10, cutter.y + uy * 10,
        cutter.x + ux * 10 + Math.cos(ba) * bl, cutter.y + uy * 10 + Math.sin(ba) * bl,
        brng, k % 2 ? '#ff5a1f' : '#ffd166', 1.5, 3);
    }
    const cd = CONDUITS[1];
    ctx.globalAlpha = G.backfeedPeak ? 0.9 : 0.35 + 0.25 * Math.sin(G.t * 8);
    ctx.strokeStyle = '#4ef2ff';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cd.x, cd.y, CONDUIT_R + 8, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#ffb02e';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cd.x, cd.y, CONDUIT_R + 3, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  // Overcharge Conduit arcs: sparks arc
  const conduitSeg = wire.locked && wire.pins.length === 2
    ? wire.pins
    : (G.shearFx && G.shearFx.t > 0
      ? [{ x: G.shearFx.x1, y: G.shearFx.y1 }, { x: G.shearFx.x2, y: G.shearFx.y2 }]
      : null);
  if (conduitSeg && G.conduitHot) {
    const [a, b] = conduitSeg;
    for (let i = 0; i < CONDUITS.length; i++) {
      if (G.conduitHot[i] <= 0) continue;
      const cd = CONDUITS[i];
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2;
      const arng = mulberry32(((cd.x * 13 + cd.y * 7 + i * 101) >>> 0));
      ctx.save();
      ctx.globalAlpha = 0.4 + 0.5 * Math.min(1, G.conduitHot[i]);
      for (let k = 0; k < 3; k++) {
        const aa = arng() * Math.PI * 2;
        const px = cd.x + Math.cos(aa) * (CONDUIT_R - 4);
        const py = cd.y + Math.sin(aa) * (CONDUIT_R - 4);
        drawLightningBolt(ctx, px, py, mx, my, arng, '#ffb02e', 2, 6);
      }
      ctx.strokeStyle = '#fff3c4';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cd.x, cd.y, CONDUIT_R + 2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }
  // Broken snapping tether wire (game
  if (G.state === 'gameover' && G.brokenWire) {
    const bw = G.brokenWire;
    ctx.save();
    ctx.setLineDash([8, 6]);
    ctx.strokeStyle = '#d89b2b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(bw.x1, bw.y1);
    ctx.lineTo(bw.x2, bw.y2);
    ctx.stroke();
    ctx.setLineDash([]);
    // Short-circuit sparks at the snapped
    const wrng = mulberry32(((bw.x2 * 13 + bw.y2 * 7) >>> 0));
    for (let k = 0; k < 4; k++) {
      const wa = Math.PI * 0.75 + (wrng() - 0.5) * 1.6;
      const wl = 10 + wrng() * 10;
      drawLightningBolt(ctx, bw.x2, bw.y2, bw.x2 + Math.cos(wa) * wl,
        bw.y2 + Math.sin(wa) * wl, wrng, k % 2 ? '#fff3c4' : '#ffd166', 1.5, 3);
    }
    ctx.restore();
  }
}

function drawBeetle(ctx, e) {
  // Rev 14: angular armored scarab —
  drawShadow(ctx, e.x, e.y, 21, 8);
  ctx.save();
  ctx.translate(e.x, e.y);
  ctx.rotate(e.angle);
  ctx.scale(1.3, 1.3);
  // Angular scarab hull: flat gunmetal
  const grad = ctx.createLinearGradient(0, -15, 0, 15);
  grad.addColorStop(0, '#4a5468');
  grad.addColorStop(0.5, '#232a38');
  grad.addColorStop(1, '#12151d');
  outline(ctx, 3);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(24, 0);
  ctx.lineTo(14, -13);
  ctx.lineTo(-6, -15);
  ctx.lineTo(-19, -9);
  ctx.lineTo(-19, 9);
  ctx.lineTo(-6, 15);
  ctx.lineTo(14, 13);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Crimson rim trim along the hull edges.
  ctx.strokeStyle = 'rgba(255,80,50,0.75)';
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(24, 0); ctx.lineTo(14, -13); ctx.lineTo(-6, -15); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(24, 0); ctx.lineTo(14, 13); ctx.lineTo(-6, 15); ctx.stroke();
  ctx.fillStyle = '#1a2029';
  ctx.beginPath();
  ctx.moveTo(10, -11); ctx.lineTo(-4, -12); ctx.lineTo(-14, -6); ctx.lineTo(-2, -2); ctx.lineTo(10, -4);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(10, 11); ctx.lineTo(-4, 12); ctx.lineTo(-14, 6); ctx.lineTo(-2, 2); ctx.lineTo(10, 4);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#5a6678';
  for (const [rx, ry] of [[-10, -8], [6, -9], [-10, 8], [6, 9], [-16, -4], [-16, 4]]) {
    ctx.beginPath(); ctx.arc(rx, ry, 1.2, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = '#3a3f4a';
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(14, s * 4);
    ctx.lineTo(26, s * 10);
    ctx.lineTo(21, s * 2);
    ctx.closePath();
    ctx.fill();
  }
  ctx.save();
  SH(ctx, '#ff7a1a', 6);
  ctx.fillStyle = '#ff7a1a';
  ctx.beginPath();
  ctx.arc(26, -10, 2, 0, Math.PI * 2);
  ctx.arc(26, 10, 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // Glowing incandescent furnace core slit
  ctx.save();
  SH(ctx, '#ff7a1a', 8);
  ctx.fillStyle = '#ff7a1a';
  ctx.beginPath();
  ctx.roundRect(-8, -2.5, 20, 5, 2.5);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#ffd166';
  ctx.fillRect(-6, -1, 16, 2);
  ctx.restore();
  // Twin glowing amber-white optical slits
  ctx.save();
  SH(ctx, '#ffb02e', 6);
  ctx.fillStyle = '#ffe9b0';
  ctx.beginPath(); ctx.roundRect(12, -8, 7, 2.5, 1.2); ctx.fill();
  ctx.beginPath(); ctx.roundRect(12, 5.5, 7, 2.5, 1.2); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(16, -8);
  ctx.lineTo(-2, -13);
  ctx.stroke();
  ctx.strokeStyle = '#8da2bf';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(22, -1); ctx.lineTo(13, -13); ctx.lineTo(-6, -15);
  ctx.moveTo(22, 1); ctx.lineTo(13, 13); ctx.lineTo(-6, 15);
  ctx.moveTo(14, -4); ctx.lineTo(26, -10); ctx.moveTo(14, 4); ctx.lineTo(26, 10);
  ctx.stroke();
  ctx.restore();
}

function drawCutter(ctx, e) {
  // VOLT-CUTTER: acid-yellow twin serrated
  drawShadow(ctx, e.x, e.y, 21, 7);
  ctx.save();
  ctx.translate(e.x, e.y);
  ctx.rotate(e.angle);
  ctx.scale(1.3, 1.3);
  const grad = ctx.createLinearGradient(0, -11, 0, 11);
  grad.addColorStop(0, '#f2ff7a');
  grad.addColorStop(0.5, ENEMIES.cutter.color);
  grad.addColorStop(1, '#9db300');
  outline(ctx, 3);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(16, 0);
  ctx.lineTo(-10, -11);
  ctx.lineTo(-14, 0);
  ctx.lineTo(-10, 11);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = '#14171c';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-12, 0);
  ctx.lineTo(12, 0);
  ctx.stroke();
  ctx.strokeStyle = '#ffe95a';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-12, 0);
  ctx.lineTo(12, 0);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.6)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(12, -4);
  ctx.lineTo(-8, -10);
  ctx.stroke();
  ctx.fillStyle = '#ffe95a';
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(2, s * 4);
    ctx.lineTo(22, s * 12);
    ctx.lineTo(22, s * 3);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 4; i++) {
    const my = -9 + i * 6;
    ctx.beginPath();
    ctx.moveTo(16, my - 3);
    ctx.lineTo(26, my);
    ctx.lineTo(16, my + 3);
    ctx.closePath();
    ctx.fill();
  }
  ctx.strokeStyle = '#eafcff';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(22, -8);
  ctx.lineTo(27, -5);
  ctx.lineTo(23, -2);
  ctx.moveTo(22, 8);
  ctx.lineTo(27, 5);
  ctx.lineTo(23, 2);
  ctx.stroke();
  ctx.fillStyle = '#0b0e14';
  ctx.beginPath();
  ctx.arc(2, -4, 2.5, 0, Math.PI * 2);
  ctx.arc(2, 4, 2.5, 0, Math.PI * 2);
  ctx.fill();
  // Crackling yellow-red mandible surge
  if (e.lunging) {
    ctx.save();
    SH(ctx, '#ff3b1e', 10);
    ctx.fillStyle = '#ffb02e';
    ctx.beginPath();
    ctx.arc(20, 0, 4 + Math.sin(e.t * 20) * 1.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = '#ff3b1e';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(18, -6);
    ctx.lineTo(24, -2);
    ctx.lineTo(19, 2);
    ctx.lineTo(25, 6);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(18, 6);
    ctx.lineTo(24, 2);
    ctx.lineTo(19, -2);
    ctx.lineTo(25, -6);
    ctx.stroke();
  }
  ctx.restore();
}

function drawRam(ctx, e) {
  // ANVIL-RAM: gunmetal flank armor, twin
  drawShadow(ctx, e.x, e.y, 26, 8);
  ctx.save();
  ctx.translate(e.x, e.y);
  ctx.rotate(e.angle);
  ctx.scale(1.3, 1.3);
  const grad = ctx.createLinearGradient(0, -14, 0, 14);
  grad.addColorStop(0, '#ffb066');
  grad.addColorStop(0.5, ENEMIES.ram.color);
  grad.addColorStop(1, '#a34a00');
  outline(ctx, 3);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(22, 0);
  ctx.lineTo(8, -14);
  ctx.lineTo(-14, -12);
  ctx.lineTo(-18, 0);
  ctx.lineTo(-14, 12);
  ctx.lineTo(8, 14);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#2a3342';
  ctx.strokeStyle = '#4a566b';
  ctx.lineWidth = 1.5;
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(6, s * 13);
    ctx.lineTo(-12, s * 11);
    ctx.lineTo(-12, s * 6);
    ctx.lineTo(6, s * 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  for (const sy of [-14, 6]) {
    ctx.fillStyle = '#3a3f4a';
    ctx.fillRect(-16, sy, 7, 10);
    ctx.save();
    SH(ctx, '#ff7a1a', 10);
    ctx.fillStyle = '#ff7a1a';
    ctx.fillRect(-16, sy, 7, 4);
    ctx.restore();
    ctx.fillStyle = '#fff3c4';
    ctx.fillRect(-16, sy, 7, 1.5);
  }
  // Afterburner jet plumes while
  if (e.state === 'aim' || e.state === 'charge') {
    ctx.save();
    ctx.globalAlpha = 0.85;
    for (const py of [-9, 11]) {
      const pg = ctx.createLinearGradient(-16, py, -42, py);
      pg.addColorStop(0, 'rgba(255,243,196,0.95)');
      pg.addColorStop(0.5, 'rgba(255,122,26,0.7)');
      pg.addColorStop(1, 'rgba(255,90,31,0)');
      ctx.fillStyle = pg;
      ctx.beginPath();
      ctx.moveTo(-16, py - 3.5); ctx.lineTo(-42, py); ctx.lineTo(-16, py + 3.5);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
  ctx.fillStyle = '#3a1c05';
  ctx.beginPath();
  ctx.moveTo(22, 0);
  ctx.lineTo(10, -7);
  ctx.lineTo(10, 7);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#c8ccd4';
  ctx.strokeStyle = '#2a3342';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(13, -11);
  ctx.lineTo(22, -11); ctx.lineTo(18, -7); ctx.lineTo(22, -4);
  ctx.lineTo(18, 0); ctx.lineTo(22, 4); ctx.lineTo(18, 7);
  ctx.lineTo(22, 11); ctx.lineTo(13, 11);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#3a1c05';
  for (const rx of [-6, 0, 6]) {
    ctx.beginPath();
    ctx.arc(rx, 0, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawMortar(ctx, e) {
  // KILN-MORTAR: dark-iron octagonal
  drawShadow(ctx, e.x, e.y, 25, 8);
  ctx.save();
  ctx.translate(e.x, e.y);
  ctx.rotate(e.angle);
  ctx.scale(1.3, 1.3);
  outline(ctx, 3);
  ctx.fillStyle = '#2a2f3a';
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const px = Math.cos(a) * 20, py = Math.sin(a) * 20;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 17, Math.PI * 0.9, Math.PI * 1.6);
  ctx.stroke();
  const grad = ctx.createRadialGradient(-4, -6, 2, 0, 0, 16);
  grad.addColorStop(0, '#e0aa6a');
  grad.addColorStop(0.55, ENEMIES.mortar.color);
  grad.addColorStop(1, '#7a5228');
  outline(ctx, 3);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, 15, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#3a2c00';
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * 11, Math.sin(a) * 11, 1.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 10, Math.PI * 1.1, Math.PI * 1.7);
  ctx.stroke();
  ctx.fillStyle = '#6d4c26';
  ctx.fillRect(6, -5, 16, 10);
  // Recessed molten mortar bore: dark
  ctx.fillStyle = '#1a0d05';
  ctx.beginPath();
  ctx.arc(22, 0, 5.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  SH(ctx, '#ff7a1a', 8);
  ctx.fillStyle = '#ff7a1a';
  ctx.beginPath();
  ctx.arc(22, 0, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  if (e.lobArc) { ctx.fillStyle = '#fff3c4'; ctx.beginPath(); ctx.arc(22, 0, 2.5, 0, Math.PI * 2); ctx.fill(); }
  ctx.strokeStyle = '#ff7a1a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(22, 0, 7, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 0.3;
  ctx.fillStyle = '#8a8a8a';
  ctx.beginPath();
  ctx.arc(27, -7, 3, 0, Math.PI * 2);
  ctx.arc(31, -11, 2.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.strokeStyle = '#4a3a28';
  ctx.lineWidth = 5;
  for (const [x1, y1, x2, y2] of [[-6, -12, -20, -20], [-6, 12, -20, 20], [2, -12, 12, -20], [2, 12, 12, 20]]) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.fillStyle = '#ffd23e';
    ctx.fillRect((x1 + x2) / 2 - 2.5, (y1 + y2) / 2 - 2.5, 5, 5);
  }
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(6, -4, 2.5, 0, Math.PI * 2);
  ctx.arc(6, 4, 2.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawWarden(ctx, e) {
  // Rev 14: WARDEN x1.45 — 122 px
  drawShadow(ctx, e.x, e.y, 66, 18);
  ctx.save();
  ctx.translate(e.x, e.y);
  // Faint white under-shadow so the dark
  ctx.globalAlpha = 0.2;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.ellipse(0, 0, 84, 50, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.scale(1.8, 1.8);
  // Shield arcs (world angles, before
  for (let i = 0; i < 2; i++) {
    const a0 = e.shieldA + i * Math.PI;
    ctx.strokeStyle = '#3a4358';
    ctx.lineWidth = 11;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0, 42, a0, a0 + Math.PI * 0.7);
    ctx.stroke();
    ctx.strokeStyle = '#d7e0ec';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(0, 0, 42, a0, a0 + Math.PI * 0.7);
    ctx.stroke();
    ctx.globalAlpha = 0.3;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 45, a0, a0 + Math.PI * 0.7);
    ctx.stroke();
    ctx.globalAlpha = 1;
    for(const [r,c,w] of [[47.5,'#eef5ff',1.5],[37,'rgba(255,148,66,0.45)',2]]){ctx.strokeStyle=c;ctx.lineWidth=w;ctx.beginPath();ctx.arc(0,0,r,a0,a0+Math.PI*0.7);ctx.stroke();}
  }
  // Crackling plasma arcs spanning the two
  for (let i = 0; i < 2; i++) {
    const g0 = e.shieldA + i * Math.PI + Math.PI * 0.7;
    const g1 = e.shieldA + (i + 1) * Math.PI;
    drawLightningBolt(ctx, Math.cos(g0) * 42, Math.sin(g0) * 42,
      Math.cos(g1) * 42, Math.sin(g1) * 42, mulberry32(0xb055 + i), '#ff8a3d', 2, 6);
  }
  ctx.rotate(e.angle);
  const grad = ctx.createLinearGradient(0, -34, 0, 34);
  grad.addColorStop(0, '#4a566b');
  grad.addColorStop(0.5, '#2a3342');
  grad.addColorStop(1, '#1c2330');
  outline(ctx, 3);
  ctx.fillStyle = grad;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const px = Math.cos(a) * 34;
    const py = Math.sin(a) * 34;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-17, -29);
  ctx.lineTo(17, -29);
  ctx.stroke();
  // 6 bolted shoulder ribs with brass trim
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    ctx.strokeStyle = 'rgba(0,0,0,0.4)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 12, Math.sin(a) * 12);
    ctx.lineTo(Math.cos(a) * 30, Math.sin(a) * 30);
    ctx.stroke();
    ctx.fillStyle = '#d89b2b';
    ctx.beginPath();
    ctx.arc(Math.cos(a) * 28, Math.sin(a) * 28, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.save();
  SH(ctx, '#ff7a1a', 8);
  ctx.strokeStyle = '#ff7a1a';
  ctx.lineWidth = 2;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 30, Math.sin(a) * 30);
    ctx.lineTo(Math.cos(a) * 33, Math.sin(a) * 33);
    ctx.stroke();
  }
  ctx.restore();
  // Twin glowing furnace exhaust vents on
  ctx.save();
  SH(ctx, '#ff7a1a', 8);
  ctx.fillStyle = '#ff7a1a';
  for (const vy of [-13, 11]) {
    for (const dy of [-4, 0, 4]) {
      ctx.fillRect(-32, vy + dy - 1.2, 8, 2.5);
    }
  }
  ctx.restore();
  // Exposed amber rear core (angle PI, the
  ctx.save();
  ctx.strokeStyle = '#ff7a1a';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  for (let i = -2; i <= 2; i++) {
    const fa = Math.PI + i * 0.28;
    ctx.beginPath();
    ctx.moveTo(-20.8 + Math.cos(fa) * 12, Math.sin(fa) * 12);
    ctx.lineTo(-20.8 + Math.cos(fa) * 16, Math.sin(fa) * 16);
    ctx.stroke();
  }
  ctx.restore();
  // Plasma heat arcs around the rear core.
  ctx.save();
  ctx.globalAlpha = 0.6;
  ctx.strokeStyle = '#ff7a1a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(-20.8, 0, 15, Math.PI - 0.9, Math.PI + 0.9);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(-20.8, 0, 19, Math.PI - 0.7, Math.PI + 0.7);
  ctx.stroke();
  ctx.restore();
  ctx.save();
  ctx.strokeStyle = PAL.outline;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(-20.8, 0, 11.6, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
  ctx.save();
  SH(ctx, '#ff7a1a', 18 + Math.sin(e.t * 6) * 6);
  ctx.fillStyle = '#ffb02e';
  ctx.beginPath();
  ctx.arc(-20.8, 0, 10.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#fff3c4';
  ctx.beginPath();
  ctx.arc(-20.8, 0, 6.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(-20.8, 0, 3.6, 0, Math.PI * 2);
  ctx.fill();
  // White-gold overload corona on the rear
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const cg = ctx.createRadialGradient(-20.8, 0, 2, -20.8, 0, 26);
  cg.addColorStop(0, 'rgba(255,243,196,0.85)');
  cg.addColorStop(0.5, 'rgba(255,210,62,0.35)');
  cg.addColorStop(1, 'rgba(255,210,62,0)');
  ctx.fillStyle = cg;
  ctx.beginPath(); ctx.arc(-20.8, 0, 26, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < e.hp; i++) {
    ctx.fillRect(-12 + i * 5, -22, 3, 5);
  }
  ctx.restore();
  for (const s of [-1, 1]) {
    const a = e.angle + s * 0.785, ca = Math.cos(a), sa = Math.sin(a);
    const mx = e.x + ca * 88, my = e.y + sa * 88;
    ctx.save();
    const mg = ctx.createRadialGradient(mx, my, 1, mx, my, 16);
    mg.addColorStop(0, 'rgba(255,243,196,0.9)');
    mg.addColorStop(0.45, 'rgba(255,138,61,0.45)');
    mg.addColorStop(1, 'rgba(255,138,61,0)');
    ctx.fillStyle = mg;
    ctx.beginPath(); ctx.arc(mx, my, 16, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(mx, my, 4, 0, Math.PI * 2); ctx.fill();
    cometTail(ctx, e.x + ca * 135, e.y + sa * 135, a, 50);
    ctx.save(); SH(ctx, '#ff8a3d', 18);
    ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.arc(e.x + ca * 135, e.y + sa * 135, 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(e.x + ca * 135, e.y + sa * 135, 4, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  // Rev 19: third barrage orb, free-flying
  const bx3 = 580, by3 = 360;
  const a3 = Math.atan2(by3 - e.y, bx3 - e.x);
  ctx.save(); cometTail(ctx, bx3, by3, a3, 65); ctx.restore();
  for (let i = 0; i < 3; i++) {
    const sd = 20 + i * 18, so = (i % 2 ? 1 : -1) * (3 + i * 2);
    const sx = bx3 - Math.cos(a3) * sd + Math.cos(a3 + Math.PI / 2) * so;
    const sy = by3 - Math.sin(a3) * sd + Math.sin(a3 + Math.PI / 2) * so;
    ctx.save(); SH(ctx, '#ff8a3d', 8);
    ctx.fillStyle = i === 1 ? '#ffffff' : '#ffd166';
    ctx.beginPath(); ctx.arc(sx, sy, 2.2, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  ctx.save(); SH(ctx, '#ff8a3d', 16);
  ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.arc(bx3, by3, 10, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(bx3, by3, 4.5, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  // Boss HP bar: Rev 14 commanding 210x26
  ctx.save();
  const bw = 210, bh = 26, bx = e.x - bw / 2, by = e.y - 132;
  ctx.fillStyle = '#0a0e17';
  ctx.beginPath();
  ctx.roundRect(bx - 2, by - 2, bw + 4, bh + 4, 3);
  ctx.fill();
  ctx.strokeStyle = '#3a4358';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.strokeStyle = '#a8863a'; ctx.beginPath(); ctx.roundRect(bx - 3, by - 3, bw + 6, bh + 6, 4); ctx.stroke();
  for (let i = 0; i < 6; i++) {
    const sx = bx + 3 + i * ((bw - 6) / 6);
    ctx.fillStyle = i < e.hp ? (i < 2 ? '#ff3b4e' : '#ffb02e') : '#232938';
    ctx.fillRect(sx, by + 2, (bw - 6) / 6 - 2, bh - 4);
    if (i >= e.hp) { ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(sx, by + 2, (bw - 6) / 6 - 2, 1); }
  }
  const sg = ctx.createLinearGradient(0, by + 2, 0, by + 10); sg.addColorStop(0, 'rgba(255,255,255,0.28)'); sg.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = sg; ctx.fillRect(bx + 3, by + 2, ((bw - 6) / 6) * e.hp - 2, 8);
  ctx.fillStyle = '#ffd166';
  ctx.font = F(800, 13);
  ctx.textAlign = 'center';
  ctx.fillText('FURNACE WARDEN', e.x, by - 9);
  ctx.restore();
}

function drawEnemyByType(ctx, e) {
  if (e.type === 'beetle') drawBeetle(ctx, e);
  else if (e.type === 'cutter') drawCutter(ctx, e);
  else if (e.type === 'ram') drawRam(ctx, e);
  else if (e.type === 'mortar') drawMortar(ctx, e);
  else if (e.type === 'warden') drawWarden(ctx, e);
}

// Sliced enemy: two bisected halves
function drawBisected(ctx, G, e) {
  const fx = G.shearFx;
  if (!fx) {
    // No shear context: fall back to the
    ctx.save();
    ctx.globalAlpha = 0.85;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(e.x, e.y, e.r + 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    drawEnemyByType(ctx, e);
    return;
  }
  const dx = fx.x2 - fx.x1;
  const dy = fx.y2 - fx.y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const ax = dx / len;
  const ay = dy / len;
  const theta = Math.atan2(ny, nx);
  const SPLIT = 16;
  for (const s of [1, -1]) {
    const hx = e.x + nx * s * SPLIT;
    const hy = e.y + ny * s * SPLIT;
    ctx.save();
    // True bisection: clip about the
    ctx.translate(hx, hy);
    ctx.rotate(theta + (s === 1 ? 0 : Math.PI));
    ctx.beginPath();
    ctx.rect(0, -2000, 2000, 4000);
    ctx.clip();
    ctx.rotate(-(theta + (s === 1 ? 0 : Math.PI)));
    ctx.translate(-hx, -hy);
    drawEnemyByType(ctx, { ...e, x: hx, y: hy });
    ctx.restore();
  }
  // White-hot molten slash along the cut
  ctx.save();
  SH(ctx, '#ff7a1a', 10);
  const seed = ((e.x * 31 + e.y * 17) >>> 0);
  const gf = [0.82, 1.15, 0.95][seed % 3];
  drawLightningBolt(ctx, e.x - ax * (e.r + 6) * gf, e.y - ay * (e.r + 6) * gf,
    e.x + ax * (e.r + 30) * gf, e.y + ay * (e.r + 30) * gf, mulberry32(seed), '#ffd166', 4, 3);
  drawLightningBolt(ctx, e.x - ax * (e.r + 6) * gf, e.y - ay * (e.r + 6) * gf,
    e.x + ax * (e.r + 30) * gf, e.y + ay * (e.r + 30) * gf, mulberry32(seed), '#ffffff', 1.5, 3);
  ctx.restore();
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.translate(e.x, e.y);
  ctx.rotate(Math.atan2(ay, ax));
  // Cutter cores 15% tighter (Rev 13):
  const tight = e.type === 'cutter' ? 0.85 : 1;
  ctx.scale(1.6 * gf * tight, 0.85 * tight);
  const cg = ctx.createRadialGradient(0, 0, 1, 0, 0, 14);
  cg.addColorStop(0, 'rgba(255,243,196,0.9)');
  cg.addColorStop(0.5, 'rgba(255,243,196,0.8)');
  cg.addColorStop(1, 'rgba(255,243,196,0)');
  ctx.fillStyle = cg;
  ctx.beginPath();
  ctx.arc(0, 0, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// Thrust wake (Rev 11): one soft tapered
function drawWake(ctx, e) {
  const bx = Math.cos(e.angle), by = Math.sin(e.angle);
  const px = -by, py = bx;
  const rgb = e.type === 'beetle' ? '255,122,26' : '255,233,90';
  const len = e.type === 'beetle' ? 24 : 32;
  const bw = e.type === 'cutter' ? 5 : 4;
  const x0 = e.x - bx * (e.r + 2), y0 = e.y - by * (e.r + 2);
  const tx = x0 - bx * len, ty = y0 - by * len;
  const g = ctx.createLinearGradient(x0, y0, tx, ty);
  g.addColorStop(0, `rgba(${rgb},0.55)`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  ctx.save();
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(x0 + px * bw, y0 + py * bw);
  ctx.lineTo(tx, ty);
  ctx.lineTo(x0 - px * bw, y0 - py * bw);
  ctx.closePath();
  ctx.fill();
  const hx = x0 - bx * len * 0.55, hy = y0 - by * len * 0.55;
  const hg = ctx.createLinearGradient(x0, y0, hx, hy);
  hg.addColorStop(0, 'rgba(255,243,196,0.7)');
  hg.addColorStop(1, 'rgba(255,243,196,0)');
  ctx.fillStyle = hg;
  ctx.beginPath();
  ctx.moveTo(x0 + px * 1.8, y0 + py * 1.8);
  ctx.lineTo(hx, hy);
  ctx.lineTo(x0 - px * 1.8, y0 - py * 1.8);
  ctx.closePath();
  ctx.fill();
  if (e.type === 'beetle') { ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.moveTo(x0 - bx * 7 + px * 1.4, y0 - by * 7 + py * 1.4); ctx.lineTo(x0 - bx * 15, y0 - by * 15); ctx.lineTo(x0 - bx * 7 - px * 1.4, y0 - by * 7 - py * 1.4); ctx.closePath(); ctx.fill(); }
  if (e.type === 'cutter') { for (const [c, a, b, w] of [['#ffd166', 7, 18, 1.4], ['#fff2a8', 8, 15, 0.8]]) { ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(x0 - bx * a + px * w, y0 - by * a + py * w); ctx.lineTo(x0 - bx * b, y0 - by * b); ctx.lineTo(x0 - bx * a - px * w, y0 - by * a - py * w); ctx.closePath(); ctx.fill(); } }
  ctx.restore();
}

export function drawEnemies(ctx, G) {
  for (const e of G.enemies) {
    if (e.dead) continue;
    if (e.dying) {
      drawBisected(ctx, G, e);
      continue;
    }
    // Hatch telegraph: amber pulsing
    if (e.state === 'enter') {
      const pulse = 0.5 + 0.5 * Math.sin(e.t * 12);
      ctx.save();
      ctx.globalAlpha = 0.35 + 0.45 * pulse;
      ctx.strokeStyle = PAL.wireAmber;
      ctx.lineWidth = 3;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.r + 10, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      continue;
    }
    if (e.flash > 0) {
      ctx.save();
      ctx.globalAlpha = 0.7;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.r + 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    if (G.state === 'play' && (e.type === 'beetle' || e.type === 'cutter')) drawWake(ctx, e);
    drawEnemyByType(ctx, e);
  }
}

export function drawCores(ctx, G) {
  for (const c of G.cores) {
    const pulse = 0.85 + 0.15 * Math.sin(c.t * 8);
    ctx.save();
    ctx.globalAlpha = pulse;
    SH(ctx, PAL.gold, 10);
    ctx.fillStyle = PAL.gold;
    outline(ctx, 2);
    ctx.beginPath();
    ctx.moveTo(c.x, c.y - 9);
    ctx.lineTo(c.x + 7, c.y);
    ctx.lineTo(c.x, c.y + 9);
    ctx.lineTo(c.x - 7, c.y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}

export function drawPlayer(ctx, G) {
  const p = G.player;
  if (p.dead) return;
  if (p.grazeT > 0) {
    ctx.save();
    ctx.globalAlpha = clamp(p.grazeT * 1.6, 0, 0.85);
    ctx.strokeStyle = PAL.wire;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(p.x, p.y, GRAZE_HALO, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  if (p.invulnT > 0.15 && p.dashT <= 0) {
    ctx.save();
    ctx.globalAlpha = 0.35 + 0.25 * Math.sin(G.t * 18);
    ctx.strokeStyle = PAL.wire;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r + 8, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  if (p.dashCd > 0) {
    const frac = 1 - p.dashCd / 1.4;
    ctx.save();
    ctx.strokeStyle = '#2b6cff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r + 13, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac);
    ctx.stroke();
    ctx.restore();
  }
  // Fuse-Dash afterimage ribbon: glowing
  if (p.trail && p.trail.length > 0) {
    for (let i = p.trail.length - 1; i >= 0; i--) {
      const tr = p.trail[i];
      const a = 0.65 - i * 0.22;
      ctx.save();
      ctx.translate(tr.x, tr.y);
      ctx.rotate(tr.angle);
      ctx.scale(1.3, 1.3);
      ctx.globalAlpha = Math.max(0.2, a);
      ctx.fillStyle = '#2563eb';
      ctx.beginPath();
      ctx.moveTo(20, 0);
      ctx.lineTo(-12, -13);
      ctx.lineTo(-17, -6);
      ctx.lineTo(-17, 6);
      ctx.lineTo(-12, 13);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = Math.max(0.2, a);
      ctx.strokeStyle = '#38d9ff';
      ctx.lineWidth = 2;
      SH(ctx, '#38d9ff', 8);
      ctx.stroke();
      ctx.restore();
    }
  }
  drawShadow(ctx, p.x, p.y, 25, 9);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.angle);
  ctx.scale(1.43, 1.43);
  if (p.invulnT > 0 && Math.floor(G.t * 14) % 2 === 0) ctx.globalAlpha = 0.45;
  // Hover-clamp rig: ivory hull, cobalt
  outline(ctx, 3);
  const grad = ctx.createLinearGradient(0, -13, 0, 13);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.55, PAL.player);
  grad.addColorStop(1, '#b9c4d6');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(20, 0);
  ctx.lineTo(-12, -13);
  ctx.lineTo(-17, -6);
  ctx.lineTo(-17, 6);
  ctx.lineTo(-12, 13);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.8)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(16, -4);
  ctx.lineTo(-10, -11);
  ctx.stroke();
  // Rev 17: bright electric-cyan metallic
  ctx.save();
  SH(ctx, '#4ef2ff', 6);
  ctx.strokeStyle = '#4ef2ff';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(16, -4);
  ctx.lineTo(-10, -11);
  ctx.stroke();
  ctx.restore();
  ctx.fillStyle = PAL.playerCobalt;
  ctx.fillRect(-8, -4, 18, 8);
  ctx.fillStyle = '#7db4ff';
  ctx.fillRect(-8, -4, 18, 2);
  ctx.fillStyle = PAL.railBrass;
  ctx.fillRect(12, -8, 6, 5);
  ctx.fillRect(12, 3, 6, 5);
  ctx.fillStyle = '#d8a24a';
  ctx.fillRect(13, -11, 7, 3);
  ctx.fillRect(13, 8, 7, 3);
  ctx.save();
  SH(ctx, '#4ef2ff', 6);
  ctx.fillStyle = '#4ef2ff';
  ctx.fillRect(19, -11, 2, 3);
  ctx.fillRect(19, 8, 2, 3);
  ctx.restore();
  ctx.fillStyle = '#9fd8ff';
  ctx.beginPath();
  ctx.ellipse(8, 0, 5, 3.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#0b0e14';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // Twin rear thruster nozzles with blue
  for (const s of [-1, 1]) {
    ctx.fillStyle = '#3a4556';
    ctx.fillRect(-20, s * 6 - 2, 4, 4);
    ctx.save();
    ctx.globalAlpha = 0.95;
    SH(ctx, '#4ef2ff', 6);
    ctx.fillStyle = '#4ef2ff';
    ctx.beginPath();
    ctx.moveTo(-20, s * 6 - 2);
    ctx.lineTo(-36, s * 6);
    ctx.lineTo(-20, s * 6 + 2);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(-20, s * 6 - 1);
    ctx.lineTo(-33, s * 6);
    ctx.lineTo(-20, s * 6 + 1);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(6, -3, 2.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // Shattered chassis (game over) is drawn
}
