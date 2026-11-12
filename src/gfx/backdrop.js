// Procedural stage backdrops. One per realm, built from the realm's biome, seed and palette shift, so no two
// realms look alike: wall texture, architecture, props, light colour, fog and weather all vary.

import { sculpt, makeMats, ell, cap, poly, box, field, hash2, fbm, scalePts } from './sculpt.js';
import { seededRng } from '../rng.js';

export const BW = 240, BH = 224, FLOOR = 176;   // the ground line characters stand on

const LIGHTS = {
  crypt:    [[1.5, 0.78, 0.36], [1.4, 0.6, 0.3], [1.2, 0.9, 0.5]],
  ossuary:  [[0.5, 1.4, 0.55], [0.8, 1.3, 0.4], [0.45, 1.2, 0.9]],
  sunken:   [[0.3, 1.1, 1.4], [0.35, 1.3, 1.1], [0.5, 0.8, 1.5]],
  wildwood: [[0.75, 0.85, 1.4], [1.0, 0.7, 1.3], [0.6, 1.1, 1.2]],
  forge:    [[1.7, 0.5, 0.2], [1.6, 0.36, 0.16], [1.7, 0.7, 0.2]],
  frost:    [[0.6, 0.95, 1.6], [0.8, 0.9, 1.5], [0.55, 1.2, 1.5]],
  sanctum:  [[1.5, 1.0, 0.45], [1.3, 0.5, 1.2], [1.5, 0.8, 0.6]],
};
const STYLE = {
  crypt:    { wall: 'bricks', stone: { h: 236, s: 0.1, l: 0.3 },  ambient: [0.34, 0.32, 0.46], weather: 'dust',   glow: 'flame' },
  ossuary:  { wall: 'skulls', stone: { h: 44, s: 0.2, l: 0.36 },  ambient: [0.34, 0.4, 0.36],  weather: 'spores', glow: 'glowG' },
  sunken:   { wall: 'bricks', stone: { h: 178, s: 0.2, l: 0.26 }, ambient: [0.26, 0.4, 0.46],  weather: 'drip',   glow: 'glowC', moss: true },
  wildwood: { wall: 'sky',    stone: { h: 130, s: 0.16, l: 0.2 }, ambient: [0.36, 0.38, 0.54], weather: 'spores', glow: 'glowC' },
  forge:    { wall: 'rock',   stone: { h: 12, s: 0.16, l: 0.22 }, ambient: [0.46, 0.3, 0.3],   weather: 'embers', glow: 'flame' },
  frost:    { wall: 'bricks', stone: { h: 208, s: 0.22, l: 0.38 }, ambient: [0.4, 0.46, 0.6],  weather: 'snow',   glow: 'glowC', ice: true },
  sanctum:  { wall: 'bricks', stone: { h: 268, s: 0.12, l: 0.27 }, ambient: [0.4, 0.34, 0.46], weather: 'dust',   glow: 'glowV', windows: true },
};

