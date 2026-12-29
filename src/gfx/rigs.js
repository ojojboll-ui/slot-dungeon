// Character rigs. A rig turns a spec (build, gear, materials) and a pose into sculpt parts, in a 64 x 64 design
// space with the feet at GROUND and the figure facing right. Sheets of 4 animations x 4 frames are rendered from
// them (see sheets.js), at any scale and in any palette, which is where the enemy variety comes from.

import { ell, cap, poly, box, rotParts, rot } from './sculpt.js';

export const GROUND = 60, ROOT_X = 25;
const D = Math.PI / 180;
const dir = t => [Math.sin(t), Math.cos(t)];                 // 0 = down, 90deg = forward, 180deg = up
const add = (p, d, l) => [p[0] + d[0] * l, p[1] + d[1] * l];
const mix = (a, b, t) => a + (b - a) * t;

// Two-bone IK: the joint between a and b for bones l1, l2, bending towards `bend` (+1 forward, -1 back).
function joint(a, b, l1, l2, bend) {
  const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.min(l1 + l2 - 0.01, Math.max(0.01, Math.hypot(dx, dy)));
  const k = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - k * k));
  const ux = dx / d, uy = dy / d;
  return [a[0] + ux * k + uy * h * bend, a[1] + uy * k - ux * h * bend];
}

// Weapons are drawn along +x with the grip at the origin, then rotated into the hand.
const WEAPONS = {
  sword: (m, g) => [
    box(-2.6, -0.9, 5.2, 1.8, 'leather', 0, { bevel: 0.6 }), ell(-3.6, 0, 1.4, 1.4, m.trim, 1),
    box(2.2, -3.4, 1.7, 6.8, m.trim, 1, { bevel: 0.6 }),
    poly([3.8, -1.7, 19, -1.5, 23, 0, 19, 1.5, 3.8, 1.7], m.blade, 0, { bevel: 1.5 }),
  ],
  greatsword: (m) => [
    box(-4, -1, 8, 2, 'leather', 0, { bevel: 0.6 }), ell(-5, 0, 1.7, 1.7, m.trim, 1),
    poly([3.6, -4.6, 5.6, -4.2, 5.6, 4.2, 3.6, 4.6], m.trim, 1, { bevel: 0.7 }),
    poly([5.4, -2.5, 27, -2.2, 32, 0, 27, 2.2, 5.4, 2.5], m.blade, 0, { bevel: 2.2 }),
    box(7, -0.45, 17, 0.9, 'iron', 1, { flat: 1, noLine: true }),
  ],
  dagger: (m) => [
    box(-2, -0.8, 4, 1.6, 'leather', 0, { bevel: 0.5 }), box(1.8, -2.2, 1.3, 4.4, m.trim, 1),
    poly([3, -1.3, 10, -1, 12.5, 0, 10, 1, 3, 1.3], m.blade, 0, { bevel: 1.1 }),
  ],
  staff: (m, g) => [
    cap(-15, 0, 15, 0, 0.9, 0.9, 'wood', 0),
    poly([14, -1.2, 18, -4, 20, -3, 17, 0, 20, 3, 18, 4, 14, 1.2], m.trim, 1, { bevel: 0.8 }),
    ell(20.5, 0, 2.9, 2.9, g, 2, { emit: 0.9 }), ell(20, -0.6, 1.1, 1.1, g, 3, { emit: 1, flat: 4, noLine: true }),
  ],
  cleaver: (m) => [
    box(-3, -1, 7, 2, 'wood', 0, { bevel: 0.6 }),
    poly([3.5, -1.4, 15, -2.4, 17, 0, 16, 6.5, 5, 6, 4, 2], m.blade, 0, { bevel: 1.6 }),
    ell(13.5, 4, 0.8, 0.8, 'black', 1, { flat: 0 }),
  ],
  mace: (m) => [
    cap(-4, 0, 12, 0, 1, 1, 'wood', 0), ell(14.5, 0, 3.8, 3.8, m.blade, 1),
    poly([14.5, -3.4, 13.2, -6.4, 15.8, -6.4].reverse(), m.blade, 0), poly([14.5, 3.4, 13.2, 6.4, 15.8, 6.4], m.blade, 0), poly([17.8, 0, 20.8, -1.3, 20.8, 1.3], m.blade, 0),
  ],
  scythe: (m) => [
    cap(-16, 0, 17, 0, 0.9, 0.9, 'wood', 0),
    poly([15, -1.2, 19, -1.6, 20.5, 4, 18.5, 11, 14, 16, 8.5, 18, 13, 13.5, 15.5, 8, 15.5, 2.5], m.blade, 1, { bevel: 1.3 }),
  ],
  club: () => [cap(-3, 0, 15, 0, 1.2, 2.8, 'bone', 0), ell(15.5, 0, 3, 2.6, 'bone', 0)],
};

