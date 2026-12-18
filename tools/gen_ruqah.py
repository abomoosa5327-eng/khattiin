#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""توليد بيانات خط الرقعة: شكل الحرف + مسار القلم، بنفس منهج النسخ."""
import json, re, math, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage
import scipy.ndimage as ndi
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


DOTS = {'ba': 1, 'ta': 2, 'tha': 3, 'jeem': 1, 'khah': 1, 'dhal': 1, 'zay': 1,
        'sheen': 3, 'dad': 1, 'zah': 1, 'ghayn': 1, 'fa': 1, 'qaf': 2, 'noon': 1, 'ya': 2}



def _top_runs(mask, row):
    cs = np.nonzero(mask[row])[0]
    if not len(cs):
        return []
    out = []; st = cs[0]; pv = cs[0]
    for c in cs[1:]:
        if c != pv + 1:
            out.append((st, pv)); st = c
        pv = c
    out.append((st, pv))
    return out


def _geodesic_owner(mask, dot_seed, body_seed):
    """يقسم الحبر ملكيتين بحسب المسافة الجيوديسية، فيقع الحد على أضيق عنق."""
    import heapq
    H, W = mask.shape
    dist = np.full(mask.shape, np.inf)
    owner = np.zeros(mask.shape, dtype=np.int8)
    h = []
    for (sy, sx) in dot_seed:
        if mask[sy, sx]:
            dist[sy, sx] = 0.0; owner[sy, sx] = 1; heapq.heappush(h, (0.0, sy, sx))
    for (sy, sx) in body_seed:
        if mask[sy, sx]:
            dist[sy, sx] = 0.0; owner[sy, sx] = 2; heapq.heappush(h, (0.0, sy, sx))
    while h:
        d, y, x = heapq.heappop(h)
        if d > dist[y, x]:
            continue
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                if not (dy or dx):
                    continue
                ny, nx = y + dy, x + dx
                if ny < 0 or nx < 0 or ny >= H or nx >= W or not mask[ny, nx]:
                    continue
                nd = d + (1.4142 if (dy and dx) else 1.0)
                if nd < dist[ny, nx]:
                    dist[ny, nx] = nd
                    owner[ny, nx] = owner[y, x]
                    heapq.heappush(h, (nd, ny, nx))
    return owner


