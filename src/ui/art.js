// Texture cache for the things that are built on demand: hero sheets, the current enemy and the realm's backdrop.

import { HEROES, ENEMY_SPECS, buildSheet } from '../gfx/characters.js';
import { buildBackdrop } from '../gfx/backdrop.js';

const HERO_SCALE = 1.3, ENEMY_SCALE = 1.2;

export function createArt(R) {
  const heroes = {}; let enemy = null, backdrop = null;
  const sheet = (spec, look) => { const s = buildSheet(spec, look); return { ...s, tex: R.texture(s), albedo: null, normal: null }; };
  return {
    hero(cls) { return (heroes[cls] ||= sheet(HEROES[cls], { scale: HERO_SCALE })); },
    enemy(e) {
      const key = e.kind + ':' + e.look.seed;
      if (!enemy || enemy.key !== key) {
        if (enemy) R.freeTexture(enemy.tex);
        enemy = sheet(ENEMY_SPECS[e.kind], { scale: ENEMY_SCALE * e.look.scale, hue: e.look.hue, sat: e.look.sat, light: e.look.light, seed: e.look.seed & 0xffff });
        enemy.key = key;
      }
      return enemy;
    },
    backdrop(biome) {
      if (!backdrop || backdrop.key !== biome.seed) {
        if (backdrop) R.freeTexture(backdrop.tex);
        const b = buildBackdrop(biome);
        backdrop = { ...b, tex: R.texture(b.img), img: null, key: biome.seed };
      }
      return backdrop;
    },
  };
}

/** Frame rectangle of an animation sheet. anim: 0 idle, 1 attack, 2 block, 3 damage. */
export const ANIM_ROW = { idle: 0, attack: 1, block: 2, damage: 3 };
export function frameOf(actor) {
  if (actor.anim === 'idle') return [0, 1, 2, 3, 2, 1][Math.floor(actor.t * 6) % 6];
  return Math.min(3, Math.floor(actor.t / actor.dur * 4));
}
