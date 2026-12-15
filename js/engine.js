// The Pump — training engine: progression, routine generation, weekly planning.
import { EXERCISES, EX, GROUPS, RUNS } from './data/exercises.js';

// ───────────────────────── dates
export const iso = (d = new Date()) => {
  const x = new Date(d); x.setMinutes(x.getMinutes() - x.getTimezoneOffset());
  return x.toISOString().slice(0, 10);
};
export const parseISO = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (s, n) => { const d = parseISO(s); d.setDate(d.getDate() + n); return iso(d); };
export const daysBetween = (a, b) => Math.round((parseISO(b) - parseISO(a)) / 864e5);
export const weekStart = (s = iso()) => { const d = parseISO(s); const wd = (d.getDay() + 6) % 7; return addDays(s, -wd); };

// ───────────────────────── defaults
export const DEFAULT_SETTINGS = {
  location: 'hamptons',
  locations: {
    hamptons: { name: 'Hamptons', equip: ['db', 'bench', 'incline'], dumbbells: [10, 15, 20, 25, 30, 35] },
    ny: { name: 'NYC', equip: ['db', 'bench', 'incline', 'machine', 'cable', 'bar'],
      dumbbells: [5, 10, 12.5, 15, 17.5, 20, 22.5, 25, 27.5, 30, 32.5, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 90, 100] },
  },
  stackStep: 5,
  rest: { c: 90, i: 60, core: 45 },
  minutes: 60,
  ex: {}, // per-exercise overrides: { rr:[a,b], sets:n, hidden:true }
};

export const settingsFor = (s) => ({ ...DEFAULT_SETTINGS, ...s, rest: { ...DEFAULT_SETTINGS.rest, ...(s?.rest || {}) } });
export const loc = (S) => S.locations[S.location] || Object.values(S.locations)[0];

// ───────────────────────── exercise helpers
export const repRange = (ex, S) => S.ex?.[ex.id]?.rr || ex.rr;
export const isAvailable = (ex, L) => ex.eq.every(t => L.equip.includes(t));
export const usesWeight = (ex) => ex.load !== 'bw';
// Epley, damped above 12 reps (high-rep sets overstate strength)
const effR = (r) => (r <= 12 ? r : 12 + (Math.min(r, 40) - 12) / 2);
export const e1rm = (w, r) => (w > 0 ? w * (1 + effR(r) / 30) : 0);
export const repsAt = (e1, w) => { const re = (e1 / w - 1) * 30; return re <= 12 ? re : 12 + (re - 12) * 2; };

export function weightSteps(ex, S, L = loc(S)) {
  if (ex.load === 'stack') {
    const st = S.stackStep || 5; return Array.from({ length: 80 }, (_, i) => (i + 1) * st);
  }
  if (ex.load === 'db1' || ex.load === 'db2') return [...L.dumbbells].sort((a, b) => a - b);
  return [0];
}
const nearestBelow = (steps, w) => { let b = steps[0]; for (const s of steps) if (s <= w + 1e-6) b = s; return b; };
export const nextStep = (steps, w, dir = 1) => {
  const sorted = [...steps].sort((a, b) => a - b);
  if (dir > 0) return sorted.find(s => s > w + 1e-6) ?? sorted.at(-1);
  return [...sorted].reverse().find(s => s < w - 1e-6) ?? sorted[0];
};

// ───────────────────────── history
// sessions: [{ id, date, items:[{ exId, sets:[{w,r,done}] , skipped }] }]
export function buildHistory(sessions) {
  const h = {};
  const sorted = [...sessions].filter(s => s.status !== 'active').sort((a, b) => (a.date + (a.startedAt || '')).localeCompare(b.date + (b.startedAt || '')));
  for (const s of sorted) for (const it of s.items || []) {
    const done = (it.sets || []).filter(x => x.done);
    if (!done.length) continue;
    const best = done.reduce((m, x) => Math.max(m, e1rm(x.w, x.r)), 0);
    const top = done.reduce((m, x) => Math.max(m, x.w || 0), 0);
    const maxReps = done.reduce((m, x) => Math.max(m, x.r || 0), 0);
    (h[it.exId] ||= []).push({ date: s.date, sid: s.id, sets: done, best, top, maxReps, baseline: !!s.baseline, loc: s.location, locName: s.locName });
  }
  return h;
}
export const lastDone = (h, id) => h[id]?.at(-1) || null;
export const lastDate = (h, id) => h[id]?.at(-1)?.date || null;

