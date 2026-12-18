#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""تكبير مسار حروف محددة فوق الحبر: من البداية (ذهبي) إلى النهاية (أخضر)."""
import json, re, sys, math
from PIL import Image, ImageDraw, ImageFont

FONT_FILE = 'src/fonts/ArefRuqaa-Bold.ttf'
NUMF = 'src/fonts/Tajawal-Bold.ttf'
ids = sys.argv[1].split(',')
form = sys.argv[2] if len(sys.argv) > 2 else 'ruq'
out = sys.argv[3] if len(sys.argv) > 3 else '/downloads/zoom.png'
TILE = 520
raw = open('src/letters.js', encoding='utf-8').read()
letters = json.loads(re.search(r'const LETTERS\s*=\s*(\[.*\]);', raw, re.S).group(1))
sel = [L for L in letters if L['id'] in ids]
img = Image.new('RGB', (TILE * len(sel), TILE), 'white')
d = ImageDraw.Draw(img, 'RGBA')
nf = ImageFont.truetype(NUMF, 26)
for i, L in enumerate(sel):
    cx = i * TILE
    d.rectangle([cx, 0, cx + TILE - 1, TILE - 1], outline=(225, 220, 205))
    if form == 'ruq':
        fs, x, y = 100 * L['ruq']['gs'], L['ruq']['gx'], L['ruq']['gy']
        dabs = L['ruq']['dabs']
    else:
        fs, x, y = 100 * L['gs'], L['gx'], L['gy']
        dabs = L['iso']['dabs']
    k = TILE / 100.0
    f = ImageFont.truetype(FONT_FILE, int(fs * k))
    tmp = Image.new('L', (TILE * 2, TILE * 2), 0)
    ImageDraw.Draw(tmp).text((x * k, y * k), L['ch'], font=ImageFont.truetype(FONT_FILE, int(fs * k)), anchor='ms', fill=255)
    mask = tmp.crop((0, 0, TILE, TILE))
    lay = Image.new('RGB', (TILE, TILE), (232, 228, 216))
    lay.paste(Image.new('RGB', (TILE, TILE), 'white'), (0, 0), mask)
    img.paste(lay, (cx, 0))
    d = ImageDraw.Draw(img, 'RGBA')
    for si, st in enumerate(dabs):
        pts = [(cx + p[0] * k, p[1] * k) for p in st]
        n = len(pts)
        for j in range(n - 1):
            t = j / max(1, n - 1)
            col = (int(200 - 90 * t), int(140 + 80 * t), 40, 255)
            d.line([pts[j], pts[j + 1]], fill=col, width=3)
        d.ellipse([pts[0][0] - 7, pts[0][1] - 7, pts[0][0] + 7, pts[0][1] + 7], outline=(180, 120, 20, 255), width=3)
        d.ellipse([pts[-1][0] - 5, pts[-1][1] - 5, pts[-1][0] + 5, pts[-1][1] + 5], fill=(20, 90, 40, 255))
    d.text((cx + 10, 8), '%s %s' % (L['ch'], L['id']), font=nf, fill=(30, 58, 43, 255))
img.save(out)
print('saved', out)
