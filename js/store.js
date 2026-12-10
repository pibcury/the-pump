// The Pump — data layer. Firestore (offline-first) for the real app; localStorage in demo mode.
import { firebaseConfig, OWNER_EMAIL } from './config.js';
import { DEFAULT_SETTINGS, baselineSession } from './engine.js';

const FB = 'https://www.gstatic.com/firebasejs/11.0.2/';
export const DEMO = /[?&]demo=1/.test(location.search) || ['localhost', '127.0.0.1'].includes(location.hostname);

let state = { user: null, authReady: false, loaded: false, settings: null, sessions: [], plans: {}, active: null, error: null };
const subs = new Set();
const emit = () => subs.forEach(f => f(state));
const set = (patch) => { state = { ...state, ...patch }; emit(); };
export const subscribe = (f) => { subs.add(f); f(state); return () => subs.delete(f); };
export const getState = () => state;

let api = null;

// ───────────────────────── demo backend
function demoBackend() {
  const K = 'pump-demo';
  const load = () => { try { return JSON.parse(localStorage.getItem(K)) || {}; } catch { return {}; } };
  const save = (d) => { try { localStorage.setItem(K, JSON.stringify(d)); } catch {} };
  const d = load();
  if (!d.settings) { d.settings = { ...DEFAULT_SETTINGS }; d.sessions = { baseline: baselineSession() }; d.plans = {}; save(d); }
  const push = () => set({ settings: d.settings, sessions: Object.values(d.sessions), plans: { ...d.plans }, active: d.active || null, loaded: true });
  set({ user: { email: 'demo', uid: 'demo' }, authReady: true }); push();
  return {
    saveSettings: async (p) => { d.settings = { ...d.settings, ...p }; save(d); push(); },
    saveSession: async (s) => { d.sessions[s.id] = s; save(d); push(); },
    deleteSession: async (id) => { delete d.sessions[id]; save(d); push(); },
    savePlan: async (p) => { d.plans[p.start] = p; save(d); push(); },
    deletePlan: async (start) => { delete d.plans[start]; save(d); push(); },
    saveActive: async (a) => { d.active = a; save(d); push(); },
    signIn: async () => {}, signOut: async () => { localStorage.removeItem(K); location.reload(); },
  };
}

// ───────────────────────── firebase backend
async function firebaseBackend() {
  const [{ initializeApp }, A, F] = await Promise.all([
    import(FB + 'firebase-app.js'), import(FB + 'firebase-auth.js'), import(FB + 'firebase-firestore.js'),
  ]);
  const app = initializeApp(firebaseConfig);
  const auth = A.getAuth(app);
  await A.setPersistence(auth, A.indexedDBLocalPersistence).catch(() => {});
  let db;
  try { db = F.initializeFirestore(app, { localCache: F.persistentLocalCache({ tabManager: F.persistentSingleTabManager() }) }); }
  catch { db = F.getFirestore(app); }

  A.getRedirectResult(auth).catch(e => set({ error: e.message }));
  let unsubs = [];
  const u = () => state.user.uid;
  const ref = (...p) => F.doc(db, 'users', u(), ...p);
  const col = (name) => F.collection(db, 'users', u(), name);
  const clean = (o) => JSON.parse(JSON.stringify(o));

  A.onAuthStateChanged(auth, async (user) => {
    unsubs.forEach(f => f()); unsubs = [];
    if (!user) { set({ user: null, authReady: true, loaded: false }); return; }
    if (user.email !== OWNER_EMAIL) { set({ user: null, authReady: true, error: `${user.email} isn't allowed here.` }); await A.signOut(auth); return; }
    set({ user: { uid: user.uid, email: user.email, name: user.displayName, photo: user.photoURL }, authReady: true, error: null });
    let got = { s: false, x: false };
    const ready = () => { if (got.s && got.x) set({ loaded: true }); };
    unsubs.push(F.onSnapshot(ref('meta', 'settings'), async (snap) => {
      if (!snap.exists()) {
        await F.setDoc(ref('meta', 'settings'), clean(DEFAULT_SETTINGS));
        await F.setDoc(ref('sessions', 'baseline'), clean(baselineSession()));
        return;
      }
      set({ settings: snap.data() }); got.s = true; ready();
    }, e => set({ error: e.message })));
    unsubs.push(F.onSnapshot(col('sessions'), (snap) => {
      set({ sessions: snap.docs.map(d => d.data()) }); got.x = true; ready();
    }, e => set({ error: e.message })));
    unsubs.push(F.onSnapshot(col('plans'), (snap) => {
      set({ plans: Object.fromEntries(snap.docs.map(d => [d.id, d.data()])) });
    }));
    unsubs.push(F.onSnapshot(ref('meta', 'active'), (snap) => {
      const a = snap.exists() ? snap.data() : null;
      set({ active: a && a.items ? a : null });
    }));
  });

  return {
    saveSettings: (p) => F.setDoc(ref('meta', 'settings'), clean({ ...state.settings, ...p })),
    saveSession: (s) => F.setDoc(ref('sessions', s.id), clean(s)),
    deleteSession: (id) => F.deleteDoc(ref('sessions', id)),
    savePlan: (p) => F.setDoc(ref('plans', p.start), clean(p)),
    deletePlan: (start) => F.deleteDoc(ref('plans', start)),
    saveActive: (a) => (a ? F.setDoc(ref('meta', 'active'), clean(a)) : F.setDoc(ref('meta', 'active'), { items: null })),
    // Popup works on github.io (no shared-origin auth helper there); fall back to redirect if a popup is blocked.
    signIn: async () => {
      const p = new A.GoogleAuthProvider();
      try { await A.signInWithPopup(auth, p); }
      catch (e) {
        if (['auth/popup-blocked', 'auth/operation-not-supported-in-this-environment'].includes(e.code)) return A.signInWithRedirect(auth, p);
        if (e.code !== 'auth/popup-closed-by-user' && e.code !== 'auth/cancelled-popup-request') set({ error: e.message });
      }
    },
    signOut: () => A.signOut(auth),
  };
}

export async function init() {
  try { api = DEMO ? demoBackend() : await firebaseBackend(); }
  catch (e) { set({ error: 'Could not load: ' + e.message, authReady: true }); }
}

// optimistic local updates so the UI never waits on the network
export const actions = {
  saveSettings: (p) => { set({ settings: { ...state.settings, ...p } }); return api.saveSettings(p); },
  saveSession: (s) => { set({ sessions: [...state.sessions.filter(x => x.id !== s.id), s] }); return api.saveSession(s); },
  deleteSession: (id) => { set({ sessions: state.sessions.filter(x => x.id !== id) }); return api.deleteSession(id); },
  savePlan: (p) => { set({ plans: { ...state.plans, [p.start]: p } }); return api.savePlan(p); },
  deletePlan: (start) => { const pl = { ...state.plans }; delete pl[start]; set({ plans: pl }); return api.deletePlan(start); },
  saveActive: (a) => { set({ active: a }); return api.saveActive(a); },
  signIn: () => api.signIn(),
  signOut: () => api.signOut(),
};