export function buildBackdrop(biome) {
  const S = STYLE[biome.id] || STYLE.crypt, rng = seededRng(biome.seed), seed = biome.seed & 0xffff;
  const mats = makeMats({ hue: biome.hue, sat: biome.sat, map: { stone: S.stone, moss: { h: 104 + biome.hue, s: 0.34, l: 0.26 } } });
  const parts = [], lights = [];
  const lightCol = LIGHTS[biome.id][biome.light % 3];

  // --- wall ---
  if (S.wall === 'bricks') {
    const bw = rng.pick([14, 16, 20]), bh = rng.pick([7, 8, 10]);
    parts.push(field(0, 0, BW, FLOOR, (x, y) => {
      const row = Math.floor(y / bh), xx = x + (row & 1 ? bw / 2 : 0), col = Math.floor(xx / bw), fx = xx - col * bw, fy = y - row * bh;
      const edge = Math.min(fx, bw - fx, fy, bh - fy), r = hash2(col, row, seed);
      if (edge < 1) return { h: 0, tone: -2 };
      const mossy = S.moss && hash2(col, row, seed + 5) + y / FLOOR * 0.5 > 1.05;
      return { h: 0.5 + r * 0.5 + (edge < 2 ? -0.25 : 0) + fbm(x / 5, y / 5, seed) * 0.3, tone: (r < 0.14 ? -1 : r > 0.9 ? 1 : 0) - (y < 30 ? 1 : 0), mat: mossy ? 'moss' : undefined };
    }, 'stone', 0, { hk: 2.4 }));
  } else if (S.wall === 'rock') {
    parts.push(field(0, 0, BW, FLOOR, (x, y) => {
      const n = fbm(x / 22, y / 16, seed), crack = Math.abs(fbm(x / 13 + 9, y / 13, seed + 3) - 0.5);
      if (crack < 0.018 && y > 40) return { h: 0, mat: 'flame', tone: 1 };
      return { h: n * 1.6, tone: (n < 0.36 ? -1 : 0) - (y < 36 ? 1 : 0) };
    }, 'stone', 0, { hk: 4 }));
  } else if (S.wall === 'skulls') {
    parts.push(field(0, 0, BW, FLOOR, (x, y) => {
      const row = Math.floor(y / 11), xx = x + (row & 1 ? 6 : 0), col = Math.floor(xx / 12), dx = xx - col * 12 - 6, dy = y - row * 11 - 5, d = Math.hypot(dx / 5.4, dy / 5);
      if (d >= 1) return { h: 0, tone: -2 };
      const socket = Math.hypot(Math.abs(dx) - 2.1, dy - 0.4) < 1.4 || (Math.abs(dx) < 0.8 && dy > 1.8 && dy < 3.6);
      return socket ? { h: 0.2, tone: -3 } : { h: Math.sqrt(1 - d * d), tone: (hash2(col, row, seed) < 0.2 ? -1 : 0) - (y < 30 ? 1 : 0) };
    }, 'stone', 0, { hk: 3 }));
  } else { // open sky over a dead wood
    parts.push(field(0, 0, BW, FLOOR, (x, y) => ({ h: 0, tone: Math.round(-2 + y / FLOOR * 2.4 + (hash2(x, y, seed) - 0.5) * 0.8) }), 'purple', 0, { flat: 2 }));
    const mx = rng.range(70, 170), my = rng.range(30, 60), mr = rng.range(13, 20);
    parts.push(ell(mx, my, mr + 5, mr + 5, 'glowC', 0.3, { flat: 0, emit: 0.35, noLine: true }), ell(mx, my, mr, mr, 'bone', 0.5, { emit: 0.75, hk: 5 }), ell(mx - mr * 0.3, my - mr * 0.2, mr * 0.2, mr * 0.18, 'bone', 0.6, { emit: 0.7, flat: 2, noLine: true }));
    lights.push({ x: mx, y: my, z: 60, r: 220, color: lightCol.map(v => v * 0.55), flicker: 0 });
    for (let i = 0; i < 9; i++) {
      const x = rng.range(-10, BW + 10), w = rng.range(4, 11), far = i < 5, top = rng.range(-10, 40);
      parts.push(cap(x, FLOOR + 4, x + rng.range(-8, 8), top, w, w * 0.6, 'wood', far ? 1 : 2, { tone: far ? -2 : -1, hk: 3 }));
      for (let b = 0; b < 3; b++) { const y = rng.range(30, 120), s = rng.pick([-1, 1]); parts.push(cap(x, y, x + s * rng.range(14, 34), y - rng.range(10, 30), w * 0.4, 0.6, 'wood', far ? 1 : 2, { tone: far ? -2 : -1 })); }
    }
  }

  // --- architecture and props (never in a wood) ---
  const torch = (x, y) => {
    parts.push(box(x - 1.5, y, 3, 9, 'iron', 4, { bevel: 0.8 }), poly([x - 4, y, x + 4, y, x + 2.5, y + 3.5, x - 2.5, y + 3.5], 'iron', 4.2, { bevel: 0.8 }));
    const f = [x, y - 12, x + 2.5, y - 6, x + 4, y - 2, x + 2, y + 1, x - 2, y + 1, x - 4, y - 2, x - 2, y - 7];
    parts.push(poly(f, S.glow, 5, { flat: 1, emit: 0.9, noOutline: true, noLine: true }), poly(scalePts(f, x, y - 2, 0.55), S.glow, 5.1, { flat: 3, emit: 1, noLine: true }));
    lights.push({ x, y: y - 6, z: 22, r: 120, color: lightCol, flicker: 1, flame: true });
  };
  if (S.wall !== 'sky') {
    const nP = rng.range(2, 3), pillarW = rng.range(14, 20), style = rng.int(3);
    const xs = nP === 2 ? [rng.range(8, 20), BW - rng.range(8, 20) - pillarW] : [rng.range(4, 12), (BW - pillarW) / 2, BW - rng.range(4, 12) - pillarW];
    // a recess or arch between the pillars
    const ax = BW / 2 + rng.range(-10, 10), aw = rng.range(34, 52), ah = rng.range(70, 100);
    if (nP === 2) {
      parts.push(ell(ax, FLOOR - ah + aw, aw + 5, aw + 5, 'stone', 1, { hk: 2, tone: 1, clip: box(0, 0, BW, FLOOR - ah + aw) }), box(ax - aw - 5, FLOOR - ah + aw, aw * 2 + 10, ah, 'stone', 1, { bevel: 2, tone: 1 }),
        ell(ax, FLOOR - ah + aw, aw, aw, 'black', 1.5, { flat: 0, clip: box(0, 0, BW, FLOOR - ah + aw) }), box(ax - aw, FLOOR - ah + aw, aw * 2, ah - aw, 'black', 1.5, { flat: 0 }));
      if (S.windows) { parts.push(ell(ax, FLOOR - ah + aw + 6, aw - 10, aw - 4, S.glow, 1.7, { flat: 1, emit: 0.7, noLine: true, clip: box(0, 0, BW, FLOOR - 26) }), box(ax - 1, FLOOR - ah + 10, 2, ah - 30, 'black', 1.8, { flat: 0 }), box(ax - aw + 8, FLOOR - ah + aw + 4, aw * 2 - 16, 2, 'black', 1.8, { flat: 0 })); lights.push({ x: ax, y: FLOOR - ah + aw, z: 40, r: 150, color: lightCol.map(v => v * 0.7), flicker: 0 }); }
      else for (let i = 0; i < 3; i++) parts.push(box(ax - aw + 6 + i * (aw * 2 - 12) / 3, FLOOR - 26 - i % 2 * 12, (aw * 2 - 24) / 3, 26 + i % 2 * 12, 'stone', 1.6, { bevel: 2, tone: -1 }));
    }
    for (const x of xs) {
      parts.push(box(x, -2, pillarW, FLOOR + 2, 'stone', 3, { bevel: 3, round: true, hk: 5, tone: 1 }), box(x - 3, 0, pillarW + 6, 7, 'stone', 3.4, { bevel: 2, hk: 3, tone: 1 }), box(x - 3, FLOOR - 8, pillarW + 6, 8, 'stone', 3.4, { bevel: 2, hk: 3, tone: 1 }));
      if (style === 0) for (let i = 1; i < 3; i++) parts.push(box(x + i * pillarW / 3 - 0.5, 9, 1, FLOOR - 19, 'black', 3.5, { flat: 1, noLine: true }));
      if (style === 1) parts.push(box(x - 1, 60, pillarW + 2, 4, 'iron', 3.6, { bevel: 1 }), box(x - 1, 110, pillarW + 2, 4, 'iron', 3.6, { bevel: 1 }));
      torch(x + pillarW / 2, rng.range(74, 96));
    }
    // hanging chains, banners, icicles
    for (let i = 0; i < rng.range(1, 3); i++) { const x = rng.range(30, BW - 30), len = rng.range(20, 70); for (let y = 0; y < len; y += 5) parts.push(ell(x, y + 2, 1.6, 2.6, 'iron', 2.5, { cut: [ell(x, y + 2, 0.6, 1.5)] })); }
    if (S.windows || rng.int(2)) { const x = rng.pick([58, 172]) + rng.range(-8, 8), w = 16; parts.push(poly([x, 8, x + w, 8, x + w, 62, x + w / 2, 54, x, 62], 'red', 2.6, { bevel: 2, round: true }), ell(x + w / 2, 30, 3.5, 3.5, 'gold', 2.8, { cut: [ell(x + w / 2, 30, 2, 2)] })); }
    if (S.ice) for (let i = 0; i < 14; i++) { const x = rng.range(0, BW), l = rng.range(8, 30); parts.push(poly([x - 3, 0, x + 3, 0, x, l], 'glass', 3.8, { bevel: 1.2, tone: 1 })); }
    if (S.moss) for (let i = 0; i < 8; i++) { const x = rng.range(0, BW), l = rng.range(10, 40); parts.push(cap(x, 0, x + rng.range(-4, 4), l, 1.2, 0.5, 'moss', 3.7)); }
  }

  // --- floor ---
  parts.push(field(0, FLOOR, BW, BH - FLOOR, (x, y) => {
    const rowH = 7 + y * 0.5, row = Math.floor(Math.sqrt(y) * 1.6), fy = (Math.sqrt(y) * 1.6 - row), tile = 26 + row * 8, xx = (x - BW / 2) * (1 - row * 0.04) + 400 + (row & 1 ? tile / 2 : 0), col = Math.floor(xx / tile), fx = xx - col * tile;
    if (S.wall === 'sky') return { h: fbm(x / 9, y / 3, seed) , tone: -1 + (fbm(x / 20, y / 6, seed + 2) > 0.6 ? 1 : 0), mat: 'moss' };
    if (fx < 1.2 || fy < 0.12) return { h: 0, tone: -2 };
    return { h: 0.6 + hash2(col, row, seed + 9) * 0.4 + fbm(x / 6, y / 3, seed) * 0.3, tone: hash2(col, row, seed + 4) < 0.18 ? -1 : 0 };
  }, 'stone', 6, { hk: 2.2, hz: 0 }));
  parts.push(box(0, FLOOR - 1, BW, 2, 'black', 6.5, { flat: 0, noLine: true }));
  // debris on the floor edges
  for (let i = 0; i < rng.range(3, 6); i++) {
    const x = rng.pick([rng.range(4, 34), rng.range(BW - 34, BW - 6), rng.range(100, 140)]), y = FLOOR + rng.range(6, 30), k = rng.int(4);
    if (k === 0) parts.push(ell(x, y, 4, 3.6, 'bone', 7), ell(x - 1.4, y, 1, 1.1, 'black', 7.2, { flat: 0 }), ell(x + 1.6, y, 1, 1.1, 'black', 7.2, { flat: 0 }));
    else if (k === 1) parts.push(cap(x - 5, y, x + 5, y + 1, 1.1, 1.1, 'bone', 7), ell(x - 5.5, y, 1.6, 1.6, 'bone', 7), ell(x + 5.5, y + 1, 1.6, 1.6, 'bone', 7));
    else if (k === 2) parts.push(ell(x, y, 6, 3, 'stone', 7, { hk: 3 }), ell(x + 5, y + 1, 3, 2, 'stone', 7, { hk: 2 }));
    else if (S.glow !== 'flame') { parts.push(poly([x - 3, y + 2, x - 1, y - 9, x + 2, y - 6, x + 4, y + 2], S.glow, 7, { bevel: 1.5, emit: 0.6 })); lights.push({ x, y: y - 5, z: 10, r: 46, color: lightCol.map(v => v * 0.6), flicker: 0.3 }); }
  }

  const img = sculpt(BW, BH, parts, mats, { seed, outline: false, relief: 1.1 });
  // fog: darken towards the top and tint with the realm's light, baked into the albedo
  const fog = 0.25 + biome.fog * 0.35;
  for (let y = 0; y < BH; y++) for (let x = 0; x < BW; x++) {
    const k = (y * BW + x) * 4, em = img.normal[k + 3] / 255, t = Math.max(0, 1 - y / 70) * fog * (1 - em);
    img.albedo[k] *= 1 - t; img.albedo[k + 1] *= 1 - t; img.albedo[k + 2] *= 1 - t * 0.8;
  }
  return { img, lights, ambient: S.ambient, weather: S.weather, lightCol, glow: S.glow };
}
