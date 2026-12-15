// The Pump — app shell and screens.
import { html, render, useEffect, useMemo, useRef, useState } from './vendor/preact-htm.js';
import { EXERCISES, EX, GROUPS, RUNS } from './data/exercises.js';
import * as E from './engine.js';
import { init, subscribe, actions, DEMO } from './store.js';
import { Player, startWorkout } from './player.js';
import { Icon, Thumb, Visual, Sheet, MiniStep, Sparkline, LineChart, BarChart, Heatmap, Toaster, toast, fmtDate, fmtDur, loadLabel, repsLabel, BodyMap, muscleNames } from './ui.js';

const { iso, weekStart, addDays, DAY_NAMES } = E;
const UPPER = ['chest', 'back', 'shoulders', 'biceps', 'triceps', 'core'];
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const gname = (id) => GROUPS.find(g => g.id === id)?.name || id;
const locName = (S, id) => S.locations[id]?.name || '';
const sessLoc = (S, s) => s.locName || locName(S, s.location);
const groupsOf = (items) => [...new Set(items.map(it => EX[it.exId]?.g).filter(Boolean))];
function saveWorkout(S, name, items, id) {
  id ||= 'w' + Date.now().toString(36);
  const prev = S.saved?.[id];
  const w = { name: name.trim() || 'My workout', items: items.map(it => ({ exId: it.exId, sets: it.sets ?? null })), groups: groupsOf(items), createdAt: prev?.createdAt || Date.now(), updatedAt: Date.now() };
  actions.saveSettings({ saved: { ...(S.saved || {}), [id]: w } });
  return id;
}
const toggleFav = (S, id) => { const cur = S.ex?.[id] || {}; actions.saveSettings({ ex: { ...(S.ex || {}), [id]: { ...cur, fav: !cur.fav } } }); };
const favCount = (S) => Object.values(S.ex || {}).filter(o => o.fav).length;
const Star = ({ on }) => html`<svg viewBox="0 0 24 24" class=${'star' + (on ? ' on' : '')}><path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9 6.8 19.6l1-5.8-4.3-4.1 5.9-.9z" /></svg>`;
function KindChips({ value, onChange }) {
  const all = !value?.length;
  const tog = (k) => { const v = all ? [] : value; const n = v.includes(k) ? v.filter(x => x !== k) : [...v, k]; onChange(n.length === 3 ? [] : n); };
  return html`<div class="chips">
    <button class=${'chip sm' + (all ? ' on' : '')} onClick=${() => onChange([])}>All</button>
    ${Object.entries(E.KINDS).map(([k, n]) => html`<button class=${'chip sm' + (!all && value.includes(k) ? ' on' : '')} onClick=${() => tog(k)}>${n}</button>`)}
  </div>`;
}
function StylePicker({ S, style, setStyle, fav, setFav, kinds, setKinds, locNote, sets, setSets }) {
  const n = favCount(S);
  return html`<div class="col" style="gap:10px">
    ${setSets && html`<div class="row between"><span class="up">Sets each</span><div class="seg" style="width:200px;background:var(--s2)">
      ${[[null, 'Auto'], [2, '2'], [3, '3'], [4, '4']].map(([v, l]) => html`<button class=${sets === v ? 'on' : ''} onClick=${() => setSets(v)}>${l}</button>`)}</div></div>
    <div class="mu xs" style="margin-top:-4px;text-align:right">${sets ? `Every exercise gets ${sets} sets — reps and weight adjust to keep your progress` : 'The app picks 2–4 sets per exercise to fit the time'}</div>`}
    ${setKinds && html`<div><div class="row between" style="margin-bottom:8px"><span class="up">Equipment</span><span class="mu xs">${locNote || ''}</span></div><${KindChips} value=${kinds} onChange=${setKinds} /></div>`}
    <div class="row between"><span class="up">Order</span><div class="seg" style="width:200px;background:var(--s2)">
      <button class=${style === 'blocks' ? 'on' : ''} onClick=${() => setStyle('blocks')}>Blocks</button><button class=${style === 'rotate' ? 'on' : ''} onClick=${() => setStyle('rotate')}>Rotate</button></div></div>
    <div class="mu xs" style="margin-top:-4px;text-align:right">${style === 'blocks' ? 'Finish one muscle group, then the next' : 'Cycle through muscle groups, one exercise each'}</div>
    <div class="row between"><span class="up">Exercises</span><div class="seg" style="width:200px;background:var(--s2)">
      <button class=${!fav ? 'on' : ''} onClick=${() => setFav(false)}>All</button><button class=${fav ? 'on' : ''} disabled=${!n} onClick=${() => setFav(true)}>★ Favorites</button></div></div>
    ${!n && html`<div class="mu xs" style="margin-top:-4px;text-align:right">Star exercises in the Exercises tab to use this</div>`}
  </div>`;
}
const EQ_NAMES = { db: 'Dumbbells', bench: 'Flat bench', incline: 'Adjustable bench', machine: 'Machines', cable: 'Cables', bar: 'Pull-up or dip bar' };

// ───────────────────────── root
function App() {
  const [st, setSt] = useState(null);
  const [tab, setTab] = useState('today');
  const [sheet, setSheet] = useState(null);
  const [playing, setPlaying] = useState(false);
  useEffect(() => subscribe(setSt), []);
  if (!st || !st.authReady) return html`<div class="app"><${Splash} /></div>`;
  if (!st.user) return html`<${Login} error=${st.error} />`;
  if (!st.loaded || !st.settings) return html`<div class="app"><${Splash} text="Loading your training…" /></div>`;

  const S = E.settingsFor(st.settings);
  const H = E.buildHistory(st.sessions);
  const ctx = { st, S, H, setSheet, setTab, play: (w) => { actions.saveActive(w); setPlaying(true); } };
  const closePlayer = () => setPlaying(false);

  return html`
    <div class="app">
      ${tab === 'today' && html`<${Today} ...${ctx} resume=${() => setPlaying(true)} />`}
      ${tab === 'week' && html`<${Week} ...${ctx} />`}
      ${tab === 'progress' && html`<${Progress} ...${ctx} />`}
      ${tab === 'library' && html`<${Library} ...${ctx} />`}
    </div>
    <div class="tabbar"><nav>
      ${[['today', 'home', 'Today'], ['week', 'cal', 'Week'], ['progress', 'chart', 'Progress'], ['library', 'lib', 'Exercises']].map(([id, ic, l]) =>
        html`<button class=${tab === id ? 'on' : ''} onClick=${() => { setTab(id); scrollTo(0, 0); }}><${Icon} n=${ic} />${l}</button>`)}
    </nav></div>
    ${sheet && html`<${SheetHost} sheet=${sheet} ...${ctx} close=${() => setSheet(null)} />`}
    ${playing && (st.active || playing === 'summary') && html`<${Player} active=${st.active} S=${S} sessions=${st.sessions} plans=${st.plans} onSummary=${() => setPlaying('summary')} onClose=${closePlayer} />`}
    <${Toaster} />`;
}

const Splash = ({ text = '' }) => html`<div style="min-height:80dvh;display:grid;place-items:center"><div class="col" style="align-items:center"><div class="brand"><i></i>The Pump</div><div class="mu sm">${text}</div></div></div>`;

function Login({ error }) {
  return html`<div class="app"><div class="login">
    <div class="brand"><i></i>The Pump</div>
    <h1>Lift.<br />Log.<br /><span class="ac">Grow.</span></h1>
    <p class="mu">Your personal training log — progressions, plans and every rep.</p>
    ${error && html`<p style="color:var(--hot)" class="sm">${error}</p>`}
    <button class="btn pri block" onClick=${() => actions.signIn()}>Continue with Google</button>
  </div></div>`;
}

function SheetHost(p) {
  const { sheet, close } = p;
  const C = { build: BuildSheet, day: DaySheet, exercise: ExerciseSheet, session: SessionSheet, settings: SettingsSheet, pick: PickSheet, locs: LocSheet, saved: SavedSheet }[sheet.type];
  return html`<${Sheet} onClose=${close}><${C} ...${p} ...${sheet.props} /><//>`;
}

function LocPill({ S, setSheet }) {
  return html`<button class="pill" onClick=${() => setSheet({ type: 'locs' })}><span class="dot"></span>${locName(S, S.location)}</button>`;
}

function LocSheet({ S, setSheet, close }) {
  return html`<h2 style="margin-bottom:12px">Where are you training?</h2>
    <div class="list">${Object.entries(S.locations).map(([k, v]) => html`<button class="li plain" onClick=${() => { actions.saveSettings({ location: k }); toast(`Training at ${v.name}`); close(); }}>
      <div class="grow"><div style="font-weight:600">${v.name}</div><div class="meta ell">${equipSummary(v)}</div></div>
      ${S.location === k && html`<span class="wl-check"><${Icon} n="check" w="3" /></span>`}</button>`)}</div>
    <button class="btn ghost block" style="margin-top:8px" onClick=${() => setSheet({ type: 'settings' })}>Add or edit locations</button>`;
}

