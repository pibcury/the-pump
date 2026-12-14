// Shared UI bits: icons, visuals, charts, sheets, toast.
import { html, useEffect, useRef, useState } from './vendor/preact-htm.js';
import { EX } from './data/exercises.js';
import { fmtW } from './engine.js';
import { BODY } from './data/bodymap.js';
import { MUSCLES } from './data/muscles.js';

const MNAME = { chest: 'Chest', 'upper-back': 'Lats & upper back', trapezius: 'Traps', 'front-deltoids': 'Front delts', 'back-deltoids': 'Rear delts',
  biceps: 'Biceps', triceps: 'Triceps', forearm: 'Forearms', abs: 'Abs', obliques: 'Obliques', 'lower-back': 'Lower back', gluteal: 'Glutes',
  hamstring: 'Hamstrings', quadriceps: 'Quads', calves: 'Calves', adductor: 'Adductors' };
export function muscleNames(id) {
  const ex = EX[id]; const [p, s] = MUSCLES[id] || [[], []];
  const side = ex.t === 'side' && ex.g === 'shoulders';
  const names = (arr) => {
    const out = []; for (const m of arr) {
      if (side && (m === 'front-deltoids' || m === 'back-deltoids')) { if (!out.includes('Side delts')) out.push('Side delts'); continue; }
      out.push(MNAME[m] || m);
    } return out;
  };
  return [names(p), names(s)];
}
const FIG = ({ view, p, s }) => html`<svg viewBox="0 0 100 200" class="fig">${BODY[view].map(([m, polys]) => {
  const fill = p.includes(m) ? 'var(--ac)' : s.includes(m) ? 'rgba(212,255,58,.38)' : m === 'head' || m === 'knees' ? '#323238' : '#2a2a30';
  return polys.map(pts => html`<polygon points=${pts} fill=${fill} />`);
})}</svg>`;
export const BodyMap = ({ id, size = 'sm' }) => {
  const [p, s] = MUSCLES[id] || [[], []];
  return html`<div class=${'bodymap ' + size}><${FIG} view="front" p=${p} s=${s} /><${FIG} view="back" p=${p} s=${s} /></div>`;
};

const P = {
  home: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  cal: 'M7 3v3M17 3v3M4 8h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z',
  chart: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  lib: 'M4 6h16M4 12h16M4 18h10',
  gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
  play: 'M7 4.5v15l12-7.5z',
  plus: 'M12 5v14M5 12h14',
  x: 'M6 6l12 12M18 6 6 18',
  check: 'M5 12.5l4.5 4.5L19 7',
  chev: 'M9 6l6 6-6 6',
  back: 'M15 6l-6 6 6 6',
  swap: 'M7 7h11l-3-3M17 17H6l3 3',
  run: 'M13 4a1.5 1.5 0 1 0 3 0 1.5 1.5 0 0 0-3 0M7 21l3-6 3 2v5M10 15l1-5-3 1-2 3M11 10l3-1 2 3 3 1',
  refresh: 'M4 12a8 8 0 0 1 14-5.3L20 9M20 4v5h-5M20 12a8 8 0 0 1-14 5.3L4 15M4 20v-5h5',
  trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
  pin: 'M12 21s-7-6.2-7-11a7 7 0 1 1 14 0c0 4.8-7 11-7 11zM12 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
  info: 'M12 8h.01M11 12h1v5h1M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  bolt: 'M13 3 4 14h7l-1 7 9-11h-7z',
  moon: 'M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4',
  up: 'M12 19V5M6 11l6-6 6 6',
  down: 'M12 5v14M6 13l6 6 6-6',
  skip: 'M6 5l9 7-9 7zM18 5v14',
};
export const Icon = ({ n, w = 2 }) => html`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width=${w} stroke-linecap="round" stroke-linejoin="round"><path d=${P[n]} /></svg>`;

export const imgSrc = (ex, j) => `img/ex/${ex.img}-${j}.webp`;
export const Thumb = ({ id }) => {
  const ex = EX[id];
  return html`<div class="thumb"><img src=${imgSrc(ex, 1)} loading="lazy" alt="" /></div>`;
};
export const Visual = ({ id, still }) => {
  const ex = EX[id];
  return html`<div class="vis" key=${id}>
    <img class="a" src=${imgSrc(ex, 0)} alt=${ex.n} />
    ${!still && html`<img class="b" src=${imgSrc(ex, 1)} alt="" />`}
    <div class="glow"></div>
    ${!still && html`<div class="vis-body"><${BodyMap} id=${id} size="md" /></div>`}
  </div>`;
};

export const loadLabel = (ex, w) => {
  if (ex.load === 'bw') return '';
  if (ex.load === 'db2') return `${fmtW(w)} lb ea`;
  return `${fmtW(w)} lb`;
};
export const repsLabel = (ex, r) => (ex.timed ? `${r}s` : `${r}`) + (ex.uni ? (ex.timed ? ' / side' : ' / side') : '');

