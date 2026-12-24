# -*- coding: utf-8 -*-
"""تثبيت مسار القلم على محور حبر الحرف.

المشكلة: نقاط المسار كانت تخرج عن حبر الحرف (قلم يكتب في الهوا حول الحرف).

الطريقة لكل نقطة من نقاط الضربة:
 1. نبحث في نافذة حول النقطة عن البكسل الأعلى قيمة في خريطة المسافة
    (distance transform) — أي البكسل الأبعد عن حدود الحبر، وهو محور الحرف.
 2. ننقل النقطة إليه، ثم ننعّم المسار (متوسط متحرك) ونعيد توزيعه بتباعد ثابت.
 3. نصف قطر القلم يُقرأ من خريطة المسافة نفسها في الموضع الجديد.

لا نغيّر عدد الضربات ولا ترتيبها ولا نقطة بدايتها — التثبيت فقط.
"""
import re, json, math, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage

S = 4
PAD = 50
FONT = {'naskh': 'src/fonts/ScheherazadeNew-Bold.ttf',
        'ruq': 'src/fonts/ArefRuqaa-Bold.ttf'}


def load(path, name, pat):
    raw = open(path, encoding='utf-8').read()
    m = re.search(pat % name, raw, re.S)
    return raw, m, json.loads(m.group(1))


def save(path, raw, m, data, compact):
    body = json.dumps(data, ensure_ascii=False,
                      separators=(',', ':') if compact else None,
                      indent=None if compact else 1)
    open(path, 'w', encoding='utf-8').write(raw[:m.start(1)] + body + raw[m.end(1):])


def render(letter, script):
    im = Image.new('L', (200 * S, 200 * S), 0)
    d = ImageDraw.Draw(im)
    f = ImageFont.truetype(FONT[script], int(round(100 * letter['gs'] * S)))
    d.text(((letter['gx'] + PAD) * S, (letter['gy'] + PAD) * S), letter['ch'],
           font=f, anchor='ms', fill=255)
    return np.array(im) > 110


def smooth(pts, passes=4):
    pts = [list(p) for p in pts]
    for _ in range(passes):
        if len(pts) < 5:
            break
        out = [pts[0]]
        for i in range(1, len(pts) - 1):
            out.append([(pts[i - 1][0] + 2 * pts[i][0] + pts[i + 1][0]) / 4.0,
                        (pts[i - 1][1] + 2 * pts[i][1] + pts[i + 1][1]) / 4.0])
        out.append(pts[-1])
        pts = out
    return pts


def resample(pts, step=2.0):
    if len(pts) < 2:
        return pts
    out = [pts[0]]
    acc = 0.0
    for i in range(1, len(pts)):
        ax, ay = pts[i - 1][:2]
        bx, by = pts[i][:2]
        seg = math.hypot(bx - ax, by - ay)
        if seg == 0:
            continue
        t = 0.0
        while acc + (seg - t) >= step:
            t += step - acc
            out.append([ax + (bx - ax) * t / seg, ay + (by - ay) * t / seg])
            acc = 0.0
        acc += seg - t
    out.append(pts[-1])
    return out


def snap_stroke(stroke, dist, near_idx, radius):
    """ينقل نقاط الضربة إلى محور الحبر: أولًا أقرب بكسل حبر، ثم قمة المسافة."""
    h, w = dist.shape
    R = int(max(radius, 2.0) * S)
    out = []
    for p in stroke:
        cx = int(round((p[0] + PAD) * S))
        cy = int(round((p[1] + PAD) * S))
        cx = min(max(cx, 0), w - 1)
        cy = min(max(cy, 0), h - 1)
        if dist[cy, cx] <= 0:
            cy = int(near_idx[0][cy, cx])
            cx = int(near_idx[1][cy, cx])
        x0, x1 = max(0, cx - R), min(w, cx + R + 1)
        y0, y1 = max(0, cy - R), min(h, cy + R + 1)
        win = dist[y0:y1, x0:x1]
        if win.size and win.max() > 0:
            iy, ix = np.unravel_index(int(np.argmax(win)), win.shape)
            cx, cy = x0 + ix, y0 + iy
        out.append([cx / S - PAD, cy / S - PAD, p[2]])
    return out


def fix_dabs(dabs, dist, near_idx, halfw):
    body = [d for d in dabs if len(d) > 1]
    dots = [d for d in dabs if len(d) == 1]
    new_body = []
    for st in body:
        moved = snap_stroke(st, dist, near_idx, halfw + 2.0)
        moved = smooth(moved, 4)
        moved = resample(moved, 2.0)
        out = []
        for p in moved:
            cx = int(round((p[0] + PAD) * S))
            cy = int(round((p[1] + PAD) * S))
            cx = min(max(cx, 0), dist.shape[1] - 1)
            cy = min(max(cy, 0), dist.shape[0] - 1)
            r = max(1.2, float(dist[cy, cx]) * 1.15)
            out.append([round(p[0], 2), round(p[1], 2), round(r, 2)])
        new_body.append(out)
    return new_body + dots


def main():
    raw, m, letters = load('src/letters.js', 'LETTERS', r'const %s\s*=\s*(\[.*?\]);')
    rawp, mp, paths = load('src/paths.js', 'PATHS', r'const %s\s*=\s*(\{.*\});')
    by = {l['id']: l for l in letters}
    for script in ('naskh', 'ruq'):
        for lid in by:
            letter = by[lid]
            holder = None
            if script in paths and lid in paths[script] and 'iso' in paths[script][lid]:
                holder = paths[script][lid]['iso']
            if holder is None and isinstance(letter.get('iso'), dict) and letter['iso'].get('dabs'):
                holder = letter['iso']
            if holder is None or not holder.get('dabs'):
                continue
            mask = render(letter, script)
            dist, near_idx = ndimage.distance_transform_edt(~mask, return_indices=True)
            dist = dist / S
            widths = [p[2] for d in holder['dabs'] for p in d]
            halfw = float(np.mean(widths)) if widths else 3.0
            holder['dabs'] = fix_dabs(holder['dabs'], dist, near_idx, halfw)
            print(script, lid, 'done')
    save('src/letters.js', raw, m, letters, compact=False)
    save('src/paths.js', rawp, mp, paths, compact=True)


if __name__ == '__main__':
    main()