function equipSummary(v) {
  const db = v.equip.includes('db') && v.dumbbells.length ? `Dumbbells ${E.fmtW(Math.min(...v.dumbbells))}–${E.fmtW(Math.max(...v.dumbbells))} lb` : '';
  return [db, ...v.equip.filter(e => e !== 'db').map(e => EQ_NAMES[e])].filter(Boolean).join(' · ') || 'Bodyweight only';
}

const Header = ({ S, setSheet, title }) => html`<div class="top">
  ${title ? html`<h1 style="margin:0">${title}</h1>` : html`<div class="brand"><i></i>The Pump</div>`}
  <div class="row"><${LocPill} S=${S} setSheet=${setSheet} /><button class="icon-btn" onClick=${() => setSheet({ type: 'settings' })} aria-label="Settings"><${Icon} n="gear" /></button></div>
</div>`;

// ───────────────────────── Today
function Today({ st, S, H, setSheet, setTab, play, resume }) {
  const today = iso();
  const ws = weekStart(today);
  const plan = st.plans[ws];
  const idx = E.daysBetween(ws, today);
  const day = plan?.days[idx];
  const doneToday = st.sessions.filter(s => s.date === today && !s.baseline);
  const vol = E.weekVolume(st.sessions, ws);
  const focus = plan ? [...new Set(plan.groups)] : UPPER;

  const startDay = () => {
    const w = startWorkout({ items: day.items, S: E.withLoc(S, day.loc), H, title: E.splitLabel(day.groups), groups: day.groups, plan: { start: ws, idx }, baseSets: plan.baseSets || null });
    play(w);
  };

  let hero;
  if (st.active) {
    const a = st.active; const n = a.items.reduce((k, t) => k + t.sets.filter(s => s.done).length, 0);
    hero = html`<div class="card hero"><div class="up ac">In progress</div><h2 style="margin:6px 0 4px">${a.title}</h2><div class="mu sm">${plural(n, 'set')} logged · started ${new Date(a.startedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</div>
      <button class="btn pri block" style="margin-top:16px" onClick=${resume}><${Icon} n="play" /> Resume</button></div>`;
  } else if (day?.type === 'lift' && day.status !== 'done') {
    const Sd = E.withLoc(S, day.loc); const mins = E.routineMinutes(day.items, Sd, H);
    hero = html`<div class="card hero">
      <div class="up">Today</div>
      <h1 style="margin:6px 0 2px">${E.splitLabel(day.groups)}</h1>
      <div class="mu">${day.items.length} exercises · ~${mins} min · ~${E.fmtLoad(E.routineLoad(day.items, Sd, H))} · ${locName(Sd, Sd.location)}</div>
      <div class="scroll-x" style="margin-top:14px">${day.items.map(it => html`<${Thumb} id=${it.exId} />`)}</div>
      <div class="row" style="margin-top:16px">
        <button class="btn pri grow" onClick=${startDay}><${Icon} n="play" /> Start</button>
        <button class="btn sec" onClick=${() => setSheet({ type: 'day', props: { start: ws, idx } })}>Edit</button>
      </div></div>`;
  } else if (day?.type === 'run' && day.status !== 'done') {
    const run = RUNS.find(r => r.id === day.runId);
    hero = html`<div class="card hero"><div class="up">Today · active recovery</div>
      <h1 style="margin:6px 0 2px">${run.n}</h1><div class="mu">${day.minutes} min · ${run.note}</div>
      <div class="row" style="margin-top:16px"><button class="btn pri grow" onClick=${() => markDay(plan, idx, { status: 'done' })}><${Icon} n="check" /> Mark done</button>
      <button class="btn sec" onClick=${() => setSheet({ type: 'build' })}>Lift instead</button></div></div>`;
  } else if (day && day.status === 'done' || doneToday.length) {
    const s = doneToday.at(-1);
    hero = html`<div class="card hero"><div class="up ac">Done today</div><h1 style="margin:6px 0 2px">${s ? s.title : RUNS.find(r => r.id === day.runId)?.n}</h1>
      <div class="mu">${s ? [fmtDur(s.durationSec || 0), plural(s.items.reduce((n, t) => n + t.sets.length, 0), 'set'), E.sessionLoad(s) ? E.fmtLoad(E.sessionLoad(s)) : ''].filter(Boolean).join(' · ') : `${day.minutes} min`}</div>
      <button class="btn sec block" style="margin-top:16px" onClick=${() => setSheet({ type: 'build' })}><${Icon} n="plus" /> Another workout</button></div>`;
  } else if (day?.type === 'rest') {
    hero = html`<div class="card hero"><div class="up">Today</div><h1 style="margin:6px 0 2px">Rest day</h1><div class="mu">Muscles grow while you recover. Walk, stretch, sleep well.</div>
      <button class="btn sec block" style="margin-top:16px" onClick=${() => setSheet({ type: 'build' })}>Train anyway</button></div>`;
  } else if (st.plans[addDays(ws, 7)]) {
    const np = st.plans[addDays(ws, 7)]; const first = np.days.find(d => d.type === 'lift');
    hero = html`<div class="card hero"><div class="up">Your week starts tomorrow</div><h1 style="margin:6px 0 2px">${first ? E.splitLabel(first.groups) : 'Plan ready'}</h1>
      <div class="mu">${first ? `${fmtDate(first.date, { weekday: 'long' })} · ${first.items.length} exercises` : ''}</div>
      <div class="row" style="margin-top:16px"><button class="btn sec grow" onClick=${() => setTab('week')}>See the week</button>
      <button class="btn sec" onClick=${() => setSheet({ type: 'build' })}>Quick workout</button></div></div>`;
  } else {
    hero = html`<div class="card hero"><div class="up">Ready when you are</div><h1 style="margin:6px 0 2px">No plan this week</h1>
      <div class="mu">Build a 7-day plan, or start a single workout now.</div>
      <div class="row" style="margin-top:16px"><button class="btn pri grow" onClick=${() => setTab('week')}>Plan week</button>
      <button class="btn sec" onClick=${() => setSheet({ type: 'build' })}>Quick workout</button></div></div>`;
  }

  // progress highlights: most-trained weighted lifts
  const top = Object.entries(H).filter(([id, h]) => E.usesWeight(EX[id]) && h.filter(x => !x.baseline).length)
    .sort((a, b) => b[1].length - a[1].length).slice(0, 3);
  const recent = st.sessions.filter(s => !s.baseline && s.status === 'done').sort((a, b) => b.startedAt - a.startedAt).slice(0, 3);

  return html`
    <${Header} S=${S} setSheet=${setSheet} />
    <${WeekStrip} plan=${plan} sessions=${st.sessions} ws=${ws} onTap=${() => setTab('week')} />
    <div style="margin-top:14px">${hero}</div>
    ${!st.active && day?.type === 'lift' && day.status !== 'done' && html`<button class="btn ghost block" onClick=${() => setSheet({ type: 'build' })}>Or build a different workout</button>`}

    <div class="section"><div class="up"><span>My workouts</span><button class="ac sm" style="font-weight:650" onClick=${() => setSheet({ type: 'build', props: { scratch: true } })}>+ New</button></div>
      ${Object.keys(S.saved || {}).length ? html`<div class="list">${Object.entries(S.saved).sort((a, b) => (b[1].lastUsed || b[1].updatedAt) - (a[1].lastUsed || a[1].updatedAt)).map(([id, w]) => html`
        <button class="li plain" onClick=${() => setSheet({ type: 'saved', props: { id } })}>
          <div class="grow"><div class="ell" style="font-weight:600">${w.name}</div><div class="meta ell">${plural(w.items.length, 'exercise')} · ~${E.routineMinutes(w.items, S, H)} min · ~${E.fmtLoad(E.routineLoad(w.items, S, H))} · ${w.groups.map(gname).join(', ')}</div></div>
          <span class="play-dot"><${Icon} n="play" /></span></button>`)}</div>`
      : html`<div class="card mu sm">Build a workout once, save it, and start it any day. Saved workouts stay out of your week plan.</div>`}
    </div>

    <div class="section"><div class="up"><span>This week · sets per muscle</span></div>
      <div class="card bars">${(() => {
        const rows = GROUPS.filter(g => focus.includes(g.id) || vol[g.id]).sort((x, y) => vol[y.id] - vol[x.id]);
        const max = Math.max(1, ...rows.map(g => vol[g.id]));
        return rows.map(g => {
          const v = vol[g.id];
          return html`<div class="bar"><span>${g.name}</span><div class="t"><i style=${`width:${(v / max) * 100}%`}></i></div><span class="v num">${v}</span></div>`;
        });
      })()}</div></div>

    ${top.length > 0 && html`<div class="section"><div class="up"><span>Strength trend</span><button class="mu sm" onClick=${() => setTab('progress')}>All</button></div>
      <div class="list">${top.map(([id, h]) => { const ex = EX[id]; const last = h.at(-1);
        return html`<button class="li" onClick=${() => setSheet({ type: 'exercise', props: { id, ids: top.map(x => x[0]) } })}><${Thumb} id=${id} /><div class="grow"><div class="ell">${ex.n}</div><div class="meta num">${loadLabel(ex, last.top)} × ${last.maxReps}</div></div><${Sparkline} values=${h.map(x => x.best)} /></button>`; })}</div></div>`}

    ${recent.length > 0 && html`<div class="section"><div class="up">Recent</div><div class="list">${recent.map(s => html`
      <button class="li plain" onClick=${() => setSheet({ type: 'session', props: { id: s.id } })}><div class="grow"><div>${s.title}</div><div class="meta">${[fmtDate(s.date), sessLoc(S, s), fmtDur(s.durationSec || 0), plural(s.items.reduce((n, t) => n + t.sets.length, 0), 'set'), E.sessionLoad(s) ? E.fmtLoad(E.sessionLoad(s)) : ''].filter(Boolean).join(' · ')}</div></div><span class="mu2"><${Icon} n="chev" /></span></button>`)}</div></div>`}
  `;
}

