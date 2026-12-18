import json, re, math, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage
from skimage.morphology import skeletonize

S = 4  # 400 px per 100 units
FONT = 'src/fonts/ScheherazadeNew-Bold.ttf'
raw = open('src/letters.js', encoding='utf-8').read()
m = re.search(r'const LETTERS\s*=\s*(\[.*\]);', raw, re.S)
letters = json.loads(m.group(1))

def render(L):
    im = Image.new('L', (100*S, 100*S), 0)
    d = ImageDraw.Draw(im)
    f = ImageFont.truetype(FONT, int(round(100*L['gs']*S)))
    d.text((L['gx']*S, L['gy']*S), L['ch'], font=f, anchor='ms', fill=255)
    return np.array(im) > 110

def rdp(pts, eps):
    if len(pts) < 3: return pts
    p0, p1 = np.array(pts[0]), np.array(pts[-1])
    d = p1 - p0
    n = np.hypot(*d)
    if n == 0:
        dists = [np.hypot(*(np.array(p)-p0)) for p in pts[1:-1]]
    else:
        dists = [abs(np.cross(d, np.array(p)-p0))/n for p in pts[1:-1]]
    i = int(np.argmax(dists)); dm = dists[i]
    if dm > eps:
        return rdp(pts[:i+2], eps)[:-1] + rdp(pts[i+1:], eps)
    return [pts[0], pts[-1]]

def smooth(pts, passes=3):
    pts = [tuple(map(float, p)) for p in pts]
    for _ in range(passes):
        if len(pts) < 5: break
        out = [pts[0]]
        for i in range(1, len(pts)-1):
            out.append(((pts[i-1][0]+2*pts[i][0]+pts[i+1][0])/4,
                        (pts[i-1][1]+2*pts[i][1]+pts[i+1][1])/4))
        out.append(pts[-1])
        pts = out
    return pts

def resample(pts, step=2.5):
    if len(pts) < 2: return pts
    out = [pts[0]]; acc = 0.0
    for i in range(1, len(pts)):
        a, b = np.array(pts[i-1]), np.array(pts[i])
        seg = float(np.hypot(*(b-a)))
        if seg == 0: continue
        t = 0.0
        while acc + (seg - t) >= step:
            t += step - acc
            out.append(tuple(a + (b-a)*t/seg))
            acc = 0.0
        acc += seg - t
    out.append(pts[-1])
    return out

def trace(mask):
    sk = skeletonize(mask)
    ys, xs = np.nonzero(sk)
    if len(xs) == 0: return None
    pix = set(zip(ys.tolist(), xs.tolist()))
    total = len(pix)
    start = max(pix, key=lambda p: (p[1], -p[0]))
    from collections import deque

    def bfs(src, targets):
        prev = {src: None}; q = deque([src]); far = None; fard = -1
        while q:
            cur = q.popleft()
            if cur in targets and cur != src:
                d = 0; c = cur
                while c is not None: d += 1; c = prev[c]
                if d > fard: fard = d; far = cur
            for dy in (-1, 0, 1):
                for dx in (-1, 0, 1):
                    if dy == 0 and dx == 0: continue
                    nb = (cur[0]+dy, cur[1]+dx)
                    if nb in pix and nb not in prev:
                        prev[nb] = cur; q.append(nb)
        if far is None: return None
        path = []; c = far
        while c is not None: path.append(c); c = prev[c]
        path.reverse(); return path

    visited = {start}
    cur = start
    full = [start]
    for _ in range(4):
        targets = pix - visited
        if not targets: break
        seg = bfs(cur, targets)
        if not seg or len(seg) < 4: break
        full += seg[1:]
        for p in seg: visited.add(p)
        cur = seg[-1]
    pts = [(float(x), float(y)) for y, x in full]
    pts = rdp(pts, 2.2)
    pts = resample(pts, 2.5)
    pts = smooth(pts, 3)
    pts = resample(pts, 3.0)
    return pts

def to_d(pts):
    q = [(round(x/S, 2), round(y/S, 2)) for x, y in pts]
    s = 'M%.2f,%.2f' % q[0]
    for x, y in q[1:]:
        s += ' L%.2f,%.2f' % (x, y)
    return s

report = []
for L in letters:
    mask = render(L)
    lab, n = ndimage.label(mask, structure=np.ones((3, 3)))
    comps = []
    for i in range(1, n+1):
        cm = (lab == i); a = int(cm.sum())
        if a < 25: continue
        comps.append((a, cm))
    comps.sort(key=lambda t: -t[0])
    big = [c for c in comps if c[0] > 0.22*comps[0][0]]
    small = [c for c in comps if c[0] <= 0.22*comps[0][0]]
    strokes = []
    for a, cm in big:
        pts = trace(cm)
        if pts and len(pts) > 4:
            strokes.append({'d': to_d(pts)})
    for a, cm in small:
        ys, xs = np.nonzero(cm)
        cx, cy = xs.mean()/S, ys.mean()/S
        r = math.sqrt(a/math.pi)/S
        strokes.append({'dot': [round(cx, 2), round(cy, 2), round(max(1.6, r), 2)]})
    L['strokes'] = strokes
    report.append((L['id'], len(big), len(small)))

out = '/* بيانات الحروف — الحرف من خط النسخ ومسارات ضرباته بترتيبها */\nconst LETTERS = ' + json.dumps(letters, ensure_ascii=False, indent=0).replace('\n', '\n') + ';\n'
open('src/letters.js', 'w', encoding='utf-8').write(out)
print('letters:', len(letters))
print(report)
