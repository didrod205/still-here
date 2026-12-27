// The demo's whole memory is one record in this browser (IndexedDB). The shared room (room.html, server/) keeps a smaller version of it on a server
const DB = 'still-here', open = () => new Promise((ok, no) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const tx = async (mode, fn) => { const d = await open(); return new Promise((ok, no) => { const t = d.transaction('kv', mode), q = fn(t.objectStore('kv')); t.oncomplete = () => { d.close(); ok(q.result); }; t.onerror = t.onabort = () => { d.close(); no(t.error); }; }); };
export const VERSION = 4, HOLD = 48, PERIOD = 4, FEE = 1.25;
export let state = null, persistent = true;
export async function boot(animals) {
  try { state = await tx('readonly', s => s.get('state')); } catch (e) { persistent = false; }
  if (!state || state.v !== VERSION) { state = fresh(animals); await save(); } else if (sweep()) await save();
  return state;
}
export async function save() { try { await tx('readwrite', s => s.put(state, 'state')); } catch (e) { persistent = false; } }
export async function reset(animals) { state = fresh(animals); await save(); return state; }

// The made-up starting point: week 4, three weeks behind every animal. Which week 4 photos passed was decided by the model at build time.
function fresh(animals) {
  const s = { v: VERSION, week: 4, animals: {}, photos: {}, queue: [], clock: 0, pledges: [], judge: { mode: null, name: '', photos: [], tests: [] }, seq: 1 };
  animals.forEach((a, i) => {
    const w = {}; [1, 2, 3].forEach(k => w[k] = { photo: a.photos[k - 1], ok: true });
    const arrived = !a.passes || i % 2 === 0;
    if (arrived) { w[4] = { photo: a.photos[3], ok: a.passes, score: a.score }; if (!a.passes) s.queue.push({ id: 'q' + s.seq++, animal: a.id, week: 4, photo: a.photos[3], score: a.score, why: 'unsure', due: Date.now() + HOLD * 3600e3 }); }
    s.animals[a.id] = { weeks: w, adopted: false, early: [], skips: [] };
    s.pledges.push({ id: 'd' + i, who: 'demo', animal: a.id, weekly: 10, start: 1, paid: 40, releases: [1, 2, 3, ...(arrived && a.passes ? [4] : [])].map(k => ({ week: k, animal: a.id, rm: 10 })), moves: [] });
  });
  return s;
}
export const released = p => p.releases.reduce((t, r) => t + r.rm, 0), balance = p => p.paid - released(p);
export const now = () => Date.now() + state.clock * 3600e3, hoursLeft = due => Math.max(0, Math.ceil((due - now()) / 3600e3));
// A new photo of a pet waits at most 48 hours for a person. A copy or a photo without a pet has no deadline. A second try keeps the earlier deadline.
export const dueFor = (why, old) => why === 'unsure' || why === 'donor' ? Math.min(now() + HOLD * 3600e3, old || Infinity) : null;
export const skipped = (id, week) => state.animals[id].skips.includes(week), done = (id, week) => !!state.animals[id].weeks[week] || skipped(id, week);
export const canSkip = id => !state.animals[id].weeks[state.week]?.ok && !state.animals[id].early.includes(state.week) && !state.animals[id].skips.some(w => w > state.week - 4);
export function skip(id) { if (!canSkip(id)) return 0; const w = state.week; state.queue = state.queue.filter(q => !(q.animal === id && q.week === w)); delete state.animals[id].weeks[w]; state.animals[id].skips.push(w); return release(id, w, 'skip'); }
// overdue photos: release first, keep the question open. Not twice in a row without a confirmed photo in between.
export function sweep() {
  let n = 0; for (const q of [...state.queue].sort((a, b) => a.week - b.week)) { const a = state.animals[q.animal]; if (!q.due || q.due > now() || a.early.includes(q.week)) continue; const ok = Math.max(0, ...Object.keys(a.weeks).filter(k => a.weeks[k].ok).map(Number)); if (a.early.some(w => w > ok)) continue; a.early.push(q.week); n += release(q.animal, q.week, 'early'); }
  return n;
}
export function pass(hours) { state.clock += hours; return sweep(); }
export function release(animal, week, how = 'ok') { let n = 0; for (const p of state.pledges) if (p.animal === animal && p.start <= week && balance(p) >= p.weekly && !p.releases.some(r => r.week === week)) { p.releases.push({ week, animal, rm: p.weekly, how }); n += p.weekly; } return n; }
const settled = id => !!state.animals[id].weeks[state.week]?.ok || skipped(id, state.week) || state.animals[id].early.includes(state.week);
export function pledge(animal, weekly) { const paid = settled(animal), p = { id: 'p' + state.seq++, who: 'you', animal, weekly, start: paid ? state.week + 1 : state.week, paid: weekly * PERIOD, charges: [{ week: state.week, rm: weekly * PERIOD }], releases: [], moves: [] }; state.pledges.unshift(p); return p; }
// every week that is still open stays covered by money already paid, so unconfirmed weeks wait and are never lost
const openWeeks = p => { let n = 0; for (let w = p.start; w <= state.week; w++) if (!p.releases.some(r => r.week === w)) n++; return n; };
export function nextWeek() { state.week++; state.clock += 168; sweep(); for (const p of state.pledges) if (balance(p) < p.weekly * openWeeks(p)) { p.paid += p.weekly * PERIOD; (p.charges ||= []).push({ week: state.week, rm: p.weekly * PERIOD }); } }
export function move(p, to) { p.moves.push({ from: p.animal, to, week: state.week }); p.animal = to; p.start = settled(to) ? state.week + 1 : state.week; }
export const waiting = (animal, week) => state.pledges.filter(p => p.animal === animal && p.start <= week && !p.releases.some(r => r.week === week)).reduce((t, p) => t + p.weekly, 0);
