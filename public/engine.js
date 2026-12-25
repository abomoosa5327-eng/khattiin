/* خطِّين — المحرّك: كل حرف وكل كلمة لهما مسار قلم واحد يستعمله العرض والتتبّع والتقييم */
'use strict';
const KE = (() => {
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const ease = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
  const soft = x => { x = clamp(x, 0, 1); return .55 * x + .45 * x * x * (3 - 2 * x); };

  /* ---------- بناء الهدف (حرف أو كلمة) ---------- */
  const cache = new Map();
  function target(script, key) {
    const id = script + '|' + key;
    if (cache.has(id)) return cache.get(id);
    const it = KD.items[script][key]; if (!it) return null;
    const T = { id, script, key, box: it.b, pieces: [], strokes: [], steps: [] };
    const body = [], marks = [];
    for (const [name, dx, dy] of it.g) {
      const G = KD.glyphs[script][name], m = new DOMMatrix([1, 0, 0, 1, dx, dy]);
      if (G.b) {
        const p = new Path2D(); p.addPath(new Path2D(G.b), m);
        const pc = { path: p, strokes: [], body: true };
        T.pieces.push(pc);
        for (const k of G.k) {
          const pts = []; for (let i = 0; i < k.p.length; i += 3) pts.push([k.p[i] + dx, k.p[i + 1] + dy, Math.max(k.p[i + 2], 6)]);
          body.push({ pts, cuts: k.s, piece: pc });
        }
      }
      for (const d of G.d || []) {
        const p = new Path2D(); p.addPath(new Path2D(d.p), m);
        const pc = { path: p, strokes: [], body: false, c: [d.c[0] + dx, d.c[1] + dy], r: d.r, n: d.n || 1 };
        T.pieces.push(pc);
        const [x0, y0, x1, y1] = d.l, n = 8, pts = [];
        if (d.v) { const v = d.v; for (let i = 0; i < 13; i++) { const a = i < 6 ? 0 : 2, f = i < 6 ? i / 6 : (i - 6) / 6; pts.push([v[a] + (v[a + 2] - v[a]) * f + dx, v[a + 1] + (v[a + 3] - v[a + 1]) * f + dy, d.r * .5]); } }
        else for (let i = 0; i < n; i++) pts.push([x0 + (x1 - x0) * i / (n - 1) + dx, y0 + (y1 - y0) * i / (n - 1) + dy, d.r * 1.15]);
        marks.push({ pts, cuts: [pts.length - 1], piece: pc, dot: true });
      }
    }
    marks.sort((a, b) => b.piece.c[0] - a.piece.c[0]);
    let off = 0;
    for (const s of [...body, ...marks]) {
      s.arc = [0]; for (let i = 1; i < s.pts.length; i++) s.arc.push(s.arc[i - 1] + Math.hypot(s.pts[i][0] - s.pts[i - 1][0], s.pts[i][1] - s.pts[i - 1][1]));
      s.len = s.arc[s.arc.length - 1]; s.i = T.strokes.length; s.off = off; off += s.pts.length; s.from = s.piece.strokes.reduce((a, q) => a + q.pts.length, 0); s.piece.strokes.push(s); T.strokes.push(s);
      if (s.dot) {
        const last = T.steps[T.steps.length - 1];
        if (last && last.dot) last.parts.push(s.i); else T.steps.push({ dot: true, stroke: s.i, a: 0, b: s.pts.length - 1, parts: [s.i] });
      } else {
        let a = 0; s.cuts.forEach((b, i) => { if (i === s.cuts.length - 1) b = s.pts.length - 1; if (b > a) { T.steps.push({ stroke: s.i, a, b }); a = b; } });
      }
    }
    for (const st of T.steps) st.dir = st.dot ? 'dots' : direction(T.strokes[st.stroke].pts.slice(st.a, st.b + 1));
    /* الحرف المنفصل الذي لا ينزل عن السطر يجلس عليه، فلا يظهر معلّقًا فوقه */
    T.line = 0; if (/_iso$/.test(key)) { let b = -1e9; for (const s of T.strokes) if (!s.dot) for (const p of s.pts) b = Math.max(b, p[1] + p[2]); if (b < 0) T.line = b; }
    T.word = !/_/.test(key); cache.set(id, T); return T;
  }
  function direction(p) {
    const a = p[0], b = p[p.length - 1], dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy);
    let L = 0; for (let i = 1; i < p.length; i++) L += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
    if (d < L * .45) return 'turn';
    const q = Math.round(Math.atan2(dy, dx) / (Math.PI / 4));
    return ({ 0: 'r', 1: 'dr', 2: 'd', 3: 'dl', 4: 'l', '-4': 'l', '-3': 'ul', '-2': 'u', '-1': 'ur' })[q];
  }

  /* ---------- خريطة الزمن: كل نقطة من الحبر تعرف متى يمرّ بها القلم ---------- */
  const N = 210;
  function pieceMap(pc) {
    if (pc.map) return pc.map;
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; const P = [];
    for (const s of pc.strokes) for (const p of s.pts) { P.push(p); x0 = Math.min(x0, p[0] - p[2]); y0 = Math.min(y0, p[1] - p[2]); x1 = Math.max(x1, p[0] + p[2]); y1 = Math.max(y1, p[1] + p[2]); }
    const pad = pc.body ? 70 : 40; x0 -= pad; y0 -= pad; x1 += pad; y1 += pad;
    const c = Math.max(x1 - x0, y1 - y0) / N, W = Math.ceil((x1 - x0) / c), H = Math.ceil((y1 - y0) / c);
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d', { willReadFrequently: true });
    g.setTransform(1 / c, 0, 0, 1 / c, -x0 / c, -y0 / c); g.fill(pc.path); g.lineWidth = c * 3.2; g.stroke(pc.path);
    const A = g.getImageData(0, 0, W, H), t = new Float32Array(W * H).fill(1e6), n = P.length;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x; if (A.data[i * 4 + 3] < 8) continue;
      const px = x0 + (x + .5) * c, py = y0 + (y + .5) * c; let best = 1e9, bi = 0, hit = -1, pd = 1e9;
      for (let k = 0; k < n; k++) { const q = P[k], d = Math.hypot(px - q[0], py - q[1]) - q[2] * 1.06 - 3; if (d <= 0) { hit = k && pd < 1e8 ? k - 1 + pd / (pd - d) : 0; break; } pd = d; if (d < best) { best = d; bi = k; } }
      t[i] = hit < 0 ? bi : hit;
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
    return pc.map = { t, W, H, x0, y0, c, cv, g, img: g.createImageData(W, H), last: -1 };
  }
  let tmp;
  function inkPiece(ctx, pc, upto, color, vp) {          /* upto: عدد العيّنات المرسومة */
    const total = pc.strokes.reduce((a, s) => a + s.pts.length, 0);
    if (upto <= 0) return;
    if (upto >= total - .01) { ctx.save(); ctx.translate(vp.ox, vp.oy); ctx.scale(vp.s, vp.s); ctx.fillStyle = color; ctx.fill(pc.path); ctx.restore(); return; }
    const m = pieceMap(pc);
    if (m.last !== upto) { const d = m.img.data; for (let i = 0, L = m.t.length; i < L; i++) d[i * 4 + 3] = clamp((upto - m.t[i]) * 1.4 + .5, 0, 1) * 255; m.g.putImageData(m.img, 0, 0); m.last = upto; }
    const X = Math.floor(vp.ox + m.x0 * vp.s), Y = Math.floor(vp.oy + m.y0 * vp.s), w = Math.ceil(m.W * m.c * vp.s) + 2, h = Math.ceil(m.H * m.c * vp.s) + 2;
    tmp = tmp || document.createElement('canvas'); const k = vp.k || 1, tw = Math.ceil(w * k), th = Math.ceil(h * k);
    if (tmp.width < tw || tmp.height < th) { tmp.width = Math.max(tmp.width, tw); tmp.height = Math.max(tmp.height, th); }
    const g = tmp.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, tmp.width, tmp.height);
    g.setTransform(k, 0, 0, k, 0, 0); g.imageSmoothingQuality = 'high'; g.drawImage(m.cv, vp.ox + m.x0 * vp.s - X, vp.oy + m.y0 * vp.s - Y, m.W * m.c * vp.s, m.H * m.c * vp.s);
    g.globalCompositeOperation = 'source-in'; g.translate(vp.ox - X, vp.oy - Y); g.scale(vp.s, vp.s); g.fillStyle = color; g.fill(pc.path);
    ctx.drawImage(tmp, 0, 0, tw, th, X, Y, w, h);
  }

  /* ---------- وضع الحرف داخل السبورة ---------- */
  function fit(T, W, H, o = {}) {
    const [x0, y0, x1, y1] = T.box, w = x1 - x0, h = y1 - y0, top = o.top ?? .16, bot = o.bottom ?? .14, side = o.side ?? .17;
    const s = Math.min(W * (1 - 2 * side) / w, H * (1 - top - bot) / h, (o.cap ?? .00118) * Math.min(W, H));
    return { s, ox: W / 2 - (x0 + x1) / 2 * s, oy: H * (top + (1 - top - bot) / 2) - (y0 + y1) / 2 * s, W, H, k: o.k || 1 };
  }

  /* ---------- أسهم الخطوات تُحسب من شكل الحرف نفسه ---------- */
  function guides(T) {
    if (T.guides) return T.guides;
    const S = 6, [bx0, by0, bx1, by1] = T.box, pad = 170, cv = document.createElement('canvas'); cv.width = Math.ceil((bx1 - bx0 + 2 * pad) / S); cv.height = Math.ceil((by1 - by0 + 2 * pad) / S);
    const g = cv.getContext('2d', { willReadFrequently: true }); g.setTransform(1 / S, 0, 0, 1 / S, (pad - bx0) / S, (pad - by0) / S); for (const p of T.pieces) g.fill(p.path);
    const D = g.getImageData(0, 0, cv.width, cv.height).data, busy = new Uint8Array(cv.width * cv.height);
    for (let i = 0; i < busy.length; i++) busy[i] = D[i * 4 + 3] > 60 ? 1 : 0;
    const at = (x, y) => { const a = Math.round((x + pad - bx0) / S), b = Math.round((y + pad - by0) / S); return a < 0 || b < 0 || a >= cv.width || b >= cv.height ? 1 : busy[b * cv.width + a]; };
    const near = (x, y, r) => { let c = 0; for (let a = 0; a < 8; a++) c += at(x + r * Math.cos(a * .785), y + r * Math.sin(a * .785)); return c + at(x, y) * 3; };
    const mark = (x, y, r) => { const a = Math.round((x + pad - bx0) / S), b = Math.round((y + pad - by0) / S), q = Math.ceil(r / S); for (let j = -q; j <= q; j++) for (let i = -q; i <= q; i++) if (i * i + j * j <= q * q) { const X = a + i, Y = b + j; if (X >= 0 && Y >= 0 && X < cv.width && Y < cv.height) busy[Y * cv.width + X] = 1; } };
    const out = [];
    T.steps.forEach((st, n) => {
      if (st.dot) { const c = T.strokes[st.parts[0]].piece; let best = null; for (let a = 0; a < 12; a++) { const R = c.r + 58, x = c.c[0] + R * Math.cos(a * .5236), y = c.c[1] + R * Math.sin(a * .5236), v = near(x, y, 32) + near(x, y, 18) + (a > 3 && a < 9 ? .1 : 0); if (!best || v < best.v) best = { v, x, y }; } out.push({ dot: true, n, badge: [best.x, best.y] }); mark(best.x, best.y, 34); return; }
      const P = T.strokes[st.stroke].pts.slice(st.a, st.b + 1), m = P.length, nrm = P.map((p, i) => { const a = P[Math.max(0, i - 3)], b = P[Math.min(m - 1, i + 3)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [-dy / l, dx / l]; });
      let best = null;
      for (const side of [1, -1]) for (const gap of [40, 54]) {
        let q = P.map((p, i) => [p[0] + nrm[i][0] * side * (p[2] + gap), p[1] + nrm[i][1] * side * (p[2] + gap)]);
        for (let k = 0; k < 6; k++) q = q.map((p, i) => i && i < m - 1 ? [(q[i - 1][0] + 2 * p[0] + q[i + 1][0]) / 4, (q[i - 1][1] + 2 * p[1] + q[i + 1][1]) / 4] : p);
        /* أطول جزء خالٍ */
        let a = 0, run = [0, -1]; const free = q.map(p => near(p[0], p[1], 20) <= 1);
        for (let i = 0; i <= m; i++) if (i === m || !free[i]) { if (i - 1 - a > run[1] - run[0]) run = [a, i - 1]; a = i + 1; }
        const lean = nrm.reduce((a, n) => a + (n[0] * .8 + n[1] * .6) * side, 0) / m, v = (run[1] - run[0]) / m - (gap > 45 ? .06 : 0) - lean * .22; if (!best || v > best.v) best = { v, q: q.slice(run[0], run[1] + 1) };
      }
      let q = best.q; if (q.length > 6) { const c = Math.floor(q.length * .06); q = q.slice(c, q.length - c); }
      let L = 0; for (let i = 1; i < q.length; i++) L += Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1]);
      const e = { n, line: L > 70 ? q : null }; const s0 = P[0], ref = e.line ? q[0] : [s0[0], s0[1]]; let bb = null;
      for (const R of [44, 62, 84]) for (let a = 0; a < 16; a++) { const x = ref[0] + R * Math.cos(a * .3927), y = ref[1] + R * Math.sin(a * .3927), dirn = e.line && q[2] ? -((x - ref[0]) * (q[2][0] - q[0][0]) + (y - ref[1]) * (q[2][1] - q[0][1])) / R / 40 : 0, v = near(x, y, 30) * 1.2 + near(x, y, 16) - dirn + R / 90; if (!bb || v < bb.v) bb = { v, x, y }; }
      e.badge = [bb.x, bb.y]; mark(bb.x, bb.y, 34); if (e.line) for (const p of q) mark(p[0], p[1], 12); out.push(e);
    });
    return T.guides = out;
  }
  function arrow(ctx, line, u, vp, color) {
    const n = Math.max(2, Math.round(line.length * u)), q = line.slice(0, n).map(p => [vp.ox + p[0] * vp.s, vp.oy + p[1] * vp.s]), k = Math.min(vp.W, vp.H) / 1080;
    ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = Math.max(2, 8 * k); ctx.lineCap = ctx.lineJoin = 'round'; ctx.beginPath(); q.forEach((p, i) => i ? ctx.lineTo(...p) : ctx.moveTo(...p)); ctx.stroke();
    const e = q[q.length - 1], b = q[Math.max(0, q.length - 4)], a = Math.atan2(e[1] - b[1], e[0] - b[0]), h = Math.max(8, 25 * k); ctx.beginPath(); ctx.moveTo(e[0] + h * Math.cos(a + 2.5), e[1] + h * Math.sin(a + 2.5)); ctx.lineTo(...e); ctx.lineTo(e[0] + h * Math.cos(a - 2.5), e[1] + h * Math.sin(a - 2.5)); ctx.stroke(); ctx.restore();
  }
  function badge(ctx, p, txt, vp, o) {
    const k = Math.min(vp.W, vp.H) / 1080, r = Math.max(10, 27 * k), x = vp.ox + p[0] * vp.s, y = vp.oy + p[1] * vp.s;
    ctx.save(); ctx.globalAlpha *= o.alpha ?? 1; ctx.beginPath(); ctx.arc(x, y, r + Math.max(2, 5 * k), 0, 7); ctx.fillStyle = o.ring; ctx.fill(); ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fillStyle = o.fill; ctx.fill(); ctx.fillStyle = '#fff'; ctx.font = `700 ${r * 1.2}px "Readex Pro",sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(txt, x, y + r * .06); ctx.restore();
  }

  /* ---------- القلم ---------- */
  function pen(ctx, x, y, size, left) {
    const k = size / 1080; ctx.save(); ctx.translate(x, y); ctx.rotate((left ? 128 : 52) * Math.PI / 180); if (left) ctx.scale(1, -1); ctx.scale(k, k);
    const G = (r, c) => { const g = ctx.createLinearGradient(0, -r, 0, r); c.forEach(([o, q]) => g.addColorStop(o, q)); return g; }, poly = (p, f) => { ctx.beginPath(); p.forEach((q, i) => i ? ctx.lineTo(...q) : ctx.moveTo(...q)); ctx.closePath(); ctx.fillStyle = f; ctx.fill(); };
    ctx.save(); ctx.translate(16, 24); ctx.globalAlpha = .1; poly([[0, 0], [60, 22], [92, 36], [1900, 36], [1900, -36], [92, -36]], '#0b1d08'); ctx.restore();
    poly([[0, -5], [0, 6], [34, 15], [34, -15]], G(15, [[0, '#484a50'], [.4, '#26282e'], [1, '#0e0f12']]));
    poly([[32, -17], [32, 17], [92, 31], [92, -31]], G(31, [[0, '#cdd0d6'], [.35, '#fafafc'], [1, '#9699a0']]));
    poly([[92, -34], [92, 34], [1900, 34], [1900, -34]], G(34, [[0, '#184216'], [.3, '#427a3a'], [.55, '#20521c'], [1, '#0c260a']]));
    poly([[92, -34], [92, 34], [112, 34], [112, -34]], G(34, [[0, '#96742c'], [.3, '#e4c474'], [1, '#6e521a']])); ctx.restore();
  }

  /* ---------- خط الزمن ---------- */
  function timeline(T, o = {}) {
    if (T.tl && !o.fresh) return T.tl;
    const w = T.box[2] - T.box[0], h = T.box[3] - T.box[1], sc = Math.min(700 / w, 740 / h, 1.27), ev = []; let t = .5;
    T.strokes.forEach((s, i) => { if (i) t += s.dot ? .42 : T.strokes[i - 1].piece !== s.piece && T.steps.length > 8 ? .22 : .45; const d = s.dot ? .4 : Math.max(.5, s.len * sc / 235); ev.push({ s, t, d }); t += d; });
    return T.tl = { ev, end: t + .35, hold: t + 1.7 };
  }
  const idx = (s, u) => { const L = u * s.len; let a = 0, b = s.arc.length - 1; while (b - a > 1) { const m = (a + b) >> 1; s.arc[m] <= L ? a = m : b = m; } return a + (s.arc[b] > s.arc[a] ? clamp((L - s.arc[a]) / (s.arc[b] - s.arc[a]), 0, 1) : 0); };
  const pt = (s, i) => { const a = Math.floor(clamp(i, 0, s.pts.length - 1)), b = Math.min(a + 1, s.pts.length - 1), f = i - a; return [s.pts[a][0] + (s.pts[b][0] - s.pts[a][0]) * f, s.pts[a][1] + (s.pts[b][1] - s.pts[a][1]) * f]; };
  /* حالة الرسم عند اللحظة t */
  function state(T, t) {
    const { ev } = timeline(T), prog = T.strokes.map(() => 0); let p = null, down = false, cur = -1, speed = 0, thick = 0;
    for (let i = 0; i < ev.length; i++) {
      const { s, t: t0, d } = ev[i], u = (t - t0) / d; if (u <= 0) { if (i && t > ev[i - 1].t + ev[i - 1].d) { const a = pt(ev[i - 1].s, 1e9), b = pt(s, 0), e = ease((t - ev[i - 1].t - ev[i - 1].d) / (t0 - ev[i - 1].t - ev[i - 1].d)); p = [a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e - Math.sin(Math.PI * e) * 38]; } break; }
      const v = soft(u); prog[i] = u >= 1 ? s.pts.length : idx(s, v) + .5;
      if (u < 1) { p = pt(s, idx(s, v)); down = true; cur = i; speed = .55 + .45 * 6 * u * (1 - u); thick = s.pts[Math.floor(idx(s, v))][2]; }
    }
    let step = -1; T.steps.forEach((st, n) => { const q = prog[st.stroke]; if (q > st.a + .6) step = n; });
    if (!p) { if (t < ev[0].t) p = pt(ev[0].s, 0); else if (t > ev[ev.length - 1].t + ev[ev.length - 1].d) p = pt(ev[ev.length - 1].s, 1e9); }
    return { prog, p, down, cur, step, speed, thick };
  }
  function drawInk(ctx, T, prog, vp, color) { for (const pc of T.pieces) { let up = 0; for (const s of pc.strokes) { up += Math.min(prog[s.i], s.pts.length); if (prog[s.i] < s.pts.length) break; } inkPiece(ctx, pc, up, color, vp); } }
  function ghost(ctx, T, vp, color) { ctx.save(); ctx.translate(vp.ox, vp.oy); ctx.scale(vp.s, vp.s); ctx.fillStyle = color; for (const p of T.pieces) ctx.fill(p.path); ctx.restore(); }

  /* ================= التقييم ================= */
  const resample = (p, step) => { const o = [p[0].slice(0, 2)]; let acc = 0; for (let i = 1; i < p.length; i++) { let a = p[i - 1], b = p[i], d = Math.hypot(b[0] - a[0], b[1] - a[1]); while (acc + d >= step && d > 0) { const f = (step - acc) / d; a = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]; o.push([a[0], a[1]]); d = Math.hypot(b[0] - a[0], b[1] - a[1]); acc = 0; } acc += d; } if (o.length === 1 && p.length > 1) o.push(p[p.length - 1].slice(0, 2)); return o; };
  const plen = p => { let l = 0; for (let i = 1; i < p.length; i++) l += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); return l; };
  const bb = p => { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const q of p) { a = Math.min(a, q[0]); b = Math.min(b, q[1]); c = Math.max(c, q[0]); d = Math.max(d, q[1]); } return [a, b, c, d]; };
  const med = a => { a = a.slice().sort((x, y) => x - y); return a.length ? a[a.length >> 1] : 0; };

  /* strokes: ضربات المتعلّم بوحدات الحرف [[x,y],...] */
  function evaluate(T, raw, o = {}) {
    const user = raw.filter(s => s.length); if (!user.length) return null;
    const B = T.strokes.filter(s => !s.dot), D = T.strokes.filter(s => s.dot), nib = med(B.flatMap(s => s.pts.map(p => p[2]))), diag = Math.hypot(T.box[2] - T.box[0], T.box[3] - T.box[1]);
    const M = []; B.forEach((s, si) => s.pts.forEach((p, i) => M.push({ x: p[0], y: p[1], r: p[2], s: si, i, a: s.arc[i] })));
    const mb = bb(M.map(p => [p.x, p.y])), mdiag = Math.hypot(mb[2] - mb[0], mb[3] - mb[1]);
    const dotR = D.length ? med(D.map(d => d.piece.r)) : nib;
    /* ١) فصل النقاط عن جسم الحرف */
    const ub0 = bb(user.flat()), ud = Math.hypot(ub0[2] - ub0[0], ub0[3] - ub0[1]) || 1, rel0 = clamp(ud / diag, .35, 3);
    /* إطار الكتابة: إمّا حدود ما كُتب، أو السبورة نفسها إن كان جزء ناقصًا؛ نأخذ الأقرب للنموذج */
    const ob = bb(T.strokes.flatMap(s => s.pts)); let k0 = clamp(Math.hypot(ob[2] - ob[0], ob[3] - ob[1]) / ud, .3, 3.5), ax = (ob[0] + ob[2]) / 2 - (ub0[0] + ub0[2]) / 2 * k0, ay = (ob[1] + ob[3]) / 2 - (ub0[1] + ub0[3]) / 2 * k0, rel = rel0;
    if (!o.free) { const all = user.flat(), st = Math.ceil(all.length / 90), A = T.strokes.flatMap(s => s.pts), cost = (k, x, y) => { let c = 0, n = 0; for (let i = 0; i < all.length; i += st) { let b = 80; for (let j = 0; j < A.length; j += 2) b = Math.min(b, Math.hypot(A[j][0] - all[i][0] * k - x, A[j][1] - all[i][1] * k - y)); c += b; n++; } return c / n; }; if (cost(1, 0, 0) < cost(k0, ax, ay) * .8) { k0 = 1; ax = ay = 0; rel = 1; } }
    const minB = Math.min(...B.map(s => s.len)), drawD = D.length ? Math.max(...D.map(d => Math.max(d.len, dotR * 1.4))) : nib * 1.6, lenMax = Math.max(drawD * 2.6, D.length ? minB * 1.1 : 0) * rel;
    const allL = user.reduce((a, s) => a + plen(s), 0), sumB = B.reduce((a, s) => a + s.len, 0);
    const isDot = s => { const q = bb(s), l = plen(s), dg = Math.hypot(q[2] - q[0], q[3] - q[1]); if (l > lenMax && dg > dotR * 2 * rel && !(D.length && l > dg * 1.9 && dg < dotR * 5 * rel)) return false; /* نقطة ملأها الكاتب بخربشة تبقى نقطة */ if (user.length === 1) return false;
      if (D.length && l < Math.min(minB * .3, dotR * 4) * rel && dg < dotR * 3.6 * rel && (allL - l) * k0 > .6 * sumB) return true;
      const c = [(q[0] + q[2]) / 2 * k0 + ax, (q[1] + q[3]) / 2 * k0 + ay]; let dD = 1e9, dB = 0; for (const d of D) dD = Math.min(dD, Math.max(0, Math.hypot(d.piece.c[0] - c[0], d.piece.c[1] - c[1]) - d.len * .3)); const st = Math.ceil(s.length / 8); let n = 0; for (let i = 0; i < s.length; i += st) { let b = 1e9; const x = s[i][0] * k0 + ax, y = s[i][1] * k0 + ay; for (const m of M) b = Math.min(b, Math.hypot(m.x - x, m.y - y)); dB += b; n++; } dB /= n;
      return D.length ? dD < dB * 1.15 || (l < dotR * 1.2 * rel && dB > nib) : dB > nib * 1.25 && l < nib * 5 * rel; };
    const span = s => { const q = bb(s); return Math.hypot(q[2] - q[0], q[3] - q[1]); }, main = user.reduce((a, s) => span(s) > span(a) ? s : a); /* أوسع خط هو جسم الحرف دائمًا */
    const dotSet = new Set(user.filter(s => s !== main && isDot(s))); let ink = user.filter(s => !dotSet.has(s)), dots = user.filter(s => dotSet.has(s)); if (!ink.length) { ink = user; dots = []; }
    /* ٢) محاذاة: موضع وحجم موحّد ثم ضبط دقيق */
    let U = ink.map(s => resample(s, 9 * rel)); const flat = U.flat(), ub = bb(flat), us = Math.hypot(ub[2] - ub[0], ub[3] - ub[1]) || 1;
    let k = clamp(mdiag / us, .3, 3.5), tx = (mb[0] + mb[2]) / 2 - (ub[0] + ub[2]) / 2 * k, ty = (mb[1] + mb[3]) / 2 - (ub[1] + ub[3]) / 2 * k;
    if (flat.length < 3 || us < mdiag * .06) return { total: 0, shape: 0, flow: 0, dots: D.length ? 0 : null, place: 0, notes: [['missing', T.steps.map((_, i) => i + 1)]], steps: [], align: { k: 1, tx: 0, ty: 0 }, off: [], dbg: {} };
    const mm = M.filter((_, i) => i % 2 === 0);
    const sub = flat.length > 160 ? flat.filter((_, i) => i % Math.ceil(flat.length / 160) === 0) : flat;
    const icp = (k, tx, ty) => { for (let it = 0; it < 7; it++) {
      const A = [];
      for (const p of sub) { const x = p[0] * k + tx, y = p[1] * k + ty; let b = null, bd = 1e9; for (const m of mm) { const d = Math.hypot(m.x - x, m.y - y); if (d < bd) { bd = d; b = m; } } A.push([p[0], p[1], b.x, b.y, 1 / (1 + (bd / 60) ** 2)]); }
      for (const m of mm) { let b = null, bd = 1e9; for (const p of sub) { const d = Math.hypot(m.x - p[0] * k - tx, m.y - p[1] * k - ty); if (d < bd) { bd = d; b = p; } } A.push([b[0], b[1], m.x, m.y, 1 / (1 + (bd / 60) ** 2)]); }
      let w = 0, a = 0, b = 0, c = 0, d = 0; for (const q of A) { w += q[4]; a += q[0] * q[4]; b += q[1] * q[4]; c += q[2] * q[4]; d += q[3] * q[4]; } a /= w; b /= w; c /= w; d /= w;
      let n = 0, e = 0; for (const q of A) { n += q[4] * ((q[0] - a) * (q[2] - c) + (q[1] - b) * (q[3] - d)); e += q[4] * ((q[0] - a) ** 2 + (q[1] - b) ** 2); }
      const k2 = clamp(e > 0 ? n / e : k, k * .85, k * 1.18); k = clamp(k2, .25, 4); tx = c - a * k; ty = d - b * k;
    }
      let c1 = 0, c2 = 0; for (const p of sub) { let b = 70; for (const m of mm) b = Math.min(b, Math.hypot(m.x - p[0] * k - tx, m.y - p[1] * k - ty)); c1 += b; } for (const m of mm) { let b = 70; for (const p of sub) b = Math.min(b, Math.hypot(m.x - p[0] * k - tx, m.y - p[1] * k - ty)); c2 += b; } return [k, tx, ty, c1 / sub.length + .6 * c2 / mm.length]; };
    { let r = icp(k, tx, ty); if (r[3] > 8) { const more = []; if (!o.free) more.push(icp(1, 0, 0)); if (T.word) for (const s of [1, clamp(1 / rel0, .5, 2)]) { more.push(icp(s, mb[2] - ub[2] * s, (mb[1] + mb[3]) / 2 - (ub[1] + ub[3]) / 2 * s)); more.push(icp(s, mb[0] - ub[0] * s, (mb[1] + mb[3]) / 2 - (ub[1] + ub[3]) / 2 * s)); } for (const m of more) if (m[3] < r[3] * .88) r = m; } [k, tx, ty] = r; }
    const al = p => [p[0] * k + tx, p[1] * k + ty]; U = ink.map(s => resample(s.map(al), 9)); const V = []; U.forEach((s, j) => s.forEach((p, i) => V.push({ x: p[0], y: p[1], j, i })));
    /* ٣) الشكل */
    const free = r => r * .16 + 3, off = V.map(v => { let d = 1e9; for (const m of M) d = Math.min(d, Math.hypot(m.x - v.x, m.y - v.y) - free(m.r)); return Math.max(0, d); });
    const miss = M.map(m => { let d = 1e9; for (const v of V) d = Math.min(d, Math.hypot(m.x - v.x, m.y - v.y)); return Math.max(0, d - free(m.r)); });
    const sig = clamp(mdiag * .044, 22, 34), avg = a => a.reduce((x, y) => x + y, 0) / a.length, q90 = a => a.slice().sort((x, y) => x - y)[Math.floor(a.length * .92)];
    const e = .3 * avg(off) + .3 * avg(miss) + .2 * q90(off) + .2 * q90(miss), cover = miss.filter(d => d < sig * 1.35).length / M.length, prec = off.filter(d => d < sig * 1.35).length / off.length, ratio = V.length * 9 / B.reduce((a, s) => a + s.len, 0);
    let shape = 100 * Math.exp(-((e / sig) ** 1.35) * .62) * Math.min(1, .35 + .65 * cover) * Math.min(1, .35 + .65 * prec); if (ratio > 1.55) shape *= Math.max(.2, (1.55 / ratio) ** 1.7);
    { const run = a => { const w = Math.max(5, Math.round(a.length * .09)); let s = 0, m = 0; a.forEach((v, i) => { s += v; if (i >= w) s -= a[i - w]; if (i >= w - 1) m = Math.max(m, s / w); }); return m; }; if (T.word && cover < .97) { const got = miss.filter(d => d < sig * 1.35), e2 = .3 * avg(off) + .3 * (got.length ? avg(got) : 99) + .4 * q90(off); shape = 100 * Math.exp(-((e2 / sig) ** 1.35) * .62) * Math.min(1, .2 + .8 * prec) * Math.exp(-((run(off) / (1.7 * sig)) ** 1.6) * .33) * cover ** 1.7; } else shape *= Math.exp(-((Math.max(run(off), run(miss)) / (1.7 * sig)) ** 1.6) * .33); }
    /* ٤) الترتيب والاتجاه: أفضل مرور متصل على مسار القلم (Viterbi) */
    const tr = V.length > 260 ? V.filter((_, i) => i % Math.ceil(V.length / 260) === 0) : V, K = M.length, INF = 1e9; let C = new Float64Array(K), back = [];
    const dd = v => M.map(m => { const d = Math.hypot(m.x - v.x, m.y - v.y); return d * d / 900; }), G = []; { let acc = 0; M.forEach((m, i) => { if (i && M[i - 1].s === m.s) acc += m.a - M[i - 1].a; else if (i) acc += 200; G.push(acc); }); }
    C.set(dd(tr[0]));
    for (let t = 1; t < tr.length; t++) {
      const c = dd(tr[t]), nw = new Float64Array(K), bk = new Int16Array(K), lift = tr[t].j !== tr[t - 1].j, stp = Math.hypot(tr[t].x - tr[t - 1].x, tr[t].y - tr[t - 1].y);
      let gm = INF, gi = 0; for (let i = 0; i < K; i++) if (C[i] < gm) { gm = C[i]; gi = i; }
      for (let i = 0; i < K; i++) { let b = gm + (lift ? .4 : 3.2), bi = gi; if (!lift) for (let h = Math.max(0, i - 7); h <= Math.min(K - 1, i + 7); h++) { if (M[h].s !== M[i].s) continue; const v = C[h] + Math.abs(Math.abs(M[i].a - M[h].a) - stp) / 60; if (v < b) { b = v; bi = h; } } nw[i] = b + c[i]; bk[i] = bi; }
      back.push(bk); C = nw;
    }
    let z = 0; for (let i = 1; i < K; i++) if (C[i] < C[z]) z = i; const path = [z]; for (let t = back.length - 1; t >= 0; t--) path.unshift(z = back[t][z]);
    const steps = T.steps.filter(s => !s.dot), base = []; { let n = 0; B.forEach(s => { base.push(n); n += s.pts.length; }); } const bi = new Map(B.map((s, i) => [s.i, i]));
    const info = steps.map((st, n) => { const a = base[bi.get(st.stroke)] + st.a, b = base[bi.get(st.stroke)] + st.b; return { n, a, b, fw: 0, bw: 0, when: [], err: avg(miss.slice(a, b + 1)), miss: miss.slice(a, b + 1).filter(d => d > sig * 1.35).length / (b - a + 1) }; });
    for (let t = 0; t < path.length; t++) { const s = info.find(q => path[t] >= q.a && path[t] <= q.b); if (!s) continue; s.when.push(t); if (t && tr[t].j === tr[t - 1].j && M[path[t]].s === M[path[t - 1]].s && Math.abs(path[t] - path[t - 1]) < 8) { const d = M[path[t]].a - M[path[t - 1]].a; d > 0 ? s.fw += d : s.bw -= d; } }
    let dirSum = 0, dirW = 0; for (const s of info) { const L = M[s.b].a - M[s.a].a || 1; s.dir = s.fw + s.bw < L * .25 ? null : s.fw / (s.fw + s.bw); if (s.dir !== null) { dirSum += clamp((s.dir - .5) * 2.4, 0, 1) * L; dirW += L; } s.t = s.when.length ? avg(s.when) : null; }
    const dir = dirW ? dirSum / dirW : 0; let okp = 0, np = 0; const seen = info.filter(s => s.t !== null); for (let i = 0; i < seen.length; i++) for (let j = i + 1; j < seen.length; j++) { np++; if (seen[j].t > seen[i].t) okp++; }
    const order = np ? okp / np : 1, flow = 100 * (.6 * dir + .4 * clamp((order - .4) / .6, 0, 1));
    /* ٥) النقاط */
    const bend = p => { const a = p[0], b = p[p.length - 1], c = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; let m = 0; for (const q of p) m = Math.max(m, Math.abs((q[0] - a[0]) * (b[1] - a[1]) - (q[1] - a[1]) * (b[0] - a[0])) / c); return m / Math.max(c, dotR); };
    let dotScore = null, dotMsg = null, total0 = 100;
    const ud2 = dots.map(s => { const p = s.map(al), b = bb(p); return { c: [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2], used: false, l: plen(p), bend: bend(p), full: plen(p) > 1.9 * Math.hypot(b[2] - b[0], b[3] - b[1]) && Math.hypot(b[2] - b[0], b[3] - b[1]) < dotR * 3.4 }; });
    if (D.length) {
      const lim = Math.max(95, dotR * 3), want = D.reduce((a, d) => a + d.piece.n, 0); let got = 0, placed = 0, over = 0;
      const pool = ud2.map(u => ({ ...u, left: 1 }));
      for (const d of D.slice().sort((a, b) => a.piece.n - b.piece.n)) {
        const n = d.piece.n; let have = 0, qual = 0, cnt = 0;
        while (have < n) { let b = null, bd = 1e9; for (const u of pool) { if (!u.left) continue; const q = Math.max(0, Math.hypot(u.c[0] - d.piece.c[0], u.c[1] - d.piece.c[1]) - (n > 1 ? d.len * .4 : 0)); if (q < bd) { bd = q; b = u; } } if (!b || bd > lim * 1.7) break; b.left = 0; const long = b.l > Math.min(d.len * .5, dotR * 1.7), w = n > 1 && long && !b.full ? (b.bend > (n === 3 ? .2 : .5) ? 3 : 2) : 1; if (w > n) over++; have += w; qual += clamp(1.25 - bd / lim * .85, 0, 1) * w; cnt++; }
        have = Math.min(have, n); got += have; placed += Math.min(qual, n);
      }
      const extra = pool.filter(u => u.left).length + over, q = placed / want; dotScore = 100 * clamp(q - extra * .3, 0, 1); dotMsg = got < want ? ['missDots', want - got] : extra ? ['extraDots', extra] : q < .72 ? ['moveDots'] : null; var gotAny = got > 0;
    }
    else if (dots.length) { const e2 = dots.length; total0 = 58; dotMsg = ['noDots', e2]; dotScore = Math.max(0, 60 - 30 * e2); }
    /* ٦) الموضع والحجم مقارنة بالنموذج على السبورة */
    const cx = (ub[0] + ub[2]) / 2, cy = (ub[1] + ub[3]) / 2, sh = Math.hypot(cx - (mb[0] + mb[2]) / 2, cy - (mb[1] + mb[3]) / 2) / mdiag, sz = Math.abs(Math.log(us / mdiag)), place = 100 * clamp(1.1 - sh * 1.5, 0, 1) * clamp(1.12 - sz * 1.15, 0, 1);
    const w = o.free ? { shape: .62, flow: .28, dots: .1, place: 0 } : { shape: .52, flow: .24, dots: .14, place: .1 }; if (dotScore === null) { w.shape += w.dots; w.dots = 0; }
    let total = shape * w.shape + flow * w.flow + (dotScore || 0) * w.dots + place * w.place;
    if (dotMsg && dotMsg[0] !== 'moveDots') total = Math.min(total, dotMsg[0] === 'missDots' && gotAny ? 68 : 58);
    const part = T.word && cover < .94 && prec > .7; /* كلمة ناقصة: الدرجة بقدر ما كُتب منها */ if (part) total = Math.min(total, 100 * cover ** 1.6); else if (cover < .72) total = Math.min(total, 30 + cover * 45); if (shape < 45 && !part) total = Math.min(total, shape + 8); if (dir < .4) total = Math.min(total, 64); if (ratio > 1.9) total = Math.min(total, 48); if (!o.free && sz > .45) total = Math.min(total, 74);
    /* ٧) ملاحظات مفيدة */
    const notes = [], bad = info.slice().sort((a, b) => b.err - a.err)[0]; info.forEach(s => { s.ok = s.err < sig * .62 && s.miss < .25 && (s.dir === null ? L0(s) : s.dir > .6); });
    function L0(s) { return M[s.b].a - M[s.a].a < 60; }
    if (part) notes.push(['missingW']); else if (cover < .72) notes.push(['missing', info.filter(s => s.miss > .5).map(s => s.n + 1)]); if (prec < .74 || ratio > 1.55) notes.push(['extra']);
    if (dir < .55 && cover > .5) notes.push(['reverse']); else { const rv = info.filter(s => s.dir !== null && s.dir < .4 && M[s.b].a - M[s.a].a > 70).map(s => s.n + 1); if (rv.length) notes.push(['reverseStep', rv]); }
    if (order < .8 && dir >= .4) notes.push(['order']); if (dotMsg) notes.push(dotMsg); if (cover >= .72 && !part && bad && bad.err > sig * .6) notes.push(['fixStep', [bad.n + 1]]);
    if (!o.free && !part) { if (us / mdiag < .72) notes.push(['bigger']); else if (us / mdiag > 1.35) notes.push(['smaller']); else if (sh > .24) notes.push(['position']); }
    total = Math.round(clamp(total * 1.012, 0, 100));
    return { total, shape: Math.round(shape), flow: Math.round(flow), dots: dotScore === null ? null : Math.round(dotScore), place: o.free ? null : Math.round(place), notes, steps: info.map(s => ({ n: s.n, ok: s.ok, err: s.err / sig })), align: { k, tx, ty }, off: V.map((v, i) => [v.x, v.y, off[i] / sig, v.j]), dbg: { e, sig, cover, prec, dir, order, ratio } };
  }

  /* ================= صوت الطباشير: من حركة القلم نفسها ================= */
  const Sound = { on: true, ctx: null, buf: null, src: null, gain: null, low: null, wait: null,
    async init() { if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); return; } const AC = self.AudioContext || self.webkitAudioContext; if (!AC || typeof KSND === 'undefined') return; try { this.ctx = new AC(); const b = atob(KSND), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); this.buf = await new Promise((r, j) => { const p = this.ctx.decodeAudioData(u.buffer, r, j); if (p && p.then) p.then(r, j); }); this.gain = this.ctx.createGain(); this.gain.gain.value = 0; this.low = this.ctx.createBiquadFilter(); this.low.type = 'lowshelf'; this.low.frequency.value = 520; this.src = this.ctx.createBufferSource(); this.src.buffer = this.buf; this.src.loop = true; this.src.loopStart = .05; this.src.loopEnd = 4.95; this.src.connect(this.low); this.low.connect(this.gain); this.gain.connect(this.ctx.destination); this.src.start(0, Math.random() * 4); } catch (e) { this.buf = null; } },
    move(v, thick = 1) { if (!this.gain) return; const t = this.ctx.currentTime, g = this.on ? clamp(v, 0, 1.4) ** .6 * (.55 + .5 * thick) * 1.7 : 0; this.gain.gain.setTargetAtTime(g, t, .035); this.src.playbackRate.setTargetAtTime(.86 + .26 * clamp(v, 0, 1.4), t, .06); this.low.gain.setTargetAtTime(-8 + 12 * thick, t, .06); },
    tap(v = 1) { if (!this.buf || !this.on) return; const s = this.ctx.createBufferSource(), g = this.ctx.createGain(); s.buffer = this.buf; s.playbackRate.value = .94 + Math.random() * .12; g.gain.value = .55 * v; s.connect(g); g.connect(this.ctx.destination); s.start(0, 5.19, .14); },
    stop() { if (this.gain) this.gain.gain.setTargetAtTime(0, this.ctx.currentTime, .03); } };

  return { clamp, ease, target, pieceMap, inkPiece, fit, guides, arrow, badge, pen, timeline, state, drawInk, ghost, evaluate, Sound, pt, plen };
})();
if (typeof module !== 'undefined') module.exports = KE;