function weapon(kind, hand, theta, mats, glow, z) {
  if (!kind || !WEAPONS[kind]) return [];
  const parts = WEAPONS[kind](mats, glow).map(p => ({ ...p, z: z + p.z * 0.1 }));
  return rotParts(parts.map(p => movePart(p, hand[0], hand[1])), hand[0], hand[1], Math.PI / 2 - theta);
}
function movePart(p, dx, dy) {
  const q = { ...p };
  if (p.t === 'ell') { q.x += dx; q.y += dy; } else if (p.t === 'cap') { q.x1 += dx; q.y1 += dy; q.x2 += dx; q.y2 += dy; }
  else if (p.t === 'poly') q.pts = p.pts.map((v, i) => v + (i & 1 ? dy : dx));
  return q;
}

/**
 * A humanoid in profile.
 * @param S spec, see HEROES / ENEMY_SPECS in characters.js
 * @param P pose: { bob, lean, crouch, step, stride, aF:[deg,deg], aB:[deg,deg], wpn:deg, head:deg, cape, hover }
 */
export function humanoid(S, P) {
  const b = S.build, parts = [];
  const gx = ROOT_X + (P.step || 0), gy = GROUND - (S.ghost ? 5 + (P.hover || 0) : 0);
  const lean = (P.lean || 0) + (b.hunch || 0), crouch = P.crouch || 0, stride = (b.stance ?? 4) + (P.stride || 0);
  const legL = b.leg, hip = [gx, gy - legL + crouch - 0.5 + (P.bob || 0) * 0.3];
  const up = [Math.sin(lean), -Math.cos(lean)], fwd = [Math.cos(lean), Math.sin(lean)];
  const chest = add(hip, up, b.torso + (P.bob || 0) * 0.7);
  const shoulder = add(add(chest, up, -2.2), fwd, 0.6);
  const neck = add(chest, up, 0.8);
  const headA = lean * 0.6 + (P.head || 0) * D;
  const head = add(add(neck, [Math.sin(headA), -Math.cos(headA)], b.head * 0.82), fwd, 1.4);
  const m = { armor: S.armor, cloth: S.cloth, skin: S.skin, legs: S.legs || S.armor, arms: S.arms || S.armor, trim: S.trim || 'bronze', blade: S.blade || 'steel' };
  const lr = b.limb;

  // --- cape ---
  if (S.cape) {
    const sw = (P.cape || 0), bx = hip[0] - 7 - sw, by = gy - 3 - Math.abs(sw) * 0.3;
    const pts = [shoulder[0] + 1, shoulder[1] - 2.5, shoulder[0] - 4.5, shoulder[1] + 2, hip[0] - 7.5 - sw * 0.6, hip[1] + 1, bx - 4, by - 5];
    if (S.tatter) pts.push(bx - 5, by, bx - 2.5, by - 3, bx - 0.5, by + 1, bx + 2, by - 2.5, bx + 4, by);
    else pts.push(bx - 4.5, by, bx + 4, by);
    pts.push(hip[0] - 1.5, hip[1] + 5, shoulder[0] + 2, shoulder[1] + 4);
    parts.push(poly(pts, S.cape, 0, { bevel: 2.5, round: true, hk: 2 }));
  }

  // --- arms (computed first, the back arm is drawn behind the body) ---
  const arm = (a, sh) => {
    const t1 = a[0] * D + lean * 0.5, t2 = t1 + a[1] * D;
    const elbow = add(sh, dir(t1), b.arm * 0.5), hand = add(elbow, dir(t2), b.arm * 0.52);
    return { sh, elbow, hand, t2 };
  };
  const aF = arm(P.aF, shoulder), aB = arm(P.aB, add(shoulder, fwd, 1.6));
  const drawArm = (A, z, mat) => {
    parts.push(cap(A.sh[0], A.sh[1], A.elbow[0], A.elbow[1], lr + 0.5, lr, mat, z), cap(A.elbow[0], A.elbow[1], A.hand[0], A.hand[1], lr, lr - 0.4, mat, z + 0.1),
      ell(A.hand[0], A.hand[1], lr - 0.2, lr - 0.2, S.gloves || S.skin, z + 0.2));
  };
  drawArm(aB, 1, m.arms);
  if (S.weaponB) parts.push(...weapon(S.weaponB, aB.hand, aB.t2 + (P.wpnB ?? P.wpn ?? 60) * D, m, S.glow, 0.8));

  // --- legs ---
  if (!S.ghost && !S.robe) {
    const leg = (footX, lift, z, shade) => {
      const foot = [gx - (P.step || 0) * 0.5 + footX, GROUND - 1.6 - lift], knee = joint(hip, foot, legL * 0.52, legL * 0.52, 1);
      parts.push(cap(hip[0], hip[1], knee[0], knee[1], lr + 1.1, lr + 0.4, m.legs, z, { tone: shade }), cap(knee[0], knee[1], foot[0], foot[1], lr + 0.4, lr - 0.1, m.legs, z + 0.1, { tone: shade }),
        cap(foot[0] - 0.6, foot[1] + 0.4, foot[0] + 3.2, foot[1] + 0.6, lr, lr - 0.5, S.boots || 'leather', z + 0.2, { tone: shade }));
    };
    leg(-stride - 0.5, P.liftB || 0, 2, -1);
    leg(stride + 1, P.liftF || 0, 3, 0);
  }

  // --- torso ---
  const waist = b.waist, chestR = b.chest;
  parts.push(cap(hip[0], hip[1] - 0.5, chest[0], chest[1] - 1, waist, chestR, m.armor, 4, { hk: 3.4 }));
  if (b.female) parts.push(ell(hip[0], hip[1] + 0.2, waist + 1.3, 2.6, m.legs, 3.9), ell(chest[0] + 1.6, chest[1] + 0.6, 2.6, 2.3, m.armor, 4.2, { hk: 1.6 }));
  if (S.belt !== false) parts.push(cap(hip[0] - waist + 0.4, hip[1] - 0.6, hip[0] + waist - 0.2, hip[1] - 0.2, 1.3, 1.3, S.belt || 'leather', 4.5, { hk: 1.2 }), ell(hip[0] + waist - 1.4, hip[1] - 0.4, 1, 1, m.trim, 4.6));
  if (S.ribs) for (let i = 0; i < 3; i++) { const c = add(hip, up, b.torso * (0.42 + i * 0.2)); parts.push(cap(c[0] - 2.5, c[1], c[0] + chestR - 1.2, c[1] + 0.6, 0.55, 0.55, 'black', 4.3, { flat: 0, noLine: true })); }
  if (S.tabard) {
    const y0 = hip[1] + 0.5, y1 = hip[1] + legL * 0.62, x0 = hip[0] - waist * 0.5, x1 = hip[0] + waist + 0.6, sw = (P.cape || 0) * 0.4;
    parts.push(poly([x0, y0, x1, y0, x1 + 1 - sw, y1 - 2, x1 - 0.8 - sw, y1 + 1, (x0 + x1) / 2 - sw, y1 - 2, x0 + 0.6 - sw, y1 + 1, x0 - 0.5 - sw, y1 - 3], S.tabard, 4.4, { bevel: 1.4, round: true, hk: 1.4 }));
  }
  if (S.robe) {
    const sw = (P.cape || 0), by = S.ghost ? gy - 2 : GROUND - 0.5, w = S.ghost ? 6 : 7.5;
    const pts = [chest[0] - chestR + 0.5, chest[1] + 1, hip[0] - waist - 1, hip[1], gx - w - sw, by - 3];
    if (S.tatter || S.ghost) pts.push(gx - w - 1 - sw, by + 2, gx - w + 2.5 - sw, by - 2.5, gx - 2.5 - sw, by + 3, gx + 0.5, by - 2, gx + 3.5, by + 2.5, gx + w - 1, by - 2);
    else pts.push(gx - w - 0.5 - sw, by, gx + w + 1, by);
    pts.push(gx + w + 1, by - 3.5, hip[0] + waist + 1.2, hip[1], chest[0] + chestR - 0.5, chest[1] + 1);
    parts.push(poly(pts, S.robe, 3.5, { bevel: 3, round: true, hk: 2.6 }));
  }

  // --- head ---
  const hr = b.head, hx = head[0], hy = head[1];
  switch (S.head) {
    case 'helm':
      parts.push(ell(hx, hy, hr, hr + 0.4, m.armor, 6, { hk: 3.4 }),
        poly([hx + 0.5, hy - 1.2, hx + hr + 0.4, hy - 1.6, hx + hr + 0.4, hy - 0.2, hx + 0.5, hy + 0.2], 'black', 6.3, { flat: 0, noLine: true }),
        box(hx + hr * 0.45, hy - 1, 0.9, hr + 0.6, 'black', 6.3, { flat: 0, noLine: true }),
        poly([hx - 1.5, hy - hr - 0.2, hx - 5.5, hy - hr - 4.5, hx - 7.5, hy - hr + 1.5, hx - 5, hy - hr + 4.5, hx - 3, hy - hr + 1.2], S.plume || 'red', 5.5, { bevel: 1.4, round: true }));
      break;
    case 'hood': {
      const tip = S.hoodTip ?? 2;
      parts.push(poly([hx - hr - 1.6, hy + hr + 0.6, hx - hr - 1.2, hy - 1.5, hx - 3 - tip, hy - hr - 1.2 - tip * 0.6, hx + 1.5, hy - hr - 1, hx + hr + 0.6, hy - 2, hx + hr + 0.2, hy + 1.5, hx + 2, hy + hr + 0.8], S.hood || m.cloth, 6, { bevel: 3, round: true, hk: 3 }),
        ell(hx + 1.6, hy + 0.6, hr - 1.6, hr - 1.2, 'black', 6.4, { flat: 0 }));
      if (S.face) parts.push(ell(hx + 2.4, hy + 2, hr - 2.8, hr - 2.9, S.skin, 6.5, { hk: 1.5 }), box(hx + 3.2, hy + 3.4, 1.4, 0.7, 'blood', 6.7, { flat: 2, noLine: true }));
      break;
    }
    case 'skull':
      parts.push(ell(hx, hy - 0.6, hr, hr, 'bone', 6, { hk: 3.2 }), poly([hx - 1.5, hy + 1.5, hx + hr - 0.3, hy + 1.5, hx + hr - 0.8, hy + hr, hx + 0.5, hy + hr + 0.6], 'bone', 6, { bevel: 1.2, round: true, tone: -1 }),
        ell(hx + 2.4, hy - 0.2, 1.7, 1.9, 'black', 6.5, { flat: 0 }), box(hx + 1.6, hy + hr - 1.4, 3.6, 0.7, 'black', 6.5, { flat: 0, noLine: true }));
      break;
    case 'bare':
      parts.push(ell(hx, hy, hr, hr + 0.2, S.skin, 6, { hk: 3.2 }), poly([hx - 0.5, hy + 1.5, hx + hr + 0.4, hy + 1.2, hx + hr - 0.3, hy + hr + 0.4, hx + 0.8, hy + hr + 0.8], S.skin, 6, { bevel: 1.4, round: true, tone: -1 }),
        box(hx + 1, hy - 1.4, hr - 0.4, 1.5, 'black', 6.5, { flat: 0, noLine: true }), box(hx + 2.2, hy + hr - 1.2, 3, 0.7, 'black', 6.5, { flat: 0, noLine: true }));
      if (S.hair) parts.push(poly([hx - hr - 0.6, hy + 2, hx - hr, hy - 3, hx - 1, hy - hr - 1, hx + hr - 1, hy - hr + 0.5, hx + 1, hy - hr + 2.4, hx - 3, hy - 1, hx - hr + 1.5, hy + 3], S.hair, 6.6, { bevel: 1.5, round: true }));
      break;
  }
  if (S.horns) {
    const hm = S.horns;
    parts.push(poly([hx + 1, hy - hr + 1, hx + 4.5, hy - hr - 5.5, hx + 6.5, hy - hr - 9, hx + 5.6, hy - hr - 3.5, hx + 3.8, hy - hr + 1.6], hm, 6.8, { bevel: 1.1, round: true }),
      poly([hx - 3, hy - hr + 1.5, hx - 6.5, hy - hr - 3.5, hx - 6, hy - hr - 8, hx - 4.2, hy - hr - 3, hx - 1, hy - hr + 1], hm, 5.8, { bevel: 1.1, round: true, tone: -1 }));
  }
  if (S.crown) for (let i = 0; i < 4; i++) { const x = hx - hr + 1.8 + i * (hr * 2 - 3) / 3; parts.push(poly([x - 1.5, hy - hr + 1.6, x, hy - hr - 4 - (i === 1 || i === 2 ? 1.5 : 0), x + 1.5, hy - hr + 1.6], 'gold', 6.9, { bevel: 0.8 })); }
  if (S.crown) parts.push(box(hx - hr + 0.2, hy - hr + 0.8, hr * 2 - 0.4, 2, 'gold', 6.95, { bevel: 0.8 }));
  if (S.braid) {
    const sw = (P.cape || 0) * 0.8, x0 = hx - hr * 0.5, y0 = hy + hr * 0.5;
    parts.push(cap(x0, y0, x0 - 3.5 - sw * 0.3, y0 + 6, 1.7, 1.5, S.braid, 5.2), cap(x0 - 3.5 - sw * 0.3, y0 + 6, x0 - 4.5 - sw, y0 + 12, 1.5, 1.1, S.braid, 5.2), ell(x0 - 4.7 - sw, y0 + 13.2, 1.3, 1.6, S.braid, 5.3),
      box(x0 - 5 - sw * 0.6, y0 + 10.6, 2.4, 1, 'red', 5.4, { flat: 2, noLine: true }));
  }
  if (S.eyes) { const ex = hx + (S.head === 'skull' ? 2.4 : hr * 0.45), ey = hy + (S.head === 'skull' ? -0.1 : S.head === 'hood' ? 0.4 : -0.6); parts.push(ell(ex, ey, 0.9, 0.9, S.eyes, 7, { emit: 1, flat: 4, noLine: true, noOutline: true })); if (S.head === 'hood' && !S.face) parts.push(ell(ex + 2, ey + 0.2, 0.8, 0.8, S.eyes, 7, { emit: 1, flat: 3, noLine: true })); }
  if (S.scarf) parts.push(cap(neck[0] - 2.5, neck[1] + 0.4, neck[0] + 3, neck[1] + 1.2, 1.7, 1.7, S.scarf, 6.2, { hk: 1.6 }));

  // --- pauldron, shield, front arm and weapon ---
  if (S.shield) {
    const c = add(aB.hand, fwd, 0.5), z = 7.4, big = S.shield === 'kite';
    parts.push(ell(c[0], c[1], big ? 5.6 : 5.2, big ? 8.4 : 6.4, 'iron', z, { hk: 2 }), ell(c[0], c[1], big ? 4.2 : 3.9, big ? 6.9 : 5, S.shieldMat || 'red', z + 0.1, { hk: 2.6 }), ell(c[0], c[1], 1.5, 1.6, 'steel', z + 0.2));
  }
  if (S.weapon) parts.push(...weapon(S.weapon, aF.hand, aF.t2 + (P.wpn ?? 60) * D, m, S.glow, 7.6));
  drawArm(aF, 8, m.arms);
  if (S.pauldron) parts.push(ell(shoulder[0] - 0.4, shoulder[1] - 0.4, lr + 2.2, lr + 1.5, S.pauldron, 8.5, { hk: 2.6 }));
  if (S.claws) for (const A of [aF, aB]) for (let i = -1; i <= 1; i++) { const d = dir(A.t2 + i * 0.5), t = add(A.hand, d, 3.6); parts.push(cap(A.hand[0], A.hand[1], t[0], t[1], 0.8, 0.3, 'bone', 8.6)); }
  return parts;
}

