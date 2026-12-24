# -*- coding: utf-8 -*-
"""إعادة توليد مسارات القلم من محيط الحرف نفسه.

المبدأ: المسار لازم يمشي على محور الحبر، مش قريب منه. لذلك:
 1. نرسم الحرف بنفس خط الموقع ونفس المقاس (gs/gx/gy).
 2. نفصل المكوّنات: الجسم (الأكبر) والنقط (الصغيرة).
 3. نستخرج هيكل الجسم (skeletonize) ونتتبّعه من نقطة البداية (أقصى اليمين ثم
    الأعلى — بداية الكتابة العربية) عبر أطول مسار يغطي الهيكل.
 4. نقسّم المسار إلى عدد المراحل المطبوع في الكراسة (STAGES) بأطوال متساوية،
    كل مرحلة ضربة مستقلة تبدأ حيث انتهت السابقة.
 5. نصف قطر القلم يُقرأ من خريطة المسافة عند كل نقطة.

النقط تُترك كما هي (تُضبط بأداة snap_dots).
"""
import re, json, math, sys
from collections import deque
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage
from skimage.morphology import skeletonize

S = 4
PAD = 50
FONT = {'naskh': 'src/fonts/ScheherazadeNew-Bold.ttf',
        'ruq': 'src/fonts/ArefRuqaa-Bold.ttf'}
STAGES = {
    'ruq': {'alif': 1, 'ba': 3, 'ta': 3, 'tha': 3, 'jeem': 3, 'hah': 3, 'khah': 3,
            'dal': 2, 'dhal': 2, 'ra': 1, 'zay': 1, 'seen': 5, 'sheen': 5, 'sad': 5,
            'dad': 5, 'tah': 3, 'zah': 3, 'ayn': 3, 'ghayn': 3, 'fa': 4, 'qaf': 5,
            'kaf': 5, 'lam': 3, 'meem': 3, 'noon': 4, 'heh': 5, 'hah2': 5, 'waw': 3, 'ya': 4},
    'naskh': {'alif': 1, 'ba': 3, 'ta': 3, 'tha': 3, 'jeem': 4, 'hah': 4, 'khah': 4,
              'dal': 2, 'dhal': 2, 'ra': 2, 'zay': 2, 'seen': 4, 'sheen': 4, 'sad': 4,
              'dad': 4, 'tah': 4, 'zah': 4, 'ayn': 4, 'ghayn': 4, 'fa': 4, 'qaf': 3,
              'kaf': 6, 'lam': 3, 'meem': 3, 'noon': 2, 'heh': 2, 'hah2': 2, 'waw': 3, 'ya': 3},
}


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


# نقطة بداية القلم لكل حرف — من قراءة الكراسة (docs/*-strokes.md)
# البداية لكل حرف من الكراسة (docs/naskh-strokes.md):
# د ص10: ١ الرأس، القلم يدخل من أعلى. ذ: لا صفحة، نفس هيئة د. ز ص11: ١ الأعلى يهبط.
# ك ص18: ١ رأس الساق. ل ص19: ١ رأس الساق.
START = {
    'dal': 'top-right', 'dhal': 'top-right', 'zay': 'top', 'kaf': 'top', 'lam': 'top',
    'hah': 'bottom-right', 'khah': 'bottom-right', 'jeem': 'top-right',
    'alif': 'top', 'tah': 'top-right', 'zah': 'top-right',
}


def _pick_start(pix, anchor):
    # pix عناصرها (y, x)
    if anchor == 'top-left':
        return min(pix, key=lambda p: (p[0], p[1]))
    if anchor == 'top':
        return min(pix, key=lambda p: (p[0], -p[1]))
    if anchor == 'top-right':
        return min(pix, key=lambda p: (p[0], -p[1]))
    if anchor == 'bottom-right':
        return max(pix, key=lambda p: (p[0], p[1]))
    if anchor == 'left':
        return min(pix, key=lambda p: (p[1], p[0]))
    if anchor == 'bottom-left':
        return max(pix, key=lambda p: (p[0], -p[1]))
    return min(pix, key=lambda p: (p[0], -p[1]))


