# -*- coding: utf-8 -*-
"""جدول الحروف: البداية، الاتجاه، عدد الضربات، عدد النقط، ومقارنة بصفحة الكراسة."""
import re, json, sys, math

NK_PAGE = {'alif': 7, 'ba': 8, 'ta': 8, 'tha': 8, 'jeem': 9, 'hah': 9, 'khah': 9,
           'dal': 10, 'dhal': None, 'ra': 11, 'zay': 11, 'seen': 12, 'sheen': 12,
           'sad': 13, 'dad': 13, 'tah': 14, 'zah': 14, 'ayn': 15, 'ghayn': 15,
           'fa': 16, 'qaf': 17, 'kaf': 18, 'lam': 19, 'meem': 20, 'noon': 21,
           'hah2': 22, 'waw': 23, 'ya': 24}
RQ_PAGE = {'alif': 7, 'ba': 8, 'ta': 8, 'tha': 8, 'jeem': 9, 'hah': 9, 'khah': 9,
           'dal': 10, 'dhal': 10, 'ra': 11, 'zay': 11, 'seen': 12, 'sheen': 12,
           'sad': 13, 'dad': 13, 'tah': 14, 'zah': 14, 'ayn': 15, 'ghayn': 15,
           'fa': 16, 'qaf': 17, 'kaf': 18, 'lam': 19, 'meem': 20, 'noon': 21,
           'hah2': 22, 'waw': 23, 'ya': 24}


def load(path, name, pat):
    raw = open(path, encoding='utf-8').read()
    return json.loads(re.search(pat % name, raw, re.S).group(1))


def main():
    L = load('src/letters.js', 'LETTERS', r'const %s\s*=\s*(\[.*?\]);')
    P = load('src/paths.js', 'PATHS', r'const %s\s*=\s*(\{.*\});')
    src = open('tools/rebuild_paths.py', encoding='utf-8').read().split('def main(')[0]
    ns = {}
    exec(compile(src, 'rb', 'exec'), ns)
    start = ns['START']
    stages_tbl = ns['STAGES']
    AR = {'top': 'أعلى', 'top-right': 'أعلى-يمين', 'top-left': 'أعلى-يسار',
          'left': 'يسار', 'bottom-right': 'أسفل-يمين', 'bottom-left': 'أسفل-يسار'}
    rows = ['| # | الحرف | الخط | الصفحة | البداية | اتجاه أول مرحلة | مراحل الكراسة | حركات القلم | النقط | أقصى فجوة بين المراحل | نقاط كل مرحلة |',
            '|---|-------|------|--------|---------|-----------------|----------------|--------------|-------|------------------------|-----------------|']
    i = 0
    for script in ('naskh', 'ruq'):
        for letter in L:
            lid = letter['id']
            dabs = None
            if script in P and lid in P[script] and isinstance(P[script][lid].get('iso'), dict):
                dabs = P[script][lid]['iso'].get('dabs')
            if not dabs and script == 'naskh' and isinstance(letter.get('iso'), dict):
                dabs = letter['iso'].get('dabs')
            if not dabs:
                continue
            i += 1
            dots = sum(len(d) for d in dabs if len(d) == 1)
            body = [d for d in dabs if len(d) > 1]
            pts = sum(len(d) for d in body)
            page = (NK_PAGE if script == 'naskh' else RQ_PAGE).get(lid)
            d0 = body[0] if body else []
            if len(d0) > 1:
                dx = d0[-1][0] - d0[0][0]; dy = d0[-1][1] - d0[0][1]
                vert = 'لأسفل' if dy > 2 else ('لأعلى' if dy < -2 else 'أفقي')
                horiz = 'يمين' if dx > 2 else ('يسار' if dx < -2 else '')
                direction = (vert + ' ' + horiz).strip()
            else:
                direction = '—'
            gap = 0.0
            for a, b in zip(body, body[1:]):
                gap = max(gap, math.dist(a[-1][:2], b[0][:2]))
            rows.append('| %d | %s | %s | %s | %s | %s | %d | %d | %d | %.2f | %s |' % (
                i, letter['ch'], 'نسخ' if script == 'naskh' else 'رقعة',
                ('ص%d' % page) if page else 'لا صفحة',
                AR.get(start.get(lid, 'top-right'), start.get(lid, 'top-right')), direction,
                stages_tbl[script].get(lid, len(body)), 1 + dots, dots, gap,
                '، '.join(str(len(d)) for d in body)))
    out = '/workspace/out/phase1/letters-table.md'
    open(out, 'w', encoding='utf-8').write('# جدول الحروف — البداية والاتجاه وعدد الضربات\n\n' + '\n'.join(rows) + '\n')
    print(out, len(rows) - 2, 'rows')


if __name__ == '__main__':
    main()
