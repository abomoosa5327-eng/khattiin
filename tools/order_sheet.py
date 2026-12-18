#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""ورقة معاينة: شكل الحرف + مسار القلم + أرقام بداية الضربات (منفصل/متصل)."""
import json, re, sys, math
from PIL import Image, ImageDraw, ImageFont

FONT_FILE = 'src/fonts/ScheherazadeNew-Bold.ttf'
NUMF = 'src/fonts/Tajawal-Bold.ttf'
TILE = 300
COLS = 7
raw = open('src/letters.js', encoding='utf-8').read()
letters = json.loads(re.search(r'const LETTERS\s*=\s*(\[.*\]);', raw, re.S).group(1))
form = sys.argv[1] if len(sys.argv) > 1 else 'iso'
out = sys.argv[2] if len(sys.argv) > 2 else '/downloads/order-%s.png' % form
show_num = '--num' in sys.argv

rows = math.ceil(len(letters) / COLS)
img = Image.new('RGB', (COLS * TILE, rows * TILE), 'white')
d = ImageDraw.Draw(img, 'RGBA')
nf = ImageFont.truetype(NUMF, 34)

for i, L in enumerate(letters):
    cx, cy = (i % COLS) * TILE, (i // COLS) * TILE
    d.rectangle([cx, cy, cx + TILE - 1, cy + TILE - 1], outline=(225, 220, 205))
    if form == 'iso':
        text, fs, x, y = L['ch'], 100 * L['gs'], L['gx'], L['gy']
        dabs = L['iso']['dabs']
    else:
        text = L['ch'] + '\u0640' if L['connect'] else '\u0640' + L['ch']
        fs, x, y = L['con']['fs'], L['con']['x'], L['con']['y']
        dabs = L['con']['dabs']
    k = TILE / 100.0
    f = ImageFont.truetype(FONT_FILE, max(6, int(round(fs * k))))
    d.text((cx + x * k, cy + y * k), text, font=f, anchor='ms', fill=(200, 195, 185, 255))
    for si, stroke in enumerate(dabs):
        for j, (px, py, r) in enumerate(stroke):
            X, Y = cx + px * k, cy + py * k
            R = r * k
            col = (15, 122, 74, 90) if j else (15, 122, 74, 150)
            d.ellipse([X - R, Y - R, X + R, Y + R], fill=col)
    if show_num:
        for si, stroke in enumerate(dabs):
            px, py, _ = stroke[0]
            X, Y = cx + px * k, cy + py * k
            d.ellipse([X - 15, Y - 15, X + 15, Y + 15], fill=(196, 154, 82, 255), outline='white', width=3)
            d.text((X, Y), str(si + 1), font=nf, anchor='mm', fill='white')
    d.text((cx + 10, cy + 8), L['id'], font=ImageFont.truetype(NUMF, 26), fill=(120, 115, 105))

img.save(out)
print(out, img.size)
