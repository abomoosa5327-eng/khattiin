/* أخطاء التشغيل: تُسجَّل في الـconsole فقط — بدون أي عنصر تشخيص يظهر للمستخدم */
window.addEventListener('error', e => { if (window.console) console.error('runtime', e.message || e.error); });
'use strict';

/* ============ أدوات عامة ============ */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const AR_D = '٠١٢٣٤٥٦٧٨٩';
const arNum = n => String(n).replace(/\d/g, d => AR_D[+d]);

/* ============ اللغة ============ */
let LANG = detectLang();
const num = n => (LANG === 'ar' ? arNum(n) : String(n));
const PCT = () => (LANG === 'ar' ? '٪' : '%');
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
const marksGroup = $('#marksGroup');
const penTrail = $('#penTrail');
const strokeInfo = $('#strokeInfo');
const controls = $('#controls');
const scoreCard = $('#scoreCard');
const scoreNum = $('#scoreNum');
const scoreTxt = $('#scoreTxt');
const viewHome = $('#view-home');
const viewLetter = $('#view-letter');
const backBtn = $('#backBtn');

/* التخزين المحلي قد يكون معطّلًا (تصفح خاص/سياسة الجهاز) — لا نكسر التطبيق بسببه */
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
};
const state = {
  idx: 0,
  mode: 'watch',
  speed: clamp(+(store.get('khattiin.speed', 1) || 1), 0.2, 3),
  color: store.get('khattiin.color', '#0F7A4A'),
  size: +(store.get('khattiin.size', 3) || 3),
  pen: store.get('khattiin.pen', 'qalam'),
  modelOn: true,
  form: 'iso',
  word: null,
  script: store.get('khattiin.script', 'ruq'),
  repeat: store.get('khattiin.repeat', '1') !== '0',
};

const COLORS = [
  '#0F7A4A', '#0B3A6C', '#1E1B2E', '#6A6478',
  '#C49A52', '#B82828', '#B4553A', '#7A4E9E',
  '#0E8A8A', '#2E7D32', '#D4A017', '#C2185B',
  '#3F51B5', '#5D4037', '#00838F', '#8D6E63',
];
const PENS = [
  { id: 'qalam', key: 'penQalam' },
  { id: 'brush', key: 'penBrush' },
  { id: 'pencil', key: 'penPencil' },
  { id: 'marker', key: 'penMarker' },
];

/* ============ أدوات الفرشاة: نفس المجموعة في «تتبّع» و«اكتب» ============ */
function brushToolsHTML() {
  return `
      <div class="palette" role="group" aria-label="${t('colorAria')}">
        ${COLORS.map(c => `<button class="sw ${c === state.color ? 'is-on' : ''}" type="button" data-color="${c}" style="background:${c}" aria-label="${t('swatchAria')}"></button>`).join('')}
      </div>
      <div class="pens" role="group" aria-label="${t('penAria')}">
        ${PENS.map(p => `<button class="pen-btn ${state.pen === p.id ? 'is-on' : ''}" type="button" data-pen="${p.id}"><i class="pi pi-${p.id}"></i><span>${t(p.key)}</span></button>`).join('')}
      </div>
      <div class="thickbar">
        <span class="sb-title">${t('thickTitle')}</span>
        <div class="sb-row">
          <span class="sb-end">${t('thin')}</span>
          <input id="thickRange" type="range" min="3" max="9" step="1" value="${state.size}" aria-label="${t('thickTitle')}">
          <span class="sb-end">${t('thick')}</span>
          <span class="sb-val" id="thickVal">${num(state.size)}</span>
        </div>
      </div>`;
}

function wireBrushTools() {
  $$('.sw', controls).forEach(b => {
    b.onclick = () => {
      state.color = b.dataset.color;
      localStorage.setItem('khattiin.color', state.color);
      $$('.sw', controls).forEach(x => x.classList.toggle('is-on', x === b));
    };
  });
  $$('.pen-btn', controls).forEach(b => {
    b.onclick = () => {
      state.pen = b.dataset.pen;
      localStorage.setItem('khattiin.pen', state.pen);
      $$('.pen-btn', controls).forEach(x => x.classList.toggle('is-on', x === b));
    };
  });
  const tr = $('#thickRange', controls);
  if (tr) tr.oninput = () => {
    state.size = clamp(parseInt(tr.value, 10) || 3, 3, 9);
    localStorage.setItem('khattiin.size', state.size);
    $('#thickVal').textContent = num(state.size);
  };
}

/* ============ صوت الطباشير (مُصنَّع، غير موسيقي) ============ */
let SOUND = (store.get('khattiin.sound', '1') !== '0');

/* نفس السلسلة تُستخدم للتشغيل الحي ولعيّنة المراجعة الصوتية (OfflineAudioContext) */
function buildChalkGraph(ctx, dest) {
  const master = ctx.createGain();
  master.gain.value = 0;
  master.connect(dest);
  const len = Math.floor(ctx.sampleRate * 1.2);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    last = (last + 0.02 * w) / 1.02;
    d[i] = clamp(last * 3.2, -1, 1);
  }
  const src = ctx.createBufferSource();
  src.buffer = buf; src.loop = true;
  const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 900;
  const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2700; bp.Q.value = 0.8;
  const grain = ctx.createGain(); grain.gain.value = 1;
  src.connect(hp); hp.connect(bp); bp.connect(grain); grain.connect(master);
  src.start();
  return { master, grain, src };
}

/* نقرة ضغط قصيرة: دفعة ضجيج مُرشَّحة بتلاشٍ سريع — بلا نغمة */
function tapGraph(ctx, dest, when, vol) {
  const len = Math.floor(ctx.sampleRate * 0.055);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) {
    const t = i / len;
    d[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, 3.2);
  }
  const s = ctx.createBufferSource(); s.buffer = buf;
  const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 620;
  const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1750; bp.Q.value = 0.9;
  const g = ctx.createGain(); g.gain.value = vol === undefined ? 0.5 : vol;
  s.connect(hp); hp.connect(bp); bp.connect(g); g.connect(dest);
  s.start(when || 0);
}

/* صوت النقطة: طرقة جافة قصيرة (نبضة منخفضة + ترانزيانت خافت) — مختلفة عن حفيف الطباشير
   المخازن تُبنى مرة واحدة لكل سياق وتُعاد، فأي نقطة تُقرع فورًا بلا إنشاء متكرر */
function dotGraph(ctx, dest, when, vol) {
  const t0 = when || 0;
  const v = vol === undefined ? 0.55 : vol;
  if (!ctx.__dotBuf) {
    const len = Math.floor(ctx.sampleRate * 0.1);
    const body = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = body.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const t = i / len;
      d[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, 6);
    }
    const clen = Math.max(1, Math.floor(ctx.sampleRate * 0.013));
    const click = ctx.createBuffer(1, clen, ctx.sampleRate);
    const cd = click.getChannelData(0);
    for (let i = 0; i < clen; i++) { const t = i / clen; cd[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, 2); }
    ctx.__dotBuf = { body, click };
  }
  const s = ctx.createBufferSource(); s.buffer = ctx.__dotBuf.body;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1500; lp.Q.value = 0.7;
  const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 430; bp.Q.value = 1.1;
  const g = ctx.createGain(); g.gain.value = v;
  s.connect(lp); lp.connect(bp); bp.connect(g); g.connect(dest);
  s.start(t0);
  const cs = ctx.createBufferSource(); cs.buffer = ctx.__dotBuf.click;
  const chp = ctx.createBiquadFilter(); chp.type = 'bandpass'; chp.frequency.value = 1700; chp.Q.value = 1.3;
  const cg = ctx.createGain(); cg.gain.value = v * 0.5;
  cs.connect(chp); chp.connect(cg); cg.connect(dest);
  cs.start(t0);
}

class Chalk {
  constructor() { this.ctx = null; this.on = SOUND; this.playing = false; this.tick = 0; this.unlocked = false; }
  ensure() {
    if (this.ctx) return this.ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    const ctx = this.ctx = new AC();
    const g = buildChalkGraph(ctx, ctx.destination);
    this.master = g.master; this.grain = g.grain; this.src = g.src;
    return ctx;
  }
  /* نقرة زر: لا تعمل إلا بعد تفاعل سابق ومع الصوت مفعّل */
  tap() {
    if (!this.on) return;
    const ctx = this.ensure();
    if (!ctx) return;
    if (ctx.state === 'suspended') ctx.resume();
    tapGraph(ctx, ctx.destination, ctx.currentTime + 0.001, 0.5);
  }
  /* أول تفاعل من المستخدم يفتح الصوت — لا تشغيل تلقائي قبله */
  unlock() {
    this.unlocked = true;
    const ctx = this.ensure();
    if (ctx && ctx.state === 'suspended') ctx.resume();
  }
  /* صوت النقطة في العرض التلقائي: طرقة واحدة لكل نقطة */
  dotTick() {
    if (!this.on || !this.unlocked) return;
    const ctx = this.ensure();
    if (!ctx) return;
    if (ctx.state === 'suspended') ctx.resume();
    dotGraph(ctx, ctx.destination, ctx.currentTime + 0.002, 0.55);
  }
  start() {
    if (!this.on || !this.unlocked) return;
    const ctx = this.ensure();
    if (!ctx) return;
    if (ctx.state === 'suspended') ctx.resume();
    if (this.playing) return;
    this.playing = true;
    this.level(0.35);
    clearInterval(this.tick);
    this.tick = setInterval(() => {
      if (!this.playing || !this.ctx) return;
      const g = 0.55 + Math.random() * 0.5;
      this.grain.gain.setTargetAtTime(g, this.ctx.currentTime, 0.02);
    }, 70);
  }
  /* نقرة قلم قصيرة: دفعة حفيف عند ملامسة القلم — تستخدم في تزامن الأمثلة */
  penTick() {
    if (!this.on || !this.unlocked) return;
    const ctx = this.ensure();
    if (!ctx) return;
    if (ctx.state === 'suspended') ctx.resume();
    tapGraph(ctx, ctx.destination, ctx.currentTime + 0.002, 0.34);
  }
  level(v) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const target = (this.on && this.playing) ? Math.min(0.42, 0.14 + 0.28 * clamp(v, 0, 1)) : 0;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setTargetAtTime(target, now, 0.035);
  }
  stop() {
    clearInterval(this.tick);
    this.playing = false;
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setTargetAtTime(0, now, 0.04);
  }
  setOn(on) { this.on = !!on; if (!this.on) this.stop(); }
}
const chalk = new Chalk();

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
      if (state.mode === 'watch') return;
      if (e.button !== undefined && e.button !== 0) return;
      e.preventDefault();
      cv.setPointerCapture(e.pointerId);
      const p = this.pt(e);
      this.cur = { color: state.color, w: state.size * 1000 / this.w, pen: state.pen, points: [p] };
      this.strokes.push(this.cur);
      this.dot(p, this.cur);
      chalk.start();
    });
    cv.addEventListener('pointermove', e => {
      if (!this.cur) return;
      e.preventDefault();
      const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
      for (const ev of evs) {
        const p = this.pt(ev);
        const pts = this.cur.points;
        const last = pts[pts.length - 1];
        const d = Math.hypot(p[0] - last[0], p[1] - last[1]);
        if (d < 1.2) continue;
        pts.push(p);
        chalk.level(clamp(d / 16, 0, 1));
        if (pts.length >= 3) this.seg(pts[pts.length - 3], pts[pts.length - 2], pts[pts.length - 1], this.cur);
      }
    });
    const end = e => {
      if (!this.cur) return;
      const pts = this.cur.points;
      if (pts.length > 1) this.seg(pts[pts.length - 2], pts[pts.length - 1], pts[pts.length - 1], this.cur, true);
      this.cur = null;
      chalk.stop();
      if (this.onChange) this.onChange();
    };
    cv.addEventListener('pointerup', end);
    cv.addEventListener('pointercancel', end);
  }
  style(s, w, alpha) {
    const ctx = this.ctx;
    ctx.strokeStyle = s.color; ctx.fillStyle = s.color;
    ctx.lineWidth = w === undefined ? s.w : w;
    ctx.lineCap = s.pen === 'marker' ? 'butt' : 'round';
    ctx.lineJoin = 'round';
    ctx.globalAlpha = alpha === undefined ? 1 : alpha;
  }
  taper(len, base) {
    // أسرع = أرفع (فرشاة)
    const k = clamp(1.25 - len / 34, 0.45, 1.25);
    return base * k;
  }
  dot(p, s) {
    this.setTransform();
    const pen = s.pen || 'qalam';
    const alpha = pen === 'brush' ? 0.9 : pen === 'pencil' ? 0.5 : pen === 'marker' ? 0.6 : 1;
    const k = pen === 'brush' ? 1.1 : pen === 'marker' ? 1.25 : pen === 'pencil' ? 0.75 : 1;
    this.style(s, s.w, alpha);
    this.ctx.beginPath();
    this.ctx.arc(p[0], p[1], s.w * k / 2, 0, Math.PI * 2);
    this.ctx.fill();
    this.ctx.globalAlpha = 1;
  }
  seg(a, b, c, s, final) {
    this.setTransform();
    const m1 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const m2 = final ? [c[0], c[1]] : [(b[0] + c[0]) / 2, (b[1] + c[1]) / 2];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const path = () => {
      this.ctx.beginPath();
      this.ctx.moveTo(m1[0], m1[1]);
      this.ctx.quadraticCurveTo(b[0], b[1], m2[0], m2[1]);
      this.ctx.stroke();
    };
    const pen = s.pen || 'qalam';
    if (pen === 'brush') {
      this.style(s, this.taper(len, s.w) * 1.35, 0.28); path();
      this.style(s, this.taper(len, s.w) * 0.78, 0.95); path();
    } else if (pen === 'pencil') {
      this.style(s, s.w * 0.72, 0.42); path();
      this.style(s, s.w * 0.34, 0.35); path();
      this.ctx.globalAlpha = 0.5;
      for (let i = 0; i < 3; i++) {
        const t = Math.random();
        const x = m1[0] + (m2[0] - m1[0]) * t + (Math.random() - 0.5) * s.w * 0.7;
        const y = m1[1] + (m2[1] - m1[1]) * t + (Math.random() - 0.5) * s.w * 0.7;
        this.ctx.beginPath();
        this.ctx.arc(x, y, s.w * 0.14, 0, Math.PI * 2);
        this.ctx.fill();
      }
      this.ctx.globalAlpha = 1;
    } else if (pen === 'marker') {
      this.style(s, s.w * 1.35, 0.55); path();
      this.style(s, s.w * 1.1, 0.35); path();
      this.ctx.globalAlpha = 1;
    } else {
      this.style(s, s.w, 1); path();
    }
    this.ctx.globalAlpha = 1;
  }
  redraw() {
    this.setTransform();
    this.ctx.clearRect(0, 0, 1000, 1000);
    for (const s of this.strokes) {
      const pts = s.points;
      if (pts.length === 1) { this.dot(pts[0], s); continue; }
      if (pts.length === 2) {
        if (pts[0][0] === pts[1][0] && pts[0][1] === pts[1][1]) { this.dot(pts[0], s); continue; }
        this.seg(pts[0], pts[1], pts[1], s, true);
        continue;
      }
      for (let i = 2; i < pts.length; i++) {
        this.seg(pts[i - 2], pts[i - 1], pts[i], s, i === pts.length - 1);
      }
    }
  }
  undo() { chalk.stop(); this.strokes.pop(); this.redraw(); if (this.onChange) this.onChange(); }
  clear() { chalk.stop(); this.strokes = []; this.cur = null; this.redraw(); if (this.onChange) this.onChange(); }
  isEmpty() { return this.strokes.length === 0; }
}
const ink = new Ink(canvas);