def trace_skeleton(sk, anchor='top-right'):
    """يمشي على الهيكل من نقطة البداية المحددة ويغطي أكبر قدر منه."""
    ys, xs = np.nonzero(sk)
    if len(xs) == 0:
        return []
    pix = set(zip(ys.tolist(), xs.tolist()))
    start = _pick_start(pix, anchor)

    def bfs(src, targets):
        prev = {src: None}
        q = deque([src])
        far, fard = None, -1
        while q:
            cur = q.popleft()
            if cur in targets and cur != src:
                d, c = 0, cur
                while c is not None:
                    d += 1
                    c = prev[c]
                if d > fard:
                    fard, far = d, cur
            for dy in (-1, 0, 1):
                for dx in (-1, 0, 1):
                    if dy == 0 and dx == 0:
                        continue
                    nb = (cur[0] + dy, cur[1] + dx)
                    if nb in pix and nb not in prev:
                        prev[nb] = cur
                        q.append(nb)
        if far is None:
            return None
        path, c = [], far
        while c is not None:
            path.append(c)
            c = prev[c]
        path.reverse()
        return path

    visited = {start}
    full = [start]
    cur = start
    for _ in range(8):
        seg = bfs(cur, pix - visited)
        if not seg or len(seg) < 3:
            break
        full += seg[1:]
        visited |= set(seg)
        cur = seg[-1]
    return [(float(x) / S - PAD, float(y) / S - PAD) for y, x in full]


def rdp(pts, eps):
    if len(pts) < 3:
        return pts
    p0, p1 = np.array(pts[0][:2]), np.array(pts[-1][:2])
    d = p1 - p0
    n = float(np.hypot(*d))
    if n == 0:
        return [pts[0], pts[-1]]
    dists = [abs(np.cross(d, np.array(p[:2]) - p0)) / n for p in pts[1:-1]]
    i = int(np.argmax(dists))
    if dists[i] > eps:
        return rdp(pts[:i + 2], eps)[:-1] + rdp(pts[i + 1:], eps)
    return [pts[0], pts[-1]]


def smooth(pts, passes=3):
    pts = [[p[0], p[1]] for p in pts]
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


def resample_pts(pts, step=1.6):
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


def arclen(pts):
    return [0.0] + list(np.cumsum([math.dist(pts[i][:2], pts[i + 1][:2])
                                   for i in range(len(pts) - 1)]))



def _bridge_components(mask, min_frac=0.12):
    """يوصل أجزاء الحبر المتفصّلة (غير النقط) بخط رفيع، ويرجّع ماسك متصل."""
    from skimage.draw import line
    lab, n = ndimage.label(mask, structure=np.ones((3, 3)))
    if n <= 1:
        return mask
    sizes = ndimage.sum(mask, lab, range(1, n + 1))
    order = np.argsort(sizes)[::-1] + 1
    big = order[0]
    big_y = np.nonzero(lab == big)[0].mean()
    keep = [big]
    for ci in order[1:]:
        ys, xs = np.nonzero(lab == ci)
        if sizes[ci - 1] < min_frac * sizes[big - 1] and ys.mean() < big_y:
            continue          # نقطة مفصولة فوق الجسم
        keep.append(ci)
    out = mask.copy()
    base = (lab == keep[0])
    for ci in keep[1:]:
        comp = (lab == ci)
        dy, dx = ndimage.distance_transform_edt(~base, return_indices=True)
        ys, xs = np.nonzero(comp)
        d = dy[ys, xs]
        k = int(np.argmin(d))
        y0, x0 = ys[k], xs[k]
        y1, x1 = dx[0][y0, x0], dx[1][y0, x0]
        rr, cc = line(y0, x0, int(y1), int(x1))
        out[rr, cc] = True
        base = base | comp
        base[rr, cc] = True
    return out