export function Sparkline({ values, w = 84, h = 30 }) {
  if (!values || values.length < 2) return html`<svg class="spark" viewBox="0 0 ${w} ${h}"><line x1="2" x2=${w - 2} y1=${h / 2} y2=${h / 2} stroke="#2a2a2f" stroke-width="2" stroke-linecap="round" /></svg>`;
  const mn = Math.min(...values), mx = Math.max(...values), span = mx - mn || 1;
  const pts = values.map((v, i) => [2 + (i * (w - 4)) / (values.length - 1), h - 4 - ((v - mn) / span) * (h - 8)]);
  const d = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
  const last = pts.at(-1);
  return html`<svg class="spark" viewBox="0 0 ${w} ${h}"><path d=${d} fill="none" stroke="#d4ff3a" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" /><circle cx=${last[0]} cy=${last[1]} r="3" fill="#d4ff3a" /></svg>`;
}

export function LineChart({ points, unit = '' }) {
  // points: [{x: label, y}]
  const W = 340, H = 180, pl = 34, pr = 10, pt = 14, pb = 24;
  if (!points.length) return html`<div class="empty sm">No data yet</div>`;
  const ys = points.map(p => p.y); let mn = Math.min(...ys), mx = Math.max(...ys);
  if (mn === mx) { mn -= 5; mx += 5; }
  const pad = (mx - mn) * 0.15; mn = Math.max(0, mn - pad); mx += pad;
  const X = (i) => pl + (points.length === 1 ? (W - pl - pr) / 2 : (i * (W - pl - pr)) / (points.length - 1));
  const Y = (v) => pt + (1 - (v - mn) / (mx - mn)) * (H - pt - pb);
  const d = points.map((p, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(p.y).toFixed(1)).join(' ');
  const area = d + ` L ${X(points.length - 1)} ${H - pb} L ${X(0)} ${H - pb} Z`;
  const ticks = [mn, (mn + mx) / 2, mx];
  return html`<svg class="chart" viewBox="0 0 ${W} ${H}">
    <defs><linearGradient id="g" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#d4ff3a" stop-opacity=".22" /><stop offset="1" stop-color="#d4ff3a" stop-opacity="0" /></linearGradient></defs>
    ${ticks.map(t => html`<g><line x1=${pl} x2=${W - pr} y1=${Y(t)} y2=${Y(t)} stroke="#222226" /><text x=${pl - 6} y=${Y(t) + 4} fill="#5d5d66" font-size="10" text-anchor="end">${Math.round(t)}</text></g>`)}
    <path d=${area} fill="url(#g)" />
    <path d=${d} fill="none" stroke="#d4ff3a" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" />
    ${points.map((p, i) => html`<circle cx=${X(i)} cy=${Y(p.y)} r="3.5" fill="#0a0a0b" stroke="#d4ff3a" stroke-width="2" />`)}
    <text x=${pl} y=${H - 6} fill="#5d5d66" font-size="10">${points[0].x}</text>
    ${points.length > 1 && html`<text x=${W - pr} y=${H - 6} fill="#5d5d66" font-size="10" text-anchor="end">${points.at(-1).x}</text>`}
  </svg>`;
}

// Bottom sheet: close with the × button, a tap outside, Esc, or by dragging it down.
export function Sheet({ onClose, children }) {
  const ref = useRef(null);
  const drag = useRef(null);
  const [closing, setClosing] = useState(false);
  const close = () => { if (closing) return; setClosing(true); setTimeout(onClose, 200); };
  useEffect(() => {
    document.body.style.overflow = 'hidden';
    const esc = (e) => { if (e.key === 'Escape') close(); };
    addEventListener('keydown', esc);
    return () => { document.body.style.overflow = ''; removeEventListener('keydown', esc); };
  }, []);
  const el = () => ref.current;
  const onStart = (e) => {
    const sh = el(); if (!sh) return;
    const fromHandle = e.target.closest && e.target.closest('.sheet-top');
    if (!fromHandle && sh.scrollTop > 0) return; // let content scroll first
    drag.current = { x0: e.touches[0].clientX, y0: e.touches[0].clientY, t0: Date.now(), dy: 0, handle: !!fromHandle };
  };
  const onMove = (e) => {
    const d = drag.current; if (!d) return;
    const dy = e.touches[0].clientY - d.y0, dx = e.touches[0].clientX - d.x0;
    if (!d.active && Math.abs(dx) > Math.abs(dy)) { drag.current = null; return; } // sideways swipe: not a dismiss
    if (dy <= 0 && !d.active) { drag.current = null; return; } // scrolling up: not a dismiss
    d.active = true; d.dy = Math.max(0, dy);
    if (e.cancelable) e.preventDefault();
    const sh = el(); sh.style.transition = 'none'; sh.style.transform = `translateY(${d.dy}px)`;
  };
  const onEnd = () => {
    const d = drag.current; drag.current = null; if (!d || !d.active) return;
    const sh = el(); const fast = d.dy / Math.max(1, Date.now() - d.t0) > 0.6;
    sh.style.transition = 'transform .2s ease-out';
    if (d.dy > 110 || (fast && d.dy > 40)) { sh.style.transform = 'translateY(100%)'; setClosing(true); setTimeout(onClose, 200); }
    else sh.style.transform = '';
  };
  return html`<div>
    <div class=${'scrim' + (closing ? ' out' : '')} onClick=${close}></div>
    <div class=${'sheet' + (closing ? ' out' : '')} ref=${ref} onTouchStart=${onStart} onTouchMove=${onMove} onTouchEnd=${onEnd}>
      <div class="sheet-top"><div class="grab"></div><button class="sheet-x" onClick=${close} aria-label="Close"><${Icon} n="x" w="2.4" /></button></div>
      ${children}
    </div>
  </div>`;
}

export function MiniStep({ value, onChange, step = 1, min = 0, max = 999, fmt = (v) => v }) {
  return html`<div class="mini-step"><button onClick=${() => onChange(Math.max(min, value - step))}>−</button><span class="num">${fmt(value)}</span><button onClick=${() => onChange(Math.min(max, value + step))}>+</button></div>`;
}

let toastSet = null;
export function Toaster() {
  const [msg, setMsg] = useState(null);
  toastSet = setMsg;
  useEffect(() => { if (!msg) return; const t = setTimeout(() => setMsg(null), 2200); return () => clearTimeout(t); }, [msg]);
  return msg ? html`<div class="toast">${msg}</div>` : null;
}
export const toast = (m) => toastSet && toastSet(m);

export const fmtDate = (s, opts = { weekday: 'short', month: 'short', day: 'numeric' }) => {
  const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('en-US', opts);
};
export const fmtDur = (sec) => { const m = Math.round(sec / 60); return m >= 60 ? `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m` : `${m} min`; };
export const fmtClock = (sec) => { sec = Math.max(0, Math.floor(sec)); const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60; const p = (x) => String(x).padStart(2, '0'); return h ? `${h}:${p(m)}:${p(s)}` : `${m}:${p(s)}`; };

// Weekly bar chart: values[], labels[]; last bar = current week (accent)
export function BarChart({ values, labels, fmt = (v) => v }) {
  const W = 340, H = 150, pb = 22, pt = 22;
  const mx = Math.max(1, ...values);
  const n = values.length, gap = 8, bw = (W - gap * (n - 1)) / n;
  const prev = values.slice(0, -1).filter(v => v > 0);
  const avg = prev.length ? prev.reduce((a, b) => a + b, 0) / prev.length : 0;
  const Y = (v) => pt + (1 - v / mx) * (H - pt - pb);
  return html`<svg class="chart" viewBox="0 0 ${W} ${H}" style="height:150px">
    ${values.map((v, i) => { const x = i * (bw + gap); const cur = i === n - 1; const h = Math.max(v ? 3 : 0, H - pb - Y(v));
      return html`<g>
        <rect x=${x} y=${H - pb - h} width=${bw} height=${h} rx="5" fill=${cur ? '#d4ff3a' : '#3a3f2a'} />
        ${v === 0 && html`<rect x=${x} y=${H - pb - 2} width=${bw} height="2" rx="1" fill="#26262b" />`}
        ${(cur || i === values.indexOf(Math.max(...values))) && v > 0 && html`<text x=${x + bw / 2} y=${H - pb - h - 6} text-anchor="middle" font-size="11" font-weight="700" fill=${cur ? '#d4ff3a' : '#8d8d96'}>${fmt(v)}</text>`}
        <text x=${x + bw / 2} y=${H - 6} text-anchor="middle" font-size="10" fill=${cur ? '#f4f4f5' : '#5d5d66'}>${labels[i]}</text>
      </g>`; })}
    ${avg > 0 && html`<line x1="0" x2=${W} y1=${Y(avg)} y2=${Y(avg)} stroke="#8d8d96" stroke-width="1" stroke-dasharray="3 4" opacity=".6" />`}
  </svg>`;
}

export function Heatmap({ activity, weeks = 12, start, today }) {
  const cell = 14, g = 4, L = 14; // L = room for day letters
  const days = (i, d) => { const [y, m, dd] = start.split('-').map(Number); const t = new Date(y, m - 1, dd + i * 7 + d); t.setMinutes(t.getMinutes() - t.getTimezoneOffset()); return t.toISOString().slice(0, 10); };
  return html`<svg viewBox="0 0 ${L + weeks * (cell + g)} ${7 * (cell + g)}" style="width:100%;display:block">
    ${'MTWTFSS'.split('').map((c, d) => html`<text x="0" y=${d * (cell + g) + cell / 2 + 3.5} font-size="9.5" font-weight="600" fill="#5d5d66">${c}</text>`)}
    ${Array.from({ length: weeks }, (_, i) => Array.from({ length: 7 }, (_, d) => {
      const date = days(i, d); const a = activity[date]; const future = date > today;
      const fill = a === 'lift' ? '#d4ff3a' : a === 'run' ? 'rgba(212,255,58,.35)' : future ? 'transparent' : '#1f1f23';
      return html`<rect x=${L + i * (cell + g)} y=${d * (cell + g)} width=${cell} height=${cell} rx="3.5" fill=${fill} stroke=${date === today ? '#f4f4f5' : future ? '#1f1f23' : 'none'} stroke-width="1.5" />`;
    }))}
  </svg>`;
}
