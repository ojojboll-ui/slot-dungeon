// Combat. Turns what the reels show into what happens in the dungeon. It reads slot results and never changes
// them: no credits move here, and nothing depends on the bet.

import { CHARGE_MAX, ROW, LINE_HIT, LINE_HEAL, COIN_HIT, GRAND_HIT, SPECIAL_DAMAGE } from './data.js';
import { has, makeEnemy, intentAt, intentValue, heal } from './run.js';

export function startFight(run, tier) {
  return {
    tier, enemy: makeEnemy(run, tier), block: has(run, 'guard') ? 10 : 0,
    spins: 0, streak: 0, weak: 0, lineDmg: 0,
    berserk: false, evade: false, double: false, holdBack: false, release: false,
  };
}

const isHit = t => t === 'attack' || t === 'heavy';

/** Damage to the enemy. A guarding enemy takes half. */
export function hurt(f, d) {
  if (d <= 0) return 0;
  const e = f.enemy, real = Math.min(e.hp, e.intent.type === 'guard' ? Math.ceil(d / 2) : d);
  e.hp -= real;
  return real;
}

/**
 * Resolve one slot result (a spin, free spin or respin) in the fight.
 * @param res a result from slot/session.js
 */
export function resolve(run, f, res) {
  const e = f.enemy, o = res.outcome, row = o.grid[1];
  const fx = { row: [], lines: [], crit: 1, mult: 1, stashed: null, released: null, wildDmg: 0, riteDmg: 0, coinDmg: 0,
               rowDmg: 0, lineDmg: 0, dmg: 0, dealt: 0, block: 0, heal: 0, charge: 0, stun: 0, rush: 0,
               guarded: e.intent.type === 'guard', weak: f.weak > 0, enemy: null, killed: false, dead: false, enraged: false, rites: false };
  const plus = has(run, 'bloodlust') ? f.streak * 2 : 0;
  const cuts = run.cls === 'knight' || has(run, 'flaying');
  const blade = d => (e.armor && !cuts ? Math.ceil(d / 2) : d);
  const fires = row.filter(t => t === 'fire').length;

  // 1. the attack row: flat, win or not. On a respin only the respun reel acts again.
  for (let c = 0; c < row.length; c++) {
    if (res.kind === 'respin' && c !== res.reel) continue;
    const t = row[c], cell = { c, t, dmg: 0, block: 0, rush: 0 };
    if (t === 'sword') cell.dmg = blade(ROW.sword + run.boost.sword + (run.cls === 'knight' ? 1 : 0) + (has(run, 'whetstone') ? 2 : 0) + plus);
    else if (t === 'fire') cell.dmg = (ROW.fire + run.boost.fire + (has(run, 'brimstone') ? 2 : 0) + plus) * (run.cls === 'warlock' && fires >= 2 ? 2 : 1);
    else if (t === 'shield') { cell.block = ROW.shield + run.boost.shield + (has(run, 'tower') ? 3 : 0); if (has(run, 'spiked')) cell.dmg = 2 + plus; }
    else if (t === 'flask' && run.cls === 'rogue') cell.dmg = ROW.flaskRogue + plus;
    else if (t === 'skull') { if (has(run, 'bonering')) cell.dmg = 4 + plus; else cell.rush = 1; }
    if (cell.dmg || cell.block || cell.rush) fx.row.push(cell);
  }
  let rowDmg = fx.row.reduce((a, x) => a + x.dmg, 0), rowBlock = fx.row.reduce((a, x) => a + x.block, 0);
  fx.rush = fx.row.reduce((a, x) => a + x.rush, 0);

  // the pocket: hold the row's strikes back now, release them later at double strength
  if (f.holdBack && !run.stash && (rowDmg || rowBlock)) { fx.stashed = run.stash = { dmg: rowDmg, block: rowBlock }; rowDmg = 0; rowBlock = 0; }
  else if (f.release && run.stash) { fx.released = run.stash; rowDmg += run.stash.dmg * 2; rowBlock += run.stash.block * 2; run.stash = null; }

  // 2. every winning line fires its symbol's power
  let lineDmg = 0, lineBlock = 0, crit = false;
  for (const w of o.wins) {
    const ln = { line: w.line, sym: w.sym, n: w.n, dmg: 0, block: 0, heal: 0, stun: 0, charge: 1, crit: false };
    const hit = LINE_HIT[w.n] + plus;
    switch (w.sym) {
      case 'sword':  ln.dmg = blade(hit * (has(run, 'twin') ? 2 : 1)); if (has(run, 'leech')) ln.heal = 3; break;
      case 'fire':   ln.dmg = hit * (has(run, 'inferno') ? 2 : 1); break;
      case 'shield': ln.block = LINE_HIT[w.n]; break;
      case 'flask':  ln.heal = LINE_HEAL[w.n]; ln.charge = run.cls === 'rogue' ? 6 : 3; if (has(run, 'volatile')) ln.dmg = hit; break;
      case 'tome':   ln.stun = 1; if (has(run, 'heavytome')) ln.dmg = { 3: 8, 4: 18, 5: 40 }[w.n] + plus; break;
      case 'crown':  ln.crit = crit = true; break;
    }
    lineDmg += ln.dmg; lineBlock += ln.block; fx.heal += ln.heal; fx.charge += ln.charge; fx.stun = Math.max(fx.stun, ln.stun);
    fx.lines.push(ln);
  }
  if (has(run, 'thirdeye')) fx.wildDmg = o.expanded.length * 8;
  if (res.kind === 'free' && has(run, 'rite')) fx.riteDmg = 5;

  // 3. totals
  fx.crit = crit ? (has(run, 'tyrant') ? 3 : 2) : 1;
  fx.mult = fx.crit * (f.berserk ? 3 : 1) * (f.double ? 2 : 1) * (f.weak > 0 ? 0.5 : 1);
  fx.rowDmg = Math.round(rowDmg * fx.mult);
  fx.lineDmg = Math.round((lineDmg + fx.wildDmg + fx.riteDmg) * fx.mult);
  if (res.hold) fx.coinDmg = res.hold.coins * COIN_HIT * (has(run, 'toll') ? 2 : 1) + (res.hold.full ? GRAND_HIT : 0);
  fx.dmg = fx.rowDmg + fx.lineDmg + fx.coinDmg;
  fx.block = rowBlock + lineBlock;

  // 4. apply
  f.block += fx.block;
  fx.heal = heal(run, fx.heal);
  fx.charge *= has(run, 'conduit') ? 2 : 1;
  run.charge = Math.min(CHARGE_MAX, run.charge + fx.charge);
  fx.dealt = hurt(f, fx.dmg);
  f.lineDmg = fx.lineDmg;
  f.streak = res.win > 0 ? f.streak + 1 : 0;
  f.berserk = f.double = f.holdBack = f.release = false;
  f.spins++; run.stats.spins++; run.stats.dealt += fx.dealt;
  if (fx.dealt > run.stats.best) run.stats.best = fx.dealt;
  if (e.hp <= 0) { fx.killed = true; return fx; }
  if (e.enrage && !e.enraged && e.hp <= e.maxHp / 2) { e.enraged = true; fx.enraged = true; }

  // 5. the enemy's turn. It stands frozen through free spins and while a feature plays out.
  if (res.kind !== 'free' && !res.freeAward && !res.hold) {
    if (f.weak > 0) f.weak--;
    fx.enemy = enemyTurn(run, f, fx);
    if (e.hp <= 0) { fx.killed = true; return fx; }
    if (run.hp <= 0) {
      if (has(run, 'lastrites') && !run.ritesUsed) { run.ritesUsed = true; run.hp = 1; fx.rites = true; }
      else fx.dead = true;
    }
  }
  return fx;
}

