// Sculpt: a tiny procedural pixel-art renderer.
//
// A sprite is a list of parts (ellipses, capsules, polygons, height fields), each with a material and a depth.
// Parts are rasterised into a height map, then shaded the way a pixel artist would: a small hue-shifted colour ramp
// per material, light from the upper left, ordered dithering, contact shadows where one part overlaps another and
// a dark outline. The same height map gives a normal map, so every sprite can be re-lit at run time.
//
// Pure arithmetic on typed arrays: no canvas, no DOM.

// ---------------------------------------------------------------------------------------------------------------
// Colour
// ---------------------------------------------------------------------------------------------------------------

export function hsl(h, s, l) {
  h = ((h % 360) + 360) % 360; s = Math.max(0, Math.min(1, s)); l = Math.max(0, Math.min(1, l));
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)];
}
const lerpHue = (a, b, t) => a + ((((b - a) % 360) + 540) % 360 - 180) * t;

/** A pixel-art colour ramp, dark to light. Shadows drift towards violet, highlights towards warm yellow. */
export function ramp(h, s, l, n = 5) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const L = l * (0.2 + 1.02 * Math.pow(t, 0.9)) + 0.045 * t * t;
    const S = s * (1.18 - 0.38 * t);
    const H = lerpHue(lerpHue(h, 262, 0.3 * (1 - t) * (1 - t)), 48, 0.16 * t * t);
    out.push(hsl(H, S, L));
  }
  return out;
}
const hex = s => [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16)];

// Base materials: h, s, l (+ flags). `colors` gives an explicit ramp for things that glow.
export const MATERIALS = {
  steel:   { h: 216, s: 0.14, l: 0.54, spec: true },
  iron:    { h: 232, s: 0.12, l: 0.34, spec: true },
  gold:    { h: 42,  s: 0.66, l: 0.5,  spec: true },
  bronze:  { h: 28,  s: 0.5,  l: 0.4,  spec: true },
  bone:    { h: 44,  s: 0.24, l: 0.7 },
  skin:    { h: 20,  s: 0.34, l: 0.56 },
  pale:    { h: 86,  s: 0.14, l: 0.5 },
  red:     { h: 354, s: 0.62, l: 0.36, dith: true },
  purple:  { h: 276, s: 0.38, l: 0.3,  dith: true },
  black:   { h: 256, s: 0.18, l: 0.17, dith: true },
  batwing: { h: 338, s: 0.46, l: 0.42, dith: true },
  dusk:    { h: 168, s: 0.34, l: 0.3,  dith: true },
  grey:    { h: 240, s: 0.07, l: 0.4,  dith: true },
  leather: { h: 22,  s: 0.42, l: 0.3 },
  wood:    { h: 27,  s: 0.38, l: 0.27, grain: 0.1 },
  hair:    { h: 18,  s: 0.5,  l: 0.24 },
  stone:   { h: 236, s: 0.1,  l: 0.34, dith: true, grain: 0.1 },
  moss:    { h: 104, s: 0.34, l: 0.3,  dith: true },
  flesh:   { h: 350, s: 0.4,  l: 0.4 },
  ooze:    { h: 96,  s: 0.46, l: 0.36 },
  glass:   { h: 192, s: 0.28, l: 0.56, spec: true },
  paper:   { h: 40,  s: 0.3,  l: 0.62 },
  blood:   { h: 356, s: 0.78, l: 0.3 },
  flame:   { colors: ['#4a0c14', '#a81f1a', '#ee5a1c', '#ffae34', '#fff0a0'] },
  glowR:   { colors: ['#3c0a12', '#8f1420', '#e02a30', '#ff7a5a', '#ffd9c0'] },
  glowG:   { colors: ['#0c2a14', '#1c6a2a', '#44c444', '#a6f070', '#eaffc0'] },
  glowC:   { colors: ['#0a2038', '#145a8a', '#2cb0d8', '#84e8f4', '#e0ffff'] },
  glowV:   { colors: ['#200c3c', '#5a1c96', '#a044e0', '#d898ff', '#f6e4ff'] },
  moon:    { colors: ['#3a0c18', '#8c1a24', '#d83a30', '#f47a48', '#ffc890'] },
};