// ───────────────────────── prescription
const DEFAULT_START = { 'db2:c': 20, 'db2:i': 15, 'db1:c': 25, 'db1:i': 20, 'db1:core': 15, 'db2:core': 15, 'stack:c': 70, 'stack:i': 30, 'stack:core': 40 };

// Prescription for today. `n` = number of sets (e.g. a 2-set baseline). With fewer sets than last time,
// reps (or the weight) go up so total work doesn't drop; from set 3 on, the rep target allows one rep of fatigue.
export function prescribe(ex, H, S, L = loc(S), n = null) {
  const p = basePrescribe(ex, H, S, L);
  const N = n || p.sets;
  let { w, reps, note } = p;
  const [lo, hi] = p.rr;
  const last = (H[ex.id] || []).at(-1);
  if (last && !last.baseline && usesWeight(ex) && w > 0 && N < last.sets.length) {
    const vol = last.sets.reduce((a, x) => a + x.w * x.r, 0);
    const need = Math.ceil(vol / (N * w));
    if (need > reps) {
      if (need <= hi + 2) { reps = need; note = `${N} sets today — ${need} reps keeps your volume`; }
      else {
        const up = nextStep(weightSteps(ex, S, L), w, 1);
        if (up > w) { w = up; reps = Math.max(lo, Math.min(hi + 2, Math.ceil(vol / (N * up)))); note = `${N} sets today — heavier to keep your volume`; }
        else { reps = Math.min(need, hi + 4); note = `${N} sets today — extra reps keep your volume`; }
      }
    }
  }
  const perSet = Array.from({ length: N }, (_, k) => ({ w, r: usesWeight(ex) && k >= 2 ? Math.max(lo, reps - 1) : reps }));
  return { ...p, sets: N, w, reps, note, perSet };
}