/* ============ شكل الحرف (منفصل/متصل) ============ */
function conData(L) {
  try { if (typeof CON2 !== 'undefined' && CON2[state.script] && CON2[state.script][L.id]) return CON2[state.script][L.id]; } catch (e) {}
  return null;
}
function connectedText(L) { const c = conData(L); return c ? c.text : (L.connect ? `${L.ch}ـ` : `ـ${L.ch}`); }

function scriptFont() {
  return state.script === 'ruq' ? "'Aref Ruqaa', serif" : "'Scheherazade New', serif";
}

/* بيانات الشكل الحالي: النسخ (iso/con) أو الرقعة (ruq) */
function scriptSrcBase(L) {
  if (state.script === 'ruq' && L.ruq) {
    const R = L.ruq;
    if (state.form === 'iso') return { text: L.ch, fs: 100 * R.gs, x: R.gx, y: R.gy, dabs: R.dabs || [], starts: R.starts || [], fill: null };
    const c2 = conData(L);
    if (c2) return { text: c2.text, fs: c2.fs, x: c2.x, y: c2.y, dabs: c2.dabs || [], starts: c2.starts || [], fill: null };
    return { text: connectedText(L), fs: R.con.fs, x: R.con.x, y: R.con.y, dabs: R.con.dabs || [], starts: R.con.starts || [], fill: R.con.fill || null };
  }
  if (state.form === 'iso') return { text: L.ch, fs: 100 * L.gs, x: L.gx, y: L.gy, dabs: L.iso.dabs || [], starts: L.iso.starts || [], fill: null };
  const c2 = conData(L);
  if (c2) return { text: c2.text, fs: c2.fs, x: c2.x, y: c2.y, dabs: c2.dabs || [], starts: c2.starts || [], fill: null };
  return { text: connectedText(L), fs: L.con.fs, x: L.con.x, y: L.con.y, dabs: L.con.dabs || [], starts: L.con.starts || [], fill: L.con.fill || null };
}

/* المسارات المُعاد بناؤها من الكراسة (paths.js) تسبق البيانات القديمة */
function scriptSrc(L) {
  const s = scriptSrcBase(L);
  const P = (typeof PATHS !== 'undefined') && PATHS[state.script] && PATHS[state.script][L.id] && PATHS[state.script][L.id][state.form];
  if (P && P.dabs && P.dabs.length) { s.dabs = P.dabs; s.starts = P.starts || []; }
  return s;
}

/* ====== وضع الكلمة: أي كلمة في «أمثلة» تفتح المراحل الأربعة بنفس الخط ====== */
function wordSpec(word) {
  const f = scriptFont();
  const c = document.createElement('canvas').getContext('2d');
  c.font = '100px ' + f;
  const m = c.measureText(word);
  const asc = m.actualBoundingBoxAscent || 72;
  const desc = m.actualBoundingBoxDescent || 24;
  const w100 = m.width || 100;
  const fs = Math.min(84 / w100 * 100, 58 / (asc + desc) * 100);
  return { text: word, fontSize: fs, x: 50, y: 50 + (asc - desc) / 2 * fs / 100 };
}

function glyphSpec(L) {
  if (state.word) return wordSpec(state.word);
  const s = scriptSrc(L);
  return { text: s.text, fontSize: s.fs, x: s.x, y: s.y };
}

function buildGhost(letter) {
  const g = document.getElementById('ghostGroup');
  if (!g) return;
  g.innerHTML = '';
  if (state.word) return;
  const src = scriptSrc(letter);
  for (const st of (src.dabs || [])) {
    for (const [x, y, r] of st) {
      const c = document.createElementNS(SVG_NS, 'circle');
      c.setAttribute('cx', x); c.setAttribute('cy', y);
      c.setAttribute('r', Math.max(0.9, st.length === 1 ? r * 0.68 : r));
      c.setAttribute('class', 'ghostdot');
      g.appendChild(c);
    }
  }
}

/* ============ مشغّل الرسم (شاهد) ============ */
const GAP = 260;   // وقفة قصيرة بين ضربة وضربة
let revSeq = 0;    // عدّاد أقنعة الكشف

function spText(v) {
  const s = (Math.round(v * 10) / 10).toFixed(1).replace(/\.0$/, '');
  if (LANG === 'ar') return arNum(s.replace('.', '٫')) + '×';
  return (LANG === 'es' ? s.replace('.', ',') : s) + '×';
}

function orderStrokes(script, id, form, dabs, starts) {
  let spec = null;
  try {
    if (typeof STROKE_ORDER !== 'undefined' && STROKE_ORDER[script]) {
      const per = STROKE_ORDER[script][id];
      if (per) spec = per[form] || per.con || per.iso || null;
    }
  } catch (e) { spec = null; }
  if (!spec || !spec.length) return { dabs, starts };
  const used = {}; const out = []; const st = [];
  for (const s of spec) {
    const i = (typeof s === 'number') ? s : s.i;
    if (i == null || i < 0 || i >= dabs.length || used[i]) continue;
    used[i] = 1;
    const pts = dabs[i].slice();
    if (s && s.rev) pts.reverse();
    out.push(pts);
    st.push((s && s.start) ? s.start.slice() : (starts[i] || [pts[0][0], pts[0][1]]));
  }
  for (let i = 0; i < dabs.length; i++) {
    if (used[i]) continue;
    out.push(dabs[i]);
    st.push(starts[i] || [dabs[i][0][0], dabs[i][0][1]]);
  }
  return { dabs: out, starts: st };
}
/* إزالة الرجوع على نفس الجزء (hairpin): لو القلم رجع قريب من نقطة عدّها،
   القوس اللي عمله بيتشال. بيستخدم بس للحروف اللي اتأكد إن مسارها خط واحد
   من غير أي رجوع في المصدر — عشان ما يمسحش طوق حقيقي زي طاق الميم والطاء. */
function deloop(pts, eps) {
  if (!pts || pts.length < 6) return pts;
  const out = [];
  for (const p of pts) {
    out.push(p);
    let cut = -1;
    for (let j = out.length - 4; j >= 0; j--) {
      const d = Math.hypot(p[0] - out[j][0], p[1] - out[j][1]);
      if (d < eps) { cut = j; break; }
    }
    if (cut >= 0) out.length = cut + 1;
  }
  return out;
}
const DELOOP = { naskh: {}, ruq: {} };   /* المسارات بقت من الكراسة نفسها: مفيش رجوع يتشال */

/* عدد المراحل المطبوع في الكراسة — النقاط مش مراحل.
   ج ح خ في الرقعة: المصدر مش بيرقّم، فبلا رقم. */
const NO_ORDER = { ruq: { jeem: 1, hah: 1, khah: 1 } };
function stageCountOf(script, id) {
  try {
    if (typeof STAGES !== 'undefined' && STAGES[script] && typeof STAGES[script][id] === 'number') return STAGES[script][id];
  } catch (e) {}
  return null;
}

