# Builds 4x4 animation sheets (rows: idle, attack, block, damage) for every class and enemy from the game's own 16x16 sprites.
# Usage: python3 make_templates.py <index.html> <output folder>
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

def shield(cell, x, fill, rim, emblem=None):
    pts = [(xx, y) for xx in range(x, x + 6) for y in range(15, 24) if not (y > 21 and (xx == x or xx == x + 5))]
    dots(cell, pts, fill); dots(cell, [(x, y) for y in range(15, 22)] + [(xx, 15) for xx in range(x, x + 6)], rim)
    if emblem: dots(cell, [(x + 2, y) for y in range(16, 23)] + [(x + 3, y) for y in range(16, 23)] + [(xx, 18) for xx in range(x + 1, x + 5)], emblem)

def slash(cell, f, c1, c2, big=False):
    if f in (1, 2):
        r = (11 if big else 9) if f == 1 else (9 if big else 7)
        dots(cell, arc(20, 21, r, -70, 60), c1); dots(cell, arc(20, 21, r - 1, -60, 50), c2)

def bolt(cell, f, big=False):
    if f >= 1:
        x, n = 22 + (f - 1) * 3, (4 if big else 3)
        dots(cell, [(x + a, 17 + b) for a in range(n) for b in range(n)], 'o'); dots(cell, [(x + 1, 18)], 'w')
        dots(cell, [(x - 1 - k, 18) for k in range(4 if big else 3)], 'y')

def streaks(cell, f, c='w'):
    if f in (1, 2):
        for k, y in enumerate((16, 19, 22)):
            dots(cell, [(23 + i + f, y) for i in range(6 - k)], c if k != 1 else 's')

def effects(cls, kind, f, cell):
    if kind == 'attack':
        {'warrior': lambda: slash(cell, f, 'w', 'y'), 'mage': lambda: bolt(cell, f), 'rogue': lambda: streaks(cell, f),
         'goblin': lambda: streaks(cell, f), 'skeleton': lambda: slash(cell, f, 'w', 's'), 'orc': lambda: slash(cell, f, 's', 'd', True),
         'dragon': lambda: bolt(cell, f, True), 'bat': lambda: streaks(cell, f, 'R'),
         'slime': lambda: dots(cell, [(26, 20), (28, 18), (27, 23)] if f in (1, 2) else [], 'l')}[cls]()
    if kind == 'block' and f in (1, 2):
        if cls == 'warrior': shield(cell, 22, 'b', 's', 'Y')
        elif cls in ('skeleton',): shield(cell, 22, 'd', 's')
        elif cls in ('orc', 'goblin'): shield(cell, 22, 'U', 'u')
        elif cls in ('mage',): dots(cell, arc(15, 22, 10, -70, 70), 'a'); dots(cell, arc(15, 22, 11, -55, 55), 'c')
        elif cls in ('bat', 'dragon'): dots(cell, arc(15, 22, 10, -80, 80), 'p'); dots(cell, arc(15, 22, 11, -65, 65), 'P')
        elif cls == 'rogue':
            dots(cell, [(21 + i, 15 + i) for i in range(7)] + [(27 - i, 15 + i) for i in range(7)], 's'); dots(cell, [(24, 18)], 'w')
        elif cls == 'slime': dots(cell, arc(15, 25, 10, -90, 0) + arc(15, 25, 10, 180, 270), 'G')   # hardens into a shell
        if f == 2: dots(cell, [(29, 17), (30, 19), (29, 21), (31, 18)], 'y')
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
ENEMIES = ['slime', 'bat', 'goblin', 'skeleton', 'orc', 'dragon']
for cls in ['warrior', 'mage', 'rogue'] + ENEMIES:
    spr = sprite(SPR[cls])
    sheet = Image.new('RGBA', (CELL * 4, CELL * 4), (0, 0, 0, 0))
    for r, kind in enumerate(ROWS):
        for f, (dx, dy, up, tint) in enumerate(POSES[kind]):
            cell = Image.new('RGBA', (CELL, CELL), (0, 0, 0, 0))
            place(cell, spr, dx, dy, up, tint)
            effects(cls, kind, f, cell)
            if cls in ENEMIES: cell = cell.transpose(Image.FLIP_LEFT_RIGHT)   # enemies face left, towards the hero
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
    d.text((8, 12), f'{cls.upper()}  4x4 grid, 128x128 px per frame, faces {"left" if cls in ENEMIES else "right"}', fill=(240, 182, 72), font=font)
    for r, kind in enumerate(ROWS): d.text((10, 40 + r * 128 + 58), f'{r + 1}. {kind}', fill=(243, 230, 201), font=font)
    for f in range(4): d.text((110 + f * 128 + 56, 26), f'frame {f + 1}', fill=(169, 156, 198), font=font)
    g.save(f'{out}/{cls}_guide.png', optimize=True)
print(sorted(os.listdir(out)))