function basePrescribe(ex, H, S, L = loc(S)) {
  const rr = repRange(ex, S);
  const sets = S.ex?.[ex.id]?.sets || defaultSets(ex);
  const hist = H[ex.id] || [];
  const last = hist.at(-1);

  if (!usesWeight(ex)) {
    // bodyweight / timed: progress reps (or seconds)
    if (!last) return { sets, reps: rr[0], w: 0, rr, note: '' };
    if (last.baseline) return { sets, reps: last.maxReps, w: 0, rr, note: 'Match your baseline with slower, cleaner reps' };
    const lastBest = last.maxReps;
    const allTop = last.sets.every(x => x.r >= rr[1]);
    const step = ex.timed ? 5 : 1;
    const target = allTop ? lastBest + step : Math.max(rr[0], Math.min(rr[1], lastBest + step));
    return { sets, reps: target, w: 0, rr, note: allTop ? (ex.timed ? `+${step}s from last time` : 'Beat last time by a rep') : '' };
  }

  const steps = weightSteps(ex, S, L);
  const mid = Math.round((rr[0] + rr[1]) / 2);

  if (!last) {
    const guess = DEFAULT_START[`${ex.load}:${ex.k}`] || 15;
    return { sets, reps: mid, w: nearestBelow(steps, guess), rr, note: 'First time — pick a weight you can do for the top of the range' };
  }

  const topSets = last.sets.filter(x => x.w === last.top);
  const minReps = Math.min(...topSets.map(x => x.r));
  const recentBest = Math.max(...hist.slice(-3).map(x => x.best));
  const available = steps.includes(last.top);
  const farOff = minReps > rr[1] + 2 || minReps < rr[0] - 2;

  let w, reps, note = '';
  if (!available || farOff || last.baseline) {
    // re-anchor from estimated 1RM (new location, new rep range, or baseline data)
    const sorted = [...steps].sort((a, b) => a - b);
    const ok = sorted.filter(x => repsAt(recentBest, x) >= rr[0] - 0.2);
    w = ok.length ? ok.at(-1) : sorted[0];
    const est = repsAt(recentBest, w);
    reps = Math.max(rr[0], Math.min(rr[1], Math.floor(est)));
    if (w === sorted.at(-1) && est > rr[1] + 1) { reps = Math.min(Math.floor(est), rr[1] + 8); note = 'Heaviest dumbbell here — slow 3-second lowering'; }
    else if (!available && !last.baseline) note = `Adjusted for ${L.name}`;
  } else if (topSets.every((x, i) => x.r >= rr[1] - (i >= 2 ? 1 : 0))) {
    const up = nextStep(steps, last.top, 1);
    if (up > last.top) { w = up; reps = rr[0]; note = `Up from ${fmtW(last.top)} — you hit ${rr[1]} last time`; }
    else { w = last.top; reps = Math.min(minReps + 1, rr[1] + 8); note = 'Heaviest dumbbell here — add a rep, slow the lowering'; }
  } else {
    const prev = hist.at(-2);
    const stalledLow = minReps < rr[0] && prev && prev.top === last.top && Math.min(...prev.sets.filter(x => x.w === prev.top).map(x => x.r)) < rr[0];
    if (stalledLow) { w = nextStep(steps, last.top, -1); reps = rr[0] + 2; note = 'Small reset — rebuild reps, then go again'; }
    else { w = last.top; reps = Math.max(rr[0], Math.min(rr[1], minReps + 1)); note = minReps >= rr[0] ? `Aim for ${reps} — 1 more than last time` : ''; }
  }
  return { sets, reps, w, rr, note };
}

export const fmtW = (w) => (w % 1 ? w.toFixed(1) : String(w));
export function defaultSets(ex) { return ex.k === 'core' ? 2 : 3; }

// ───────────────────────── timing
export const restFor = (ex, S) => S.ex?.[ex.id]?.rest ?? S.rest[ex.k] ?? 60;
export function exSeconds(ex, sets, reps, S) {
  const work = ex.timed ? reps : reps * 4;
  const perSet = work * (ex.uni ? 2 : 1);
  const rest = restFor(ex, S);
  return sets * perSet + (sets - 1) * rest + 60; // + setup/transition
}
// Total load in lb (weight × reps, both dumbbells counted) — for a logged session or a planned routine
export const sessionLoad = (s) => (s.items || []).reduce((a, it) => { const ex = EX[it.exId]; if (!ex) return a;
  return a + (it.sets || []).filter(x => x.done !== false).reduce((b, x) => b + (x.w || 0) * (x.r || 0) * (ex.load === 'db2' ? 2 : 1), 0); }, 0);
export function routineLoad(items, S, H, baseSets = null) {
  return Math.round(items.reduce((a, it) => { const ex = EX[it.exId]; if (!ex || !usesWeight(ex)) return a;
    const p = prescribe(ex, H, S, loc(S), it.sets || baseSets);
    return a + p.perSet.reduce((b, x) => b + x.w * x.r, 0) * (ex.load === 'db2' ? 2 : 1); }, 0));
}
export const fmtLoad = (v) => (v >= 1000 ? `${(v / 1000).toFixed(v >= 100000 ? 0 : 1)}k lb` : `${Math.round(v)} lb`);
export function routineMinutes(items, S, H) {
  let sec = 300; // warm-up
  for (const it of items) {
    const ex = EX[it.exId]; if (!ex) continue;
    const p = prescribe(ex, H, S);
    sec += exSeconds(ex, it.sets ?? p.sets, p.reps, S);
  }
  return Math.round(sec / 60);
}