function markDay(plan, idx, patch) {
  const days = [...plan.days]; days[idx] = { ...days[idx], ...patch };
  actions.savePlan({ ...plan, days });
}

function WeekStrip({ plan, sessions, ws, onTap }) {
  const today = iso();
  return html`<div class="strip" onClick=${onTap}>${DAY_NAMES.map((n, i) => {
    const date = addDays(ws, i); const d = plan?.days[i];
    const lifted = sessions.some(s => s.date === date && !s.baseline && s.status === 'done');
    const type = d?.type || (lifted ? 'lift' : 'none');
    const done = d?.status === 'done' || lifted;
    return html`<div class=${'d' + (date === today ? ' today' : '')}><span class="l">${n[0]}</span>
      <span class=${`m ${type} ${done ? 'done' : ''}`}>${type === 'run' ? html`<${Icon} n="run" />` : done ? html`<${Icon} n="check" w="3" />` : type === 'rest' ? '–' : Number(date.slice(8))}</span></div>`;
  })}</div>`;
}

// ───────────────────────── routine editor (shared)
function RoutineEditor({ items, onChange, S, H, setSheetLocal }) {
  const L = E.loc(S);
  const [open, setOpen] = useState(null);
  const move = (i, d) => { const a = [...items]; const [x] = a.splice(i, 1); a.splice(i + d, 0, x); onChange(a); setOpen(i + d); };
  return html`<div class="list">${items.map((it, i) => {
    const ex = EX[it.exId]; const p = E.prescribe(ex, H, S, L);
    const sets = it.sets ?? p.sets;
    return html`<div>
      <button class="li" onClick=${() => setOpen(open === i ? null : i)}>
        <${Thumb} id=${it.exId} />
        <div class="grow"><div class="ell">${ex.n}</div><div class="meta num">${sets} × ${repsLabel(ex, p.reps)}${E.usesWeight(ex) ? ' · ' + loadLabel(ex, p.w) : ''}</div></div>
        <${BodyMap} id=${it.exId} />
      </button>
      ${open === i && html`<div class="row" style="padding:0 14px 14px 76px;flex-wrap:wrap;gap:8px">
        <${MiniStep} value=${sets} min=${1} max=${6} onChange=${(v) => onChange(items.map((x, j) => (j === i ? { ...x, sets: v } : x)))} fmt=${(v) => `${v} sets`} />
        <button class="tag" style="height:34px;padding:0 12px" onClick=${() => setSheetLocal({ type: 'swap', i })}>Swap</button>
        ${i > 0 && html`<button class="tag" style="height:34px;padding:0 10px" onClick=${() => move(i, -1)}>↑</button>`}
        ${i < items.length - 1 && html`<button class="tag" style="height:34px;padding:0 10px" onClick=${() => move(i, 1)}>↓</button>`}
        <button class="tag" style="height:34px;padding:0 12px;color:var(--hot)" onClick=${() => { onChange(items.filter((_, j) => j !== i)); setOpen(null); }}>Remove</button>
      </div>`}
    </div>`;
  })}
  <button class="li plain" onClick=${() => setSheetLocal({ type: 'add' })}><span class="ac" style="width:20px"><${Icon} n="plus" /></span><span class="ac" style="font-weight:600">Add exercise</span></button>
  </div>`;
}

function PickerInline({ S, H, exclude, group, onPick, onCancel }) {
  const L = E.loc(S);
  const [g, setG] = useState(group || 'all');
  const [kinds, setKinds] = useState([]);
  const list = EXERCISES.filter(e => E.isAvailable(e, L) && !exclude.includes(e.id) && (g === 'all' || e.g === g) && (!kinds.length || kinds.includes(E.kindOf(e)))).sort((a, b) => E.isFav(S, b.id) - E.isFav(S, a.id));
  return html`<div>
    <div class="row" style="margin-bottom:12px"><button class="icon-btn" onClick=${onCancel} aria-label="Back"><${Icon} n="back" /></button><h2>${group ? 'Swap exercise' : 'Add exercise'}</h2></div>
    <div class="scroll-x" style="margin-bottom:12px">${['all', ...GROUPS.map(x => x.id)].map(id => html`<button class=${'chip' + (g === id ? ' on' : '')} onClick=${() => setG(id)}>${id === 'all' ? 'All' : gname(id)}</button>`)}</div>
    <div style="margin:-4px 0 12px"><${KindChips} value=${kinds} onChange=${setKinds} /></div>
    <div class="list">${list.map(e => html`<button class="li" onClick=${() => onPick(e.id)}><${Thumb} id=${e.id} /><div class="grow"><div class="ell">${E.isFav(S, e.id) ? html`<${Star} on /> ` : ''}${e.n}</div><div class="meta">${gname(e.g)}${E.usesWeight(e) ? ' · ' + loadLabel(e, E.prescribe(e, H, S, L).w) : ' · bodyweight'}</div></div><${BodyMap} id=${e.id} /></button>`)}</div>
  </div>`;
}

function EditableRoutine({ items, setItems, S, H, children }) {
  const [sub, setSub] = useState(null);
  if (sub?.type === 'add') return html`<${PickerInline} S=${S} H=${H} exclude=${items.map(i => i.exId)} onCancel=${() => setSub(null)} onPick=${(id) => { setItems([...items, { exId: id }]); setSub(null); }} />`;
  if (sub?.type === 'swap') {
    const cur = EX[items[sub.i].exId];
    return html`<${PickerInline} S=${S} H=${H} group=${cur.g} exclude=${items.map(i => i.exId)} onCancel=${() => setSub(null)} onPick=${(id) => { setItems(items.map((x, j) => (j === sub.i ? { exId: id, sets: x.sets } : x))); setSub(null); }} />`;
  }
  return html`${children}<${RoutineEditor} items=${items} onChange=${setItems} S=${S} H=${H} setSheetLocal=${setSub} />`;
}

function GroupChips({ value, onChange }) {
  return html`<div class="chips">${GROUPS.map(g => html`<button class=${'chip' + (value.includes(g.id) ? ' on' : '')} onClick=${() => onChange(value.includes(g.id) ? value.filter(x => x !== g.id) : [...value, g.id])}>${g.name}</button>`)}</div>`;
}

function Duration({ value, onChange }) {
  return html`<div><div class="row between"><span class="up">Duration</span><b class="num">${value} min</b></div>
    <input type="range" class="range" min="20" max="120" step="5" value=${value} onInput=${(e) => onChange(Number(e.target.value))} /></div>`;
}

