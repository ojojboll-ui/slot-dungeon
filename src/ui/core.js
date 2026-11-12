// Shared UI machinery: the game context, input, timers, immediate-mode widgets, particles and floating text.

import { DEFAULT_SETTINGS, PROFILES, DEMO_BALANCE, GAME_ID } from '../config.js';
import { newWallet } from '../slot/session.js';

export const COL = {
  ink: [0.07, 0.055, 0.11, 1], text: [0.95, 0.9, 0.79, 1], dim: [0.62, 0.56, 0.7, 1], gold: [0.96, 0.72, 0.3, 1], blood: [0.9, 0.24, 0.28, 1],
  mana: [0.4, 0.74, 1, 1], leaf: [0.56, 0.88, 0.44, 1], hex: [0.76, 0.48, 0.9, 1], white: [1, 1, 1, 1], black: [0, 0, 0, 1],
};
export const rgba = (c, a) => [c[0], c[1], c[2], a];
export const fmt = n => Math.round(n).toLocaleString('en-US');
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const ease = { out: t => 1 - (1 - t) ** 3, back: t => { const c = 1.6; return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2; }, inOut: t => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2) };

const SAVE_KEY = GAME_ID + '-v6';

export function loadProfile() {
  let p = null;
  try { p = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); } catch (e) { /* storage unavailable */ }
  if (!p || !p.wallet) p = { wallet: newWallet(DEMO_BALANCE), run: null, best: { realm: 0, kills: 0 }, settings: { ...DEFAULT_SETTINGS } };
  p.settings = { ...DEFAULT_SETTINGS, ...p.settings };
  return p;
}
export function saveProfile(p) { try { localStorage.setItem(SAVE_KEY, JSON.stringify(p)); } catch (e) { /* storage unavailable */ } }

