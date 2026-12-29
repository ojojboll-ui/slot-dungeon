// Reel symbols and small icons, drawn on a 32 x 32 grid. Each function returns sculpt parts.

import { ell, cap, poly, box, rotParts, rotPts, scalePts } from './sculpt.js';

const tri = (x, base, top, w, mat, z, o) => poly([x - w, base, x, top, x + w, base], mat, z, o);

export const SYMBOL_ART = {
  // A tarnished crown: five spikes, three dim jewels.
  crown() {
    const p = [
      ell(16, 20, 10, 3.2, 'black', 0, { flat: 0 }),
      box(5.5, 18, 21, 6.5, 'gold', 2, { bevel: 1.8, round: true }),
      cap(6, 24.5, 26, 24.5, 1.4, 1.4, 'gold', 3, { hk: 1.5 }),
      cap(6, 18.3, 26, 18.3, 1, 1, 'gold', 3, { hk: 1.2 }),
    ];
    for (const [x, top] of [[7.5, 10], [11.8, 12.5], [16, 5.5], [20.2, 12.5], [24.5, 10]]) {
      p.push(tri(x, 18.5, top, 2.9, 'gold', 2, { bevel: 1.3 }), ell(x, top, 1.5, 1.5, 'gold', 3, { hk: 1.5 }));
    }
    p.push(ell(16, 21.3, 2.1, 2.1, 'glowR', 4, { emit: 0.7 }), ell(10.2, 21.3, 1.3, 1.3, 'glowV', 4, { emit: 0.6 }), ell(21.8, 21.3, 1.3, 1.3, 'glowV', 4, { emit: 0.6 }));
    return p;
  },
  // A grimoire bound in violet hide, with a rune that is still awake.
  tome() {
    return [
      box(9, 7.5, 18, 20.5, 'paper', 1, { bevel: 1, tone: -1 }),
      box(6.5, 5, 18.5, 21.5, 'purple', 2, { bevel: 1.6, round: true }),
      box(5.5, 4.5, 3.4, 22.5, 'leather', 3, { bevel: 1.2, round: true }),
      poly([20, 5, 25, 5, 25, 10], 'gold', 4, { bevel: 0.8 }), poly([20, 26.5, 25, 26.5, 25, 21.5], 'gold', 4, { bevel: 0.8 }),
      poly([9, 5, 9, 9, 13, 5], 'gold', 4, { bevel: 0.8 }), poly([9, 26.5, 9, 22.5, 13, 26.5], 'gold', 4, { bevel: 0.8 }),
      ell(17, 15.5, 4.6, 4.6, 'glowV', 5, { emit: 0.8, flat: 2, cut: [ell(17, 15.5, 3, 3)], noLine: true }),
      poly([17, 12.6, 19.4, 17.4, 14.6, 17.4], 'glowV', 5, { emit: 0.9, flat: 3, noLine: true }),
      ell(17, 15.9, 0.9, 0.9, 'glowV', 6, { emit: 1, flat: 4, noLine: true }),
      box(23.5, 14, 4.5, 3.4, 'gold', 5, { bevel: 1 }),
    ];
  },
  // An alchemist's flask. Whatever is inside glows a sickly green.
  flask() {
    return [
      ell(16, 20.5, 8.6, 8.4, 'glass', 2, { tone: -1 }),
      ell(16, 21, 7, 7, 'glowG', 3, { emit: 0.75, clip: box(0, 18.5, 32, 14), noLine: true }),
      ell(16, 18.8, 6.6, 1.3, 'glowG', 4, { emit: 1, flat: 4, noLine: true }),
      box(13.4, 7.5, 5.2, 7, 'glass', 2, { bevel: 1.6, round: true, tone: -1 }),
      box(12.4, 6.2, 7.2, 2.2, 'glass', 3, { bevel: 0.9 }),
      box(13.6, 2.6, 4.8, 4.4, 'wood', 4, { bevel: 1.2, round: true }),
      ell(11.6, 18.5, 1, 2.6, 'glass', 5, { flat: 4, noLine: true, a: 0.5 }),
      ell(18.5, 23, 1, 1, 'glowG', 5, { emit: 1, flat: 4, noLine: true }), ell(14.5, 24.5, 0.7, 0.7, 'glowG', 5, { emit: 1, flat: 4, noLine: true }),
    ];
  },
  // A notched blade.
  sword() {
    // Drawn upright and longer than the tile, then turned 45 degrees so it fills the diagonal. The guard stays short, or it reads as an X.
    return rotParts([
      poly([12.9, 22, 12.9, 0, 16, -5, 19.1, 0, 19.1, 22], 'steel', 2, { bevel: 2.6 }),
      box(15.5, 0, 1, 19, 'iron', 3, { flat: 1, noLine: true }),
      poly([10, 21.4, 22, 21.4, 21, 24.4, 11, 24.4], 'gold', 4, { bevel: 1.3, round: true }),
      box(14.4, 24, 3.2, 7, 'leather', 3, { bevel: 1.1, round: true }),
      ell(16, 32.6, 2.5, 2.5, 'gold', 4),
    ], 16, 16, Math.PI / 4);
  },
  // Hellfire.
  fire() {
    const outer = [16, 1.5, 19.5, 7.5, 18.6, 11, 23.5, 8.5, 25.5, 15.5, 26.5, 22, 22.5, 28.5, 16, 30.5, 9.5, 28.5, 5.5, 22, 6.8, 14.5, 9.2, 10.5, 11.4, 14, 12.2, 7.5];
    return [
      poly(outer, 'flame', 1, { flat: 0, emit: 0.55, noOutline: true }),
      poly(scalePts(outer, 16, 19, 0.88), 'flame', 2, { flat: 1, emit: 0.8, noLine: true }),
      poly(scalePts(outer, 16, 21.5, 0.68), 'flame', 3, { flat: 2, emit: 0.9, noLine: true }),
      poly(scalePts(outer, 16, 23.5, 0.46), 'flame', 4, { flat: 3, emit: 1, noLine: true }),
      ell(16, 25.5, 2.6, 3, 'flame', 5, { flat: 4, emit: 1, noLine: true }),
    ];
  },
  // A battered heater shield.
  shield() {
    const s = [5, 4.5, 27, 4.5, 27, 15, 24, 23.5, 16, 29.5, 8, 23.5, 5, 15];
    return [
      poly(s, 'iron', 1, { bevel: 1.6 }),
      poly(scalePts(s, 16, 15.5, 0.82), 'red', 2, { bevel: 5, round: true, hk: 3.2 }),
      box(14.7, 8, 2.6, 16, 'steel', 3, { bevel: 0.9 }), box(9.6, 12.2, 12.8, 2.6, 'steel', 3, { bevel: 0.9 }),
      ell(16, 13.5, 2.2, 2.2, 'steel', 4),
      ell(7.6, 7, 0.9, 0.9, 'steel', 4), ell(24.4, 7, 0.9, 0.9, 'steel', 4), ell(16, 27, 0.9, 0.9, 'steel', 4),
    ];
  },
  // The wild: an eye that should not be open.
  eye() {
    const lid = [2.5, 16, 8.5, 9, 16, 6, 23.5, 9, 29.5, 16, 23.5, 23, 16, 26, 8.5, 23];
    return [
      tri(9.5, 10, 4.5, 1.8, 'purple', 0), tri(16, 7.5, 1.5, 1.9, 'purple', 0), tri(22.5, 10, 4.5, 1.8, 'purple', 0),
      tri(9.5, 22, 27.5, 1.8, 'purple', 0), tri(16, 24.5, 30.5, 1.9, 'purple', 0), tri(22.5, 22, 27.5, 1.8, 'purple', 0),
      poly(lid, 'purple', 1, { bevel: 2.6, round: true }),
      poly(scalePts(lid, 16, 16, 0.78, 0.66), 'bone', 2, { bevel: 2.2, round: true }),
      cap(6.5, 16, 10.5, 14.5, 0.5, 0.4, 'blood', 3, { flat: 2, noLine: true }), cap(25.5, 16, 21.5, 17.6, 0.5, 0.4, 'blood', 3, { flat: 2, noLine: true }),
      ell(16, 16, 5.6, 5.6, 'glowV', 3, { emit: 0.85 }),
      ell(16, 16, 3.4, 3.4, 'glowV', 4, { emit: 1, flat: 3, noLine: true }),
      ell(16, 16, 1.3, 4.6, 'black', 5, { flat: 0, noLine: true }),
      ell(14, 13.6, 1, 1, 'bone', 6, { flat: 4, emit: 1, noLine: true }),
    ];
  },
  // An obol for the ferryman.
  obol() {
    return [
      ell(16, 16, 12.5, 12.5, 'gold', 1, { flatTop: true, hk: 2, tone: -1 }),
      ell(16, 16, 12.5, 12.5, 'gold', 2, { cut: [ell(16, 16, 10, 10)], hk: 1.6 }),
      ell(16, 14.4, 5, 4.8, 'gold', 3, { hk: 2.4 }),
      poly([12.6, 16.5, 19.4, 16.5, 18.6, 21.5, 13.4, 21.5], 'gold', 3, { bevel: 1.2, round: true, hk: 2 }),
      ell(14, 14.8, 1.4, 1.6, 'bronze', 4, { flat: 0 }), ell(18, 14.8, 1.4, 1.6, 'bronze', 4, { flat: 0 }),
      poly([16, 16.4, 15.2, 18.2, 16.8, 18.2], 'bronze', 4, { flat: 0 }),
      box(14.6, 19.6, 0.7, 1.9, 'bronze', 4, { flat: 0 }), box(15.9, 19.6, 0.7, 1.9, 'bronze', 4, { flat: 0 }), box(17.2, 19.6, 0.7, 1.9, 'bronze', 4, { flat: 0 }),
    ];
  },
  // The scatter: a blood moon behind torn cloud.
  moon() {
    // Outer arc minus an offset inner circle: a waning crescent, horns to the right.
    const crescent = (cx, cy, r, dx, ri) => {
      const x = (r * r - ri * ri + dx * dx) / (2 * dx), a = Math.acos(x / r), b = Math.acos((x - dx) / ri), pts = [], n = 22;
      for (let i = 0; i <= n; i++) { const t = a + (2 * Math.PI - 2 * a) * i / n; pts.push(cx + r * Math.cos(t), cy + r * Math.sin(t)); }
      for (let i = 1; i < n; i++) { const t = 2 * Math.PI - b - (2 * Math.PI - 2 * b) * i / n; pts.push(cx + dx + ri * Math.cos(t), cy + ri * Math.sin(t)); }
      return rotPts(pts, cx, cy, -0.35);
    };
    return [
      ell(15.5, 16, 14, 14, 'moon', 0, { flat: 0, emit: 0.35 }),   // the unlit disc
      poly(crescent(15.5, 16, 14, 7, 10.6), 'moon', 1, { emit: 0.7, bevel: 4, round: true, tone: 1 }),
      ell(5.6, 14, 1.7, 1.9, 'moon', 2, { emit: 0.6, flat: 2, noLine: true }), ell(8.6, 22.6, 1.9, 1.6, 'moon', 2, { emit: 0.6, flat: 2, noLine: true }), ell(8.4, 8.4, 1.1, 1.1, 'moon', 2, { emit: 0.6, flat: 2, noLine: true }),
    ];
  },
  // A skull. It makes the enemy hurry.
  skull() {
    return [
      ell(16, 13, 10.4, 9.8, 'bone', 1, { hk: 3.4 }),
      poly([8.5, 16, 23.5, 16, 22, 25, 19.6, 28.5, 12.4, 28.5, 10, 25], 'bone', 1, { bevel: 2.4, round: true, tone: -1 }),
      ell(11.8, 15.2, 3, 3.2, 'black', 2, { flat: 0 }), ell(20.2, 15.2, 3, 3.2, 'black', 2, { flat: 0 }),
      ell(12.2, 15.8, 0.9, 0.9, 'glowR', 3, { emit: 1, flat: 3, noLine: true }), ell(19.8, 15.8, 0.9, 0.9, 'glowR', 3, { emit: 1, flat: 3, noLine: true }),
      poly([16, 18.2, 14.4, 21.8, 17.6, 21.8], 'black', 3, { flat: 0 }),
      box(12.6, 24.4, 6.8, 0.8, 'black', 3, { flat: 0 }),
      box(14.1, 24.4, 0.8, 3.2, 'black', 3, { flat: 0 }), box(15.6, 24.4, 0.8, 3.2, 'black', 3, { flat: 0 }), box(17.1, 24.4, 0.8, 3.2, 'black', 3, { flat: 0 }),
      poly([19, 5.5, 20.4, 8.5, 19.4, 9, 21, 12], 'black', 3, { flat: 1 }),
    ];
  },
};

