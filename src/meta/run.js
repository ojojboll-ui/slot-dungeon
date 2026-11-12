// A run: the hero, the endless chain of realms, maps, enemies and rooms.
// Uses its own seeded generator. Game randomness (src/rng.js gameRng) is never touched here.

import { seededRng, hashStr } from '../rng.js';
import { CLASSES, CHARMS, CHARM_SLOTS, CHARGE_MAX, ARCHETYPES, BOSSES, AFFIXES, BIOMES, REALM_ADJ, BOSS_NAMES, BOSS_TITLES, BOOSTS, INTENTS } from './data.js';

export const has = (run, id) => run.charms.includes(id);
export const MAP_ROWS = 5, MAP_COLS = 3;

export function newRun(cls, seed = (Date.now() ^ (Math.random() * 0x7fffffff)) >>> 0) {
  const run = {
    cls, seed, hp: CLASSES[cls].hp, maxHp: CLASSES[cls].hp, charge: 0, souls: 0,
    charms: [], boost: { sword: 0, fire: 0, shield: 0 }, stash: null,
    realm: 0, biome: null, map: null, pos: null, visited: [], nextHpX: 1, ritesUsed: false, n: 0,
    room: null, fight: null, screen: 'map',
    stats: { kills: 0, spins: 0, best: 0, dealt: 0, taken: 0 },
  };
  enterRealm(run);
  return run;
}

/** A fresh deterministic generator for the n-th random decision of this run. */
export function metaRng(run, salt = '') { return seededRng(hashStr(`${run.seed}:${run.realm}:${run.n++}:${salt}`)); }

// ---------------------------------------------------------------------------------------------------------------
// Realms
// ---------------------------------------------------------------------------------------------------------------

export function enterRealm(run) {
  run.realm++;
  const rng = seededRng(hashStr(`${run.seed}:realm:${run.realm}`));
  const ids = Object.keys(BIOMES).filter(id => !run.biome || id !== run.biome.id);
  const id = rng.pick(ids), B = BIOMES[id];
  run.biome = {
    id, seed: rng.u32(),
    name: `The ${rng.pick(REALM_ADJ)} ${rng.pick(B.nouns)}`,
    hue: rng.range(-28, 28),                 // palette rotation, so the same biome never looks the same twice
    sat: (rng.int(41) - 20) / 100,
    light: rng.int(3),                       // which of the biome's light colours burns here
    fog: rng.int(100) / 100,
    weather: rng.int(3),
    boss: rng.pick(B.boss),
  };
  run.map = genMap(rng);
  run.pos = null; run.visited = []; run.ritesUsed = false;
  return run.biome;
}

function genMap(rng) {
  const nodes = {}, edges = [];
  const key = (r, c) => r + '-' + c;
  const mk = (r, c) => ({ k: key(r, c), r, c, type: null, jx: (rng.int(41) - 20) / 100, jy: rng.int(9) - 4 });
  const starts = rng.shuffle([0, 1, 2]).slice(0, 2 + rng.int(2));
  while (starts.length < 3) starts.push(rng.pick(starts));
  for (let c of starts) {
    for (let r = 0; r < MAP_ROWS; r++) {
      const k = key(r, c);
      nodes[k] ??= mk(r, c);
      if (r === MAP_ROWS - 1) { if (!edges.some(e => e[0] === k && e[1] === 'boss')) edges.push([k, 'boss']); break; }
      let nc = Math.max(0, Math.min(MAP_COLS - 1, c + rng.int(3) - 1));
      const crosses = edges.some(([a, b]) => { const A = nodes[a], B = nodes[b]; return A && B && A.r === r && ((c < A.c && nc > B.c) || (c > A.c && nc < B.c)); });
      if (crosses) nc = c;
      const nk = key(r + 1, nc);
      nodes[nk] ??= mk(r + 1, nc);
      if (!edges.some(e => e[0] === k && e[1] === nk)) edges.push([k, nk]);
      c = nc;
    }
  }
  nodes.boss = { k: 'boss', r: MAP_ROWS, c: 1, type: 'boss', jx: 0, jy: 0 };
  const weights = [['fight', 46], ['event', 18], ['elite', 14], ['shop', 10], ['forge', 8], ['chest', 6]];
  const list = Object.values(nodes).filter(n => n.k !== 'boss');
  for (const n of list) {
    if (n.r === 0) n.type = 'fight';
    else if (n.r === MAP_ROWS - 1) n.type = rng.pick(['rest', 'rest', 'shop']);
    else n.type = rng.weighted(weights.filter(([t]) => !(t === 'elite' && n.r < 2) && !(t === 'shop' && n.r < 1)));
  }
  // every realm has at least one treasure room on the middle rows
  if (!list.some(n => n.type === 'chest')) rng.pick(list.filter(n => n.r === 2 || n.r === 3)).type = 'chest';
  return { nodes, edges };
}

