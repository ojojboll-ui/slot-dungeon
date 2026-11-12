// Writes every generated graphic to sprites/ as PNG sheets (colour and normal map) with a JSON index of the frames.
import { deflateSync, crc32 } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';
import { HEROES, ENEMY_SPECS, ANIMS, buildSheet } from '../src/gfx/characters.js';
import { SYMBOL_ART, ICON_ART } from '../src/gfx/symbols.js';
import { sculpt, makeMats, place } from '../src/gfx/sculpt.js';
import { buildFont, GLYPH_H } from '../src/gfx/font.js';
import { buildBackdrop } from '../src/gfx/backdrop.js';
import { BIOMES } from '../src/meta/data.js';

const out = new URL('../sprites/', import.meta.url);
mkdirSync(out, { recursive: true });

function png(w, h, rgba) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) Buffer.from(rgba.buffer, rgba.byteOffset + y * w * 4, w * 4).copy(raw, y * (w * 4 + 1) + 1);
  const chunk = (type, data) => { const b = Buffer.alloc(12 + data.length); b.writeUInt32BE(data.length, 0); b.write(type, 4, 'ascii'); data.copy(b, 8); b.writeUInt32BE(crc32(b.subarray(4, 8 + data.length)), 8 + data.length); return b; };
  const head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
// In the game the normal map's alpha carries emission. For export, give it the sprite's own alpha and save emission apart.
function save(name, img) {
  const n = new Uint8ClampedArray(img.normal), e = new Uint8ClampedArray(img.w * img.h * 4);
  for (let i = 0; i < img.w * img.h; i++) { const a = img.albedo[i * 4 + 3], em = img.normal[i * 4 + 3]; n[i * 4 + 3] = a; e[i * 4] = e[i * 4 + 1] = e[i * 4 + 2] = a ? em : 0; e[i * 4 + 3] = a; }
  writeFileSync(new URL(name + '.png', out), png(img.w, img.h, img.albedo));
  writeFileSync(new URL(name + '_normal.png', out), png(img.w, img.h, n));
  writeFileSync(new URL(name + '_emission.png', out), png(img.w, img.h, e));
}
function grid(tiles, size, cols) {
  const rows = Math.ceil(tiles.length / cols), w = cols * size, h = rows * size, albedo = new Uint8ClampedArray(w * h * 4), normal = new Uint8ClampedArray(w * h * 4);
  tiles.forEach((t, i) => { const ox = (i % cols) * size, oy = Math.floor(i / cols) * size; for (let y = 0; y < size; y++) { const s = y * size * 4, d = ((oy + y) * w + ox) * 4; albedo.set(t.albedo.subarray(s, s + size * 4), d); normal.set(t.normal.subarray(s, s + size * 4), d); } });
  return { w, h, albedo, normal };
}

const index = { note: 'Character sheets are 4 x 4: one row per animation, four frames per row, facing right.', animations: ANIMS, characters: {}, symbols: {}, icons: {}, backdrops: {}, font: {} };

for (const [group, specs] of [['hero', HEROES], ['enemy', ENEMY_SPECS]]) for (const k in specs) {
  const s = buildSheet(specs[k], { scale: ['lich', 'demon', 'wyrm'].includes(k) ? 1.4 : 1 });
  save(`${group}_${k}`, s);
  index.characters[`${group}_${k}`] = { sheet: [s.w, s.h], frame: [s.w / 4, s.h / 4] };
}

const mats = makeMats(), art = { ...SYMBOL_ART, ...ICON_ART }, names = Object.keys(art);
save('symbols_34', grid(names.map(k => sculpt(34, 34, place(art[k](), 1, 1, 1), mats)), 34, 8));
save('symbols_18', grid(names.map(k => sculpt(18, 18, place(art[k](), 0.5, 1, 1), mats)), 18, 8));
names.forEach((k, i) => { (k in SYMBOL_ART ? index.symbols : index.icons)[k] = { col: i % 8, row: Math.floor(i / 8) }; });

const font = buildFont();
save('font', font);
for (const ch in font.glyphs) index.font[ch] = { x: font.glyphs[ch].x, y: 1, w: font.glyphs[ch].w, h: GLYPH_H };

// Backdrops are generated per realm; these are three examples of each biome.
for (const id in BIOMES) for (let v = 0; v < 3; v++) {
  const b = buildBackdrop({ id, seed: 1000 + v * 7919 + id.length * 131, hue: [0, -20, 20][v], sat: [0, -0.12, 0.12][v], light: v, fog: [0.3, 0.6, 0.9][v] });
  save(`backdrop_${id}_${v + 1}`, b.img);
  index.backdrops[`backdrop_${id}_${v + 1}`] = { size: [b.img.w, b.img.h] };
}
writeFileSync(new URL('index.json', out), JSON.stringify(index, null, 1));
console.log('wrote sprites/');
