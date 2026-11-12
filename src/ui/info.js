// The information overlay (plain HTML over the game): paytable, rules, RTP, history, settings, responsible play.
// Long legal text has to be easy to read, so this one is not drawn in pixels.

import * as M from '../slot/machine.js';
import { CLASSES, CHARMS, INTENTS, LINE_HIT, LINE_HEAL, ROW, COIN_HIT } from '../meta/data.js';
import { sculpt, makeMats, place } from '../gfx/sculpt.js';
import { SYMBOL_ART } from '../gfx/symbols.js';
import { PROFILES, VERSION, DEMO, DEMO_BALANCE } from '../config.js';

const pct = (x, d = 2) => (x * 100).toFixed(d) + '%';
const fmt = n => Math.round(n).toLocaleString('en-US');
let icons = null;
function symbolIcons() {
  if (icons) return icons;
  icons = {}; const mats = makeMats();
  for (const k in SYMBOL_ART) {
    const img = sculpt(34, 34, place(SYMBOL_ART[k](), 1, 1, 1), mats), cv = document.createElement('canvas');
    cv.width = cv.height = 34; cv.getContext('2d').putImageData(new ImageData(img.albedo, 34, 34), 0, 0);
    icons[k] = cv.toDataURL();
  }
  return icons;
}
const ico = k => `<img class="sym" src="${symbolIcons()[k]}" alt="${M.SYMBOLS[k].name}">`;

