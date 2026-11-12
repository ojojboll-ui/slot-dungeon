// Who everyone is: specs for the rigs, and the sheet builder that renders their animations.

import { sculpt, makeMats, place } from './sculpt.js';
import { humanoid, bat, ooze, wyrm, POSES } from './rigs.js';

export const ANIMS = ['idle', 'attack', 'block', 'damage'];
const B = (o = {}) => ({ head: 5.6, torso: 13, chest: 6.4, waist: 5, leg: 17, arm: 14, limb: 2.5, hunch: 0.1, stance: 4, ...o });

export const HEROES = {
  knight: { style: 'melee', build: B({ chest: 7, waist: 5.4, limb: 2.8 }), head: 'helm', plume: 'red', armor: 'steel', legs: 'iron', arms: 'steel', gloves: 'iron', boots: 'iron',
            cape: 'red', tatter: true, tabard: 'red', pauldron: 'steel', weapon: 'greatsword', shield: 'kite', shieldMat: 'red', trim: 'gold' },
  warlock: { style: 'caster', build: B({ chest: 5.6, waist: 4.6, limb: 2.2, hunch: 0.16 }), head: 'hood', hood: 'purple', hoodTip: 3, armor: 'purple', arms: 'purple', gloves: 'pale', skin: 'pale',
             robe: 'purple', tatter: true, belt: 'gold', eyes: 'glowG', weapon: 'staff', glow: 'glowG', trim: 'bronze', scarf: 'black' },
  rogue: { style: 'dual', build: B({ head: 5.2, torso: 12.5, chest: 5, waist: 3.9, leg: 17.5, limb: 2, female: true, hunch: 0.06, stance: 4.5 }), head: 'hood', hood: 'dusk', hoodTip: 1, face: true, skin: 'skin',
           armor: 'leather', legs: 'leather', arms: 'dusk', gloves: 'leather', boots: 'leather', cape: 'dusk', tatter: true, braid: 'hair', scarf: 'red',
           weapon: 'dagger', weaponB: 'dagger', trim: 'steel', belt: 'red' },
};

export const ENEMY_SPECS = {
  ghoul:    { rig: 'humanoid', style: 'claw', build: B({ hunch: 0.34, chest: 6, waist: 4.4, limb: 2.2, arm: 16 }), head: 'bare', skin: 'pale', armor: 'pale', arms: 'pale', legs: 'grey', gloves: 'pale', boots: 'pale', claws: true, ribs: true, eyes: 'glowG', belt: false, tabard: 'grey' },
  cultist:  { rig: 'humanoid', style: 'melee', build: B({ chest: 5.8, limb: 2.2, hunch: 0.14 }), head: 'hood', hood: 'red', hoodTip: 4, armor: 'red', arms: 'red', robe: 'red', tatter: true, gloves: 'pale', eyes: 'flame', weapon: 'dagger', belt: 'bronze', blade: 'steel' },
  skeleton: { rig: 'humanoid', style: 'melee', build: B({ chest: 5.2, waist: 2.6, limb: 1.5, hunch: 0.08 }), head: 'skull', armor: 'bone', arms: 'bone', legs: 'bone', gloves: 'bone', boots: 'bone', ribs: true, eyes: 'glowC', weapon: 'sword', shield: 'round', shieldMat: 'wood', belt: false, blade: 'iron' },
  brute:    { rig: 'humanoid', style: 'melee', build: B({ head: 5.4, torso: 15, chest: 9.5, waist: 7.5, leg: 15, arm: 16, limb: 3.6, hunch: 0.2, stance: 5.5 }), head: 'bare', skin: 'flesh', armor: 'flesh', arms: 'flesh', legs: 'leather', gloves: 'flesh', boots: 'iron', weapon: 'cleaver', tabard: 'leather', pauldron: 'iron', blade: 'iron' },
  revenant: { rig: 'humanoid', style: 'melee', build: B({ chest: 7.2, waist: 5.6, limb: 2.9 }), head: 'helm', plume: 'black', armor: 'iron', arms: 'iron', legs: 'iron', gloves: 'iron', boots: 'iron', cape: 'black', tatter: true, eyes: 'glowR', weapon: 'mace', shield: 'kite', shieldMat: 'grey', pauldron: 'iron', blade: 'iron' },
  wraith:   { rig: 'humanoid', style: 'claw', ghost: true, build: B({ chest: 6, waist: 4.2, limb: 1.8, arm: 16, hunch: 0.2 }), head: 'hood', hood: 'grey', hoodTip: 3, armor: 'grey', arms: 'grey', robe: 'grey', gloves: 'bone', claws: true, eyes: 'glowC', belt: false },
  lich:     { rig: 'humanoid', style: 'caster', build: B({ chest: 6.2, waist: 3.6, limb: 1.8, hunch: 0.12 }), head: 'skull', crown: true, armor: 'purple', arms: 'purple', robe: 'purple', tatter: true, cape: 'black', gloves: 'bone', eyes: 'glowG', weapon: 'scythe', glow: 'glowG', belt: 'gold', blade: 'steel' },
  demon:    { rig: 'humanoid', style: 'melee', build: B({ head: 5.6, torso: 15, chest: 9, waist: 6.6, leg: 17, arm: 16, limb: 3.4, hunch: 0.16, stance: 5.5 }), head: 'bare', horns: 'bone', skin: 'blood', armor: 'blood', arms: 'blood', legs: 'iron', gloves: 'blood', boots: 'iron', cape: 'black', tatter: true, eyes: 'flame', weapon: 'greatsword', pauldron: 'iron', blade: 'iron', tabard: 'black' },
  bat:      { rig: 'bat' },
  ooze:     { rig: 'ooze' },
  wyrm:     { rig: 'wyrm' },
};

const FW = 64, FH = 64;

/**
 * Render a 4 x 4 animation sheet (rows: idle, attack, block, damage).
 * @param spec a HEROES / ENEMY_SPECS entry
 * @param look { scale, hue, sat, light, seed }
 */
export function buildSheet(spec, look = {}) {
  const s = look.scale || 1, pad = 2;
  const fw = Math.round((FW + (spec.rig === 'wyrm' ? 8 : 12)) * s) + pad * 2, fh = Math.round((FH + 6) * s) + pad * 2;
  const mats = makeMats({ hue: look.hue || 0, sat: look.sat || 0, light: look.light || 0, map: look.map });
  const W = fw * 4, H = fh * 4, albedo = new Uint8ClampedArray(W * H * 4), normal = new Uint8ClampedArray(W * H * 4);
  const ox = pad + 4 * s, oy = pad + 6 * s;
  ANIMS.forEach((anim, row) => {
    for (let f = 0; f < 4; f++) {
      let parts;
      if (spec.rig === 'bat') parts = bat(spec, anim, f); else if (spec.rig === 'ooze') parts = ooze(spec, anim, f); else if (spec.rig === 'wyrm') parts = wyrm(spec, anim, f);
      else parts = humanoid(spec, POSES[spec.style || 'melee'][anim][f]);
      const img = sculpt(fw, fh, place(parts, s, ox, oy), mats, { seed: look.seed || 0 });
      for (let y = 0; y < fh; y++) {
        const src = y * fw * 4, dst = ((row * fh + y) * W + f * fw) * 4;
        albedo.set(img.albedo.subarray(src, src + fw * 4), dst); normal.set(img.normal.subarray(src, src + fw * 4), dst);
      }
    }
  });
  // where the feet are inside a frame, so the game can stand everyone on the same ground line
  return { w: W, h: H, fw, fh, albedo, normal, footX: ox + 25 * s, footY: oy + 60 * s };
}