// ───────────────────────── Build (single routine)
function BuildSheet({ S, H, st, play, close, scratch }) {
  const [groups, setGroups] = useState(['chest', 'shoulders', 'triceps']);
  const [minutes, setMinutes] = useState(S.minutes || 60);
  const [items, setItems] = useState(scratch ? [] : null);
  const [custom, setCustom] = useState(!!scratch);
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState('');
  const [savedId, setSavedId] = useState(null);
  const [style, setStyle0] = useState(S.style || 'blocks');
  const [fav, setFav0] = useState(!!S.favOnly && favCount(S) > 0);
  const [noFavs, setNoFavs] = useState([]);
  const setStyle = (v) => { setStyle0(v); actions.saveSettings({ style: v }); if (items && !custom) setItems(E.orderItems(items, v)); };
  const setFav = (v) => { setFav0(v); actions.saveSettings({ favOnly: v }); };
  const [baseSets, setBase0] = useState(S.baseSets || null);
  const setBase = (v) => { setBase0(v); actions.saveSettings({ baseSets: v }); };
  const [kinds, setKinds0] = useState(S.kinds || []);
  const setKinds = (v) => { setKinds0(v); actions.saveSettings({ kinds: v }); };
  const gen = (g = groups, m = minutes) => {
    const recent = {}; // avoid repeating what's planned for the next days
    const plan = st.plans[weekStart()]; if (plan) for (const d of plan.days) if (d.items && d.date >= iso()) for (const it of d.items) recent[it.exId] = d.date;
    setCustom(false);
    const r = E.generateRoutine({ groups: g, minutes: m, S, H, recent, seed: String(Date.now()), style, favOnly: fav, kinds, baseSets });
    if (!r.items.length) { toast(`Nothing at ${locName(S, S.location)} matches that equipment`); return; }
    setItems(r.items); setNoFavs(r.noFavs);
  };
  if (!items) return html`
    <h2>Quick workout</h2>
    <p class="mu sm" style="margin-top:4px">Pick what to hit. Weights come from your history.</p>
    <div class="col" style="gap:18px;margin-top:14px">
      <${GroupChips} value=${groups} onChange=${setGroups} />
      <${Duration} value=${minutes} onChange=${setMinutes} />
      <${StylePicker} S=${S} style=${style} setStyle=${setStyle} fav=${fav} setFav=${setFav} kinds=${kinds} setKinds=${setKinds} locNote=${`at ${locName(S, S.location)}`} sets=${baseSets} setSets=${setBase} />
      <button class="btn pri block" disabled=${!groups.length} onClick=${() => gen()}>Build workout</button>
      <button class="btn ghost block" style="margin-top:-8px" onClick=${() => { setCustom(true); setItems([]); }}>Or pick every exercise yourself</button>
    </div>`;
  const mins = E.routineMinutes(items, S, H);
  const title = custom ? (name || 'My workout') : E.splitLabel(groups);
  const g = groupsOf(items);
  return html`<${EditableRoutine} items=${items} setItems=${setItems} S=${S} H=${H}>
    <div class="row between" style="margin-bottom:12px">
      <div><h2>${custom ? 'Build your workout' : E.splitLabel(groups)}</h2><div class="mu sm">${items.length ? `${plural(items.length, 'exercise')} · ~${mins} min · ~${E.fmtLoad(E.routineLoad(items, S, H, custom ? null : baseSets))} · ` : 'Add exercises below · '}${locName(S, S.location)}</div></div>
      ${!custom && html`<button class="icon-btn" onClick=${() => gen()} aria-label="Shuffle"><${Icon} n="refresh" /></button>`}
    </div>
    ${!custom && html`<div class="row between" style="margin:-4px 0 12px"><span class="mu xs">${kinds.length ? kinds.map(k => E.KINDS[k]).join(' + ') + ' · ' : ''}${fav ? '★ Favorites' : 'All exercises'}${noFavs.length ? ` · no favorites for ${noFavs.map(gname).join(', ')}, used all` : ''}${fav && mins < minutes * 0.8 ? ` · only ~${mins} of ${minutes} min, star more to fill it` : ''}</span>
      <div class="seg" style="width:160px"><button class=${style === 'blocks' ? 'on' : ''} onClick=${() => setStyle('blocks')}>Blocks</button><button class=${style === 'rotate' ? 'on' : ''} onClick=${() => setStyle('rotate')}>Rotate</button></div></div>`}
  <//>
  ${naming ? html`<div class="row" style="margin-top:14px">
      <input class="field grow" placeholder="Name, e.g. Upper body A" value=${name} onInput=${(e) => setName(e.target.value)} autofocus />
      <button class="btn pri" style="height:46px" disabled=${!name.trim()} onClick=${() => { setSavedId(saveWorkout(S, name, items, savedId)); setNaming(false); toast(`Saved “${name.trim()}” to My workouts`); }}>Save</button>
    </div>` : savedId ? html`<button class="btn sec block" style="margin-top:14px" onClick=${() => { saveWorkout(S, name, items, savedId); toast('Updated'); }}><${Icon} n="check" /> Saved as “${name.trim()}” · update</button>`
    : html`<button class="btn sec block" style="margin-top:14px" disabled=${!items.length} onClick=${() => setNaming(true)}>Save as my workout</button>`}
  <div class="row" style="margin-top:10px">
    ${!scratch && html`<button class="btn sec" onClick=${() => { setItems(null); setNaming(false); }}>Back</button>`}
    <button class="btn pri grow" disabled=${!items.length} onClick=${() => { close(); play(startWorkout({ items, S, H, title: custom ? title : E.splitLabel(groups), groups: g, baseSets: custom ? null : baseSets })); }}><${Icon} n="play" /> Start</button>
  </div>`;
}

function SavedSheet({ S, H, id, play, close }) {
  const w = S.saved?.[id];
  const [name, setName] = useState(w?.name || '');
  if (!w) return null;
  const setItems = (items) => saveWorkout(S, name, items, id);
  return html`
    <div class="up">My workout</div>
    <input class="field title-field" value=${name} onInput=${(e) => setName(e.target.value)} onChange=${(e) => saveWorkout(S, e.target.value, w.items, id)} />
    <div style="margin-top:14px"><${EditableRoutine} items=${w.items} setItems=${setItems} S=${S} H=${H}>
      <div class="up" style="margin-bottom:8px">${plural(w.items.length, 'exercise')} · ~${E.routineMinutes(w.items, S, H)} min · ~${E.fmtLoad(E.routineLoad(w.items, S, H))} · ${locName(S, S.location)}</div>
    <//></div>
    <button class="btn pri block" style="margin-top:14px" disabled=${!w.items.length} onClick=${() => {
      actions.saveSettings({ saved: { ...S.saved, [id]: { ...w, lastUsed: Date.now() } } });
      close(); play(startWorkout({ items: w.items, S, H, title: w.name, groups: w.groups }));
    }}><${Icon} n="play" /> Start</button>
    <button class="btn ghost block" style="color:var(--hot)" onClick=${() => { if (confirm(`Delete “${w.name}”?`)) { const sv = { ...S.saved }; delete sv[id]; actions.saveSettings({ saved: sv }); close(); } }}>Delete workout</button>`;
}

