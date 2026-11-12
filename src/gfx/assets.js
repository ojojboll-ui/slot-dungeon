// Builds the static atlas (font, symbols, icons, glows) and offers the drawing helpers every screen uses.

import { sculpt, makeMats, place } from './sculpt.js';
import { SYMBOL_ART, ICON_ART } from './symbols.js';
import { buildFont, textWidth, wrap, GLYPH_H, SPACE_W } from './font.js';

const AW = 512, AH = 256;

export function buildAssets(R) {
  const albedo = new Uint8ClampedArray(AW * AH * 4), normal = new Uint8ClampedArray(AW * AH * 4);
  for (let i = 0; i < AW * AH; i++) { normal[i * 4] = 128; normal[i * 4 + 1] = 128; normal[i * 4 + 2] = 255; }
  let px = 0, py = 0, rowH = 0;
  const put = img => {
    if (px + img.w > AW) { px = 0; py += rowH + 1; rowH = 0; }
    if (py + img.h > AH) throw new Error('atlas full');
    for (let y = 0; y < img.h; y++) { const s = y * img.w * 4, d = ((py + y) * AW + px) * 4; albedo.set(img.albedo.subarray(s, s + img.w * 4), d); normal.set(img.normal.subarray(s, s + img.w * 4), d); }
    const r = { x: px, y: py, w: img.w, h: img.h };
    px += img.w + 1; rowH = Math.max(rowH, img.h);
    return r;
  };
  const raw = (w, h, fn) => { const a = new Uint8ClampedArray(w * h * 4), n = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const k = (y * w + x) * 4, v = fn(x, y); a[k] = a[k + 1] = a[k + 2] = 255; a[k + 3] = v; n[k] = 128; n[k + 1] = 128; n[k + 2] = 255; n[k + 3] = 255; } return { w, h, albedo: a, normal: n }; };

  const font = buildFont(), fontAt = put(font);
  const white = put(raw(4, 4, () => 255));
  const glow = put(raw(32, 32, (x, y) => { const d = Math.hypot(x - 15.5, y - 15.5) / 16; return Math.round(255 * Math.max(0, 1 - d) ** 2); }));
  const dot = put(raw(5, 5, (x, y) => (Math.hypot(x - 2, y - 2) < 2.4 ? 255 : 0)));
  const mats = makeMats();
  const sym = {}, icon = {};
  for (const k in SYMBOL_ART) { sym[k] = put(sculpt(34, 34, place(SYMBOL_ART[k](), 1, 1, 1), mats)); icon[k] = put(sculpt(18, 18, place(SYMBOL_ART[k](), 0.5, 1, 1), mats)); }
  for (const k in ICON_ART) { icon[k] = put(sculpt(18, 18, place(ICON_ART[k](), 0.5, 1, 1), mats)); sym[k] = put(sculpt(34, 34, place(ICON_ART[k](), 1, 1, 1), mats)); }
  const tex = R.texture({ w: AW, h: AH, albedo, normal });

  const A = { tex, font, sym, icon, white, glow, dot };

  A.rect = (x, y, w, h, color, o = {}) => R.sprite(tex, white.x + 1, white.y + 1, 2, 2, x, y, w, h, { color, emit: o.emit ?? 1, add: o.add });
  A.frame = (x, y, w, h, color, t = 1) => { A.rect(x, y, w, t, color); A.rect(x, y + h - t, w, t, color); A.rect(x, y + t, t, h - 2 * t, color); A.rect(x + w - t, y + t, t, h - 2 * t, color); };
  /** A bevelled panel: the house style for boxes and buttons. */
  A.panel = (x, y, w, h, o = {}) => {
    const bg = o.bg || [0.09, 0.07, 0.13, 0.94], hi = o.hi || [0.36, 0.3, 0.46, 1], lo = o.lo || [0.03, 0.02, 0.05, 1];
    A.rect(x, y, w, h, lo); A.rect(x + 1, y + 1, w - 2, h - 2, bg);
    A.rect(x + 1, y + 1, w - 2, 1, hi); A.rect(x + 1, y + 1, 1, h - 2, hi);
    A.rect(x + 1, y + h - 2, w - 2, 1, [lo[0], lo[1], lo[2], 0.7]); A.rect(x + w - 2, y + 1, 1, h - 2, [lo[0], lo[1], lo[2], 0.7]);
  };
  A.textWidth = (s, scale = 1) => textWidth(font, s, scale);
  A.wrap = (s, maxW, scale = 1) => wrap(font, s, maxW, scale);
  /** Draw text. o: { color, scale, align: 'left'|'center'|'right', shadow: color|false, add } */
  A.text = (str, x, y, o = {}) => {
    const s = o.scale || 1, color = o.color || [0.95, 0.9, 0.79, 1];
    str = String(str).toUpperCase().replace(/−/g, '-');
    if (o.align === 'center') x -= textWidth(font, str, s) / 2; else if (o.align === 'right') x -= textWidth(font, str, s);
    x = Math.round(x); y = Math.round(y);
    const pass = (ox, oy, c) => {
      let cx = x + ox;
      for (const ch of str) { const g = font.glyphs[ch]; if (!g) { cx += (SPACE_W + 1) * s; continue; } R.sprite(tex, fontAt.x + g.x, fontAt.y + 1, g.w, GLYPH_H, cx, y + oy, g.w * s, GLYPH_H * s, { color: c, emit: 1, add: o.add }); cx += (g.w + 1) * s; }
    };
    if (o.shadow !== false) pass(s, s, o.shadow || [0, 0, 0, 0.85]);
    pass(0, 0, color);
    return textWidth(font, str, s);
  };
  /** Paragraph; returns the height used. */
  A.para = (str, x, y, maxW, o = {}) => { const lines = wrap(font, str, maxW, o.scale || 1), lh = (GLYPH_H + 3) * (o.scale || 1); lines.forEach((l, i) => A.text(l, o.align === 'center' ? x + maxW / 2 : x, y + i * lh, o)); return lines.length * lh; };
  A.symbol = (k, x, y, size = 34, o = {}) => { const r = sym[k]; if (r) R.sprite(tex, r.x, r.y, r.w, r.h, x, y, size, size, o); };
  A.icon = (k, x, y, size = 18, o = {}) => { const r = icon[k]; if (r) R.sprite(tex, r.x, r.y, r.w, r.h, x, y, size, size, { emit: 1, ...o }); };
  A.glow = (x, y, radius, color, o = {}) => R.sprite(tex, glow.x, glow.y, 32, 32, x - radius, y - radius, radius * 2, radius * 2, { color, emit: 1, add: o.add !== false });
  A.dot = (x, y, size, color, add = true) => R.sprite(tex, dot.x, dot.y, 5, 5, x - size / 2, y - size / 2, size, size, { color, emit: 1, add });
  return A;
}