export const ICON_ART = {
  chest() {
    return [
      box(5, 13, 22, 14, 'wood', 1, { bevel: 1.5 }),
      poly([5, 14, 6, 8.5, 10, 6, 22, 6, 26, 8.5, 27, 14], 'wood', 2, { bevel: 2, round: true }),
      box(8.5, 6, 2.6, 21, 'iron', 3, { bevel: 0.8 }), box(20.9, 6, 2.6, 21, 'iron', 3, { bevel: 0.8 }),
      box(5, 13, 22, 1.6, 'iron', 3, { flat: 1 }),
      box(14, 12, 4, 5, 'gold', 4, { bevel: 1 }), ell(16, 14.6, 0.8, 0.8, 'black', 5, { flat: 0 }),
    ];
  },
  anvil() {
    return [
      poly([3, 10, 28, 10, 28, 14, 21, 15.5, 20, 20, 12, 20, 11, 15.5, 7, 14.5], 'iron', 2, { bevel: 1.6 }),
      box(11.5, 19.5, 9, 3.5, 'iron', 2, { bevel: 1, tone: -1 }),
      poly([8, 23, 24, 23, 26, 28, 6, 28], 'iron', 2, { bevel: 1.4 }),
      ell(24, 8, 1.2, 1.2, 'flame', 4, { flat: 3, emit: 1, noOutline: true }), ell(20, 6, 0.8, 0.8, 'flame', 4, { flat: 4, emit: 1, noOutline: true }),
    ];
  },
  bag() {
    return [
      ell(16, 20.5, 9.5, 8.5, 'leather', 1, { hk: 3.4 }),
      poly([12.5, 12.5, 19.5, 12.5, 21, 7, 16, 9, 11, 7], 'leather', 2, { bevel: 1.2 }),
      cap(12.5, 12.6, 19.5, 12.6, 1.2, 1.2, 'gold', 3),
      ell(16, 21, 3, 3.6, 'glowC', 3, { emit: 0.9, flat: 2, noLine: true }), ell(16, 21.6, 1.4, 1.8, 'glowC', 4, { emit: 1, flat: 4, noLine: true }),
    ];
  },
  rune() {
    return [
      poly([9, 28, 8, 12, 11, 5, 16, 3, 21, 5, 24, 12, 23, 28], 'stone', 1, { bevel: 2.4, round: true }),
      poly([16, 8, 19.5, 14, 16, 20, 12.5, 14], 'glowC', 2, { flat: 2, emit: 0.9, noLine: true, cut: [poly([16, 10.6, 17.9, 14, 16, 17.4, 14.1, 14])] }),
      box(15.4, 20, 1.2, 4.5, 'glowC', 2, { flat: 3, emit: 0.9, noLine: true }),
    ];
  },
  camp() {
    const f = [16, 5, 19, 11, 21.5, 9.5, 22.5, 17, 19.5, 22, 12.5, 22, 9.5, 17, 10.5, 10.5, 13, 12.5];
    return [
      cap(6, 27, 26, 23, 2.2, 2.2, 'wood', 1), cap(6, 23, 26, 27, 2.2, 2.2, 'wood', 2),
      poly(f, 'flame', 3, { flat: 1, emit: 0.8, noOutline: true }), poly(scalePts(f, 16, 18, 0.66), 'flame', 4, { flat: 3, emit: 1, noLine: true }),
      ell(16, 19, 1.8, 2.2, 'flame', 5, { flat: 4, emit: 1, noLine: true }),
    ];
  },
  heart() {
    return [
      ell(11, 12.5, 6.6, 6.4, 'blood', 1, { tone: 1 }), ell(21, 12.5, 6.6, 6.4, 'blood', 1, { tone: 1 }),
      poly([5, 15, 27, 15, 16, 28.5], 'blood', 1, { bevel: 4, round: true, tone: 1 }),
      ell(9.5, 10.5, 1.6, 1.2, 'glowR', 3, { flat: 4, noLine: true }),
    ];
  },
  soul() {
    const f = [16, 3, 20, 10, 23, 17, 21.5, 24, 16, 28, 10.5, 24, 9, 17, 12.5, 11];
    return [
      poly(f, 'glowC', 1, { flat: 1, emit: 0.7, noOutline: true }), poly(scalePts(f, 16, 19, 0.66), 'glowC', 2, { flat: 3, emit: 1, noLine: true }),
      ell(14, 19, 1.1, 1.5, 'black', 3, { flat: 0, noLine: true }), ell(18, 19, 1.1, 1.5, 'black', 3, { flat: 0, noLine: true }),
    ];
  },
  potion() {
    return [
      ell(16, 21, 7.5, 7.5, 'glass', 2, { tone: -1 }),
      ell(16, 21.5, 6, 6, 'glowR', 3, { emit: 0.7, clip: box(0, 19, 32, 14), noLine: true }),
      box(13.6, 9, 4.8, 6, 'glass', 2, { bevel: 1.4, round: true }), box(13.8, 5, 4.4, 4.4, 'wood', 4, { bevel: 1.1, round: true }),
      ell(12.4, 19, 0.9, 2.2, 'glass', 5, { flat: 4, noLine: true }),
    ];
  },
};