class Player {
  constructor() {
    this.segs = []; this.total = 0; this.vt = 0;
    this.playing = false; this.raf = 0; this.last = 0; this.dotsPlayed = {};
  }
  stop() { this.playing = false; if (this.raf) cancelAnimationFrame(this.raf); this.raf = 0; clearTimeout(this.loopT); chalk.stop(); }
  badgeSpot(x, y, dx, dy, dry, fR, fNx, fNy) {
    const B = this.inkBox;
    const cx0 = B && B.width ? B.x + B.width / 2 : 50, cy0 = B && B.height ? B.y + B.height / 2 : 50;
    /* الشارة على نقطة بداية المرحلة نفسها، مع إزاحة صغيرة عمودية على اتجاه الضربة
       للناحية البعيدة عن قلب الحبر — من غير ما تتقذف بعيد عن الحبر */
    let ux = dx || 0, uy = dy || 0;
    if (!ux && !uy) { ux = x - cx0; uy = y - cy0; }
    const ul = Math.hypot(ux, uy) || 1; ux /= ul; uy /= ul;
    let nx = -uy, ny = ux;
    if ((x - cx0) * nx + (y - cy0) * ny < 0) { nx = -nx; ny = -ny; }
    if (fNx !== undefined && fNx !== null) { nx = fNx; ny = fNy; }
    const R = (fR === undefined || fR === null) ? 4.4 : fR;
    let px = x + nx * R, py = y + ny * R;
    this._bspots = this._bspots || [];
    const dots = this._dots || [];
    /* الإزاحة الاختيارية اتشالت: مكان الشارة بيتحدد قبل كده على مسار الضربة نفسها */
    void 0;
    px = clamp(px, 3, 97); py = clamp(py, 3, 97);
    if (!dry) this._bspots.push([px, py]);
    return [px, py];
  }
  /* اختبار حبر حقيقي: بنسأل الصفحة نفسها إذا كانت النقطة داخلة على حبر الحرف ولا لأ */
  badgeOnInk(x, y) {
    const el = this.inkEl;
    if (!el || !el.getScreenCTM) return true;
    try {
      /* إحداثيات المسار من نفس مستوى الأب — عنصر النص عنده x/y خاصين بيه */
      const ref = (el.parentNode && el.parentNode.getScreenCTM) ? el.parentNode : el;
      const m = ref.getScreenCTM();
      if (!m) return true;
      const px = m.a * x + m.c * y + m.e, py = m.b * x + m.d * y + m.f;
      const hit = document.elementFromPoint(px, py);
      if (!hit) return false;
      const cls = (hit.className && hit.className.baseVal !== undefined) ? hit.className.baseVal : String(hit.className || '');
      return /inkfill/.test(cls) || /pen|smark/.test(cls);
    } catch (e) { return true; }
  }
  badge(pt, num, off) {
    const g = document.createElementNS(SVG_NS, 'g');
    g.setAttribute('class', 'smark');
    const c = document.createElementNS(SVG_NS, 'circle');
    const cy = pt[1] - (off || 0);
    c.setAttribute('cx', pt[0]); c.setAttribute('cy', cy); c.setAttribute('r', 3.8);
    const tx = document.createElementNS(SVG_NS, 'text');
    tx.setAttribute('x', pt[0]); tx.setAttribute('y', cy);
    tx.setAttribute('text-anchor', 'middle');
    tx.setAttribute('dominant-baseline', 'central');
    tx.textContent = arNum(num);
    g.appendChild(c); g.appendChild(tx);
    marksGroup.appendChild(g);
    return g;
  }
/* ترتيب الضربات: يقرأ جدول strokes.js لو فيه مدخل للحرف، وإلا يرجّع البيانات كما هي. */
  build(letter) {
    this.stop();
    this._bspots = []; this._dots = []; this.extraBadges = [];
    drawGroup.innerHTML = '';
    marksGroup.innerHTML = '';
    penTrail.setAttribute('points', '');
    penTrail.style.opacity = '0';
    drawGroup.classList.remove('hide');
    glyphInk.classList.remove('show');
    this.segs = []; this.total = 0; this.vt = 0; this.dotsPlayed = {};
    this._bspots = []; this.inkBox = null; this.extraBadges = [];
    const src = scriptSrc(letter);
    const ord = orderStrokes(state.script, letter.id, state.form, src.dabs || [], src.starts || []);
    const dabs = ord.dabs;
    const starts = ord.starts;
    /* الرقعة: الحبر هو محيط الخط المرجعي نفسه (نص SVG بالخط)، والكشف بقناع
       من دوائر القلم ماشي على ترتيب الضربات — الشكل مطابق للخط والحركة تعليمية. */
    let maskG = null;
    if (true) {
      revSeq += 1;
      const mid = 'revMask' + revSeq;
      const defs = document.createElementNS(SVG_NS, 'defs');
      const mk = document.createElementNS(SVG_NS, 'mask');
      mk.setAttribute('id', mid);
      mk.setAttribute('maskUnits', 'userSpaceOnUse');
      mk.setAttribute('maskContentUnits', 'userSpaceOnUse');
      mk.setAttribute('x', '-40'); mk.setAttribute('y', '-40');
      mk.setAttribute('width', '180'); mk.setAttribute('height', '180');
      mk.setAttribute('style', 'mask-type:luminance');
      maskG = document.createElementNS(SVG_NS, 'g');
      const mblack = document.createElementNS(SVG_NS, 'rect');
      mblack.setAttribute('x', '-60'); mblack.setAttribute('y', '-60');
      mblack.setAttribute('width', '220'); mblack.setAttribute('height', '220');
      mblack.setAttribute('fill', '#000');
      maskG.appendChild(mblack);
      mk.appendChild(maskG);
      defs.appendChild(mk);
      drawGroup.appendChild(defs);
      const inkText = document.createElementNS(SVG_NS, 'text');
      inkText.setAttribute('x', src.x);
      inkText.setAttribute('y', src.y);
      inkText.setAttribute('text-anchor', 'middle');
      inkText.setAttribute('font-size', src.fs.toFixed(2));
      inkText.setAttribute('font-family', getComputedStyle(glyphGhost).fontFamily || scriptFont());
      inkText.setAttribute('font-weight', '700');
      inkText.setAttribute('dominant-baseline', 'alphabetic');
      inkText.setAttribute('class', 'inkfill');
      inkText.setAttribute('mask', 'url(#' + mid + ')');
      inkText.textContent = src.text;
      drawGroup.appendChild(inkText);
      this.inkEl = inkText;
      this.inkMask = 'url(#' + mid + ')';
      let bx0 = 1e9, by0 = 1e9, bx1 = -1e9, by1 = -1e9;
      for (const st of dabs) for (const p of st) {
        bx0 = Math.min(bx0, p[0] - p[2]); bx1 = Math.max(bx1, p[0] + p[2]);
        by0 = Math.min(by0, p[1] - p[2]); by1 = Math.max(by1, p[1] + p[2]);
      }
      this.inkBox = (bx1 > bx0) ? { x: bx0, y: by0, width: bx1 - bx0, height: by1 - by0 } : null;
    } else {
      this.inkEl = null;
      this.inkMask = null;
    }
    let t = 450;   // مهلة قصيرة: يظهر القلم عند نقطة البداية قبل أن يتحرك
    let prevEnd = null;
    for (let si = 0; si < dabs.length; si++) {
      const stroke = dabs[si];
      const isDot = stroke.length === 1;
      /* رفع القلم: وقفة واضحة قبل أي ضربة تبدأ بعيد عن نهاية اللي قبلها (ك، ط) */
      if (prevEnd && Math.hypot(stroke[0][0] - prevEnd[0], stroke[0][1] - prevEnd[1]) > 2.5) t += 700;
      const seg = { idx: si, pts: stroke, dabs: [], len: 0, start: t, dur: 0, isDot, badge: null, mline: null };
      // reveal uses the pen dabs themselves
      let acc = 0;
      for (let i = 0; i < stroke.length; i++) {
        const [x, y, r0] = stroke[i];
        const r = (stroke.length === 1 ? r0 * 1.55 : r0) * (maskG ? 1.12 : 1);
        const c = document.createElementNS(SVG_NS, 'circle');
        c.setAttribute('cx', x); c.setAttribute('cy', y); c.setAttribute('r', 0);
        c.setAttribute('class', 'drawdot');
        if (maskG) c.style.fill = '#fff';
        (maskG || drawGroup).appendChild(c);
        if (i > 0) {
          const [px, py] = stroke[i - 1];
          acc += Math.hypot(x - px, y - py);
        }
        seg.dabs.push({ el: c, cx: x, cy: y, r, s: acc });
      }
      seg.len = acc;
      seg.dur = isDot ? 320 : clamp(acc * 8.5, 460, 2000);
      const st0 = starts[si] || [stroke[0][0], stroke[0][1]];
      const bp = this.badgeSpot(st0[0], st0[1], stroke[1] ? stroke[1][0] - stroke[0][0] : 0, stroke[1] ? stroke[1][1] - stroke[0][1] : 0);
      seg.badge = this.badge([bp[0], bp[1]], si + 1, 0);
      this.segs.push(seg);
      prevEnd = stroke[stroke.length - 1];
      t += seg.dur + GAP;
    }
    this.total = Math.max(1, t - GAP + 280);
    /* ترقيم المراحل: الرقم المعروض رقم مرحلة من الكراسة، مش رقم ضربة */
    this.stageCount = stageCountOf(state.script, letter.id);
    this.noOrder = !!(NO_ORDER[state.script] && NO_ORDER[state.script][letter.id]);
    /* حرف بلا ترقيم مطبوع: مفيش أرقام على المسار خالص — اتجاه بس */
    if (this.noOrder || !this.stageCount) {
      for (const s of this.segs) if (s.badge) { s.badge.remove(); s.badge = null; }
    }
    const lines = this.segs.filter(s => !s.isDot);
    const M = this.stageCount;
    if (M && lines.length) {
      /* النقاط عوائق: أرقام المراحل ما تتراكمش فوق النقطة */
      for (const s0 of this.segs) if (s0.isDot && s0.dabs[0]) this._dots.push([s0.dabs[0].cx, s0.dabs[0].cy]);
      for (let i = 0; i < lines.length; i++) {
        const s0 = Math.min(M, Math.floor(i * M / lines.length) + 1);
        let s1 = Math.min(M, Math.floor((i + 1) * M / lines.length));
        if (s1 < s0) s1 = s0;
        lines[i].stage0 = s0; lines[i].stage1 = s1;
      }
      /* الرقم بيتحط على أول المرحلة نفسها، بإزاحة صغيرة بره الحبر */
      this._bspots = [];
      for (const s of this.segs) if (s.badge) { s.badge.remove(); s.badge = null; }
      const _mgPE = marksGroup.style.pointerEvents;
      marksGroup.style.pointerEvents = 'none';
      for (const s of this.segs) {
        if (s.isDot || !s.stage0) continue;
        const n = s.stage1 - s.stage0 + 1;
        for (let k = 0; k < n; k++) {
          /* الشارة جوّه شريحة مرحلتها من الضربة نفسها، وفي أبعد نقطة عن الشارات اللي اتحددت،
             عشان كل رقم يقعد على حبر مرحلته وما يركبش على رقم تاني */
          const L = s.dabs.length;
          const mid = (k + 0.5) / n;
          let best = null;
          for (let di = 0; di < L; di++) {
            const fr = L > 1 ? di / (L - 1) : 0;
            if (fr < k / n - 1e-6 || fr > (k + 1) / n + 1e-6) continue;
            const d = s.dabs[di];
            const nx2 = s.dabs[di + 1] || d, pv = s.dabs[di - 1] || d;
            const tdx = nx2.cx - pv.cx, tdy = nx2.cy - pv.cy;
            const b0 = this.badgeSpot(d.cx, d.cy, tdx, tdy, true);
            const bx0 = b0[0] - d.cx, by0 = b0[1] - d.cy;
            const bl = Math.hypot(bx0, by0) || 1;
            const vars = [[null, null, null]];
            for (const RR of [4.4, 2.4, 0.8, 0]) {
              vars.push([RR, bx0 / bl, by0 / bl]);
              vars.push([RR, -bx0 / bl, -by0 / bl]);
            }
            for (const v of vars) {
              const b = this.badgeSpot(d.cx, d.cy, tdx, tdy, true, v[0], v[1], v[2]);
              let ink = 1e9;
              for (const q of s.dabs) { const g = Math.hypot(b[0] - q.cx, b[1] - q.cy) - q.r; if (g < ink) ink = g; }
              let md = 1e9;
              for (const q of this._bspots) { const dd = Math.hypot(b[0] - q[0], b[1] - q[1]); if (dd < md) md = dd; }
              for (const q of this._dots) { const dd = Math.hypot(b[0] - q[0], b[1] - q[1]) - 6.5; if (dd < md) md = dd; }
              let dc = 1e9;
              for (const q of s.dabs) { const g = Math.hypot(b[0] - q.cx, b[1] - q.cy); if (g < dc) dc = g; }
              const flip = (v[1] !== null && (v[1] * bx0 + v[2] * by0) < 0) ? 2.5 : 0;
              const cost = Math.max(0, dc - 1.2) * 110 - Math.min(md, 26) + Math.abs(fr - mid) * 3 + flip + (v[0] === null ? 0 : 0.6);
              if (!best || cost < best.cost) best = { di: di, cost: cost, v: v, tdx: tdx, tdy: tdy };
            }
          }
          if (!best) best = { di: 0, v: [null, null, null] };
          const pi = best.di;
          const pt = s.dabs[pi];
          const nx2 = s.dabs[pi + 1] || s.dabs[pi];
          const pv = s.dabs[pi - 1] || s.dabs[pi];
          const vv = best.v || [null, null, null];
          const bp2 = this.badgeSpot(pt.cx, pt.cy, nx2.cx - pv.cx, nx2.cy - pv.cy, false, vv[0], vv[1], vv[2]);
          this.extraBadges.push({ el: this.badge([bp2[0], bp2[1]], s.stage0 + k, 0), stage: s.stage0 + k });
        }
      }
      marksGroup.style.pointerEvents = _mgPE;
    }
    buildGhost(letter);
    this.apply(0);
  }
  apply(vt) {
    const RAMP = 6;
    for (const s of this.segs) {
      const p = clamp((vt - s.start) / s.dur, 0, 1);
      if (s.dabs.length === 1) {
        s.dabs[0].el.setAttribute('r', (s.dabs[0].r * p).toFixed(2));
        continue;
      }
      const head = p * s.len;
      for (const d of s.dabs) {
        /* قبل ما الضربة تبدأ مفيش حبر خالص: أول نقطة كانت بتظهر بحجمها الكامل من أول الأنيميشن */
        const grow = head <= 0 ? 0 : clamp((head - d.s + RAMP) / RAMP, 0, 1);
        d.el.setAttribute('r', (d.r * grow).toFixed(2));
      }
      if (s.mline) s.mline.setAttribute('stroke-dasharray', (head.toFixed(2)) + ' 9999');
    }
    if (this.inkEl) {
      const done = this.segs.every(s => vt >= s.start + s.dur);
      if (done) this.inkEl.removeAttribute('mask');
      else this.inkEl.setAttribute('mask', this.inkMask);
    }
    let active = this.segs.find(s => vt >= s.start && vt <= s.start + s.dur);
    if (this.extraBadges && this.extraBadges.length) {
      let cur = null;
      if (active) cur = this.stageAt(active, clamp((vt - active.start) / active.dur, 0, 1));
      if (cur == null) cur = (vt >= this.total) ? 99 : 1;
      for (const b of this.extraBadges) {
        b.el.setAttribute('class', 'smark' + (b.stage === cur ? ' is-on' : (b.stage < cur ? ' is-done' : ' is-next')));
      }
    }
    if (!active && this.segs.length && vt < this.segs[0].start) active = this.segs[0];
    for (const s of this.segs) {
      if (!s.badge) continue;
      const done = vt > s.start + s.dur;
      const early = active === s && (vt - s.start) < s.dur * 0.12;
      s.badge.setAttribute('class', 'smark' + (active === s ? (early ? ' is-on' : ' is-on is-fade') : (done ? ' is-done' : ' is-next')));
    }
    if (active) {
      pen.style.opacity = '1';
      const p = clamp((vt - active.start) / active.dur, 0, 1);
      let head = 1;
      if (active.dabs.length === 1) {
        pen.setAttribute('cx', active.dabs[0].cx);
        pen.setAttribute('cy', active.dabs[0].cy);
      } else {
        head = p * active.len;
        let a = active.dabs[0], b = active.dabs[active.dabs.length - 1];
        for (let i = 1; i < active.dabs.length; i++) {
          if (active.dabs[i].s >= head) { a = active.dabs[i - 1]; b = active.dabs[i]; break; }
        }
        const span = (b.s - a.s) || 1;
        const f = clamp((head - a.s) / span, 0, 1);
        pen.setAttribute('cx', (a.cx + (b.cx - a.cx) * f).toFixed(2));
        pen.setAttribute('cy', (a.cy + (b.cy - a.cy) * f).toFixed(2));
      }
      const pts = [];
      for (const d of active.dabs) {
        if (d.s <= head + 0.01) pts.push(d.cx + ',' + d.cy);
        else break;
      }
      pts.push(pen.getAttribute('cx') + ',' + pen.getAttribute('cy'));
      penTrail.setAttribute('points', pts.join(' '));
      penTrail.style.opacity = active.dabs.length > 1 ? '0.9' : '0';
      const stg = active.isDot ? this.lastN : (vt < this.segs[0].start ? this.stageAt(active, 0) : this.stageAt(active, p));
      this.label(stg);
    } else {
      pen.style.opacity = '0';
      penTrail.style.opacity = '0';
      /* في الوقفة بين ضربة وضربة الرقم يفضل زي ما هو، ما يتحولش لـ«خلص» قبل الآخر */
      if (vt > 0) this.label(vt >= this.total ? null : this.lastN);
    }
  }
  /* رقم المرحلة الحالية داخل الضربة (النقاط مش مراحل) */
  stageAt(seg, p) {
    const M = this.stageCount;
    if (!M || !seg || seg.isDot || !seg.stage0) return null;
    const n = seg.stage1 - seg.stage0 + 1;
    const k = clamp(Math.floor(clamp(p, 0, 0.999) * n), 0, n - 1);
    return seg.stage0 + k;
  }
  label(n) {
    if (n != null) this.lastN = n;
    if (!strokeInfo) return;
    /* حرف بلا ترقيم مطبوع: مش رسالة خطأ — تجربة «اتجاه الرسم» مقصودة.
       عدّاد المراحل يختفي ويحل محله سطر هادي، والمسار يترسم بنفس التتبع. */
    if (this.noOrder) {
      strokeInfo.hidden = false;
      const done = n == null && this.vt >= this.total;
      strokeInfo.innerHTML = '<span class="dirhint">' + (done ? t('directionDone') : t('directionHint')) + '</span>';
      return;
    }
    const M = this.stageCount || this.segs.filter(s => !s.isDot).length;
    if (!M) { strokeInfo.hidden = true; return; }
    strokeInfo.hidden = false;
    let txt = n
      ? `<b>${t('stageN', { n: num(n) })}</b> ${t('strokeOfM', { m: num(M) })}`
      : t(this.stageCount ? 'stagesDone' : 'strokesDone', { n: num(M) });
    strokeInfo.innerHTML = txt;
  }
  tick(now) {
    if (!this.playing) return;
    const dt = Math.min(64, now - this.last);
    this.last = now;
    const prev = this.vt;
    this.vt += dt * state.speed;
    if (this.vt >= this.total) { this.done(); return; }
    this.apply(this.vt);
    this.sound(prev, dt);
    this.raf = requestAnimationFrame(t => this.tick(t));
  }
  /* صوت العرض التلقائي في «شاهد»: حفيف مع الضربة، وطرقة عند كل نقطة — كل مرة، بلا استثناء */
  sound(prev, dt) {
    if (state.mode !== 'watch' || !chalk.on || !chalk.unlocked) return;
    let dotNow = false;
    for (const s of this.segs) {
      if (!s.isDot || this.dotsPlayed[s.idx]) continue;
      /* أي نقطة وقعت بين الإطار السابق وهذا الإطار — حتى لو تجاوزتها قفزة كبيرة */
      if (this.vt >= s.start && prev < s.start + s.dur) {
        this.dotsPlayed[s.idx] = 1;
        dotNow = true;
        chalk.dotTick();
      }
    }
    if (dotNow) chalk.stop();
    const line = this.segs.find(x => !x.isDot && this.vt >= x.start && this.vt <= x.start + x.dur);
    if (line) {
      chalk.start();
      chalk.level(clamp((dt / 26) * state.speed, 0, 1));
    } else if (!dotNow) {
      chalk.stop();
    }
  }
  play() {
    if (this.playing) return;
    if (this.vt >= this.total) { this.vt = 0; this.dotsPlayed = {}; }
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
    chalk.stop();
    setPauseLabel(false);
  }
  done() {
    this.playing = false;
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
    chalk.stop();
    this.vt = this.total;
    this.apply(this.total);
    pen.style.opacity = '0';
    penTrail.style.opacity = '0';
    drawGroup.classList.remove('hide');
    for (const s of this.segs) if (s.badge) s.badge.setAttribute('class', 'smark is-done');
    if (strokeInfo) { strokeInfo.hidden = false; strokeInfo.innerHTML = t('letterDone'); }
    setPauseLabel(false);
    if (state.repeat && state.mode === 'watch') {
      clearTimeout(this.loopT);
      this.loopT = setTimeout(() => {
        if (!state.repeat || state.mode !== 'watch') return;
        this.vt = 0;
        this.dotsPlayed = {};
        this.play();
      }, 900);
    }
  }
}
const player = new Player();

