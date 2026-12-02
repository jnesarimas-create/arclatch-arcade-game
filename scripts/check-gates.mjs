// ARCLATCH — scripts/check-gates.mjs
// Mirrors the 5 harness gates + the dossier text cap + parity + the
// contact-sheet preview, all verified empirically from the built out/ dir.
// Run AFTER: node scripts/capture.mjs && mkdir -p out &&
// MAKEFUN_OUTPUT_DIR=out node main.ts
//
// Gates:
//   1. game_files      out/game/: <=993 entries, <=48 MiB total, index.html <=1 MiB
//   2. references      no network refs anywhere in game/; every import/src/href
//                      is a relative path inside game/ or a data: URI
//   3. screenshots     3-4 files in out/screenshots/, each <=256 KiB, PNG or
//                      JPEG, long side <=1280, short side >=480, first by
//                      name is the cover
//   4. dossier_matches a fresh rebuild of main.ts into a temp dir produces a
//                      byte-identical dossier.json, and the dossier's images
//                      match the screenshots on disk by name + sha256
//   5. js_parses       every .js/.mjs in game/ and scripts/ parses
//                      (node --check); main.ts/serve.ts parse by execution
// Extra:
//   dossier text cap  dossier.text <= 163,840 chars and NO "[Cut at" marker
//   contact sheet     the judge-layout preview exists in the lab dir
//
// Usage: node scripts/check-gates.mjs [--out <dir>]  (default: out/)
// Prints a JSON summary and exits 1 if any gate fails.

import { readdirSync, readFileSync, statSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { join, resolve, dirname, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const labDir = resolve(root, '..', 'arclatch-arcade-game-lab');
const args = process.argv.slice(2);
const outIndex = args.indexOf('--out');
const outDir = outIndex === -1 ? join(root, 'out') : resolve(args[outIndex + 1]);
const gameDir = join(outDir, 'game');
const shotsDir = join(outDir, 'screenshots');
const dossierPath = join(outDir, 'dossier.json');

const results = { gates: {}, ok: true };
const fail = (gate, detail) => {
  results.gates[gate] = { pass: false, detail };
  results.ok = false;
};
const pass = (gate, detail) => { results.gates[gate] = { pass: true, detail }; };

function walk(dir) {
  const out = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(p));
    else if (e.isFile()) out.push(p);
  }
  return out;
}
const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');

function pngDims(buf) {
  // PNG: 8-byte signature, then IHDR chunk; width at 16, height at 20 (BE).
  if (buf.length < 24 || buf.readUInt32BE(0) !== 0x89504e47) return null;
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}
function jpegDims(buf) {
  // JPEG: scan markers for SOF0 (0xC0) / SOF2 (0xC2); h at +5, w at +7 (BE).
  let i = 2;
  while (i + 9 < buf.length) {
    if (buf[i] !== 0xff) { i += 1; continue; }
    const marker = buf[i + 1];
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) { i += 2; continue; }
    const len = buf.readUInt16BE(i + 2);
    if (marker === 0xc0 || marker === 0xc2) {
      return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
    }
    i += 2 + len;
  }
  return null;
}

// --- Gate 1: game_files -----------------------------------------------------
{
  if (!existsSync(gameDir)) fail('game_files', 'out/game/ missing — run main.ts first');
  else {
    const files = walk(gameDir);
    const total = files.reduce((n, f) => n + statSync(f).size, 0);
    const indexSize = existsSync(join(gameDir, 'index.html')) ? statSync(join(gameDir, 'index.html')).size : -1;
    const detail = { entries: files.length, totalBytes: total, indexHtmlBytes: indexSize };
    if (files.length > 993) fail('game_files', { ...detail, why: 'over 993 entries' });
    else if (total > 48 * 1024 * 1024) fail('game_files', { ...detail, why: 'over 48 MiB' });
    else if (indexSize < 0) fail('game_files', { ...detail, why: 'index.html missing' });
    else if (indexSize > 1024 * 1024) fail('game_files', { ...detail, why: 'index.html over 1 MiB' });
    else pass('game_files', detail);
  }
}