// ───────────────────────── Week
function Week({ st, S, H, setSheet, play }) {
  const [which, setWhich] = useState(() => (new Date().getDay() === 0 && !st.plans[weekStart()] ? 1 : 0));
  const ws = addDays(weekStart(), which * 7);
  const plan = st.plans[ws];
  const today = iso();
  const dateOf = (i) => addDays(ws, i);
  const loggedOn = (i) => st.sessions.some(s => !s.baseline && s.status === 'done' && s.date === dateOf(i));
  const fixed = (i) => dateOf(i) < today || loggedOn(i);
  const [groups, setGroups] = useState(UPPER);
  const [lift, setLift] = useState([true, true, false, true, true, true, false]);
  const [minutes, setMinutes] = useState(S.minutes || 60);
  const locIds = Object.keys(S.locations);
  const [locMode, setLocMode] = useState('same');
  const [locAll, setLocAll] = useState(S.location);
  const [locDay, setLocDay] = useState({});
  const [style, setStyle] = useState(S.style || 'blocks');
  const [fav, setFav] = useState(!!S.favOnly && favCount(S) > 0);
  const [kinds, setKinds] = useState(S.kinds || []);
  const [baseSets, setBase] = useState(S.baseSets || null);
  const dayLoc = (i) => (locMode === 'same' ? locAll : locDay[i] || locAll);
  const openLift = DAY_NAMES.map((_, i) => lift[i] && !fixed(i));
  const firstOpen = DAY_NAMES.findIndex((_, i) => !fixed(i));
  const create = () => {
    const locByDay = Object.fromEntries(DAY_NAMES.map((_, i) => [i, dayLoc(i)]));
    actions.saveSettings({ style, favOnly: fav, kinds, baseSets });
    actions.savePlan(E.generateWeek({ start: ws, groups, liftDays: openLift, minutes, S, H, sessions: st.sessions, today, locByDay, style, favOnly: fav, kinds, baseSets }));
    toast('Week planned');
  };
  const regen = () => {
    actions.savePlan(E.generateWeek({ start: ws, groups: plan.groups, liftDays: plan.liftDays, minutes: plan.minutes, S, H, sessions: st.sessions, today,
      locByDay: plan.locByDay || Object.fromEntries(plan.days.map((d, i) => [i, d.loc])), keep: plan.days, style: plan.style || 'blocks', favOnly: !!plan.favOnly, kinds: plan.kinds || null, baseSets: plan.baseSets || null }));
    toast('Remaining days re-planned');
  };
  const LocChips = ({ value, onPick, small }) => html`<div class="chips">${locIds.map(k => html`<button class=${'chip' + (value === k ? ' on' : '') + (small ? ' sm' : '')} onClick=${() => onPick(k)}>${S.locations[k].name}</button>`)}</div>`;

  return html`
    <${Header} S=${S} setSheet=${setSheet} title="Week" />
    <div class="seg" style="margin-bottom:16px"><button class=${which === 0 ? 'on' : ''} onClick=${() => setWhich(0)}>This week</button><button class=${which === 1 ? 'on' : ''} onClick=${() => setWhich(1)}>Next week</button></div>
    ${!plan ? html`<div class="card col" style="gap:20px">
      <div><h2>Plan ${fmtDate(ws, { month: 'short', day: 'numeric' })} – ${fmtDate(addDays(ws, 6), { month: 'short', day: 'numeric' })}</h2>
        <p class="mu sm" style="margin:4px 0 0">${firstOpen > 0 ? `Plans ${DAY_NAMES[firstOpen]}–Sun. Workouts you've already logged this week count toward it.` : 'Each muscle gets ~2 sessions with 48h between. Off days get a run.'}</p></div>
      ${firstOpen < 0 ? html`<p class="mu">This week is over — plan next week instead.</p>` : html`
      <div><div class="up" style="margin-bottom:10px">Muscles</div><${GroupChips} value=${groups} onChange=${setGroups} /></div>
      <div><div class="up" style="margin-bottom:10px">Lifting days</div><div class="strip">${DAY_NAMES.map((n, i) => fixed(i)
        ? html`<button class=${'chip daychip ' + (loggedOn(i) ? 'logged' : 'past')} disabled>${loggedOn(i) ? '✓' : n.slice(0, 2)}</button>`
        : html`<button class=${'chip daychip' + (lift[i] ? ' on' : '')} onClick=${() => setLift(lift.map((v, j) => (j === i ? !v : v)))}>${n.slice(0, 2)}</button>`)}</div></div>
      ${locIds.length > 1 && html`<div>
        <div class="row between" style="margin-bottom:10px"><span class="up">Location</span>
          <div class="seg" style="width:180px;background:var(--s2)"><button class=${locMode === 'same' ? 'on' : ''} onClick=${() => setLocMode('same')}>All days</button><button class=${locMode === 'day' ? 'on' : ''} onClick=${() => setLocMode('day')}>Per day</button></div></div>
        ${locMode === 'same' ? html`<${LocChips} value=${locAll} onPick=${setLocAll} />`
          : html`<div class="col" style="gap:8px">${DAY_NAMES.map((n, i) => openLift[i] && html`<div class="locrow"><span class="mu sm">${n}</span><${LocChips} small value=${dayLoc(i)} onPick=${(k) => setLocDay({ ...locDay, [i]: k })} /></div>`)}
            ${!openLift.some(Boolean) && html`<span class="mu sm">Pick lifting days first.</span>`}</div>`}
      </div>`}
      <${Duration} value=${minutes} onChange=${setMinutes} />
      <${StylePicker} S=${S} style=${style} setStyle=${setStyle} fav=${fav} setFav=${setFav} kinds=${kinds} setKinds=${setKinds} locNote="from each day's location" sets=${baseSets} setSets=${setBase} />
      <button class="btn pri block" disabled=${!groups.length} onClick=${create}>Create plan</button>`}
    </div>` : html`
      <div class="col" style="gap:10px">${plan.days.map((d, i) => {
        const isToday = d.date === today;
        const run = d.type === 'run' && RUNS.find(r => r.id === d.runId);
        const title = d.type === 'lift' ? (d.logged && d.title ? d.title : E.splitLabel(d.groups)) : d.type === 'run' ? run.n : d.type === 'empty' ? 'Nothing logged' : 'Rest';
        const meta = d.type === 'lift'
          ? [d.logged ? '' : plural(d.items.length, 'exercise'), d.logged ? '' : '~' + E.fmtLoad(E.routineLoad(d.items, E.withLoc(S, d.loc), H)), d.groups.map(gname).join(', '), locIds.length > 1 || d.logged ? locName(S, d.loc) : ''].filter(Boolean).join(' · ')
          : d.type === 'run' ? 'Cardio · recovery' : d.type === 'empty' ? '' : 'Recover';
        return html`<button class=${'card daycard' + (isToday ? ' today' : '') + (d.type === 'empty' ? ' empty' : '')} style="text-align:left;width:100%" onClick=${() => setSheet({ type: 'day', props: { start: ws, idx: i } })}>
          <div class="dn"><span class="xs mu">${DAY_NAMES[i].toUpperCase()}</span><b class="num">${Number(d.date.slice(8))}</b></div>
          <div class="grow">
            <div class="row between"><h3>${title}</h3>
              ${d.status === 'done' ? html`<span class="badge">Done</span>` : d.type === 'lift' || d.type === 'run' ? html`<span class="mu sm num">${d.type === 'lift' ? `~${E.routineMinutes(d.items, E.withLoc(S, d.loc), H)}` : d.minutes} min</span>` : ''}</div>
            ${meta && html`<div class="meta mu sm" style="margin-top:3px">${meta}</div>`}
          </div></button>`;
      })}</div>
      <div class="row" style="margin-top:16px">
        <button class="btn sec grow" onClick=${regen}><${Icon} n="refresh" /> Re-plan remaining days</button>
        <button class="btn ghost" onClick=${() => actions.deletePlan(ws)}>Clear</button>
      </div>`}
  `;
}

function DaySheet({ st, S, H, start, idx, play, close, setSheet }) {
  const plan = st.plans[start]; if (!plan) return null;
  const d = plan.days[idx];
  const today = iso();
  const head = html`<div class="row between"><div><div class="up">${fmtDate(d.date, { weekday: 'long', month: 'short', day: 'numeric' })}</div>
      <h2 style="margin-top:4px">${d.type === 'lift' ? (d.logged && d.title ? d.title : E.splitLabel(d.groups)) : d.type === 'run' ? RUNS.find(r => r.id === d.runId).n : d.type === 'empty' ? 'Nothing logged' : 'Rest day'}</h2></div>
      ${d.status === 'done' && html`<span class="badge">Done</span>`}</div>`;
  if (d.type === 'empty') return html`${head}<p class="mu">No workout was logged this day.</p>`;
  if (d.logged) {
    return html`${head}<div class="mu sm" style="margin:6px 0 14px">${[locName(S, d.loc), d.minutes ? fmtDur(d.minutes * 60) : ''].filter(Boolean).join(' · ')}</div>
      <div class="list">${d.items.map(it => html`<div class="li"><${Thumb} id=${it.exId} /><div class="grow ell">${EX[it.exId].n}</div><${BodyMap} id=${it.exId} /></div>`)}</div>
      ${d.sessionId && html`<button class="btn sec block" style="margin-top:12px" onClick=${() => setSheet({ type: 'session', props: { id: d.sessionId } })}>See sets and weights</button>`}`;
  }
  const Sd = E.withLoc(S, d.loc);
  const save = (p) => actions.savePlan(p);
  const setType = (type) => save(E.regenDay(plan, idx, S, H, { type, groups: d.groups?.length ? d.groups : null }));
  const setItems = (items) => { const days = [...plan.days]; days[idx] = { ...d, items }; save({ ...plan, days }); };
  const locIds = Object.keys(S.locations);
  return html`
    ${head}
    ${d.date >= today && html`<div class="seg" style="margin:14px 0">${['lift', 'run', 'rest'].map(t => html`<button class=${d.type === t ? 'on' : ''} onClick=${() => setType(t)}>${t === 'lift' ? 'Lift' : t === 'run' ? 'Run' : 'Rest'}</button>`)}</div>`}
    ${d.type === 'lift' && html`<div class="col" style="gap:16px">
      <${GroupChips} value=${d.groups} onChange=${(g) => g.length && save(E.regenDay(plan, idx, S, H, { groups: g }))} />
      ${locIds.length > 1 && html`<div class="row between" style="align-items:flex-start;gap:12px"><span class="up" style="padding-top:10px">Location</span>
        <div class="chips" style="justify-content:flex-end">${locIds.map(k => html`<button class=${'chip sm' + (Sd.location === k ? ' on' : '')} onClick=${() => Sd.location !== k && save(E.regenDay(plan, idx, S, H, { loc: k }))}>${S.locations[k].name}</button>`)}</div></div>`}
      <div class="row between"><span class="up">Duration</span><${MiniStep} value=${d.minutes} step=${5} min=${20} max=${120} fmt=${(v) => `${v} min`} onChange=${(m) => save(E.regenDay(plan, idx, S, H, { minutes: m }))} /></div>
      <${EditableRoutine} items=${d.items} setItems=${setItems} S=${Sd} H=${H}>
        <div class="row between" style="margin-bottom:10px"><span class="up">Order</span><div class="seg" style="width:160px">${Object.entries(E.STYLES).map(([k, n]) => html`<button class=${(d.style || plan.style || 'blocks') === k ? 'on' : ''} onClick=${() => { const days = [...plan.days]; days[idx] = { ...d, style: k, items: E.orderItems(d.items, k) }; save({ ...plan, days }); }}>${n}</button>`)}</div></div>
        <div class="row between" style="margin-bottom:8px"><span class="up">${d.items.length} exercises · ~${E.routineMinutes(d.items, Sd, H)} min · ~${E.fmtLoad(E.routineLoad(d.items, Sd, H))}</span><button class="mu sm row" style="gap:4px" onClick=${() => save(E.regenDay(plan, idx, S, H))}><span style="width:16px;display:inline-flex"><${Icon} n="refresh" /></span>Shuffle</button></div>
      <//>
      <button class="btn pri block" onClick=${() => { close(); play(startWorkout({ items: d.items, S: Sd, H, title: E.splitLabel(d.groups), groups: d.groups, plan: { start, idx }, baseSets: plan.baseSets || null })); }}><${Icon} n="play" /> Start ${d.date === today ? '' : 'now'}</button>
    </div>`}
    ${d.type === 'run' && html`<div class="col" style="gap:16px">
      <div class="seg">${RUNS.map(r => html`<button class=${d.runId === r.id ? 'on' : ''} onClick=${() => save(E.regenDay(plan, idx, S, H, { runId: r.id, minutes: r.min }))}>${r.n}</button>`)}</div>
      <p class="mu sm" style="margin:0">${RUNS.find(r => r.id === d.runId).note}</p>
      <div class="row between"><span class="up">Duration</span><${MiniStep} value=${d.minutes} step=${5} min=${10} max=${120} fmt=${(v) => `${v} min`} onChange=${(m) => save(E.regenDay(plan, idx, S, H, { minutes: m }))} /></div>
      <button class=${'btn block ' + (d.status === 'done' ? 'sec' : 'pri')} onClick=${() => { markDay(plan, idx, { status: d.status === 'done' ? 'planned' : 'done' }); close(); }}>${d.status === 'done' ? 'Mark not done' : 'Mark done'}</button>
    </div>`}
    ${d.type === 'rest' && html`<p class="mu">Full recovery. Light walking and mobility are fine.</p>`}
  `;
}

