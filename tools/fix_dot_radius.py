# -*- coding: utf-8 -*-
"""يضبط نصف قطر النقط على متوسط نصف قطر جسم الحرف نفسه (بدل قيم متضخمة)."""
import re, json, statistics


def load(path, name, pat):
    raw = open(path, encoding='utf-8').read()
    return raw, json.loads(re.search(pat % name, raw, re.S).group(1))


def fix(holder):
    dabs = holder.get('dabs') or []
    body = [p[2] for d in dabs if len(d) > 1 for p in d]
    dots = [d for d in dabs if len(d) == 1]
    if not body or not dots:
        return 0
    med = statistics.median(body)
    n = 0
    for d in dots:
        if d[0][2] > med * 1.1:
            d[0][2] = round(med, 2)
            n += 1
    return n


def main():
    changed = 0
    for path, name, pat in (
        ('src/letters.js', 'LETTERS', r'const %s\s*=\s*(\[.*?\]);'),
        ('src/paths.js', 'PATHS', r'const %s\s*=\s*(\{.*\});'),
    ):
        raw, data = load(path, name, pat)
        items = []
        if name == 'LETTERS':
            items = [l.get('iso') for l in data if isinstance(l.get('iso'), dict)]
        else:
            for sc in data.values():
                for lid in sc.values():
                    if isinstance(lid.get('iso'), dict):
                        items.append(lid['iso'])
        for h in items:
            changed += fix(h)
        out = raw[:raw.index('const %s' % name)] + 'const %s = ' % name + json.dumps(
            data, ensure_ascii=False, indent=2 if name == 'LETTERS' else None,
            separators=None if name == 'LETTERS' else (',', ':')) + ';\n'
        open(path, 'w', encoding='utf-8').write(out)
    print('dot radii clamped:', changed)


if __name__ == '__main__':
    main()
