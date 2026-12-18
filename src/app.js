'use strict';

/* ============ أدوات عامة ============ */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const AR_D = '٠١٢٣٤٥٦٧٨٩';
const arNum = n => String(n).replace(/\d/g, d => AR_D[+d]);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

const GLYPH_SIZE = 100;  // حجم خط الحرف داخل مربع ١٠٠×١٠٠
const MASK_W = 22;       // عرض مسار الكشف (القلم) — يُقصّ على شكل الحرف نفسه

const SVG_NS = 'http://www.w3.org/2000/svg';

/* ============ عناصر ============ */
const board = $('#board');
const canvas = $('#canvas');
const glyphInk = $('#glyphInk');
const glyphGhost = $('#glyphGhost');
const clipText = $('#clipText');
const drawGroup = $('#drawGroup');
const glyphLayer = $('#glyphLayer');
const pen = $('#pen');
const controls = $('#controls');
const scoreCard = $('#scoreCard');
const scoreNum = $('#scoreNum');
const scoreTxt = $('#scoreTxt');
const viewHome = $('#view-home');
const viewLetter = $('#view-letter');
const backBtn = $('#backBtn');

const state = {
  idx: 0,
  mode: 'watch',
  speed: 1,
  color: localStorage.getItem('khattiin.color') || '#0F7A4A',
  size: +(localStorage.getItem('khattiin.size') || 9),
  modelOn: true,
  form: 'iso',
};

const COLORS = ['#0F7A4A', '#0B3A6C', '#C49A52', '#B82828', '#1E1B2E'];
const SIZES = [{ w: 5, d: 8 }, { w: 9, d: 13 }, { w: 14, d: 19 }];

/* ============ السبورة (رسم حر) ============ */
class Ink {
  constructor(cv) {
    this.c = cv;
    this.ctx = cv.getContext('2d');
    this.strokes = [];
    this.cur = null;
    this.w = 1; this.h = 1; this.dpr = 1;
    this.bind();
    this.resize();
  }
  resize() {
    const r = this.c.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const dpr = clamp(window.devicePixelRatio || 1, 1, 3);
    this.w = r.width; this.h = r.height; this.dpr = dpr;
    this.c.width = Math.round(r.width * dpr);
    this.c.height = Math.round(r.height * dpr);
    this.redraw();
  }
  setTransform() {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr * this.w / 1000, 0, 0, this.dpr * this.h / 1000, 0, 0);
  }
  pt(e) {
    const r = this.c.getBoundingClientRect();
    return [(e.clientX - r.left) / r.width * 1000, (e.clientY - r.top) / r.height * 1000];
  }
  bind() {
    const cv = this.c;
    cv.addEventListener('pointerdown', e => {
      if (e.button !== undefined && e.button !== 0) return;
      e.preventDefault();
      cv.setPointerCapture(e.pointerId);
      const p = this.pt(e);
      this.cur = { color: state.color, w: state.size * 1000 / this.w, points: [p] };
      this.strokes.push(this.cur);
      this.dot(p, this.cur);
    });
    cv.addEventListener('pointermove', e => {
      if (!this.cur) return;
      e.preventDefault();
      const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
      for (const ev of evs) {
        const p = this.pt(ev);
        const pts = this.cur.points;
        const last = pts[pts.length - 1];
        if (Math.hypot(p[0] - last[0], p[1] - last[1]) < 1.2) continue;
        pts.push(p);
        if (pts.length >= 3) this.seg(pts[pts.length - 3], pts[pts.length - 2], pts[pts.length - 1], this.cur);
      }
    });
    const end = e => {
      if (!this.cur) return;
      const pts = this.cur.points;
      if (pts.length > 1) this.seg(pts[pts.length - 2], pts[pts.length - 1], pts[pts.length - 1], this.cur, true);
      this.cur = null;
      if (this.onChange) this.onChange();
    };
    cv.addEventListener('pointerup', end);
    cv.addEventListener('pointercancel', end);
  }
  style(s) {
    const ctx = this.ctx;
    ctx.strokeStyle = s.color; ctx.fillStyle = s.color;
    ctx.lineWidth = s.w; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  }
  dot(p, s) {
    this.setTransform(); this.style(s);
    this.ctx.beginPath();
    this.ctx.arc(p[0], p[1], s.w / 2, 0, Math.PI * 2);
    this.ctx.fill();
  }
  seg(a, b, c, s, final) {
    this.setTransform(); this.style(s);
    const m1 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const m2 = final ? [c[0], c[1]] : [(b[0] + c[0]) / 2, (b[1] + c[1]) / 2];
    this.ctx.beginPath();
    this.ctx.moveTo(m1[0], m1[1]);
    this.ctx.quadraticCurveTo(b[0], b[1], m2[0], m2[1]);
    this.ctx.stroke();
  }
  redraw() {
    this.setTransform();
    this.ctx.clearRect(0, 0, 1000, 1000);
    for (const s of this.strokes) {
      const pts = s.points;
      this.style(s);
      if (pts.length === 1) { this.dot(pts[0], s); continue; }
      this.ctx.beginPath();
      this.ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length - 1; i++) {
        const m = [(pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2];
        this.ctx.quadraticCurveTo(pts[i][0], pts[i][1], m[0], m[1]);
      }
      const last = pts[pts.length - 1];
      this.ctx.lineTo(last[0], last[1]);
      this.ctx.stroke();
    }
  }
  undo() { this.strokes.pop(); this.redraw(); if (this.onChange) this.onChange(); }
  clear() { this.strokes = []; this.cur = null; this.redraw(); if (this.onChange) this.onChange(); }
  isEmpty() { return this.strokes.length === 0; }
}
const ink = new Ink(canvas);

