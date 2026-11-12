import { HEROES, ENEMY_SPECS, buildSheet } from '../src/gfx/characters.js';
export default async function (show, q) {
  const only = q.get('only');
  const all = { ...HEROES, ...ENEMY_SPECS };
  for (const k in all) { if (only && !only.split(',').includes(k)) continue;
    const sh = buildSheet(all[k], { scale: ['lich', 'demon', 'wyrm'].includes(k) ? 1.4 : 1 });
    const cv = document.createElement('canvas'); cv.width = sh.w; cv.height = sh.h; cv.style.width = sh.w * 2 + 'px'; cv.style.display='inline-block'; cv.style.imageRendering = 'pixelated'; cv.style.background = '#3a3348';
    cv.getContext('2d').putImageData(new ImageData(sh.albedo, sh.w, sh.h), 0, 0);
    const d = document.createElement('div'); d.textContent = k; document.getElementById('out').append(d, cv);
  }
}