function dilateMask(arr, N, R) {
  const out = new Uint8Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    if (!arr[y * N + x]) continue;
    for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
      const yy = y + dy, xx = x + dx;
      if (yy < 0 || xx < 0 || yy >= N || xx >= N) continue;
      out[yy * N + xx] = 1;
    }
  }
  return out;
}

/* ============ نموذج الحرف للتقييم ============ */
let model = null;
function buildModel(letter) {
  if (state.word) return buildModelWord(state.word);
  const N = 150;
  const off = document.createElement('canvas');
  off.width = N; off.height = N;
  const ctx = off.getContext('2d', { willReadFrequently: true });
  const sc = N / 100;
  const k = state.form === 'con' ? 0.86 : 0.58;   // نفس تحويل مجموعة السبورة
  ctx.clearRect(0, 0, N, N);
  ctx.fillStyle = '#000';
  // النموذج يُرسم من نفس ضربات السبورة: ما يراه المتعلّم هو ما يُقاس عليه
  const srcD = scriptSrc(letter);
  const strokeMasks = [];
  for (const st of (srcD.dabs || [])) {
    ctx.clearRect(0, 0, N, N);
    for (const [x, y, r] of st) {
      ctx.beginPath();
      ctx.arc((50 + k * (x - 50)) * sc, (50 + k * (y - 50)) * sc, Math.max(0.9, (st.length === 1 ? r * 0.68 : r) * k * sc), 0, 6.2832);
      ctx.fill();
    }
    const d2 = ctx.getImageData(0, 0, N, N).data;
    const m = new Uint8Array(N * N);
    for (let i = 0; i < N * N; i++) if (d2[i * 4 + 3] > 60) m[i] = 1;
    strokeMasks.push(m);
  }
  ctx.clearRect(0, 0, N, N);
  for (const st of (srcD.dabs || [])) {
    for (const [x, y, r] of st) {
      ctx.beginPath();
      ctx.arc((50 + k * (x - 50)) * sc, (50 + k * (y - 50)) * sc, Math.max(0.9, (st.length === 1 ? r * 0.68 : r) * k * sc), 0, 6.2832);
      ctx.fill();
    }
  }
  const data = ctx.getImageData(0, 0, N, N).data;
  const grid = new Uint8Array(N * N);
  let count = 0;
  for (let i = 0; i < N * N; i++) if (data[i * 4 + 3] > 60) { grid[i] = 1; count++; }
  // فصل الجسم عن النقط: المكوّنات الصغيرة هي النقط
  const lab = new Int16Array(N * N);
  const comps = [];
  for (let i = 0; i < N * N; i++) {
    if (!grid[i] || lab[i]) continue;
    const stack = [i];
    lab[i] = comps.length + 1;
    const px = [];
    while (stack.length) {
      const c = stack.pop();
      px.push(c);
      const cx = c % N, cy = (c / N) | 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const yy = cy + dy, xx = cx + dx;
        if (yy < 0 || xx < 0 || yy >= N || xx >= N) continue;
        const j = yy * N + xx;
        if (grid[j] && !lab[j]) { lab[j] = comps.length + 1; stack.push(j); }
      }
    }
    comps.push(px);
  }
  comps.sort((a, b) => b.length - a.length);
  const body = new Uint8Array(N * N);
  const dots = [];
  const big = comps.length ? comps[0].length : 0;
  for (const px of comps) {
    if (px.length > 0.22 * big) { for (const i of px) body[i] = 1; }
    else {
      let sx = 0, sy = 0;
      for (const i of px) { sx += i % N; sy += (i / N) | 0; }
      px.cx = sx / px.length; px.cy = sy / px.length;
      dots.push(px);
    }
  }
  // الجسم والنقط يُفصلان حسب تقسيم الضربات في البيانات نفسها
  if (strokeMasks.length > 1) {
    body.fill(0);
    for (let i = 0; i < N * N; i++) if (strokeMasks[0][i]) body[i] = 1;
    dots.length = 0;
    for (let si = 1; si < strokeMasks.length; si++) {
      const px = [];
      for (let i = 0; i < N * N; i++) if (strokeMasks[si][i]) px.push(i);
      if (!px.length) continue;
      let sx = 0, sy = 0;
      for (const i of px) { sx += i % N; sy += (i / N) | 0; }
      px.cx = sx / px.length; px.cy = sy / px.length;
      dots.push(px);
    }
  }

  // توسيع النموذج خليتين (للدقة) وأربع خلايا (لسماحية الإزاحة)
  const dilTol = dilateMask(grid, N, 4);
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
  // خط الأساس: أثر «مثالي» على نفس مراكز الضربات بسُمك القلم الافتراضي،
  // فنسبة التغطية والدقة تُقاس عليه — الحرف الصحيح بنقطه يستحق ١٠٠٪ دائمًا.
  const boardW = (canvas.getBoundingClientRect().width) || 390;
  const rad0 = state.size * N / (2 * boardW) + 1.2;
  const base = new Uint8Array(N * N);
  for (const st of (srcD.dabs || [])) {
    for (const [x, y] of st) {
      const cx = (50 + k * (x - 50)) * sc, cy = (50 + k * (y - 50)) * sc;
      const x0 = Math.max(0, Math.floor(cx - rad0)), x1 = Math.min(N - 1, Math.ceil(cx + rad0));
      const y0 = Math.max(0, Math.floor(cy - rad0)), y1 = Math.min(N - 1, Math.ceil(cy + rad0));
      for (let yy = y0; yy <= y1; yy++) for (let xx = x0; xx <= x1; xx++) {
        if (Math.hypot(xx + 0.5 - cx, yy + 0.5 - cy) <= rad0) base[yy * N + xx] = 1;
      }
    }
  }
  const baseTol = dilateMask(base, N, 4);
  let bHit = 0, bDrawn = 0, bIn = 0;
  for (let i = 0; i < N * N; i++) { if (baseTol[i]) { bDrawn++; if (body[i]) bHit++; if (dilTol[i]) bIn++; } }
  let bodyTotal = 0;
  for (let i = 0; i < N * N; i++) if (body[i]) bodyTotal++;
  const baseCover = bodyTotal ? bHit / bodyTotal : 0;
  const basePrec = bDrawn ? bIn / bDrawn : 0;
  model = { N, grid, dil, dilTol, count, body, dots, baseCover, basePrec };
}