export function reachable(run) {
  if (!run.pos) return Object.values(run.map.nodes).filter(n => n.r === 0).map(n => n.k);
  return run.map.edges.filter(e => e[0] === run.pos).map(e => e[1]);
}

// ---------------------------------------------------------------------------------------------------------------
// Enemies
// ---------------------------------------------------------------------------------------------------------------

const hpScale = realm => 1 + 0.3 * (realm - 1);
const atkScale = realm => 1 + 0.22 * (realm - 1);
const isHit = t => t === 'attack' || t === 'heavy';

export function makeEnemy(run, tier) {
  const rng = metaRng(run, 'enemy'), B = BIOMES[run.biome.id], realm = run.realm;
  const boss = tier === 'boss', elite = tier === 'elite';
  const arch = boss ? run.biome.boss : rng.pick(B.pool);
  const A = boss ? BOSSES[arch] : ARCHETYPES[arch];
  const e = {
    arch, rig: A.rig, kind: A.kind, boss, elite,
    maxHp: A.hp, armor: !!A.armor, enrage: A.enrage || 0, vamp: 0, regen: 0,
    plan: A.plan.map(p => p.slice()), affixes: [], souls: A.souls,
  };
  // affixes: elites always, others more often the deeper you go
  const nAff = boss ? (realm >= 3 ? 1 : 0) : elite ? (realm >= 4 ? 2 : 1) : (rng.int(100) < Math.min(60, 8 + realm * 9) ? 1 : 0);
  const pool = rng.shuffle(Object.keys(AFFIXES).filter(a => !(a === 'armored' && e.armor)));
  for (let i = 0; i < nAff; i++) { e.affixes.push(pool[i]); AFFIXES[pool[i]].apply(e); }
  if (elite) { e.maxHp = Math.round(e.maxHp * 1.45); e.souls = Math.round(e.souls * 2); }
  e.maxHp = Math.round(e.maxHp * hpScale(realm) * run.nextHpX);
  run.nextHpX = 1;
  const k = atkScale(realm) * (elite ? 1.15 : 1);
  e.plan = e.plan.map(([t, v, n]) => [t, isHit(t) || t === 'heal' ? Math.max(1, Math.round(v * k)) : v, n]);
  e.souls = Math.round(e.souls * (1 + 0.15 * (realm - 1)));
  e.hp = e.maxHp;
  // looks: colours, size and gear vary with the biome, the affixes and a per-enemy seed
  const look = { seed: rng.u32(), hue: run.biome.hue + rng.range(-14, 14), sat: 0, light: 0, scale: boss ? 1.5 : elite ? 1.15 : 1, glow: null, metal: false };
  for (const a of e.affixes) {
    const L = AFFIXES[a].look;
    look.hue += L.hue || 0; look.sat += L.sat || 0; look.light += L.light || 0; look.scale *= L.scale || 1;
    look.glow = L.glow || look.glow; look.metal = look.metal || !!L.metal;
  }
  e.look = look;
  const prefix = e.affixes.map(a => AFFIXES[a].name).join(' ');
  e.name = boss ? `${rng.pick(BOSS_NAMES)} ${rng.pick(BOSS_TITLES)}` : `${prefix ? prefix + ' ' : ''}${elite ? 'Elder ' : ''}${A.name}`;
  e.step = 0; e.rage = 0; e.enraged = false;
  e.intent = intentAt(e, 0);
  return e;
}
export const intentAt = (e, i) => { const [type, v, n] = e.plan[i % e.plan.length]; return { type, v, n }; };
export const nextIntent = e => intentAt(e, e.step + 1);
export const intentValue = (e, it = e.intent) => (isHit(it.type) ? it.v + e.rage + (e.enraged ? e.enrage : 0) : it.v);
export const intentLabel = (e, it = e.intent) => INTENTS[it.type].desc(intentValue(e, it));

// ---------------------------------------------------------------------------------------------------------------
// Hero helpers
// ---------------------------------------------------------------------------------------------------------------

export function heal(run, v) { const before = run.hp; run.hp = Math.min(run.maxHp, run.hp + v); return run.hp - before; }
export function gainSouls(run, v) { const s = Math.round(v * (has(run, 'souljar') ? 1.5 : 1)); run.souls += s; return s; }
export function charmOffer(run, n = 3, salt = 'charms') {
  return metaRng(run, salt).shuffle(Object.keys(CHARMS).filter(k => !run.charms.includes(k))).slice(0, n);
}
/** Adds a charm, or replaces slot `replace` when the slots are full. Returns false if a slot must be chosen. */
export function takeCharm(run, id, replace = null) {
  if (run.charms.length >= CHARM_SLOTS) {
    if (replace === null) return false;
    dropCharm(run, run.charms[replace]); run.charms[replace] = id;
  } else run.charms.push(id);
  if (id === 'hide') { run.maxHp += 15; run.hp += 15; }
  return true;
}
function dropCharm(run, id) { if (id === 'hide') { run.maxHp -= 15; run.hp = Math.min(run.hp, run.maxHp); } }
export function applyBoost(run, id) { run.boost[id] += id === 'shield' ? 2 : 1; }