/** Build ramps for every material, optionally shifted: { hue, sat, light, only: [names], map: {name: {h,s,l}} }. */
export function makeMats(shift = {}) {
  const out = {};
  for (const k in MATERIALS) {
    let m = MATERIALS[k];
    if (shift.map && shift.map[k]) m = { ...m, ...shift.map[k] };
    if (m.colors) { out[k] = { ...m, ramp: m.colors.map(hex) }; continue; }
    const on = !shift.only || shift.only.includes(k);
    const h = m.h + (on ? shift.hue || 0 : 0), s = m.s * (1 + (on ? shift.sat || 0 : 0)), l = m.l * (1 + (on ? shift.light || 0 : 0));
    out[k] = { ...m, ramp: ramp(h, s, l, m.n || 5) };
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// Parts
// ---------------------------------------------------------------------------------------------------------------

export const ell = (x, y, rx, ry, mat, z, o) => ({ t: 'ell', x, y, rx, ry, a: 0, mat, z, ...o });
export const cap = (x1, y1, x2, y2, r1, r2, mat, z, o) => ({ t: 'cap', x1, y1, x2, y2, r1, r2, mat, z, ...o });
export const poly = (pts, mat, z, o) => ({ t: 'poly', pts, mat, z, ...o });
export const box = (x, y, w, h, mat, z, o) => poly([x, y, x + w, y, x + w, y + h, x, y + h], mat, z, o);
export const field = (x, y, w, h, fn, mat, z, o) => ({ t: 'field', x, y, w, h, fn, mat, z, ...o });

/** Rotate point (x, y) around (cx, cy) by a radians. */
export function rot(x, y, cx, cy, a) { const c = Math.cos(a), s = Math.sin(a), dx = x - cx, dy = y - cy; return [cx + dx * c - dy * s, cy + dx * s + dy * c]; }
/** Rotate every point of a flat [x, y, ...] list. */
export function rotPts(pts, cx, cy, a) { const o = []; for (let i = 0; i < pts.length; i += 2) o.push(...rot(pts[i], pts[i + 1], cx, cy, a)); return o; }

/** Scale and translate parts, so one definition can be rendered at any size. */
export function place(parts, s = 1, ox = 0, oy = 0) {
  const sh = p => {
    const q = { ...p };
    if (p.t === 'ell') { q.x = p.x * s + ox; q.y = p.y * s + oy; q.rx = p.rx * s; q.ry = p.ry * s; }
    else if (p.t === 'cap') { q.x1 = p.x1 * s + ox; q.y1 = p.y1 * s + oy; q.x2 = p.x2 * s + ox; q.y2 = p.y2 * s + oy; q.r1 = p.r1 * s; q.r2 = p.r2 * s; }
    else if (p.t === 'poly') { q.pts = p.pts.map((v, i) => v * s + (i & 1 ? oy : ox)); if (p.bevel) q.bevel = p.bevel * s; }
    else if (p.t === 'field') { q.x = p.x * s + ox; q.y = p.y * s + oy; q.w = p.w * s; q.h = p.h * s; q.fs = (p.fs || 1) * s; }
    if (p.hk !== undefined) q.hk = p.hk * s;
    if (p.cut) q.cut = p.cut.map(sh);
    if (p.clip) q.clip = sh(p.clip);
    return q;
  };
  return parts.map(sh);
}

function bbox(p) {
  switch (p.t) {
    case 'ell': { const r = Math.max(p.rx, p.ry); return [p.x - r, p.y - r, p.x + r, p.y + r]; }
    case 'cap': { const r = Math.max(p.r1, p.r2); return [Math.min(p.x1, p.x2) - r, Math.min(p.y1, p.y2) - r, Math.max(p.x1, p.x2) + r, Math.max(p.y1, p.y2) + r]; }
    case 'poly': { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (let i = 0; i < p.pts.length; i += 2) { a = Math.min(a, p.pts[i]); c = Math.max(c, p.pts[i]); b = Math.min(b, p.pts[i + 1]); d = Math.max(d, p.pts[i + 1]); } return [a, b, c, d]; }
    default: return [p.x, p.y, p.x + p.w, p.y + p.h];
  }
}

// Local height in 0..1 if (x, y) is inside the shape, otherwise -1. Height fields may return an object.
function evalShape(p, x, y) {
  switch (p.t) {
    case 'ell': {
      let dx = x - p.x, dy = y - p.y;
      if (p.a) { const c = Math.cos(-p.a), s = Math.sin(-p.a), t = dx * c - dy * s; dy = dx * s + dy * c; dx = t; }
      const q = (dx / p.rx) ** 2 + (dy / p.ry) ** 2;
      return q >= 1 ? -1 : p.flatTop ? Math.min(1, (1 - q) * 3) : Math.sqrt(1 - q);
    }
    case 'cap': {
      const ax = p.x2 - p.x1, ay = p.y2 - p.y1, len = ax * ax + ay * ay;
      const t = len ? Math.max(0, Math.min(1, ((x - p.x1) * ax + (y - p.y1) * ay) / len)) : 0;
      const r = p.r1 + (p.r2 - p.r1) * t, d = Math.hypot(x - p.x1 - ax * t, y - p.y1 - ay * t);
      return d >= r ? -1 : Math.sqrt(1 - (d / r) ** 2);
    }
    case 'poly': {
      const pts = p.pts, n = pts.length;
      let inside = false, best = 1e9;
      for (let i = 0, j = n - 2; i < n; j = i, i += 2) {
        const xi = pts[i], yi = pts[i + 1], xj = pts[j], yj = pts[j + 1];
        if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
        if (p.bevel) {
          const ex = xj - xi, ey = yj - yi, l2 = ex * ex + ey * ey;
          const t = l2 ? Math.max(0, Math.min(1, ((x - xi) * ex + (y - yi) * ey) / l2)) : 0;
          best = Math.min(best, Math.hypot(x - xi - ex * t, y - yi - ey * t));
        }
      }
      if (!inside) return -1;
      if (!p.bevel) return 1;
      const h = Math.min(1, best / p.bevel);
      return p.round ? Math.sqrt(1 - (1 - h) ** 2) : h;
    }
    case 'field': {
      if (x < p.x || y < p.y || x >= p.x + p.w || y >= p.y + p.h) return -1;
      const s = p.fs || 1;
      return p.fn((x - p.x) / s, (y - p.y) / s, p);
    }
  }
  return -1;
}

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
export const hash2 = (x, y, s = 0) => { let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

const LX = -0.56, LY = -0.66, LZ = 0.5;       // baked light: from the upper left, towards the viewer
const OUTLINE = [10, 8, 16];

/**
 * Render parts to an albedo and a normal map.
 * @returns {{w:number,h:number,albedo:Uint8ClampedArray,normal:Uint8ClampedArray}} RGBA; normal alpha = emission
 */
export function sculpt(W, H, parts, mats, o = {}) {
  const N = W * H;
  const pid = new Int16Array(N).fill(-1), hgt = new Float32Array(N), tone = new Float32Array(N), matOv = new Array(N);
  const order = parts.map((p, i) => [p, i]).sort((a, b) => (a[0].z - b[0].z) || (a[1] - b[1])).map(a => a[0]);
  const ZS = o.zs ?? 2;
  order.forEach((p, i) => {
    const [x0, y0, x1, y1] = bbox(p);
    const ax = Math.max(0, Math.floor(x0)), ay = Math.max(0, Math.floor(y0)), bx = Math.min(W - 1, Math.ceil(x1)), by = Math.min(H - 1, Math.ceil(y1));
    const hk = p.hk ?? 2.5, base = (p.hz ?? p.z) * ZS;
    for (let y = ay; y <= by; y++) for (let x = ax; x <= bx; x++) {
      const cx = x + 0.5, cy = y + 0.5;
      let r = evalShape(p, cx, cy);
      if (r === -1 || r === null) continue;
      if (p.clip && evalShape(p.clip, cx, cy) === -1) continue;
      if (p.cut) { let c = false; for (const k of p.cut) if (evalShape(k, cx, cy) !== -1) { c = true; break; } if (c) continue; }
      const j = y * W + x;
      let hl = r, tn = p.tone || 0; matOv[j] = undefined;
      if (typeof r === 'object') { hl = r.h; tn += r.tone || 0; if (r.mat) matOv[j] = r.mat; }
      pid[j] = i; hgt[j] = base + hl * hk; tone[j] = tn;
    }
  });

  const albedo = new Uint8ClampedArray(N * 4), normal = new Uint8ClampedArray(N * 4);
  const seed = o.seed || 0, G = 2.6, K = o.relief ?? 0.85;
  const at = (x, y, self) => (x < 0 || y < 0 || x >= W || y >= H || pid[y * W + x] < 0 ? self - 2.2 : hgt[y * W + x]);
  const cl = v => Math.max(-G, Math.min(G, v));
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const j = y * W + x, k = j * 4;
    if (pid[j] < 0) {
      // outline: an empty pixel that touches a filled one
      if (o.outline === false) continue;
      let touch = false;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const xx = x + dx, yy = y + dy;
        if (xx >= 0 && yy >= 0 && xx < W && yy < H && pid[yy * W + xx] >= 0 && !order[pid[yy * W + xx]].noOutline) { touch = true; break; }
      }
      if (touch) { albedo[k] = OUTLINE[0]; albedo[k + 1] = OUTLINE[1]; albedo[k + 2] = OUTLINE[2]; albedo[k + 3] = 255; normal[k] = 128; normal[k + 1] = 128; normal[k + 2] = 255; normal[k + 3] = 0; }
      continue;
    }
    const p = order[pid[j]], m = mats[matOv[j] || p.mat], h0 = hgt[j];
    if (!m) throw new Error('sculpt: unknown material ' + (matOv[j] || p.mat));
    const gx = (cl(at(x + 1, y, h0) - h0) - cl(at(x - 1, y, h0) - h0)) / 2, gy = (cl(at(x, y + 1, h0) - h0) - cl(at(x, y - 1, h0) - h0)) / 2;
    let nx = -gx * K, ny = -gy * K, nz = 1;
    const nl = Math.hypot(nx, ny, nz); nx /= nl; ny /= nl; nz /= nl;
    normal[k] = Math.round((nx * 0.5 + 0.5) * 255); normal[k + 1] = Math.round((ny * 0.5 + 0.5) * 255); normal[k + 2] = Math.round((nz * 0.5 + 0.5) * 255);
    normal[k + 3] = Math.round((p.emit || 0) * 255);

    const n = m.ramp.length;
    let idx;
    if (p.flat !== undefined) idx = p.flat + Math.round(tone[j]);
    else {
      let s = (nx * LX + ny * LY + nz * LZ) * 0.5 + 0.5;            // 0..1, about 0.75 for a surface facing the viewer
      s = (s - 0.75) * (p.contrast ?? 1.25) + 0.56;
      // cast shadow: something taller stands between this pixel and the light
      for (let d = 1; d <= 3; d++) { const q = at(x - d, y - d, h0); if (q - h0 > 0.9 * d + 0.7) { s -= 0.22; break; } }
      if (m.grain) s += (hash2(x, y, seed) - 0.5) * m.grain * 2;
      if (m.dith || p.dith) s += (BAYER[(y & 3) * 4 + (x & 3)] / 16 - 0.47) / n * 0.9;
      idx = Math.floor(Math.max(0, Math.min(0.999, (s - 0.16) / 0.72)) * n) + Math.round(tone[j]);
      // contact line: a different, clearly higher part right next to this pixel
      if (!p.noLine) for (const [dx, dy] of [[-1, 0], [0, -1], [1, 0], [0, 1]]) {
        const xx = x + dx, yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
        const q = pid[yy * W + xx];
        if (q >= 0 && q !== pid[j] && hgt[yy * W + xx] - h0 > 1.3 && !order[q].noLine) { idx = Math.min(idx, dx + dy < 0 ? 0 : 1); break; }
      }
    }
    idx = Math.max(0, Math.min(n - 1, idx));
    let c = m.ramp[idx];
    if (m.spec && p.flat === undefined && idx === n - 1 && nx * LX + ny * LY + nz * LZ > 0.86) c = [Math.min(255, c[0] + 40), Math.min(255, c[1] + 40), Math.min(255, c[2] + 44)];
    albedo[k] = c[0]; albedo[k + 1] = c[1]; albedo[k + 2] = c[2]; albedo[k + 3] = 255;
  }
  return { w: W, h: H, albedo, normal };
}

/** Value noise in 0..1, for height fields. */
export function vnoise(x, y, seed = 0) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const a = hash2(xi, yi, seed), b = hash2(xi + 1, yi, seed), c = hash2(xi, yi + 1, seed), d = hash2(xi + 1, yi + 1, seed);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}
export const fbm = (x, y, seed = 0) => vnoise(x, y, seed) * 0.6 + vnoise(x * 2.1, y * 2.1, seed + 7) * 0.28 + vnoise(x * 4.3, y * 4.3, seed + 13) * 0.12;