/* نموذج الكلمة: نرسمها بخط السكربت نفسه على كانفس 150×150، فالتقييم يقيس
   على نفس الشكل اللي المتعلّم شايفه، من غير أي بيانات ضربات. */
function buildModelWord(word) {
  const N = 150, sc = N / 100;
  const off = document.createElement('canvas');
  off.width = N; off.height = N;
  const ctx = off.getContext('2d', { willReadFrequently: true });
  const sp = wordSpec(word);
  ctx.clearRect(0, 0, N, N);
  ctx.fillStyle = '#000';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.font = sp.fontSize * sc + 'px ' + scriptFont();
  ctx.fillText(word, sp.x * sc, sp.y * sc);
  const data = ctx.getImageData(0, 0, N, N).data;
  const grid = new Uint8Array(N * N);
  let count = 0;
  for (let i = 0; i < N * N; i++) if (data[i * 4 + 3] > 60) { grid[i] = 1; count++; }
  const dil = dilateMask(grid, N, 2);
  const dilTol = dilateMask(grid, N, 4);
  model = { N, grid, dil, dilTol, count, body: grid, dots: [], baseCover: 0.92, basePrec: 0.95 };
}

/* شاهد للكلمة: كشف تدريجي من اليمين للشمال — عرض الكلمة وهي بتتكتب، من غير
   ادّعاء ترتيب ضربات. */
let wordRaf = 0;
let wordLoopT = 0;
/* طبقة الكلمة: عنصرا نص مستقلان عن نص الحرف (اللي بيتخفي بالـCSS) */
function wordLayer() {
  const bg = document.getElementById('boardGroup');
  let ink = document.getElementById('wordInk');
  let gh = document.getElementById('wordGhost');
  if (!ink) {
    gh = document.createElementNS(SVG_NS, 'text');
    gh.setAttribute('id', 'wordGhost'); gh.setAttribute('class', 'wtext ghost');
    ink = document.createElementNS(SVG_NS, 'text');
    ink.setAttribute('id', 'wordInk'); ink.setAttribute('class', 'wtext ink');
    bg.appendChild(gh); bg.appendChild(ink);
  }
  const sp = wordSpec(state.word || '');
  for (const el of [gh, ink]) {
    el.textContent = sp.text;
    el.setAttribute('x', sp.x);
    el.setAttribute('y', sp.y);
    el.style.fontSize = sp.fontSize.toFixed(2) + 'px';
  }
  return { ink, gh };
}

function wordWatch() {
  const svg = document.getElementById('board');
  let cp = document.getElementById('wordClip');
  if (!cp) {
    const defs = svg.querySelector('defs') || svg.insertBefore(document.createElementNS(SVG_NS, 'defs'), svg.firstChild);
    cp = document.createElementNS(SVG_NS, 'clipPath');
    cp.setAttribute('id', 'wordClip');
    const r = document.createElementNS(SVG_NS, 'rect');
    r.setAttribute('id', 'wordRect');
    r.setAttribute('y', '0'); r.setAttribute('height', '100');
    cp.appendChild(r);
    defs.appendChild(cp);
  }
  const rect = document.getElementById('wordRect');
  const wl = wordLayer();
  wl.ink.classList.add('show');
  wl.ink.style.clipPath = 'inset(0 0 0 100%)';
  wl.gh.style.opacity = '0.16';   /* الكلمة تبان دايمًا كسطر رقيق ورا الحبر، مش لوحة فاضية لو الأنيميشن اتأخر */
  const DUR = 2400;
  const t0 = performance.now();
  cancelAnimationFrame(wordRaf);
  const step = (now) => {
    const p = Math.min(1, (now - t0) / DUR);
    const e = p < 0.15 ? p / 0.15 * 0.08 : 0.08 + (p - 0.15) / 0.85 * 0.92;
    wl.ink.style.clipPath = 'inset(0 0 0 ' + ((1 - e) * 100).toFixed(1) + '%)';
    if (p < 1) { wordRaf = requestAnimationFrame(step); return; }
    if (state.repeat) { clearTimeout(wordLoopT); wordLoopT = setTimeout(() => { if (state.word && state.mode === 'watch' && state.repeat) wordWatch(); }, 900); }
  };
  wordRaf = requestAnimationFrame(step);
}
function stopWordWatch() {
  cancelAnimationFrame(wordRaf);
  clearTimeout(wordLoopT);
  const ink = document.getElementById('wordInk');
  const gh = document.getElementById('wordGhost');
  if (ink) { ink.style.clipPath = ''; ink.removeAttribute('clip-path'); ink.classList.remove('show'); }
  if (gh) gh.style.opacity = '';
}

/* فتح كلمة من «أمثلة» في نفس لوحة الحرف بالمراحل الأربعة */
function openWord(word) {
  state.word = word;
  state.mode = 'watch';
  openLetter(state.idx, { keepWord: true });
}

function evaluate() {
  if (!model) return;
  if (ink.isEmpty()) {
    showScore('', t('drawFirst'));
    return;
  }
  const { N, dil, dilTol, body, dots } = model;
  const drawn = new Uint8Array(N * N);
  let drawnCount = 0;
  for (const s of ink.strokes) {
    const rad = (s.w / 1000 * N) / 2 + 1.2;
    for (const p of s.points) {
      const cx = p[0] / 1000 * N, cy = p[1] / 1000 * N;
      const x0 = Math.max(0, Math.floor(cx - rad)), x1 = Math.min(N - 1, Math.ceil(cx + rad));
      const y0 = Math.max(0, Math.floor(cy - rad)), y1 = Math.min(N - 1, Math.ceil(cy + rad));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const i = y * N + x;
        if (drawn[i]) continue;
        if (Math.hypot(x + 0.5 - cx, y + 0.5 - cy) <= rad) { drawn[i] = 1; drawnCount++; }
      }
    }
  }
  // سماحية إزاحة بسيطة: أثر المتعلّم يُوسَّع خليتين قبل قياس التغطية والنقط،
  // فالرسم الصحيح المزحزح قليلًا لا يُعاقب.
  const drawnTol = dilateMask(drawn, N, 4);
  // ١) تغطية جسم الحرف
  let bodyTotal = 0, bodyHit = 0;
  for (let i = 0; i < N * N; i++) if (body[i]) { bodyTotal++; if (drawnTol[i]) bodyHit++; }
  const cover = bodyTotal ? bodyHit / bodyTotal : 0;
  // ٢) الرسم خارج الحرف (بسماحية ٢٥٪)
  let inside = 0;
  for (let i = 0; i < N * N; i++) if (drawn[i] && dilTol[i]) inside++;
  const prec = drawnCount ? inside / drawnCount : 0;
  // ٣) النقط: كل نقطة لازم يكون عليها حبر
  let dotsOk = 0;
  for (const d of dots) {
    // النقطة تُحتسب إن وقع حبر المتعلّم على مركزها (أو ١٥٪ من مساحتها)
    let hit = 0;
    for (const i of d) if (drawnTol[i]) hit++;
    const near = (() => {
      const cx = Math.round(d.cx), cy = Math.round(d.cy);
      for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
        const yy = cy + dy, xx = cx + dx;
        if (yy < 0 || xx < 0 || yy >= N || xx >= N) continue;
        if (drawn[yy * N + xx]) return true;
      }
      return false;
    })();
    if (near || hit / d.length >= 0.15) dotsOk++;
  }
  const dotsMissed = dots.length - dotsOk;

  const { baseCover, basePrec } = model;
  const cov = baseCover > 0 ? clamp(cover / (0.90 * baseCover), 0, 1) : clamp(cover, 0, 1);
  const prc = basePrec > 0 ? clamp(prec / (0.95 * basePrec), 0, 1) : clamp(prec, 0, 1);
  const dotsOkR = dots.length ? dotsOk / dots.length : 1;
  let score = Math.round(clamp(100 * (0.55 * cov + 0.30 * prc + 0.15 * dotsOkR), 0, 100));
  if (dotsMissed > 0) score = Math.min(score, 100 - 12 * dotsMissed);
  const bodyPen = (1 - cov) * 55;
  const precPen = (1 - prc) * 30;

  let msg;
  const parts = [];
  if (dotsMissed > 0) parts.push(dotsMissed === 1 ? t('missOneDot') : t('missDots', { n: num(dotsMissed) }));
  if (bodyPen > 12) parts.push(t('bodyMissing'));
  if (precPen > 12) parts.push(t('extraStrokes'));
  if (!parts.length) {
    msg = score >= 95 ? t('excellent') : t('veryGood');
  } else {
    msg = t('reviewPrefix') + parts.join(t('listSep')) + '.';
  }
  showScore(num(score) + PCT(), msg);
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
  b.innerHTML = playing ? ICON.pause + `<span>${t('pause')}</span>` : ICON.play + `<span>${t('resume')}</span>`;
}

function renderControls() {
  scoreCard.hidden = true;
  if (state.mode === 'watch') {
    controls.innerHTML = `
      <div class="row3">
        <button class="ctrl" id="replayBtn" type="button">${ICON.replay}<span>${t('replay')}</span></button>
        <button class="ctrl" id="pauseBtn" type="button">${ICON.pause}<span>${t('pause')}</span></button>
        <button class="ctrl ${state.repeat ? 'is-on' : ''}" id="repeatBtn" type="button">${ICON.replay}<span>${t(state.repeat ? 'repeatOn' : 'repeatOff')}</span></button>
      </div>
      <div class="speedbar">
        <span class="sb-title">${t('speedTitle')}</span>
        <div class="sb-row">
          <span class="sb-end">${t('speedSlow')}</span>
          <input id="speedRange" type="range" min="0.2" max="3" step="0.1" value="${state.speed}" aria-label="${t('speedTitle')}">
          <span class="sb-end">${t('speedFast')}</span>
        </div>
        <span class="sb-val" id="speedVal">${spText(state.speed)}</span>
      </div>`;
    $('#replayBtn').onclick = () => {
      if (state.word) { wordWatch(); return; }
      player.build(currentLetter()); player.play();
    };
    $('#pauseBtn').onclick = () => {
      if (state.word) { cancelAnimationFrame(wordRaf); return; }
      player.playing ? player.pause() : player.play();
    };
    $('#repeatBtn').onclick = () => {
      state.repeat = !state.repeat;
      localStorage.setItem('khattiin.repeat', state.repeat ? '1' : '0');
      /* تحديث في مكانه بدل إعادة بناء الأدوات: العرض لا يقفز ولا يفقد التمرير */
      const b = $('#repeatBtn');
      b.classList.toggle('is-on', state.repeat);
      b.innerHTML = ICON.replay + `<span>${t(state.repeat ? 'repeatOn' : 'repeatOff')}</span>`;
      if (state.repeat && !player.playing && player.vt >= player.total) { player.vt = 0; player.play(); }
    };
    const rng = $('#speedRange', controls);
    rng.oninput = () => {
      state.speed = clamp(parseFloat(rng.value) || 1, 0.2, 3);
      localStorage.setItem('khattiin.speed', state.speed);
      $('#speedVal').textContent = spText(state.speed);
    };
  } else if (state.mode === 'examples') {
    controls.innerHTML = `
      <div class="row3">
        <button class="ctrl" id="exReplay" type="button">${ICON.replay}<span>${t('replay')}</span></button>
        <button class="ctrl" id="exPause" type="button">${ICON.pause}<span>${t('pause')}</span></button>
        <button class="ctrl" id="exChange" type="button">${ICON.replay}<span>${t('exChange')}</span></button>
      </div>
      <div class="row3">
        <button class="ctrl ${state.repeat ? 'is-on' : ''}" id="exRepeat" type="button">${ICON.replay}<span>${t(state.repeat ? 'repeatOn' : 'repeatOff')}</span></button>
      </div>
      <div class="speedbar">
        <span class="sb-title">${t('speedTitle')}</span>
        <div class="sb-row">
          <span class="sb-end">${t('speedSlow')}</span>
          <input id="exSpeed" type="range" min="0.2" max="3" step="0.1" value="${state.speed}" aria-label="${t('speedTitle')}">
          <span class="sb-end">${t('speedFast')}</span>
        </div>
        <span class="sb-val" id="exSpeedVal">${spText(state.speed)}</span>
      </div>`;
    $('#exReplay').onclick = () => { exStop(); ex.vt = 0; exApply(0); exPlay(); };
    $('#exPause').onclick = () => { ex.playing ? exPause() : exPlay(); };
    $('#exChange').onclick = () => {
      exStop();
      buildExamples(currentLetter(), ex.off + 5);
      exPlay();
    };
    $('#exRepeat').onclick = () => {
      state.repeat = !state.repeat;
      localStorage.setItem('khattiin.repeat', state.repeat ? '1' : '0');
      const b = $('#exRepeat');
      b.classList.toggle('is-on', state.repeat);
      b.innerHTML = ICON.replay + '<span>' + t(state.repeat ? 'repeatOn' : 'repeatOff') + '</span>';
      if (state.repeat && !ex.playing) { ex.vt = 0; exApply(0); exPlay(); }
    };
    const er = $('#exSpeed', controls);
    er.oninput = () => {
      state.speed = clamp(parseFloat(er.value) || 1, 0.2, 3);
      localStorage.setItem('khattiin.speed', state.speed);
      $('#exSpeedVal').textContent = spText(state.speed);
    };
  } else if (state.mode === 'trace') {
    controls.innerHTML = brushToolsHTML() + `
      <div class="row2">
        <button class="ctrl" data-act="undo" type="button">${ICON.undo}<span>${t('undo')}</span></button>
        <button class="ctrl" data-act="clear" type="button">${ICON.clear}<span>${t('clear')}</span></button>
        <button class="ctrl ${state.modelOn ? 'is-on' : ''}" data-act="model" type="button">${state.modelOn ? ICON.eye : ICON.eyeoff}<span>${t(state.modelOn ? 'hideModel' : 'showModel')}</span></button>
        <button class="ctrl" data-act="score" type="button">${ICON.check}<span>${t('check')}</span></button>
      </div>`;
    wireBrushTools();
    $('[data-act="undo"]', controls).onclick = () => ink.undo();
    $('[data-act="clear"]', controls).onclick = () => { ink.clear(); scoreCard.hidden = true; };
    $('[data-act="model"]', controls).onclick = () => {
      state.modelOn = !state.modelOn;
      board.classList.toggle('model-off', !state.modelOn);
      renderControls();
    };
    $('[data-act="score"]', controls).onclick = () => evaluate();
  } else {
    controls.innerHTML = brushToolsHTML() + `
      <div class="row2">
        <button class="ctrl" data-act="undo" type="button">${ICON.undo}<span>${t('undo')}</span></button>
        <button class="ctrl" data-act="clear" type="button">${ICON.clear}<span>${t('clear')}</span></button>
      </div>`;
    wireBrushTools();
    $('[data-act="undo"]', controls).onclick = () => ink.undo();
    $('[data-act="clear"]', controls).onclick = () => ink.clear();
  }
}

