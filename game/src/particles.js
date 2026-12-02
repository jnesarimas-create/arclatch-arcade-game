// particles.js — shake, sparks, ribbons, lane-stacked popups.
import { PAL } from './constants.js';
import { range } from './rng.js';

// Plasma scorch scars: age toward fully cooled, then drop off the deck.
export function updateScars(G, dt) {
  for (const s of G.scars) s.age += dt;
  G.scars = G.scars.filter((s) => s.age < s.maxAge);
}

export function createParticles(rng) {
  return {
    rng,
    list: [], // sparks / debris
    popups: [], // floating score callouts
    rings: [], // shockwave rings
    shakeT: 0,
    shakeMag: 0,
    shakeX: 0,
    shakeY: 0,
    clear() {
      this.list = [];
      this.popups = [];
      this.rings = [];
      this.shakeT = 0;
      this.shakeMag = 0;
    },
    sparks(x, y, n, color) {
      for (let i = 0; i < n; i++) {
        const a = this.rng() * Math.PI * 2;
        const sp = range(this.rng, 60, 320);
        this.list.push({
          x, y,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp,
          life: range(this.rng, 0.25, 0.6),
          maxLife: 0.6,
          size: range(this.rng, 2, 4.5),
          color,
        });
      }
    },
    shockwave(x, y, r) {
      this.rings.push({ x, y, r: 8, maxR: r, t: 0, dur: 0.45 });
    },
    shake(t, mag) {
      this.shakeT = Math.max(this.shakeT, t);
      this.shakeMag = Math.max(this.shakeMag, mag);
    },
    spawnPopup(x, y, text, color, glow) {
      // Lane-stack popups so they never overlap: shift up if a recent popup is near.
      let py = y;
      for (const p of this.popups) {
        if (Math.abs(p.x - x) < 90 && Math.abs(p.y - py) < 22) py -= 24;
      }
      this.popups.push({ x, y: py, text, color, glow: glow || null, life: 1.0 });
    },
    update(dt) {
      for (const s of this.list) {
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.vx *= 0.9;
        s.vy *= 0.9;
        s.life -= dt;
      }
      this.list = this.list.filter((s) => s.life > 0);
      for (const p of this.popups) {
        p.y -= 34 * dt;
        p.life -= dt * 0.9;
      }
      this.popups = this.popups.filter((p) => p.life > 0);
      for (const r of this.rings) {
        r.t += dt;
        r.r = 8 + (r.maxR - 8) * (r.t / r.dur);
      }
      this.rings = this.rings.filter((r) => r.t < r.dur);
      if (this.shakeT > 0) {
        this.shakeT -= dt;
        this.shakeX = (this.rng() - 0.5) * 2 * this.shakeMag;
        this.shakeY = (this.rng() - 0.5) * 2 * this.shakeMag;
        if (this.shakeT <= 0) {
          this.shakeX = 0;
          this.shakeY = 0;
          this.shakeMag = 0;
        }
      }
    },
    draw(ctx) {
      // Shear ribbons + sparks.
      for (const s of this.list) {
        ctx.globalAlpha = Math.max(0, s.life / s.maxLife);
        ctx.fillStyle = s.color;
        ctx.fillRect(s.x - s.size / 2, s.y - s.size / 2, s.size, s.size);
      }
      ctx.globalAlpha = 1;
      for (const r of this.rings) {
        const a = 1 - r.t / r.dur;
        ctx.globalAlpha = a * 0.9;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = a * 0.5;
        ctx.strokeStyle = '#ff3b4e';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.arc(r.x, r.y, r.r * 0.85, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      // Rev 14: arcade display popups — bold italic gradient + slash flash on SHEAR.
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const p of this.popups) {
        const a = Math.min(1, p.life * 1.4);
        ctx.globalAlpha = a;
        ctx.font = 'italic 800 22px "Trebuchet MS", Verdana, sans-serif';
        const w = ctx.measureText(p.text).width;
        if (p.text.includes('SHEAR')) {
          // Rev 16: tightened centred high-contrast slash streak (dark halo + gold flare).
          ctx.save();
          ctx.globalAlpha = a * 0.85;
          ctx.fillStyle = '#090d16';
          ctx.beginPath();
          ctx.moveTo(p.x - w / 2 - 20, p.y + 12);
          ctx.lineTo(p.x + w / 2 + 20, p.y - 12);
          ctx.lineTo(p.x + w / 2 + 20, p.y - 4);
          ctx.lineTo(p.x - w / 2 - 20, p.y + 20);
          ctx.closePath();
          ctx.fill();
          ctx.globalAlpha = a * 0.95;
          ctx.fillStyle = '#ffd166';
          ctx.beginPath();
          ctx.moveTo(p.x - w / 2 - 16, p.y + 6);
          ctx.lineTo(p.x + w / 2 + 16, p.y - 12);
          ctx.lineTo(p.x + w / 2 + 24, p.y - 6);
          ctx.lineTo(p.x - w / 2 - 8, p.y + 12);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
        ctx.lineWidth = 4;
        ctx.strokeStyle = '#070a12';
        ctx.strokeText(p.text, p.x, p.y);
        const g = ctx.createLinearGradient(0, p.y - 12, 0, p.y + 10);
        g.addColorStop(0, '#ffffff');
        g.addColorStop(0.55, p.color);
        g.addColorStop(1, p.color);
        if (p.glow) {
          ctx.save();
          ctx.shadowColor = p.glow;
          ctx.shadowBlur = 12;
          ctx.fillStyle = g;
          ctx.fillText(p.text, p.x, p.y);
          ctx.restore();
        } else {
          ctx.fillStyle = g;
          ctx.fillText(p.text, p.x, p.y);
        }
      }
      ctx.globalAlpha = 1;
    },
  };
}