export function createContext(R, A, audio) {
  const G = {
    R, A, audio, time: 0, dt: 0, profile: loadProfile(), screen: 'title', next: null,
    pointer: { x: -1, y: -1, down: false, pressed: false, released: false, px: -1, py: -1 },
    particles: [], floaters: [], waits: [], shake: 0, flash: 0, fade: 0, hot: null, busy: false,
    session: { start: Date.now(), wagered0: 0, won0: 0, lastCheck: Date.now() },
  };
  G.session.wagered0 = G.profile.wallet.wagered; G.session.won0 = G.profile.wallet.won;
  G.cfg = () => PROFILES[G.profile.settings.profile] || PROFILES.INTL;
  G.speed = () => (G.profile.settings.turbo && G.cfg().turbo ? 2.2 : 1);
  G.save = () => saveProfile(G.profile);
  /** Promise that resolves after ms of game time (scaled by turbo). */
  G.wait = ms => new Promise(res => G.waits.push({ t: ms / 1000 / G.speed(), res }));
  G.sfx = (name, o) => audio.play(name, o);
  G.go = (screen, data) => { G.next = { screen, data }; };

  // ---- widgets ----
  /** A button. Returns true on the frame it is released. o: { sub, color, disabled, icon, scale, hold, glow } */
  G.button = (id, x, y, w, h, label, o = {}) => {
    const p = G.pointer, inside = p.x >= x && p.x < x + w && p.y >= y && p.y < y + h && !G.modal;
    const pressedHere = inside && p.px >= x && p.px < x + w && p.py >= y && p.py < y + h;
    const active = p.down && pressedHere && !o.disabled;
    const base = o.color || [0.2, 0.16, 0.28, 1], dis = o.disabled;
    const bg = dis ? [base[0] * 0.45, base[1] * 0.45, base[2] * 0.45, 0.9] : active ? [base[0] * 0.7, base[1] * 0.7, base[2] * 0.7, 1] : base;
    const yy = y + (active ? 1 : 0);
    A.panel(x, yy, w, h, { bg, hi: dis ? [0.2, 0.18, 0.26, 1] : [Math.min(1, base[0] * 1.8 + 0.1), Math.min(1, base[1] * 1.8 + 0.1), Math.min(1, base[2] * 1.8 + 0.1), 1] });
    if (o.glow && !dis) A.glow(x + w / 2, yy + h / 2, Math.max(w, h) * 0.8, rgba(o.glow, 0.25 + 0.15 * Math.sin(G.time * 6)));
    const tc = dis ? [0.45, 0.42, 0.5, 1] : o.textColor || COL.text, s = o.scale || 1;
    let tx = x + w / 2;
    if (o.icon) { A.icon(o.icon, x + 3, yy + (h - 18) / 2, 18, { color: dis ? [0.5, 0.5, 0.5, 1] : COL.white }); tx += 8; }
    if (label) A.text(label, tx, yy + (o.sub ? h / 2 - 8 * s : (h - 7 * s) / 2), { align: 'center', scale: s, color: tc });
    if (o.sub) A.text(o.sub, tx, yy + h / 2 + 2 + (s > 1 ? 3 : 0), { align: 'center', color: dis ? [0.4, 0.38, 0.44, 1] : o.subColor || COL.dim });
    if (p.released && pressedHere && !dis && !G.modal) { p.released = false; return true; }
    return false;
  };
  /** Invisible tap zone. */
  G.zone = (x, y, w, h) => { const p = G.pointer; if (p.released && !G.modal && p.x >= x && p.x < x + w && p.y >= y && p.y < y + h && p.px >= x && p.px < x + w && p.py >= y && p.py < y + h) { p.released = false; return true; } return false; };
  G.bar = (x, y, w, h, frac, color, back = [0.04, 0.03, 0.06, 1]) => { A.rect(x - 1, y - 1, w + 2, h + 2, COL.black); A.rect(x, y, w, h, back); A.rect(x, y, Math.round(w * clamp(frac, 0, 1)), h, color); A.rect(x, y, Math.round(w * clamp(frac, 0, 1)), 1, rgba(COL.white, 0.25)); };
  /** A line between two points, 1+ px thick. */
  G.line = (x0, y0, x1, y1, color, th = 1, add = false) => { const len = Math.hypot(x1 - x0, y1 - y0); R.sprite(A.tex, A.white.x + 1, A.white.y + 1, 2, 2, (x0 + x1) / 2 - len / 2, (y0 + y1) / 2 - th / 2, len, th, { color, emit: 1, rot: Math.atan2(y1 - y0, x1 - x0), add }); };

  // ---- particles and floating text ----
  G.spawn = (n, fn) => { for (let i = 0; i < n && G.particles.length < 600; i++) G.particles.push({ vx: 0, vy: 0, g: 0, life: 0.6, size: 2, color: COL.white, add: true, drag: 0, ...fn(i) }); };
  G.burst = (x, y, n, color, o = {}) => G.spawn(n, () => { const a = Math.random() * Math.PI * 2, v = (o.speed || 60) * (0.3 + Math.random()); return { x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - (o.up || 0), g: o.g ?? 120, life: (o.life || 0.5) * (0.6 + Math.random() * 0.8), size: o.size || 2, color, add: o.add !== false, drag: o.drag || 1.5 }; });
  G.float = (text, x, y, color = COL.text, o = {}) => G.floaters.push({ text: String(text), x, y, color, t: 0, life: o.life || 1, scale: o.scale || 1, vy: o.vy ?? -22 });
  G.updateFx = dt => {
    for (let i = G.waits.length - 1; i >= 0; i--) { const w = G.waits[i]; w.t -= dt; if (w.t <= 0) { G.waits.splice(i, 1); w.res(); } }
    for (let i = G.particles.length - 1; i >= 0; i--) {
      const p = G.particles[i]; p.life -= dt;
      if (p.life <= 0) { G.particles.splice(i, 1); continue; }
      p.vy += p.g * dt; p.vx *= 1 - p.drag * dt; p.vy *= 1 - p.drag * dt; p.x += p.vx * dt; p.y += p.vy * dt;
    }
    for (let i = G.floaters.length - 1; i >= 0; i--) { const f = G.floaters[i]; f.t += dt; f.y += f.vy * dt * (1 - f.t / f.life); if (f.t >= f.life) G.floaters.splice(i, 1); }
    G.shake = Math.max(0, G.shake - dt * 3); G.flash = Math.max(0, G.flash - dt * 4);
  };
  G.drawFx = () => {
    for (const p of G.particles) { const a = Math.min(1, p.life * 4); A.dot(p.x, p.y, p.size, [p.color[0] * (p.add ? a : 1), p.color[1] * (p.add ? a : 1), p.color[2] * (p.add ? a : 1), p.add ? 1 : a], p.add); }
    for (const f of G.floaters) { const a = Math.min(1, (f.life - f.t) * 4), pop = f.t < 0.12 ? 1 + (0.12 - f.t) * 4 : 1; A.text(f.text, f.x, f.y - 3 * f.scale * pop, { align: 'center', scale: f.scale, color: rgba(f.color, a), shadow: [0, 0, 0, a * 0.9] }); }
    if (G.flash > 0) A.rect(0, 0, R.W, R.H, [G.flash * 0.5, G.flash * 0.5, G.flash * 0.5, 1], { add: true });
  };

  // ---- input ----
  const cv = R.gl.canvas;
  const pos = e => { const [x, y] = R.toVirtual(e.clientX, e.clientY); G.pointer.x = x; G.pointer.y = y; };
  cv.addEventListener('pointerdown', e => { e.preventDefault(); pos(e); G.pointer.down = true; G.pointer.pressed = true; G.pointer.px = G.pointer.x; G.pointer.py = G.pointer.y; audio.unlock(); try { cv.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ } });
  cv.addEventListener('pointermove', e => { if (G.pointer.down || e.pointerType === 'mouse') pos(e); });
  const up = e => { if (!G.pointer.down) return; pos(e); G.pointer.down = false; G.pointer.released = true; };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', () => { G.pointer.down = false; });
  cv.addEventListener('contextmenu', e => e.preventDefault());
  G.endFrame = () => { G.pointer.pressed = false; G.pointer.released = false; if (!G.pointer.down && G.pointer.px >= 0 && !G.pointer.released) { /* keep last press for the release frame only */ } };
  return G;
}