def build_dabs(pts, nstages, dist, near_idx, dist_in):
    if len(pts) < 2:
        return None
    L = arclen(pts)[-1]
    nstages = max(1, min(nstages, 8))
    cuts = [L * k / nstages for k in range(nstages + 1)]
    acc = arclen(pts)
    dabs = []
    for k in range(nstages):
        a, b = cuts[k], cuts[k + 1]
        seg = [p for p, s in zip(pts, acc) if a - 1e-6 <= s <= b + 1e-6]
        if len(seg) < 2:
            idx = min(range(len(acc)), key=lambda i: abs(acc[i] - a))
            seg = pts[idx:idx + 2]
        if len(seg) < 2:
            continue
        out = []
        for p in seg:
            cx = int(round((p[0] + PAD) * S))
            cy = int(round((p[1] + PAD) * S))
            cx = min(max(cx, 0), dist.shape[1] - 1)
            cy = min(max(cy, 0), dist.shape[0] - 1)
            if dist[cy, cx] > 0.05:          # خارج الحبر: يُردّ إلى أقرب بكسل حبر
                cy = int(near_idx[0][cy, cx])
                cx = int(near_idx[1][cy, cx])
            if dist[cy, cx] > 0.0:        # تأكيد أخير: نقطة حبر مجاورة
                done = False
                for dy in (0, -1, 1):
                    for dx in (0, -1, 1):
                        ny, nx = cy + dy, cx + dx
                        if 0 <= ny < dist.shape[0] and 0 <= nx < dist.shape[1] and dist[ny, nx] == 0:
                            cy, cx = ny, nx
                            done = True
                            break
                    if done:
                        break
            r = float(dist_in[cy, cx])
            out.append([round(cx / S - PAD, 2), round(cy / S - PAD, 2),
                        round(max(1.2, r * 1.05), 2)])
        dabs.append(out)
    return dabs or None