// ───────────────────────── routine generation
const GROUP_WEIGHT = { chest: 1.4, back: 1.4, legs: 1.4, shoulders: 1.25, biceps: 0.8, triceps: 0.8, core: 0.7 };
const C_ORDER = { legs: 0, back: 1, chest: 2, shoulders: 3, triceps: 4, biceps: 5, core: 6 };
const I_ORDER = { shoulders: 0, chest: 1, back: 2, legs: 3, biceps: 4, triceps: 5, core: 6 };

// Workout style:
//  'blocks' — finish one muscle group before the next (all chest, then all shoulders…), core last
//  'rotate' — cycle through the muscle groups (chest, back, shoulders, chest, back…), so each group rests while you work the others
export const STYLES = { blocks: 'Blocks', rotate: 'Rotate' };
export const isFav = (S, id) => !!S.ex?.[id]?.fav;
// Equipment kind of an exercise: machines & cables, dumbbells, or bodyweight (a bench, bar or dip station still counts as bodyweight)
export const KINDS = { db: 'Dumbbells', machine: 'Machines', bw: 'Bodyweight' };
export const kindOf = (ex) => (ex.eq.some(t => t === 'machine' || t === 'cable') ? 'machine' : ex.eq.includes('db') ? 'db' : 'bw');
export function orderItems(items, style = 'blocks') {
  const within = (it) => { const ex = EX[it.exId]; return (ex.k === 'c' ? 0 : ex.k === 'i' ? 10 : 20) + (ex.g === 'shoulders' && ex.t === 'rear' ? 1 : 0); };
  const byGroup = {};
  for (const it of items) (byGroup[EX[it.exId].g] ||= []).push(it);
  for (const g in byGroup) byGroup[g].sort((a, b) => within(a) - within(b));
  const order = Object.keys(byGroup).sort((a, b) => C_ORDER[a] - C_ORDER[b]);
  if (style === 'rotate') {
    const out = []; const lanes = order.map(g => [...byGroup[g]]);
    while (lanes.some(l => l.length)) for (const l of lanes) if (l.length) out.push(l.shift());
    return out;
  }
  return order.flatMap(g => byGroup[g]);
}

// recent: { exId: 'YYYY-MM-DD' } most recent use (history + other planned days)
function scoreEx(ex, ctx) {
  const { date, recent, usedTargets, firstInGroup, H } = ctx;
  let s = ex.tier * 1.2;
  if (firstInGroup) s += ex.k === 'c' ? 2.5 : 0;
  if (usedTargets.has(`${ex.g}:${ex.t}`)) s -= 3;
  const last = recent[ex.id];
  if (last) {
    const d = Math.abs(daysBetween(last, date));
    if (d === 0) s -= 4; else if (d <= 2) s -= 2.5; else if (d <= 4) s -= 1; else s += 0.3;
  } else s += 0.6;
  if (H[ex.id]?.length) s += 0.6; // continuity of progression
  if (ex.load === 'bw' && !['core', 'legs'].includes(ex.g) && ctx.hasWeights) s -= 1.5; // prefer loadable moves for growth
  s += ctx.rand() * 0.9; // small variety
  return s;
}

function seededRand(seed) {
  let x = 0; for (const c of seed) x = (x * 31 + c.charCodeAt(0)) >>> 0;
  return () => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return ((x >>> 0) % 10000) / 10000; };
}

