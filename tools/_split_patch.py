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
        mid = rows[int(len(rows) * 0.35):]
        neck = min(mid, key=lambda r: widths[r])
        if widths[neck] < 0.62 * max(widths.values()):
            cut = dot.copy()
            cut[:neck, :] = False
            body = body | cut
            dot = dot & ~cut
    if not dot.any():
        return mask, None
    return body, dot