/* ============ اللغة: الترجمة وإعادة الرسم ============ */
function t(key, vars) {
  const d = I18N[LANG] || I18N.ar;
  let s = (d[key] !== undefined) ? d[key] : (I18N.ar[key] !== undefined ? I18N.ar[key] : key);
  if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined ? vars[k] : m));
  return s;
}

function letterSubText() {
  const L = currentLetter();
  if (!L) return '';
  const form = L.connect ? t('formBoth') : t('iso');
  const script = state.script === 'ruq' ? t('ruqah') : t('naskh');
  return t('letterSub', { form, script });
}

function applyLang(lang, save) {
  LANG = LANGS.includes(lang) ? lang : 'ar';
  if (save !== false) { try { localStorage.setItem('khattiin.lang', LANG); } catch (e) {} }
  const d = I18N[LANG];
  document.documentElement.lang = LANG;
  document.documentElement.dir = d.dir;
  document.title = d.title;
  const md = $('#metaDesc'); if (md) md.setAttribute('content', d.desc);
  const ogt = $('#ogTitle'); if (ogt) ogt.setAttribute('content', d.title);
  const ogd = $('#ogDesc'); if (ogd) ogd.setAttribute('content', d.desc);
  $$('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); });
  $$('[data-i18n-aria]').forEach(el => { el.setAttribute('aria-label', t(el.dataset.i18nAria)); });
  const lab = $('#langLabel'); if (lab) lab.textContent = d.label;
  renderSound();
  renderTheme();
  $$('.langopt').forEach(b => {
    const on = b.dataset.lang === LANG;
    b.classList.toggle('is-on', on);
    b.setAttribute('aria-checked', on ? 'true' : 'false');
  });
  const kk = $('#fbrandKhattiin'), ss = $('#fbrandShahrayn');
  if (kk) kk.setAttribute('aria-label', t('cardAria', { name: t('khattiinName') }));
  if (ss) ss.setAttribute('aria-label', t('cardAria', { name: t('shahraynName') }));
  $$('.step-n').forEach((el, i) => { el.textContent = num(i + 1); });
  $$('.tab-n').forEach((el, i) => { el.textContent = num(i + 1); });
  buildGrid();
  if (!viewLetter.hidden) {
    const subEl = $('#letterSub'); if (subEl) subEl.textContent = letterSubText();
    renderControls();
    if (player.lastN !== undefined) player.label(player.lastN);
  }
}

/* ============ التنقل ============ */
function currentLetter() { return LETTERS[state.idx]; }

/* إيقاف كل شيء في مرة واحدة: العرض، الأمثلة، الكلمة، صوت الطباشير، والمؤقتات.
   كل انتقال بينده عليها، فمافيش صوت بيفضل شغال ولا حركة بتتراكم. */
function hardStop() {
  try { player.stop(); } catch (e) {}
  try { exStop(); } catch (e) {}
  try { stopWordWatch(); } catch (e) {}
  clearTimeout(player.loopT);
  clearTimeout(wordLoopT);
  try { clearTimeout(ex.loopT); } catch (e) {}
  chalk.stop();
}

function setMode(mode) {
  state.mode = mode;
  $$('.tab').forEach(t => {
    const on = t.dataset.mode === mode;
    t.classList.toggle('is-on', on);
    t.setAttribute('aria-selected', on ? 'true' : 'false');
  });
  board.classList.remove('mode-watch', 'mode-trace', 'mode-write', 'mode-examples');
  board.classList.add('mode-' + mode);
  if (mode !== 'examples') {
    exPanel.hidden = true;
    exPanel.parentNode.classList.remove('ex-on');
  }
  canvas.style.pointerEvents = (mode === 'trace' || mode === 'write') ? 'auto' : 'none';
  hardStop();
  ink.clear();
  if (mode === 'watch') {
    glyphInk.style.opacity = '';
    if (state.word) { player.stop(); wordWatch(); }
    else { stopWordWatch(); player.build(currentLetter()); player.play(); }
  } else if (mode === 'examples') {
    stopWordWatch();
    state.word = null;
    player.stop();
    pen.style.opacity = '0';
    penTrail.style.opacity = '0';
    if (strokeInfo) strokeInfo.hidden = true;
    glyphInk.classList.remove('show');
    drawGroup.classList.add('hide');
    exPanel.hidden = false;
    exPanel.parentNode.classList.add('ex-on');
    buildExamples(currentLetter(), 0);
    exPlay();
  } else {
    player.stop();
    stopWordWatch();
    if (state.word) {
      wordLayer();
      const wg = document.getElementById('wordGhost');
      if (wg) wg.style.opacity = (mode === 'trace') ? '' : '0';
    }
    pen.style.opacity = '0';
    penTrail.style.opacity = '0';
    if (strokeInfo) strokeInfo.hidden = true;
    glyphInk.classList.remove('show');
    drawGroup.classList.add('hide');
  }
  showGhostFor(mode);
  fitBoard();
  renderControls();
}

/* النموذج الباهت في «تتبّع»: لازم يبان — كان مخفي بالكامل فالكارت يبان فاضي */
function showGhostFor(mode) {
  const gg = document.getElementById('ghostGroup');
  const on = mode === 'trace' && state.modelOn !== false;
  /* الحبر المرسوم يختفي في «تتبّع» و«اكتب» — بالستايل المباشر، لأن كلاس .hide
     كان مش بيوصل في بعض الحالات فالكارت يبان فيه الحرف كامل بدل النموذج الباهت */
  const hidden = (mode === 'trace' || mode === 'write');
  if (drawGroup) { drawGroup.style.display = hidden ? 'none' : ''; drawGroup.style.opacity = hidden ? '0' : ''; }
  if (glyphGhost) {
    glyphGhost.style.display = (mode === 'trace') ? 'block' : 'none';
    glyphGhost.style.opacity = on ? '0.34' : '0';
  }
  if (gg) { gg.style.display = on ? '' : 'none'; gg.style.opacity = on ? '0.14' : '0'; }
}

/* تحجيم الرسم ليدخل كارت الحرف بهامش ثابت */
function fitBoard() {
  const bg = document.getElementById('boardGroup');
  if (!bg) return;
  const ov = document.getElementById('overlayGroup');
  const syncOv = () => { if (ov) ov.setAttribute('transform', bg.getAttribute('transform') || ''); };
  if (state.word) { bg.setAttribute('transform', 'translate(0,0)'); syncOv(); return; }
  const src = scriptSrc(currentLetter());
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const st of (src.dabs || [])) for (const p of st) {
    x0 = Math.min(x0, p[0] - p[2]); x1 = Math.max(x1, p[0] + p[2]);
    y0 = Math.min(y0, p[1] - p[2]); y1 = Math.max(y1, p[1] + p[2]);
  }
  if (!(x1 > x0) || !(y1 > y0)) return;
  const M = 9;
  const k = Math.min((100 - 2 * M) / (x1 - x0), (100 - 2 * M) / (y1 - y0), 1.08);
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  bg.setAttribute('transform', 'translate(50,50) scale(' + k.toFixed(3) + ') translate(' + (-cx).toFixed(2) + ',' + (-cy).toFixed(2) + ')');
  syncOv();
}

/* تصفير كل حالة الحرف قبل رسم حرف جديد:
   اللوحة، الحبر، النموذج، المراحل، النتيجة، الأمثلة، المؤقتات، والسكرول. */
function resetLetterState(keepWord) {
  hardStop();
  if (!keepWord) state.word = null;
  try { ink.clear(); } catch (e) {}
  if (drawGroup) drawGroup.innerHTML = '';
  if (marksGroup) marksGroup.innerHTML = '';
  const si = document.getElementById('strokeInfo');
  if (si) { si.textContent = ''; si.hidden = true; }
  if (scoreCard) { scoreCard.hidden = true; }
  if (scoreNum) scoreNum.textContent = '—';
  if (scoreTxt) scoreTxt.textContent = '';
  const exp = document.getElementById('exPanel');
  if (exp) { exp.hidden = true; exp.innerHTML = ''; }
  for (const id of ['wordInk', 'wordGhost']) {
    const el = document.getElementById(id);
    if (el) { el.textContent = ''; el.classList.remove('show'); el.style.clipPath = ''; }
  }
  const lm = document.getElementById('langMenu');
  if (lm) lm.hidden = true;
  try { window.scrollTo(0, 0); } catch (e) {}
}

function openLetter(i, opts) {
  document.body.classList.add('is-letter');
  state.idx = (i + LETTERS.length) % LETTERS.length;
  resetLetterState(opts && opts.keepWord);
  /* أي فتح لحرف يبدأ من الأول عند «شاهد»: مفيش استرجاع لآخر مثال أو وضع */
  if (!(opts && opts.keepWord)) state.word = null;
  state.mode = (opts && opts.mode) ? opts.mode : 'watch';
  const L = currentLetter();
  const qp = new URLSearchParams(location.search);
  const ff = qp.get('f');
  if (ff === 'con' || ff === 'iso') state.form = ff;
  const ss = qp.get('s');
  if (ss === 'ruq' || ss === 'naskh') state.script = ss;
  document.body.classList.toggle('ruq', state.script === 'ruq');
  viewHome.hidden = true;
  viewLetter.hidden = false;
  backBtn.hidden = false;
  $('#letterTitle').textContent = L.name;
  $('#letterChip').textContent = state.word || L.ch;
  const subEl0 = $('#letterSub');
  if (subEl0) subEl0.textContent = letterSubText();
  const spec = glyphSpec(L);
  fitBoard();
  buildGhost(L);
  if (!state.word) {
    for (const id of ['wordInk', 'wordGhost']) {
      const el = document.getElementById(id);
      if (el) { el.textContent = ''; el.classList.remove('show'); }
    }
  }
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
  $$('.sbtn').forEach(b => {
    b.classList.toggle('is-on', b.dataset.script === state.script);
  });
  const guide = glyphLayer.querySelector('.guide');
  const gy = spec.y;
  if (guide) { guide.setAttribute('y1', gy); guide.setAttribute('y2', gy); }
  const gt = document.getElementById('guideTop');
  if (gt) { gt.setAttribute('y1', gy); gt.setAttribute('y2', gy); }
  const prev = LETTERS[(state.idx - 1 + LETTERS.length) % LETTERS.length];
  const next = LETTERS[(state.idx + 1) % LETTERS.length];
  $('#prevName').textContent = prev.name;
  $('#nextName').textContent = next.name;
  setMode(state.mode);
  const qs = new URLSearchParams(location.search);
  const dbg = qs.get('t');
  if (dbg !== null) state.repeat = false;
  if (dbg !== null && state.mode === 'watch') {
    const f = clamp(parseFloat(dbg) || 0, 0, 1);
    if (f >= 1) { player.done(); }
    else { player.pause(); player.vt = player.total * f; player.apply(player.vt); }
  }
  window.scrollTo(0, 0);
  buildModel(L);
  if (qs.get('demo') === '1') demoFill(L);
  if (qs.get('selftest') === '1') { try { selfTest(); } catch (e) { const p2 = document.createElement('pre'); p2.id='selftestout'; p2.textContent='SELFTESTERR ' + (e && e.message); document.body.appendChild(p2); } }
}