// ───────────────────────── Progress
function Progress({ st, S, H, setSheet }) {
  const real = st.sessions.filter(s => !s.baseline && s.status === 'done').sort((a, b) => b.startedAt - a.startedAt);
  const exList = Object.entries(H).sort((a, b) => b[1].at(-1).date.localeCompare(a[1].at(-1).date) || b[1].length - a[1].length);
  const ws = weekStart();
  const weeks = E.weeklySeries(st.sessions, st.plans, 8, ws);
  const cur = weeks.at(-1);
  const dayIdx = E.daysBetween(ws, iso());
  const last = E.weeklySeries(st.sessions.filter(s => s.date <= addDays(ws, dayIdx - 7)), {}, 1, addDays(ws, -7))[0]; // last week, same point
  const [metric, setMetric] = useState('sets');
  const M = {
    sets: { l: 'Sets', v: (w) => w.sets, f: (v) => v },
    load: { l: 'Load', v: (w) => w.volume, f: (v) => (v >= 1000 ? `${(v / 1000).toFixed(v >= 10000 ? 0 : 1)}k` : v) },
    time: { l: 'Time', v: (w) => Math.round(w.sec / 60), f: (v) => (v >= 60 ? `${Math.floor(v / 60)}h ${String(v % 60).padStart(2, '0')}m` : `${v}m`) },
  };
  const mk = M[metric];
  const prev4 = weeks.slice(-5, -1);
  const avg4 = Object.fromEntries(GROUPS.map(g => [g.id, prev4.reduce((a, w) => a + w.groups[g.id], 0) / Math.max(1, prev4.filter(w => w.workouts).length || 1)]));
  const shown = GROUPS.filter(g => cur.groups[g.id] || avg4[g.id] >= 0.5).sort((x, y) => cur.groups[y.id] - cur.groups[x.id] || avg4[y.id] - avg4[x.id]);
  const gmax = Math.max(10, ...shown.map(g => Math.max(cur.groups[g.id], avg4[g.id])));
  const delta = (a, b) => { if (!b) return null; const d = Math.round(((a - b) / b) * 100); return d; };
  const Stat = ({ v, label, d }) => html`<div class="card stat"><b class="num">${v}</b><span class="sm mu">${label}</span>
    ${d != null && html`<span class=${'delta ' + (d >= 0 ? 'up' : 'down')}>${d >= 0 ? '▲' : '▼'} ${Math.abs(d)}%</span>`}</div>`;
  const hm0 = addDays(ws, -7 * 11);
  const act = E.activityByDay(st.sessions, st.plans);
  const hmLifts = Object.entries(act).filter(([d, t]) => d >= hm0 && t === 'lift').length;
  const hmRuns = Object.entries(act).filter(([d, t]) => d >= hm0 && t === 'run').length;
  const lbl = (start) => fmtDate(start, { month: 'numeric', day: 'numeric' });
  return html`
    <${Header} S=${S} setSheet=${setSheet} title="Progress" />
    <div class="up" style="margin-bottom:10px">This week · vs last week to date</div>
    <div class="stats four">
      <${Stat} v=${cur.workouts} label="Workouts" d=${delta(cur.workouts, last.workouts)} />
      <${Stat} v=${M.time.f(Math.round(cur.sec / 60))} label="Time" d=${delta(cur.sec, last.sec)} />
      <${Stat} v=${cur.sets} label="Sets" d=${delta(cur.sets, last.sets)} />
      <${Stat} v=${M.load.f(cur.volume)} label="lb lifted" d=${delta(cur.volume, last.volume)} />
    </div>

    <div class="section"><div class="up"><span>Week by week</span><span class="mu2">dashed = avg</span></div>
      <div class="card">
        <div class="seg" style="margin-bottom:14px;background:var(--s2)">${Object.entries(M).map(([k, m]) => html`<button class=${metric === k ? 'on' : ''} onClick=${() => setMetric(k)}>${m.l}</button>`)}</div>
        <${BarChart} values=${weeks.map(mk.v)} labels=${weeks.map(w => lbl(w.start))} fmt=${mk.f} />
      </div></div>

    <div class="section"><div class="up"><span>Sets by muscle</span><span class="mu2">this week · <span style="color:var(--tx)">|</span> 4-wk avg</span></div>
      <div class="card bars">${shown.length ? shown.map(g => {
        const v = cur.groups[g.id], a = avg4[g.id];
        return html`<div class="bar"><span>${g.name}</span><div class="t"><i style=${`width:${(v / gmax) * 100}%`}></i>${a > 0 && html`<b class="avg" style=${`left:${(a / gmax) * 100}%`}></b>`}</div><span class="v num">${v}</span></div>`;
      }) : html`<div class="mu sm">Log a workout to see this.</div>`}</div></div>

    <div class="section"><div class="up"><span>Consistency · 12 weeks</span><span class="mu2">${plural(hmLifts, 'lift')} · ${plural(hmRuns, 'run')}</span></div>
      <div class="card"><${Heatmap} activity=${act} start=${hm0} today=${iso()} />
        <div class="row" style="gap:14px;margin-top:10px;font-size:11px"><span class="row" style="gap:5px"><i class="key" style="background:var(--ac)"></i><span class="mu">Lift</span></span><span class="row" style="gap:5px"><i class="key" style="background:rgba(212,255,58,.35)"></i><span class="mu">Run</span></span></div>
      </div></div>

    ${real.length > 0 && html`<div class="section"><div class="up">Workouts</div><div class="list">${real.slice(0, 8).map(s => html`
      <button class="li plain" onClick=${() => setSheet({ type: 'session', props: { id: s.id } })}><div class="grow"><div>${s.title}</div><div class="meta">${[fmtDate(s.date), sessLoc(S, s), fmtDur(s.durationSec || 0), plural(s.items.reduce((n, t) => n + t.sets.length, 0), 'set'), E.sessionLoad(s) ? E.fmtLoad(E.sessionLoad(s)) : ''].filter(Boolean).join(' · ')}</div></div><span class="mu2"><${Icon} n="chev" /></span></button>`)}</div></div>`}
    <div class="section"><div class="up">Exercises</div><div class="list">${exList.map(([id, h]) => {
      const ex = EX[id]; const last = h.at(-1); const w = E.usesWeight(ex);
      return html`<button class="li" onClick=${() => setSheet({ type: 'exercise', props: { id } })}><${Thumb} id=${id} />
        <div class="grow"><div class="ell">${ex.n}</div><div class="meta num">${w ? loadLabel(ex, last.top) + ' × ' : ''}${repsLabel(ex, last.maxReps)}${last.baseline ? ' · baseline' : ''}</div></div>
        <${Sparkline} values=${h.map(x => (w ? x.best : x.maxReps))} /></button>`;
    })}</div></div>`;
}

