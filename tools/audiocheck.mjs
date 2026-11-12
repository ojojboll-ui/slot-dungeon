// Sanity check of every synthesized sound: length, peak, RMS, DC offset, NaN. (No ears in CI.)
import { SFX, INSTRUMENTS, DRUMS, mtof, SR, makeSong } from '../src/audio/dsp.js';
import { seededRng } from '../src/rng.js';
let bad = 0;
const check = (name, b) => {
  let peak = 0, sq = 0, dc = 0, nan = false;
  for (const v of b) { if (!Number.isFinite(v)) nan = true; peak = Math.max(peak, Math.abs(v)); sq += v * v; dc += v; }
  const rms = Math.sqrt(sq / b.length), ok = !nan && peak > 0.05 && peak <= 6 && Math.abs(dc / b.length) < 0.05;
  if (!ok) bad++;
  console.log(`${ok ? 'ok ' : 'BAD'} ${name.padEnd(16)} ${(b.length / SR).toFixed(2)}s peak ${peak.toFixed(2)} rms ${rms.toFixed(3)}`);
};
const t0 = Date.now();
for (const k in SFX) check('sfx.' + k, SFX[k]());
for (const k in DRUMS) check('drum.' + k, DRUMS[k]());
for (const k in INSTRUMENTS) check('inst.' + k, INSTRUMENTS[k](mtof(48)));
for (const kind of ['title', 'map', 'calm', 'fight', 'boss', 'free']) { const s = makeSong(kind, seededRng(5)); console.log(`song ${kind}: ${s.bpm} bpm, ${s.events.length} events, voices ${[...new Set(s.events.map(e => e[1]))].join(',')}`); }
console.log(`${bad} bad, ${Date.now() - t0} ms`); process.exit(bad ? 1 : 0);