function demoFill(L) {
  const src = scriptSrc(L);
  const k = state.form === 'con' ? 0.86 : 0.58;
  setMode('write');
  ink.clear();
  for (const st of (src.dabs || [])) {
    const pts = st.map(p => [(50 + k * (p[0] - 50)) * 10, (50 + k * (p[1] - 50)) * 10]);
    ink.strokes.push({
      color: state.color,
      w: state.size * 1000 / ((canvas.getBoundingClientRect().width) || 390),
      pen: 'qalam',
      points: pts.length === 1 ? [pts[0], pts[0]] : pts,
    });
  }
  ink.redraw();
  evaluate();
}

function selfTest() {
  const res = { perfect: [], shift: [], nodots: [], nodotted: 0 };
  const saveS = state.script, saveF = state.form, saveM = state.mode;
  state.mode = 'write';
  const bw = (canvas.getBoundingClientRect().width) || 390;
  const w0 = state.size * 1000 / bw;
  const fill = (L, k, dx, dy, dropMarks) => {
    ink.clear();
    const src = scriptSrc(L);
    const list = (src.dabs || []).slice();
    if (dropMarks && list.length > 1) list.pop();
    for (const st of list) {
      const pts = st.map(p => [(50 + k * (p[0] - 50)) * 10 + dx, (50 + k * (p[1] - 50)) * 10 + dy]);
      ink.strokes.push({ color: '#000', w: w0, pen: 'qalam', points: pts.length === 1 ? [pts[0], pts[0]] : pts });
    }
    evaluate();
    const t = scoreNum.textContent.replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
    return parseInt(t.replace(/[^0-9]/g, ''), 10) || 0;
  };
  for (const sc of ['naskh', 'ruq']) {
    for (const f of ['iso', 'con']) {
      state.script = sc; state.form = f;
      const k = f === 'con' ? 0.86 : 0.58;
      for (const L of LETTERS) {
        buildModel(L);
        res.perfect.push(fill(L, k, 0, 0, false));
        const sh = fill(L, k, 22, 14, false);
        res.shift.push(sh);
        if (sh < 100) (res.shiftLow = res.shiftLow || []).push(sc + '/' + f + '/' + L['ch'] + ':' + sh);
        const hasMarks = (scriptSrc(L).dabs || []).length > 1;
        if (hasMarks) { res.nodotted++; res.nodots.push(fill(L, k, 0, 0, true)); }
      }
    }
  }
  state.script = saveS; state.form = saveF; state.mode = saveM;
  const stat = a => {
    const n100 = a.filter(v => v === 100).length;
    return 'n=' + a.length + ' full=' + n100 + ' min=' + Math.min.apply(null, a) + ' avg=' + (a.reduce((x, y) => x + y, 0) / a.length).toFixed(1);
  };
  const pre = document.createElement('pre');
  pre.textContent = 'PERFECT ' + stat(res.perfect) + '\nSHIFT ' + stat(res.shift) + '\nMISSINGDOT letters=' + res.nodotted + ' ' + stat(res.nodots) + '\nLOW ' + (res.shiftLow || []).join(' ');
  pre.style.cssText = 'position:fixed;inset:0;z-index:9999;background:#fff;color:#000;font:20px monospace;white-space:pre;padding:14px;overflow:auto';
  document.body.appendChild(pre);
}

function showHome() {
  document.body.classList.remove('is-letter');
  hardStop();
  state.word = null;
  if (ink) ink.clear();
  resetLetterState(false);
  viewLetter.hidden = true;
  viewHome.hidden = false;
  backBtn.hidden = true;
}

