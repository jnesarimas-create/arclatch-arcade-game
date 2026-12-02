// hud.js — persistent top arcade HUD + attract & Game Over plaques.
// HUD invariant (ALL 4 shots): Score at the top, Wave number, Lives + Credits corner.
import { COMBO_FUSE_MAX, HUD_H, PAL, multLabel } from './constants.js';
import { formatScore } from './scoring.js';

function diamonds(ctx, x, y, lives) {
  for (let i = 0; i < 3; i++) {
    const dx = x + i * 28;
    const filled = i < lives;
    ctx.save();
    ctx.translate(dx, y);
    ctx.rotate(Math.PI / 4);
    if (filled) {
      ctx.shadowColor = '#4ef2ff';
      ctx.shadowBlur = 8;
    }
    ctx.fillStyle = filled ? '#4ef2ff' : '#2a3247';
    ctx.strokeStyle = filled ? '#0b0e14' : '#1a2030';
    ctx.lineWidth = 2;
    const s = 9;
    ctx.fillRect(-s, -s, s * 2, s * 2);
    ctx.strokeRect(-s, -s, s * 2, s * 2);
    ctx.restore();
  }
}

export function drawHUD(ctx, G) {
  const s = G.scoring;
  // Top bar: 72 px riveted gunmetal arcade bezel with a brass underside rule.
  const barGrad = ctx.createLinearGradient(0, 0, 0, HUD_H);
  barGrad.addColorStop(0, '#1b2231');
  barGrad.addColorStop(0.55, '#0d111a');
  barGrad.addColorStop(1, '#080a10');
  ctx.fillStyle = barGrad;
  ctx.fillRect(0, 0, 1280, HUD_H);
  ctx.fillStyle = PAL.hudBrass;
  ctx.fillRect(0, HUD_H - 2, 1280, 2);
  // Bezel rivets along the top edge.
  for (let x = 14; x <= 1266; x += 160) {
    ctx.fillStyle = '#0b0e14';
    ctx.beginPath();
    ctx.arc(x, 7, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#5a6a86';
    ctx.beginPath();
    ctx.arc(x - 1, 6, 1.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Top-Left: SCORE label + 36 px bold tabular numerals in a recessed dark
  // LED well, + compact HI in its own well.
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = PAL.dim;
  ctx.font = '700 13px Trebuchet MS, Verdana, sans-serif';
  ctx.fillText('SCORE', 28, 22);
  ctx.fillStyle = '#05070c';
  ctx.strokeStyle = '#232938';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(20, 28, 170, 36, 5);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 36px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillText(formatScore(s.score), 28, 58);
  ctx.fillStyle = PAL.dim;
  ctx.font = '700 13px Trebuchet MS, Verdana, sans-serif';
  ctx.fillText('HI', 200, 22);
  ctx.fillStyle = '#05070c';
  ctx.beginPath();
  ctx.roundRect(194, 28, 96, 36, 5);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ffd23e';
  ctx.font = '700 20px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillText(formatScore(Math.max(s.hi, s.score)), 202, 54);

  // Top-Center: beveled WAVE plate + Voltage Multiplier pill + segmented
  // Combo Fuse meter beneath (8 glowing segments). Rev 5: 4–6 px cleaner
  // internal vertical spacing so the fuse bar sits fully above the yellow
  // divider line (Rev 4 fuse at y 67–71 overlapped the divider at y 70).
  const waveText = `WAVE ${String(G.waves.wave).padStart(2, '0')}`;
  ctx.textAlign = 'center';
  const plateGrad = ctx.createLinearGradient(0, 8, 0, 36);
  plateGrad.addColorStop(0, '#2a3448');
  plateGrad.addColorStop(1, '#141a26');
  ctx.fillStyle = plateGrad;
  ctx.strokeStyle = PAL.hudBrass;
  ctx.lineWidth = 2;
  const bw = 170;
  ctx.beginPath();
  ctx.roundRect(640 - bw / 2, 8, bw, 28, 6);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(640 - bw / 2 + 6, 10);
  ctx.lineTo(640 + bw / 2 - 6, 10);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 26px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillText(waveText, 640, 30);
  // Voltage pill.
  const multText = multLabel(s.mult);
  const over = s.mult >= 10;
  ctx.fillStyle = over ? '#ffd23e' : '#12303a';
  ctx.strokeStyle = over ? '#ffffff' : '#4ef2ff';
  ctx.beginPath();
  ctx.roundRect(640 - 78, 40, 156, 20, 10);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = over ? '#3a2c00' : '#4ef2ff';
  ctx.font = '700 13px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillText(multText, 640, 55);
  // Segmented Combo Fuse meter beneath the pill (y 63–66, divider at 70).
  if (s.fuseT > 0) {
    const lit = Math.round((s.fuseT / COMBO_FUSE_MAX) * 8);
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = i < lit ? (over ? '#ffd23e' : '#4ef2ff') : '#1a2030';
      ctx.fillRect(640 - 78 + i * 20, 63, 18, 3);
    }
  }

  // Top-Right: LIVES label left of the diamonds + CREDITS pill in recessed
  // slot plates. Rev 5: LIVES in crisp #b8c7e0 13 px bold caps LEFT of the
  // three cyan diamonds (Rev 4 put a tiny grey LIVES at the far right).
  // Sized for 256x160 thumbnail legibility: 18 px glowing diamonds,
  // 18 px CREDITS readout in high-contrast #05080f wells.
  ctx.fillStyle = '#05070c';
  ctx.strokeStyle = '#232938';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(1108, 8, 144, 34, 5);
  ctx.fill();
  ctx.stroke();
  ctx.textAlign = 'left';
  ctx.fillStyle = '#b8c7e0';
  ctx.font = '700 13px Trebuchet MS, Verdana, sans-serif';
  ctx.fillText('LIVES', 1116, 28);
  diamonds(ctx, 1180, 27, G.player.lives);
  ctx.fillStyle = '#05080f';
  ctx.strokeStyle = PAL.hudBrass;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(1108, 44, 144, 26, 9);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ffd23e';
  ctx.font = '700 18px "Trebuchet MS", Verdana, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`CREDITS ${String(G.player.credits).padStart(2, '0')}`, 1180, 64);
  ctx.textAlign = 'left';

  // Bottom steel rail: machined 24 px control strip (keyboard + mouse).
  const stripGrad = ctx.createLinearGradient(0, 776, 0, 800);
  stripGrad.addColorStop(0, '#1a2030');
  stripGrad.addColorStop(1, '#0d111a');
  ctx.fillStyle = stripGrad;
  ctx.fillRect(0, 776, 1280, 24);
  ctx.fillStyle = PAL.hudBrass;
  ctx.fillRect(0, 776, 1280, 1);
  ctx.fillStyle = '#0b0e14';
  for (const x of [10, 1270]) {
    ctx.beginPath();
    ctx.arc(x, 788, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.textAlign = 'center';
  ctx.fillStyle = '#c8a24a';
  ctx.font = '700 13px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillText('WASD MOVE  •  LMB PIN  •  RMB / SPACE SNAP  •  SHIFT DASH  •  R RESTART', 640, 793);
  ctx.textAlign = 'left';
}

export function drawAttract(ctx, G) {
  ctx.save();
  ctx.fillStyle = 'rgba(13,17,26,0.72)';
  ctx.fillRect(0, HUD_H, 1280, 800 - HUD_H);
  ctx.textAlign = 'center';
  // Title.
  ctx.fillStyle = '#4ef2ff';
  ctx.font = '700 84px "Trebuchet MS", Verdana, sans-serif';
  ctx.lineWidth = 8;
  ctx.strokeStyle = PAL.outline;
  ctx.strokeText('ARCLATCH', 640, 300);
  ctx.fillText('ARCLATCH', 640, 300);
  ctx.fillStyle = '#ffd23e';
  ctx.font = '700 26px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillText('HIGH-VOLTAGE FOUNDRY ARCADE', 640, 344);
  // How to play (one rule in ten seconds).
  ctx.fillStyle = '#f4f7fb';
  ctx.font = '700 20px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillText('CLICK to plant Anchor Pins  •  SPACE to snap the Arc-Wire  •  SHIFT to dash', 640, 420);
  ctx.fillStyle = PAL.dim;
  ctx.font = '400 17px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillText('Slice enemies on the wire. Longer wires and hotter charges pay more. Graze for +150.', 640, 452);
  ctx.fillText('WASD / Arrows to move  •  R to restart  •  P to pause', 640, 480);
  // Blinking start prompt.
  if (Math.floor(G.t * 1.6) % 2 === 0) {
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 24px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillText('— CLICK OR PRESS SPACE TO START —', 640, 560);
  }
  ctx.fillStyle = PAL.dim;
  ctx.font = '400 15px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillText(`HI ${formatScore(G.scoring.hi)}`, 640, 620);
  ctx.restore();
}

export function drawPause(ctx, G) {
  ctx.save();
  ctx.fillStyle = 'rgba(13,17,26,0.6)';
  ctx.fillRect(0, HUD_H, 1280, 800 - HUD_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 44px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillText('PAUSED', 640, 400);
  ctx.fillStyle = PAL.dim;
  ctx.font = '400 18px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillText('P / Esc to resume  •  R to restart', 640, 440);
  ctx.restore();
}

export function drawGameOver(ctx, G) {
  const s = G.scoring;
  // Frozen kill frame beneath is already drawn; dim it with a radial
  // spotlight cutout over the fatal collision point (160 px radius at only
  // 10% dim near the kill point so the wreck stays bright next to the card.
  const p = G.player;
  ctx.save();
  const dimGrad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, 340);
  dimGrad.addColorStop(0, 'rgba(8,10,16,0.10)');
  dimGrad.addColorStop(160 / 340, 'rgba(8,10,16,0.10)');
  dimGrad.addColorStop(1, 'rgba(8,10,16,0.35)');
  ctx.fillStyle = dimGrad;
  ctx.fillRect(0, HUD_H, 1280, 800 - HUD_H);
  // Warm blast bounce glow on the steel tile under the impact point (Rev 12).
  const bg2 = ctx.createRadialGradient(p.x, p.y, 4, p.x, p.y, 85);
  bg2.addColorStop(0, 'rgba(255,122,26,0.16)');
  bg2.addColorStop(1, 'rgba(255,122,26,0)');
  ctx.fillStyle = bg2;
  ctx.beginPath();
  ctx.arc(p.x, p.y, 85, 0, Math.PI * 2);
  ctx.fill();
  // Shattered chassis at the rammer's nose (Rev 9: shards flung leftward
  // along the charge vector, scaled 1.55x past the flash core).
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.scale(1.55, 1.55);
  const shards = [
    [[-50, -18], [-36, -24], [-30, -14], [-38, -8], [-32, -2], [-40, 6], [-50, 0]],
    [[-42, 24], [-24, 20], [-18, 32], [-34, 38]],
    [[-20, -40], [-6, -44], [0, -32], [-14, -30]],
    [[24, 26], [36, 20], [40, 32], [28, 36]],
  ];
  for (const poly of shards) {
    ctx.beginPath();
    ctx.moveTo(poly[0][0], poly[0][1]);
    for (let i = 1; i < poly.length; i++) ctx.lineTo(poly[i][0], poly[i][1]);
    ctx.closePath();
    ctx.fillStyle = '#f4f7fb';
    ctx.strokeStyle = '#2b6cff';
    ctx.lineWidth = 2;
    ctx.fill();
    ctx.stroke();
  }
  // Flame triangles, biased left along the momentum vector.
  ctx.fillStyle = '#ff7a1a';
  for (const [x1, y1, x2, y2, x3, y3] of [[-34, -20, -28, -34, -16, -22], [-44, 6, -56, -4, -42, 14], [-10, 26, -20, 40, 0, 34]]) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.lineTo(x3, y3);
    ctx.closePath();
    ctx.fill();
  }
  // Spark dots: mostly left with the shards, two trailing right past the plow.
  ctx.fillStyle = '#ffd166';
  for (const [sx, sy] of [[-52, -6], [44, -18], [50, 16], [-46, 24], [-8, -44], [26, 34]]) {
    ctx.beginPath();
    ctx.arc(sx, sy, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#4ef2ff';
  for (const [sx, sy] of [[-30, -38], [38, 28], [-48, 14]]) {
    ctx.beginPath();
    ctx.arc(sx, sy, 2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  // Layered radial impact explosion (Rev 7).
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  let bg = ctx.createRadialGradient(p.x, p.y, 2, p.x, p.y, 62);
  bg.addColorStop(0, 'rgba(255,90,31,0.6)');
  bg.addColorStop(0.55, 'rgba(255,122,26,0.3)');
  bg.addColorStop(1, 'rgba(255,90,31,0)');
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.arc(p.x, p.y, 62, 0, Math.PI * 2);
  ctx.fill();
  bg = ctx.createRadialGradient(p.x, p.y, 2, p.x, p.y, 40);
  bg.addColorStop(0, 'rgba(255,210,62,0.75)');
  bg.addColorStop(0.6, 'rgba(255,176,46,0.35)');
  bg.addColorStop(1, 'rgba(255,176,46,0)');
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.arc(p.x, p.y, 40, 0, Math.PI * 2);
  ctx.fill();
  bg = ctx.createRadialGradient(p.x, p.y, 1, p.x, p.y, 20);
  bg.addColorStop(0, 'rgba(255,243,176,0.95)');
  bg.addColorStop(0.7, 'rgba(255,255,255,0.8)');
  bg.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.arc(p.x, p.y, 20, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // Molten debris streaks at the kill point (jittered angles/lengths, Rev 9).
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.4 + (i % 2 ? 0.22 : -0.18);
    const r0 = 36 + (i % 3) * 4, r1 = r0 + 18 + (i % 3) * 8;
    ctx.strokeStyle = i % 2 === 0 ? '#ff7a1a' : '#fff3c4';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(p.x + Math.cos(a) * r0, p.y + Math.sin(a) * r0);
    ctx.lineTo(p.x + Math.cos(a) * r1, p.y + Math.sin(a) * r1);
    ctx.stroke();
  }
  // Heavy ANVIL-RAM serrated tungsten plow on top of the impact blast.
  const ram = G.enemies.find((e) => e.type === 'ram');
  if (ram) {
    ctx.save();
    ctx.translate(ram.x, ram.y);
    ctx.rotate(ram.angle);
    ctx.scale(1.3, 1.3);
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
    ctx.restore();
    // Twin tread-scorch tracks + friction sparks (Rev 11).
    ctx.save();
    const dx = Math.cos(ram.angle), dy = Math.sin(ram.angle);
    const px = -dy, py = dx;
    for (const s of [-5, 5]) {
      const x0 = ram.x - dx * 18 + px * s, y0 = ram.y - dy * 18 + py * s;
      const x1 = ram.x - dx * 70 + px * s, y1 = ram.y - dy * 70 + py * s;
      const tg = ctx.createLinearGradient(x0, y0, x1, y1);
      tg.addColorStop(0, 'rgba(5,7,10,0.45)');
      tg.addColorStop(1, 'rgba(5,7,10,0)');
      ctx.fillStyle = tg;
      ctx.beginPath();
      ctx.moveTo(x0 + px * 1.6, y0 + py * 1.6);
      ctx.lineTo(x1, y1);
      ctx.lineTo(x0 - px * 1.6, y0 - py * 1.6);
      ctx.closePath();
      ctx.fill();
    }
    for (let i = 0; i < 5; i++) {
      const d = 22 + i * 9;
      const j = (i % 2 === 0 ? -1 : 1) * (3 + (i % 3));
      ctx.globalAlpha = 0.85 - i * 0.1;
      ctx.fillStyle = i % 2 ? '#ffb347' : '#ff7a1a';
      ctx.beginPath();
      ctx.arc(ram.x - dx * d + px * j, ram.y - dy * d + py * j, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
  // Arcade card 500x290, 88% opacity plaque, offset up-left (center 620,385).
  const cx = 620 - 250;
  const cy = 385 - 145;
  // Soft dark drop-shadow halo behind the card (Rev 12).
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.65)';
  ctx.shadowBlur = 28;
  ctx.fillStyle = 'rgba(8,11,18,0.88)';
  ctx.beginPath();
  ctx.roundRect(cx, cy, 500, 290, 10);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = '#ff4a3d';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(cx, cy, 500, 290, 10);
  ctx.stroke();
  ctx.strokeStyle = PAL.hudBrass;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(cx + 6, cy + 6, 488, 278, 8);
  ctx.stroke();
  ctx.textAlign = 'center';
  // Header GAME OVER (48 px) and primary readout FINAL SCORE (54 px gold
  // numerals) — sized to stay legible at 256x160.
  ctx.fillStyle = '#ff4a3d';
  ctx.font = '700 48px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillText('GAME OVER', 620, cy + 60);
  // Primary readout FINAL SCORE.
  ctx.fillStyle = PAL.dim;
  ctx.font = '700 15px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillText('FINAL SCORE', 620, cy + 96);
  ctx.fillStyle = '#ffd23e';
  ctx.font = '700 54px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillText(formatScore(s.score), 620, cy + 150);
  // Run stats row.
  ctx.fillStyle = '#f4f7fb';
  ctx.font = '700 18px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillText(`WAVE ${String(G.waves.wave).padStart(2, '0')}  •  BEST SHEAR ${s.bestShear}x  •  PEAK x${s.peakMult}`, 620, cy + 184);
  // Cause of death.
  ctx.fillStyle = '#ff8a9a';
  ctx.font = '700 17px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillText(`DESTROYED BY: ${G.deathReason || 'FOUNDRY HAZARD'}`, 620, cy + 216);
  // Restart prompt: permanent amber-gold button, pulses (alpha 0.85–1.0)
  // but NEVER blinks off (Rev 4 caught a blink-off phase); 360 px wide so
  // the 19 px text fits (Rev 5: 280 px overflowed, read "PLAY AGAI").
  const btnA = 0.85 + 0.15 * Math.sin(G.t * 4);
  ctx.save();
  ctx.globalAlpha = btnA;
  ctx.fillStyle = '#d89b2b';
  ctx.strokeStyle = '#3a2c00';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(620 - 180, cy + 232, 360, 40, 8);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#0b0e14';
  ctx.font = '700 19px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillText('[ SPACE / CLICK ]  PLAY AGAIN', 620, cy + 258);
  ctx.restore();
  ctx.restore();
}

export function drawWaveBanner(ctx, G) {
  if (G.waves.bannerT <= 0) return;
  const a = Math.min(1, G.waves.bannerT);
  ctx.save();
  ctx.globalAlpha = a;
  ctx.textAlign = 'center';
  ctx.font = '700 40px "Trebuchet MS", Verdana, sans-serif';
  ctx.lineWidth = 7;
  ctx.strokeStyle = PAL.outline;
  ctx.strokeText(G.waves.bannerText, 640, 200);
  ctx.fillStyle = '#ffd23e';
  ctx.fillText(G.waves.bannerText, 640, 200);
  ctx.restore();
}
