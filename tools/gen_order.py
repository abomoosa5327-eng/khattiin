#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""توليد مسار القلم لكل حرف بترتيب ضرباته الصحيح (خط النسخ).

الفكرة: الحبر هو الحرف نفسه (يُقصّ في الواجهة على شكل الحرف)، والقلم يمشي
على مسار مكتوب يدويًا لكل حرف (نقاط إرشادية في إحداثيات صندوق جسم الحرف)،
ثم تُسقط كل نقطة على أقرب بكسل حبر لتأخذ نصف قطرها من تحويل المسافة.
النقط والعلامات الصغيرة تُضاف بعد جسم الحرف، من اليمين إلى اليسار.
"""
import json, re, math, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage
from scipy.spatial import cKDTree
from collections import deque

S = 4
FONT = 'src/fonts/ScheherazadeNew-Bold.ttf'
LETTERS_JS = 'src/letters.js'

# ---------------------------------------------------------------- ضربات الجسم
# كل حرف: قائمة ضربات الجسم بالترتيب. الإحداثيات في صندوق جسم الحرف:
# u = 0 عند أقصى اليمين (بداية الكتابة) و1 عند أقصى اليسار، v = 0 أعلى و1 أسفل.
SPEC = {
    'alif':  [[(0.18, 0.00), (0.40, 1.00)]],
    'ba':   [[(0.04, 0.04), (0.16, 0.40), (0.45, 0.53), (0.76, 0.50), (0.97, 0.30)]],
    'ta':   [[(0.04, 0.04), (0.16, 0.40), (0.45, 0.53), (0.76, 0.50), (0.97, 0.30)]],
    'tha':  [[(0.04, 0.04), (0.16, 0.40), (0.45, 0.53), (0.76, 0.50), (0.97, 0.30)]],
    'jeem':  [[(0.05, 0.02), (0.12, 0.28), (0.32, 0.50), (0.60, 0.66), (0.84, 0.74), (0.97, 0.92)]],
    'hah':   [[(0.05, 0.02), (0.12, 0.28), (0.32, 0.50), (0.60, 0.66), (0.84, 0.74), (0.97, 0.92)]],
    'khah':  [[(0.05, 0.02), (0.12, 0.28), (0.32, 0.50), (0.60, 0.66), (0.84, 0.74), (0.97, 0.92)]],
    'dal':   [[(0.05, 0.02), (0.20, 0.28), (0.50, 0.55), (0.94, 0.70)]],
    'dhal':  [[(0.05, 0.02), (0.20, 0.28), (0.50, 0.55), (0.94, 0.70)]],
    'ra':   [[(0.05, 0.02), (0.24, 0.34), (0.55, 0.62), (0.95, 0.94)]],
    'zay':  [[(0.05, 0.02), (0.24, 0.34), (0.55, 0.62), (0.95, 0.94)]],
    'seen':  [[(0.04, 0.10), (0.11, 0.46), (0.21, 0.10), (0.31, 0.46), (0.41, 0.10),
               (0.51, 0.46), (0.68, 0.58), (0.88, 0.56), (0.99, 0.38)]],
    'sheen': [[(0.04, 0.10), (0.11, 0.46), (0.21, 0.10), (0.31, 0.46), (0.41, 0.10),
               (0.51, 0.46), (0.68, 0.58), (0.88, 0.56), (0.99, 0.38)]],
    'sad':   [[(0.04, 0.16), (0.09, 0.42), (0.27, 0.53), (0.55, 0.57), (0.80, 0.60), (0.99, 0.48)]],
    'dad':   [[(0.04, 0.16), (0.09, 0.42), (0.27, 0.53), (0.55, 0.57), (0.80, 0.60), (0.99, 0.48)]],
    'tah':   [[(0.09, 0.00), (0.13, 0.55)],
              [(0.24, 0.28), (0.38, 0.16), (0.52, 0.28), (0.44, 0.48), (0.27, 0.52),
               (0.30, 0.62), (0.62, 0.64), (0.96, 0.62)]],
    'zah':   [[(0.09, 0.00), (0.13, 0.55)],
              [(0.24, 0.28), (0.38, 0.16), (0.52, 0.28), (0.44, 0.48), (0.27, 0.52),
               (0.30, 0.62), (0.62, 0.64), (0.96, 0.62)]],
    'ayn':   [[(0.05, 0.02), (0.11, 0.26), (0.30, 0.36), (0.58, 0.30)],
              [(0.32, 0.40), (0.52, 0.52), (0.74, 0.62), (0.97, 0.86)]],
    'ghayn': [[(0.05, 0.02), (0.11, 0.26), (0.30, 0.36), (0.58, 0.30)],
              [(0.32, 0.40), (0.52, 0.52), (0.74, 0.62), (0.97, 0.86)]],
    'fa':   [[(0.06, 0.12), (0.14, 0.32), (0.30, 0.40), (0.46, 0.32), (0.42, 0.16),
               (0.24, 0.14), (0.30, 0.44), (0.62, 0.54), (0.97, 0.52)]],
    'qaf':   [[(0.06, 0.12), (0.14, 0.32), (0.30, 0.40), (0.46, 0.32), (0.42, 0.16),
               (0.24, 0.14), (0.30, 0.44), (0.62, 0.54), (0.97, 0.52)]],
    'kaf':   [[(0.07, 0.00), (0.11, 0.45), (0.30, 0.60), (0.62, 0.62), (0.96, 0.56)]],
    'lam':   [[(0.14, 0.00), (0.19, 0.58), (0.34, 0.84), (0.68, 0.84), (0.96, 0.58)]],
    'meem':  [[(0.08, 0.18), (0.18, 0.08), (0.38, 0.10), (0.44, 0.28), (0.30, 0.38),
               (0.16, 0.32), (0.26, 0.44), (0.56, 0.66), (0.86, 0.92)]],
    'noon':  [[(0.04, 0.10), (0.14, 0.40), (0.45, 0.56), (0.76, 0.54), (0.97, 0.34)]],
    'hah2':   [[(0.06, 0.12), (0.12, 0.34), (0.30, 0.42), (0.50, 0.34), (0.58, 0.52),
               (0.44, 0.68), (0.20, 0.66), (0.09, 0.52)]],
    'waw':   [[(0.08, 0.14), (0.18, 0.04), (0.38, 0.08), (0.44, 0.26), (0.30, 0.38),
               (0.16, 0.30), (0.28, 0.44), (0.56, 0.66), (0.82, 0.94)]],
    'ya':   [[(0.04, 0.04), (0.16, 0.40), (0.45, 0.53), (0.76, 0.50), (0.97, 0.30)]],
}


def con_text(L):
    return L['ch'] + '\u0640' if L['connect'] else '\u0640' + L['ch']


def render(text, fs, x, y):
    im = Image.new('L', (100 * S, 100 * S), 0)
    d = ImageDraw.Draw(im)
    f = ImageFont.truetype(FONT, max(6, int(round(fs * S))))
    d.text((x * S, y * S), text, font=f, anchor='ms', fill=255)
    return np.array(im) > 110


def components(mask):
    lab, n = ndimage.label(mask, structure=np.ones((3, 3)))
    out = []
    for i in range(1, n + 1):
        cm = (lab == i)
        a = int(cm.sum())
        if a < 25:
            continue
        out.append((a, cm))
    out.sort(key=lambda t: -t[0])
    return out


def bbox_100(cm):
    ys, xs = np.nonzero(cm)
    return xs.min() / S, ys.min() / S, xs.max() / S, ys.max() / S


def poly_sample(pts, step):
    out = [pts[0]]
    for i in range(1, len(pts)):
        a = np.array(pts[i - 1], float); b = np.array(pts[i], float)
        seg = float(np.hypot(*(b - a)))
        if seg < 1e-6:
            continue
        n = max(1, int(math.ceil(seg / step)))
        for k in range(1, n + 1):
            out.append(tuple(a + (b - a) * k / n))
    return out


START_MODE = {
    'alif': 'top', 'kaf': 'top', 'lam': 'top',
    'tah': 'righttop', 'zah': 'righttop', 'sad': 'righttop', 'dad': 'righttop',
    'qaf': 'righttop', 'hah2': 'righttop',
    'ba': 'right', 'ta': 'right', 'tha': 'right', 'noon': 'right', 'ya': 'right',
    'seen': 'right', 'sheen': 'right',
}


def _nbrs(p, sk):
    y, x = p
    out = []
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            if dy == 0 and dx == 0:
                continue
            q = (y + dy, x + dx)
            if q in sk:
                out.append(q)
    return out


def _bfs_path(sk, a, b):
    if a == b:
        return [a]
    prev = {a: None}
    q = deque([a])
    while q:
        cur = q.popleft()
        if cur == b:
            break
        for n in _nbrs(cur, sk):
            if n not in prev:
                prev[n] = cur
                q.append(n)
    if b not in prev:
        return [a]
    out = []
    c = b
    while c is not None:
        out.append(c)
        c = prev[c]
    return out[::-1]


def _pick_start_px(pix, mode):
    """نقطة بداية داخل الهيكل نفسه (لحروف رأسها حلقة مغلقة)."""
    return max(pix, key=lambda p: (p[1] - p[0]))


def _pick_start(endpoints, mode):
    if not endpoints:
        return None
    if mode == 'top':
        return min(endpoints, key=lambda p: (p[0], -p[1]))
    if mode == 'right':
        return max(endpoints, key=lambda p: (p[1], -p[0]))
    return max(endpoints, key=lambda p: (p[1] - p[0], p[1]))


def _branch(pix, first, blocked, limit=500):
    """حجم الفرع وطرفه الأبعد (لتمييز السنّ القصير من الامتداد الطويل)."""
    seen = {blocked, first}
    q = deque([first])
    dist = {first: 0}
    far = first
    n = 0
    while q:
        c = q.popleft()
        n += 1
        if n > limit:
            return 10 ** 6, far
        for m in _nbrs(c, pix):
            if m in seen:
                continue
            seen.add(m)
            dist[m] = dist[c] + 1
            q.append(m)
            if dist[m] > dist[far]:
                far = m
    return n, far


def _prune_inner_spurs(sk, dt, ratio=0.5, rounds=3):
    """إزالة الفروع التي تنتهي داخل حبر سميك (لا عند طرف حقيقي): هي سبب دخول القلم
    إلى تجويف الحرف ورجوعه. الطرف الحقيقي يكون عنده عمق الحبر صغيرًا."""
    peak = float(dt.max()) or 1.0
    for _ in range(rounds):
        pix = set(zip(*np.nonzero(sk)))
        ends = [p for p in pix if len(_nbrs(p, pix)) == 1]
        removed = 0
        for e in ends:
            if e not in pix or dt[e] < ratio * peak:
                continue
            branch = [e]
            prev = None
            cur = e
            while True:
                nb = [n for n in _nbrs(cur, pix) if n != prev]
                if len(nb) != 1:
                    break
                prev, cur = cur, nb[0]
                branch.append(cur)
            for q in branch[:-1]:
                sk[q] = False
                pix.discard(q)
            removed += 1
        if not removed:
            break
    return sk


def _prune_spurs(sk, thr=10, rounds=4):
    """إزالة الشعرات القصيرة من الهيكل: تُقلّل الدرجات الفردية فتختفي الرجوعات الزائدة."""
    for _ in range(rounds):
        pix = set(zip(*np.nonzero(sk)))
        ends = [p for p in pix if len(_nbrs(p, pix)) == 1]
        removed = 0
        for e in ends:
            if e not in pix:
                continue
            branch = [e]
            prev = None
            cur = e
            while True:
                nb = [n for n in _nbrs(cur, pix) if n != prev]
                if len(nb) != 1:
                    break
                prev, cur = cur, nb[0]
                branch.append(cur)
                if len(branch) > thr:
                    break
            if len(branch) <= thr:
                for q in branch[:-1]:
                    sk[q] = False
                    pix.discard(q)
                removed += 1
        if not removed:
            break
    return sk


def _bfs_path(adj, src, dst):
    """أقصر مسار في الهيكل بين نقطتين (بالبكسل)."""
    from collections import deque
    prev = {src: None}
    q = deque([src])
    while q:
        u = q.popleft()
        if u == dst:
            break
        for v in adj[u]:
            if v not in prev:
                prev[v] = u
                q.append(v)
    if dst not in prev:
        return None
    out = []
    cur = dst
    while cur is not None:
        out.append(cur)
        cur = prev[cur]
    return out[::-1]


def _euler_trail(adj, start):
    """مسار أويلري يمرّ على كل ضلع مرة واحدة: الحلقات تُرسم مرة واحدة بلا رجوع،
    ولا يُكرَّر الضلع إلا في الأسنان والفروع القصيرة (حيث يُرجع القلم كما في الكتابة)."""
    odd = [p for p in adj if len(adj[p]) % 2 == 1]
    dup = {}
    # نُبقي طرفين فرديين ليكون المسار مفتوحًا (لا دورة ترجع إلى البداية)
    while len(odd) > 2:
        a = odd.pop(0)
        best = None
        for b in odd:
            pth = _bfs_path(adj, a, b)
            if pth is None:
                continue
            if best is None or len(pth) < best[0]:
                best = (len(pth), b, pth)
        if best is None:
            break
        _, b, pth = best
        odd.remove(b)
        for i in range(len(pth) - 1):
            u, v = pth[i], pth[i + 1]
            key = (min(u, v), max(u, v))
            dup[key] = dup.get(key, 0) + 1
    edges = []
    eadj = {p: [] for p in adj}

    def add_edge(u, v):
        i = len(edges)
        edges.append((u, v))
        eadj[u].append(i)
        eadj[v].append(i)

    seen = set()
    for u in adj:
        for v in adj[u]:
            key = (min(u, v), max(u, v))
            if key in seen:
                continue
            seen.add(key)
            add_edge(u, v)
            for _ in range(dup.get(key, 0)):
                add_edge(u, v)
    used = [False] * len(edges)
    odd_left = [p for p in adj if (len(eadj[p]) % 2) == 1]
    if odd_left:
        start = min(odd_left, key=lambda p: (p[1] - start[1]) ** 2 + (p[0] - start[0]) ** 2)
    stack = [start]
    trail = []
    while stack:
        v = stack[-1]
        nxt = None
        for i in eadj[v]:
            if not used[i]:
                nxt = i
                break
        if nxt is None:
            trail.append(stack.pop())
        else:
            used[nxt] = True
            u, w = edges[nxt]
            stack.append(w if u == v else u)
    trail.reverse()
    return trail


def pen_path(mask, mode, warn, hint=None):
    """مسار قلم واحد يغطي الحبر كله بترتيب الكتابة: يبدأ من نقطة البداية،
    ويدخل الأسنان والفروع القصيرة في مكانها، ويرجع على مساره عند اللزوم."""
    from skimage.morphology import skeletonize
    dt = ndimage.distance_transform_edt(mask)
    sk = _prune_inner_spurs(_prune_spurs(skeletonize(mask)), dt)
    pix = set(zip(*np.nonzero(sk)))
    if not pix:
        return [], dt
    ends = [p for p in pix if len(_nbrs(p, pix)) == 1]
    if hint is not None:
        start = min(pix, key=lambda p: (p[1] / S - hint[0]) ** 2 + (p[0] / S - hint[1]) ** 2)
    elif mode == 'righttop':
        start = _pick_start_px(pix, mode)
    else:
        start = _pick_start(ends, mode)
    if start is None:
        start = max(pix, key=lambda p: (p[1], -p[0]))

    adj = {p: _nbrs(p, pix) for p in pix}
    path = _euler_trail(adj, start)

    chain = []
    for y, x in path:
        px, py = x / S, y / S
        if chain and math.hypot(px - chain[-1][0], py - chain[-1][1]) < 0.9:
            continue
        r = float(dt[y, x]) / S + 1.7
        chain.append([round(px, 1), round(py, 1), round(max(r, 1.4), 1)])
    if not chain:
        chain = [[round(start[1] / S, 1), round(start[0] / S, 1), 3.0]]
    return chain, dt


def build_strokes(mask, mode, warn, mark_chain=False, hint=None):
    comps = components(mask)
    if not comps:
        return []
    big_area = comps[0][0]
    body = comps[0][1]
    strokes = []
    chain, _ = pen_path(body, mode, warn, hint)
    if chain:
        strokes.append(chain)
    marks = []
    for a, cm in comps[1:]:
        ys, xs = np.nonzero(cm)
        bw = (xs.max() - xs.min()) / S
        bh = (ys.max() - ys.min()) / S
        if mark_chain:      # علامة لا نقطة: سلسلة على هيكلها
            sub = cm
            dloc = ndimage.distance_transform_edt(sub)
            from skimage.morphology import skeletonize as _sk
            ss = _sk(sub)
            sy, sx = np.nonzero(ss)
            if len(sx) == 0:
                sy, sx = np.nonzero(sub)
            idx = np.argsort(-sx)
            chain = []
            for k in idx:
                x, y = sx[k] / S, sy[k] / S
                if chain and math.hypot(x - chain[-1][0], y - chain[-1][1]) < 1.9:
                    continue
                chain.append([round(x, 1), round(y, 1), round(float(dloc[sy[k], sx[k]]) / S + 1.5, 1)])
            if chain:
                marks.append(('chain', chain))
            continue
        dloc = ndimage.distance_transform_edt(cm)
        peaks = (dloc == ndimage.maximum_filter(dloc, size=9)) & (dloc > 1.1 * S)
        py, px = np.nonzero(peaks)
        cand = [(px[i] / S, py[i] / S, dloc[py[i], px[i]] / S) for i in range(len(px))]
        cand.sort(key=lambda t: -t[2])
        picked = []
        for x, y, r in cand:
            if all(math.hypot(x - mx, y - my) > 2.6 for mx, my, _ in picked):
                picked.append((x, y, r))
        if not picked:
            yy, xx = np.nonzero(cm)
            picked = [(xx.mean() / S, yy.mean() / S, math.sqrt(a / math.pi) / S)]
        for x, y, r in picked:
            marks.append(('dot', [[round(x, 1), round(y, 1), round(max(r + 1.2, 1.4), 1)]]))
    marks.sort(key=lambda d: -d[1][0][0])
    for kind, m in marks:
        strokes.append(m)
    # أطراف رقيقة لم يغطّها القلم: تكبير أقرب نقطة قلم قليلًا
    cover = np.zeros(mask.shape, bool)
    for st in strokes:
        for x, y, r in st:
            rr = r * S + 0.5
            x0 = max(0, int(x * S - rr)); x1 = min(mask.shape[1] - 1, int(x * S + rr))
            y0 = max(0, int(y * S - rr)); y1 = min(mask.shape[0] - 1, int(y * S + rr))
            if x1 < x0 or y1 < y0:
                continue
            gy, gx = np.mgrid[y0:y1 + 1, x0:x1 + 1]
            cover[y0:y1 + 1, x0:x1 + 1] |= ((gx - x * S) ** 2 + (gy - y * S) ** 2 <= rr * rr)
    hole = mask & ~cover
    if hole.any():
        lab, n = ndimage.label(hole, structure=np.ones((3, 3)))
        for i in range(1, n + 1):
            cm = (lab == i)
            if int(cm.sum()) < 30:
                continue
            yy, xx = np.nonzero(cm)
            hx, hy = xx / S, yy / S
            best = None
            for si, st in enumerate(strokes):
                for di, (x, y, r) in enumerate(st):
                    d = float(np.min(np.hypot(hx - x, hy - y)))
                    if best is None or d < best[0]:
                        best = (d, si, di)
            d, si, di = best
            x, y, r = strokes[si][di]
            need = float(np.max(np.hypot(hx - x, hy - y))) + 0.9
            strokes[si][di][2] = round(max(r, min(need, r + 6)), 1)
    if len(comps) > 1 and comps[1][0] > 0.35 * big_area:
        warn.append('جزء ثانٍ كبير (%.0f وحدة²) عُومل كعلامة' % (comps[1][0] / (S * S)))
    return strokes


def shift_fit(src_mask, dst_mask):
    """يبحث عن أفضل إزاحة (dx,dy) بالوحدات لمطابقة كتلة الحبر مع شكل الحرف المتصل."""
    A = src_mask[::S, ::S]
    B = dst_mask[::S, ::S]
    H, W = B.shape
    best = (-1.0, 0.0, 0.0)
    na = int(A.sum()); nb = int(B.sum())
    if not na or not nb:
        return 0.0, 0.0, 0.0
    for step, rng in ((2, range(-24, 25, 2)), (0.5, None)):
        if rng is not None:
            cands = [(dx, dy) for dx in rng for dy in rng]
        else:
            bdx, bdy = best[1], best[2]
            cands = [(bdx + i * 0.5, bdy + j * 0.5) for i in range(-4, 5) for j in range(-4, 5)]
        for dx, dy in cands:
            M = np.zeros_like(B)
            x0 = int(round(dx)); y0 = int(round(dy))
            xs0 = max(0, -x0); ys0 = max(0, -y0)
            xs1 = min(W, W - x0); ys1 = min(H, H - y0)
            if xs1 <= xs0 or ys1 <= ys0:
                continue
            M[y0 + ys0:y0 + ys1, x0 + xs0:x0 + xs1] = A[ys0:ys1, xs0:xs1]
            hit = int(np.logical_and(M, B).sum())
            sc = hit / (na + nb - hit)
            if sc > best[0]:
                best = (sc, dx, dy)
    return best[0], best[1], best[2]


def map_waypoints(wps, s, dx, dy, ca):
    out = []
    for stroke in wps:
        out.append([(ca[0] + s * (u - ca[0]) + dx, ca[1] + s * (v - ca[1]) + dy) for u, v in stroke])
    return out


def to_bbox_space(wps, bbox):
    x0, y0, x1, y1 = bbox
    w = max(1e-6, x1 - x0); h = max(1e-6, y1 - y0)
    out = []
    for stroke in wps:
        out.append([(x1 - u * w, y0 + v * h) for u, v in stroke])
    return out


def main():
    raw = open(LETTERS_JS, encoding='utf-8').read()
    m = re.search(r'const LETTERS\s*=\s*(\[.*\]);', raw, re.S)
    letters = json.loads(m.group(1))
    report = []
    for L in letters:
        wps = SPEC[L['id']]
        # منفصل
        iso_mask = render(L['ch'], 100 * L['gs'], L['gx'], L['gy'])
        comps = components(iso_mask)
        iso_body_bbox = bbox_100(comps[0][1])
        warn = []
        warn_con = []
        mode = START_MODE.get(L['id'], 'topright')
        mc = L['id'] in ('kaf',)
        iso_strokes = build_strokes(iso_mask, mode, warn, mc)
        # متصل
        ct = con_text(L)
        con_mask = render(ct, L['con']['fs'], L['con']['x'], L['con']['y'])
        F_iso = 100 * L['gs']
        F_con = L['con']['fs']
        k = F_con / F_iso
        a_iso = (L['gx'], L['gy'])
        a_con = (L['con']['x'], L['con']['y'])
        iso_at_con = render(L['ch'], F_con, a_con[0], a_con[1])
        score, dx, dy = shift_fit(iso_at_con, con_mask)
        iso_start = iso_strokes[0][0][:2] if iso_strokes else None
        hint = None
        if iso_start:
            hint = (a_con[0] + k * (iso_start[0] - a_iso[0]) + dx,
                    a_con[1] + k * (iso_start[1] - a_iso[1]) + dy)
        con_strokes = build_strokes(con_mask, mode, warn_con, mc, hint)
        L['iso'] = {'dabs': iso_strokes, 'starts': [[st[0][0], st[0][1]] for st in iso_strokes]}
        L['con'].update({'dabs': con_strokes, 'starts': [[st[0][0], st[0][1]] for st in con_strokes]})
        L['strokes'] = len(iso_strokes)
        report.append((L['id'], len(iso_strokes), len(con_strokes), round(score, 2),
                       ('ISO ' + '; '.join(warn) + ' ' if warn else '') + ('CON ' + '; '.join(warn_con) if warn_con else '')))
    out = ('/* بيانات الحروف: شكل الحرف من خط النسخ + مسار القلم بترتيب الضربات */\n'
           'const LETTERS = ' + json.dumps(letters, ensure_ascii=False, indent=0) + ';\n')
    open(LETTERS_JS, 'w', encoding='utf-8').write(out)
    for r in report:
        print('%-7s iso=%d con=%d align=%.2f %s' % r)


if __name__ == '__main__':
    main()