function route() {
  hardStop();
  state.word = null;
  const h = location.hash.replace(/^#\/?/, '');
  const m = h.match(/^letter\/([a-z0-9]+)/i);
  if (m) {
    const i = LETTERS.findIndex(l => l.id === m[1]);
    if (i >= 0) {
      /* فتح الحرف يبدأ دائمًا بوضع «شاهد»، إلا إذا طلب الرابط وضعًا صريحًا */
      const qm = new URLSearchParams(location.search).get('m');
      state.mode = (qm && ['watch','trace','write'].includes(qm)) ? qm : 'watch';
      openLetter(i, { mode: state.mode });
      return;
    }
  }
  showHome();
}

/* ============ الشبكة ============ */
function syncScriptUI() {
  document.body.classList.toggle('ruq', state.script === 'ruq');
  $$('.segbtn').forEach(b => {
    const on = b.dataset.script === state.script;
    b.classList.toggle('is-on', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
  $$('.sbtn').forEach(b => b.classList.toggle('is-on', b.dataset.script === state.script));
}

function setScript(sc) {
  if (state.script === sc) return;
  state.script = sc;
  localStorage.setItem('khattiin.script', sc);
  syncScriptUI();
  buildGrid();
  if (!viewLetter.hidden) openLetter(state.idx, { mode: state.mode });
}

function buildGrid() {
  const grid = $('#lettersGrid');
  syncScriptUI();
  grid.innerHTML = '';
  for (const L of LETTERS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'lcard';
    b.setAttribute('aria-label', t('letterCardAria', { name: L.name }));
    let conn = L.connect ? `ـ${L.ch}ـ` : `ـ${L.ch}`;
    if (state.script === 'ruq' && typeof CON2 !== 'undefined' && CON2.ruq && CON2.ruq[L.id]) conn = CON2.ruq[L.id].text;
    b.innerHTML = `<span class="gl">${L.ch}</span><span class="gl-conn">${conn}</span><span class="nm">${L.name}</span>`;
    b.onclick = () => {
      /* نفس الحرف؟ الـhash مش هيتغير، فبنعيد التوجيه يدوي عشان الحالة تتصفّر */
      if (location.hash === '#letter/' + L.id) route();
      else location.hash = 'letter/' + L.id;
    };
    grid.appendChild(b);
  }
}

/* ============ الأحداث ============ */
$$('.tab').forEach(t => t.onclick = () => setMode(t.dataset.mode));
$$('.fbtn').forEach(b => b.onclick = () => {
  if (state.form === b.dataset.form) return;
  state.form = b.dataset.form;
  openLetter(state.idx, { mode: state.mode });
});
$$('.sbtn').forEach(b => b.onclick = () => setScript(b.dataset.script));
$$('.segbtn').forEach(b => b.onclick = () => setScript(b.dataset.script));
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

document.addEventListener('visibilitychange', () => { if (document.hidden) { player.pause(); chalk.stop(); } });

/* ============ زر الصوت ============ */
function renderSound() {
  const b = $('#sndBtn');
  if (!b) return;
  b.classList.toggle('is-off', !SOUND);
  b.setAttribute('aria-pressed', SOUND ? 'true' : 'false');
  b.setAttribute('aria-label', t(SOUND ? 'soundOnAria' : 'soundOffAria'));
  b.title = t(SOUND ? 'soundOnAria' : 'soundOffAria');
}
$('#sndBtn').onclick = () => {
  SOUND = !SOUND;
  try { localStorage.setItem('khattiin.sound', SOUND ? '1' : '0'); } catch (e) {}
  chalk.setOn(SOUND);
  if (!SOUND) exSoundOff();
  renderSound();
  if (SOUND) chalk.tap();
};

/* أول تفاعل يفتح الصوت — لا تشغيل تلقائي قبله */
['pointerdown', 'keydown', 'touchstart'].forEach(ev =>
  window.addEventListener(ev, () => chalk.unlock(), { capture: true, once: true, passive: true }));

/* ============ الوضع الليلي ============ */
let THEME = (function () {
  try { const s = localStorage.getItem('khattiin.theme'); if (s === 'dark' || s === 'light') return s; } catch (e) {}
  return 'light';   /* الافتراضي فاتح لأي زائر جديد؛ الداكن اختياري ويُحفظ */
})();
function renderTheme() {
  const b = $('#themeBtn');
  if (!b) return;
  const dark = THEME === 'dark';
  b.setAttribute('aria-pressed', dark ? 'true' : 'false');
  b.setAttribute('aria-label', t(dark ? 'themeDarkAria' : 'themeLightAria'));
  b.title = t(dark ? 'themeDarkAria' : 'themeLightAria');
}
function applyTheme(th, save) {
  THEME = th === 'dark' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', THEME);
  if (save !== false) { try { localStorage.setItem('khattiin.theme', THEME); } catch (e) {} }
  const m = document.querySelector('meta[name="theme-color"]');
  if (m) m.setAttribute('content', THEME === 'dark' ? '#12180F' : '#24591C');
  renderTheme();
}
if ($('#themeBtn')) $('#themeBtn').onclick = () => { applyTheme(THEME === 'dark' ? 'light' : 'dark'); chalk.tap(); };
applyTheme(THEME, false);

/* نقرة خفيفة لكل زر إجراء في الموقع — نفس زر الكتم يشملها، ولا صوت قبل أول تفاعل */
document.addEventListener('click', (e) => {
  const el = e.target.closest('button, a');
  if (!el || el.disabled) return;
  if (el.id === 'sndBtn') return;
  if (el.classList.contains('brand')) return;
  chalk.tap();
}, true);

/* ============ مبدّل اللغة ============ */
const langBtn = $('#langBtn'), langMenu = $('#langMenu'), langWrap = $('#langWrap');
function closeLangMenu() { langMenu.hidden = true; langBtn.setAttribute('aria-expanded', 'false'); }
langBtn.onclick = (e) => {
  e.stopPropagation();
  const open = langMenu.hidden;
  langMenu.hidden = !open;
  langBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
};
$$('.langopt').forEach(b => {
  b.onclick = (e) => { e.stopPropagation(); closeLangMenu(); if (b.dataset.lang !== LANG) applyLang(b.dataset.lang); };
});
document.addEventListener('click', (e) => { if (!langMenu.hidden && !langWrap.contains(e.target)) closeLangMenu(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeLangMenu(); });

/* ============ أمثلة: الحرف داخل كلمة (أول / وسط / آخر) ============ */
const EXAMPLES = {
  'ا': { a: 'أَسَد', m: 'كَاتِب', e: 'عَصَا' },
  'ب': { a: 'بَيت', m: 'كِتَاب', e: 'قَلْب' },
  'ت': { a: 'تُفَّاح', m: 'مِفْتَاح', e: 'بِنْت' },
  'ث': { a: 'ثَوْب', m: 'مِثَال', e: 'حَدِيث' },
  'ج': { a: 'جَمَل', m: 'نَجْم', e: 'ثَلْج' },
  'ح': { a: 'حَمَام', m: 'نَحْل', e: 'مِلْح' },
  'خ': { a: 'خُبْز', m: 'نَخْل', e: 'فَرْخ' },
  'د': { a: 'دَار', m: 'قَدَم', e: 'وَلَد' },
  'ذ': { a: 'ذَهَب', m: 'حَذَاء', e: 'أُسْتَاذ' },
  'ر': { a: 'رَجُل', m: 'قَرْن', e: 'قَمَر' },
  'ز': { a: 'زَهْرَة', m: 'مَزْرَعَة', e: 'خُبْز' },
  'س': { a: 'سَمَك', m: 'مَسْجِد', e: 'شَمْس' },
  'ش': { a: 'شَمْس', m: 'عُشْب', e: 'رِيش' },
  'ص': { a: 'صَقْر', m: 'عَصِير', e: 'قَمِيص' },
  'ض': { a: 'ضِفْدَع', m: 'مِضْرَب', e: 'أَرْض' },
  'ط': { a: 'طَائِر', m: 'قِطَار', e: 'خَيْط' },
  'ظ': { a: 'ظِلّ', m: 'مَظْهَر', e: 'لَفْظ' },
  'ع': { a: 'عَيْن', m: 'شَعْر', e: 'مَنْع' },
  'غ': { a: 'غَزَال', m: 'مَغْرِب', e: 'فَرْغ' },
  'ف': { a: 'فِيل', m: 'مِفْتَاح', e: 'خَوْف' },
  'ق': { a: 'قَمَر', m: 'نَقْش', e: 'وَرَق' },
  'ك': { a: 'كِتَاب', m: 'سُكَّر', e: 'مَلِك' },
  'ل': { a: 'لَيْل', m: 'قَلَم', e: 'جَمَل' },
  'م': { a: 'مَاء', m: 'نَمْل', e: 'قَلَم' },
  'ن': { a: 'نَجْم', m: 'مَنْزِل', e: 'لَبَن' },
  'ه': { a: 'هَدَف', m: 'نَهْر', e: 'وَجْه' },
  'و': { a: 'وَرَق', m: 'حَوْل', e: 'نَحْو' },
  'ي': { a: 'يَد', m: 'بَيت', e: 'كُرْسِي' },
};

const exPanel = $('#exPanel');
const ex = { rows: [], total: 0, vt: 0, playing: false, raf: 0, last: 0, off: 0, letter: null, ticks: {} };
/* صوت الأمثلة: نفس مُصنِّع الطباشير المستخدم في «شاهد»، مقودًا بتقدّم الأنيميشن نفسه */
function exSoundOn() { if (!SOUND) return; if (!chalk.playing) chalk.start(); }
function exSoundOff() { if (chalk.playing) chalk.stop(); }

function exPick(letter, pos, off) {
  const list = ((WORD_BANK[letter.ch] || {})[pos]) || [];
  const n = Math.min(5, list.length);
  const out = [];
  for (let i = 0; i < n; i++) out.push(list[(off + i) % list.length]);
  return out;
}

/* موضع الحرف المقصود داخل الكلمة حسب القسم: أول/وسط/آخر، مع تطبيع الهمزات والألف المقصورة */
function exLetterIdx(w, ch, pos) {
  const FAM = { 'ا': 'اأإآٱ', 'ي': 'يىئ', 'و': 'وؤ', 'ه': 'هة' };
  const fam = FAM[ch] || ch;
  const hits = [];
  for (let i = 0; i < w.length; i++) if (fam.indexOf(w.charAt(i)) >= 0) hits.push(i);
  if (!hits.length) return -1;
  if (pos === 'a') return hits[0];
  if (pos === 'e') return hits[hits.length - 1];
  for (const i of hits) if (i > 0 && i < w.length - 1) return i;
  return hits[0];
}

function buildExamples(letter, off) {
  ex.letter = letter;
  ex.off = off || 0;
  const secs = [['exStart', 'a'], ['exMiddle', 'm'], ['exEnd', 'e']];
  const plan = [], posPlan = [];
  let html = '';
  for (const sec of secs) {
    const words = exPick(letter, sec[1], ex.off);
    html += '<div class="exsec"><div class="exsec-h">' + t(sec[0]) + '</div><div class="exlist">';
    if (!words.length) html += '<div class="exnone">' + t('exNone') + '</div>';
    for (const w of words) {
      html += '<div class="exw" role="button" tabindex="0" data-word="' + w + '" aria-label="' + w + '"><span class="exw-in"><span class="exw-b">' + w + '</span><span class="exw-h" aria-hidden="true">' + w + '</span></span></div>';
      plan.push(w); posPlan.push(sec[1]);
    }
    html += '</div></div>';
  }
  exPanel.innerHTML = html;
  exFit();
  const rows = [].slice.call(exPanel.querySelectorAll('.exw'));
  ex.rows = []; ex.ticks = {};
  ex.sndRow = null; ex.sndN = 0;
  rows.forEach((row, i) => {
    const w = plan[i], pos = posPlan[i];
    const base = row.querySelector('.exw-b');
    const hi = row.querySelector('.exw-h');
    const inner = row.querySelector('.exw-in');
    const idx = exLetterIdx(w, letter.ch, pos);
    const ir = inner.getBoundingClientRect();
    try {
      if (idx >= 0 && base.firstChild) {
        const rg = document.createRange();
        rg.setStart(base.firstChild, idx); rg.setEnd(base.firstChild, idx + 1);
        const br = rg.getBoundingClientRect();
        if (br.width > 0 && ir.width > 0) {
          const leftPct = Math.max(0, (br.left - ir.left - 3) / ir.width * 100);
          const rightPct = Math.max(0, (ir.right - br.right - 3) / ir.width * 100);
          hi.style.clipPath = 'inset(0 ' + rightPct.toFixed(2) + '% 0 ' + leftPct.toFixed(2) + '%)';
        }
      }
    } catch (e) {}
    /* حدود الحروف: كل حرف يُلمس لحظة وصول حدّ الكشف إلى طرفه الأيمن */
    const trig = [];
    try {
      const tn = base.firstChild;
      if (tn && tn.length && ir.width > 0) {
        for (let k = 0; k < tn.length; k++) {
          const rg = document.createRange();
          rg.setStart(tn, k); rg.setEnd(tn, k + 1);
          const cr = rg.getBoundingClientRect();
          if (!cr.width) continue;
          trig.push(clamp(1 - (cr.right - ir.left) / ir.width, 0, 1));
        }
      }
    } catch (e) {}
    hi.style.display = 'block';
    row.onclick = () => openWord(w);
    row.onkeydown = (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); openWord(w); } };
    ex.rows.push({ el: inner, card: row, hi: hi, dur: 240 + 110 * w.length, start: 0, w: ir.width, trig: trig });
  });
  let t0 = 280;
  for (const r of ex.rows) { r.start = t0; t0 += r.dur + 150; }
  ex.total = t0 + 200;
  exApply(0);
}

/* ملاءمة الصف: حجم خط لكل قسم يتدرّج حتى تدخل كل كلمات القسم في سطر واحد، بحد أدنى مقروء */
function exFit() {
  const EX_MIN = 21.5;
  const lists = [].slice.call(exPanel.querySelectorAll('.exlist'));
  const info = [];
  for (const list of lists) {
    const cards = [].slice.call(list.querySelectorAll('.exw'));
    if (!cards.length) continue;
    const pairs = cards.map(c => [c.querySelector('.exw-b'), c.querySelector('.exw-h')]);
    const base = parseFloat(getComputedStyle(pairs[0][0]).fontSize) || 31;
    const set = v => pairs.forEach(p => p.forEach(e => { if (e) e.style.fontSize = v + 'px'; }));
    set(base);
    const cs = getComputedStyle(list);
    const gap = parseFloat(cs.columnGap) || 0;
    const avail = list.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0) - 1;
    if (!avail) continue;
    const total = () => cards.reduce((s, c) => s + c.getBoundingClientRect().width, 0) + gap * (cards.length - 1);
    let fs = base, guard = 0;
    while (total() > avail + 0.5 && fs > EX_MIN && guard++ < 20) {
      const k = Math.max(0.85, Math.min(0.985, avail / total()));
      fs = Math.max(EX_MIN, fs * k);
      set(fs);
    }
    info.push({ set: set, fs: fs });
  }
  /* حجم واحد للأقسام الثلاثة: أصغر حجم لزم، عشان الصفحة تبقى متسقة */
  if (info.length > 1) {
    let m = info[0].fs;
    for (const it of info) if (it.fs < m) m = it.fs;
    for (const it of info) if (it.fs !== m) it.set(m);
  }
}

function exApply(vt) {
  /* الكلمة ظاهرة دايمًا: الكشف بقى على طبقة التلوين الحمرا بس، فلو الأنيميشن
     اتأخر أو وقف مفيش كلمة مختفية. */
  for (const r of ex.rows) {
    r.el.style.clipPath = '';
    const p = clamp((vt - r.start) / r.dur, 0, 1);
    if (r.hi) r.hi.style.opacity = p > 0 ? '1' : '0';
  }
}

/* الصوت: حفيف متصل أثناء الكتابة فقط + طرقة لكل حرف لحظة رسمه، كلها من ex.vt نفسه */
function exSound() {
  if (!ex.playing) { exSoundOff(); return; }
  let act = null;
  for (let i = 0; i < ex.rows.length; i++) {
    const r = ex.rows[i];
    if (ex.vt >= r.start && ex.vt <= r.start + r.dur) { act = r; break; }
  }
  if (!act) { exSoundOff(); ex.sndRow = null; return; }
  exSoundOn();
  const p = clamp((ex.vt - act.start) / act.dur, 0, 1);
  const pxPerMs = act.w / act.dur;
  chalk.level(clamp(0.2 + pxPerMs * 1.1, 0.3, 1));
  if (ex.sndRow !== act) { ex.sndRow = act; ex.sndN = 0; }
  let n = 0;
  for (let i = 0; i < act.trig.length; i++) if (act.trig[i] <= p) n++;
  let fired = 0;
  while (ex.sndN < n && fired < 2) { chalk.penTick(); ex.sndN++; fired++; }
  if (ex.sndN < n) ex.sndN = n;
}

function exTick(now) {
  if (!ex.playing) return;
  const dt = Math.min(64, now - ex.last);
  ex.last = now;
  ex.vt += dt * state.speed;
  if (ex.vt >= ex.total) { exDone(); return; }
  exApply(ex.vt);
  exSound();
  ex.raf = requestAnimationFrame(exTick);
}

function exPlay() {
  if (!ex.rows.length) return;
  if (ex.playing) return;
  if (ex.vt >= ex.total) { ex.vt = 0; exApply(0); }
  ex.playing = true;
  ex.last = performance.now();
  ex.raf = requestAnimationFrame(exTick);
  setExPauseLabel(true);
}

function exPause() {
  ex.playing = false;
  if (ex.raf) cancelAnimationFrame(ex.raf);
  ex.raf = 0;
  exSoundOff();
  setExPauseLabel(false);
}

function exStop() {
  ex.playing = false;
  if (ex.raf) cancelAnimationFrame(ex.raf);
  ex.raf = 0;
  exSoundOff();
}

function exDone() {
  ex.playing = false;
  if (ex.raf) cancelAnimationFrame(ex.raf);
  ex.raf = 0;
  ex.vt = ex.total;
  exApply(ex.total);
  exSoundOff();
  setExPauseLabel(false);
  if (state.repeat && state.mode === 'examples') {
    clearTimeout(ex.loopT);
    ex.loopT = setTimeout(function () {
      if (!state.repeat || state.mode !== 'examples') return;
      ex.vt = 0; exApply(0); exPlay();
    }, 900);
  }
}

function setExPauseLabel(playing) {
  const b = $('#exPause');
  if (!b) return;
  b.innerHTML = playing ? ICON.pause + '<span>' + t('pause') + '</span>' : ICON.play + '<span>' + t('resume') + '</span>';
}

/* ============ بدء التشغيل: بوابة قبل أول عرض ============ */
applyLang(LANG, false);

/* ما نكشفش أول شاشة قبل ما خطوطها وصورها تجهز، وبعدها كشف واحد بلا أي تظبيط */
function whenReady() {
  const tasks = [];
  if (document.fonts && document.fonts.load) {
    tasks.push(Promise.all([
      document.fonts.load(`700 ${GLYPH_SIZE}px 'Scheherazade New'`),
      document.fonts.load(`700 ${GLYPH_SIZE}px 'Aref Ruqaa'`),
      document.fonts.load('700 16px Tajawal'),
      document.fonts.load('400 16px Tajawal'),
      document.fonts.load('400 16px Lalezar'),
    ]).catch(() => {}));
  }
  if (document.fonts && document.fonts.ready) tasks.push(document.fonts.ready.catch(() => {}));
  const imgs = [].slice.call(document.querySelectorAll('.brand-logo, .fbrand-plate img'));
  imgs.forEach(im => {
    if (im.complete && im.naturalWidth) return;
    tasks.push(new Promise(res => {
      im.addEventListener('load', res, { once: true });
      im.addEventListener('error', res, { once: true });
    }));
  });
  const cap = new Promise(res => setTimeout(res, 1200));
  return Promise.race([Promise.all(tasks), cap]);
}
function revealApp() {
  document.documentElement.classList.remove('booting');
  document.body.classList.add('is-ready');
}
whenReady().then(() => {
  try { route(); if (!viewLetter.hidden) { buildModel(currentLetter()); } } catch (e) {}
  requestAnimationFrame(() => requestAnimationFrame(revealApp));
});

/* اختبار آلي للتقييم: يُشغَّل مباشرة عند ?selftest=1 */
if (new URLSearchParams(location.search).get('selftest') === '1') {
  setTimeout(() => {
    try { selfTest(); }
    catch (e) {
      const p = document.createElement('pre'); p.id = 'selftestout';
      p.textContent = 'SELFTESTERR ' + (e && e.message); document.body.appendChild(p);
    }
  }, 30);
}
