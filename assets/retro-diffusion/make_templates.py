# Builds 4x4 animation sheets (rows: idle, attack, block, damage) for each class from the game's own 16x16 sprites.
import re, sys, os
from PIL import Image, ImageDraw, ImageFont
src = open(sys.argv[1]).read()
out = sys.argv[2]
PAL = dict(re.findall(r"(\w):'(#[0-9a-fA-F]{6})'", src[src.index('const PAL'):src.index('};', src.index('const PAL'))]))
SPR = {}
for name, body in re.findall(r"\n\s+(\w+): \[\n((?:\s+\"[^\"]*\",\n)+)\s+\]", src):
    SPR.setdefault(name, re.findall(r'"([^"]*)"', body))
hexc = lambda h: tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))
OUT = (13, 10, 20, 255)

def sprite(rows):
    N = 18
    g = [[None] * N for _ in range(N)]
    for r, row in enumerate(rows):
        for c, ch in enumerate(row[:16]):
            if ch != '.': g[r + 1][c + 1] = hexc(PAL[ch]) + (255,)
    im = Image.new('RGBA', (N, N), (0, 0, 0, 0)); p = im.load()
    for r in range(N):
        for c in range(N):
            if g[r][c]: p[c, r] = g[r][c]
            elif any(0 <= r + a < N and 0 <= c + b < N and g[r + a][c + b] for a in (-1, 0, 1) for b in (-1, 0, 1)): p[c, r] = OUT
    return im

CELL = 32
def place(cell, spr, dx=0, dy=0, upper=0, tint=None):
    """Draw the 18x18 sprite bottom-centred in a 32x32 cell. upper shifts the top half down (breathing / crouch)."""
    s = spr.copy()
    if tint:
        p = s.load()
        for y in range(18):
            for x in range(18):
                r, g, b, a = p[x, y]
                if a: p[x, y] = tuple(int(v * (1 - tint[3]) + t * tint[3]) for v, t in zip((r, g, b), tint[:3])) + (a,)
    x0, y0 = 7 + dx, CELL - 18 + dy
    if upper:
        cell.alpha_composite(s.crop((0, 9, 18, 18)), (x0, y0 + 9))
        cell.alpha_composite(s.crop((0, 0, 18, 9)), (x0, y0 + upper))
    else:
        cell.alpha_composite(s, (x0, y0))

def dots(cell, pts, color):
    p = cell.load()
    for x, y in pts:
        if 0 <= x < CELL and 0 <= y < CELL: p[x, y] = hexc(PAL[color]) + (255,) if color in PAL else color

def arc(cx, cy, r, a0, a1, n=40):
    import math
    return sorted({(round(cx + r * math.cos(math.radians(a0 + (a1 - a0) * i / n))), round(cy + r * math.sin(math.radians(a0 + (a1 - a0) * i / n)))) for i in range(n + 1)})

def effects(cls, kind, f, cell):
    if kind == 'attack':
        if cls == 'warrior' and f in (1, 2):      # sword slash arc
            r = 9 if f == 1 else 7
            dots(cell, arc(20, 21, r, -70, 60), 'w'); dots(cell, arc(20, 21, r - 1, -60, 50), 'y')
        if cls == 'mage' and f >= 1:              # fire bolt flying out
            x = 22 + (f - 1) * 3
            dots(cell, [(x + a, 17 + b) for a in range(3) for b in range(3)], 'o'); dots(cell, [(x + 1, 18)], 'w')
            dots(cell, [(x - 1 - k, 18) for k in range(3)], 'y')
        if cls == 'rogue' and f in (1, 2):        # dagger streaks
            for k, y in enumerate((16, 19, 22)):
                dots(cell, [(23 + i + f, y) for i in range(6 - k)], 'w' if k != 1 else 's')
    if kind == 'block' and f in (1, 2):
        if cls == 'warrior':                      # raised shield
            pts = [(x, y) for x in range(22, 28) for y in range(15, 24) if not (y > 21 and (x == 22 or x == 27))]
            dots(cell, pts, 'b'); dots(cell, [(24, y) for y in range(16, 23)] + [(25, y) for y in range(16, 23)] + [(x, 18) for x in range(23, 27)], 'Y')
            dots(cell, [(22, y) for y in range(15, 22)] + [(x, 15) for x in range(22, 28)], 's')
        if cls == 'mage':                         # arcane barrier
            dots(cell, arc(15, 22, 10, -70, 70), 'a'); dots(cell, arc(15, 22, 11, -55, 55), 'c')
        if cls == 'rogue':                        # crossed daggers parry
            dots(cell, [(21 + i, 15 + i) for i in range(7)] + [(27 - i, 15 + i) for i in range(7)], 's')
            dots(cell, [(24, 18)], 'w')
        if f == 2: dots(cell, [(29, 17), (30, 19), (29, 21), (31, 18)], 'y')   # impact sparks
    if kind == 'damage' and f == 0:
        dots(cell, [(17, 16), (19, 18), (16, 19), (18, 14), (20, 15)], 'w')

