// The fight screen: the stage on top, the slot machine below. All game state changes happen first, in one step
// (session.js for credits, combat.js for the dungeon), and are saved; everything after that is presentation.

import * as S from '../slot/session.js';
import * as M from '../slot/machine.js';
import * as C from '../meta/combat.js';
import * as Run from '../meta/run.js';
import { CLASSES, CHARMS, CHARGE_MAX, INTENTS, CHARM_SLOTS } from '../meta/data.js';
import { FLOOR, BH, BW } from '../gfx/backdrop.js';
import { frameOf, ANIM_ROW } from './art.js';
import { COL, rgba, fmt, clamp, lerp, ease } from './core.js';
import { AUTOPLAY_SPINS } from '../config.js';

const CW = 44, CH = 42, GAP = 2, RX = 6;                 // reel cell size and left edge
const mod = (i, n) => ((i % n) + n) % n;
const LINE_COLORS = [[0.96, 0.72, 0.3], [0.45, 0.94, 0.97], [0.9, 0.28, 0.35], [0.65, 0.94, 0.44], [0.76, 0.48, 0.9], [0.94, 0.49, 0.34], [0.25, 0.65, 0.96], [1, 0.8, 0.46], [0.58, 0.69, 0.76], [0.96, 0.96, 0.96]];
const SYM_LIGHT = { fire: [1.4, 0.6, 0.2], eye: [0.9, 0.4, 1.3], moon: [1.3, 0.4, 0.3], flask: [0.4, 1.2, 0.4], crown: [1.2, 0.9, 0.4], obol: [1.1, 0.8, 0.3] };

