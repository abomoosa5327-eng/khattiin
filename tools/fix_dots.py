# -*- coding: utf-8 -*-
"""ضبط نقط الحروف على العدد المطبوع في الكراسة.

المشكلة: في dabs كانت النقط مكرّرة أو زائدة أو ناقصة، فيظهر للطالب عدد نقط
مخالف للمطبوع (مثلًا الشين ٦ نقط بدل ٣، والباء ٢ بدل ١).

الطريقة:
 1. حذف النقط المتطابقة/المتقاربة (أقل من 4 وحدات).
 2. لو العدد أكبر من المطلوب: يُختار العدد المطلوب من النقط الواقعة في الجهة
    الصحيحة (فوق/تحت الجسم) بحيث تكون أقرب مجموعة لبعضها.
 3. لو العدد أقل من المطلوب: تُضاف نقطة على استقامة الموجود بنفس التباعد
    (إكمال صف النقط، لا اختراع شكل).

العدد المطبوع والجهة مأخوذان من كراسة الخطاط (docs/*-strokes.md).
"""
import json, re, math, itertools

# العدد المطبوع للنقط في الشكل المفرد، وجهتها بالنسبة للجسم
DOTS = {
    'ba': (1, 'below'), 'ta': (2, 'above'), 'tha': (3, 'above'),
    'jeem': (1, 'below'), 'hah': (0, None), 'khah': (1, 'above'),
    'dal': (0, None), 'dhal': (1, 'above'), 'ra': (0, None), 'zay': (1, 'above'),
    'seen': (0, None), 'sheen': (3, 'above'), 'sad': (0, None), 'dad': (1, 'above'),
    'tah': (0, None), 'zah': (1, 'above'), 'ayn': (0, None), 'ghayn': (1, 'above'),
    'fa': (1, 'above'), 'qaf': (2, 'above'), 'kaf': (0, None), 'lam': (0, None),
    'meem': (0, None), 'noon': (1, 'above'), 'hah2': (0, None), 'waw': (0, None),
    'ya': (2, 'below'), 'alif': (0, None),
}


def body_center(dabs):
    pts = [p for d in dabs if len(d) > 1 for p in d]
    if not pts:
        return None
    return (sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts))


def fix(dabs, lid, form):
    want, side = DOTS.get(lid, (None, None))
    if want is None:
        return dabs, 'skip'
    dots = [d for d in dabs if len(d) == 1]
    body = [d for d in dabs if len(d) > 1]
    if not body:
        # شكل بلا مسار جسم (يُعالَج في con2.js) — لا نلمس نقطه
        return dabs, 'skip'
    orig = list(dots)
    changed = 'none'

    # 1) حذف المتطابق/المتقارب
    kept = []
    for d in dots:
        if not any(math.dist(d[0][:2], k[0][:2]) < 4 for k in kept):
            kept.append(d)
    if len(kept) != len(dots):
        changed = 'dedupe'
    dots = kept

    c = body_center(body)
    if c and side:
        right = [d for d in dots if (d[0][1] < c[1]) == (side == 'above')]
        if len(right) >= want:
            dots = right
        elif not right:
            dots = orig

    # 2) زيادة: اختيار أقرب مجموعة
    if len(dots) > want:
        if want == 0:
            dots = []
        else:
            best, bs = None, None
            for comb in itertools.combinations(dots, want):
                s = sum(math.dist(a[0][:2], b[0][:2])
                        for a, b in itertools.combinations(comb, 2))
                if bs is None or s < bs:
                    best, bs = list(comb), s
            dots = best
        changed = 'trim'

    # 3) نقص: إكمال الصف
    elif len(dots) < want:
        if dots:
            base = sorted(dots, key=lambda d: d[0][0])
            while len(dots) < want:
                if len(base) >= 2:
                    dx = base[-1][0][0] - base[-2][0][0]
                    dy = base[-1][0][1] - base[-2][0][1]
                else:
                    dx, dy = 10.0, 0.0
                dots = dots + [[[base[-1][0][0] + dx, base[-1][0][1] + dy, base[-1][0][2]]]]
                base = dots
        elif c:
            # لا توجد أي نقطة في البيانات: تُوضع فوق منتصف أعلى الجسم
            top = min(p[1] for d in body for p in d)
            xs = [p[0] for d in body for p in d]
            dots = [[[(min(xs) + max(xs)) / 2.0, top - 7.0, 2.0]]]
        changed = 'add'

    return body + dots, changed


def load(path, name):
    raw = open(path, encoding='utf-8').read()
    m = re.search(r'const %s\s*=\s*(\[.*?\]|\{.*\});' % name, raw, re.S)
    return raw, m, json.loads(m.group(1))


def save(path, raw, m, data, compact):
    body = json.dumps(data, ensure_ascii=False,
                      separators=(',', ':') if compact else None,
                      indent=None if compact else 1)
    open(path, 'w', encoding='utf-8').write(raw[:m.start(1)] + body + raw[m.end(1):])


def main():
    log = []
    raw, m, letters = load('src/letters.js', 'LETTERS')
    for L in letters:
        for form in ('iso', 'con'):
            v = L.get(form)
            if isinstance(v, dict) and isinstance(v.get('dabs'), list):
                v['dabs'], ch = fix(v['dabs'], L['id'], form)
                if ch not in ('none', 'skip'):
                    log.append(('letters', L['id'], form, ch))
    save('src/letters.js', raw, m, letters, compact=False)

    raw, m, paths = load('src/paths.js', 'PATHS')
    for script in paths:
        for lid in paths[script]:
            for form in paths[script][lid]:
                node = paths[script][lid][form]
                if isinstance(node, dict) and isinstance(node.get('dabs'), list):
                    node['dabs'], ch = fix(node['dabs'], lid, form)
                    if ch not in ('none', 'skip'):
                        log.append((script, lid, form, ch))
    save('src/paths.js', raw, m, paths, compact=True)
    for row in log:
        print(*row)


if __name__ == '__main__':
    main()
