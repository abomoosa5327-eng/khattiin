# -*- coding: utf-8 -*-
"""يضع نقط الرقعة على بقع حبر النقط نفسها (لا على جسم الحرف) ويفصل النقط المتراكبة."""
import re, json, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage

S = 4
PAD = 50
FONT = {'naskh': 'src/fonts/ScheherazadeNew-Bold.ttf',
        'ruq': 'src/fonts/ArefRuqaa-Bold.ttf'}
GAP = 2.2          # مسافة الفصل بين النقط المتجاورة


def load(path, name, pat):
    raw = open(path, encoding='utf-8').read()
    return raw, json.loads(re.search(pat % name, raw, re.S).group(1))


def mask(letter, script):
    im = Image.new('L', (200 * S, 200 * S), 0)
    d = ImageDraw.Draw(im)
    f = ImageFont.truetype(FONT[script], int(round(100 * letter['gs'] * S)))
    d.text(((letter['gx'] + PAD) * S, (letter['gy'] + PAD) * S), letter['ch'],
           font=f, anchor='ms', fill=255)
    return np.array(im) > 110


def _snap(pt, m, PADX=PAD):
    dist, near = ndimage.distance_transform_edt(~m, return_indices=True)
    cy = int(round((pt[1] + PADX) * S)); cx = int(round((pt[0] + PADX) * S))
    cy = min(max(cy, 0), m.shape[0] - 1); cx = min(max(cx, 0), m.shape[1] - 1)
    if dist[cy, cx] > 0:
        cy, cx = int(near[0][cy, cx]), int(near[1][cy, cx])
    return round(cx / S - PADX, 2), round(cy / S - PADX, 2)


def place(letter, script, dabs):
    dots = [d[0] for d in dabs if len(d) == 1]
    if not dots:
        return 0
    m = mask(letter, script)
    lab, n = ndimage.label(m, structure=np.ones((3, 3)))
    sizes = ndimage.sum(m, lab, range(1, n + 1))
    body_i = int(np.argmax(sizes)) + 1
    blobs = []
    for i in range(1, n + 1):
        if i == body_i:
            continue
        ys, xs = np.nonzero(lab == i)
        blobs.append({'x0': xs.min(), 'x1': xs.max(), 'y0': ys.min(), 'y1': ys.max(),
                      'cx': xs.mean(), 'cy': ys.mean()})
    changed = 0
    if not blobs:
        # نقط مدموجة في حبر الحرف: تُوضع داخل الحبر نفسه، موزّعة أفقيًا
        body = (lab == body_i)
        ys, xs = np.nonzero(body)
        y0 = ys.min() / S - PAD
        mean_x = sum(p[0] for p in dots) / len(dots)
        r = round(max(1.2, min(3.2, (xs.max() - xs.min()) / S / 12)), 2)
        g = len(dots)
        span = (g - 1) * (2 * r + GAP)
        for i, p in enumerate(dots):
            nx = mean_x - span / 2 + i * (2 * r + GAP) if g > 1 else mean_x
            sx, sy = _snap((nx, y0 + r), m)
            p[0], p[1], p[2] = sx, sy, r
            changed += 1
        return changed
    # توزيع النقط على البقع: كل بقعة تأخذ عددًا من النقط بحسب الترتيب
    blobs.sort(key=lambda b: (b['cy'], b['cx']))
    dots.sort(key=lambda p: (p[1], p[0]))
    per = [[] for _ in blobs]
    if len(blobs) == len(dots):
        for i, p in enumerate(dots):
            per[i].append(p)
    else:
        # نقط أكثر من البقع: وزّع بالتساوي (الأولى تأخذ الباقي)
        k = len(dots) // len(blobs)
        r = len(dots) % len(blobs)
        idx = 0
        for bi in range(len(blobs)):
            take = k + (1 if bi < r else 0)
            per[bi] = dots[idx:idx + take]
            idx += take
    for b, group in zip(blobs, per):
        if not group:
            continue
        bw = (b['x1'] - b['x0']) / S
        bh = (b['y1'] - b['y0']) / S
        r = round(max(1.2, min(bh, bw / max(1, len(group))) / 2), 2)
        cx = b['cx'] / S - PAD
        cy = b['cy'] / S - PAD
        g = len(group)
        for i, p in enumerate(group):
            if g == 1:
                nx, ny = cx, cy
            else:
                span = min(bw - 2 * r, (g - 1) * (2 * r + GAP))
                nx = cx - span / 2 + i * (span / (g - 1))
                ny = cy
            sx, sy = _snap((nx, ny), m)
            p[0], p[1], p[2] = sx, sy, r
            changed += 1
    return changed


def main():
    total = 0
    for path, name, pat in (('src/paths.js', 'PATHS', r'const %s\s*=\s*(\{.*\});'),):
        raw, data = load(path, name, pat)
        letters = json.loads(re.search(r'const LETTERS\s*=\s*(\[.*?\]);',
                                       open('src/letters.js', encoding='utf-8').read(), re.S).group(1))
        by = {l['id']: l for l in letters}
        for script in ('naskh', 'ruq'):
            for lid, forms in data.get(script, {}).items():
                iso = forms.get('iso')
                if not isinstance(iso, dict) or not iso.get('dabs'):
                    continue
                total += place(by[lid], script, iso['dabs'])
        out = raw[:raw.index('const PATHS')] + 'const PATHS = ' + json.dumps(
            data, ensure_ascii=False, separators=(',', ':')) + ';\n'
        open(path, 'w', encoding='utf-8').write(out)
    print('dots placed:', total)


if __name__ == '__main__':
    main()