function enemyTurn(run, f, fx) {
  const e = f.enemy, it = e.intent;
  it.n += (isHit(it.type) ? fx.stun : 0) - 1 - fx.rush;
  if (it.n > 0) return null;
  const out = { type: it.type, v: intentValue(e), absorbed: 0, taken: 0, mirror: 0, evaded: false, leech: 0 };
  switch (it.type) {
    case 'attack': case 'heavy':
      if (f.evade) { f.evade = false; out.evaded = true; break; }
      out.absorbed = Math.min(f.block, out.v); out.taken = out.v - out.absorbed;
      f.block = 0;
      run.hp = Math.max(0, run.hp - out.taken); run.stats.taken += out.taken;
      if (has(run, 'mirror') && out.absorbed) out.mirror = hurt(f, out.absorbed);
      if (e.vamp && out.taken) { out.leech = Math.min(e.maxHp - e.hp, Math.round(out.taken * e.vamp)); e.hp += out.leech; }
      break;
    case 'heal':  out.v = Math.min(e.maxHp - e.hp, it.v); e.hp += out.v; break;
    case 'rage':  e.rage += it.v; break;
    case 'curse': f.weak = it.v; break;
    case 'drain': out.v = Math.min(run.charge, it.v); run.charge -= out.v; break;
  }
  if (e.regen && e.hp > 0) e.hp = Math.min(e.maxHp, e.hp + e.regen);
  e.step++;
  e.intent = intentAt(e, e.step);
  return out;
}

export const specialReady = (run, f) => run.charge >= CHARGE_MAX && !f.berserk && !f.double;

export function useSpecial(run, f) {
  if (!specialReady(run, f)) return null;
  run.charge = 0;
  if (run.cls === 'knight') { f.berserk = true; return { kind: 'berserk' }; }
  if (run.cls === 'rogue') { f.evade = true; f.double = true; return { kind: 'shadowstep' }; }
  const dmg = hurt(f, SPECIAL_DAMAGE);
  run.stats.dealt += dmg;
  return { kind: 'immolate', dmg, killed: f.enemy.hp <= 0 };
}

/** The pocket: arm holding back (empty pocket) or releasing (full pocket) for the next spin. */
export function togglePocket(run, f) {
  if (run.stash) { f.release = !f.release; f.holdBack = false; } else { f.holdBack = !f.holdBack; f.release = false; }
}

/** After a gamble: a win repeats the last line hits, a loss lets the enemy shrug them off. */
export function gambleFx(run, f, won) {
  const e = f.enemy, d = f.lineDmg;
  if (!d) return { dmg: 0, healed: 0, killed: false };
  if (won) { const dmg = hurt(f, d); f.lineDmg = d * 2; run.stats.dealt += dmg; return { dmg, healed: 0, killed: e.hp <= 0 }; }
  const healed = Math.min(d, e.maxHp - e.hp); e.hp += healed; f.lineDmg = 0;
  return { dmg: 0, healed, killed: false };
}