/** Rotate parts around a point (for tilted props and posed limbs). */
export function rotParts(parts, cx, cy, a) {
  return parts.map(p => {
    const q = { ...p };
    if (p.t === 'ell') { [q.x, q.y] = rot(p.x, p.y, cx, cy, a); q.a = (p.a || 0) + a; }
    else if (p.t === 'cap') { [q.x1, q.y1] = rot(p.x1, p.y1, cx, cy, a); [q.x2, q.y2] = rot(p.x2, p.y2, cx, cy, a); }
    else if (p.t === 'poly') q.pts = rotPts(p.pts, cx, cy, a);
    if (p.cut) q.cut = rotParts(p.cut, cx, cy, a);
    if (p.clip) q.clip = rotParts([p.clip], cx, cy, a)[0];
    return q;
  });
}
/** Scale a flat point list about a centre. */
export const scalePts = (pts, cx, cy, sx, sy = sx) => pts.map((v, i) => (i & 1 ? cy + (v - cy) * sy : cx + (v - cx) * sx));
/** Mirror parts left-right about x = cx. */
export function flipParts(parts, cx) {
  return parts.map(p => {
    const q = { ...p };
    if (p.t === 'ell') { q.x = 2 * cx - p.x; q.a = -(p.a || 0); }
    else if (p.t === 'cap') { q.x1 = 2 * cx - p.x1; q.x2 = 2 * cx - p.x2; }
    else if (p.t === 'poly') q.pts = p.pts.map((v, i) => (i & 1 ? v : 2 * cx - v));
    if (p.cut) q.cut = flipParts(p.cut, cx);
    return q;
  });
}