def split_fused_dot(mask, lid):
    """في خط الرقعة الرقمي تُرسم نقطة النون ونقطتا القاف ملتصقة بالجسم.
    نفصلها بقسم جيوديسي: بذرة العلامة أعلى الحبر، وبذرة الجسم أسفله."""
    if lid not in ('noon', 'qaf'):
        return mask, None
    if len(go.components(mask)) >= 2:      # العلامة منفصلة أصلًا: يتولاها synth_marks
        return mask, None
    ys, xs = np.nonzero(mask)
    if not len(ys):
        return mask, None
    ymin = int(ys.min())
    rr = _top_runs(mask, min(mask.shape[0] - 1, ymin + int(1.2 * S)))
    if not rr:
        return mask, None
    rr.sort(key=lambda r: -(r[1] - r[0]))
    dotx = int((rr[0][0] + rr[0][1]) / 2)
    bot = int(ys.max())
    rowbot = xs[ys == ys.max()]
    bx = int(rowbot[len(rowbot) // 2])
    owner = _geodesic_owner(mask, [(min(mask.shape[0] - 1, ymin + 2), dotx)], [(bot - 2, bx)])
    dot = (owner == 1) & mask
    body = (owner == 2) & mask
    if not dot.any() or not body.any():
        return mask, None
    if not (0.05 < dot.sum() / mask.sum() < 0.45):
        return mask, None
    dys, _ = np.nonzero(dot)
    y0, y1 = int(dys.min()), int(dys.max())
    widths = {}
    for r in range(y0, y1 + 1):
        w = int(dot[r, :].sum())
        if w:
            widths[r] = w
    rows = sorted(widths)
    if len(rows) > 6:
        wmax = max(widths.values())
        wide = [r for r in rows if widths[r] >= 0.55 * wmax]
        blob_bottom = max(wide) if wide else rows[-1]
        if blob_bottom < rows[-1]:
            cut = dot.copy()
            cut[:blob_bottom + 1, :] = False
            body = body | cut
            dot = dot & ~cut
    lab, nlab = ndi.label(dot, structure=np.ones((3, 3)))
    if nlab > 1:
        sizes = ndi.sum(dot, lab, range(1, nlab + 1))
        keep = int(np.argmax(sizes)) + 1
        body = body | (dot & (lab != keep))
        dot = dot & (lab == keep)
    lb, nb = ndi.label(body, structure=np.ones((3, 3)))
    if nb > 1:
        for k in range(1, nb + 1):
            comp = (lb == k)
            if comp.sum() < 200:
                body = body & ~comp
    if not dot.any() or not body.any():
        return mask, None
    return body, dot


def synth_marks(dabs, mask, lid):
    """علامات الرقعة تُرسم كما تُكتب: النقطة دائرة صغيرة، والنقطتان شرطة أفقية رفيعة،
    والثلاث ^ حاد — لا تُترك لأشكال الخط (معيّنات)."""
    n = DOTS.get(lid, 0)
    if not dabs:
        return dabs
    body = dabs[0]
    if n == 0:
        return [body]
    comps = go.components(mask)
    marks = comps[1:]
    if not marks:
        return [body]
    xs = []; ys = []
    for a, cm in marks:
        yy, xx = np.nonzero(cm)
        xs += [xx.min() / go.S, xx.max() / go.S]
        ys += [yy.min() / go.S, yy.max() / go.S]
    x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys)
    return [body, mark_geom(n, (x0 + x1) / 2, (y0 + y1) / 2, x1 - x0, y1 - y0, y0)]


def mark_geom(n, cx, cy, w, h, y0):
    """هندسة العلامة كما تُكتب في الرقعة: نقطة دائرية، أو شرطة أفقية، أو ^ حاد."""
    if n == 1:
        r = min(max(min(w, h) / 2 + 0.6, 2.4), 3.4)
        return [[round(cx, 1), round(cy, 1), round(r, 1)]]
    if n == 2:      # شرطة أفقية رفيعة مصمتة (تُكتب من اليمين إلى اليسار)
        ln = max(16.0, min(w * 1.5, 22.0))
        k = 11
        return [[round(cx + ln / 2 - ln * i / (k - 1), 1), round(cy, 1), 2.5] for i in range(k)]
    # ^ حاد: يُكتب بضربة واحدة متصلة — زاوية واضحة، لا ثلاث دوائر منفصلة
    ln = max(19.0, min(w * 1.7, 26.0))
    hh = max(9.0, min(h * 1.7, 13.0))
    ax, ay = cx + ln / 2, y0 + hh * 0.55
    bx, by = cx, y0
    dx_, dy_ = cx - ln / 2, y0 + hh * 0.55
    out = []
    for (px, py), (qx, qy) in (((ax, ay), (bx, by)), ((bx, by), (dx_, dy_))):
        for i in range(9):
            t = i / 9
            out.append([round(px + (qx - px) * t, 1), round(py + (qy - py) * t, 1), 2.6])
    out.append([round(dx_, 1), round(dy_, 1), 2.6])
    return out


def main():
    raw = open(LETTERS_JS, encoding='utf-8').read()
    m = re.search(r'const LETTERS\s*=\s*(\[.*\]);', raw, re.S)
    letters = json.loads(m.group(1))
    out = []
    for L in letters:
        ch = L['ch']
        fs, x, y = fit(ch)
        mask = render(ch, fs, x, y)
        if DOTS.get(L['id'], 0) and len(go.components(mask)) < 2:
            for _sc in (0.9, 0.82, 0.74, 0.66):
                _m = render(ch, fs * _sc, x, y)
                if len(go.components(_m)) >= 2:
                    fs, mask = fs * _sc, _m
                    break
        mask_body, dot_mask = split_fused_dot(mask, L['id'])
        mode = go.START_MODE.get(L['id'], 'topright')
        warn = []
        if dot_mask is not None:
            dabs = go.build_strokes(mask_body, mode, warn, L['id'] in ('kaf',))
            _dy, _dx = np.nonzero(dot_mask)
            _cx = (_dx.min() + _dx.max()) / 2 / S
            _cy = (_dy.min() + _dy.max()) / 2 / S
            _w = (_dx.max() - _dx.min()) / S
            _h = (_dy.max() - _dy.min()) / S
            dabs = dabs + [mark_geom(DOTS[L['id']], _cx, _cy, _w, _h, _dy.min() / S)]
        else:
            dabs = synth_marks(go.build_strokes(mask, mode, warn, L['id'] in ('kaf',)), mask, L['id'])
        L['ruq'] = {
            'gs': round(fs / 100, 4), 'gx': round(x, 2), 'gy': round(y, 2),
            'dabs': dabs, 'starts': [[s[0][0], s[0][1]] for s in dabs],
        }
        # الشكل المتصل
        ct = ch + '\u0640' if L['connect'] else '\u0640' + ch
        cfs, cx, cy = fit(ct, 96.0, 80.0)
        cmask = render(ct, cfs, cx, cy)
        if DOTS.get(L['id'], 0) and len(go.components(cmask)) < 2:
            for _sc in (0.9, 0.82, 0.74, 0.66):
                _m = render(ct, cfs * _sc, cx, cy)
                if len(go.components(_m)) >= 2:
                    cfs, cmask = cfs * _sc, _m
                    break
        cmask_body, cdot_mask = split_fused_dot(cmask, L['id'])
        if cdot_mask is not None:
            cdabs = go.build_strokes(cmask_body, mode, warn, L['id'] in ('kaf',))
            _dy, _dx = np.nonzero(cdot_mask)
            cdabs = cdabs + [mark_geom(DOTS[L['id']], (_dx.min() + _dx.max()) / 2 / S,
                                       (_dy.min() + _dy.max()) / 2 / S,
                                       (_dx.max() - _dx.min()) / S, (_dy.max() - _dy.min()) / S,
                                       _dy.min() / S)]
        else:
            cdabs = synth_marks(go.build_strokes(cmask, mode, warn, L['id'] in ('kaf',)), cmask, L['id'])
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