export function createFight(G) {
  const { R, A } = G;
  let V = null;                                           // view state, rebuilt on enter()
  const P = () => G.profile, W = () => G.profile.wallet, RUN = () => G.profile.run, F = () => G.profile.run.fight;

  // ---------------------------------------------------------------------------------------------------------
  // layout
  // ---------------------------------------------------------------------------------------------------------
  function layout() {
    const H = R.H, foot = H - 9, leverY = foot - 2 - 34, ctlY = leverY - 3 - 26, logY = ctlY - 2 - 19, respinY = logY - 2 - 14, reelY = respinY - 2 - CH * 3, marqY = reelY - 2 - 14;
    return { H, stageY: 16, stageH: marqY - 2 - 16, marqY, reelY, respinY, logY, ctlY, leverY, foot };
  }
  const cellX = c => RX + c * (CW + GAP), cellCenter = (L, r, c) => [cellX(c) + CW / 2, L.reelY + r * CH + CH / 2];

  function syncShow() {
    const f = F(), run = RUN(), e = f.enemy;
    V.show = { balance: W().balance, hp: run.hp, maxHp: run.maxHp, ehp: e.hp, block: f.block, charge: run.charge, souls: run.souls,
               intent: { ...e.intent }, value: Run.intentValue(e), next: Run.nextIntent(e).type, weak: f.weak, free: W().free ? W().free.left : 0 };
  }
  const log = (a, b = '') => { V.log = [a, b]; };

  function enter() {
    const run = RUN(), f = F();
    V = {
      reels: W().stops.map(s => ({ off: s, spinning: false, tw: null })), expanded: [], winLines: [], winT: 0, tags: [], shots: [],
      hero: { anim: 'idle', t: 0, dur: 0.4, white: 0 }, enemy: { anim: 'idle', t: 0, dur: 0.4, white: 0, dead: 0 },
      banner: null, big: null, hold: null, gamble: null, auto: 0, buyArmed: false, log: ['', ''], win: 0, tease: -1, show: null, heroTex: G.art.hero(run.cls), enemyTex: G.art.enemy(f.enemy), bd: G.art.backdrop(run.biome),
    };
    syncShow();
    if (W().gamble) V.gamble = { phase: 'ask' };
    const boss = f.tier === 'boss';
    G.audio.music(S.inFreeSpins(W()) ? 'free' : boss ? 'boss' : 'fight', run.biome.seed % 997);
    log(f.spins ? '' : `${f.enemy.name} blocks the way.`, f.spins ? '' : 'The middle row attacks. Every win fights.');
    if (f.enemy.hp <= 0 || run.hp <= 0) setTimeout(() => finish({ killed: f.enemy.hp <= 0, dead: run.hp <= 0 }), 0);
    else if (S.inFreeSpins(W())) setTimeout(() => spin(), 600);
  }

  // ---------------------------------------------------------------------------------------------------------
  // actions
  // ---------------------------------------------------------------------------------------------------------
  const banner = (text, sub = '', color = COL.gold) => { V.banner = { text, sub, t: 0, color }; };
  const actor = (who, anim, dur = 0.42) => { const a = V[who]; a.anim = anim; a.t = 0; a.dur = dur; };
  const stageGeo = L => { const srcY = Math.max(0, BH - L.stageH), gy = L.stageY + FLOOR - srcY + 14; return { srcY, gy, hx: 52, ex: BW - 56 }; };
  const enemyPos = L => { const g = stageGeo(L); return [g.ex, g.gy - 34]; };
  const heroPos = L => { const g = stageGeo(L); return [g.hx + 6, g.gy - 36]; };
  function shot(from, to, sym, dur = 0.2) { V.shots.push({ x0: from[0], y0: from[1], x1: to[0], y1: to[1], t: 0, dur, sym }); }
  function hitEnemy(L, dmg, big, guarded) {
    const [x, y] = enemyPos(L);
    actor('enemy', guarded ? 'block' : 'damage'); V.enemy.white = guarded ? 0 : 1;
    G.sfx(guarded ? 'block' : big ? 'heavy' : 'hit', { vol: big ? 0.9 : 0.6 });
    G.float(dmg, x, y - 20, guarded ? COL.mana : COL.white, { scale: big ? 2 : 1 });
    G.burst(x, y, big ? 26 : 10, [1, 0.8, 0.4, 1], { speed: big ? 130 : 80, life: 0.4 });
    if (P().settings.gore && !guarded) G.burst(x, y, big ? 22 : 6, [0.55, 0.04, 0.07, 1], { speed: big ? 110 : 60, g: 320, life: 0.7, add: false, size: big ? 3 : 2, up: 40 });
    G.shake = Math.max(G.shake, big ? 1 : 0.35);
    R.light(x, y, 24, 110, [1.6, 1.2, 0.7]);
  }

  async function spin(reel = null) {
    const w = W(), run = RUN(), f = F();
    if (G.busy || !f) return;
    const cost = reel !== null ? S.respinPriceFor(w, reel) : S.spinCost(w);
    if (reel !== null && !w.respin) return;
    if (!S.canAfford(w, cost)) { log('Not enough credits.', 'Lower the bet or see ? for demo credits.'); G.sfx('error'); V.auto = 0; return; }
    G.busy = true;
    const t0 = G.time, L = layout(), free = S.inFreeSpins(w);
    V.gamble = null; V.winLines = []; V.tags = []; V.expanded = []; V.win = 0; V.buyArmed = false;
    const res = reel !== null ? S.playRespin(w, G.rng, reel) : S.playSpin(w, G.rng);
    const fx = C.resolve(run, f, res);
    G.save();                                               // the outcome is final and stored before anything is shown
    const o = res.outcome;
    V.show.balance -= cost;
    if (cost) G.float('-' + fmt(cost), 44, 22, COL.blood);
    log(reel !== null ? `Respinning reel ${reel + 1}...` : free ? `Free spin (${res.freeLeft} left)...` : '', '');

    // --- reels ---
    let stars = 0, wait = 380;
    for (let c = 0; c < M.REELS; c++) if (reel === null || reel === c) { V.reels[c].spinning = true; V.reels[c].tw = null; }
    G.sfx('click');
    for (let c = 0; c < M.REELS; c++) {
      if (reel !== null && reel !== c) continue;
      const tease = stars >= 2 && reel === null;
      if (tease) { V.tease = c; G.sfx('special', { vol: 0.35, rate: 1.3 }); }
      await G.wait(wait + (tease ? 800 : 0)); wait = 150;
      V.reels[c].tw = { from: o.stops[c] + 3.5, to: o.stops[c], t: 0, dur: 0.26 };
      V.tease = -1;
      const moons = [0, 1, 2].filter(r => o.raw[r][c] === 'moon').length;
      stars += moons;
      G.sfx('reelStop', { vol: 0.55 });
      if (moons) { G.sfx('scatter', { vol: 0.7, rate: 0.9 + stars * 0.12, delay: 0.12 }); }
    }
    await G.wait(320);

    // --- wilds expand ---
    if (o.expanded.length) {
      G.sfx('wild'); banner('WILD', o.expanded.length > 1 ? `${o.expanded.length} reels expand` : 'the eye opens', COL.hex);
      for (const x of o.expanded) { V.expanded.push({ reel: x.reel, t: 0 }); const [cx, cy] = cellCenter(L, 1, x.reel); G.burst(cx, cy, 24, [0.8, 0.4, 1, 1], { speed: 90, life: 0.6, g: 0 }); await G.wait(160); }
      await G.wait(260);
    }
    // --- winning lines ---
    if (o.wins.length) { V.winLines = o.wins; V.winT = 0; await G.wait(350); }

    // --- the attack row ---
    const scale = fx.dmg > 0 ? fx.dealt / fx.dmg : 0, dealtRow = Math.round(fx.rowDmg * scale), dealtCoin = Math.round(fx.coinDmg * scale), dealtLine = fx.dealt - dealtRow - dealtCoin;
    if (fx.stashed) { for (const cell of fx.row) if (cell.dmg || cell.block) { V.tags[cell.c] = { text: 'HELD', color: COL.leaf }; } G.sfx('charge'); G.float('HELD BACK', heroPos(L)[0], heroPos(L)[1] - 30, COL.leaf); await G.wait(260); }
    else {
      let any = false;
      for (const cell of fx.row) {
        if (cell.dmg) { V.tags[cell.c] = { text: String(Math.round(cell.dmg * fx.mult)), color: COL.blood }; shot(cellCenter(L, 1, cell.c), enemyPos(L), cell.t); any = true; G.sfx(cell.t === 'fire' ? 'fire' : 'slash', { vol: 0.4 }); }
        if (cell.block) { V.tags[cell.c] = { text: '+' + cell.block, color: COL.mana }; }
        if (cell.rush) { V.tags[cell.c] = { text: 'RUSH', color: COL.hex }; G.sfx('curse', { vol: 0.35 }); }
        if (cell.dmg || cell.block || cell.rush) await G.wait(70);
      }
      if (fx.released) { banner('RELEASED', 'held strikes hit twice as hard', COL.leaf); any = true; }
      if (any) { actor('hero', 'attack'); await G.wait(200); if (dealtRow > 0 || fx.rowDmg > 0) { hitEnemy(L, dealtRow, fx.rowDmg >= 20, fx.guarded); V.show.ehp -= dealtRow; } }
      if (fx.block) { actor('hero', 'block'); V.show.block += fx.block; G.sfx('block', { vol: 0.5 }); G.float('+' + fx.block + ' BLOCK', heroPos(L)[0], heroPos(L)[1] - 30, COL.mana); await G.wait(160); }
    }
    // --- every winning line fires its power ---
    if (fx.crit > 1) { G.sfx('crit'); banner('CRITICAL', `all damage x${fx.crit}`, COL.blood); G.shake = 1; G.flash = 0.6; await G.wait(420); }
    if (fx.lineDmg > 0) {
      actor('hero', 'attack');
      for (const ln of fx.lines.filter(l => l.dmg).slice(0, 4)) shot(cellCenter(L, M.LINES[ln.line][0], 0), enemyPos(L), ln.sym, 0.24);
      G.sfx('slash'); await G.wait(240);
      hitEnemy(L, dealtLine, fx.lineDmg >= 14, fx.guarded); V.show.ehp -= dealtLine; await G.wait(140);
    }
    if (fx.heal > 0) { V.show.hp += fx.heal; G.sfx('heal', { vol: 0.5 }); G.float('+' + fx.heal, heroPos(L)[0], heroPos(L)[1] - 24, COL.leaf); G.burst(...heroPos(L), 12, [0.4, 1, 0.4, 1], { speed: 40, g: -60, life: 0.7 }); }
    if (fx.stun) { G.sfx('stun'); G.float('STUNNED', enemyPos(L)[0], enemyPos(L)[1] - 34, COL.mana); }
    if (fx.charge) { V.show.charge = Math.min(CHARGE_MAX, V.show.charge + fx.charge); G.sfx('charge', { vol: 0.4 }); }

    // --- payout ---
    if (res.lineWin > 0) await payout(res.lineWin, res.bet, L);
    // --- Hold & Spin ---
    if (res.hold) {
      await holdSpin(res.hold, res.bet, L);
      if (dealtCoin > 0 || fx.coinDmg > 0) { actor('hero', 'attack'); shot([120, L.reelY + 60], enemyPos(L), 'obol', 0.25); await G.wait(250); hitEnemy(L, dealtCoin, true, fx.guarded); V.show.ehp -= dealtCoin; }
      await payout(res.hold.win, res.bet, L);
      V.hold = null;
    }
    if (res.freeAward) {
      G.sfx('freeSpins'); banner(free ? 'RETRIGGER' : 'BLOOD MOON', `+${res.freeAward} free spins, wins x${M.FREE_MULT}`, COL.blood); G.flash = 0.5;
      G.audio.music('free', run.biome.seed % 997); await G.wait(1500);
    }
    if (res.capped) banner('MAXIMUM WIN', `${M.MAX_WIN_X} x bet reached`);
    if (free && res.roundOver) { banner('FREE SPINS OVER', `total win ${fmt(res.freeTotal)}`); G.audio.music(f.tier === 'boss' ? 'boss' : 'fight', run.biome.seed % 997); await G.wait(1200); }

    V.show.ehp = Math.max(0, f.enemy.hp + (fx.enemy ? -(fx.enemy.type === 'heal' ? fx.enemy.v : 0) + (fx.enemy.mirror || 0) - (fx.enemy.leech || 0) : 0));
    summary(res, fx);
    // --- the enemy's turn ---
    if (!fx.killed) {
      if (fx.enraged) { G.sfx('enemyAtk'); banner('ENRAGED', `attacks +${f.enemy.enrage}`, COL.blood); await G.wait(700); }
      if (fx.enemy) await enemyAct(fx.enemy, L);
    }
    if (fx.rites) { banner('LAST RITES', 'you cling to life', COL.gold); await G.wait(800); }
    const min = G.cfg().minSpinMs / 1000;
    if (min && G.time - t0 < min) await G.wait((min - (G.time - t0)) * 1000 * G.speed());
    syncShow();
    G.busy = false;
    if (fx.killed || fx.dead) return finish(fx);
    if (W().gamble && !V.auto && G.cfg().gamble) V.gamble = { phase: 'ask' };
    // free spins run on their own; autoplay stops for features, big wins and danger
    if (S.inFreeSpins(W())) { await G.wait(350); return spin(); }
    if (V.auto > 0) {
      V.auto--; S.collect(W());
      if (res.freeAward || res.hold || res.win >= res.bet * 10 || run.hp < run.maxHp * 0.3 || !S.canAfford(W(), W().bet)) V.auto = 0;
      if (V.auto > 0) { await G.wait(400); if (V.auto > 0 && G.screen === 'fight') return spin(); }
    }
  }

  function summary(res, fx) {
    const o = res.outcome;
    let a = o.wins.length ? `${o.wins.length} line${o.wins.length > 1 ? 's' : ''}: +${fmt(res.win)}` : res.cost ? 'No win.' : '';
    if (res.hold) a = `Hold & Spin: +${fmt(res.hold.win)}` + (res.lineWin ? `, lines +${fmt(res.lineWin)}` : '');
    const b = [fx.dealt ? `${fx.dealt} damage` : '', fx.block ? `+${fx.block} block` : '', fx.heal ? `+${fx.heal} health` : '', fx.stun ? 'stun' : '', fx.rush ? 'enemy rushes' : ''].filter(Boolean).join(', ');
    log(a, b);
  }

  async function payout(amount, bet, L) {
    if (amount <= 0) return;
    const from = V.show.balance, x = amount / bet;
    V.win += amount;
    if (x >= 10) {
      const tier = x >= 50 ? 'EPIC WIN' : x >= 25 ? 'MEGA WIN' : 'BIG WIN';
      V.big = { tier, amount, shown: 0, t: 0 }; G.sfx(x >= 25 ? 'jackpot' : 'winBig'); G.audio.duck(2.2); G.flash = 0.5;
      const dur = x >= 25 ? 2600 : 1800, steps = 40;
      for (let i = 1; i <= steps; i++) { V.big.shown = Math.round(amount * i / steps); V.show.balance = from + V.big.shown; if (i % 3 === 0) G.sfx('count', { vol: 0.25 }); G.spawn(3, () => ({ x: Math.random() * 240, y: L.reelY - 10, vx: (Math.random() - 0.5) * 30, vy: 40 + Math.random() * 60, g: 200, life: 1.2, size: 3, color: [1, 0.75, 0.25, 1] })); await G.wait(dur / steps); }
      await G.wait(900); V.big = null;
    } else {
      // a win no larger than the bet is shown without fanfare
      if (amount > bet) G.sfx(x >= 4 ? 'winBig' : 'winSmall', { vol: 0.5 });
      const steps = Math.min(12, Math.max(1, Math.round(x * 4)));
      for (let i = 1; i <= steps; i++) { V.show.balance = from + Math.round(amount * i / steps); if (amount > bet) G.sfx('count', { vol: 0.2 }); await G.wait(35); }
    }
    V.show.balance = from + amount;
  }

  async function holdSpin(hold, bet, L) {
    const cells = hold.start.map((row, r) => row.map((on, c) => (on ? hold.cells[r][c] : null)));
    V.hold = { cells, respins: M.HS_RESPINS, fresh: [], spinning: false };
    G.sfx('freeSpins', { vol: 0.5 }); banner('HOLD & SPIN', 'obols stick, 3 respins', COL.gold); G.audio.duck(1.5);
    await G.wait(1200);
    for (const st of hold.steps) {
      V.hold.spinning = true; V.hold.fresh = [];
      for (let i = 0; i < 5; i++) { G.sfx('tick', { vol: 0.3 }); await G.wait(70); }
      V.hold.spinning = false;
      for (const [r, c] of st.landed) { cells[r][c] = hold.cells[r][c]; const [x, y] = cellCenter(L, r, c); G.burst(x, y, 10, [1, 0.8, 0.3, 1], { speed: 60, life: 0.4 }); }
      V.hold.fresh = st.landed; V.hold.respins = st.respins;
      if (st.landed.length) G.sfx('holdLand');
      await G.wait(st.landed.length ? 520 : 320);
    }
    if (hold.full) { banner('GRAND', `+${M.HS_GRAND10 / 10} x bet`); G.sfx('jackpot'); await G.wait(1000); }
  }

  async function enemyAct(a, L) {
    const f = F(), e = f.enemy, [hx, hy] = heroPos(L), [ex, ey] = enemyPos(L);
    if (a.type === 'attack' || a.type === 'heavy') {
      const heavy = a.type === 'heavy';
      if (heavy) { banner('HEAVY BLOW', `-${a.v} health`, COL.blood); await G.wait(450); }
      actor('enemy', 'attack', heavy ? 0.5 : 0.4); G.sfx('enemyAtk', { vol: heavy ? 0.9 : 0.6 }); await G.wait(220);
      if (a.evaded) { G.float('EVADED', hx, hy - 30, COL.leaf); G.sfx('slash', { vol: 0.4 }); }
      else {
        if (a.absorbed) { actor('hero', 'block'); G.sfx('block'); G.float('BLOCK ' + a.absorbed, hx, hy - 34, COL.mana); G.burst(hx + 14, hy, 10, [0.6, 0.8, 1, 1], { speed: 70, life: 0.3 }); V.show.block = 0; }
        if (a.taken) {
          if (!a.absorbed) actor('hero', 'damage'); V.hero.white = 1; G.sfx(heavy ? 'heavy' : 'hurt'); G.float('-' + a.taken, hx, hy - 22, COL.blood, { scale: heavy ? 2 : 1 });
          G.shake = Math.max(G.shake, heavy ? 1 : 0.5); V.show.hp -= a.taken;
          if (P().settings.gore) G.burst(hx, hy, heavy ? 18 : 7, [0.55, 0.04, 0.07, 1], { speed: 80, g: 320, life: 0.7, add: false, up: 40 });
        }
        V.show.block = 0;
        if (a.mirror) { await G.wait(150); hitEnemy(L, a.mirror, false, false); }
        if (a.leech) G.float('+' + a.leech, ex, ey - 30, COL.leaf);
      }
    } else if (a.type === 'heal') { G.sfx('heal', { vol: 0.5, rate: 0.7 }); G.float('+' + a.v, ex, ey - 30, COL.leaf); G.burst(ex, ey, 12, [0.4, 1, 0.4, 1], { speed: 40, g: -60, life: 0.7 }); }
    else if (a.type === 'rage') { G.sfx('enemyAtk', { rate: 0.8 }); G.float('ENRAGED +' + a.v, ex, ey - 30, COL.blood); G.burst(ex, ey, 14, [1, 0.3, 0.2, 1], { speed: 60, g: -80, life: 0.6 }); }
    else if (a.type === 'curse') { G.sfx('curse'); G.float('CURSED', hx, hy - 30, COL.hex); G.burst(hx, hy, 14, [0.7, 0.3, 1, 1], { speed: 50, g: -40, life: 0.8 }); }
    else if (a.type === 'drain') { G.sfx('curse', { rate: 1.3 }); G.float('-' + a.v + ' CHARGE', hx, hy - 30, COL.hex); V.show.charge = RUN().charge; }
    await G.wait(380);
  }

  async function finish(fx) {
    const run = RUN(), f = F(), L = layout();
    G.busy = true; V.auto = 0; V.gamble = null; S.collect(W());
    if (fx.dead && !fx.killed) {
      G.sfx('heroDie'); G.audio.music(null); actor('hero', 'damage', 1.2); G.shake = 1; await G.wait(1500);
      const best = P().best; best.realm = Math.max(best.realm, run.realm); best.kills = Math.max(best.kills, run.stats.kills);
      P().over = { realm: run.realm, name: run.biome.name, cls: run.cls, stats: run.stats, by: f.enemy.name }; P().run = null; G.save();
      G.busy = false; return G.go('over');
    }
    V.enemy.dead = 0.001; G.sfx('die'); const [ex, ey] = enemyPos(L);
    G.burst(ex, ey, 40, [0.5, 0.9, 1, 1], { speed: 90, g: -60, life: 1 }); await G.wait(1000);
    run.stats.kills++;
    run.room = Run.fightReward(run, f.enemy); run.fight = null; run.screen = 'reward'; G.save();
    G.busy = false; G.go('reward');
  }

  async function doGamble(color) {
    if (G.busy || !W().gamble) return;
    G.busy = true; V.gamble = { phase: 'flip', t: 0 };
    for (let i = 0; i < 8; i++) { G.sfx('tick', { vol: 0.4 }); await G.wait(90); }
    const r = S.playGamble(W(), G.rng, color); if (!r) { G.busy = false; V.gamble = null; return; }
    const g = C.gambleFx(RUN(), F(), r.won); G.save();
    const L = layout();
    V.gamble = { phase: 'shown', card: r.card, won: r.won, stake: r.stake, t: 0 };
    if (r.won) { G.sfx('gambleWin'); V.show.balance += r.stake; if (g.dmg) { actor('hero', 'attack'); await G.wait(200); hitEnemy(L, g.dmg, g.dmg >= 14, false); V.show.ehp -= g.dmg; } }
    else { G.sfx('gambleLose'); V.show.balance -= r.stake; if (g.healed) { G.float('+' + g.healed, enemyPos(L)[0], enemyPos(L)[1] - 30, COL.leaf); V.show.ehp += g.healed; } }
    log(`The card is ${r.card}.`, r.won ? `You win ${fmt(r.stake)}` + (g.dmg ? ` and strike for ${g.dmg}.` : '.') : `${fmt(r.stake)} lost.` + (g.healed ? ` The enemy recovers ${g.healed}.` : ''));
    await G.wait(1300);
    syncShow(); G.busy = false;
    if (g.killed) { V.gamble = null; return finish({ killed: true }); }
    V.gamble = W().gamble ? { phase: 'ask' } : null;
  }

  async function doSpecial() {
    const run = RUN(), f = F();
    if (G.busy || !C.specialReady(run, f)) return;
    const r = C.useSpecial(run, f); if (!r) return;
    G.save(); G.busy = true;
    const S2 = CLASSES[run.cls].special, L = layout();
    G.sfx('special'); banner(S2.name.toUpperCase(), S2.desc, COL.hex); G.flash = 0.4; V.show.charge = 0;
    G.burst(...heroPos(L), 30, [0.8, 0.5, 1, 1], { speed: 100, g: -40, life: 0.8 });
    if (r.kind === 'immolate') { actor('hero', 'attack'); shot(heroPos(L), enemyPos(L), 'fire', 0.3); await G.wait(320); hitEnemy(L, r.dmg, true, false); V.show.ehp -= r.dmg; }
    await G.wait(500); syncShow(); G.busy = false;
    if (r.killed) finish({ killed: true });
  }

  function buy() {
    const w = W();
    if (G.busy || S.inFreeSpins(w)) return;
    if (!V.buyArmed) { V.buyArmed = true; G.sfx('select'); log(`Buy ${M.FREE_SPINS[3]} free spins for ${fmt(S.bonusBuyPrice(w))}?`, `RTP ${(M.PAR.bonusBuyRtp * 100).toFixed(1)}%. Tap again to confirm.`); return; }
    V.buyArmed = false;
    const r = S.buyBonus(w); if (!r) { G.sfx('error'); return; }
    G.save(); V.show.balance -= r.price; G.float('-' + fmt(r.price), 44, 22, COL.blood);
    G.sfx('freeSpins'); banner('BLOOD MOON', `${r.spins} free spins, wins x${M.FREE_MULT}`, COL.blood); G.flash = 0.5; G.audio.music('free', RUN().biome.seed % 997);
    V.show.free = r.spins;
    G.wait(1400).then(() => spin());
  }

  // ---------------------------------------------------------------------------------------------------------
  // update + draw
  // ---------------------------------------------------------------------------------------------------------
  const live = () => !!(V && RUN() && RUN().fight);
  function update(dt) {
    if (!live()) return;
    const sp = G.speed();
    V.reels.forEach((r, c) => {
      const n = M.STRIPS[c].length;
      if (r.tw) { r.tw.t += dt * sp; const k = Math.min(1, r.tw.t / r.tw.dur); r.off = lerp(r.tw.from, r.tw.to, ease.back(k)); if (k >= 1) { r.off = r.tw.to; r.tw = null; r.spinning = false; } }
      else if (r.spinning) r.off = mod(r.off - 24 * dt * sp, n);
    });
    for (const who of ['hero', 'enemy']) { const a = V[who]; a.t += dt * (a.anim === 'idle' ? 1 : sp); a.white = Math.max(0, a.white - dt * 7); if (a.anim !== 'idle' && a.t >= a.dur) { a.anim = 'idle'; a.t = 0; } }
    if (V.enemy.dead) V.enemy.dead = Math.min(1, V.enemy.dead + dt * 1.3);
    for (let i = V.shots.length - 1; i >= 0; i--) { const s = V.shots[i]; s.t += dt * sp; if (s.t >= s.dur) V.shots.splice(i, 1); }
    for (const x of V.expanded) x.t += dt;
    V.winT += dt;
    if (V.banner) { V.banner.t += dt; if (V.banner.t > 1.5) V.banner = null; }
    if (V.big) V.big.t += dt;
    if (V.gamble) V.gamble.t = (V.gamble.t || 0) + dt;
    // weather
    const L = layout(), bd = V.bd;
    if (Math.random() < dt * 14) {
      const x = Math.random() * 240, top = L.stageY, wth = bd.weather;
      if (wth === 'embers') G.spawn(1, () => ({ x, y: top + L.stageH, vx: (Math.random() - 0.5) * 14, vy: -20 - Math.random() * 30, g: -10, life: 2.4, size: 2, color: [1, 0.45, 0.1, 1] }));
      else if (wth === 'snow') G.spawn(1, () => ({ x, y: top, vx: -8 + Math.random() * 6, vy: 22 + Math.random() * 16, life: 4, size: 2, color: [0.6, 0.7, 0.9, 1], drag: 0 }));
      else if (wth === 'spores') G.spawn(1, () => ({ x, y: top + Math.random() * L.stageH, vx: (Math.random() - 0.5) * 10, vy: -4 - Math.random() * 6, life: 3, size: 2, color: [bd.lightCol[0] * 0.5, bd.lightCol[1] * 0.5, bd.lightCol[2] * 0.5, 1], drag: 0 }));
      else if (wth === 'drip' && Math.random() < 0.3) G.spawn(1, () => ({ x, y: top, vy: 90, g: 300, life: 0.9, size: 2, color: [0.3, 0.6, 0.7, 1], drag: 0 }));
      else if (wth === 'dust' && Math.random() < 0.4) G.spawn(1, () => ({ x, y: top + Math.random() * L.stageH, vx: 4, vy: 2, life: 3, size: 1.5, color: [0.35, 0.3, 0.25, 1], drag: 0 }));
    }
    for (const l of bd.lights) if (l.flame && Math.random() < dt * 5) { const y = l.y - stageGeo(L).srcY + L.stageY; if (y > L.stageY) G.spawn(1, () => ({ x: l.x + (Math.random() - 0.5) * 4, y: y - 4, vx: (Math.random() - 0.5) * 8, vy: -18 - Math.random() * 14, g: -20, life: 0.8, size: 2, color: [bd.lightCol[0] * 0.6, bd.lightCol[1] * 0.5, bd.lightCol[2] * 0.4, 1] })); }
  }

  function drawActor(who, sheet, x, gy, flip) {
    const a = V[who], f = frameOf(a), row = ANIM_ROW[a.anim];
    const lunge = a.anim === 'attack' ? Math.sin(Math.min(1, a.t / a.dur) * Math.PI) * 10 * (flip ? -1 : 1) : 0;
    const footX = flip ? sheet.fw - sheet.footX : sheet.footX;
    const dx = Math.round(x - footX + lunge), dy = Math.round(gy - sheet.footY);
    let alpha = 1, sink = 0;
    if (who === 'enemy' && a.dead) { alpha = 1 - a.dead; sink = a.dead * 10; }
    // a cast shadow: the same frame, flattened and skewed away from the torches
    R.sprite(sheet.tex, f * sheet.fw, row * sheet.fh, sheet.fw, sheet.fh, dx + (flip ? -6 : 6), gy - 5, sheet.fw, 9, { color: [0, 0, 0, 0.42 * alpha], emit: 1, flip, skew: flip ? -8 : 8 });
    R.sprite(sheet.tex, f * sheet.fw, row * sheet.fh, sheet.fw, sheet.fh, dx, dy + sink, sheet.fw, sheet.fh, { flip, white: a.white, color: [1, 1, 1, alpha] });
  }

  function drawStage(L) {
    const run = RUN(), f = F(), e = f.enemy, sh = V.show, bd = V.bd, g = stageGeo(L), top = L.stageY;
    R.ambient = bd.ambient;
    const visH = Math.min(L.stageH, BH);
    if (L.stageH > BH) A.rect(0, top, 240, L.stageH - BH, [0.02, 0.02, 0.03, 1]);
    R.sprite(bd.tex, 0, g.srcY, BW, visH, 0, top + L.stageH - visH, BW, visH);
    for (const l of bd.lights) R.light(l.x, l.y - g.srcY + top + (L.stageH - visH), l.z, l.r, l.color.map(v => v * (1 - 0.18 * l.flicker * (0.5 + 0.5 * Math.sin(G.time * 11 + l.x) * Math.sin(G.time * 7.3 + l.x)))));
    R.light(g.hx + 20, g.gy - 60, 40, 90, [0.35, 0.33, 0.4]);                 // a little fill so the fighters read
    drawActor('hero', V.heroTex, g.hx, g.gy, false);
    drawActor('enemy', V.enemyTex, g.ex, g.gy, true);
    for (const s of V.shots) { const k = ease.inOut(s.t / s.dur), x = lerp(s.x0, s.x1, k), y = lerp(s.y0, s.y1, k) - Math.sin(k * Math.PI) * 14; A.icon(s.sym, x - 9, y - 9, 18); A.glow(x, y, 12, [0.6, 0.4, 0.2, 1]); R.light(x, y, 14, 50, [0.9, 0.6, 0.3]); }
    if (f.berserk || f.double) A.glow(g.hx + 4, g.gy - 34, 34, [0.5 + 0.2 * Math.sin(G.time * 9), 0.1, 0.5, 1]);

    // hero panel
    A.panel(3, top + 3, 92, 30);
    A.text(CLASSES[run.cls].name, 7, top + 6, { color: COL.gold });
    A.text('♦' + sh.souls, 91, top + 6, { align: 'right', color: COL.mana });
    G.bar(7, top + 16, 84, 6, sh.hp / sh.maxHp, sh.hp / sh.maxHp < 0.3 ? [0.9, 0.2 + 0.2 * Math.sin(G.time * 10), 0.2, 1] : [0.72, 0.16, 0.2, 1]);
    A.text(`${Math.max(0, Math.round(sh.hp))}/${sh.maxHp}`, 49, top + 16, { align: 'center', shadow: [0, 0, 0, 1] });
    for (let i = 0; i < CHARM_SLOTS; i++) { const id = run.charms[i], x = 6 + i * 12; if (id) A.icon(CHARMS[id].icon, x, top + 23, 9); else A.frame(x + 1, top + 25, 7, 6, [0.3, 0.26, 0.38, 0.8]); }
    if (sh.block > 0) { A.icon('shield', g.hx - 22, g.gy - 78, 12); A.text(sh.block, g.hx - 9, g.gy - 75, { color: COL.mana }); }
    if (sh.weak > 0) A.text('CURSED ' + sh.weak, g.hx + 4, g.gy + 4, { align: 'center', color: COL.hex });
    if (run.stash) A.text('HELD ' + run.stash.dmg, 49, top + 36, { align: 'center', color: COL.leaf });

    // enemy panel
    A.panel(145, top + 3, 92, 30);
    const nm = e.name.length > 17 ? e.name.slice(0, 16) + '.' : e.name;
    A.text(nm, 233, top + 6, { align: 'right', color: e.boss ? COL.blood : e.elite ? COL.hex : COL.text });
    G.bar(149, top + 16, 84, 6, sh.ehp / e.maxHp, [0.72, 0.16, 0.2, 1]);
    A.text(`${Math.max(0, Math.round(sh.ehp))}/${e.maxHp}`, 191, top + 16, { align: 'center' });
    A.text((e.boss ? 'BOSS ' : e.elite ? 'ELITE ' : '') + (e.armor ? 'ARMORED' : ''), 233, top + 24, { align: 'right', color: COL.dim });

    // intent
    const it = sh.intent, I = INTENTS[it.type], frozen = sh.free > 0 || S.inFreeSpins(W());
    const iw = 96, ix = 72, iy = top + L.stageH - 30;
    const danger = !frozen && (it.type === 'attack' || it.type === 'heavy') && it.n <= 1;
    A.panel(ix, iy, iw, 26, { hi: danger ? [0.9, 0.3 + 0.2 * Math.sin(G.time * 10), 0.3, 1] : it.type === 'heavy' ? [1, 0.5, 0.2, 1] : undefined });
    A.icon(frozen ? 'moon' : I.icon, ix + 3, iy + 4, 18);
    if (frozen) { A.text('FROZEN', ix + 24, iy + 5, { color: COL.mana }); A.text('free spins', ix + 24, iy + 15, { color: COL.dim }); }
    else {
      A.text(I.timed ? `${I.name} ${it.n <= 1 ? 'next' : 'in ' + it.n}` : `${I.name} ${it.n}`, ix + 24, iy + 3, { color: danger ? COL.blood : COL.text });
      A.text(I.desc(sh.value), ix + 24, iy + 11, { color: it.type === 'heavy' || it.type === 'attack' ? COL.blood : COL.mana });
      A.text('then ' + INTENTS[sh.next].name, ix + 24, iy + 19, { color: COL.dim });
    }
  }

  function drawReels(L) {
    const w = W(), y0 = L.reelY, free = S.inFreeSpins(w) || V.show.free > 0;
    // cabinet
    A.rect(0, L.marqY - 2, 240, L.logY - L.marqY + 2, [0.1, 0.075, 0.05, 1], { emit: 0 });
    A.rect(0, L.marqY - 2, 240, 1, free ? [0.8, 0.2, 0.2, 1] : [0.72, 0.52, 0.2, 1]);
    for (let c = 0; c < M.REELS; c++) {
      const x = cellX(c), r = V.reels[c], strip = M.STRIPS[c], n = strip.length, ex = V.expanded.find(e => e.reel === c);
      A.rect(x, y0, CW, CH * 3, free ? [0.2, 0.09, 0.11, 1] : [0.15, 0.125, 0.19, 1], { emit: 0 });
      A.rect(x, y0 + CH, CW, CH, [1, 0.85, 0.5, 0.07]);
      const blur = r.spinning && !r.tw;
      for (let i = Math.ceil(r.off - 2); i <= Math.floor(r.off + 2); i++) {
        const row = i - r.off + 1, y = y0 + row * CH + (CH - 34) / 2;
        if (y < y0 - 34 || y > y0 + CH * 3) continue;
        let sym = strip[mod(i, n)];
        if (ex && !r.spinning) sym = 'eye';
        const rr = Math.round(row), win = !r.spinning && V.winLines.some(wl => c < wl.n && M.LINES[wl.line][c] === rr);
        const pulse = win ? 1 + 0.12 * Math.sin(V.winT * 10) : 1, size = 34 * pulse, sx = x + (CW - size) / 2, sy = y - (size - 34) / 2;
        if (blur) { A.symbol(sym, sx, sy - 9, size, { color: [1, 1, 1, 0.3] }); A.symbol(sym, sx, sy, size, { color: [1, 1, 1, 0.75] }); }
        else A.symbol(sym, sx, sy, size, { white: win ? 0.12 + 0.12 * Math.sin(V.winT * 10) : 0 });
        if (!blur && (win || SYM_LIGHT[sym]) && Math.abs(row - rr) < 0.1) { const lc = SYM_LIGHT[sym] || [1, 0.9, 0.6]; R.light(x + CW / 2, y + 17, 12, win ? 44 : 30, lc.map(v => v * (win ? 0.9 : 0.35))); }
      }
      if (ex) A.rect(x, y0, CW, CH * 3, [0.5, 0.2, 0.7, 0.18 + 0.08 * Math.sin(G.time * 6)], { add: true });
      if (V.tease === c) A.rect(x, y0, CW, CH * 3, [0.5, 0.1, 0.1, 0.3 + 0.2 * Math.sin(G.time * 20)], { add: true });
      const tag = V.tags[c];
      if (tag && !r.spinning) { const tw = A.textWidth(tag.text) + 6; A.rect(x + (CW - tw) / 2, y0 + CH * 2 - 5, tw, 10, rgba(tag.color, 0.92)); A.text(tag.text, x + CW / 2, y0 + CH * 2 - 3, { align: 'center', color: [0.05, 0.03, 0.08, 1], shadow: false }); }
    }
    // covers above and below the window hide symbols sliding in and out
    A.rect(0, L.marqY - 1, 240, y0 - L.marqY + 1, [0.07, 0.05, 0.035, 1]);
    A.rect(0, y0 + CH * 3, 240, L.logY - (y0 + CH * 3), [0.07, 0.05, 0.035, 1]);
    for (let c = 1; c < M.REELS; c++) A.rect(cellX(c) - GAP, y0, GAP, CH * 3, [0.04, 0.03, 0.02, 1]);
    A.rect(0, y0, RX, CH * 3, [0.07, 0.05, 0.035, 1]); A.rect(240 - RX, y0, RX, CH * 3, [0.07, 0.05, 0.035, 1]);
    // the attack row
    A.rect(RX - 2, y0 + CH - 1, 232, 1, COL.gold); A.rect(RX - 2, y0 + CH * 2, 232, 1, COL.gold);
    A.text('▶', 0, y0 + CH + 17, { color: COL.gold }); A.text('◀', 235, y0 + CH + 17, { color: COL.gold });
    // winning lines
    const show = V.winLines.length > 1 ? [V.winLines[Math.floor(V.winT / 0.7) % V.winLines.length]] : V.winLines;
    for (const wl of (V.winT < 0.7 ? V.winLines : show)) {
      const col = LINE_COLORS[wl.line], ln = M.LINES[wl.line];
      for (let c = 0; c < M.REELS - 1; c++) { const [x0, y] = cellCenter(L, ln[c], c), [x1, y1] = cellCenter(L, ln[c + 1], c + 1); G.line(x0, y, x1, y1, [col[0], col[1], col[2], c < wl.n - 1 ? 0.95 : 0.25], 2); }
    }
    // marquee
    const my = L.marqY;
    A.rect(4, my, 232, 13, [0.03, 0.015, 0.015, 1]);
    const led = [1, 0.36, 0.22, 1];
    if (free) A.text(`FREE SPINS ${V.show.free || (w.free ? w.free.left : 0)} LEFT  X${M.FREE_MULT}`, 8, my + 3, { color: [1, 0.5, 0.4, 1] });
    else { A.text('BET', 8, my + 3, { color: [0.55, 0.35, 0.28, 1] }); A.text(fmt(w.bet), 28, my + 3, { color: led }); A.text('RTP', 70, my + 3, { color: [0.55, 0.35, 0.28, 1] }); A.text((M.PAR.rtp * 100).toFixed(1) + '%', 90, my + 3, { color: led }); }
    A.text('WIN', 150, my + 3, { color: [0.55, 0.35, 0.28, 1] }); A.text(fmt(V.big ? V.big.shown : V.win), 232, my + 3, { align: 'right', color: V.win ? [1, 0.85, 0.3, 1] : led });
    R.light(120, y0 + 63, 46, 190, free ? [0.75, 0.4, 0.4] : [0.62, 0.58, 0.66]);
  }

  function drawHold(L) {
    const H = V.hold, y0 = L.reelY, bet = W().free ? W().free.bet : W().bet;
    A.rect(RX, y0, 228, CH * 3, [0.03, 0.02, 0.015, 0.93]);
    for (let r = 0; r < 3; r++) for (let c = 0; c < 5; c++) {
      const x = cellX(c), y = y0 + r * CH, cell = H.cells[r][c], fresh = H.fresh.some(([a, b]) => a === r && b === c);
      A.frame(x + 1, y + 1, CW - 2, CH - 2, cell ? [0.8, 0.6, 0.25, 1] : [0.25, 0.18, 0.1, 1]);
      if (cell) { A.symbol('obol', x + 5, y + 1, 34, { white: fresh ? 0.4 : 0 }); A.text(cell.label || fmt(M.credits(cell.v10, bet)), x + CW / 2, y + CH - 10, { align: 'center', color: cell.label ? [1, 0.5, 0.4, 1] : COL.white }); R.light(x + 22, y + 18, 12, 36, [0.8, 0.6, 0.25]); }
      else if (H.spinning) A.rect(x + 3, y + 3 + ((G.time * 300 + c * 13 + r * 7) % (CH - 10)), CW - 6, 3, [0.5, 0.35, 0.15, 0.6]);
    }
    A.text(`HOLD & SPIN   RESPINS ${H.respins}`, 120, L.respinY + 3, { align: 'center', color: COL.gold });
  }

  function drawGamble(L) {
    const g = V.gamble, w = W(), y0 = L.reelY, gb = w.gamble;
    A.rect(RX, y0 - 1, 228, CH * 3 + 2, [0.03, 0.02, 0.06, 0.95]);
    A.frame(RX, y0 - 1, 228, CH * 3 + 2, COL.gold);
    const title = g.phase === 'shown' ? (g.won ? 'DOUBLED!' : 'LOST') : gb && gb.rounds ? 'GAMBLE AGAIN?' : 'GAMBLE?';
    A.text(title, 120, y0 + 6, { align: 'center', scale: 2, color: g.phase === 'shown' && !g.won ? COL.blood : COL.gold });
    // the card
    const cx = 120, cy = y0 + 50, flip = g.phase === 'flip', face = g.phase === 'shown' ? g.card : flip ? (Math.floor(g.t * 11) % 2 ? 'red' : 'black') : null;
    A.rect(cx - 15, cy - 21, 30, 42, COL.black); A.rect(cx - 14, cy - 20, 28, 40, face ? [0.93, 0.88, 0.76, 1] : [0.2, 0.3, 0.6, 1]);
    if (face) A.text(face === 'red' ? '♥' : '♦', cx, cy - 10, { align: 'center', scale: 3, color: face === 'red' ? [0.85, 0.2, 0.25, 1] : [0.08, 0.07, 0.12, 1], shadow: false });
    else { for (let i = 0; i < 5; i++) A.rect(cx - 12, cy - 17 + i * 8, 24, 3, [0.3, 0.42, 0.75, 1]); A.text('?', cx, cy - 7, { align: 'center', scale: 2 }); }
    if (g.phase === 'shown') { A.text(g.won ? `+${fmt(g.stake)}` : `-${fmt(g.stake)}`, 120, y0 + 78, { align: 'center', color: g.won ? COL.gold : COL.blood }); return; }
    if (g.phase !== 'ask' || !gb) return;
    const f = F();
    A.text(`Double ${fmt(gb.stake)} to ${fmt(gb.stake * 2)}`, 120, y0 + 76, { align: 'center' });
    A.text(f.lineDmg ? `and hit for ${f.lineDmg} again. 50/50.` : 'Even odds: 50/50.', 120, y0 + 85, { align: 'center', color: COL.dim });
    const can = S.canAfford(w, gb.stake);
    if (G.button('gred', 12, y0 + 96, 68, 26, 'RED', { color: [0.5, 0.12, 0.16, 1], disabled: !can })) doGamble('red');
    if (G.button('gblack', 160, y0 + 96, 68, 26, 'BLACK', { color: [0.08, 0.08, 0.12, 1], disabled: !can })) doGamble('black');
    if (G.button('gcollect', 86, y0 + 96, 68, 26, 'COLLECT', { color: [0.5, 0.36, 0.12, 1] })) { S.collect(w); V.gamble = null; G.sfx('coin'); G.save(); }
  }

  function drawControls(L) {
    const w = W(), run = RUN(), f = F(), cfg = G.cfg(), free = S.inFreeSpins(w), lock = G.busy || free;
    // respins
    if (w.respin && !G.busy && !V.gamble && !V.hold) {
      for (let c = 0; c < M.REELS; c++) { const price = S.respinPriceFor(w, c); if (G.button('rs' + c, cellX(c), L.respinY, CW, 14, '↻' + fmt(price), { disabled: !S.canAfford(w, price), color: [0.16, 0.11, 0.06, 1], textColor: COL.gold })) spin(c); }
    } else if (!V.hold) A.text(free ? 'the enemy is frozen' : V.auto ? `autoplay: ${V.auto} left` : '', 120, L.respinY + 3, { align: 'center', color: COL.dim });
    A.text(V.log[0], 120, L.logY + 1, { align: 'center' }); A.text(V.log[1], 120, L.logY + 10, { align: 'center', color: COL.dim });
    // bet
    const y = L.ctlY, bets = M.BET_LEVELS, bi = bets.indexOf(w.bet);
    if (G.button('bet-', 3, y, 22, 26, '-', { disabled: lock || bi <= 0, scale: 2 })) { S.setBet(w, bets[bi - 1]); G.sfx('click'); G.save(); }
    A.panel(26, y, 44, 26); A.text('BET', 48, y + 4, { align: 'center', color: COL.dim }); A.text(fmt(free ? w.free.bet : w.bet), 48, y + 14, { align: 'center', color: COL.gold });
    if (G.button('bet+', 71, y, 22, 26, '+', { disabled: lock || bi >= bets.length - 1 || !S.canAfford(w, bets[bi + 1]), scale: 2 })) { S.setBet(w, bets[bi + 1]); G.sfx('click'); G.save(); }
    // special
    const S2 = CLASSES[run.cls].special, ready = C.specialReady(run, f), armed = f.berserk || f.double;
    if (G.button('special', 96, y, 70, 26, armed ? 'ARMED' : S2.name, { disabled: G.busy || !ready, color: ready ? [0.36, 0.16, 0.5, 1] : [0.14, 0.11, 0.2, 1], glow: ready ? COL.hex : null, sub: ' ' })) doSpecial();
    G.bar(101, y + 17, 60, 4, V.show.charge / CHARGE_MAX, COL.hex);
    // pocket
    const pk = f.holdBack ? 'HOLDING' : f.release ? 'RELEASE X2' : run.stash ? `HELD ${run.stash.dmg + (run.stash.block ? '+' + run.stash.block : '')}` : 'POCKET';
    if (G.button('pocket', 169, y, 68, 26, pk, { disabled: G.busy, color: f.holdBack || f.release ? [0.14, 0.34, 0.14, 1] : [0.14, 0.11, 0.2, 1], textColor: run.stash || f.holdBack ? COL.leaf : COL.text, sub: run.stash ? (f.release ? 'next spin' : 'tap: release') : (f.holdBack ? 'next row' : 'tap: hold row') })) { C.togglePocket(run, f); G.sfx('select'); G.save(); }
    // lever
    const ly = L.leverY, cost = S.spinCost(w), side = cfg.autoplay || cfg.bonusBuy ? 44 : 0;
    if (cfg.autoplay && G.button('auto', 3, ly, 42, 34, 'AUTO', { color: V.auto ? [0.16, 0.4, 0.16, 1] : undefined, sub: V.auto ? String(V.auto) : 'x' + AUTOPLAY_SPINS, disabled: free })) { V.auto = V.auto ? 0 : AUTOPLAY_SPINS; G.sfx('select'); if (V.auto && !G.busy) { V.auto--; spin(); } }
    if (cfg.bonusBuy && G.button('buy', 195, ly, 42, 34, V.buyArmed ? 'SURE?' : 'BUY', { sub: fmt(S.bonusBuyPrice(w)), disabled: lock || !S.canAfford(w, S.bonusBuyPrice(w)), color: V.buyArmed ? [0.5, 0.36, 0.12, 1] : undefined })) buy();
    const afford = S.canAfford(w, cost);
    const sub = free ? `wins x${M.FREE_MULT}` : f.berserk ? 'berserk: triple damage' : f.double ? 'shadowstep: double damage' : afford ? `-${fmt(cost)} credits` : 'not enough credits';
    if (G.button('spin', 3 + side, ly, 234 - side * 2, 34, free ? 'FREE SPIN' : 'SPIN', { scale: 2, sub, color: free ? [0.5, 0.14, 0.16, 1] : [0.62, 0.42, 0.12, 1], textColor: [1, 0.95, 0.8, 1], subColor: [1, 0.9, 0.7, 1], disabled: G.busy || !!V.gamble || !afford })) spin();
  }

  function draw() {
    if (!live()) return;     // the fight is over and the next screen is fading in
    const L = layout();
    drawStage(L);
    drawReels(L);
    if (V.hold) drawHold(L);
    drawControls(L);
    if (V.gamble && !V.hold) drawGamble(L);
    if (V.big) {
      const y0 = L.reelY, k = Math.min(1, V.big.t * 4);
      A.rect(RX, y0, 228, CH * 3, [0.04, 0.02, 0.06, 0.82]);
      A.text(V.big.tier, 120, y0 + 30 - 4 * Math.abs(Math.sin(V.big.t * 6)), { align: 'center', scale: 3 * k, color: V.big.tier[0] === 'E' ? COL.mana : V.big.tier[0] === 'M' ? [1, 0.5, 0.85, 1] : COL.gold });
      A.text(fmt(V.big.shown), 120, y0 + 70, { align: 'center', scale: 3, color: COL.white });
      R.light(120, y0 + 60, 30, 160, [1.2, 0.9, 0.4]);
    }
    if (V.banner) {
      const b = V.banner, a = b.t < 0.15 ? b.t / 0.15 : b.t > 1.2 ? Math.max(0, (1.5 - b.t) / 0.3) : 1, y = L.stageY + L.stageH * 0.42, s = b.text.length > 12 ? 2 : 3;
      A.rect(0, y - 6, 240, s * 7 + 22, [0, 0, 0, 0.55 * a]);
      A.text(b.text, 120, y, { align: 'center', scale: s, color: rgba(b.color, a) });
      A.text(b.sub, 120, y + s * 7 + 4, { align: 'center', color: rgba(COL.text, a) });
    }
  }

  return { enter, update, draw, spin, doGamble, doSpecial, buy, busy: () => G.busy, shownBalance: () => (V && V.show ? V.show.balance : W().balance) };
}