// --- Gate 2: references -----------------------------------------------------
{
  const files = existsSync(gameDir) ? walk(gameDir) : [];
  const problems = [];
  for (const f of files) {
    const rel = f.slice(gameDir.length + 1).split(sep).join('/');
    const text = readFileSync(f, 'utf8');
    if (/https?:\/\//.test(text)) problems.push(`${rel}: contains http(s)://`);
    if (/src\s*=\s*["']\/\//.test(text) || /href\s*=\s*["']\/\//.test(text)) problems.push(`${rel}: protocol-relative src/href`);
    if (/\burl\(\s*["']?https?:/.test(text)) problems.push(`${rel}: url(http...)`);
    if (/@import\s+["']https?:/.test(text)) problems.push(`${rel}: @import http...`);
    // JS import specifiers must be relative (./ or ../).
    for (const m of text.matchAll(/(?:from\s+|import\s+)["']([^"']+)["']/g)) {
      if (!m[1].startsWith('./') && !m[1].startsWith('../')) problems.push(`${rel}: non-relative import ${m[1]}`);
    }
    // HTML src/href must be relative, a fragment, or a data: URI.
    for (const m of text.matchAll(/(?:src|href)\s*=\s*["']([^"']+)["']/g)) {
      const v = m[1];
      if (v.startsWith('#') || v.startsWith('data:') || v.startsWith('./') || v.startsWith('../') || /^[A-Za-z0-9._-]+\.[a-z]+$/i.test(v)) continue;
      problems.push(`${rel}: non-relative src/href ${v}`);
    }
    // Every relative file ref must resolve inside game/.
    for (const m of text.matchAll(/(?:src|href)\s*=\s*["'](\.[^"']+)["']/g)) {
      const target = resolve(dirname(f), m[1].split(/[?#]/)[0]);
      if (!existsSync(target)) problems.push(`${rel}: dangling ref ${m[1]}`);
    }
  }
  if (problems.length > 0) fail('references', problems);
  else pass('references', { files: files.length, externalRefs: 0 });
}

// --- Gate 3: screenshots ----------------------------------------------------
{
  const names = existsSync(shotsDir)
    ? readdirSync(shotsDir).filter((n) => !n.startsWith('.')).sort()
    : [];
  const detail = { files: [] };
  const problems = [];
  if (names.length < 3 || names.length > 4) problems.push(`expected 3-4 screenshots, found ${names.length}`);
  for (const name of names) {
    const buf = readFileSync(join(shotsDir, name));
    const dims = pngDims(buf) ?? jpegDims(buf);
    const format = pngDims(buf) ? 'png' : jpegDims(buf) ? 'jpeg' : 'unknown';
    const entry = { name, bytes: buf.length, format, dims };
    detail.files.push(entry);
    if (buf.length > 262144) problems.push(`${name} is ${buf.length} bytes, over 256 KiB`);
    if (!dims) problems.push(`${name}: not a decodable PNG/JPEG`);
    else {
      const longSide = Math.max(dims.width, dims.height);
      const shortSide = Math.min(dims.width, dims.height);
      if (longSide > 1280) problems.push(`${name}: long side ${longSide} > 1280`);
      if (shortSide < 480) problems.push(`${name}: short side ${shortSide} < 480`);
    }
  }
  if (problems.length > 0) fail('screenshots', { ...detail, problems });
  else pass('screenshots', { ...detail, cover: names[0] });
}

// --- Gate 4: dossier_matches ------------------------------------------------
{
  if (!existsSync(dossierPath)) fail('dossier_matches', 'out/dossier.json missing — run main.ts first');
  else {
    const tmp = mkdtempSync(join(tmpdir(), 'arclatch-dossier-'));
    try {
      execFileSync('node', ['main.ts'], {
        cwd: root,
        env: { ...process.env, MAKEFUN_OUTPUT_DIR: tmp },
        stdio: 'pipe',
      });
      const fresh = readFileSync(join(tmp, 'dossier.json'));
      const current = readFileSync(dossierPath);
      const doc = JSON.parse(current.toString('utf8'));
      const diskShots = readdirSync(shotsDir).filter((n) => !n.startsWith('.')).sort();
      const parity = [];
      if (doc.images.length !== diskShots.length) parity.push(`dossier images ${doc.images.length} != disk ${diskShots.length}`);
      for (const img of doc.images) {
        const disk = existsSync(join(shotsDir, img.name)) ? readFileSync(join(shotsDir, img.name)) : null;
        if (!disk) parity.push(`dossier image ${img.name} missing on disk`);
        else if (sha256(disk) !== img.sha256) parity.push(`dossier image ${img.name} sha256 mismatch`);
        else if (Buffer.from(img.base64, 'base64').length !== disk.length) parity.push(`dossier image ${img.name} base64 length mismatch`);
      }
      const detail = {
        dossierBytes: current.length,
        textChars: doc.text.length,
        images: doc.images.map((i) => i.name),
        schema: doc.schema,
        cover: doc.cover,
        byteIdenticalRebuild: fresh.equals(current),
      };
      if (!fresh.equals(current)) fail('dossier_matches', { ...detail, why: 'fresh rebuild differs from out/dossier.json' });
      else if (parity.length > 0) fail('dossier_matches', { ...detail, parity });
      else if (doc.schema !== 'makefun/dossier/v1') fail('dossier_matches', { ...detail, why: 'wrong schema' });
      else if (current.length > 4 * 1024 * 1024) fail('dossier_matches', { ...detail, why: 'dossier over 4 MiB' });
      else pass('dossier_matches', detail);
    } catch (err) {
      fail('dossier_matches', `rebuild failed: ${err.message}`);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  }
}

// --- Gate 5: js_parses ------------------------------------------------------
{
  const jsFiles = [];
  if (existsSync(gameDir)) jsFiles.push(...walk(gameDir).filter((f) => /\.(js|mjs)$/.test(f)));
  jsFiles.push(...walk(join(root, 'scripts')).filter((f) => /\.(js|mjs)$/.test(f)));
  const problems = [];
  for (const f of jsFiles) {
    try {
      execFileSync(process.execPath, ['--check', f], { stdio: 'pipe' });
    } catch (err) {
      problems.push(`${f.slice(root.length + 1)}: ${String(err.stderr ?? err.message).split('\n')[0]}`);
    }
  }
  if (problems.length > 0) fail('js_parses', problems);
  else pass('js_parses', { files: jsFiles.length, note: 'main.ts/serve.ts parse by execution (main.ts ran for gate 4)' });
}

// --- Extra: dossier text cap (no truncation) --------------------------------
{
  if (existsSync(dossierPath)) {
    const doc = JSON.parse(readFileSync(dossierPath, 'utf8'));
    const cut = /\[Cut at \d+ bytes:/.test(doc.text);
    const detail = { textChars: doc.text.length, cap: 163840, truncated: cut };
    if (doc.text.length > 163840) fail('dossier_text_cap', { ...detail, why: 'text over 163,840 chars' });
    else if (cut) fail('dossier_text_cap', { ...detail, why: 'dossier text is truncated (Cut marker present)' });
    else pass('dossier_text_cap', detail);
  } else {
    fail('dossier_text_cap', 'out/dossier.json missing');
  }
}

// --- Extra: contact-sheet preview -------------------------------------------
{
  const preview = join(labDir, 'contact-sheet-preview.jpg');
  if (!existsSync(preview)) fail('contact_sheet_preview', `${preview} missing — run capture.mjs`);
  else pass('contact_sheet_preview', { path: preview, bytes: statSync(preview).size });
}

// --- Extra: pixel telemetry (overlap + whiteout + contrast + PNG ceiling) -
// capture.mjs writes lab/pixel-telemetry.json from the live canvas:
// (a) 0 bounding-box overlaps between HUD bar, popups, pins, player,
// plaque and live enemy/boss boxes (Rev 6 — the Rev 5 GRAZE +300 sat on
// the Warden's shield); (b) every dying enemy's bbox under 35% saturated white
// (R,G,B > 240); (c) figure-ground contrast (bg mean <= 32, fg peak >= 215,
// delta >= 180, 5x downscaled HUD well range >= 50); (d) PNG byte ceiling
// warning at > 225 KiB.
{
  const telePath = join(labDir, 'pixel-telemetry.json');
  if (!existsSync(telePath)) fail('pixel_telemetry', `${telePath} missing — run capture.mjs`);
  else {
    const tele = JSON.parse(readFileSync(telePath, 'utf8'));
    const problems = [];
    const warnings = [];
    let maxWhiteout = 0;
    const contrast = {};
    for (const [shot, t] of Object.entries(tele.shots)) {
      for (const o of t.overlaps) problems.push(`${shot}: overlap ${o}`);
      for (const w of t.whiteout) {
        maxWhiteout = Math.max(maxWhiteout, w.ratio);
        if (w.ratio >= 0.35) problems.push(`${shot}: whiteout ${w.type} ${(w.ratio * 100).toFixed(1)}% >= 35%`);
      }
      // Figure-ground contrast: bg deck mean <= 32, foreground peak >= 215,
      // delta >= 180; 5x downscaled HUD wells keep >= 50 luminance range.
      if (!t.contrast) problems.push(`${shot}: contrast telemetry missing`);
      else {
        const c = t.contrast;
        contrast[shot] = c;
        if (c.bgMean > 32) problems.push(`${shot}: bgMean ${c.bgMean} > 32`);
        if (c.fgPeak < 215) problems.push(`${shot}: fgPeak ${c.fgPeak} < 215`);
        if (c.delta < 180) problems.push(`${shot}: contrast delta ${c.delta} < 180`);
        for (const [well, range] of Object.entries(c.downscale)) {
          if (range < 50) problems.push(`${shot}: downscale ${well} range ${range} < 50`);
        }
      }
      // Backfeed orb luminance (Rev 9 — the Rev 8 orb washed out to dim
      // ghosts): the tether shot's leading surge orb must read R>=235, G>=180.
      if (shot === 'tether') {
        const o = t.backfeedOrb;
        if (!o) problems.push(`${shot}: backfeedOrb telemetry missing`);
        else if (o.maxR < 235 || o.maxG < 180) problems.push(`${shot}: backfeed orb washed out maxR ${o.maxR} maxG ${o.maxG} (need R>=235 G>=180)`);
      }
      // Rev 15: GAME OVER badge must not overflow its gold pill (0 gold
      // pixels right of the pill border in the gameover shot).
      if (shot === 'gameover') {
        if (t.badgeOverflow === undefined || t.badgeOverflow === null) problems.push(`${shot}: badgeOverflow telemetry missing`);
        else if (t.badgeOverflow > 0) problems.push(`${shot}: badge overflow ${t.badgeOverflow} gold px right of pill border`);
      }
      // Rev 16: Shot 03 mortar numerals — both rings live at 0.4 / 0.2 with
      // crisp white countdown numerals at their centres (fuse-locked).
      if (shot === 'warden') {
        const m = t.mortarNumerals;
        if (!m) problems.push(`${shot}: mortarNumerals telemetry missing`);
        else if (m.length !== 2) problems.push(`${shot}: expected 2 mortar rings, found ${m.length}`);
        else {
          const want = [0.4, 0.2];
          m.forEach((r, i) => {
            if (Math.abs(r.left - want[i]) > 0.06) problems.push(`${shot}: mortar ring ${i} fuse left ${r.left}, want ${want[i]}`);
            if (r.whitePx < 30) problems.push(`${shot}: mortar ring ${i} numeral white px ${r.whitePx} < 30`);
          });
        }
      }
    }
    const shots = existsSync(shotsDir) ? readdirSync(shotsDir).filter((n) => !n.startsWith('.')) : [];
    for (const name of shots) {
      const bytes = statSync(join(shotsDir, name)).size;
      if (bytes > 225 * 1024) warnings.push(`${name} is ${bytes} bytes, over the 225 KiB warning line`);
    }
    const detail = { shots: Object.keys(tele.shots), maxWhiteout, contrast, mortarNumerals: tele.shots.warden?.mortarNumerals ?? null, warnings };
    if (problems.length > 0) fail('pixel_telemetry', { ...detail, problems });
    else pass('pixel_telemetry', detail);
  }
}

// --- lines_total (source lines across game/, for the report) -----------------
{
  const files = existsSync(gameDir) ? walk(gameDir).filter((f) => /\.(js|mjs|html|css)$/.test(f)) : [];
  let lines = 0;
  for (const f of files) lines += readFileSync(f, 'utf8').split('\n').length - 1;
  results.lines_total = lines;
  results.sourceFiles = files.length;
}

console.log(JSON.stringify(results, null, 2));
if (!results.ok) process.exit(1);