// Poses for the four animations, four frames each. Three fighting styles.
const P0 = { bob: 0, lean: 0, crouch: 0, step: 0, stride: 0, head: 0, cape: 0 };
const frames = (base, list) => list.map(f => ({ ...P0, ...base, ...f }));
export const POSES = {
  melee: {
    idle: frames({ aF: [30, 58], aB: [-8, 30], wpn: 52 }, [{}, { bob: 1, cape: 0.6 }, { bob: 1.6, cape: 1, aF: [32, 60] }, { bob: 0.6, cape: 0.4 }]),
    attack: frames({ aB: [-25, 40] }, [
      { aF: [175, 35], wpn: 30, lean: -0.16, step: -2, cape: -1 },
      { aF: [112, 8], wpn: 8, lean: 0.24, step: 6, stride: 3, cape: 3 },
      { aF: [52, 6], wpn: 8, lean: 0.34, step: 8, stride: 4, cape: 4, crouch: 1.5 },
      { aF: [36, 40], wpn: 40, lean: 0.12, step: 3, stride: 1, cape: 2 }]),
    block: frames({ aF: [20, 70], wpn: 75 }, [
      { aB: [50, 40], lean: -0.04, crouch: 1 }, { aB: [72, 42], lean: -0.1, crouch: 2.5, step: -1 },
      { aB: [70, 44], lean: -0.14, crouch: 3, step: -2 }, { aB: [40, 40], lean: -0.04, crouch: 1 }]),
    damage: frames({ wpn: 70 }, [
      { aF: [-10, 40], aB: [-40, 30], lean: -0.26, step: -3, head: -18, cape: -2 }, { aF: [-25, 50], aB: [-55, 30], lean: -0.36, step: -5, head: -24, cape: -3, crouch: 1 },
      { aF: [5, 55], aB: [-25, 30], lean: -0.18, step: -3, head: -10, cape: -1 }, { aF: [24, 58], aB: [-10, 30], lean: -0.05, step: -1 }]),
  },
  caster: {
    idle: frames({ aF: [42, 62], aB: [-6, 24], wpn: 66 }, [{}, { bob: 1, cape: 0.6 }, { bob: 1.6, cape: 1, wpn: 64 }, { bob: 0.6, cape: 0.4 }]),
    attack: frames({ aB: [-20, 30] }, [
      { aF: [140, 40], wpn: -10, lean: -0.12, step: -1, cape: -1 }, { aF: [96, 6], wpn: -6, lean: 0.2, step: 4, stride: 2, cape: 3 },
      { aF: [90, 4], wpn: -4, lean: 0.24, step: 5, stride: 2, cape: 4 }, { aF: [60, 40], wpn: 40, lean: 0.08, step: 2, cape: 2 }]),
    block: frames({ aB: [60, 60] }, [
      { aF: [70, 60], wpn: 50, crouch: 1 }, { aF: [84, 70], wpn: 30, lean: -0.1, crouch: 2.5, step: -1 },
      { aF: [84, 72], wpn: 28, lean: -0.14, crouch: 3, step: -2 }, { aF: [60, 62], wpn: 56, crouch: 1 }]),
    damage: frames({ wpn: 80 }, [
      { aF: [0, 40], aB: [-40, 30], lean: -0.26, step: -3, head: -18, cape: -2 }, { aF: [-15, 50], aB: [-55, 30], lean: -0.36, step: -5, head: -24, cape: -3, crouch: 1 },
      { aF: [15, 55], aB: [-25, 30], lean: -0.18, step: -3, head: -10, cape: -1 }, { aF: [36, 60], aB: [-8, 26], lean: -0.05, step: -1 }]),
  },
  dual: {
    idle: frames({ aF: [26, 72], aB: [4, 80], wpn: 30, wpnB: 30, crouch: 1 }, [{}, { bob: 1, cape: 0.8 }, { bob: 1.6, cape: 1.4, aF: [28, 74] }, { bob: 0.6, cape: 0.6 }]),
    attack: frames({ wpnB: 20 }, [
      { aF: [-30, 80], aB: [20, 90], wpn: 30, lean: -0.1, step: -2, crouch: 3, cape: -1 },
      { aF: [98, 4], aB: [30, 80], wpn: 2, lean: 0.3, step: 8, stride: 4, crouch: 2, cape: 4 },
      { aF: [60, 50], aB: [100, 4], wpn: 20, wpnB: 2, lean: 0.34, step: 10, stride: 5, crouch: 2, cape: 5 },
      { aF: [34, 70], aB: [40, 60], wpn: 30, lean: 0.1, step: 4, stride: 2, crouch: 1.5, cape: 2 }]),
    block: frames({}, [
      { aF: [60, 80], aB: [50, 90], wpn: 60, wpnB: 30, crouch: 2 }, { aF: [76, 84], aB: [64, 96], wpn: 70, wpnB: 20, lean: -0.1, crouch: 3.5, step: -1 },
      { aF: [76, 86], aB: [64, 98], wpn: 72, wpnB: 18, lean: -0.14, crouch: 4, step: -2 }, { aF: [40, 76], aB: [30, 84], wpn: 40, wpnB: 30, crouch: 2 }]),
    damage: frames({ wpn: 50, wpnB: 50 }, [
      { aF: [-10, 40], aB: [-40, 30], lean: -0.26, step: -3, head: -18, cape: -2 }, { aF: [-25, 50], aB: [-55, 30], lean: -0.36, step: -5, head: -24, cape: -3, crouch: 1 },
      { aF: [5, 60], aB: [-25, 50], lean: -0.18, step: -3, head: -10, cape: -1, crouch: 1 }, { aF: [22, 70], aB: [0, 76], lean: -0.05, step: -1, crouch: 1 }]),
  },
};
POSES.claw = {
  idle: frames({ aF: [40, 50], aB: [20, 60] }, [{}, { bob: 1, cape: 0.6 }, { bob: 1.6, cape: 1, aF: [44, 52] }, { bob: 0.6 }]),
  attack: frames({}, [{ aF: [150, 30], aB: [120, 40], lean: -0.14, step: -2 }, { aF: [100, 6], aB: [60, 50], lean: 0.3, step: 7, stride: 3 }, { aF: [50, 20], aB: [104, 6], lean: 0.36, step: 9, stride: 4, crouch: 1.5 }, { aF: [44, 44], aB: [40, 50], lean: 0.12, step: 3 }]),
  block: frames({}, [{ aF: [80, 80], aB: [70, 90], crouch: 1 }, { aF: [96, 90], aB: [84, 100], lean: -0.1, crouch: 2.5, step: -1 }, { aF: [96, 92], aB: [84, 102], lean: -0.14, crouch: 3, step: -2 }, { aF: [60, 70], aB: [50, 80], crouch: 1 }]),
  damage: POSES.melee.damage,
};

