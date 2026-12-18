import re
p='/workspace/khattiin/tools/gen_order.py'
s=open(p,encoding='utf-8').read()
start=s.index("def build_strokes(")
end=s.index("def shift_fit(")
new = '''START_MODE = {
    'alif': 'top', 'kaf': 'top', 'lam': 'top', 'tah': 'top', 'zah': 'top',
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


def _pick_start(endpoints, mode):
    if not endpoints:
        return None
    if mode == 'top':
        return min(endpoints, key=lambda p: (p[0], -p[1]))
    if mode == 'right':
        return max(endpoints, key=lambda p: (p[1], -p[0]))
    return max(endpoints, key=lambda p: (p[1] - p[0], p[1]))


def pen_path(mask, mode, warn):
    from skimage.morphology import skeletonize
    dt = ndimage.distance_transform_edt(mask)
    sk = skeletonize(mask)
    pix = set(zip(*np.nonzero(sk)))
    if not pix:
        return [], dt
    ends = [p for p in pix if len(_nbrs(p, pix)) == 1]
    start = _pick_start(ends, mode)
    if start is None:
        start = max(pix, key=lambda p: (p[1], -p[0]))
    path = [start]
    seen = {start}
    cur = start
    while True:
        cands = [n for n in _nbrs(cur, pix) if n not in seen]
        if not cands:
            break
        back = path[-6] if len(path) >= 6 else path[0]
        dv = np.array([cur[1] - back[1], cur[0] - back[0]], float)
        n_ = np.hypot(*dv)
        if n_ < 1e-6:
            dv = np.array([-1.0, 0.0])
        else:
            dv /= n_
        def ang(n):
            w = np.array([n[1] - cur[1], n[0] - cur[0]], float)
            w /= (np.hypot(*w) or 1.0)
            return -float(dv[0] * w[0] + dv[1] * w[1])
        nxt = min(cands, key=ang)
        path.append(nxt)
        seen.add(nxt)
        cur = nxt
    rest = pix - seen
    if rest:
        lab = {}
        comps = []
        for p0 in list(rest):
            if p0 in lab:
                continue
            stack = [p0]
            lab[p0] = len(comps)
            comp = [p0]
            while stack:
                c = stack.pop()
                for n in _nbrs(c, rest):
                    if n not in lab:
                        lab[n] = len(comps)
                        stack.append(n)
                        comp.append(n)
            comps.append(comp)
        path_xy = np.array([[p[1], p[0]] for p in path], float)
        ptree = cKDTree(path_xy)
        detours = []
        for comp in comps:
            if len(comp) < 4:
                continue
            cxy = np.array([[p[1], p[0]] for p in comp], float)
            dmin, imin = ptree.query(cxy, k=1)
            k = int(np.argmin(dmin))
            attach_idx = int(imin[k])
            entry = comp[k]
            far = max(comp, key=lambda p: (p[1] - entry[1]) ** 2 + (p[0] - entry[0]) ** 2)
            sub = set(comp)
            br = _bfs_path(sub, entry, far)
            if len(br) < 2:
                continue
            detours.append((attach_idx, br))
        detours.sort(key=lambda t: (-t[0], -t[1][-1][1]))
        for attach_idx, br in detours:
            path = path[:attach_idx + 1] + br + br[-2::-1] + path[attach_idx + 1:]
    chain = []
    for y, x in path:
        px, py = x / S, y / S
        if chain and math.hypot(px - chain[-1][0], py - chain[-1][1]) < 1.5:
            continue
        r = float(dt[y, x]) / S + 1.7
        chain.append([round(px, 1), round(py, 1), round(max(r, 1.4), 1)])
    if not chain:
        chain = [[round(start[1] / S, 1), round(start[0] / S, 1), 3.0]]
    return chain, dt


def build_strokes(mask, mode, warn):
    comps = components(mask)
    if not comps:
        return []
    big_area = comps[0][0]
    body = comps[0][1]
    strokes = []
    chain, _ = pen_path(body, mode, warn)
    if chain:
        strokes.append(chain)
    marks = []
    for a, cm in comps[1:]:
        yy, xx = np.nonzero(cm)
        cx, cy = xx.mean() / S, yy.mean() / S
        r = math.sqrt(a / math.pi) / S + 1.2
        marks.append([round(cx, 1), round(cy, 1), round(max(r, 1.4), 1)])
    marks.sort(key=lambda d: -d[0])
    for m in marks:
        strokes.append([m])
    if len(comps) > 1 and comps[1][0] > 0.35 * big_area:
        warn.append('جزء ثانٍ كبير (%.0f وحدة²) عُومل كعلامة' % (comps[1][0] / (S * S)))
    return strokes


'''
s = s[:start] + new + s[end:]
s = s.replace("""        warn = []
        warn_con = []
        iso_wp = to_bbox_space(wps, iso_body_bbox)
        iso_strokes = build_strokes(iso_mask, iso_wp, warn)""","""        warn = []
        warn_con = []
        mode = START_MODE.get(L['id'], 'topright')
        iso_strokes = build_strokes(iso_mask, mode, warn)""")
s = s.replace("""        con_wp = []
        for stroke in iso_wp:
            con_wp.append([(a_con[0] + k * (u - a_iso[0]) + dx,
                            a_con[1] + k * (v - a_iso[1]) + dy) for u, v in stroke])
        con_strokes = build_strokes(con_mask, con_wp, warn_con)""","""        con_strokes = build_strokes(con_mask, mode, warn_con)""")
s = s.replace("        iso_wp = to_bbox_space(wps, iso_body_bbox)\n", "")
open(p,'w',encoding='utf-8').write(s)
print('patched')
