#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""ورقة اتجاه المسار: خط ملون من البداية (ذهبي) إلى النهاية (أخضر) فوق الحرف."""
import json, re, sys, math
from PIL import Image, ImageDraw, ImageFont

FONT_FILE = 'src/fonts/ScheherazadeNew-Bold.ttf'
import sys as _s
if 'ruq' in _s.argv: FONT_FILE = 'src/fonts/ArefRuqaa-Bold.ttf'
NUMF = 'src/fonts/Tajawal-Bold.ttf'
TILE = 300
COLS = 7
form = sys.argv[1] if len(sys.argv) > 1 else 'iso'
out = sys.argv[2] if len(sys.argv) > 2 else '/downloads/path-%s.png' % form
raw = open('src/letters.js', encoding='utf-8').read()
letters = json.loads(re.search(r'const LETTERS\s*=\s*(\[.*\]);', raw, re.S).group(1))
rows = math.ceil(len(letters) / COLS)
img = Image.new('RGB', (COLS * TILE, rows * TILE), 'white')
d = ImageDraw.Draw(img, 'RGBA')
nf = ImageFont.truetype(NUMF, 30)
nf2 = ImageFont.truetype(NUMF, 24)

for i, L in enumerate(letters):
    cx, cy = (i % COLS) * TILE, (i // COLS) * TILE
    d.rectangle([cx, cy, cx + TILE - 1, cy + TILE - 1], outline=(225, 220, 205))
    if form == 'iso':
        text, fs, x, y = L['ch'], 100 * L['gs'], L['gx'], L['gy']
        dabs = L['iso']['dabs']
    elif form == 'ruq':
        text, fs, x, y = L['ch'], 100 * L['ruq']['gs'], L['ruq']['gx'], L['ruq']['gy']
        dabs = L['ruq']['dabs']
    else:
        text = L['ch'] + '\u0640' if L['connect'] else '\u0640' + L['ch']
        fs, x, y = L['con']['fs'], L['con']['x'], L['con']['y']
        dabs = L['con']['dabs']
    k = TILE / 100.0
    # الحرف نفسه من بيانات السبورة (لا من شكل الخط) حتى تُرى النقط كما ستُرسم
    for st in dabs:
        for px, py, pr in st:
            rr = max(1.0, pr) * k
            d.ellipse([cx + px * k - rr, cy + py * k - rr, cx + px * k + rr, cy + py * k + rr], fill=(214, 208, 196, 255))
    total = sum(len(s) for s in dabs) or 1
    n = 0
    for si, stroke in enumerate(dabs):
        pts = [(cx + p[0] * k, cy + p[1] * k) for p in stroke]
        for j in range(1, len(pts)):
            t = (n + j) / total
            col = (int(196 + (15 - 196) * t), int(154 + (122 - 154) * t), int(82 + (74 - 82) * t), 255)
            d.line([pts[j - 1], pts[j]], fill=col, width=4 if len(stroke) > 1 else 1)
        if len(pts) > 1:
            d.line(pts, fill=(15, 122, 74, 60), width=1)
        n += len(stroke)
        # رقم بداية الضربة
        sx, sy = pts[0]
        d.ellipse([sx - 13, sy - 13, sx + 13, sy + 13], fill=(196, 154, 82, 255), outline='white', width=2)
        d.text((sx, sy), str(si + 1), font=nf, anchor='mm', fill='white')
    # سهم عند بداية الضربة الأولى
    st = dabs[0]
    if len(st) >= 3:
        a = (cx + st[0][0] * k, cy + st[0][1] * k)
        b = (cx + st[min(6, len(st) - 1)][0] * k, cy + st[min(6, len(st) - 1)][1] * k)
        d.line([a, b], fill=(184, 40, 40, 255), width=3)
    d.text((cx + 8, cy + 6), L['id'], font=nf2, fill=(120, 115, 105))

img.save(out)
print(out, img.size)