function SessionSheet({ st, S, id, close }) {
  const s = st.sessions.find(x => x.id === id); if (!s) return null;
  return html`<div class="up">${fmtDate(s.date, { weekday: 'long', month: 'short', day: 'numeric' })}</div>
    <h2 style="margin:4px 0 2px">${s.title}</h2><div class="mu sm">${[sessLoc(S, s), fmtDur(s.durationSec || 0), E.sessionLoad(s) ? E.fmtLoad(E.sessionLoad(s)) + ' lifted' : ''].filter(Boolean).join(' · ')}</div>
    <div class="list" style="margin-top:14px">${s.items.map(t => { const ex = EX[t.exId]; return html`<div class="li"><${Thumb} id=${t.exId} /><div class="grow"><div class="ell">${ex.n}</div>
      <div class="meta num">${t.sets.map(x => (E.usesWeight(ex) ? `${E.fmtW(x.w)}×${x.r}` : repsLabel(ex, x.r))).join('  ·  ')}</div></div></div>`; })}</div>
    ${!s.baseline && html`<button class="btn sec block" style="margin-top:14px" onClick=${() => { const n = s.title || 'My workout'; saveWorkout(S, n, s.items.map(t => ({ exId: t.exId, sets: t.sets.length }))); toast(`Saved “${n}” to My workouts`); }}>Save as my workout</button>
      <button class="btn ghost block" style="color:var(--hot)" onClick=${() => { if (confirm('Delete this workout?')) { actions.deleteSession(id); close(); } }}>Delete workout</button>`}`;
}

// ───────────────────────── Library
function Library({ S, H, setSheet }) {
  const L = E.loc(S);
  const [q, setQ] = useState('');
  const [g, setG] = useState('all');
  const [here, setHere] = useState(true);
  const [kinds, setKinds] = useState([]);
  const list = EXERCISES.filter(e => (g === 'all' || (g === 'fav' ? E.isFav(S, e.id) : e.g === g)) && (!kinds.length || kinds.includes(E.kindOf(e))) && (!here || E.isAvailable(e, L)) && e.n.toLowerCase().includes(q.toLowerCase()));
  return html`
    <${Header} S=${S} setSheet=${setSheet} title="Exercises" />
    <input class="field" placeholder="Search" value=${q} onInput=${(e) => setQ(e.target.value)} />
    <div class="scroll-x" style="margin:12px -18px">${['all', 'fav', ...GROUPS.map(x => x.id)].map(id => html`<button class=${'chip' + (g === id ? ' on' : '')} onClick=${() => setG(id)}>${id === 'all' ? 'All' : id === 'fav' ? `★ Favorites${favCount(S) ? ' ' + favCount(S) : ''}` : gname(id)}</button>`)}</div>
    <div style="margin:-4px 0 12px"><${KindChips} value=${kinds} onChange=${setKinds} /></div>
    <div class="seg" style="margin-bottom:12px"><button class=${here ? 'on' : ''} onClick=${() => setHere(true)}>Available at ${L.name}</button><button class=${!here ? 'on' : ''} onClick=${() => setHere(false)}>All equipment</button></div>
    <div class="list">${list.map(e => {
      const hidden = S.ex?.[e.id]?.hidden;
      return html`<button class="li" style=${hidden ? 'opacity:.45' : ''} onClick=${() => setSheet({ type: 'exercise', props: { id: e.id, ids: list.map(x => x.id) } })}><${Thumb} id=${e.id} />
        <div class="grow"><div class="ell">${e.n}</div><div class="meta ell">${muscleNames(e.id)[0].join(', ')} · ${E.kindOf(e) === 'bw' ? 'Bodyweight' + (e.eq.length ? ' + ' + e.eq.map(x => ({ bench: 'bench', incline: 'incline bench', bar: 'bar' })[x]).join(', ') : '') : e.eq.map(x => ({ db: 'Dumbbells', bench: 'Bench', incline: 'Incline bench', machine: 'Machine', cable: 'Cable', bar: 'Bar' })[x]).join(', ')}</div></div>
        <${BodyMap} id=${e.id} />
        <span class="star-btn" role="button" aria-label=${E.isFav(S, e.id) ? 'Remove from favorites' : 'Add to favorites'} onClick=${(ev) => { ev.stopPropagation(); toggleFav(S, e.id); }}><${Star} on=${E.isFav(S, e.id)} /></span></button>`;
    })}</div>
    ${!list.length && html`<div class="empty">${g === 'fav' ? 'No favorites yet — tap the ☆ next to any exercise.' : 'Nothing matches.'}</div>`}`;
}

function ExerciseSheet({ S, H, id, ids }) {
  const [cur, setCur] = useState(id);
  const wrap = useRef(null);
  const touch = useRef(null);
  const list = ids && ids.length > 1 ? ids : null;
  const i = list ? list.indexOf(cur) : -1;
  const go = (d) => {
    if (!list) return;
    const n = list[(i + d + list.length) % list.length];
    setCur(n);
    const sh = wrap.current?.closest('.sheet'); if (sh) sh.scrollTop = 0;
  };
  const onStart = (e) => { touch.current = [e.touches[0].clientX, e.touches[0].clientY]; };
  const onEnd = (e) => {
    if (!touch.current) return; const dx = e.changedTouches[0].clientX - touch.current[0], dy = e.changedTouches[0].clientY - touch.current[1];
    touch.current = null; if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) go(dx < 0 ? 1 : -1);
  };
  return html`<div ref=${wrap} onTouchStart=${onStart} onTouchEnd=${onEnd}>
    <${ExerciseDetail} S=${S} H=${H} id=${cur} key=${cur} />
    ${list && html`<div class="ex-nav">
      <button class="btn sec" onClick=${() => go(-1)} aria-label="Previous exercise"><${Icon} n="back" /></button>
      <span class="mu sm num">${i + 1} of ${list.length}</span>
      <button class="btn sec" onClick=${() => go(1)} aria-label="Next exercise"><${Icon} n="chev" /></button>
    </div>`}
  </div>`;
}

function ExerciseDetail({ S, H, id }) {
  const ex = EX[id]; const L = E.loc(S);
  const ov = S.ex?.[id] || {};
  const rr = E.repRange(ex, S);
  const p = E.prescribe(ex, H, S, L);
  const h = H[id] || [];
  const w = E.usesWeight(ex);
  const setOv = (patch) => actions.saveSettings({ ex: { ...(S.ex || {}), [id]: { ...ov, ...patch } } });
  const pts = h.map(x => ({ x: fmtDate(x.date, { month: 'short', day: 'numeric' }), y: Math.round(w ? x.best : x.maxReps) }));
  return html`
    <${Visual} id=${id} />
    <div class="row between" style="margin-top:14px"><h2>${ex.n}</h2>
      <button class="icon-btn" onClick=${() => { toggleFav(S, id); toast(E.isFav(S, id) ? 'Removed from favorites' : 'Added to favorites'); }} aria-label="Favorite"><${Star} on=${E.isFav(S, id)} /></button></div>
    <div class="muscles" style="margin-top:4px"><b>${muscleNames(id)[0].join(', ')}</b>${muscleNames(id)[1].length ? html` · ${muscleNames(id)[1].join(', ')}` : ''}</div>
    <div class="row" style="margin-top:8px;flex-wrap:wrap;gap:6px"><span class="tag">${ex.k === 'c' ? 'Compound' : ex.k === 'i' ? 'Isolation' : 'Core'}</span>${ex.uni && html`<span class="tag">One side at a time</span>`}</div>
    <div class="col" style="margin-top:14px;gap:8px">${ex.cue.map((c, i) => html`<div class="row" style="align-items:flex-start"><span class="badge mu">${i + 1}</span><span class="sm">${c}</span></div>`)}</div>
    <div class="card" style="margin-top:16px;background:var(--s2)">
      <div class="up">Next time · ${L.name}</div>
      <div style="font-size:22px;font-weight:750;margin-top:4px" class="num">${p.sets} × ${repsLabel(ex, p.reps)}${w ? ` · ${loadLabel(ex, p.w)}` : ''}</div>
      ${p.note && html`<div class="note">${p.note}</div>`}
    </div>
    ${pts.length > 0 && html`<div class="section"><div class="up">${w ? 'Estimated 1-rep max (lb)' : ex.timed ? 'Best hold (s)' : 'Best set (reps)'}</div><${LineChart} points=${pts} /></div>`}
    <div class="section"><div class="up">Settings</div><div class="card col" style="gap:14px">
      <div class="row between"><span>${ex.timed ? 'Seconds' : 'Reps'}</span><div class="row" style="gap:4px">
        <${MiniStep} value=${rr[0]} min=${1} max=${rr[1]} step=${ex.timed ? 5 : 1} onChange=${(v) => setOv({ rr: [v, rr[1]] })} />
        <span class="mu">–</span>
        <${MiniStep} value=${rr[1]} min=${rr[0]} max=${120} step=${ex.timed ? 5 : 1} onChange=${(v) => setOv({ rr: [rr[0], v] })} /></div></div>
      <div class="row between"><span>Default sets</span><${MiniStep} value=${ov.sets || E.defaultSets(ex)} min=${1} max=${6} onChange=${(v) => setOv({ sets: v })} /></div>
      <div class="row between"><span>Rest between sets</span><${MiniStep} value=${E.restFor(ex, S)} step=${15} min=${15} max=${300} fmt=${(v) => `${v}s`} onChange=${(v) => setOv({ rest: v })} /></div>
      <div class="row between"><span>Suggest in workouts</span><div class="seg" style="width:120px"><button class=${!ov.hidden ? 'on' : ''} onClick=${() => setOv({ hidden: false })}>On</button><button class=${ov.hidden ? 'on' : ''} onClick=${() => setOv({ hidden: true })}>Off</button></div></div>
      ${(ov.rr || ov.sets || ov.rest) && html`<button class="mu sm" onClick=${() => setOv({ rr: null, sets: null, rest: null })}>Reset to recommended (${ex.rr[0]}–${ex.rr[1]})</button>`}
    </div></div>
    ${h.length > 0 && html`<div class="section"><div class="up">History</div><div class="list">${[...h].reverse().slice(0, 10).map(x => html`<div class="li plain"><div class="grow"><div class="sm">${[fmtDate(x.date), x.locName || locName(S, x.loc), x.baseline ? 'baseline' : ''].filter(Boolean).join(' · ')}</div><div class="meta num">${x.sets.map(s => (w ? `${E.fmtW(s.w)}×${s.r}` : repsLabel(ex, s.r))).join('  ·  ')}</div></div></div>`)}</div></div>`}`;
}

