// The Pump — workout player.
import { html, useEffect, useRef, useState, useMemo } from './vendor/preact-htm.js';
import { EX, GROUPS, EXERCISES } from './data/exercises.js';
import { prescribe, weightSteps, nextStep, usesWeight, fmtW, loc, buildHistory, sessionSummary, swapOptions, iso, isAvailable, restFor, kindOf, KINDS } from './engine.js';
import { Icon, Visual, Thumb, Sheet, fmtClock, fmtDur, loadLabel, repsLabel, toast, BodyMap, muscleNames } from './ui.js';
import { actions } from './store.js';

// Build an active workout from a list of {exId, sets}
export function startWorkout({ items, S, H, title, groups, plan, baseSets = null }) {
  const L = loc(S);
  const now = Date.now();
  return {
    id: 's' + now.toString(36), date: iso(), startedAt: now, status: 'active', location: S.location, locName: L.name,
    title, groups: groups || [], plan: plan || null, baseSets, cur: 0, restUntil: 0, restFor: 0,
    items: items.map((it, i) => {
      let ex = EX[it.exId]; let note = '';
      if (!isAvailable(ex, L)) {
        const alt = swapOptions(ex.id, items.filter((_, j) => j !== i), S).find(o => o.t === ex.t) || swapOptions(ex.id, items, S)[0];
        if (alt) { note = `Swapped in for ${ex.n} (not at ${L.name})`; ex = alt; }
      }
      const p = prescribe(ex, H, S, L, it.sets || baseSets);
      return { exId: ex.id, rr: p.rr, note: note || p.note, skipped: false, sets: p.perSet.map(x => ({ w: x.w, r: x.r, done: false })) };
    }),
  };
}

let audioCtx;
function beep() {
  try {
    audioCtx ||= new (window.AudioContext || window.webkitAudioContext)();
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.type = 'sine'; o.frequency.value = 880; o.connect(g); g.connect(audioCtx.destination);
    g.gain.setValueAtTime(0.0001, audioCtx.currentTime); g.gain.exponentialRampToValueAtTime(0.3, audioCtx.currentTime + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + 0.35);
    o.start(); o.stop(audioCtx.currentTime + 0.4);
  } catch {}
  try { navigator.vibrate?.([120, 60, 120]); } catch {}
}

