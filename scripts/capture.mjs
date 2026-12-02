// ARCLATCH — scripts/capture.mjs
// Deterministic Playwright real-play capture: serves game/ on an ephemeral
// port, then renders the four choreographed shots (1280x800) from the game's
// own ?shot= staging (?shot=cover|tether|warden|gameover, seed=7) and
// captures them with real browser rendering. Every state read comes from
// the game's own window.__ARCLATCH__ hook; the cover shot's shear is
// triggered by the staged frame-2 detonation, the tether shot moves the
// real mouse to the aim target, and the rest settle naturally.
// Every PNG is post-processed through scripts/postprocess.py (Pillow
// libimagequant 256-color + oxipng -o max, deterministic) — never edited
// or composited. Exits 1 on any console error, any external network
// request, or any missed wait / wrong staged state.
//
// Usage: node scripts/capture.mjs [--out <dir>]  (default: screenshots/)
// Writes screenshots/01-cover.png, 02-tether-setup.png,
// 03-warden-overload.png, 04-gameover.png and
// ~/workspace/arclatch-arcade-game-lab/contact-sheet-preview.jpg, and
// prints a JSON summary.

import { createReadStream, statSync, mkdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve, sep, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const labDir = resolve(root, '..', 'arclatch-arcade-game-lab');
const gameDir = join(root, 'game');
const shotsDir = join(root, 'screenshots');
const args = process.argv.slice(2);
const outIndex = args.indexOf('--out');
const outDir = outIndex === -1 ? shotsDir : resolve(args[outIndex + 1]);
mkdirSync(outDir, { recursive: true });
mkdirSync(labDir, { recursive: true });

const require = createRequire(import.meta.url);
const { chromium } = require('/home/hatch/workspace/cindermoor-tools/node_modules/playwright-core/index.js');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
};

const CHROME = '/home/hatch/.cache/ms-playwright/chromium-1148/chrome-linux/chrome';

