# -*- coding: utf-8 -*-
"""ورقة معاينة لكل حرف: مسار القلم + النقط + بداية كل ضربة.

يرسم لكل حرف (لكل خط) صورة صغيرة فيها:
 - جسم الحرف بخط خفيف رمادي (للمرجع البصري)
 - مسار القلم بخط أزرق رفيع
 - بداية كل ضربة دائرة خضراء عليها رقم الضربة
 - النقط دوائر حمراء
ويجمعها في ورقة واحدة لكل خط.
"""
import re, json, sys
from PIL import Image, ImageDraw, ImageFont

FONT = {'naskh': 'src/fonts/ScheherazadeNew-Bold.ttf',
        'ruq': 'src/fonts/ArefRuqaa-Bold.ttf'}
CELL = 260
COLS, ROWS = 7, 4
SCALE = 2.0


def load(path, name, pat):
    raw = open(path, encoding='utf-8').read()
    return json.loads(re.search(pat % name, raw, re.S).group(1))


def main():
    L = load('src/letters.js', 'LETTERS', r'const %s\s*=\s*(\[.*?\]);')
    P = load('src/paths.js', 'PATHS', r'const %s\s*=\s*(\{.*\});')
    for script in ('naskh', 'ruq'):
        sheet = Image.new('RGB', (CELL * COLS, CELL * ROWS), 'white')
        for i, letter in enumerate(L):
            lid = letter['id']
            dabs = None
            if script in P and lid in P[script] and 'iso' in P[script][lid]:
                dabs = P[script][lid]['iso'].get('dabs')
            if not dabs and isinstance(letter.get('iso'), dict):
                dabs = letter['iso'].get('dabs')
            if not dabs:
                continue
            cell = Image.new('RGB', (CELL, CELL), 'white')
            d = ImageDraw.Draw(cell)
            try:
                gs = letter.get('gs', 1.0)
                f = ImageFont.truetype(FONT[script], int(round(100 * gs * SCALE)))
                d.text((letter.get('gx', 50) * SCALE, letter.get('gy', 89) * SCALE),
                       letter['ch'], font=f, fill=(225, 225, 225), anchor='ms')
            except Exception:
                pass
            for si, st in enumerate(dabs):
                pts = [(p[0] * SCALE, p[1] * SCALE) for p in st]
                if len(pts) > 1:
                    d.line(pts, fill=(60, 120, 220), width=1)
                    x0, y0 = pts[0]
                    d.ellipse([x0 - 4, y0 - 4, x0 + 4, y0 + 4], fill=(0, 150, 0))
                    d.text((x0 + 5, y0 - 5), str(si + 1), fill=(0, 120, 0))
                else:
                    x0, y0 = pts[0]
                    r = max(2.5, st[0][2] * SCALE)
                    d.ellipse([x0 - r, y0 - r, x0 + r, y0 + r], outline=(210, 30, 30), width=2)
            sheet.paste(cell, ((i % COLS) * CELL, (i // COLS) * CELL))
        out = '/workspace/out/phase1/preview-%s.png' % script
        sheet.save(out)
        print(out, sheet.size)


if __name__ == '__main__':
    main()