/* ============ شكل الحرف (منفصل/متصل) ============ */
function connectedText(L) { return L.connect ? `${L.ch}ـ` : `ـ${L.ch}`; }

function glyphSpec(L) {
  if (state.form === 'iso') return { text: L.ch, fontSize: GLYPH_SIZE * L.gs, x: L.gx, y: L.gy };
  const text = connectedText(L);
  const cv = document.createElement('canvas');
  const ctx = cv.getContext('2d');
  ctx.font = `700 ${GLYPH_SIZE}px 'Scheherazade New', serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  const m = ctx.measureText(text);
  const left = m.actualBoundingBoxLeft || 0;
  const right = m.actualBoundingBoxRight || 0;
  const asc = m.actualBoundingBoxAscent || 0;
  const desc = m.actualBoundingBoxDescent || 0;
  const w = Math.max(1, left + right), h = Math.max(1, asc + desc);
  const sc = Math.min(92 / w, 86 / h);
  const cx = (right - left) / 2, cy = (desc - asc) / 2;
  return { text, fontSize: GLYPH_SIZE * sc, x: 50 - cx * sc, y: 50 - cy * sc };
}

/* ============ مشغّل الرسم (شاهد) ============ */
class Player {
  constructor() {
    this.segs = []; this.total = 0; this.vt = 0;
    this.playing = false; this.raf = 0; this.last = 0;
  }
  stop() { this.playing = false; if (this.raf) cancelAnimationFrame(this.raf); this.raf = 0; }
  build(letter) {
    this.stop();
    drawGroup.innerHTML = '';
    drawGroup.classList.remove('hide');
    glyphInk.classList.remove('show');
    this.segs = []; this.total = 0; this.vt = 0;
    let t = 0;
    for (const s of letter.strokes) {
      if (s.dot) {
        const c = document.createElementNS(SVG_NS, 'circle');
        c.setAttribute('cx', s.dot[0]); c.setAttribute('cy', s.dot[1]);
        c.setAttribute('r', 0);
        c.setAttribute('class', 'drawdot');
        drawGroup.appendChild(c);
        this.segs.push({ type: 'dot', el: c, cx: s.dot[0], cy: s.dot[1], r: s.dot[2] * 1.45, start: t, dur: 260 });
        t += 260;
      } else {
        const p = document.createElementNS(SVG_NS, 'path');
        p.setAttribute('d', s.d);
        p.setAttribute('class', 'drawpath');
        p.setAttribute('stroke-width', s.w || MASK_W);
        drawGroup.appendChild(p);
        const len = p.getTotalLength() || 60;
        const dur = clamp(len * 9, 260, 1100);
        p.setAttribute('stroke-dasharray', `${len} ${len}`);
        p.setAttribute('stroke-dashoffset', len);
        this.segs.push({ type: 'path', el: p, len, start: t, dur });
        t += dur;
      }
    }
    this.total = t + 120;
    this.apply(0);
  }
  apply(vt) {
    for (const s of this.segs) {
      const local = clamp((vt - s.start) / s.dur, 0, 1);
      if (s.type === 'dot') {
        s.el.setAttribute('r', (s.r * local).toFixed(2));
      } else {
        s.el.setAttribute('stroke-dashoffset', (s.len * (1 - local)).toFixed(2));
      }
    }
    // القلم
    const active = this.segs.find(s => vt >= s.start && vt <= s.start + s.dur);
    if (active) {
      pen.style.opacity = '1';
      if (active.type === 'dot') {
        pen.setAttribute('cx', active.cx); pen.setAttribute('cy', active.cy);
      } else {
        const f = clamp((vt - active.start) / active.dur, 0, 1);
        const pt = active.el.getPointAtLength(active.len * f);
        pen.setAttribute('cx', pt.x.toFixed(2)); pen.setAttribute('cy', pt.y.toFixed(2));
      }
    } else {
      pen.style.opacity = '0';
    }
  }
  tick(now) {
    if (!this.playing) return;
    const dt = Math.min(64, now - this.last);
    this.last = now;
    this.vt += dt * state.speed;
    if (this.vt >= this.total) { this.done(); return; }
    this.apply(this.vt);
    this.raf = requestAnimationFrame(t => this.tick(t));
  }
  play() {
    if (this.playing) return;
    if (this.vt >= this.total) { this.vt = 0; }
    drawGroup.classList.remove('hide');
    glyphInk.classList.remove('show');
    this.playing = true;
    this.last = performance.now();
    this.raf = requestAnimationFrame(t => this.tick(t));
    setPauseLabel(true);
  }
  pause() {
    this.playing = false;
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
    setPauseLabel(false);
  }
  done() {
    this.playing = false;
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.vt = this.total;
    this.apply(this.total);
    pen.style.opacity = '0';
    glyphInk.classList.add('show');
    drawGroup.classList.add('hide');
    setPauseLabel(false);
  }
}
const player = new Player();

/* ============ نموذج الحرف للتقييم ============ */
let model = null;
function buildModel(letter) {
  const N = 150;
  const off = document.createElement('canvas');
  off.width = N; off.height = N;
  const ctx = off.getContext('2d', { willReadFrequently: true });
  const sc = N / 100;
  ctx.clearRect(0, 0, N, N);
  ctx.fillStyle = '#000';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  const spec = glyphSpec(letter);
  ctx.font = `700 ${spec.fontSize * sc}px 'Scheherazade New', serif`;
  ctx.fillText(spec.text, spec.x * sc, spec.y * sc);
  const data = ctx.getImageData(0, 0, N, N).data;
  const grid = new Uint8Array(N * N);
  let count = 0;
  for (let i = 0; i < N * N; i++) if (data[i * 4 + 3] > 60) { grid[i] = 1; count++; }
  // توسيع النموذج خليتين
  const dil = new Uint8Array(N * N);
  const R = 2;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    if (!grid[y * N + x]) continue;
    for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
      const yy = y + dy, xx = x + dx;
      if (yy < 0 || xx < 0 || yy >= N || xx >= N) continue;
      dil[yy * N + xx] = 1;
    }
  }
  model = { N, grid, dil, count };
}

function evaluate() {
  if (!model) return;
  if (ink.isEmpty()) {
    showScore('', 'ارسم الحرف أولًا ثم اضغط «تقييم».');
    return;
  }
  const { N, grid, dil, count } = model;
  const drawn = new Uint8Array(N * N);
  let drawnCount = 0;
  for (const s of ink.strokes) {
    const rad = (s.w / 1000 * N) / 2 + 1.1;
    for (const p of s.points) {
      const cx = p[0] / 1000 * N, cy = p[1] / 1000 * N;
      const x0 = Math.max(0, Math.floor(cx - rad)), x1 = Math.min(N - 1, Math.ceil(cx + rad));
      const y0 = Math.max(0, Math.floor(cy - rad)), y1 = Math.min(N - 1, Math.ceil(cy + rad));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        if (drawn[y * N + x]) continue;
        const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
        if (d <= rad) { drawn[y * N + x] = 1; drawnCount++; }
      }
    }
  }
  let hit = 0, inside = 0;
  for (let i = 0; i < N * N; i++) {
    if (grid[i] && drawn[i]) hit++;
    if (drawn[i] && dil[i]) inside++;
  }
  const recall = count ? hit / count : 0;
  const precision = drawnCount ? inside / drawnCount : 0;
  const score = Math.round(clamp(100 * (0.68 * recall + 0.32 * precision), 0, 100));
  let msg;
  if (score >= 85) msg = 'ممتاز، رسمك قريب جدًا من الحرف.';
  else if (score >= 65) msg = 'جيد، جرّب مرة أخرى وتابع النموذج بدقة أكبر.';
  else msg = 'أعد المحاولة، ابدأ من موضع البداية واتبع اتجاه الضربة.';
  showScore(arNum(score) + '٪', msg);
}
function showScore(num, txt) {
  scoreCard.hidden = false;
  scoreNum.textContent = num || '—';
  scoreTxt.textContent = txt;
}

/* ============ الأزرار والأيقونات ============ */
const ICON = {
  replay: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.6-5.9M4 4v4h4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6v12M15 6v12" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>',
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg>',
  undo: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 8H4V3M4.6 8.4A8 8 0 1 1 4 14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  clear: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  eye: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6-10-6-10-6z" fill="none" stroke="currentColor" stroke-width="1.9"/><circle cx="12" cy="12" r="2.6" fill="currentColor"/></svg>',
  eyeoff: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6-10-6-10-6z" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="M4 20L20 4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 13l5 5L20 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
};

function setPauseLabel(playing) {
  const b = $('#pauseBtn');
  if (!b) return;
  b.innerHTML = playing ? ICON.pause + '<span>إيقاف مؤقت</span>' : ICON.play + '<span>متابعة</span>';
}

function renderControls() {
  scoreCard.hidden = true;
  if (state.mode === 'watch' && state.form === 'con') {
    controls.innerHTML = `<span class="hint">هذا شكل الحرف متصلًا بغيره. اختر «تتبّع» لترسمه فوق النموذج.</span>`;
  } else if (state.mode === 'watch') {
    controls.innerHTML = `
      <button class="ctrl" id="replayBtn" type="button">${ICON.replay}<span>إعادة العرض</span></button>
      <button class="ctrl" id="pauseBtn" type="button">${ICON.pause}<span>إيقاف مؤقت</span></button>
      <div class="seg" role="group" aria-label="سرعة العرض">
        <span class="lbl">السرعة</span>
        ${[0.5, 1, 1.5, 2].map(s => `<button type="button" data-sp="${s}" class="${state.speed === s ? 'is-on' : ''}">${arNum(String(s).replace('.', '٫'))}×</button>`).join('')}
      </div>`;
    $('#replayBtn').onclick = () => { player.build(currentLetter()); player.play(); };
    $('#pauseBtn').onclick = () => { player.playing ? player.pause() : player.play(); };
    $$('.seg button', controls).forEach(b => {
      b.onclick = () => {
        state.speed = parseFloat(b.dataset.sp);
        $$('.seg button', controls).forEach(x => x.classList.toggle('is-on', x === b));
      };
    });
  } else if (state.mode === 'trace') {
    controls.innerHTML = `
      <button class="ctrl" data-act="undo" type="button">${ICON.undo}<span>تراجع</span></button>
      <button class="ctrl" data-act="clear" type="button">${ICON.clear}<span>مسح</span></button>
      <button class="ctrl ${state.modelOn ? 'is-on' : ''}" data-act="model" type="button">${state.modelOn ? ICON.eye : ICON.eyeoff}<span>${state.modelOn ? 'إخفاء النموذج' : 'إظهار النموذج'}</span></button>
      <button class="ctrl" data-act="score" type="button">${ICON.check}<span>تقييم</span></button>`;
    $('[data-act="undo"]', controls).onclick = () => ink.undo();
    $('[data-act="clear"]', controls).onclick = () => { ink.clear(); scoreCard.hidden = true; };
    $('[data-act="model"]', controls).onclick = () => {
      state.modelOn = !state.modelOn;
      board.classList.toggle('model-off', !state.modelOn);
      renderControls();
    };
    $('[data-act="score"]', controls).onclick = () => evaluate();
  } else {
    controls.innerHTML = `
      <div class="swatches" role="group" aria-label="لون الكتابة">
        ${COLORS.map(c => `<button class="sw ${c === state.color ? 'is-on' : ''}" type="button" data-color="${c}" style="background:${c}" aria-label="لون"></button>`).join('')}
      </div>
      <div class="sizes" role="group" aria-label="سُمك القلم">
        ${SIZES.map(s => `<button class="sz ${s.w === state.size ? 'is-on' : ''}" type="button" data-size="${s.w}" aria-label="سُمك"><i style="width:${s.d}px;height:${s.d}px"></i></button>`).join('')}
      </div>
      <button class="ctrl" data-act="undo" type="button">${ICON.undo}<span>تراجع</span></button>
      <button class="ctrl" data-act="clear" type="button">${ICON.clear}<span>مسح</span></button>`;
    $$('.sw', controls).forEach(b => {
      b.onclick = () => {
        state.color = b.dataset.color;
        localStorage.setItem('khattiin.color', state.color);
        $$('.sw', controls).forEach(x => x.classList.toggle('is-on', x === b));
      };
    });
    $$('.sz', controls).forEach(b => {
      b.onclick = () => {
        state.size = +b.dataset.size;
        localStorage.setItem('khattiin.size', state.size);
        $$('.sz', controls).forEach(x => x.classList.toggle('is-on', x === b));
      };
    });
    $('[data-act="undo"]', controls).onclick = () => ink.undo();
    $('[data-act="clear"]', controls).onclick = () => ink.clear();
  }
}

/* ============ التنقل ============ */
function currentLetter() { return LETTERS[state.idx]; }

function setMode(mode) {
  state.mode = mode;
  $$('.tab').forEach(t => {
    const on = t.dataset.mode === mode;
    t.classList.toggle('is-on', on);
    t.setAttribute('aria-selected', on ? 'true' : 'false');
  });
  board.classList.remove('mode-watch', 'mode-trace', 'mode-write');
  board.classList.add('mode-' + mode);
  ink.clear();
  if (mode === 'watch') {
    glyphInk.style.opacity = '';
    if (state.form === 'con') {
      player.stop();
      drawGroup.innerHTML = '';
      drawGroup.classList.add('hide');
      pen.style.opacity = '0';
      glyphInk.classList.add('show');
    } else {
      player.build(currentLetter());
      player.play();
    }
  } else {
    player.stop();
    pen.style.opacity = '0';
    glyphInk.classList.remove('show');
    drawGroup.classList.add('hide');
  }
  renderControls();
}

function openLetter(i) {
  state.idx = (i + LETTERS.length) % LETTERS.length;
  const L = currentLetter();
  const qp = new URLSearchParams(location.search);
  const ff = qp.get('f');
  if (ff === 'con' || ff === 'iso') state.form = ff;
  viewHome.hidden = true;
  viewLetter.hidden = false;
  backBtn.hidden = false;
  $('#letterTitle').textContent = L.name;
  $('#letterChip').textContent = L.ch;
  $('#letterForm').textContent = L.connect ? 'منفصل ومتصل' : 'منفصل';
  const spec = glyphSpec(L);
  const bg = document.getElementById('boardGroup');
  if (bg) bg.setAttribute('transform', state.form === 'con'
    ? 'translate(50,50) scale(0.86) translate(-50,-50)'
    : 'translate(50,50) scale(0.58) translate(-50,-50)');
  for (const el of [glyphInk, glyphGhost, clipText]) {
    el.textContent = spec.text;
    el.style.fontSize = spec.fontSize.toFixed(2) + 'px';
    el.setAttribute('x', spec.x);
    el.setAttribute('y', spec.y);
    el.removeAttribute('transform');
  }
  $$('.fbtn').forEach(b => {
    b.classList.toggle('is-on', b.dataset.form === state.form);
  });
  const guide = glyphLayer.querySelector('.guide');
  const gy = state.form === 'con' ? spec.y : L.gy;
  if (guide) { guide.setAttribute('y1', gy); guide.setAttribute('y2', gy); }
  const prev = LETTERS[(state.idx - 1 + LETTERS.length) % LETTERS.length];
  const next = LETTERS[(state.idx + 1) % LETTERS.length];
  $('#prevName').textContent = prev.name;
  $('#nextName').textContent = next.name;
  const qs = new URLSearchParams(location.search);
  const mm = qs.get('m');
  if (mm && ['watch','trace','write'].includes(mm)) state.mode = mm;
  setMode(state.mode);
  const dbg = qs.get('t');
  if (dbg !== null && state.mode === 'watch') {
    const f = clamp(parseFloat(dbg) || 0, 0, 1);
    if (f >= 1) { player.done(); }
    else { player.pause(); player.vt = player.total * f; player.apply(player.vt); }
  }
  window.scrollTo(0, 0);
  buildModel(L);
}

function showHome() {
  player.stop();
  viewLetter.hidden = true;
  viewHome.hidden = false;
  backBtn.hidden = true;
}

function route() {
  const h = location.hash.replace(/^#\/?/, '');
  const m = h.match(/^letter\/([a-z0-9]+)/i);
  if (m) {
    const i = LETTERS.findIndex(l => l.id === m[1]);
    if (i >= 0) { openLetter(i); return; }
  }
  showHome();
}

/* ============ الشبكة ============ */
function buildGrid() {
  const grid = $('#lettersGrid');
  grid.innerHTML = '';
  for (const L of LETTERS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'lcard';
    b.setAttribute('aria-label', `${L.name} — شاهد وتتبّع واكتب`);
    const conn = L.connect ? `ـ${L.ch}ـ` : `ـ${L.ch}`;
    b.innerHTML = `<span class="gl">${L.ch}</span><span class="gl-conn">${conn}</span><span class="nm">${L.name}</span>`;
    b.onclick = () => { location.hash = 'letter/' + L.id; };
    grid.appendChild(b);
  }
}

/* ============ الأحداث ============ */
$$('.tab').forEach(t => t.onclick = () => setMode(t.dataset.mode));
$$('.fbtn').forEach(b => b.onclick = () => {
  if (state.form === b.dataset.form) return;
  state.form = b.dataset.form;
  openLetter(state.idx);
});
$('#prevLetter').onclick = () => { location.hash = 'letter/' + LETTERS[(state.idx - 1 + LETTERS.length) % LETTERS.length].id; };
$('#nextLetter').onclick = () => { location.hash = 'letter/' + LETTERS[(state.idx + 1) % LETTERS.length].id; };
backBtn.onclick = () => { location.hash = ''; };
window.addEventListener('hashchange', route);

let rzT = 0;
const ro = new ResizeObserver(() => {
  clearTimeout(rzT);
  rzT = setTimeout(() => {
    ink.resize();
    if (!viewLetter.hidden) buildModel(currentLetter());
  }, 120);
});
ro.observe(canvas);

document.addEventListener('visibilitychange', () => { if (document.hidden) player.pause(); });

/* ============ بدء التشغيل ============ */
buildGrid();
if (document.fonts && document.fonts.load) {
  Promise.all([
    document.fonts.load(`700 ${GLYPH_SIZE}px 'Scheherazade New'`),
    document.fonts.load('700 16px Tajawal'),
    document.fonts.load('400 16px Lalezar'),
  ]).then(() => { route(); if (!viewLetter.hidden) { buildModel(currentLetter()); } }).catch(route);
} else {
  route();
}