function serve() {
  return new Promise((resolveListen) => {
    const server = createServer((request, response) => {
      const url = new URL(request.url ?? '/', 'http://localhost');
      let pathname;
      try { pathname = decodeURIComponent(url.pathname); } catch { response.writeHead(400).end('bad request'); return; }
      if (pathname.endsWith('/')) pathname += 'index.html';
      if (pathname === '/favicon.ico') { response.writeHead(204).end(); return; }
      const file = resolve(join(gameDir, normalize(pathname)));
      if (file !== gameDir && !file.startsWith(gameDir + sep)) { response.writeHead(403).end('forbidden'); return; }
      let size;
      try { const s = statSync(file); if (!s.isFile()) throw new Error('not a file'); size = s.size; }
      catch { response.writeHead(404).end('not found'); return; }
      response.writeHead(200, { 'content-type': MIME[extname(file).toLowerCase()] ?? 'application/octet-stream', 'content-length': size, 'cache-control': 'no-store' });
      createReadStream(file).pipe(response);
    });
    server.listen(0, '127.0.0.1', () => resolveListen(server));
  });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const errors = [];
const externalRequests = [];

const server = await serve();
const port = server.address().port;
const base = `http://127.0.0.1:${port}`;

const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
page.on('console', (msg) => { if (msg.type() === 'error') errors.push(`console: ${msg.text()}`); });
page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
page.on('request', (req) => {
  const u = req.url();
  if (!u.startsWith('http://127.0.0.1') && !u.startsWith('http://localhost') && !u.startsWith('data:')) {
    externalRequests.push(u);
  }
});

async function hudState() {
  return page.evaluate(() => {
    const G = window.__ARCLATCH__;
    if (!G) return null;
    return {
      state: G.state,
      score: G.scoring.score,
      hi: Math.max(G.scoring.hi, G.scoring.score),
      wave: G.waves.wave,
      mult: G.scoring.mult,
      fuseT: +G.scoring.fuseT.toFixed(2),
      lives: G.player.lives,
      credits: G.player.credits,
      enemies: G.enemies.length,
      pins: G.wire.pins.length,
      locked: G.wire.locked,
      frame: G.frame,
    };
  });
}

// Pixel & layout telemetry for one shot, read from the live canvas right
// before the screenshot so the boxes match the captured frame:
// (a) strict 0 bounding-box overlap between the HUD bar, floating popups,
// Anchor Pins, LATCH-01 and the Game Over plaque; (b) whiteout ratio — the
// share of pixels with R,G,B > 240 inside each dying enemy's bounding box
// (the cover's bisected halves must stay under 35% saturated white).
async function pixelTelemetry(shotName) {
  return page.evaluate((name) => {
    const G = window.__ARCLATCH__;
    const canvas = document.getElementById('game');
    const ctx = canvas.getContext('2d');
    const boxes = [];
    boxes.push({ label: 'hud', x: 0, y: 0, w: 1280, h: 72 });
    ctx.font = 'italic 800 22px "Trebuchet MS", Verdana, sans-serif';
    for (const p of G.particles.popups) {
      const w = ctx.measureText(p.text).width;
      boxes.push({ label: `popup:${p.text}`, x: p.x - w / 2, y: p.y - 12, w, h: 24 });
    }
    G.wire.pins.forEach((pin, i) => {
      boxes.push({ label: `pin${i + 1}`, x: pin.x - 24, y: pin.y - 24, w: 48, h: 48 });
    });
    // Detonation pins (the frozen cover's shear corridor endpoints) are
    // stored in shearFx, not wire.pins — include them (Rev 5).
    if (G.shearFx && G.shearFx.pins) {
      G.shearFx.pins.forEach((pin, i) => {
        boxes.push({ label: `fxpin${i + 1}`, x: pin.x - 24, y: pin.y - 24, w: 48, h: 48 });
      });
    }
    boxes.push({ label: 'player', x: G.player.x - 22, y: G.player.y - 22, w: 44, h: 44 });
    // Live enemy / boss boxes (Rev 6 — popups must never touch a live
    // enemy or shield again; the Rev 5 GRAZE +300 sat on the Warden's
    // shield). Dying enemies are excluded on purpose: their +score kill
    // popups spawn on them by design, and the whiteout check below already
    // covers their visual extent. The Warden box (half 90) covers its
    // Rev 14 shield ring (75.6 px) + margin.
    for (const e of G.enemies) {
      if (e.dying) continue;
      const r = e.type === 'warden' ? 90 : e.r * 1.3 + 8;
      boxes.push({ label: `enemy:${e.type}`, x: e.x - r, y: e.y - r, w: r * 2, h: r * 2 });
    }
    // Sheared-enemy VFX radii (Rev 7 — the TRIPLE SHEAR callout sat on
    // the middle enemy's detonation plume): a 44 px box around each dying
    // enemy, so no popup may touch a detonation plume again.
    for (const e of G.enemies) {
      if (!e.dying) continue;
      boxes.push({ label: `vfx:${e.type}`, x: e.x - 44, y: e.y - 44, w: 88, h: 88 });
    }
    if (G.state === 'gameover') {
      boxes.push({ label: 'plaque', x: 370, y: 240, w: 500, h: 290 });
    }
    const overlaps = [];
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i];
        const b = boxes[j];
        const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
        const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
        if (ox > 0 && oy > 0) overlaps.push(`${a.label} x ${b.label} (${ox.toFixed(0)}x${oy.toFixed(0)})`);
      }
    }
    const whiteout = [];
    for (const e of G.enemies) {
      if (!e.dying) continue;
      // Scaled sprite (1.3x) + 18 px split offset + margin (Rev 6).
      const r = e.r * 1.3 + 24;
      const x0 = Math.max(0, Math.floor(e.x - r));
      const y0 = Math.max(0, Math.floor(e.y - r));
      const w = Math.min(canvas.width - x0, Math.ceil(r * 2));
      const h = Math.min(canvas.height - y0, Math.ceil(r * 2));
      const data = ctx.getImageData(x0, y0, w, h).data;
      let white = 0;
      for (let k = 0; k < data.length; k += 4) {
        if (data[k] > 240 && data[k + 1] > 240 && data[k + 2] > 240) white += 1;
      }
      whiteout.push({ type: e.type, ratio: +(white / (w * h)).toFixed(3) });
    }
    // Figure-ground contrast: mean background deck luminance (sampled on a
    // 16 px grid, excluding everything within 45 px of any entity, wire,
    // lane, ring, patch, popup or shear corridor) vs foreground peak
    // luminance (wire / shear / sprites / HUD), plus a 5x downscaled
    // 256x160 HUD luminance-range check per well (score / wave / lives).
    const img = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    // Backfeed orb luminance (Rev 9): the leading surge orb sits at 67%
    // along the lunging cutter -> player wire (Rev 10: pulled back from
    // 0.78 so it clears the rig's nose prongs); its white core must read
    // R>=235, G>=180 so capture timing can never wash it out again.
    let backfeedOrb = null;
    const bc = G.enemies.find((e) => e.type === 'cutter' && e.lunging && !e.dead);
    if (bc && G.wire.pins.length === 1) {
      const ox = Math.round(bc.x + (G.player.x - bc.x) * 0.67);
      const oy = Math.round(bc.y + (G.player.y - bc.y) * 0.67);
      let maxR = 0, maxG = 0, sumR = 0, sumG = 0, n = 0;
      for (let y = oy - 9; y <= oy + 9; y++) {
        for (let x = ox - 9; x <= ox + 9; x++) {
          if (x < 0 || y < 0 || x >= canvas.width || y >= canvas.height) continue;
          const k = (y * canvas.width + x) * 4;
          if (img[k] > maxR) maxR = img[k];
          if (img[k + 1] > maxG) maxG = img[k + 1];
          sumR += img[k]; sumG += img[k + 1]; n++;
        }
      }
      backfeedOrb = { x: ox, y: oy, maxR, maxG, meanR: Math.round(sumR / n), meanG: Math.round(sumG / n) };
    }
    const lumAt = (x, y) => {
      const k = (y * canvas.width + x) * 4;
      return 0.299 * img[k] + 0.587 * img[k + 1] + 0.114 * img[k + 2];
    };
    const segDist = (x, y, x1, y1, x2, y2) => {
      const dx = x2 - x1;
      const dy = y2 - y1;
      const l2 = dx * dx + dy * dy || 1;
      let t = ((x - x1) * dx + (y - y1) * dy) / l2;
      t = Math.max(0, Math.min(1, t));
      const px = x1 + t * dx;
      const py = y1 + t * dy;
      return Math.hypot(x - px, y - py);
    };
    const nearThing = (x, y) => {
      for (const e of G.enemies) if ((x - e.x) ** 2 + (y - e.y) ** 2 < 45 * 45) return true;
      if ((x - G.player.x) ** 2 + (y - G.player.y) ** 2 < 45 * 45) return true;
      for (const pin of G.wire.pins) if ((x - pin.x) ** 2 + (y - pin.y) ** 2 < 45 * 45) return true;
      for (const c of G.cores) if ((x - c.x) ** 2 + (y - c.y) ** 2 < 45 * 45) return true;
      for (const r of G.rings) if ((x - r.x) ** 2 + (y - r.y) ** 2 < (r.r + 45) ** 2) return true;
      for (const pt of G.patches) if ((x - pt.x) ** 2 + (y - pt.y) ** 2 < (pt.r + 45) ** 2) return true;
      for (const l of G.lanes) if (segDist(x, y, l.x1, l.y1, l.x2, l.y2) < 45) return true;
      for (const p of G.particles.popups) if (Math.abs(x - p.x) < 70 && Math.abs(y - p.y) < 30) return true;
      if (G.wire.pins.length === 2 && segDist(x, y, G.wire.pins[0].x, G.wire.pins[0].y, G.wire.pins[1].x, G.wire.pins[1].y) < 45) return true;
      if (G.shearFx && segDist(x, y, G.shearFx.x1, G.shearFx.y1, G.shearFx.x2, G.shearFx.y2) < 45) return true;
      return false;
    };
    let bgSum = 0;
    let bgN = 0;
    for (let y = 100; y <= 752; y += 16) {
      for (let x = 48; x <= 1232; x += 16) {
        if (nearThing(x, y)) continue;
        bgSum += lumAt(x, y);
        bgN += 1;
      }
    }
    const bgMean = bgN > 0 ? bgSum / bgN : 0;
    let fgPeak = 0;
    const peakBox = (x0, y0, x1, y1, step) => {
      for (let y = Math.max(0, y0); y <= Math.min(799, y1); y += step) {
        for (let x = Math.max(0, x0); x <= Math.min(1279, x1); x += step) {
          const l = lumAt(x, y);
          if (l > fgPeak) fgPeak = l;
        }
      }
    };
    if (G.wire.pins.length === 2) {
      for (let t = 0; t <= 1; t += 0.02) {
        const x = Math.round(G.wire.pins[0].x + (G.wire.pins[1].x - G.wire.pins[0].x) * t);
        const y = Math.round(G.wire.pins[0].y + (G.wire.pins[1].y - G.wire.pins[0].y) * t);
        const l = lumAt(x, y);
        if (l > fgPeak) fgPeak = l;
      }
    }
    if (G.shearFx) {
      for (let t = 0; t <= 1; t += 0.02) {
        const x = Math.round(G.shearFx.x1 + (G.shearFx.x2 - G.shearFx.x1) * t);
        const y = Math.round(G.shearFx.y1 + (G.shearFx.y2 - G.shearFx.y1) * t);
        const l = lumAt(x, y);
        if (l > fgPeak) fgPeak = l;
      }
    }
    for (const e of G.enemies) peakBox(e.x - e.r, e.y - e.r, e.x + e.r, e.y + e.r, 4);
    peakBox(G.player.x - 18, G.player.y - 18, G.player.x + 18, G.player.y + 18, 4);
    peakBox(0, 0, 1279, 71, 8);
    // 5x downscale HUD check: draw the frame at 256x160 and measure the
    // luminance range inside each HUD well (digits vs well backing).
    const small = document.createElement('canvas');
    small.width = 256;
    small.height = 160;
    const sctx = small.getContext('2d');
    sctx.drawImage(canvas, 0, 0, 256, 160);
    const simg = sctx.getImageData(0, 0, 256, 160).data;
    const regionRange = (rx, ry, rw, rh) => {
      let mn = 255;
      let mx = 0;
      for (let y = ry; y < ry + rh; y++) {
        for (let x = rx; x < rx + rw; x++) {
          const k = (y * 256 + x) * 4;
          const l = 0.299 * simg[k] + 0.587 * simg[k + 1] + 0.114 * simg[k + 2];
          if (l < mn) mn = l;
          if (l > mx) mx = l;
        }
      }
      return Math.round(mx - mn);
    };
    // Rev 15: GAME OVER badge overflow — gold badge-text pixels right of
    // the pill's right border (x>700) in the pill band (y 228-244) must be
    // 0. Gold test (R>240, G>180, B<130) matches the #ffd166 badge text
    // but not the #d89b2b brass border; the band sits above the card's
    // inner brass border (y 246), so only overflowing text can count.
    let badgeOverflow = null;
    if (name === 'gameover') {
      badgeOverflow = 0;
      for (let y = 228; y <= 244; y++) {
        for (let x = 701; x <= 760; x++) {
          const k = (y * canvas.width + x) * 4;
          if (img[k] > 240 && img[k + 1] > 180 && img[k + 2] < 130) badgeOverflow++;
        }
      }
    }
    // Rev 16: Shot 03 mortar numerals — both rings must render live with crisp
    // white countdown numerals at their centres (fuse-locked at 0.4 / 0.2).
    let mortarNumerals = null;
    if (name === 'warden') {
      mortarNumerals = [];
      for (const r of G.rings) {
        let whitePx = 0;
        for (let y = Math.round(r.y) - 15; y <= Math.round(r.y) + 15; y++) {
          for (let x = Math.round(r.x) - 15; x <= Math.round(r.x) + 15; x++) {
            if (x < 0 || y < 0 || x >= canvas.width || y >= canvas.height) continue;
            const k = (y * canvas.width + x) * 4;
            if (img[k] > 240 && img[k + 1] > 240 && img[k + 2] > 240) whitePx++;
          }
        }
        mortarNumerals.push({ x: r.x, y: r.y, left: +(r.fuse - r.t).toFixed(2), whitePx });
      }
      mortarNumerals.sort((a, b) => a.x - b.x);
    }
    const contrast = {
      bgMean: +bgMean.toFixed(1),
      fgPeak: Math.round(fgPeak),
      delta: +(fgPeak - bgMean).toFixed(1),
      downscale: {
        score: regionRange(4, 6, 34, 7),
        wave: regionRange(111, 2, 34, 6),
        lives: regionRange(228, 2, 22, 7),
      },
    };
    return { shot: name, boxes: boxes.length, overlaps, whiteout, contrast, backfeedOrb, badgeOverflow, mortarNumerals };
  }, shotName);
}

