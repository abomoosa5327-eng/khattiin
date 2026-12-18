import json, re, math
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage
from skimage.morphology import skeletonize
from collections import deque

S = 4
FONT = 'src/fonts/ScheherazadeNew-Bold.ttf'
raw = open('src/letters.js', encoding='utf-8').read()
m = re.search(r'const LETTERS\s*=\s*(\[.*\]);', raw, re.S)
letters = json.loads(m.group(1))

def con_text(L):
    return L['ch'] + '\u0640' if L['connect'] else '\u0640' + L['ch']

def measure_con(L):
    f = ImageFont.truetype(FONT, 100*S)
    bb = ImageDraw.Draw(Image.new('L', (10, 10))).textbbox((0, 0), con_text(L), font=f, anchor='ms')
    w = (bb[2]-bb[0])/S; h = (bb[3]-bb[1])/S
    sc = min(92.0/max(w, 1e-3), 86.0/max(h, 1e-3))
    cx = ((bb[0]+bb[2])/2)/S; cy = ((bb[1]+bb[3])/2)/S
    return {'fs': 100*sc, 'x': 50 - cx*sc, 'y': 50 - cy*sc}

def render(text, fs, x, y):
    im = Image.new('L', (100*S, 100*S), 0)
    d = ImageDraw.Draw(im)
    f = ImageFont.truetype(FONT, max(6, int(round(fs*S))))
    d.text((x*S, y*S), text, font=f, anchor='ms', fill=255)
    return np.array(im) > 110

def rdp(pts, eps):
    if len(pts) < 3: return pts
    p0, p1 = np.array(pts[0]), np.array(pts[-1])
    d = p1 - p0; n = float(np.hypot(*d))
    if n == 0:
        dists = [float(np.hypot(*(np.array(p)-p0))) for p in pts[1:-1]]
    else:
        dists = [abs((d[0]*(p[1]-p0[1]) - d[1]*(p[0]-p0[0])))/n for p in pts[1:-1]]
    i = int(np.argmax(dists))
    if dists[i] > eps:
        return rdp(pts[:i+2], eps)[:-1] + rdp(pts[i+1:], eps)
    return [pts[0], pts[-1]]

def smooth(pts, passes=3):
    pts = [(float(a), float(b)) for a, b in pts]
    for _ in range(passes):
        if len(pts) < 5: break
        out = [pts[0]]
        for i in range(1, len(pts)-1):
            out.append(((pts[i-1][0]+2*pts[i][0]+pts[i+1][0])/4,
                        (pts[i-1][1]+2*pts[i][1]+pts[i+1][1])/4))
        out.append(pts[-1]); pts = out
    return pts

def resample(pts, step):
    if len(pts) < 2: return pts
    out = [pts[0]]; acc = 0.0
    for i in range(1, len(pts)):
        a, b = np.array(pts[i-1]), np.array(pts[i])
        seg = float(np.hypot(*(b-a)))
        if seg == 0: continue
        t = 0.0
        while acc + (seg - t) >= step:
            t += step - acc
            out.append(tuple(a + (b-a)*t/seg)); acc = 0.0
        acc += seg - t
    out.append(pts[-1])
    return out

def longest_path(pix):
    if not pix: return None
    start = max(pix, key=lambda p: (p[1], -p[0]))
    prev = {start: None}; q = deque([start]); far = start; fard = 0
    dist = {start: 0}
    while q:
        cur = q.popleft()
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                if dy == 0 and dx == 0: continue
                nb = (cur[0]+dy, cur[1]+dx)
                if nb in pix and nb not in prev:
                    prev[nb] = cur; dist[nb] = dist[cur]+1; q.append(nb)
                    if dist[nb] > fard: fard = dist[nb]; far = nb
    path = []; c = far
    while c is not None: path.append(c); c = prev[c]
    path.reverse()
    return path

def trace_strokes(mask):
    sk = skeletonize(mask)
    ys, xs = np.nonzero(sk)
    if len(xs) == 0: return []
    remaining = set(zip(ys.tolist(), xs.tolist()))
    strokes = []
    while remaining:
        # split into connected components
        comps = []; seen = set()
        for p0 in list(remaining):
            if p0 in seen: continue
            stack = [p0]; seen.add(p0); comp = [p0]
            while stack:
                cur = stack.pop()
                for dy in (-1, 0, 1):
                    for dx in (-1, 0, 1):
                        if dy == 0 and dx == 0: continue
                        nb = (cur[0]+dy, cur[1]+dx)
                        if nb in remaining and nb not in seen:
                            seen.add(nb); stack.append(nb); comp.append(nb)
            comps.append(set(comp))
        comps.sort(key=lambda c: -len(c))
        comp = comps[0]
        if len(comp) < 8:
            break
        path = longest_path(comp)
        if not path: break
        remaining -= set(path)
        pts = [(float(x), float(y)) for y, x in path]
        pts = rdp(pts, 1.8)
        pts = resample(pts, 2.5)
        pts = smooth(pts, 3)
        pts = resample(pts, 4.2)
        if len(pts) >= 2:
            strokes.append(pts)
    return strokes

def dabs_from(mask):
    """returns list of strokes, each a list of [x, y, r] in 100-space"""
    dt = ndimage.distance_transform_edt(mask)
    lab, n = ndimage.label(mask, structure=np.ones((3, 3)))
    comps = []
    for i in range(1, n+1):
        cm = (lab == i); a = int(cm.sum())
        if a < 25: continue
        comps.append((a, cm))
    comps.sort(key=lambda t: -t[0])
    if not comps: return []
    big = [c for c in comps if c[0] > 0.22*comps[0][0]]
    small = [c for c in comps if c[0] <= 0.22*comps[0][0]]
    strokes = []
    for a, cm in big:
        for pts in trace_strokes(cm):
            dab = []
            for x, y in pts:
                xi = int(round(x)); yi = int(round(y))
                xi = min(max(xi, 0), mask.shape[1]-1); yi = min(max(yi, 0), mask.shape[0]-1)
                r = float(dt[yi, xi])/S + 1.6
                dab.append([round(x/S, 1), round(y/S, 1), round(max(r, 1.2), 1)])
            if len(dab) >= 2:
                strokes.append(dab)
    for a, cm in small:
        ys, xs = np.nonzero(cm)
        cx, cy = xs.mean()/S, ys.mean()/S
        r = math.sqrt(a/math.pi)/S + 1.2
        strokes.append([[round(cx, 1), round(cy, 1), round(max(r, 1.4), 1)]])
    return strokes

for L in letters:
    iso_mask = render(L['ch'], 100*L['gs'], L['gx'], L['gy'])
    spec = measure_con(L)
    con_mask = render(con_text(L), spec['fs'], spec['x'], spec['y'])
    L['iso'] = {'dabs': dabs_from(iso_mask)}
    L['con'] = {'fs': round(spec['fs'], 2), 'x': round(spec['x'], 2), 'y': round(spec['y'], 2), 'dabs': dabs_from(con_mask)}
    L.pop('strokes', None)

out = '/* بيانات الحروف: شكل الحرف من خط النسخ + نقاط القلم (dabs) بترتيب الضربات */\nconst LETTERS = ' + json.dumps(letters, ensure_ascii=False, indent=0) + ';\n'
open('src/letters.js', 'w', encoding='utf-8').write(out)
print('ok', sum(len(s) for L in letters for s in L['iso']['dabs']), 'iso dabs', sum(len(s) for L in letters for s in L['con']['dabs']), 'con dabs')