// ---------------------------------------------------------------------------------------------------------------
// Beasts. Each takes (spec, anim, frame) and returns parts in the same 64 x 64 space.
// ---------------------------------------------------------------------------------------------------------------

export function bat(S, anim, f) {
  const flap = [0.9, 0.2, -0.7, 0.2][f], k = { idle: [0, 0, 0], attack: [[-3, -2, 0.1], [7, 3, -0.3], [9, 4, -0.36], [3, 1, -0.1]][f], block: [[0, 0, 0], [-1, 1, 0], [-2, 1, 0], [0, 0, 0]][f], damage: [[-4, -2, 0.4], [-7, -3, 0.6], [-4, -1, 0.3], [-1, 0, 0.1]][f] }[anim];
  const cx = 30 + k[0], cy = 34 + k[1] + [0, -1, -2, -1][f], fur = S.fur || 'purple', mem = S.membrane || 'batwing';
  // A wing is an arm (shoulder, wrist) with three fingers fanning out of the wrist and a scalloped membrane between them.
  const folded = anim === 'block' && f > 0 && f < 3;
  const wing = (side, z, tone) => {
    if (folded) return [poly([cx - 5, cy - 4, cx + 3, cy - 10, cx + 10, cy - 7, cx + 11, cy + 2, cx + 8, cy + 11, cx + 4, cy + 7, cx, cy + 11, cx - 3, cy + 5], mem, z, { bevel: 2, round: true, tone }), cap(cx + 3, cy - 9, cx + 8, cy + 9, 0.9, 0.5, fur, z + 0.3), cap(cx + 3, cy - 9, cx, cy + 9, 0.9, 0.5, fur, z + 0.3)];
    const sx = cx + side * 3, sy = cy - 3, at = (r, y) => [sx + side * r, sy + y];
    const wrist = at(10, -7 - flap * 6), tip = at(24, -3 - flap * 13), f2 = at(18.5, 7 - flap * 8), f3 = at(10, 10 - flap * 4), hip = [cx + side * 2, cy + 5];
    const notch = (p, q, d) => [(p[0] + q[0]) / 2 + (wrist[0] - (p[0] + q[0]) / 2) * d, (p[1] + q[1]) / 2 + (wrist[1] - (p[1] + q[1]) / 2) * d];
    const bone = (p, q, r) => cap(p[0], p[1], q[0], q[1], r, 0.5, fur, z + 0.3, { tone: tone + 1 });
    return [
      poly([sx, sy, ...wrist, ...tip, ...notch(tip, f2, 0.34), ...f2, ...notch(f2, f3, 0.34), ...f3, ...notch(f3, hip, 0.3), ...hip], mem, z, { bevel: 1.4, round: true, tone }),
      bone([sx, sy], wrist, 1.3), bone(wrist, tip, 1), bone(wrist, f2, 0.7), bone(wrist, f3, 0.7),
    ];
  };
  const open = anim === 'attack' && (f === 1 || f === 2);
  return rotParts([
    ...(folded ? wing(1, 5, 0) : [...wing(-1, 1, 0), ...wing(1, 1.5, 0)]),
    ell(cx, cy, 5, 6.6, fur, 3, { hk: 3 }), ell(cx + 4, cy - 6, 4.4, 4, fur, 4, { hk: 2.6 }),
    poly([cx + 1.5, cy - 9, cx + 1, cy - 14.5, cx + 4, cy - 10], fur, 3.8, { bevel: 0.8 }), poly([cx + 5, cy - 9.6, cx + 7.5, cy - 14, cx + 7.4, cy - 8.6], fur, 4.1, { bevel: 0.8 }),
    ell(cx + 5.6, cy - 6.6, 1, 1, S.eyes || 'glowR', 6, { emit: 1, flat: 4, noLine: true }),
    poly([cx + 5, cy - 4, cx + 8.6, cy - 4.4, cx + 8, cy - 2.6 + (open ? 2 : 0), cx + 5.4, cy - 2.4 + (open ? 2 : 0)], 'black', 5.5, { flat: 0 }),
    poly([cx + 6, cy - 4.2, cx + 6.6, cy - 1.6, cx + 7.2, cy - 4.2], 'bone', 6, { flat: 4, noLine: true }),
    cap(cx - 1, cy + 6, cx - 2, cy + 9.5, 0.8, 0.5, fur, 2.5), cap(cx + 2, cy + 6, cx + 2, cy + 9.5, 0.8, 0.5, fur, 2.5),
  ], cx, cy, k[2]);
}