async function shoot(name) {
  const rawPath = join(outDir, name + '.raw.png');
  await page.screenshot({ path: rawPath, type: 'png' });
  const pngPath = join(outDir, name + '.png');
  execFileSync('python3', [join(here, 'postprocess.py'), 'quantize', rawPath, pngPath], { stdio: 'pipe' });
  const size = statSync(pngPath).size;
  unlinkSync(rawPath);
  if (size > 262144) throw new Error(`screenshot ${name}.png is ${size} bytes, over the 256 KiB cap`);
  return { file: name + '.png', bytes: size };
}

const results = { base, shots: [], telemetry: {} };
const t0 = Date.now();

// --- Shot 01: cover — Wave 03, shear fires on frame 2 ----------------------
// Navigate with ?shot=cover; the staged shear detonates on frame 2 and the
// game freezes that snap frame, so the screenshot catches the corridor +
// dying enemies at full brightness regardless of capture latency.
await page.goto(`${base}/?shot=cover&seed=7`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__ARCLATCH__, null, { timeout: 15000 });
await page.waitForFunction(() => window.__ARCLATCH__.frozen, null, { timeout: 10000 });
await sleep(50);
{
  const hud = await hudState();
  const tele = await pixelTelemetry('cover');
  const shot = await shoot('01-cover');
  results.telemetry.cover = tele;
  results.shots.push({ ...shot, shot: 'cover', hud, note: 'Wave 03, 3x SHEAR mid-detonation, ANVIL-RAM charge lane, GRAZE +150' });
  if (hud.score !== 14850 || hud.wave !== 3 || hud.lives !== 3) {
    throw new Error(`cover HUD mismatch: ${JSON.stringify(hud)}`);
  }
}