export function generateRoutine({ groups, minutes, S, H, date = iso(), recent = {}, seed = '', style = 'blocks', favOnly = false, kinds = null, baseSets = null }) {
  const L = loc(S);
  let pool = EXERCISES.filter(ex => groups.includes(ex.g) && isAvailable(ex, L) && !S.ex?.[ex.id]?.hidden && (!kinds?.length || kinds.includes(kindOf(ex))));
  const noFavs = [];
  if (favOnly) {
    // favorites only — but a group with no favorite available here still gets exercises from the full list
    pool = pool.filter(ex => isFav(S, ex.id) || !pool.some(o => o.g === ex.g && isFav(S, o.id)));
    for (const g of groups) if (!pool.some(ex => ex.g === g && isFav(S, ex.id)) && pool.some(ex => ex.g === g)) noFavs.push(g);
  }
  const rand = seededRand(date + groups.join() + seed);
  const budget = minutes * 60;
  const picked = []; const count = Object.fromEntries(groups.map(g => [g, 0]));
  const usedTargets = new Set();
  const recentAll = { ...recent };
  for (const [id, arr] of Object.entries(H)) { const real = arr.filter(x => !x.baseline); if (!real.length) continue; const d = real.at(-1).date; if (!recentAll[id] || recentAll[id] < d) recentAll[id] = d; }

  const cost = (ex) => { const p = prescribe(ex, H, S, L, baseSets); return exSeconds(ex, p.sets, p.reps, S); };
  let used = 300;
  for (let guard = 0; guard < 30; guard++) {
    const order = [...groups].filter(g => count[g] < (g === 'core' ? 3 : 4) && pool.some(e => e.g === g && !picked.includes(e)))
      .sort((a, b) => count[a] / GROUP_WEIGHT[a] - count[b] / GROUP_WEIGHT[b]);
    if (!order.length) break;
    let added = false;
    for (const g of order) {
      const cands = pool.filter(e => e.g === g && !picked.includes(e));
      if (!cands.length) continue;
      const ctx = { date, recent: recentAll, usedTargets, firstInGroup: count[g] === 0, H, rand, hasWeights: L.equip.includes('db') };
      cands.sort((a, b) => scoreEx(b, ctx) - scoreEx(a, ctx));
      const best = cands[0];
      const c = cost(best);
      if (used + c > budget * 1.06 && picked.length >= 2) continue;
      picked.push(best); count[g]++; usedTargets.add(`${g}:${best.t}`); used += c; added = true;
      break;
    }
    if (!added) break;
  }
  let items = picked.map(ex => ({ exId: ex.id, sets: baseSets || prescribe(ex, H, S, L).sets }));
  // fill leftover time with an extra set on compounds; trim if over
  let total = () => 300 + items.reduce((a, it) => { const ex = EX[it.exId]; const p = prescribe(ex, H, S, L); return a + exSeconds(ex, it.sets, p.reps, S); }, 0);
  if (!baseSets) for (const it of items) { if (EX[it.exId].k === 'c' && total() + 150 < budget && it.sets < 4) it.sets++; }
  if (!baseSets) for (const it of items) { if (EX[it.exId].k === 'i' && total() + 150 < budget && it.sets < 4) it.sets++; } // e.g. a short favorites list
  if (!baseSets) for (const it of [...items].reverse()) { if (total() > budget * 1.05 && EX[it.exId].k !== 'c' && it.sets > 2) it.sets--; }
  items = orderItems(items, style);
  return { items, groups, minutes, style, baseSets, noFavs, estMin: Math.round(total() / 60) };
}

export function swapOptions(exId, items, S) {
  const ex = EX[exId]; const L = loc(S);
  const inUse = new Set(items.map(i => i.exId));
  return EXERCISES.filter(e => e.g === ex.g && e.id !== ex.id && !inUse.has(e.id) && isAvailable(e, L) && !S.ex?.[e.id]?.hidden)
    .sort((a, b) => (b.t === ex.t) - (a.t === ex.t) || b.tier - a.tier);
}