export function createInfo(G, onChange) {
  const el = document.getElementById('info'), body = document.getElementById('infoBody');
  const close = () => { el.hidden = true; G.modal = false; };
  document.getElementById('infoClose').onclick = close;

  function render() {
    const w = G.profile.wallet, s = G.profile.settings, bet = w.bet, run = G.profile.run;
    const el2 = Math.floor((Date.now() - G.session.start) / 60000), net = (w.won - G.session.won0) - (w.wagered - G.session.wagered0);
    const lines = M.LINES.map((ln, i) => `<div class="line"><b>${i + 1}</b>${[0, 1, 2].map(r => `<span>${ln.map(x => (x === r ? '■' : '□')).join('')}</span>`).join('')}</div>`).join('');
    body.innerHTML = `
<h2>One-Armed Hero <small>v${VERSION}${DEMO ? ' · demo play' : ''}</small></h2>
<p class="note">${DEMO ? 'This is a demonstration with play credits. No real money can be staked or won.' : ''} For adults only (18+). Gambling can be addictive: play responsibly.</p>

<h3>Your session</h3>
<table><tr><td>Time played</td><td>${el2} min</td></tr><tr><td>Staked</td><td>${fmt(w.wagered - G.session.wagered0)}</td></tr><tr><td>Won</td><td>${fmt(w.won - G.session.won0)}</td></tr><tr><td>Net position</td><td>${net > 0 ? '+' : ''}${fmt(net)}</td></tr><tr><td>Balance</td><td>${fmt(w.balance)}</td></tr></table>

<h3>Paytable <small>at bet ${fmt(bet)}</small></h3>
<table class="pay"><tr><th></th><th>3</th><th>4</th><th>5</th></tr>
${M.PAY_ORDER.map(k => `<tr><td>${ico(k)} ${M.SYMBOLS[k].name}</td>${[3, 4, 5].map(n => `<td>${fmt(M.credits(M.PAY10[k][n], bet))}</td>`).join('')}</tr>`).join('')}</table>
<p>Wins pay for 3, 4 or 5 matching symbols on a payline, from the leftmost reel to the right. Only the highest win per line is paid; wins on different lines are added. All wins are multiples of the total bet shown above.</p>
<p>${ico('eye')} <b>Wild.</b> Appears on reels 2, 3 and 4. Wherever it lands it expands to cover its whole reel and substitutes for every paying symbol.</p>
<p>${ico('moon')} <b>Blood Moon (scatter).</b> 3, 4 or 5 anywhere award ${M.FREE_SPINS[3]}, ${M.FREE_SPINS[4]} or ${M.FREE_SPINS[5]} free spins at the triggering bet. Line wins are multiplied by ${M.FREE_MULT} during free spins. Free spins can be retriggered.</p>
<p>${ico('obol')} <b>Obol: Hold &amp; Spin.</b> ${M.HS_TRIGGER} or more anywhere start Hold &amp; Spin. The obols stay, the other positions respin ${M.HS_RESPINS} times; each new obol stays and resets the count to ${M.HS_RESPINS}. Each obol pays its value: ${M.HS_VALUES10.map(v => (v[2] ? v[2] + ' ' : '') + v[0] / 10 + '×').join(', ')} the bet. Filling all 15 positions adds the GRAND of ${M.HS_GRAND10 / 10}× the bet.</p>
<p>${ico('skull')} <b>Skull.</b> Pays nothing.</p>

<h3>Paylines</h3><div class="lines">${lines}</div>

<h3>Optional features</h3>
<p><b>Respin.</b> After a paid spin without a feature you may respin one reel once; the other four stay. The price shown under each reel is the average return of that respin divided by ${pct(M.PAR.rtp)}, rounded up, so a respin returns at most ${pct(M.PAR.rtp)}.</p>
<p><b>Gamble.</b> After a win without a feature you may stake that win on the colour of a card. Red and black are equally likely; a correct guess pays 2 for 1. Up to ${M.GAMBLE_MAX_ROUNDS} times in a row. RTP 100%.</p>
${G.cfg().bonusBuy ? `<p><b>Bonus buy.</b> ${M.FREE_SPINS[3]} free spins for ${M.BONUS_BUY_X}× the bet. RTP ${pct(M.PAR.bonusBuyRtp)}.</p>` : ''}
${G.cfg().autoplay ? '<p><b>Autoplay.</b> Plays up to 25 spins. It stops on any feature, on a win of 10× the bet or more, when your hero is in danger and when credits run short. Tap AUTO again to stop.</p>' : ''}

<h3>Return to player</h3>
<table><tr><td>Theoretical RTP</td><td><b>${pct(M.PAR.rtp)}</b></td></tr><tr><td>Base game</td><td>${pct(M.PAR.base)}</td></tr><tr><td>Free spins</td><td>${pct(M.PAR.free)}</td></tr><tr><td>Hold &amp; Spin</td><td>${pct(M.PAR.hold)}</td></tr>
<tr><td>Hit frequency</td><td>${pct(M.PAR.hit, 1)}</td></tr><tr><td>Free spins</td><td>1 in ${M.PAR.freeEvery.toFixed(0)} spins</td></tr><tr><td>Hold &amp; Spin</td><td>1 in ${M.PAR.holdEvery.toFixed(0)} spins</td></tr><tr><td>Volatility</td><td>Medium-high</td></tr><tr><td>Maximum win</td><td>${fmt(M.MAX_WIN_X)}× bet per game round</td></tr></table>
<p>The RTP is the long-run average over a very large number of plays. It is the same at every bet. The figures are calculated by evaluating every one of the 24,300,000 reel positions.</p>
<p><b>The dungeon never changes the odds.</b> Heroes, charms, enemies and realms affect only the fight. Credits change only when you stake them and when the reels pay. The outcome of every spin is decided by a random number generator before the reels start to move.</p>
<p>Malfunction voids all pays and plays. If a game is interrupted, its result has already been recorded and is shown when you return.</p>

<h3>The fight</h3>
<p>Your hero has health; the enemy shows what it will do next. Nothing in the fight depends on your bet.</p>
<p><b>Attack row.</b> The middle row always acts, win or not: Blade ${ROW.sword} damage, Hellfire ${ROW.fire} damage (ignores armor), Bulwark ${ROW.shield} block.</p>
<p><b>Every win fights.</b> A winning line of 3 / 4 / 5: Blade and Hellfire hit for ${LINE_HIT[3]} / ${LINE_HIT[4]} / ${LINE_HIT[5]}, Bulwark blocks as much, Flask heals ${LINE_HEAL[3]} / ${LINE_HEAL[4]} / ${LINE_HEAL[5]} and charges your special, Grimoire stuns (the next attack comes a spin later), Crown makes all damage that spin critical (×2). Each obol in Hold &amp; Spin hits for ${COIN_HIT}. During free spins the enemy is frozen.</p>
<p><b>Pocket.</b> Hold the next attack row's strikes back and release them later at double strength. <b>Special.</b> Charges with wins. <b>Gamble.</b> A correct guess repeats the last line hits; a wrong one lets the enemy recover them.</p>
${run ? `<p><b>${CLASSES[run.cls].name}.</b> ${CLASSES[run.cls].passive} ${CLASSES[run.cls].special.name}: ${CLASSES[run.cls].special.desc}</p>
<p><b>Your charms:</b> ${run.charms.length ? run.charms.map(c => `${CHARMS[c].name} (${CHARMS[c].desc})`).join(' ') : 'none yet.'}</p>` : ''}
<p><b>Enemy plans:</b> ${Object.values(INTENTS).map(i => i.name).join(', ')}. Armored enemies take half damage from Blades.</p>

<h3>History <small>last ${w.history.length} rounds</small></h3>
<table class="hist"><tr><th>Time</th><th>Game</th><th>Stake</th><th>Win</th></tr>
${w.history.slice(0, 30).map(h => `<tr><td>${new Date(h.t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</td><td>${h.kind}${h.note ? ' · ' + h.note : ''}</td><td>${fmt(h.cost)}</td><td>${fmt(h.win)}</td></tr>`).join('') || '<tr><td colspan="4">No rounds yet.</td></tr>'}</table>

<h3>Settings</h3>
<div class="set">
<label><input type="checkbox" id="sSound" ${s.sound ? 'checked' : ''}> Sound</label>
<label>Music <input type="range" id="sMusic" min="0" max="100" value="${Math.round(s.music * 100)}"></label>
<label><input type="checkbox" id="sCrt" ${s.crt ? 'checked' : ''}> CRT screen (curve, scanlines, glow)</label>
<label><input type="checkbox" id="sGore" ${s.gore ? 'checked' : ''}> Blood effects</label>
${G.cfg().turbo ? `<label><input type="checkbox" id="sTurbo" ${s.turbo ? 'checked' : ''}> Turbo</label>` : ''}
<label>Rules profile <select id="sProfile">${Object.entries(PROFILES).map(([k, p]) => `<option value="${k}" ${s.profile === k ? 'selected' : ''}>${p.name}</option>`).join('')}</select></label>
<p class="note">The UK profile removes autoplay, turbo and bonus buy and enforces a minimum of 2.5 seconds per spin.</p>
${DEMO ? `<button id="sTopup">Reset demo credits to ${fmt(DEMO_BALANCE)}</button>` : ''}
${run ? '<button id="sAbandon">Abandon this run</button>' : ''}
</div>
<h3>Responsible play</h3>
<p>Set yourself a limit before you play, and stop when you reach it. A reminder of your time and net position appears every ${G.cfg().realityCheckMin} minutes. If gambling stops being fun, stop.</p>`;
    const on = (id, ev, fn) => { const x = document.getElementById(id); if (x) x.addEventListener(ev, fn); };
    on('sSound', 'change', e => { s.sound = e.target.checked; onChange(); });
    on('sMusic', 'input', e => { s.music = e.target.value / 100; onChange(); });
    on('sCrt', 'change', e => { s.crt = e.target.checked; onChange(); });
    on('sGore', 'change', e => { s.gore = e.target.checked; onChange(); });
    on('sTurbo', 'change', e => { s.turbo = e.target.checked; onChange(); });
    on('sProfile', 'change', e => { s.profile = e.target.value; onChange(); render(); });
    on('sTopup', 'click', () => { if (!G.busy) { w.balance = DEMO_BALANCE; onChange(); render(); } });
    on('sAbandon', 'click', e => { if (e.target.dataset.sure) { if (!G.busy) { G.profile.run = null; onChange(); close(); G.go('title'); } } else { e.target.dataset.sure = '1'; e.target.textContent = 'Tap again to abandon the run'; } });
  }
  const check = document.getElementById('check');
  return {
    open() { if (G.busy) return; render(); el.hidden = false; G.modal = true; body.scrollTop = 0; },
    close,
    /** The periodic reminder of time and money spent. */
    realityCheck() {
      const w = G.profile.wallet, min = Math.round((Date.now() - G.session.start) / 60000), net = (w.won - G.session.won0) - (w.wagered - G.session.wagered0);
      document.getElementById('checkText').textContent = `You have been playing for ${min} minutes. Staked ${fmt(w.wagered - G.session.wagered0)}, won ${fmt(w.won - G.session.won0)}: net ${net > 0 ? '+' : ''}${fmt(net)}.`;
      check.hidden = false; G.modal = true;
      document.getElementById('checkGo').onclick = () => { check.hidden = true; G.modal = false; };
      document.getElementById('checkStop').onclick = () => { check.hidden = true; G.modal = false; G.go('title'); };
    },
  };
}
