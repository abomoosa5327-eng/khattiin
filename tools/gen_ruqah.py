#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""توليد بيانات خط الرقعة: شكل الحرف + مسار القلم، بنفس منهج النسخ."""
import json, re, math, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage
from scipy.spatial import cKDTree
from collections import deque

sys.path.insert(0, 'tools')
import importlib.util
spec = importlib.util.spec_from_file_location('go', 'tools/gen_order.py')
go = importlib.util.module_from_spec(spec)
spec.loader.exec_module(go)

S = 4
FONT = 'src/fonts/ArefRuqaa-Bold.ttf'
LETTERS_JS = 'src/letters.js'


def render(text, fs, x, y):
    im = Image.new('L', (100 * S, 100 * S), 0)
    d = ImageDraw.Draw(im)
    f = ImageFont.truetype(FONT, max(6, int(round(fs * S))))
    d.text((x * S, y * S), text, font=f, anchor='ms', fill=255)
    return np.array(im) > 110


def fit(ch, box_w=92.0, box_h=86.0):
    """يحسب حجم الخط وموضعه ليملأ الصندوق مع جلوس الحرف على السطر."""
    f100 = ImageFont.truetype(FONT, 100)
    bb = ImageDraw.Draw(Image.new('L', (10, 10))).textbbox((0, 0), ch, font=f100, anchor='ms')
    w = (bb[2] - bb[0]); h = (bb[3] - bb[1])
    sc = min(box_w / max(w, 1e-3), box_h / max(h, 1e-3))
    fs = 100 * sc
    f = ImageFont.truetype(FONT, max(6, int(round(fs))))
    bb2 = ImageDraw.Draw(Image.new('L', (10, 10))).textbbox((0, 0), ch, font=f, anchor='ms')
    cx = (bb2[0] + bb2[2]) / 2
    x = 50 - cx
    y = 88 - bb2[3]      # أسفل الحبر على السطر
    return fs, x, y


def merge_marks(dabs):
    """في الرقعة تُرسم النقطتان شرطةً والثلاث ^ في حركة واحدة: نجمع علامات الحرف في ضربة واحدة."""
    if len(dabs) <= 2:
        return dabs
    body, marks = dabs[0], dabs[1:]
    pts = []
    for st in marks:
        pts.extend(st)
    pts.sort(key=lambda p: (-p[0], p[1]))
    chain = []
    for p in pts:
        if chain and math.hypot(p[0] - chain[-1][0], p[1] - chain[-1][1]) < 1.2:
            continue
        chain.append(p)
    return [body, chain]


def main():
    raw = open(LETTERS_JS, encoding='utf-8').read()
    m = re.search(r'const LETTERS\s*=\s*(\[.*\]);', raw, re.S)
    letters = json.loads(m.group(1))
    out = []
    for L in letters:
        ch = L['ch']
        fs, x, y = fit(ch)
        mask = render(ch, fs, x, y)
        mode = go.START_MODE.get(L['id'], 'topright')
        warn = []
        dabs = merge_marks(go.build_strokes(mask, mode, warn, L['id'] in ('kaf',)))
        L['ruq'] = {
            'gs': round(fs / 100, 4), 'gx': round(x, 2), 'gy': round(y, 2),
            'dabs': dabs, 'starts': [[s[0][0], s[0][1]] for s in dabs],
        }
        # الشكل المتصل
        ct = ch + '\u0640' if L['connect'] else '\u0640' + ch
        cfs, cx, cy = fit(ct, 96.0, 80.0)
        cmask = render(ct, cfs, cx, cy)
        cdabs = merge_marks(go.build_strokes(cmask, mode, warn, L['id'] in ('kaf',)))
        L['ruq']['con'] = {'fs': round(cfs, 2), 'x': round(cx, 2), 'y': round(cy, 2),
                           'dabs': cdabs, 'starts': [[s[0][0], s[0][1]] for s in cdabs]}
        out.append((L['id'], len(dabs), len(cdabs), '; '.join(warn)))
    txt = ('/* بيانات الحروف: النسخ (iso/con) والرقعة (ruq) مع مسار القلم بترتيب الضربات */\n'
           'const LETTERS = ' + json.dumps(letters, ensure_ascii=False, indent=0) + ';\n')
    open(LETTERS_JS, 'w', encoding='utf-8').write(txt)
    for r in out:
        print('%-6s iso=%d con=%d %s' % r)


if __name__ == '__main__':
    main()