// --- Shot 02: tether-setup — Wave 02, Pin #1 + aim line --------------------
// Move the real mouse to the staged Pin #2 aim target so the dashed aim-line
// and brass reticle render across the beetle pack.
await page.goto(`${base}/?shot=tether&seed=7`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__ARCLATCH__, null, { timeout: 15000 });
{
  const aim = await page.evaluate(() => window.__ARCLATCH__.aimTarget);
  await page.mouse.move(aim.x, aim.y);
  await sleep(350);
  const hud = await hudState();
  const tele = await pixelTelemetry('tether');
  const shot = await shoot('02-tether-setup');
  results.telemetry.tether = tele;
  results.shots.push({ ...shot, shot: 'tether', hud, note: 'Wave 02, Pin #1 planted, aim-line to Pin #2 across 3 beetles, VOLT-CUTTER lunging' });
  if (hud.score !== 3400 || hud.wave !== 2 || hud.pins !== 1) {
    throw new Error(`tether HUD mismatch: ${JSON.stringify(hud)}`);
  }
}

// --- Shot 03: warden-overload — Wave 05, x10 OVERLOAD ----------------------
// Move the real mouse to the Warden so LATCH-01's nose points at it (the
// rig faces the mouse); the staged wire then threads the rear core.
await page.goto(`${base}/?shot=warden&seed=7`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__ARCLATCH__, null, { timeout: 15000 });
await page.mouse.move(860, 380);
await sleep(400);
{
  const hud = await hudState();
  const tele = await pixelTelemetry('warden');
  const shot = await shoot('03-warden-overload');
  results.telemetry.warden = tele;
  results.shots.push({ ...shot, shot: 'warden', hud, note: 'Wave 05, FURNACE WARDEN shields + amber rear core, 2 mortar hazard rings, x10 OVERLOAD' });
  if (hud.score !== 34200 || hud.wave !== 5 || hud.lives !== 2 || hud.mult !== 10) {
    throw new Error(`warden HUD mismatch: ${JSON.stringify(hud)}`);
  }
}