// ---------------------------------------------------------------------------------------------------------------
// Rooms
// ---------------------------------------------------------------------------------------------------------------

export function makeRoom(run, type) {
  const rng = metaRng(run, 'room:' + type);
  switch (type) {
    case 'chest': {
      const charm = charmOffer(run, 1, 'chest')[0];
      return { type, picked: null, chests: rng.shuffle([
        charm ? { kind: 'charm', id: charm } : { kind: 'souls', v: 14 },
        { kind: 'souls', v: rng.range(8, 12) },
        { kind: 'boost', id: rng.pick(BOOSTS).id },
      ]) };
    }
    case 'forge': return { type, done: null };
    case 'rest':  return { type, done: null };
    case 'shop':  return { type, msg: null,
      charms: charmOffer(run, 3, 'shop').map(id => ({ id, price: rng.range(10, 14), sold: false })),
      potion: { price: 5, sold: false }, boost: { id: rng.pick(BOOSTS).id, price: 8, sold: false }, charge: { price: 4, sold: false } };
    case 'event': return { type, id: rng.pick(Object.keys(EVENTS)), result: null };
  }
  return { type };
}

export function fightReward(run, enemy) {
  const souls = gainSouls(run, enemy.souls);
  return { type: 'reward', souls, enemy: enemy.name, picks: enemy.elite ? 2 : 1, offer: charmOffer(run, 3, 'reward'), boss: enemy.boss };
}

export const EVENTS = {
  altar: {
    title: 'The Blood Altar', icon: 'skull',
    text: 'A basin of black stone, still wet. Something carved into the rim: STEEL FOR BLOOD.',
    choices: [
      { label: 'Offer 8 health: Blades and Hellfire +1', ok: r => r.hp > 8, run: r => { r.hp -= 8; r.boost.sword++; r.boost.fire++; return 'Your weapons drink deep and glow dull red.'; } },
      { label: 'Walk on', run: () => 'You leave the basin to its thirst.' },
    ],
  },
  idol: {
    title: 'The Cursed Idol', icon: 'eye',
    text: 'A small idol with too many eyes sits on a heap of souls. It is smiling.',
    choices: [
      { label: 'Take the souls (+12 souls, next enemy +50% health)', run: r => { const s = gainSouls(r, 12); r.nextHpX = 1.5; return `You pocket ${s} souls. Somewhere ahead, something grows.`; } },
      { label: 'Walk on', run: () => 'The eyes follow you out.' },
    ],
  },
  font: {
    title: 'The Still Font', icon: 'flask',
    text: 'Clear water in a cracked font. Your reflection looks better than you feel.',
    choices: [
      { label: 'Drink (heal 14)', run: r => `The water mends ${heal(r, 14)} health.` },
      { label: 'Meditate (special fully charged)', run: r => { r.charge = CHARGE_MAX; return 'Power coils in your arm. Your special is ready.'; } },
    ],
  },
  grave: {
    title: 'The Open Grave', icon: 'obol',
    text: 'A grave, freshly dug and empty. A shovel. A purse left on the headstone.',
    choices: [
      { label: 'Take the purse (+6 souls)', run: r => `There are ${gainSouls(r, 6)} souls inside.` },
      { label: 'Dig deeper (a charm, or 6 damage)', run: r => {
        const rng = metaRng(r, 'grave'), id = charmOffer(r, 1, 'grave')[0];
        if (rng.int(2) === 0 && id && r.charms.length < CHARM_SLOTS) { takeCharm(r, id); return `Your shovel strikes a box. Inside: ${CHARMS[id].name}. ${CHARMS[id].desc}`; }
        r.hp = Math.max(1, r.hp - 6); return 'Something in the earth bites back. You lose 6 health.';
      } },
    ],
  },
  hermit: {
    title: 'The Hermit', icon: 'tome',
    text: '"Souls for wisdom, wanderer. A fair trade, as trades go down here."',
    choices: [
      { label: 'Pay 6 souls: +8 maximum health', ok: r => r.souls >= 6, run: r => { r.souls -= 6; r.maxHp += 8; r.hp += 8; return 'The hermit shows you where your scars are weakest, and how to stand.'; } },
      { label: 'Decline', run: () => 'The hermit shrugs and goes back to counting teeth.' },
    ],
  },
};
