import { mulberry32 } from './rng.js';
import { attachInput, createInput, endFrame, pressed } from './input.js';
import { createPlayer, damagePlayer, updatePlayer } from './player.js';
import { createScoring, saveHi, tickFuse, updateCores } from './scoring.js';
import { createWire, detonateArcWire, plantPin, tickWire } from './wire.js';
import { createWaves, stageShot, startWave, updateWaves } from './waves.js';
import { updateEnemies, updateHazards } from './enemies.js';
import { createParticles, updateScars } from './particles.js';
import { createAudio } from './audio.js';
import { drawCores, drawDeck, drawEnemies, drawLanes, drawLobArcs, drawPatchesRings, drawPlayer, drawWire } from './renderer.js';
import { drawAttract, drawGameOver, drawHUD, drawPause, drawWaveBanner } from './hud.js';
import { buildDeckTexture } from './textures.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = 1280;
canvas.height = 800;

const params = new URLSearchParams(window.location.search);
const shotParam = params.get('shot');
const seedParam = Number(params.get('seed') || 7);

const G = {
  t: 0,
  frame: 0,
  state: 'attract',
  rng: mulberry32(seedParam),
  input: createInput(),
  player: createPlayer(),
  scoring: createScoring(),
  wire: createWire(),
  waves: createWaves(),
  enemies: [],
  cores: [],
  patches: [],
  rings: [],
  lanes: [],
  particles: createParticles(mulberry32(seedParam + 101)),
  audio: createAudio(),
  hitstopT: 0,
  shearFx: null,
  shearPending: false,
  freezeAfterShear: false,
  frozen: false,
  aimTarget: null,
  scars: [],
  deathReason: '',
  hatchFlash: {},
  hatchOpen: [],
  conduitHot: [0, 0],
  busLit: null,
};
G.deckTex = buildDeckTexture();
G.playerDamage = (reason) => damagePlayer(G, reason);

attachInput(G.input, canvas, () => G.audio.init());

function resetRun() {
  G.player = createPlayer();
  G.scoring.score = 0;
  G.scoring.mult = 1;
  G.scoring.fuseT = 0;
  G.scoring.bestShear = 0;
  G.scoring.peakMult = 1;
  G.scoring.grazeCount = 0;
  G.scoring.coresCollected = 0;
  G.wire = createWire();
  G.waves = createWaves();
  G.enemies = [];
  G.cores = [];
  G.patches = [];
  G.rings = [];
  G.lanes = [];
  G.particles.clear();
  G.hitstopT = 0;
  G.shearFx = null;
  G.scars = [];
  G.deathReason = '';
  G.hatchFlash = {};
  G.hatchOpen = [];
  G.conduitHot = [0, 0];
  G.busLit = null;
  G.state = 'play';
  startWave(G, 1);
}

function update(dt) {
  if (G.frozen) return;
  G.t += dt;
  G.frame += 1;
  if (G.hitstopT > 0) {
    G.hitstopT -= dt;
    return;
  }
  if (G.shearFx && G.shearFx.t > 0) G.shearFx.t -= dt;
  G.particles.update(dt);
  updateScars(G, dt);

  if (G.state === 'attract') {
    if (G.input.anyKey || G.input.mouseClicked) {
      resetRun();
    }
    return;
  }
  if (G.state === 'pause') {
    if (pressed(G.input, 'KeyP', 'Escape')) G.state = 'play';
    if (pressed(G.input, 'KeyR')) resetRun();
    return;
  }
  if (G.state === 'gameover') {
    if (pressed(G.input, 'Space', 'KeyR') || G.input.mouseClicked) resetRun();
    return;
  }
  // PLAY
  if (pressed(G.input, 'KeyP', 'Escape')) {
    G.state = 'pause';
    return;
  }
  if (pressed(G.input, 'KeyR')) {
    resetRun();
    return;
  }
  updatePlayer(G, dt);
  tickWire(G, dt);
  tickFuse(G.scoring, dt);
  updateWaves(G, dt);
  updateEnemies(G, dt);
  updateHazards(G, dt);
  updateCores(G, dt);
  if (G.input.mouseClicked) plantPin(G);
  if (pressed(G.input, 'Space') || G.input.rightClicked) detonateArcWire(G);
  // Hum bed follows the charge level.
  G.audio.setHum(G.wire.locked ? 0.012 + (G.wire.chargeT / 1.4) * 0.03 : 0.0);
  if (G.player.dead) saveHi(G.scoring);
}

function render() {
  ctx.save();
  // Micro-shake offset.
  ctx.translate(G.particles.shakeX || 0, G.particles.shakeY || 0);
  drawDeck(ctx, G);
  drawPatchesRings(ctx, G);
  drawLanes(ctx, G);
  drawWire(ctx, G);
  drawCores(ctx, G);
  drawEnemies(ctx, G);
  drawLobArcs(ctx, G);
  drawPlayer(ctx, G);
  G.particles.draw(ctx);
  ctx.restore();
  drawHUD(ctx, G);
  drawWaveBanner(ctx, G);
  if (G.state === 'attract') drawAttract(ctx, G);
  else if (G.state === 'pause') drawPause(ctx, G);
  else if (G.state === 'gameover') drawGameOver(ctx, G);
}

let last = performance.now();
let acc = 0;
const STEP = 1000 / 60;
function frame(now) {
  requestAnimationFrame(frame);
  let elapsed = now - last;
  last = now;
  if (elapsed > 250) elapsed = 250;
  acc += elapsed;
  let steps = 0;
  while (acc >= STEP && steps < 5) {
    update(STEP / 1000);
    acc -= STEP;
    steps += 1;
    endFrame(G.input);
    if (G.shearPending && G.frame >= 2) {
      G.shearPending = false;
      detonateArcWire(G);
      if (G.freezeAfterShear) G.frozen = true;
    }
  }
  render();
}

if (shotParam) {
  G.state = 'play';
  stageShot(G, shotParam);
  if (shotParam === 'gameover') G.state = 'gameover';
}

window.__ARCLATCH__ = G;
requestAnimationFrame(frame);