// ───────────────────────── weekly planner
const CLUSTERS = {
  push: ['chest', 'shoulders', 'triceps'],
  pull: ['back', 'biceps'],
  legs: ['legs'],
};
export const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function splitLabel(groups) {
  const g = new Set(groups);
  const has = (arr) => arr.every(x => g.has(x));
  const only = (arr) => [...g].filter(x => x !== 'core').every(x => arr.includes(x));
  if (g.size && only(CLUSTERS.push)) return 'Push';
  if (g.size && only(CLUSTERS.pull)) return 'Pull';
  if (g.size && only(['legs'])) return 'Legs';
  if (has(['chest', 'back']) && !g.has('legs')) return 'Upper';
  if (g.has('legs') && g.size >= 5) return 'Full body';
  return groups.filter(x => x !== 'core').map(x => GROUPS.find(y => y.id === x).name).join(' · ') || 'Core';
}

const clustersOf = (groups, sel) => Object.entries(CLUSTERS).filter(([, gs]) => gs.some(g => groups.includes(g) && sel.has(g))).map(([k]) => k);
export const withLoc = (S, locId) => (locId && S.locations[locId] ? { ...S, location: locId } : S);
const groupsOfSession = (s) => [...new Set((s.items || []).map(it => EX[it.exId]?.g).filter(Boolean))];

// Plans the remaining days of a week. Days already logged (or marked done) are kept as they are;
// earlier days with nothing logged stay empty. Muscle groups for the remaining lift days are picked
// so each selected cluster gets ~2 sessions for the week (counting what's already done) with 48h between.
export function generateWeek({ start, groups, liftDays, minutes, S, H, sessions = [], today = iso(), locByDay = {}, minutesByDay = {}, keep = [], style = 'blocks', favOnly = false, kinds = null, baseSets = null }) {
  const sel = new Set(groups);
  const clusters = Object.entries(CLUSTERS).filter(([, gs]) => gs.some(g => sel.has(g))).map(([k]) => k);
  const hits = Object.fromEntries(clusters.map(k => [k, 0]));
  let coreDays = 0;
  const logged = {};
  for (const s of sessions) if (!s.baseline && s.status === 'done' && s.date >= start && s.date <= addDays(start, 6)) (logged[s.date] ||= []).push(s);

  // 1) fixed days: logged, kept-as-done, or in the past
  const days = DAY_NAMES.map((_, i) => {
    const date = addDays(start, i);
    const kept = keep[i]?.status === 'done' ? keep[i] : null;
    const ls = logged[date];
    if (ls) {
      const g = [...new Set(ls.flatMap(groupsOfSession))];
      return { date, type: 'lift', status: 'done', logged: true, sessionId: ls.at(-1).id, groups: g, loc: ls.at(-1).location,
        title: ls.map(x => x.title).join(' + '), minutes: Math.round(ls.reduce((a, x) => a + (x.durationSec || 0), 0) / 60), items: ls.flatMap(x => x.items.map(it => ({ exId: it.exId }))) };
    }
    if (kept) return kept;
    if (date < today) return { date, type: 'empty', status: 'past' };
    return null;
  });
  const dayClusters = days.map(d => (d && d.type === 'lift' ? clustersOf(d.groups, sel) : []));
  days.forEach((d, i) => { if (d && d.type === 'lift') { dayClusters[i].forEach(k => hits[k]++); if (d.groups.includes('core')) coreDays++; } });

  // 2) plan the open days
  const open = days.map((d, i) => (d === null ? i : -1)).filter(i => i >= 0);
  const liftOpen = open.filter(i => liftDays[i]);
  const need = () => clusters.reduce((a, k) => a + Math.max(0, 2 - hits[k]), 0);
  const recent = {};
  let runN = days.filter(d => d && d.type === 'run').length;
  for (const i of open) {
    const date = addDays(start, i);
    const Sd = withLoc(S, locByDay[i] || S.location);
    if (liftDays[i]) {
      const prev = i > 0 ? dayClusters[i - 1] : [];
      const left = liftOpen.length - liftOpen.indexOf(i);
      const k = Math.max(1, Math.min(clusters.length, Math.ceil(need() / left)));
      const rank = (a, b) => (Math.max(0, 2 - hits[b]) - Math.max(0, 2 - hits[a])) || (hits[a] - hits[b]) || (clusters.indexOf(a) - clusters.indexOf(b));
      let pick = clusters.filter(c => 2 - hits[c] > 0 && !prev.includes(c)).sort(rank).slice(0, k);
      if (!pick.length) pick = clusters.filter(c => !prev.includes(c)).sort(rank).slice(0, 1);
      if (!pick.length) pick = [...clusters].sort(rank).slice(0, 1);
      pick.forEach(c => hits[c]++); dayClusters[i] = pick;
      const g = pick.flatMap(c => CLUSTERS[c].filter(x => sel.has(x)));
      const prevCore = i > 0 && days[i - 1]?.groups?.includes('core');
      if (sel.has('core') && coreDays < 3 && !prevCore) { g.push('core'); coreDays++; }
      if (!g.length && sel.has('core')) g.push('core');
      const m = minutesByDay[i] || minutes;
      let r = generateRoutine({ groups: g, minutes: m, S: Sd, H, date, recent, style, favOnly, kinds, baseSets });
      if (!r.items.length && kinds?.length) r = generateRoutine({ groups: g, minutes: m, S: Sd, H, date, recent, style, favOnly, baseSets }); // e.g. machines picked but this day's location has none
      for (const it of r.items) recent[it.exId] = date;
      days[i] = { date, type: 'lift', groups: g, minutes: m, items: r.items, status: 'planned', loc: Sd.location };
    } else {
      const run = runN === 0 ? RUNS[0] : runN === 1 ? RUNS[1] : null; runN++;
      days[i] = run ? { date, type: 'run', runId: run.id, minutes: run.min, status: 'planned' } : { date, type: 'rest', status: 'planned' };
    }
  }
  return { start, groups, liftDays, minutes, locByDay, style, favOnly, kinds, baseSets, days };
}