def main():
    raw, m, letters = load('src/letters.js', 'LETTERS', r'const %s\s*=\s*(\[.*?\]);')
    rawp, mp, paths = load('src/paths.js', 'PATHS', r'const %s\s*=\s*(\{.*\});')
    by = {l['id']: l for l in letters}
    for script in ('naskh', 'ruq'):
        for lid, letter in by.items():
            mask = render(letter, script)
            lab, n = ndimage.label(mask, structure=np.ones((3, 3)))
            if n == 0:
                continue

            sizes = ndimage.sum(mask, lab, range(1, n + 1))
            body_i = int(np.argmax(sizes)) + 1
            body = (lab == body_i)
            sk = skeletonize(body)
            pts = trace_skeleton(sk, START.get(lid, 'top-right'))
            def _jump(pp):
                return max((math.dist(a[:2], b[:2]) for a, b in zip(pp, pp[1:])), default=0)
            if len(pts) > 1 and _jump(pts) > 3 and n > 1:
                md = _bridge_components(mask)
                lab2, n2 = ndimage.label(md, structure=np.ones((3, 3)))
                if n2:
                    sz2 = ndimage.sum(md, lab2, range(1, n2 + 1))
                    b2 = (lab2 == int(np.argmax(sz2)) + 1)
                    sk2 = prune_spurs(skeletonize(b2)) if 'prune_spurs' in globals() else skeletonize(b2)
                    p2 = trace_skeleton(sk2, START.get(lid, 'top-right'))
                    if len(p2) > len(pts) and _jump(p2) < _jump(pts):
                        pts, body = p2, b2
            if len(pts) >= 2:
                from skimage.graph import route_through_array
                cost = 1.0 + 50.0 * (~body)
                fixed = [pts[0]]
                for a, b in zip(pts, pts[1:]):
                    if math.hypot(b[0] - a[0], b[1] - a[1]) > 3.0:
                        pa = (int(round((a[1] + PAD) * S)), int(round((a[0] + PAD) * S)))
                        pb = (int(round((b[1] + PAD) * S)), int(round((b[0] + PAD) * S)))
                        try:
                            path_, _ = route_through_array(cost, pa, pb, fully_connected=True, geometric=True)
                            for (yy, xx) in path_[1:-1]:
                                fixed.append((float(xx) / S - PAD, float(yy) / S - PAD))
                        except Exception:
                            pass
                    fixed.append(b)
                pts = fixed
            if len(pts) < 3:
                print('SKIP', script, lid)
                continue
            # rdp معطّل: بيحوّل المنحنى لوتر مستقيم (قفزة 14 وحدة في ذال)
            pts = smooth(pts, 3)
            pts = resample_pts(pts, 0.5)
            pts = smooth(pts, 2)
            dist_raw, near_idx = ndimage.distance_transform_edt(~body, return_indices=True)
            dist = dist_raw / S
            dist_in = ndimage.distance_transform_edt(body) / S
            nst = STAGES[script].get(lid, 3)
            dabs = build_dabs(pts, nst, dist, near_idx, dist_in)
            if not dabs:
                print('SKIP2', script, lid)
                continue
            # النقط الحالية تُبقى كما هي
            holder = None
            if script in paths and lid in paths[script] and 'iso' in paths[script][lid]:
                holder = paths[script][lid]['iso']
            elif isinstance(letter.get('iso'), dict):
                holder = letter['iso']
            if holder is None:
                continue
            dots = [d for d in holder.get('dabs', []) if len(d) == 1]
            holder['dabs'] = dabs + dots
            print(script, lid, 'stages', len(dabs), 'pts', len(pts))
    # تمريرة أخيرة: أي نقطة خارج الحبر تُردّ إلى أقرب بكسل حبر
    for script in ('naskh', 'ruq'):
        for lid, letter in by.items():
            mask = render(letter, script)
            dist, near = ndimage.distance_transform_edt(~mask, return_indices=True)
            holders = []
            if script in paths and lid in paths[script] and 'iso' in paths[script][lid]:
                holders.append(paths[script][lid]['iso'])
            if script == 'naskh' and isinstance(letter.get('iso'), dict):
                holders.append(letter['iso'])   # letters.iso هو شكل النسخ فقط
            for h in holders:
                if not h or not h.get('dabs'):
                    continue
                for d in h['dabs']:
                    if len(d) == 1:
                        continue
                    # إغلاق الوتر: أي قطعة أطول من 2 وحدة تُملأ بنقاط تُسقط على الحبر
                    nd = [d[0]]
                    for a, b in zip(d, d[1:]):
                        L2 = math.dist(a[:2], b[:2])
                        k = max(1, int(math.ceil(L2 / 1.6)))
                        for j in range(1, k):
                            t = j / k
                            mx = a[0] + (b[0] - a[0]) * t
                            my = a[1] + (b[1] - a[1]) * t
                            cy = int(round((my + PAD) * S)); cx = int(round((mx + PAD) * S))
                            cy = min(max(cy, 0), mask.shape[0] - 1); cx = min(max(cx, 0), mask.shape[1] - 1)
                            ny, nx = int(near[0][cy, cx]), int(near[1][cy, cx])
                            nd.append([round(nx / S - PAD, 2), round(ny / S - PAD, 2), a[2]])
                        nd.append(b)
                    d[:] = nd
                    for pt in d:
                        cy = int(round((pt[1] + PAD) * S))
                        cx = int(round((pt[0] + PAD) * S))
                        cy = min(max(cy, 0), mask.shape[0] - 1)
                        cx = min(max(cx, 0), mask.shape[1] - 1)
                        if dist[cy, cx] > 0:
                            ny, nx = int(near[0][cy, cx]), int(near[1][cy, cx])
                            pt[0] = round(nx / S - PAD, 2)
                            pt[1] = round(ny / S - PAD, 2)
    save('src/letters.js', raw, m, letters, compact=False)
    save('src/paths.js', rawp, mp, paths, compact=True)


if __name__ == '__main__':
    main()