export function ooze(S, anim, f) {
  const q = { idle: [[0, 0, 0], [0.6, -1, 0], [1, -1.6, 0], [0.4, -0.6, 0]][f], attack: [[-2, -3, -2], [2, 2, 8], [3, 3, 11], [1, 0, 3]][f], block: [[1, 1, 0], [3, 3, -1], [3.5, 3.5, -2], [1, 1, 0]][f], damage: [[-1, 2, -4], [2, 4, -7], [1, 2, -4], [0, 0.5, -1]][f] }[anim];
  const w = 15 + q[0], h = 12.5 - q[1], cx = ROOT_X + 4 + q[2] * 0.4, cy = GROUND - h + 1.5, mat = S.body || 'ooze', eye = S.eyes || 'glowG';
  const parts = [
    ell(cx, GROUND - 1.6, w + 3, 2.6, mat, 0, { tone: -2, hk: 1 }),
    ell(cx, cy, w, h, mat, 1, { hk: 5 }),
    ell(cx - w * 0.45, cy - h * 0.55, w * 0.42, h * 0.5, mat, 1.2, { hk: 3 }), ell(cx + w * 0.4, cy - h * 0.62, w * 0.4, h * 0.42, mat, 1.2, { hk: 3 }),
    ell(cx - w * 0.5, cy - h * 0.72, 1.6, 1, mat, 3, { flat: 4, noLine: true }),
  ];
  if (anim === 'attack' && f > 0) parts.push(cap(cx + w * 0.5, cy - 2, cx + w + q[2], cy - 5 + f, 4.4, 2.6, mat, 2, { hk: 3 }), ell(cx + w + q[2] + 1, cy - 5 + f, 3, 3, mat, 2.1));
  const open = anim === 'attack' ? 3.2 : anim === 'damage' ? 2.4 : 1.2;
  parts.push(ell(cx + 3, cy + 2.5, 6.2, open, 'black', 4, { flat: 0 }));
  for (let i = 0; i < 4; i++) parts.push(poly([cx - 1.6 + i * 3, cy + 2.5 - open + 0.2, cx - 0.6 + i * 3, cy + 2.5 - open + 2.2, cx + 0.4 + i * 3, cy + 2.5 - open + 0.2], 'bone', 4.5, { flat: 4, noLine: true }));
  for (const [ex, ey, r] of [[1, -5.5, 2.2], [7, -4.5, 1.6], [-4.5, -4, 1.3], [4, -9, 1.1]]) parts.push(ell(cx + ex, cy + ey, r, r, eye, 5, { emit: 0.9 }), ell(cx + ex + 0.3, cy + ey, r * 0.4, r * 0.75, 'black', 5.5, { flat: 0, noLine: true }));
  if (anim === 'block' && f > 0 && f < 3) parts.push(ell(cx, cy - 1, w + 1.5, h + 1, 'stone', 0.8, { hk: 2 }));
  return parts;
}