export function regenDay(plan, i, S, H, patch = {}) {
  const day = { ...plan.days[i], ...patch };
  if (day.type === 'lift') {
    const recent = {};
    plan.days.forEach((d, j) => { if (j !== i && d.items) for (const it of d.items) recent[it.exId] = d.date; });
    if (!day.groups?.length) day.groups = plan.groups.filter(g => g !== 'core').slice(0, 3);
    day.loc = day.loc && S.locations[day.loc] ? day.loc : S.location;
    const r = generateRoutine({ groups: day.groups, minutes: day.minutes || plan.minutes, S: withLoc(S, day.loc), H, date: day.date, recent, seed: String(Date.now()), style: plan.style || 'blocks', favOnly: !!plan.favOnly, kinds: plan.kinds || null, baseSets: plan.baseSets || null });
    day.items = r.items; day.minutes = day.minutes || plan.minutes;
  } else if (day.type === 'run') {
    day.runId ||= 'run-easy'; day.minutes ||= RUNS.find(r => r.id === day.runId).min; delete day.items;
  } else delete day.items;
  const days = [...plan.days]; days[i] = day;
  return { ...plan, days };
}

// ───────────────────────── stats
export function weekVolume(sessions, start) {
  const end = addDays(start, 6);
  const v = Object.fromEntries(GROUPS.map(g => [g.id, 0]));
  for (const s of sessions) {
    if (s.baseline || s.status === 'active' || s.date < start || s.date > end) continue;
    for (const it of s.items || []) { const ex = EX[it.exId]; if (ex) v[ex.g] += (it.sets || []).filter(x => x.done).length; }
  }
  return v;
}

