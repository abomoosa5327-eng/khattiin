# -*- coding: utf-8 -*-
"""قياس مطابقة مسار القلم لحبر الحرف.

لكل حرف في الخطين (الشكل المفرد): يرسم الحرف بنفس خط الموقع، يحسب خريطة
مسافات إلى أقرب بكسل حبر، ثم يقيس كل نقطة من نقاط الضربات:

  out%   نسبة النقاط التي تبعد عن الحبر أكثر من نصف وحدة (أي خارج الحبر)
  max    أقصى بُعد عن الحبر (بالوحدات)
  mean   متوسط البُعد
  halfw  نصف عرض القلم الوسطي (الحد المقبول: أقصى بُعد ≤ halfw)

يطبع جدولًا، ويعيد رمز خروج 1 لو فيه حرف فاشل.
"""
import re, json, sys, math
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage

S = 4
PAD = 50
FONT = {'naskh': 'src/fonts/ScheherazadeNew-Bold.ttf',
        'ruq': 'src/fonts/ArefRuqaa-Bold.ttf'}
TOL = 0.5      # وحدة: ما دونها يُعدّ داخل الحبر (تنعيم الحافة)


def load(path, name, pat):
    raw = open(path, encoding='utf-8').read()
    return json.loads(re.search(pat % name, raw, re.S).group(1))


def render(letter, script):
    im = Image.new('L', (200 * S, 200 * S), 0)
    d = ImageDraw.Draw(im)
    f = ImageFont.truetype(FONT[script], int(round(100 * letter['gs'] * S)))
    d.text(((letter['gx'] + PAD) * S, (letter['gy'] + PAD) * S), letter['ch'],
           font=f, anchor='ms', fill=255)
    return np.array(im) > 110


def _densify(dab, step=0.2):
    out = []
    for a, b in zip(dab, dab[1:]):
        L = math.dist(a[:2], b[:2])
        n = max(1, int(L / step))
        for k in range(n):
            t = k / n
            out.append([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2]])
    if dab:
        out.append(dab[-1])
    return out


def measure(letter, script, dabs):
    mask = render(letter, script)
    dist = ndimage.distance_transform_edt(~mask) / S   # بالوحدات
    pts = [p for d in dabs for p in (_densify(d) if len(d) > 1 else d)]
    if not pts:
        return None
    ds = np.array([dist[int(round((p[1] + PAD) * S)), int(round((p[0] + PAD) * S))]
                   for p in pts])
    widths = [p[2] for d in dabs for p in d]
    halfw = float(np.mean(widths)) if widths else 1.0
    body = [d for d in dabs if len(d) > 1]
    gaps = []
    for i in range(len(body) - 1):
        a, b = body[i][-1], body[i + 1][0]
        gaps.append(math.hypot(b[0] - a[0], b[1] - a[1]))
    return {
        'gap': max(gaps) if gaps else 0.0,
        'n': len(ds),
        'out': float((ds > TOL).mean() * 100),
        'max': float(ds.max()),
        'mean': float(ds.mean()),
        'halfw': halfw,
    }


def main():
    L = load('src/letters.js', 'LETTERS', r'const %s\s*=\s*(\[.*?\]);')
    P = load('src/paths.js', 'PATHS', r'const %s\s*=\s*(\{.*\});')
    by = {l['id']: l for l in L}
    fails = []
    print('script letter  out%   max   mean  halfw   gap  verdict')
    for script in ('naskh', 'ruq'):
        for l in L:
            lid = l['id']
            dabs = None
            if script in P and lid in P[script] and 'iso' in P[script][lid]:
                dabs = P[script][lid]['iso'].get('dabs')
            if not dabs and isinstance(l.get('iso'), dict):
                dabs = l['iso'].get('dabs')
            if not dabs:
                continue
            m = measure(by[lid], script, dabs)
            if not m:
                continue
            ok = (m['out'] < 0.5) and (m['max'] <= m['halfw'])
            print('%-6s %-6s %6.1f %5.2f %6.2f %5.2f %5.2f  %s' %
                  (script, lid, m['out'], m['max'], m['mean'], m['halfw'], m['gap'],
                   'OK' if ok else 'FAIL'))
            if not ok:
                fails.append((script, lid, round(m['out'], 1), round(m['max'], 2)))
    print('\nFAILS:', len(fails))
    for f in fails:
        print('  ', f)
    return 1 if fails else 0


if __name__ == '__main__':
    sys.exit(main())
