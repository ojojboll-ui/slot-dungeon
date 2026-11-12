// Boot and the frame loop.

import { createRenderer } from './gfx/gl.js';
import { buildAssets } from './gfx/assets.js';
import { createAudio } from './audio/engine.js';
import { gameRng } from './rng.js';
import { createContext } from './ui/core.js';
import { createArt } from './ui/art.js';
import { createFight } from './ui/fight.js';
import { createScreens } from './ui/screens.js';
import { createInfo } from './ui/info.js';

function boot() {
  const canvas = document.getElementById('game');
  let R;
  try { R = createRenderer(canvas); } catch (e) { document.getElementById('fail').hidden = false; return; }
  const A = buildAssets(R), audio = createAudio();
  const G = createContext(R, A, audio);
  G.rng = gameRng();
  G.art = createArt(R);
  const applySettings = () => { const s = G.profile.settings; R.fx.crt = s.crt; audio.muted = !s.sound; audio.musicVol = s.music; audio.apply(); G.save(); };
  const info = createInfo(G, applySettings);
  const fight = createFight(G);
  const ui = createScreens(G, () => info.open());
  const screens = { ...ui.screens, fight: { enter: fight.enter, update: fight.update, draw() { fight.draw(); ui.header(fight.shownBalance()); ui.footer(); } } };
  applySettings();
  setTimeout(() => audio.build(), 30);            // synthesize the sound set right after the first frame

  let last = performance.now(), trans = 0, pending = null;
  G.screen = 'title'; screens.title.enter();
  function frame(now) {
    requestAnimationFrame(frame);
    try { step(now); } catch (e) { console.error(e); G.busy = false; }   // one bad frame must never freeze the game
  }
  function step(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    G.dt = dt; G.time += dt;
    R.resize();
    if (G.next && !pending) { pending = G.next; G.next = null; trans = 0.0001; }
    if (pending) {                                // a short channel-change glitch between screens
      trans += dt * 4;
      if (trans >= 0.5 && pending.screen) { G.screen = pending.screen; pending.screen = null; G.particles.length = 0; G.floaters.length = 0; screens[G.screen].enter && screens[G.screen].enter(pending.data); }
      if (trans >= 1) { pending = null; trans = 0; }
    }
    const s = screens[G.screen];
    s.update && s.update(dt);
    ui.tick(dt);
    G.updateFx(dt);
    s.draw();
    G.drawFx();
    const k = trans ? 1 - Math.abs(trans - 0.5) * 2 : 0, motion = !G.profile.settings.reducedMotion;
    R.fx.glitch = k * 0.6; R.fx.fade = 1 - k * 0.85;
    R.fx.shake = motion && G.shake > 0 ? [(Math.random() - 0.5) * 6 * G.shake, (Math.random() - 0.5) * 6 * G.shake] : [0, 0];
    R.frame(G.time);
    G.endFrame();
    if (Date.now() - G.session.lastCheck > G.cfg().realityCheckMin * 60000 && !G.busy && !G.modal) { G.session.lastCheck = Date.now(); info.realityCheck(); }
  }
  requestAnimationFrame(frame);
  window.__game = { G, screens, fight };                 // for automated tests
  document.title = 'One-Armed Hero';
}
boot();