export function wyrm(S, anim, f) {
  const q = { idle: [[0, 0, 0], [1, -1, 0.02], [1.6, -1.6, 0.04], [0.6, -0.6, 0.02]][f], attack: [[-5, -3, -0.2], [9, 4, 0.3], [12, 6, 0.36], [4, 1, 0.1]][f], block: [[-2, 0, -0.1], [-5, 1, -0.2], [-6, 2, -0.24], [-2, 0, -0.1]][f], damage: [[-4, -1, -0.3], [-8, -2, -0.45], [-5, -1, -0.25], [-1, 0, -0.08]][f] }[anim];
  const sc = S.scale || 'red', belly = S.belly || 'bone', hornM = S.horn || 'bone', mem = S.membrane || 'membrane';
  const base = [18, GROUND - 6], hx = 37 + q[0], hy = 21 + q[1], open = anim === 'attack' && f > 0 && f < 3 ? 5 : anim === 'damage' ? 2.5 : 1;
  const pts = [base, [13, 41], [22, 28 + q[1] * 0.4], [hx - 7, hy + 4]];
  const parts = [
    poly([20, 36, 6, 14 - q[1], 2, 20, 9, 22, 4, 30, 11, 30, 9, 38, 17, 40], mem, 0, { bevel: 2, round: true, tone: anim === 'block' ? 0 : -1 }),
    ell(15, GROUND - 5, 13, 5.5, sc, 1, { hk: 4 }), ell(27, GROUND - 3.5, 9, 4, sc, 0.8, { hk: 3, tone: -1 }), cap(34, GROUND - 2.5, 44, GROUND - 3.5, 2.5, 0.8, sc, 0.7),
  ];
  for (let i = 0; i < 3; i++) {
    const a = pts[i], b = pts[i + 1], r1 = 7.2 - i * 0.9, r2 = 6.3 - i * 0.9;
    parts.push(cap(a[0], a[1], b[0], b[1], r1, r2, sc, 2 + i * 0.2, { hk: 4.5 }), cap(a[0] + 2.4, a[1] + 1, b[0] + 2.4, b[1] + 1.2, r1 * 0.55, r2 * 0.55, belly, 2.1 + i * 0.2, { hk: 4.9, tone: -1 }));
    parts.push(poly([(a[0] + b[0]) / 2 - r1, (a[1] + b[1]) / 2, (a[0] + b[0]) / 2 - r1 - 4, (a[1] + b[1]) / 2 - 3, (a[0] + b[0]) / 2 - r1 + 1, (a[1] + b[1]) / 2 - 4], hornM, 1.9, { bevel: 0.8 }));
  }
  const head = rotParts([
    poly([hx - 8, hy - 5, hx + 2, hy - 6.5, hx + 13, hy - 3, hx + 15, hy + 0.5, hx + 4, hy + 2, hx - 7, hy + 4], sc, 4, { bevel: 2.6, round: true, hk: 4 }),
    poly([hx - 6, hy + 3, hx + 4, hy + 2.5 + open * 0.5, hx + 13, hy + 1.5 + open, hx + 12, hy + 4 + open, hx + 2, hy + 6.5 + open * 0.6, hx - 6, hy + 7], sc, 3.6, { bevel: 1.8, round: true, tone: -1 }),
    poly([hx - 2, hy + 2.2, hx + 13, hy + 1.2, hx + 12.5, hy + 1.6 + open, hx - 2, hy + 3.4 + open * 0.4], open > 2 ? 'flame' : 'black', 3.8, open > 2 ? { flat: 2, emit: 0.9, noLine: true } : { flat: 0 }),
    ...[0, 1, 2, 3].map(i => poly([hx + 3 + i * 2.8, hy + 1.6, hx + 4 + i * 2.8, hy + 3.8, hx + 5 + i * 2.8, hy + 1.5], 'bone', 4.2, { flat: 4, noLine: true })),
    ell(hx + 3.5, hy - 2.4, 1.7, 1.3, S.eyes || 'flame', 5, { emit: 1, flat: 3 }), ell(hx + 3.9, hy - 2.4, 0.5, 1.1, 'black', 5.2, { flat: 0, noLine: true }),
    poly([hx - 6, hy - 4.5, hx - 15, hy - 11, hx - 17, hy - 15, hx - 11.5, hy - 9, hx - 4, hy - 6], hornM, 4.5, { bevel: 1.2, round: true }),
    poly([hx - 3, hy - 5.5, hx - 9, hy - 14, hx - 9.5, hy - 18, hx - 5.5, hy - 12, hx - 0.5, hy - 6.2], hornM, 3.5, { bevel: 1.2, round: true, tone: -1 }),
    ell(hx + 12.6, hy - 1.6, 0.8, 0.6, 'black', 5, { flat: 0, noLine: true }),
  ], hx - 6, hy, q[2]);
  return parts.concat(head);
}
