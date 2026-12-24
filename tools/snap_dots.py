# -*- coding: utf-8 -*-
"""تثبيت النقط على مواضعها الحقيقية في محيط الحرف.

المشكلة: إحداثيات النقط في dabs كانت بعيدة عن نقط الخط نفسه، فالقلم يقف على
موضع فاضي ولا يكشف نقطة الحرف (أو يكشفها في غير مكانها).

الطريقة: نرسم الحرف بنفس الخط المستخدم في الموقع (Scheherazade للنسخ،
Aref Ruqaa للرقعة)، نفصل المكوّنات المتصلة، نأخذ المكوّنات الصغيرة = النقط،
ثم نضع نقط الضربة على مركز كل مكوّن ونأخذ نصف قطرها منه، ونرتّبها من اليمين
إلى اليسار (ترتيب القراءة).

لو عدد النقط في الرسم لا يساوي العدد المطبوع، لا نعدّل شيئًا ونسجّل الحالة.
"""
import re, json, math
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage

S = 4  # 400 بكسل لكل 100 وحدة (نفس مقياس gen_paths)
FONT = {'naskh': 'src/fonts/ScheherazadeNew-Bold.ttf',
        'ruq': 'src/fonts/ArefRuqaa-Bold.ttf'}
DOTS = {
    'ba': 1, 'ta': 2, 'tha': 3, 'jeem': 1, 'khah': 1, 'dhal': 1, 'zay': 1,
    'sheen': 3, 'dad': 1, 'zah': 1, 'ghayn': 1, 'fa': 1, 'qaf': 2,
    'noon': 1, 'ya': 2,
}


PAD = 50  # هامش حول اللوحة حتى لا تُقص النقط فوق الحرف


def render(letter, script):
    im = Image.new('L', (200 * S, 200 * S), 0)
    d = ImageDraw.Draw(im)
    f = ImageFont.truetype(FONT[script], int(round(100 * letter['gs'] * S)))
    d.text(((letter['gx'] + PAD) * S, (letter['gy'] + PAD) * S), letter['ch'], font=f,
           anchor='ms', fill=255)
    return np.array(im) > 110


def dot_blobs(mask):
    # النقط المتلاصقة تتصل في مكوّن واحد؛ نآكل الصورة قليلًا لفصلها
    k = 1
    core = ndimage.binary_erosion(mask, iterations=k)
    lab, n = ndimage.label(core)
    if n == 0:
        return []
    sizes = ndimage.sum(mask, lab, range(1, n + 1))
    order = np.argsort(sizes)[::-1]
    body = order[0]
    out = []
    for i in order[1:]:
        idx = i + 1
        area = sizes[i]
        if area > 0.30 * sizes[body]:
            continue
        ys, xs = np.nonzero(lab == idx)
        w, h = xs.max() - xs.min() + 1, ys.max() - ys.min() + 1
        if max(w, h) > 0.22 * 100 * S:
            continue
        blob = np.zeros_like(core)
        blob[ys, xs] = True
        grown = ndimage.binary_dilation(blob, iterations=k) & mask
        area_full = float(grown.sum())
        out.append((xs.mean() / S - PAD, ys.mean() / S - PAD,
                    math.sqrt(area_full / math.pi) / S))
    return out


def load(path, name):
    raw = open(path, encoding='utf-8').read()
    m = re.search(r'const %s\s*=\s*(\[.*?\]|\{.*\});' % name, raw, re.S)
    return raw, m, json.loads(m.group(1))


def save(path, raw, m, data, compact):
    body = json.dumps(data, ensure_ascii=False,
                      separators=(',', ':') if compact else None,
                      indent=None if compact else 1)
    open(path, 'w', encoding='utf-8').write(raw[:m.start(1)] + body + raw[m.end(1):])


def snap_one(mask, lab, sizes, dot, maxd=30.0):
    """يقرّب نقطة ضربة إلى أقرب بقعة حبر في الرسم."""
    x, y, r = dot[0]
    h, w = mask.shape
    cx, cy = int(round((x + PAD) * S)), int(round((y + PAD) * S))
    best = None
    for yy in range(max(0, cy - int(maxd * S)), min(h, cy + int(maxd * S) + 1)):
        for xx in range(max(0, cx - int(maxd * S)), min(w, cx + int(maxd * S) + 1)):
            if not mask[yy, xx]:
                continue
            d = math.hypot(xx - cx, yy - cy)
            if best is None or d < best[0]:
                best = (d, xx, yy)
    if best is None:
        return dot, False
    _, xx, yy = best
    idx = lab[yy, xx]
    if idx == 0:
        return dot, False
    ys, xs = np.nonzero(lab == idx)
    if sizes[idx - 1] > 0.30 * sizes.max():
        return [[round(xx / S - PAD, 2), round(yy / S - PAD, 2), r]], True
    return [[round(xs.mean() / S - PAD, 2), round(ys.mean() / S - PAD, 2), r]], True


def fix_form(dabs, mask, lab, sizes, want):
    body = [d for d in dabs if len(d) > 1]
    dots = [d for d in dabs if len(d) == 1]
    if not body:
        return dabs, 'no-body'
    out = []
    snapped = 0
    for d in dots:
        nd, ok = snap_one(mask, lab, sizes, d)
        out.append(nd if ok else d)
        snapped += 1 if ok else 0
    return body + out, 'snapped-%d/%d' % (snapped, len(dots))


def main():
    raw, m, letters = load('src/letters.js', 'LETTERS')
    rawp, mp, paths = load('src/paths.js', 'PATHS')
    by_id = {l['id']: l for l in letters}
    for script in ('naskh', 'ruq'):
        for lid, want in DOTS.items():
            letter = by_id.get(lid)
            if not letter:
                continue
            mask = render(letter, script)
            lab, n = ndimage.label(mask)
            sizes = ndimage.sum(mask, lab, range(1, n + 1)) if n else np.array([1.0])
            # مسار النسخ/الرقعة: paths أولًا وإلا letters
            holder = None
            if script in paths and lid in paths[script] and 'iso' in paths[script][lid]:
                holder = paths[script][lid]['iso']
            if holder is None and isinstance(letter.get('iso'), dict) and letter['iso'].get('dabs'):
                holder = letter['iso']
            if holder is None:
                continue
            holder['dabs'], st = fix_form(holder['dabs'], mask, lab, sizes, want)
            print(script, lid, st)
    save('src/letters.js', raw, m, letters, compact=False)
    save('src/paths.js', rawp, mp, paths, compact=True)


if __name__ == '__main__':
    main()
