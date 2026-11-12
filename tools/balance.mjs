// Meta game balance: a simple bot plays runs until it dies. Prints how deep it gets.
//   node tools/balance.mjs [runs]
import { seededRng } from '../src/rng.js';
import * as S from '../src/slot/session.js';
import * as R from '../src/meta/run.js';
import * as C from '../src/meta/combat.js';
import { CHARM_SLOTS, BOOSTS } from '../src/meta/data.js';

const N = Number(process.argv[2] || 300);
const pref = {
  knight: ['whetstone', 'twin', 'guard', 'bloodlust', 'tower', 'tyrant', 'mirror', 'leech', 'hide', 'lastrites'],
  warlock: ['brimstone', 'inferno', 'guard', 'bloodlust', 'tower', 'tyrant', 'rite', 'mirror', 'hide', 'lastrites'],
  rogue: ['volatile', 'conduit', 'guard', 'bloodlust', 'tyrant', 'tower', 'mirror', 'hide', 'lastrites', 'twin'],
};
function playRun(cls, seed) {
  const rng = seededRng(seed), run = R.newRun(cls, seed), w = S.newWallet(1e12);
  const take = offer => { const id = pref[cls].find(c => offer.includes(c)) || offer[0]; if (id && run.charms.length < CHARM_SLOTS) R.takeCharm(run, id); };
  let fights = 0;
  for (;;) {
    const opts = R.reachable(run);
    if (!opts.length) { R.enterRealm(run); R.heal(run, Math.round(run.maxHp * 0.3)); continue; }
    const k = rng.pick(opts), node = run.map.nodes[k]; run.pos = k; run.visited.push(k);
    if (['fight', 'elite', 'boss'].includes(node.type)) {
      const f = C.startFight(run, node.type); fights++;
      for (let n = 0; n < 2000; n++) {
        if (C.specialReady(run, f) && f.enemy.intent.type !== 'guard') { const s = C.useSpecial(run, f); if (s.killed) break; }
        const res = S.playSpin(w, rng), fx = C.resolve(run, f, res);
        if (fx.killed) break;
        if (fx.dead) return { realm: run.realm, fights, node: node.type, kills: run.stats.kills };
      }
      run.stats.kills++;
      const rw = R.fightReward(run, f.enemy);
      for (let i = 0; i < rw.picks; i++) take(R.charmOffer(run, 3, 'reward' + i));
    } else if (node.type === 'rest') { if (run.hp < run.maxHp * 0.7) R.heal(run, Math.round(run.maxHp * 0.35)); else { run.maxHp += 6; run.hp += 6; } }
    else if (node.type === 'forge') R.applyBoost(run, cls === 'warlock' ? 'fire' : cls === 'knight' ? 'sword' : 'shield');
    else if (node.type === 'chest') { const room = R.makeRoom(run, 'chest'), ch = room.chests[0]; if (ch.kind === 'charm') take([ch.id]); else if (ch.kind === 'souls') R.gainSouls(run, ch.v); else R.applyBoost(run, ch.id); }
    else if (node.type === 'shop') { const room = R.makeRoom(run, 'shop'); if (run.hp < run.maxHp * 0.6 && run.souls >= 5) { run.souls -= 5; R.heal(run, 20); } for (const c of room.charms) if (run.souls >= c.price && run.charms.length < CHARM_SLOTS) { run.souls -= c.price; R.takeCharm(run, c.id); } if (run.souls >= 8) { run.souls -= 8; R.applyBoost(run, room.boost.id); } }
    else if (node.type === 'event') { const room = R.makeRoom(run, 'event'), E = R.EVENTS[room.id]; const c = E.choices.find(c => !c.ok || c.ok(run)); c.run(run); }
    if (run.realm > 30) return { realm: run.realm, fights, node: 'cap' };
  }
}
for (const cls of ['knight', 'warlock', 'rogue']) {
  const res = []; for (let i = 0; i < N; i++) res.push(playRun(cls, 1000 + i * 7919));
  const realms = res.map(r => r.realm).sort((a, b) => a - b);
  const dist = {}; realms.forEach(r => { dist[r] = (dist[r] || 0) + 1; });
  const mean = realms.reduce((a, b) => a + b, 0) / N;
  console.log(cls.padEnd(8), 'mean realm', mean.toFixed(2), 'median', realms[N >> 1], '| died in realm:', Object.entries(dist).map(([r, n]) => `${r}:${Math.round(n / N * 100)}%`).join(' '),
    '| fights/run', (res.reduce((a, r) => a + r.fights, 0) / N).toFixed(1));
}
