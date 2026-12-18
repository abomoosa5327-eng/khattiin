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
    while len(odd) >= 2:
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