// --- Shot 04: gameover — Wave 06, GAME OVER card ---------------------------
await page.goto(`${base}/?shot=gameover&seed=7`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__ARCLATCH__, null, { timeout: 15000 });
await sleep(300);
{
  const hud = await hudState();
  const tele = await pixelTelemetry('gameover');
  const shot = await shoot('04-gameover');
  results.telemetry.gameover = tele;
  results.shots.push({ ...shot, shot: 'gameover', hud, note: 'Wave 06, GAME OVER card FINAL SCORE 048,650, DESTROYED BY ANVIL-RAM CHARGE' });
  if (hud.score !== 48650 || hud.wave !== 6 || hud.lives !== 0 || hud.credits !== 0 || hud.state !== 'gameover') {
    throw new Error(`gameover HUD mismatch: ${JSON.stringify(hud)}`);
  }
}

// --- Contact-sheet preview (judge layout: 768x480 cover + 3x 256x160 row) --
execFileSync('python3', [
  join(here, 'contact.py'),
  join(outDir, '01-cover.png'),
  join(outDir, '02-tether-setup.png'),
  join(outDir, '03-warden-overload.png'),
  join(outDir, '04-gameover.png'),
  join(labDir, 'contact-sheet-preview.jpg'),
], { stdio: 'pipe' });

// Pixel & layout telemetry for the gate script (overlap + whiteout + sizes).
writeFileSync(join(labDir, 'pixel-telemetry.json'), JSON.stringify({ shots: results.telemetry }, null, 2));

results.elapsedMs = Date.now() - t0;
results.consoleErrors = errors;
results.externalRequests = externalRequests;

await browser.close();
server.close();

if (errors.length > 0) {
  console.error(JSON.stringify({ ...results, ok: false }, null, 2));
  throw new Error(`capture failed: ${errors.join(' | ')}`);
}
if (externalRequests.length > 0) {
  console.error(JSON.stringify({ ...results, ok: false }, null, 2));
  throw new Error(`capture failed: external network requests: ${externalRequests.join(', ')}`);
}
console.log(JSON.stringify({ ...results, ok: true }, null, 2));