export function sessionSummary(session, Hbefore) {
  let sets = 0, volume = 0; const prs = [];
  for (const it of session.items) {
    const ex = EX[it.exId]; if (!ex) continue;
    const done = it.sets.filter(x => x.done);
    sets += done.length;
    for (const x of done) volume += (x.w || 0) * x.r * (ex.load === 'db2' ? 2 : 1);
    const best = done.reduce((m, x) => Math.max(m, usesWeight(ex) ? e1rm(x.w, x.r) : x.r), 0);
    const prev = (Hbefore[ex.id] || []).filter(h => !h.baseline);
    const prevBest = prev.reduce((m, h) => Math.max(m, usesWeight(ex) ? h.best : h.maxReps), 0);
    if (done.length && prev.length && best > prevBest + 0.01) prs.push(ex.id);
  }
  return { sets, volume: Math.round(volume), prs };
}

// ───────────────────────── baseline (Pedro's routine as of Dec 6, 2026)
export const BASELINE = [
  ['db-rdl', 35, 22], ['db-bench-press', 30, 20], ['db-one-arm-row', 30, 20], ['db-squeeze-press', 25, 20],
  ['db-overhead-ext', 30, 20], ['db-pullover', 30, 22], ['db-bent-row', 25, 20], ['db-fly', 25, 20],
  ['db-one-arm-row-pronated', 30, 20], ['db-incline-press', 25, 20], ['db-shrug', 35, 22], ['lateral-raise', 15, 18],
  ['lat-pulldown-wide', 105, 20], ['db-shoulder-press', 20, 18], ['lat-pulldown-close', 105, 20], ['kickback', 25, 19],
  ['incline-pushup', 0, 22], ['skull-crusher', 25, 27], ['side-bend', 35, 22], ['concentration-curl', 20, 20],
  ['russian-twist', 35, 30], ['hammer-curl', 20, 20], ['bicycle-crunch', 0, 65], ['renegade-row', 25, 12],
  ['hollow-crunch', 0, 32], ['wide-curl', 20, 22], ['plank-shoulder-tap', 0, 42], ['plank', 0, 40],
  ['side-plank-raise', 0, 30], ['db-snatch', 25, 20],
];
export function baselineSession(date = '2026-12-06') {
  return {
    id: 'baseline', date, baseline: true, status: 'done', location: 'hamptons', title: 'Baseline',
    items: BASELINE.map(([exId, w, r]) => ({ exId, sets: [{ w, r, done: true }] })),
  };
}

// ───────────────────────── week-by-week stats
export function weeklySeries(sessions, plans = {}, n = 8, end = weekStart()) {
  const weeks = [];
  for (let k = n - 1; k >= 0; k--) {
    const start = addDays(end, -7 * k);
    weeks.push({ start, workouts: 0, sec: 0, sets: 0, volume: 0, runs: 0, runMin: 0, groups: Object.fromEntries(GROUPS.map(g => [g.id, 0])) });
  }
  const find = (date) => weeks.find(w => date >= w.start && date <= addDays(w.start, 6));
  for (const s of sessions) {
    if (s.baseline || s.status !== 'done') continue;
    const w = find(s.date); if (!w) continue;
    w.workouts++; w.sec += s.durationSec || 0;
    for (const it of s.items || []) {
      const ex = EX[it.exId]; if (!ex) continue;
      for (const x of it.sets || []) {
        if (!x.done) continue;
        w.sets++; w.groups[ex.g]++;
        w.volume += (x.w || 0) * (x.r || 0) * (ex.load === 'db2' ? 2 : 1);
      }
    }
  }
  for (const w of weeks) {
    const p = plans[w.start]; if (!p) continue;
    for (const d of p.days) if (d.type === 'run' && d.status === 'done') { w.runs++; w.runMin += d.minutes || 0; }
  }
  return weeks;
}

// day-by-day activity for a heatmap: { 'YYYY-MM-DD': 'lift' | 'run' }
export function activityByDay(sessions, plans = {}) {
  const m = {};
  for (const p of Object.values(plans)) for (const d of p.days || []) if (d.type === 'run' && d.status === 'done') m[d.date] = 'run';
  for (const s of sessions) if (!s.baseline && s.status === 'done') m[s.date] = 'lift';
  return m;
}