export function Player({ active, S, sessions, plans, onClose, onSummary }) {
  const [a, setA] = useState(active);
  const [now, setNow] = useState(Date.now());
  const [sel, setSel] = useState(null); // selected set index (null = next undone)
  const [sheet, setSheet] = useState(null);
  const [summary, setSummary] = useState(null);
  const [pickG, setPickG] = useState(null);
  const [pickK, setPickK] = useState([]);
  const touch = useRef(null);
  const H = useMemo(() => buildHistory(sessions), [sessions]);
  const L = S.locations[a.location] || loc(S);

  // persist (debounced) every change
  const saveT = useRef();
  const update = (fn) => setA(prev => {
    const next = fn(structuredClone(prev));
    clearTimeout(saveT.current); saveT.current = setTimeout(() => actions.saveActive(next), 400);
    return next;
  });

  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 250); return () => clearInterval(t); }, []);
  useEffect(() => {
    let lock; (async () => { try { lock = await navigator.wakeLock?.request('screen'); } catch {} })();
    const vis = async () => { if (document.visibilityState === 'visible') { try { lock = await navigator.wakeLock?.request('screen'); } catch {} } };
    document.addEventListener('visibilitychange', vis);
    return () => { document.removeEventListener('visibilitychange', vis); try { lock?.release(); } catch {} };
  }, []);
  const restLeft = a.restUntil ? (a.restUntil - now) / 1000 : 0;
  const beeped = useRef(0);
  useEffect(() => {
    if (a.restUntil && restLeft <= 0 && beeped.current !== a.restUntil) { beeped.current = a.restUntil; beep(); update(x => { x.restUntil = 0; return x; }); }
  }, [restLeft > 0, a.restUntil]);

  if (summary) return html`<${Summary} s=${summary} onDone=${onClose} />`;

  const it = a.items[a.cur];
  const ex = EX[it.exId];
  const curSet = sel ?? Math.max(0, it.sets.findIndex(x => !x.done));
  const allDone = it.sets.every(x => x.done);
  const set = it.sets[Math.min(curSet, it.sets.length - 1)];
  const steps = weightSteps(ex, S, L);
  const elapsed = (now - a.startedAt) / 1000;

  const go = (i) => { setSel(null); update(x => { x.complete = false; x.cur = Math.max(0, Math.min(x.items.length - 1, i)); return x; }); };
  const restOf = (t) => t.rest ?? restFor(EX[t.exId], S);
  const nextOpen = (x, from) => { for (let k = 1; k <= x.items.length; k++) { const j = (from + k) % x.items.length; const t = x.items[j]; if (!t.skipped && t.sets.some(s => !s.done)) return j; } return -1; };

  const setW = (dir) => update(x => {
    const t = x.items[x.cur]; const i = Math.min(curSet, t.sets.length - 1);
    const nw = nextStep(steps, t.sets[i].w, dir);
    t.sets.forEach((s, k) => { if (k >= i && !s.done) s.w = nw; }); t.sets[i].w = nw; return x;
  });
  const setR = (d) => update(x => {
    const t = x.items[x.cur]; const i = Math.min(curSet, t.sets.length - 1);
    const step = ex.timed ? 5 : 1;
    const nr = Math.max(0, t.sets[i].r + d * step);
    t.sets.forEach((s, k) => { if (k >= i && !s.done) s.r = nr; }); t.sets[i].r = nr; return x;
  });
  const done = () => {
    setSel(null);
    update(x => {
      const t = x.items[x.cur]; const i = Math.min(curSet, t.sets.length - 1);
      t.sets[i].done = true; t.skipped = false;
      const remaining = t.sets.some(s => !s.done);
      const rest = restOf(t); x.restEx = x.cur;
      if (!remaining) {
        const n = nextOpen(x, x.cur);
        if (n < 0) { x.complete = true; x.restUntil = 0; return x; }
        x.cur = n;
      }
      x.restUntil = Date.now() + rest * 1000; x.restFor = rest;
      return x;
    });
  };
  const skip = () => {
    setSel(null);
    update(x => {
      x.items[x.cur].skipped = true;
      const n = nextOpen(x, x.cur);
      if (n < 0) x.complete = true; else x.cur = n;
      return x;
    });
  };
  const addSet = () => update(x => { const t = x.items[x.cur]; const l = t.sets.at(-1); t.sets.push({ w: l.w, r: l.r, done: false }); return x; });
  const addExercise = (id) => {
    const e = EX[id]; const p = prescribe(e, H, S, L, a.baseSets);
    update(x => {
      x.items.push({ exId: id, rr: p.rr, note: p.note, skipped: false, sets: p.perSet.map(x => ({ w: x.w, r: x.r, done: false })) });
      if (x.complete) { x.complete = false; x.cur = x.items.length - 1; }
      return x;
    });
    setSheet(null); setSel(null); toast(`${e.n} added`);
  };
  const adjustRest = (d) => update(x => {
    const t = x.items[x.restEx ?? x.cur];
    t.rest = Math.max(15, restOf(t) + d);
    if (x.restUntil) { x.restUntil += d * 1000; x.restFor = Math.max(15, x.restFor + d); }
    return x;
  });
  const setItemRest = (d) => update(x => { const t = x.items[x.cur]; t.rest = Math.max(15, Math.min(300, restOf(t) + d)); return x; });
  const removeSet = () => update(x => { const t = x.items[x.cur]; if (t.sets.length > 1 && !t.sets.at(-1).done) t.sets.pop(); return x; });

  const finish = async () => {
    const endedAt = Date.now();
    const session = {
      id: a.id, date: a.date, startedAt: a.startedAt, endedAt, durationSec: Math.round((endedAt - a.startedAt) / 1000),
      status: 'done', location: a.location, locName: a.locName, title: a.title, groups: a.groups, plan: a.plan,
      items: a.items.filter(t => t.sets.some(s => s.done)).map(t => ({ exId: t.exId, sets: t.sets.filter(s => s.done).map(({ w, r }) => ({ w, r, done: true })) })),
    };
    if (!session.items.length) { await actions.saveActive(null); onClose(); toast('Workout discarded — nothing logged'); return; }
    const sum = sessionSummary(session, H);
    const H2 = buildHistory([...sessions, session]);
    const next = session.items.map(t => {
      const e = EX[t.exId]; const p = prescribe(e, H2, S, L); const was = Math.max(...t.sets.map(s => s.w));
      return usesWeight(e) && p.w > was ? { id: t.exId, w: p.w } : null;
    }).filter(Boolean);
    await actions.saveSession(session);
    const restChanges = a.items.filter(t => t.rest != null && t.rest !== restFor(EX[t.exId], S));
    if (restChanges.length) {
      const exo = { ...(S.ex || {}) };
      for (const t of restChanges) exo[t.exId] = { ...(exo[t.exId] || {}), rest: t.rest };
      actions.saveSettings({ ex: exo });
    }
    if (a.plan) {
      const plan = plans[a.plan.start];
      if (plan) { const days = [...plan.days]; days[a.plan.idx] = { ...days[a.plan.idx], status: 'done', sessionId: session.id }; actions.savePlan({ ...plan, days }); }
    }
    onSummary?.();
    await actions.saveActive(null);
    setSummary({ ...sum, durationSec: session.durationSec, exercises: session.items.length, next, title: a.title });
  };

  useEffect(() => { if (a.finished && !summary) finish(); }, [a.finished]);

  const onTouchStart = (e) => { touch.current = [e.touches[0].clientX, e.touches[0].clientY]; };
  const onTouchEnd = (e) => {
    if (!touch.current) return; const dx = e.changedTouches[0].clientX - touch.current[0]; const dy = e.changedTouches[0].clientY - touch.current[1];
    touch.current = null; if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.5) go(a.cur + (dx < 0 ? 1 : -1));
  };

  const [mp, ms] = muscleNames(ex.id);
  const doneCount = it.sets.filter(s => s.done).length;

  return html`<div class="player">
    <div class="bar-top">
      <button class="icon-btn" onClick=${() => setSheet('end')} aria-label="End workout"><${Icon} n="x" /></button>
      <div class="segs">${a.items.map((t, i) => html`<i onClick=${() => go(i)} class=${i === a.cur ? 'cur' : t.sets.every(s => s.done) ? 'done' : t.skipped ? 'skip' : ''}></i>`)}</div>
      <div class="timer num">${fmtClock(elapsed)}</div>
      <button class="icon-btn" onClick=${() => setSheet('list')} aria-label="All exercises"><${Icon} n="lib" /></button>
    </div>
    ${a.complete ? html`<div class="body" style="justify-content:center;gap:14px">
      <div class="done-badge"><${Icon} n="check" w="3" /></div>
      <h1 style="text-align:center">Every exercise done</h1>
      <p class="mu" style="text-align:center;margin:0">${(n => `${n} set${n === 1 ? '' : 's'}`)(a.items.reduce((n, t) => n + t.sets.filter(s => s.done).length, 0))} logged in ${fmtDur(elapsed)}. Add one more, or wrap it up.</p>
      <div class="col" style="margin-top:18px">
        <button class="btn pri block" style="height:60px" onClick=${() => finish()}>Finish & save</button>
        <button class="btn sec block" onClick=${() => { setPickG(null); setSheet('add'); }}><${Icon} n="plus" /> Add exercise</button>
        <button class="btn ghost block" onClick=${() => go(a.cur)}>Back to workout</button>
      </div>
    </div>` : html`<div class="body" onTouchStart=${onTouchStart} onTouchEnd=${onTouchEnd}>
      <${Visual} id=${ex.id} />
      <div class="name row between">
        <div class="grow">
          <div class="up">${a.cur + 1} of ${a.items.length}</div>
          <h1 style="font-size:26px;margin-top:4px" class="ell">${ex.n}</h1>
          <div class="muscles ell"><b>${mp.join(', ')}</b>${ms.length ? ' · ' + ms.join(', ') : ''}</div>
          <div class="mu sm">${ex.timed ? `${it.rr[0]}–${it.rr[1]} sec` : `${it.rr[0]}–${it.rr[1]} reps`}${ex.uni ? ' per side' : ''} · ${it.sets.length} sets</div>
          ${it.note && html`<div class="note">${it.note}</div>`}
        </div>
        <button class="icon-btn" onClick=${() => setSheet('info')} aria-label="How to"><${Icon} n="info" /></button>
      </div>
      <div class="setdots">
        ${it.sets.map((s, i) => html`<button class=${s.done ? 'done' : i === curSet ? 'cur' : ''} onClick=${() => setSel(i)}>${s.done ? html`${usesWeight(ex) ? fmtW(s.w) + '×' : ''}${s.r}` : i + 1}</button>`)}
        <button class="add" onClick=${addSet} aria-label="Add set">+</button>
        ${it.sets.length > 1 && !it.sets.at(-1).done && html`<button class="add" onClick=${removeSet} aria-label="Remove set">−</button>`}
      </div>
      <div class=${'ctl' + (usesWeight(ex) ? '' : ' one')}>
        ${usesWeight(ex) && html`<div class="stepper">
          <div class="lab">${ex.load === 'db2' ? 'lb each' : 'lb'}</div>
          <div class="v"><button onClick=${() => setW(-1)}>−</button><b class="num">${fmtW(set.w)}</b><button onClick=${() => setW(1)}>+</button></div>
        </div>`}
        <div class="stepper">
          <div class="lab">${ex.timed ? 'seconds' : 'reps'}${ex.uni ? ' / side' : ''}</div>
          <div class="v"><button onClick=${() => setR(-1)}>−</button><b class="num">${set.r}</b><button onClick=${() => setR(1)}>+</button></div>
        </div>
      </div>
      <div class="actions">
        <button class="btn sec" style="width:60px;height:60px;padding:0" onClick=${() => go(a.cur - 1)} disabled=${a.cur === 0} aria-label="Previous"><${Icon} n="back" /></button>
        ${allDone && sel == null
          ? html`<button class="btn pri" onClick=${() => { const n = nextOpen(a, a.cur); n < 0 ? update(x => { x.complete = true; return x; }) : go(n); }}>Next exercise</button>`
          : html`<button class="btn pri" onClick=${done}><${Icon} n="check" w="2.5" /> ${set.done ? 'Update set' : `Done · set ${Math.min(curSet, it.sets.length - 1) + 1}`}</button>`}
        <button class="btn sec" style="width:60px;height:60px;padding:0" onClick=${() => setSheet('more')} aria-label="More"><${Icon} n="more" w="3" /></button>
      </div>
    </div>`}

    ${restLeft > 0 && html`<${Rest} left=${restLeft} total=${a.restFor} next=${a.items[a.cur]} lastDone=${doneCount === 0 && a.cur !== 0}
      onSkip=${() => update(x => { x.restUntil = 0; return x; })} onAdjust=${adjustRest} />`}

    ${sheet === 'list' && html`<${Sheet} onClose=${() => setSheet(null)}>
      <div class="row between" style="margin-bottom:12px"><h2>This workout</h2><span class="mu sm num">${a.items.filter(t => t.sets.every(s => s.done)).length} of ${a.items.length} done</span></div>
      <div class="list">${a.items.map((t, i) => {
        const e = EX[t.exId]; const dn = t.sets.filter(s => s.done).length; const all = dn === t.sets.length;
        const st = i === a.cur && !a.complete ? 'cur' : all ? 'done' : t.skipped ? 'skip' : '';
        return html`<button class=${'li wl ' + st} onClick=${() => { setSheet(null); go(i); }}>
          <${Thumb} id=${t.exId} />
          <div class="grow"><div class="ell">${e.n}</div><div class="meta num">${st === 'cur' ? 'Now · ' : st === 'skip' ? 'Skipped · ' : ''}${dn}/${t.sets.length} sets${usesWeight(e) ? ' · ' + loadLabel(e, (t.sets.find(s => !s.done) || t.sets.at(-1)).w) : ''}</div></div>
          ${all ? html`<span class="wl-check"><${Icon} n="check" w="3" /></span>` : html`<${BodyMap} id=${t.exId} />`}
        </button>`;
      })}</div>
      <button class="btn sec block" style="margin-top:12px" onClick=${() => { setPickG(null); setSheet('add'); }}><${Icon} n="plus" /> Add exercise</button>
    <//>`}
    ${sheet === 'info' && html`<${Sheet} onClose=${() => setSheet(null)}>
      <h2>${ex.n}</h2>
      <div class="col" style="margin:14px 0 6px">${ex.cue.map((c, i) => html`<div class="row" style="align-items:flex-start"><span class="badge">${i + 1}</span><span>${c}</span></div>`)}</div>
    <//>`}
    ${sheet === 'more' && html`<${Sheet} onClose=${() => setSheet(null)}>
      <div class="card row between" style="margin-bottom:12px;background:var(--s1)"><div><div style="font-weight:650">Rest between sets</div><div class="mu sm">${ex.n}</div></div>
        <div class="mini-step"><button onClick=${() => setItemRest(-15)}>−</button><span class="num">${restOf(it)}s</span><button onClick=${() => setItemRest(15)}>+</button></div></div>
      <div class="col">
        <button class="btn sec block" onClick=${() => { setPickG(null); setSheet('add'); }}><${Icon} n="plus" /> Add exercise</button>
        <button class="btn sec block" onClick=${() => setSheet('swap')}><${Icon} n="swap" /> Swap exercise</button>
        <button class="btn sec block" onClick=${() => { setSheet(null); skip(); }}><${Icon} n="skip" /> Skip exercise</button>
        <button class="btn sec block" onClick=${() => { setSheet(null); update(x => { const [t] = x.items.splice(x.cur, 1); x.items.push(t); return x; }); toast('Moved to the end'); }}>Do it later</button>
      </div>
    <//>`}
    ${sheet === 'swap' && html`<${Sheet} onClose=${() => setSheet(null)}>
      <h2 style="margin-bottom:12px">Swap ${ex.n}</h2>
      <div class="list">${swapOptions(ex.id, a.items, S).slice(0, 8).map(o => html`<button class="li" onClick=${() => {
        const p = prescribe(o, H, S, L);
        update(x => { const t = x.items[x.cur]; x.items[x.cur] = { exId: o.id, rr: p.rr, note: p.note, skipped: false, sets: t.sets.map(s => (s.done ? s : { w: p.w, r: p.reps, done: false })) }; return x; });
        setSheet(null);
      }}><${Thumb} id=${o.id} /><div class="grow"><div class="ell">${o.n}</div><div class="meta">${loadLabel(o, prescribe(o, H, S, L).w) || 'Bodyweight'}</div></div><${BodyMap} id=${o.id} /></button>`)}</div>
    <//>`}
    ${sheet === 'add' && html`<${Sheet} onClose=${() => setSheet(null)}>
      <h2 style="margin-bottom:12px">Add exercise</h2>
      <div class="scroll-x" style="margin-bottom:10px">${[null, ...GROUPS.map(g => g.id)].map(g => html`<button class=${'chip' + (pickG === g ? ' on' : '')} onClick=${() => setPickG(g)}>${g ? GROUPS.find(x => x.id === g).name : 'All'}</button>`)}</div>
      <div class="chips" style="margin-bottom:12px"><button class=${'chip sm' + (!pickK.length ? ' on' : '')} onClick=${() => setPickK([])}>All</button>
        ${Object.entries(KINDS).map(([k, n]) => html`<button class=${'chip sm' + (pickK.includes(k) ? ' on' : '')} onClick=${() => { const v = pickK.includes(k) ? pickK.filter(x => x !== k) : [...pickK, k]; setPickK(v.length === 3 ? [] : v); }}>${n}</button>`)}</div>
      <div class="list">${EXERCISES.filter(o => isAvailable(o, L) && (!pickG || o.g === pickG) && (!pickK.length || pickK.includes(kindOf(o))) && !a.items.some(t => t.exId === o.id)).sort((x, y) => !!S.ex?.[y.id]?.fav - !!S.ex?.[x.id]?.fav).map(o => html`<button class="li" onClick=${() => addExercise(o.id)}>
        <${Thumb} id=${o.id} /><div class="grow"><div class="ell">${S.ex?.[o.id]?.fav ? '★ ' : ''}${o.n}</div><div class="meta">${loadLabel(o, prescribe(o, H, S, L).w) || 'Bodyweight'}</div></div><${BodyMap} id=${o.id} /></button>`)}</div>
    <//>`}
    ${sheet === 'end' && html`<${Sheet} onClose=${() => setSheet(null)}>
      <h2>End workout?</h2>
      <p class="mu">${(n => `${n} set${n === 1 ? '' : 's'}`)(a.items.reduce((n, t) => n + t.sets.filter(s => s.done).length, 0))} logged so far.</p>
      <div class="col">
        <button class="btn pri block" onClick=${() => { setSheet(null); finish(); }}>Finish & save</button>
        <button class="btn sec block" onClick=${() => { setSheet(null); onClose(); }}>Minimize — keep it running</button>
        <button class="btn ghost block" style="color:var(--hot)" onClick=${async () => { await actions.saveActive(null); onClose(); }}>Discard workout</button>
      </div>
    <//>`}
  </div>`;
}

function Rest({ left, total, next, onSkip, onAdjust }) {
  const ex = EX[next.exId]; const s = next.sets.find(x => !x.done) || next.sets[0];
  const C = 2 * Math.PI * 104; const frac = Math.max(0, Math.min(1, left / total));
  return html`<div class="rest">
    <div class="up">Rest</div>
    <div class="ring">
      <svg viewBox="0 0 230 230"><circle cx="115" cy="115" r="104" fill="none" stroke="#1c1c1f" stroke-width="10" />
        <circle cx="115" cy="115" r="104" fill="none" stroke="#d4ff3a" stroke-width="10" stroke-linecap="round" stroke-dasharray=${C} stroke-dashoffset=${C * (1 - frac)} style="transition:stroke-dashoffset .25s linear" /></svg>
      <div class="c"><div><b class="num">${fmtClock(left)}</b></div></div>
    </div>
    <div class="row"><button class="btn sec" style="width:76px;padding:0" onClick=${() => onAdjust(-15)}>−15s</button><button class="btn sec" style="width:76px;padding:0" onClick=${() => onAdjust(15)}>+15s</button><button class="btn pri" onClick=${onSkip}>Skip rest</button></div>
    <div class="upnext"><${Thumb} id=${ex.id} /><div class="grow"><div class="xs mu up">Up next</div><div class="ell" style="font-weight:650">${ex.n}</div><div class="sm mu">${[loadLabel(ex, s.w), repsLabel(ex, s.r) + (ex.timed ? '' : ' reps')].filter(Boolean).join(' · ')}</div></div><${BodyMap} id=${ex.id} /></div>
  </div>`;
}

function Summary({ s, onDone }) {
  return html`<div class="player summary">
    <div class="sum-body">
      <div class="row between" style="margin-top:6px"><div class="up">Workout complete</div><button class="icon-btn" onClick=${onDone} aria-label="Close"><${Icon} n="x" /></button></div>
      <h1 style="font-size:38px;margin-top:6px">${s.title || 'Nice work'}</h1>
      <div class="stats" style="margin-top:22px">
        <div class="card stat"><b class="num">${fmtDur(s.durationSec)}</b><span class="sm mu">Time</span></div>
        <div class="card stat"><b class="num">${s.sets}</b><span class="sm mu">Sets</span></div>
        <div class="card stat"><b class="num">${s.volume >= 1000 ? (s.volume / 1000).toFixed(1) + 'k' : s.volume}</b><span class="sm mu">lb moved</span></div>
      </div>
      ${s.prs.length > 0 && html`<div class="section"><div class="up">Personal records</div><div class="list">${s.prs.map(id => html`<div class="li"><${Thumb} id=${id} /><div class="grow ell">${EX[id].n}</div><span class="badge">PR</span></div>`)}</div></div>`}
      ${s.next.length > 0 && html`<div class="section"><div class="up">Going up next time</div><div class="list">${s.next.map(n => html`<div class="li"><${Thumb} id=${n.id} /><div class="grow ell">${EX[n.id].n}</div><b class="ac num">${fmtW(n.w)} lb</b></div>`)}</div></div>`}
    </div>
    <div class="sum-foot"><button class="btn pri block" onClick=${onDone}>Done</button></div>
  </div>`;
}
