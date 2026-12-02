// constants.js — geometry, palette, enemy stats, scoring tables for ARCLATCH.
export const W = 1280;
export const H = 800;
export const HUD_H = 72;
// Grate x-centers (furnace vents): baked recess + per-frame glow bars.
export const GRATE_XS = [150, 370, 590, 810, 1030];

// Playable steel deck inside the 1280x800 viewport (1200x660 usable, rails at the rim).
export const DECK = { x: 40, y: 92, w: 1200, h: 668 };

// Rev 16: corner trenches inset >=26 px clear of vents; compact floor seal at the middle-bay centre.
export const SUB_BAYS = [
  { x: 52, y: 142, w: 176, h: 143 },
  { x: 1052, y: 142, w: 176, h: 143 },
  { x: 52, y: 567, w: 176, h: 143 },
  { x: 1052, y: 567, w: 176, h: 143 },
  { x: 600, y: 560, w: 80, h: 80, seal: 1 }, // Rev 17: r=40 floor seal, centre (640,600)
];

export const PAL = {
  floor: '#070a12', // Rev 17: deepened to protect bgMean <= 31.0 under luminous trenches
  floorAlt: '#0a0f1a',
  seam: '#232938',
  railBrass: '#d89b2b',
  railDark: '#232938',
  outline: '#0b0e14',
  player: '#f4f7fb',
  playerCobalt: '#2b6cff',
  wire: '#4ef2ff',
  wireHot: '#ffffff',
  wireAmber: '#ffb02e',
  crimson: '#ff3b4e',
  chargeLane: '#ff2a3c',
  acid: '#e5ff3b',
  tungsten: '#ff7a1a',
  gold: '#ffd23e',
  slag: '#ff8a3d',
  hudBar: '#0d111a',
  hudBrass: '#d89b2b',
  vermilion: '#ff4a3d',
  ivory: '#f4f7fb',
  dim: '#8a93a6',
};

export const PLAYER_R = 17;
export const PLAYER_SPEED = 340;
export const DASH_DIST = 110;
export const DASH_CD = 1.4;
export const GRAZE_HALO = 46;
export const SHEAR_HALF = 27; // 54 px-wide Plasma Shear Corridor
export const PIN_MAX = 2;
export const WIRE_MIN = 120;
export const WIRE_MAX = 640;
export const CHARGE_MAX = 1.4;
export const SURGE_SPEED = 420;
export const COMBO_FUSE_MAX = 4.0;
export const CORE_MAGNET = 120;

// Perimeter hatch doors: double-shutter gates in the rails ('h' top/bottom, 'v' sides).
export const HATCH_GATES = [
  { x: 240, y: 84, o: 'h' }, { x: 640, y: 84, o: 'h' }, { x: 1040, y: 84, o: 'h' },
  { x: 240, y: 768, o: 'h' }, { x: 640, y: 768, o: 'h' }, { x: 1040, y: 768, o: 'h' },
  { x: 32, y: 312, o: 'v' }, { x: 32, y: 532, o: 'v' },
  { x: 1248, y: 312, o: 'v' }, { x: 1248, y: 532, o: 'v' },
];

// Floor conduits: brass capacitor pads; wire across a ring boosts charge +35%.
export const CONDUITS = [
  { x: 260, y: 426 },
  { x: 1020, y: 426 },
];
export const CONDUIT_R = 46;
export const CONDUIT_BOOST = 1.35;

// Enemy archetype table: base score, radius, speed, hp, behaviour tag.
export const ENEMIES = {
  beetle: { name: 'SLAG-BEETLE', score: 100, r: 16, speed: 92, hp: 1, color: '#ff3b4e', vent: '#ff8a3d' },
  cutter: { name: 'VOLT-CUTTER', score: 180, r: 14, speed: 150, hp: 1, color: '#e5ff3b', vent: '#fff200' },
  ram: { name: 'ANVIL-RAM', score: 250, r: 20, speed: 760, hp: 1, color: '#ff7a1a', vent: '#ffb02e' },
  mortar: { name: 'KILN-MORTAR', score: 300, r: 18, speed: 26, hp: 2, color: '#c98a4b', vent: '#ff3b4e' },
  warden: { name: 'FURNACE WARDEN', score: 1500, r: 34, speed: 42, hp: 6, color: '#8a6d3b', vent: '#ffb02e' },
};

// Wave compositions: [type, count] per wave (wave 6+ repeats a mixed formation).
export const WAVES = {
  1: [['beetle', 4]],
  2: [['beetle', 4], ['cutter', 2]],
  3: [['beetle', 5], ['cutter', 2], ['ram', 2]],
  4: [['beetle', 5], ['cutter', 3], ['ram', 2], ['mortar', 2]],
  5: [['beetle', 4], ['cutter', 3], ['ram', 2], ['mortar', 2], ['warden', 1]],
  6: [['beetle', 6], ['cutter', 4], ['ram', 3], ['mortar', 3], ['warden', 1]],
};

export function waveComp(wave) {
  if (WAVES[wave]) return WAVES[wave];
  return [['beetle', 6], ['cutter', 4], ['ram', 3], ['mortar', 3], ['warden', 1]];
}

// Voltage multiplier tiers: wire length and charge time each add tiers (cap x12).
export function voltageTier(wireLen, chargeT) {
  let tier = 1;
  if (wireLen > 320) tier += 1;
  if (wireLen > 480) tier += 1;
  if (chargeT >= 0.7) tier += 1;
  if (chargeT >= 1.4) tier += 2;
  return Math.min(12, tier);
}

export function multLabel(mult) {
  return mult >= 10 ? `×${mult} OVERLOAD` : `×${mult} VOLT`; // Rev 17: × glyph everywhere
}
