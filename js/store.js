// The demo's whole memory is one record in this browser (IndexedDB). A real service keeps the same record on a server, see docs/DEPLOY.md
const DB = 'still-here', open = () => new Promise((ok, no) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const tx = async (mode, fn) => { const d = await open(); return new Promise((ok, no) => { const t = d.transaction('kv', mode), q = fn(t.objectStore('kv')); t.oncomplete = () => { d.close(); ok(q.result); }; t.onerror = t.onabort = () => { d.close(); no(t.error); }; }); };
export const VERSION = 3, PERIOD = 4, FEE = 1.25;
export let state = null, persistent = true;
export async function boot(animals) {
  try { state = await tx('readonly', s => s.get('state')); } catch (e) { persistent = false; }
  if (!state || state.v !== VERSION) { state = fresh(animals); await save(); }
  return state;
}
export async function save() { try { await tx('readwrite', s => s.put(state, 'state')); } catch (e) { persistent = false; } }
export async function reset(animals) { state = fresh(animals); await save(); return state; }

// The made-up starting point: week 4, three weeks behind every animal. Which week 4 photos passed was decided by the model at build time.
function fresh(animals) {
  const s = { v: VERSION, week: 4, animals: {}, photos: {}, queue: [], pledges: [], judge: { mode: null, name: '', photos: [], tests: [] }, seq: 1 };
  animals.forEach((a, i) => {
    const w = {}; [1, 2, 3].forEach(k => w[k] = { photo: a.photos[k - 1], ok: true });
    const arrived = !a.passes || i % 2 === 0;
    if (arrived) { w[4] = { photo: a.photos[3], ok: a.passes, score: a.score }; if (!a.passes) s.queue.push({ id: 'q' + s.seq++, animal: a.id, week: 4, photo: a.photos[3], score: a.score, why: 'unsure' }); }
    s.animals[a.id] = { weeks: w, adopted: false };
    s.pledges.push({ id: 'd' + i, who: 'demo', animal: a.id, weekly: 10, start: 1, paid: 40, releases: [1, 2, 3, ...(arrived && a.passes ? [4] : [])].map(k => ({ week: k, animal: a.id, rm: 10 })), moves: [] });
  });
  return s;
}
export const released = p => p.releases.reduce((t, r) => t + r.rm, 0), balance = p => p.paid - released(p);
export function release(animal, week) { let n = 0; for (const p of state.pledges) if (p.animal === animal && p.start <= week && balance(p) >= p.weekly && !p.releases.some(r => r.week === week)) { p.releases.push({ week, animal, rm: p.weekly }); n += p.weekly; } return n; }
export function pledge(animal, weekly) { const paid = !!state.animals[animal].weeks[state.week]?.ok, p = { id: 'p' + state.seq++, who: 'you', animal, weekly, start: paid ? state.week + 1 : state.week, paid: weekly * PERIOD, charges: [{ week: state.week, rm: weekly * PERIOD }], releases: [], moves: [] }; state.pledges.unshift(p); return p; }
// every week that is still open stays covered by money already paid, so unconfirmed weeks wait and are never lost
const openWeeks = p => { let n = 0; for (let w = p.start; w <= state.week; w++) if (!p.releases.some(r => r.week === w)) n++; return n; };
export function nextWeek() { state.week++; for (const p of state.pledges) if (balance(p) < p.weekly * openWeeks(p)) { p.paid += p.weekly * PERIOD; (p.charges ||= []).push({ week: state.week, rm: p.weekly * PERIOD }); } }
export function move(p, to) { p.moves.push({ from: p.animal, to, week: state.week }); p.animal = to; p.start = state.animals[to].weeks[state.week]?.ok ? state.week + 1 : state.week; }
export const waiting = (animal, week) => state.pledges.filter(p => p.animal === animal && p.start <= week && !p.releases.some(r => r.week === week)).reduce((t, p) => t + p.weekly, 0);
