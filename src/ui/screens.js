// Every screen except the fight: title, hero select, the map, rooms and the end of a run.

import * as S from '../slot/session.js';
import * as M from '../slot/machine.js';
import * as C from '../meta/combat.js';
import * as Run from '../meta/run.js';
import { CLASSES, CHARMS, CHARM_SLOTS, CHARGE_MAX, BOOSTS, ROOMS } from '../meta/data.js';
import { FLOOR, BH, BW } from '../gfx/backdrop.js';
import { frameOf } from './art.js';
import { COL, rgba, fmt } from './core.js';
import { DEMO, VERSION } from '../config.js';

export function createScreens(G, openInfo) {
  const { R, A } = G;
  const P = () => G.profile, RUN = () => G.profile.run;
  const T = { t: 0, sel: null, replace: null, banner: null };       // transient screen state
  const idle = { anim: 'idle', t: 0, dur: 1 };

  // ---- shared chrome ----
  function header(balance) {
    const w = P().wallet, run = RUN();
    A.rect(0, 0, 240, 15, [0.045, 0.035, 0.07, 1]); A.rect(0, 15, 240, 1, [0.3, 0.24, 0.4, 1]);
    A.icon('obol', 2, 2, 11); A.text(fmt(balance ?? w.balance), 15, 4, { color: COL.gold });
    if (run) A.text(`REALM ${run.realm}`, 120, 4, { align: 'center', color: COL.dim });
    if (G.button('snd', 205, 1, 16, 13, P().settings.sound ? '~' : 'x', { color: [0.12, 0.1, 0.18, 1] })) { P().settings.sound = !P().settings.sound; G.audio.muted = !P().settings.sound; G.audio.apply(); G.save(); }
    if (G.button('info', 222, 1, 16, 13, '?', { color: [0.12, 0.1, 0.18, 1] })) openInfo();
  }
  function footer() {
    const w = P().wallet, d = new Date(), el = Math.floor((Date.now() - G.session.start) / 1000), net = (w.won - G.session.won0) - (w.wagered - G.session.wagered0);
    const hh = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
    A.rect(0, R.H - 9, 240, 9, [0.03, 0.025, 0.05, 1]);
    A.text(`${DEMO ? 'DEMO ' : ''}18+`, 2, R.H - 8, { color: [0.5, 0.45, 0.58, 1], shadow: false });
    A.text(`${hh}  PLAYED ${Math.floor(el / 60)}:${String(el % 60).padStart(2, '0')}  NET ${net > 0 ? '+' : ''}${fmt(net)}`, 238, R.H - 8, { align: 'right', color: [0.5, 0.45, 0.58, 1], shadow: false });
  }
  /** The realm's backdrop with the hero standing in it; rooms are staged on this. Returns the y below it. */
  function scene(h = 150, opts = {}) {
    const run = RUN(), bd = G.art.backdrop(run.biome), top = 16, srcY = Math.max(0, BH - h), gy = top + FLOOR - srcY + 14;
    R.ambient = bd.ambient;
    R.sprite(bd.tex, 0, srcY, BW, Math.min(h, BH), 0, top, BW, Math.min(h, BH));
    for (const l of bd.lights) R.light(l.x, l.y - srcY + top, l.z, l.r, l.color.map(v => v * (1 - 0.18 * l.flicker * (0.5 + 0.5 * Math.sin(G.time * 11 + l.x)))));
    if (opts.hero !== false) {
      const sh = G.art.hero(run.cls), f = frameOf(idle), x = opts.heroX ?? 60;
      R.sprite(sh.tex, f * sh.fw, 0, sh.fw, sh.fh, x - sh.footX + 6, gy - 5, sh.fw, 9, { color: [0, 0, 0, 0.42], emit: 1, skew: 8 });
      R.sprite(sh.tex, f * sh.fw, 0, sh.fw, sh.fh, Math.round(x - sh.footX), Math.round(gy - sh.footY), sh.fw, sh.fh);
    }
    if (opts.prop) { A.symbol(opts.prop, opts.propX ?? 150, gy - 36, 34); R.light((opts.propX ?? 150) + 17, gy - 20, 16, 60, bd.lightCol.map(v => v * 0.5)); }
    A.rect(0, top + h, 240, R.H - top - h, [0.055, 0.045, 0.085, 1]);
    A.rect(0, top + h, 240, 1, [0.3, 0.24, 0.4, 1]);
    return top + h + 5;
  }
  function heroStrip(y) {
    const run = RUN();
    A.icon('heart', 4, y - 1, 10); G.bar(16, y + 1, 70, 6, run.hp / run.maxHp, [0.72, 0.16, 0.2, 1]); A.text(`${run.hp}/${run.maxHp}`, 51, y + 1, { align: 'center' });
    A.text('♦' + run.souls, 96, y + 1, { color: COL.mana });
    for (let i = 0; i < CHARM_SLOTS; i++) { const id = run.charms[i], x = 138 + i * 20; A.panel(x, y - 3, 18, 14); if (id) A.icon(CHARMS[id].icon, x + 3, y - 2, 12); }
    return y + 15;
  }
  /** A choice card: icon, title, description. */
  function card(id, x, y, w, h, o) {
    const hit = G.button(id, x, y, w, h, '', { disabled: o.disabled, color: o.selected ? [0.3, 0.22, 0.1, 1] : [0.13, 0.105, 0.19, 1] });
    if (o.icon) A.icon(o.icon, x + 4, y + 4, 18, { color: o.disabled ? [0.5, 0.5, 0.5, 1] : COL.white });
    A.text(o.title, x + 26, y + 5, { color: o.disabled ? COL.dim : o.titleColor || COL.gold });
    A.para(o.desc || '', x + 26, y + 15, w - 30, { color: o.disabled ? [0.45, 0.42, 0.5, 1] : COL.text });
    if (o.price !== undefined) A.text((o.sold ? 'SOLD' : '♦' + o.price), x + w - 4, y + 5, { align: 'right', color: o.sold ? COL.dim : COL.mana });
    return hit;
  }
  const toMap = () => { const run = RUN(); run.room = null; run.screen = 'map'; G.save(); G.go('map'); };
  function takeCharm(id, done) { const run = RUN(); if (Run.takeCharm(run, id)) { G.sfx('buy'); G.save(); done(); } else { T.replace = { id, done }; G.sfx('select'); } }
  function replaceUI(y) {
    const run = RUN(), rp = T.replace;
    A.para(`Your charm slots are full. Choose one to give up for ${CHARMS[rp.id].name}.`, 8, y, 224); y += 24;
    run.charms.forEach((id, i) => { if (card('rp' + i, 6, y + i * 36, 228, 33, { icon: CHARMS[id].icon, title: CHARMS[id].name, desc: CHARMS[id].desc })) { Run.takeCharm(run, rp.id, i); T.replace = null; G.sfx('buy'); G.save(); rp.done(); } });
    if (G.button('rpno', 6, R.H - 50, 228, 28, 'KEEP MY CHARMS')) { T.replace = null; rp.done(); }
  }

  const screens = {};

  // ---- title ----
  screens.title = {
    enter() { G.audio.music('title', 3); T.t = 0; },
    draw() {
      const H = R.H, saved = RUN();
      R.ambient = [0.3, 0.28, 0.42];
      A.rect(0, 0, 240, H, [0.05, 0.04, 0.08, 1], { emit: 0 });
      const flick = 0.8 + 0.2 * Math.sin(G.time * 9) * Math.sin(G.time * 5.3);
      R.light(120, H * 0.3, 40, 200, [1.2 * flick, 0.7 * flick, 0.35 * flick]);
      const cy = H * 0.26;
      ['crown', 'eye', 'sword', 'moon', 'skull'].forEach((s, i) => A.symbol(s, 22 + i * 40, cy + Math.sin(G.time * 1.6 + i) * 3, 34));
      A.glow(120, cy + 17, 90, [0.25, 0.1, 0.06, 1]);
      A.text('ONE-ARMED', 120, H * 0.42 + 6, { align: 'center', scale: 3, color: COL.gold, shadow: [0.35, 0.18, 0.04, 1] });
      A.text('HERO', 120, H * 0.42 + 34, { align: 'center', scale: 5, color: [0.93, 0.88, 0.76, 1], shadow: [0.4, 0.1, 0.12, 1] });
      A.text('A DUNGEON ON FIVE REELS', 120, H * 0.42 + 76, { align: 'center', color: COL.dim });
      let y = H * 0.66;
      if (saved) { if (G.button('cont', 40, y, 160, 30, 'CONTINUE', { scale: 2, color: [0.62, 0.42, 0.12, 1], sub: `realm ${saved.realm}, ${CLASSES[saved.cls].name}` })) { G.sfx('select'); G.go(saved.screen); } y += 36; }
      if (G.button('new', 40, y, 160, saved ? 24 : 30, saved ? 'NEW RUN' : 'ENTER', { scale: saved ? 1 : 2, color: saved ? undefined : [0.62, 0.42, 0.12, 1] })) { G.sfx('select'); G.go('class'); }
      y += saved ? 30 : 36;
      if (G.button('how', 40, y, 160, 24, 'RULES AND PAYTABLE')) openInfo();
      A.text(`RTP ${(M.PAR.rtp * 100).toFixed(1)}%   BEST: REALM ${P().best.realm}`, 120, H - 34, { align: 'center', color: COL.dim });
      A.text(`${DEMO ? 'DEMO PLAY, NO REAL MONEY.  ' : ''}18+  V${VERSION}`, 120, H - 22, { align: 'center', color: [0.45, 0.4, 0.52, 1] });
      header(); footer();
    },
  };

  // ---- hero select ----
  screens.class = {
    enter() { T.sel = 'knight'; },
    draw() {
      const H = R.H;
      R.ambient = [0.34, 0.32, 0.46];
      A.rect(0, 0, 240, H, [0.07, 0.06, 0.1, 1], { emit: 0 });
      A.text('CHOOSE YOUR HERO', 120, 24, { align: 'center', scale: 2, color: COL.gold });
      const keys = Object.keys(CLASSES), gy = 150;
      keys.forEach((k, i) => {
        const x = 40 + i * 80, sel = T.sel === k, sh = G.art.hero(k), f = frameOf({ anim: 'idle', t: G.time + i * 0.4 });
        A.rect(x - 34, 50, 68, 110, sel ? [0.2, 0.15, 0.08, 1] : [0.1, 0.085, 0.14, 1], { emit: 0 });
        A.frame(x - 34, 50, 68, 110, sel ? COL.gold : [0.25, 0.2, 0.34, 1]);
        if (sel) R.light(x, 90, 30, 80, [1.3, 0.9, 0.5]);
        R.sprite(sh.tex, f * sh.fw, 0, sh.fw, sh.fh, x - sh.footX, gy - sh.footY, sh.fw, sh.fh, sel ? {} : { color: [0.55, 0.55, 0.6, 1] });
        A.text(CLASSES[k].name, x, 54, { align: 'center', color: sel ? COL.gold : COL.dim });
        if (G.zone(x - 34, 50, 68, 110)) { T.sel = k; G.sfx('select'); }
      });
      const Cc = CLASSES[T.sel]; let y = 170;
      A.text(`${Cc.name}, ${Cc.title}`, 120, y, { align: 'center', color: COL.gold }); y += 14;
      A.text(`HEALTH ${Cc.hp}`, 120, y, { align: 'center', color: COL.blood }); y += 14;
      y += A.para(Cc.passive, 12, y, 216, { align: 'center' }) + 6;
      A.text(Cc.special.name, 120, y, { align: 'center', color: COL.hex }); y += 11;
      A.para(Cc.special.desc, 12, y, 216, { align: 'center', color: COL.dim });
      if (G.button('go', 40, H - 78, 160, 32, 'DESCEND', { scale: 2, color: [0.62, 0.42, 0.12, 1] })) { G.sfx('special'); P().run = Run.newRun(T.sel); P().over = null; T.banner = { t: 0 }; G.save(); G.go('map'); }
      if (G.button('back', 40, H - 40, 160, 22, 'BACK')) G.go('title');
      footer();
    },
  };

  // ---- map ----
  screens.map = {
    enter() { const run = RUN(); G.audio.music('map', run.biome.seed % 997); T.t = 0; if (!run.pos) T.banner = { t: 0 }; },
    draw() {
      const run = RUN(), H = R.H, m = run.map, reach = Run.reachable(run), bd = G.art.backdrop(run.biome);
      R.ambient = [bd.ambient[0] * 0.55, bd.ambient[1] * 0.55, bd.ambient[2] * 0.55];
      R.sprite(bd.tex, 0, 0, BW, BH, 0, 16, 240, H - 16, { color: [0.5, 0.5, 0.55, 1] });
      A.rect(0, 16, 240, H - 16, [0.03, 0.02, 0.05, 0.55]);
      const top = 82, bottom = H - 62, rowH = (bottom - top) / Run.MAP_ROWS;
      const pos = n => [n.k === 'boss' ? 120 : 44 + n.c * 76 + n.jx * 30, bottom - n.r * rowH + n.jy];
      for (const [a, b] of m.edges) {
        const [x0, y0] = pos(m.nodes[a]), [x1, y1] = pos(m.nodes[b]);
        const lit = (a === run.pos && reach.includes(b)) || (run.visited.includes(a) && run.visited.includes(b));
        const n = Math.floor(Math.hypot(x1 - x0, y1 - y0) / 7);
        for (let i = 1; i < n; i++) A.rect(x0 + (x1 - x0) * i / n - 1, y0 + (y1 - y0) * i / n - 1, 2, 2, lit ? COL.gold : [0.34, 0.28, 0.44, 1]);
      }
      for (const n of Object.values(m.nodes)) {
        const [x, y] = pos(n), here = n.k === run.pos, can = reach.includes(n.k), done = run.visited.includes(n.k) && !here, boss = n.k === 'boss', r = boss ? 15 : 11;
        const pulse = can ? 1 + 0.12 * Math.sin(G.time * 5) : 1;
        A.rect(x - r - 1, y - r - 1, r * 2 + 2, r * 2 + 2, can ? COL.gold : here ? COL.text : [0.22, 0.18, 0.3, 1]);
        A.rect(x - r, y - r, r * 2, r * 2, done ? [0.06, 0.05, 0.09, 1] : boss ? [0.24, 0.07, 0.09, 1] : [0.12, 0.1, 0.17, 1]);
        A.icon(ROOMS[n.type].icon, x - 9 * pulse, y - 9 * pulse, 18 * pulse, { color: done ? [0.4, 0.4, 0.45, 1] : COL.white });
        if (can) { R.light(x, y, 14, 46, bd.lightCol.map(v => v * 0.8)); if (G.zone(x - r - 4, y - r - 4, r * 2 + 8, r * 2 + 8)) enterNode(n); }
      }
      A.text(run.biome.name, 120, 22, { align: 'center', color: COL.gold });
      const y = heroStrip(36);
      A.text(reach.length ? 'choose your path' : '', 120, H - 22, { align: 'center', color: COL.dim });
      if (T.banner) { T.banner.t += G.dt; const a = Math.min(1, T.banner.t * 2, (3 - T.banner.t) * 2); if (a <= 0) T.banner = null; else { A.rect(0, H * 0.4 - 10, 240, 48, [0, 0, 0, 0.75 * a]); A.text(`REALM ${run.realm}`, 120, H * 0.4 - 2, { align: 'center', color: rgba(COL.dim, a) }); A.text(run.biome.name, 120, H * 0.4 + 12, { align: 'center', scale: run.biome.name.length > 18 ? 1 : 2, color: rgba(COL.gold, a) }); } }
      header(); footer();
    },
  };
  function enterNode(n) {
    const run = RUN();
    run.pos = n.k; run.visited.push(n.k); G.sfx('select');
    if (['fight', 'elite', 'boss'].includes(n.type)) { run.fight = C.startFight(run, n.type); run.screen = 'fight'; }
    else { run.room = Run.makeRoom(run, n.type); run.screen = n.type; }
    G.save(); G.go(run.screen);
  }

  // ---- reward ----
  screens.reward = {
    enter() { G.audio.music('calm', 5); T.replace = null; G.sfx('winSmall'); },
    draw() {
      const run = RUN(), Rm = run.room;
      let y = scene(110);
      header(); y = heroStrip(y + 2) + 2;
      if (T.replace) { replaceUI(y); footer(); return; }
      A.text(Rm.boss ? 'REALM CLEARED' : 'VICTORY', 120, y, { align: 'center', scale: 2, color: COL.gold }); y += 19;
      A.text(`${Rm.enemy} falls. +${Rm.souls} souls`, 120, y, { align: 'center', color: COL.mana }); y += 13;
      A.text(Rm.picks > 0 ? `CHOOSE A CHARM${Rm.picks > 1 ? ` (${Rm.picks} LEFT)` : ''}` : '', 120, y, { align: 'center', color: COL.dim }); y += 11;
      const next = () => { Rm.picks--; if (Rm.picks > 0) { Rm.offer = Run.charmOffer(run, 3, 'reward' + Rm.picks); G.save(); } else leave(); };
      const leave = () => { if (Rm.boss) { Run.enterRealm(run); Run.heal(run, Math.round(run.maxHp * 0.3)); T.banner = { t: 0 }; } toMap(); };
      Rm.offer.forEach((id, i) => { if (card('ch' + i, 6, y + i * 40, 228, 37, { icon: CHARMS[id].icon, title: CHARMS[id].name, desc: CHARMS[id].desc })) takeCharm(id, next); });
      if (G.button('skip', 6, R.H - 44, 228, 26, Rm.offer.length ? 'SKIP (+3 SOULS)' : 'ONWARD')) { if (Rm.offer.length) Run.gainSouls(run, 3); G.sfx('click'); leave(); }
      footer();
    },
  };

  // ---- treasure ----
  screens.chest = {
    enter() { G.audio.music('calm', 6); T.replace = null; },
    draw() {
      const run = RUN(), Rm = run.room, open = Rm.picked !== null;
      let y = scene(110, { prop: 'chest' });
      header(); y = heroStrip(y + 2) + 2;
      if (T.replace) { replaceUI(y); footer(); return; }
      A.text('THE TREASURY', 120, y, { align: 'center', scale: 2, color: COL.gold }); y += 20;
      A.para(open ? 'The other chests sink into the dark.' : 'Three chests. The floor will not hold for long: open one.', 10, y, 220, { align: 'center', color: COL.dim }); y += 24;
      Rm.chests.forEach((ch, i) => {
        const c = ch.kind === 'charm' ? { icon: CHARMS[ch.id].icon, title: CHARMS[ch.id].name, desc: CHARMS[ch.id].desc } : ch.kind === 'souls' ? { icon: 'soul', title: `${ch.v} souls`, desc: 'A jar of captured light.' } : { icon: BOOSTS.find(b => b.id === ch.id).icon, title: BOOSTS.find(b => b.id === ch.id).name, desc: BOOSTS.find(b => b.id === ch.id).desc };
        const hit = card('chest' + i, 6, y + i * 40, 228, 37, open ? { ...c, disabled: Rm.picked !== i, selected: Rm.picked === i } : { icon: 'chest', title: ['Oak chest', 'Iron chest', 'Gilded chest'][i], desc: 'What is inside?' });
        if (hit && !open) { Rm.picked = i; G.sfx('coin'); if (ch.kind === 'souls') Run.gainSouls(run, ch.v); else if (ch.kind === 'boost') Run.applyBoost(run, ch.id); G.save(); if (ch.kind === 'charm') takeCharm(ch.id, () => {}); }
      });
      if (open && G.button('on', 6, R.H - 44, 228, 26, 'ONWARD', { color: [0.62, 0.42, 0.12, 1] })) toMap();
      footer();
    },
  };

  // ---- forge ----
  screens.forge = {
    enter() { G.audio.music('calm', 7); },
    draw() {
      const run = RUN(), Rm = run.room;
      let y = scene(110, { prop: 'anvil' });
      header(); y = heroStrip(y + 2) + 2;
      A.text('THE FORGE', 120, y, { align: 'center', scale: 2, color: COL.gold }); y += 20;
      A.para('The smith improves your attack row. Choose one.', 10, y, 220, { align: 'center', color: COL.dim }); y += 16;
      BOOSTS.forEach((b, i) => { if (card('fg' + i, 6, y + i * 40, 228, 37, { icon: b.icon, title: b.name, desc: `${b.desc} (now +${run.boost[b.id]})`, disabled: !!Rm.done && Rm.done !== b.id, selected: Rm.done === b.id }) && !Rm.done) { Run.applyBoost(run, b.id); Rm.done = b.id; G.sfx('block'); G.burst(167, 110, 20, [1, 0.6, 0.2, 1], { speed: 90, up: 40 }); G.save(); } });
      if (G.button('on', 6, R.H - 44, 228, 26, Rm.done ? 'ONWARD' : 'LEAVE', { color: Rm.done ? [0.62, 0.42, 0.12, 1] : undefined })) toMap();
      footer();
    },
  };

  // ---- campfire ----
  screens.rest = {
    enter() { G.audio.music('calm', 8); },
    draw() {
      const run = RUN(), Rm = run.room, amount = Math.round(run.maxHp * 0.35);
      let y = scene(110, { prop: 'camp' });
      header(); y = heroStrip(y + 2) + 2;
      A.text('A CAMPFIRE', 120, y, { align: 'center', scale: 2, color: COL.gold }); y += 20;
      A.para(Rm.done || 'The dark keeps its distance here. For a while.', 10, y, 220, { align: 'center', color: COL.dim }); y += 24;
      if (!Rm.done) {
        if (card('rest', 6, y, 228, 37, { icon: 'heart', title: 'Rest', desc: `Heal ${amount} health.` })) { const h = Run.heal(run, amount); Rm.done = `You sleep without dreams. +${h} health.`; G.sfx('heal'); G.save(); }
        if (card('train', 6, y + 40, 228, 37, { icon: 'sword', title: 'Train', desc: '+6 maximum health.' })) { run.maxHp += 6; run.hp += 6; Rm.done = 'You drill until your arms shake. +6 maximum health.'; G.sfx('charge'); G.save(); }
      }
      if (G.button('on', 6, R.H - 44, 228, 26, Rm.done ? 'ONWARD' : 'LEAVE', { color: Rm.done ? [0.62, 0.42, 0.12, 1] : undefined })) toMap();
      footer();
    },
  };

  // ---- merchant ----
  screens.shop = {
    enter() { G.audio.music('calm', 9); T.replace = null; },
    draw() {
      const run = RUN(), Rm = run.room;
      let y = scene(84, { prop: 'bag' });
      header(); y = heroStrip(y + 2) + 2;
      if (T.replace) { replaceUI(y); footer(); return; }
      A.text('THE MERCHANT', 120, y, { align: 'center', color: COL.gold }); y += 10;
      A.text(Rm.msg || '"Souls only. Your coin is no good down here."', 120, y, { align: 'center', color: COL.dim }); y += 11;
      const buy = (item, fn) => { if (run.souls < item.price || item.sold) return G.sfx('error'); run.souls -= item.price; item.sold = true; fn(); G.sfx('buy'); G.save(); };
      Rm.charms.forEach((c, i) => { if (card('sc' + i, 6, y + i * 36, 228, 34, { icon: CHARMS[c.id].icon, title: CHARMS[c.id].name, desc: CHARMS[c.id].desc, price: c.price, sold: c.sold, disabled: c.sold || run.souls < c.price })) { if (run.charms.length >= CHARM_SLOTS) { run.souls -= c.price; c.sold = true; G.save(); takeCharm(c.id, () => {}); } else buy(c, () => { Run.takeCharm(run, c.id); Rm.msg = `${CHARMS[c.id].name} is yours.`; }); } });
      y += Rm.charms.length * 36;
      const b = BOOSTS.find(x => x.id === Rm.boost.id), half = 113;
      if (card('pot', 6, y, half, 34, { icon: 'potion', title: 'Potion', desc: 'Heal 20.', price: Rm.potion.price, sold: Rm.potion.sold, disabled: Rm.potion.sold || run.souls < Rm.potion.price || run.hp >= run.maxHp })) buy(Rm.potion, () => { Run.heal(run, 20); Rm.msg = 'It tastes of iron. +20 health.'; Rm.potion.sold = false; });
      if (card('bst', 6 + half + 2, y, half, 34, { icon: b.icon, title: 'Whetwork', desc: b.desc, price: Rm.boost.price, sold: Rm.boost.sold, disabled: Rm.boost.sold || run.souls < Rm.boost.price })) buy(Rm.boost, () => { Run.applyBoost(run, b.id); Rm.msg = 'Sharper. Meaner.'; });
      if (G.button('on', 6, R.H - 44, 228, 26, 'LEAVE', { color: [0.62, 0.42, 0.12, 1] })) toMap();
      footer();
    },
  };

  // ---- shrine / event ----
  screens.event = {
    enter() { G.audio.music('calm', 10); },
    draw() {
      const run = RUN(), Rm = run.room, E = Run.EVENTS[Rm.id];
      let y = scene(110, { prop: E.icon });
      header(); y = heroStrip(y + 2) + 2;
      A.text(E.title, 120, y, { align: 'center', scale: E.title.length > 16 ? 1 : 2, color: COL.gold }); y += 20;
      y += A.para(Rm.result || E.text, 10, y, 220, { align: 'center', color: Rm.result ? COL.text : COL.dim }) + 8;
      if (Rm.result) { if (G.button('on', 6, R.H - 44, 228, 26, 'ONWARD', { color: [0.62, 0.42, 0.12, 1] })) toMap(); }
      else E.choices.forEach((c, i) => { const lines = A.wrap(c.label, 216); const h = 12 + lines.length * 10; if (G.button('ev' + i, 6, y, 228, h, '', { disabled: c.ok && !c.ok(run), color: i === 0 ? [0.3, 0.2, 0.08, 1] : undefined })) { Rm.result = c.run(run); G.sfx('select'); G.save(); } lines.forEach((l, j) => A.text(l, 120, y + 6 + j * 10, { align: 'center', color: c.ok && !c.ok(run) ? COL.dim : COL.text })); y += h + 4; });
      footer();
    },
  };

  // ---- the end of a run ----
  screens.over = {
    enter() { G.audio.music('title', 4); },
    draw() {
      const H = R.H, o = P().over || { realm: 1, name: '', cls: 'knight', stats: { kills: 0, spins: 0, best: 0, dealt: 0 }, by: '' };
      R.ambient = [0.3, 0.2, 0.24];
      A.rect(0, 0, 240, H, [0.06, 0.035, 0.05, 1], { emit: 0 });
      R.light(120, 110, 30, 160, [0.9, 0.3, 0.3]);
      A.symbol('skull', 103, 60 + Math.sin(G.time * 2) * 3, 34);
      A.text('YOU FELL', 120, 110, { align: 'center', scale: 4, color: COL.blood });
      A.text(`in ${o.name}`, 120, 146, { align: 'center', color: COL.dim });
      A.text(`slain by ${o.by}`, 120, 157, { align: 'center', color: COL.dim });
      const rows = [['REALM REACHED', o.realm], ['ENEMIES SLAIN', o.stats.kills], ['SPINS', o.stats.spins], ['BIGGEST HIT', o.stats.best], ['DAMAGE DEALT', o.stats.dealt], ['BEST EVER', 'REALM ' + P().best.realm]];
      rows.forEach(([k, v], i) => { A.text(k, 50, 182 + i * 13, { color: COL.dim }); A.text(v, 190, 182 + i * 13, { align: 'right', color: COL.gold }); });
      A.para('Your credits are untouched: the dungeon only ever takes your health.', 20, 270, 200, { align: 'center', color: COL.dim });
      if (G.button('again', 40, H - 84, 160, 32, 'DESCEND AGAIN', { color: [0.62, 0.42, 0.12, 1] })) { G.sfx('select'); G.go('class'); }
      if (G.button('title', 40, H - 46, 160, 22, 'TITLE')) G.go('title');
      header(); footer();
    },
  };

  // a room screen may still be asked to draw for a frame or two after its room is gone (during the fade)
  for (const k of ['reward', 'chest', 'forge', 'rest', 'shop', 'event']) { const d = screens[k].draw; screens[k].draw = () => { if (RUN() && RUN().room) d(); }; }
  { const d = screens.map.draw; screens.map.draw = () => { if (RUN()) d(); }; }
  return { screens, header, footer, tick(dt) { idle.t += dt; } };
}