// ───────────────────────── Settings
const ALL_DB = [5, 7.5, 10, 12.5, 15, 17.5, 20, 22.5, 25, 27.5, 30, 32.5, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 85, 90, 95, 100];

// Edit one location on a draft; nothing is stored until Save.
function LocEditor({ S, id, done }) {
  const isNew = id === 'new';
  const src = isNew ? { name: '', equip: ['db', 'bench'], dumbbells: [10, 15, 20, 25, 30, 35, 40, 45, 50] } : S.locations[id];
  const [d, setD] = useState({ ...src, equip: [...src.equip], dumbbells: [...src.dumbbells] });
  const set = (patch) => setD({ ...d, ...patch });
  const toggle = (arr, v) => (arr.includes(v) ? arr.filter(x => x !== v) : [...arr, v]);
  const nameTaken = Object.entries(S.locations).some(([k, v]) => k !== id && v.name.trim().toLowerCase() === d.name.trim().toLowerCase());
  const valid = d.name.trim() && !nameTaken;
  const save = () => {
    const key = isNew ? 'loc' + Date.now().toString(36) : id;
    actions.saveSettings({ locations: { ...S.locations, [key]: { name: d.name.trim(), equip: d.equip, dumbbells: [...d.dumbbells].sort((a, b) => a - b) } } });
    toast(isNew ? `${d.name.trim()} added` : 'Location saved'); done();
  };
  const del = () => {
    if (!confirm(`Delete ${src.name}? Past workouts keep their location name.`)) return;
    const locs = { ...S.locations }; delete locs[id];
    actions.saveSettings({ locations: locs, ...(S.location === id ? { location: Object.keys(locs)[0] } : {}) });
    toast(`${src.name} deleted`); done();
  };
  return html`
    <div class="row" style="margin-bottom:14px"><button class="icon-btn" onClick=${done} aria-label="Back"><${Icon} n="back" /></button><h2>${isNew ? 'New location' : 'Edit location'}</h2></div>
    <div class="col" style="gap:12px">
      <div class="card col" style="gap:8px">
        <span class="up">Name</span>
        <input class="field" placeholder="e.g. Office gym" value=${d.name} onInput=${(e) => set({ name: e.target.value })} />
        ${nameTaken && html`<span class="sm" style="color:var(--hot)">You already have a location with this name.</span>`}
      </div>
      <div class="card col" style="gap:10px">
        <span class="up">Equipment</span>
        <div class="eq-grid">${Object.entries(EQ_NAMES).map(([q, n]) => html`<button class=${'eq' + (d.equip.includes(q) ? ' on' : '')} onClick=${() => set({ equip: toggle(d.equip, q) })}>
          <span class="box">${d.equip.includes(q) && html`<${Icon} n="check" w="3" />`}</span>${n}</button>`)}</div>
      </div>
      ${d.equip.includes('db') && html`<div class="card col" style="gap:10px">
        <div class="row between"><span class="up">Dumbbells (lb)</span>
          <div class="row" style="gap:12px"><button class="sm ac" onClick=${() => set({ dumbbells: [...ALL_DB] })}>All</button><button class="sm mu" onClick=${() => set({ dumbbells: [] })}>None</button></div></div>
        <div class="db-grid">${ALL_DB.map(w => html`<button class=${'db num' + (d.dumbbells.includes(w) ? ' on' : '')} onClick=${() => set({ dumbbells: toggle(d.dumbbells, w) })}>${E.fmtW(w)}</button>`)}</div>
        <span class="mu xs">${d.dumbbells.length ? `${d.dumbbells.length} selected · ${E.fmtW(Math.min(...d.dumbbells))}–${E.fmtW(Math.max(...d.dumbbells))} lb` : 'None selected'}</span>
      </div>`}
    </div>
    <div class="editor-foot">
      <button class="btn sec" onClick=${done}>Cancel</button>
      <button class="btn pri grow" disabled=${!valid} onClick=${save}>${isNew ? 'Add location' : 'Save'}</button>
    </div>
    ${!isNew && Object.keys(S.locations).length > 1 && html`<button class="btn ghost block" style="color:var(--hot)" onClick=${del}>Delete location</button>`}`;
}

function SettingsSheet({ st, S }) {
  const [editing, setEditing] = useState(null);
  if (editing) return html`<${LocEditor} S=${S} id=${editing} key=${editing} done=${() => setEditing(null)} />`;
  return html`
    <h2>Settings</h2>
    <div class="section" style="margin-top:16px"><div class="up">Locations</div>
      <div class="list">${Object.entries(S.locations).map(([k, v]) => html`
        <button class="li plain" onClick=${() => setEditing(k)}>
          <div class="grow"><div class="row" style="gap:8px"><span style="font-weight:600">${v.name}</span>${S.location === k && html`<span class="badge">Current</span>`}</div><div class="meta ell">${equipSummary(v)}</div></div>
          <span class="mu2"><${Icon} n="chev" /></span></button>`)}
      <button class="li plain" onClick=${() => setEditing('new')}><span class="ac" style="width:20px"><${Icon} n="plus" /></span><span class="ac" style="font-weight:600">New location</span></button>
      </div></div>
    <div class="section"><div class="up">Rest between sets</div><div class="card col" style="gap:12px">
      ${[['c', 'Compound lifts'], ['i', 'Isolation'], ['core', 'Core']].map(([k, n]) => html`<div class="row between"><span>${n}</span><${MiniStep} value=${S.rest[k]} step=${15} min=${15} max=${240} fmt=${(v) => `${v}s`} onChange=${(v) => actions.saveSettings({ rest: { ...S.rest, [k]: v } })} /></div>`)}
      <div class="row between"><span>Machine weight step</span><${MiniStep} value=${S.stackStep} step=${2.5} min=${2.5} max=${20} fmt=${(v) => `${v} lb`} onChange=${(v) => actions.saveSettings({ stackStep: v })} /></div>
      <div class="row between"><span>Default workout length</span><${MiniStep} value=${S.minutes} step=${5} min=${20} max=${120} fmt=${(v) => `${v} min`} onChange=${(v) => actions.saveSettings({ minutes: v })} /></div>
    </div></div>
    <div class="section"><div class="up">Account</div><div class="card row between"><span class="sm mu ell">${DEMO ? 'Demo mode' : st.user.email}</span><button class="btn sec" style="height:40px" onClick=${() => actions.signOut()}>Sign out</button></div></div>
    <p class="mu2 xs" style="text-align:center;margin-top:20px">The Pump · build __BUILD__ · exercise photos: free-exercise-db (public domain) · body map: react-body-highlighter (MIT)</p>`;
}

function PickSheet() { return null; }

// ───────────────────────── boot
init();
render(html`<${App} />`, document.getElementById('app'));
if ('serviceWorker' in navigator && !DEMO) navigator.serviceWorker.register('sw.js').catch(() => {});