POSES = {  # per row, per frame: dx, dy, upper, tint
    'idle':   [(0, 0, 0, None), (0, 0, 1, None), (0, 1, 1, None), (0, 1, 0, None)],
    'attack': [(-2, 0, 1, None), (3, 0, 0, None), (4, 0, 0, None), (1, 0, 0, None)],
    'block':  [(-1, 0, 1, None), (-1, 1, 2, None), (-2, 1, 2, None), (0, 0, 1, None)],
    'damage': [(-2, 0, 0, (255, 255, 255, 0.85)), (-4, 0, 1, (224, 71, 90, 0.45)), (-3, 1, 1, None), (-1, 0, 0, None)],
}
ROWS = ['idle', 'attack', 'block', 'damage']
os.makedirs(out, exist_ok=True)
for cls in ['warrior', 'mage', 'rogue']:
    spr = sprite(SPR[cls])
    sheet = Image.new('RGBA', (CELL * 4, CELL * 4), (0, 0, 0, 0))
    for r, kind in enumerate(ROWS):
        for f, (dx, dy, up, tint) in enumerate(POSES[kind]):
            cell = Image.new('RGBA', (CELL, CELL), (0, 0, 0, 0))
            if kind in ('block',) or not (kind == 'attack' and cls == 'warrior' and f in (1, 2)):
                pass
            place(cell, spr, dx, dy, up, tint)
            effects(cls, kind, f, cell)
            sheet.alpha_composite(cell, (f * CELL, r * CELL))
    sheet.save(f'{out}/{cls}_sheet_128.png', optimize=True)                     # 1:1, used by the game
    big = sheet.resize((512, 512), Image.NEAREST); big.save(f'{out}/{cls}_sheet_512.png', optimize=True)   # Retro Diffusion input
    for r, kind in enumerate(ROWS):                                              # one strip per animation, 512x128
        big.crop((0, r * 128, 512, r * 128 + 128)).save(f'{out}/{cls}_{kind}_512x128.png', optimize=True)
    # labelled guide for humans (not for the AI)
    g = Image.new('RGBA', (512 + 110, 512 + 40), (30, 23, 46, 255)); d = ImageDraw.Draw(g)
    for i in range(5):
        d.line([(110 + i * 128, 40), (110 + i * 128, 552)], fill=(67, 54, 95), width=1)
        d.line([(110, 40 + i * 128), (622, 40 + i * 128)], fill=(67, 54, 95), width=1)
    g.alpha_composite(big, (110, 40))
    font = ImageFont.load_default()
    d.text((8, 12), f'{cls.upper()}  4x4 grid, 128x128 px per frame', fill=(240, 182, 72), font=font)
    for r, kind in enumerate(ROWS): d.text((10, 40 + r * 128 + 58), f'{r + 1}. {kind}', fill=(243, 230, 201), font=font)
    for f in range(4): d.text((110 + f * 128 + 56, 26), f'frame {f + 1}', fill=(169, 156, 198), font=font)
    g.save(f'{out}/{cls}_guide.png', optimize=True)
print(sorted(os.listdir(out)))
