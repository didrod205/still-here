// The shared demo room. The server keeps the pledge, this week's photo, the review and the released money. The model still runs in this browser.
import { model, esc, json, buf, TICK, pct, rm, call, warm, barHTML, shrink, fileProblem, OOPS, meta, working, verdictOf, stepsHTML, mark } from './shared.js';
const API = 'https://still-here-room.gdode2080.workers.dev', main = document.querySelector('#main'), $ = (q, e = document) => e.querySelector(q), FEE = 1.25;
let A = [], by = {}, N, bank, id = '', role = '', R = null, busy = false, last = null, agreed = false, pickRm = 10, lost = false, seen = Date.now(), timer, lead;
const ROLES = { donor: 'Donor', carer: 'Carer', review: 'Reviewer' };

/* server */
async function api(body) { // text/plain keeps it a simple request, one call instead of two
  let r, d; try { r = await fetch(body.get ? API + body.get : API + '/api', body.get ? { cache: 'no-store' } : { method: 'POST', body: JSON.stringify(body) }); d = body.raw ? r : await r.json(); } catch (e) { throw { code: 'network' }; }
  if (!r.ok) throw { code: d.error || 'server', message: d.message }; return d;
}
const send = (op, o = {}) => api({ op, room: id, ...o });
const alone = (code, a) => { location.href = `./?alone=${encodeURIComponent(code)}#/donor/${a || lead}`; };
function failed(e) {
  if (e.code === 'no_room' || e.code === 'expired') { R = null; id = ''; clearTimeout(timer); main.innerHTML = `<h1 class="page">This room is closed.</h1><p class="intro">${e.code === 'expired' ? 'Rooms are deleted after 24 hours.' : 'The link is wrong, or somebody deleted the room.'}</p><p class="acts"><a class="btn main" href="room.html">Open a new room</a> <a class="btn" href="./">Use the one-browser version</a></p>`; nav(); return; }
  if (e.code === 'network' || e.code === 'server' || e.code === 'day_full' || e.code === 'ip_limit') { lost = e.code; paint(); return; }
  toast(e.message || 'That did not work.'); poll(0);
}
async function poll(wait = 3000) {
  clearTimeout(timer); timer = setTimeout(async () => {
    if (!id) return; if (document.hidden) return; if (Date.now() - seen > 15 * 60e3) { lost = 'idle'; paint(); return; }
    const at = id; try { const d = await api({ get: '/r/' + id }); if (at !== id) return; const back = lost; lost = false; if (!R || back || d.rev !== R.rev || d.week !== R.week) { R = d; await fetchPhotos(); if (!busy) paint(); } else R.now = d.now; poll(); } catch (e) { if (at !== id) return; failed(e); if (id && e.code === 'network') poll(10000); }
  }, wait);
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && id) poll(0); });
['pointerdown', 'keydown'].forEach(n => addEventListener(n, () => { seen = Date.now(); }));

/* photos and their numbers */
const got = {}, b64 = u => { let s = ''; for (const v of u) s += String.fromCharCode(v); return btoa(s); }, un64 = (s, T) => new T(Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer);
const sampleURL = s => s === 'bowl' ? 'samples/bowl.jpg' : 'photos/' + s.replace('crop:', ''), src = p => p.sample ? sampleURL(p.sample) : got[p.id]?.url || '';
function known(f) { const i = by[f.slice(0, 4)].ix * 4 + +f[5], raw = bank.raw.subarray(i * 768, i * 768 + 768); let n = 0; for (const v of raw) n += v * v; n = Math.sqrt(n); return { raw: Array.from(raw, v => v / n), proj: Array.from(bank.proj.subarray(i * 32, i * 32 + 32)), bank: Array.from({ length: 37 }, (_, k) => Array.from(bank.hash.subarray((i * 37 + k) * 8, (i * 37 + k) * 8 + 8))) }; }
const pack = r => ({ proj: r.proj.map(v => +v.toFixed(5)), raw: b64(new Uint8Array(Int8Array.from(r.raw, v => Math.max(-127, Math.min(127, Math.round(v * 400)))).buffer)), bank: b64(Uint8Array.from(r.bank.flat())) });
function unpack(v) { if (!v?.raw) return null; const raw = un64(v.raw, Int8Array), h = un64(v.bank, Uint8Array); let n = 0; for (const x of raw) n += x * x; n = Math.sqrt(n); return { raw: Array.from(raw, x => x / n), proj: v.proj, bank: Array.from({ length: 37 }, (_, k) => Array.from(h.subarray(k * 8, k * 8 + 8))) }; }
async function fetchPhotos() {
  await Promise.all(R.photos.filter(p => !p.sample && p.state !== 'old' && !got[p.id]).map(async p => { try { const [a, b] = await Promise.all([api({ get: `/p/${id}/${p.id}`, raw: true }), api({ get: `/v/${id}/${p.id}` })]); got[p.id] = { url: URL.createObjectURL(await a.blob()), vec: unpack(b) }; } catch (e) { /* shown as an empty frame, tried again at the next change */ } }));
}
const vecOf = p => p.sample ? (p.sample === 'bowl' ? null : known(p.sample.replace('crop:', ''))) : got[p.id]?.vec;
const animal = () => by[R.animal], ofWeek = k => k < 4 ? { sample: animal().photos[k - 1], state: 'ok', week: k } : [...R.photos].reverse().find(p => p.week === k && (p.state === 'ok' || p.state === 'wait'));
const okPhotos = () => [1, 2, 3].map(ofWeek).concat(R.photos.filter(p => p.state === 'ok')), template = () => { const c = okPhotos().filter(vecOf); return c.length <= 3 ? c : [c[0], ...c.slice(-2)]; };
const isSkip = k => R.skips.some(s => s.week === k), sum = l => l.reduce((t, x) => t + x.rm, 0), paid = () => R.pledges.reduce((t, p) => t + p.paid, 0), out = () => sum(R.releases);
const open = () => R.pledges.filter(p => p.start <= R.week && !R.releases.some(r => r.pledge === p.id && r.week === R.week) && p.paid - sum(R.releases.filter(r => r.pledge === p.id)) >= p.rm).reduce((t, p) => t + p.rm, 0);
const hours = d => Math.max(0, Math.ceil((d - R.now) / 3600e3)), HOW = { photo: 'photo confirmed', person: 'confirmed by a person', early: 'sent after 48 hours without an answer', skip: 'no photo, skip used' };

/* screens */
function nav() { $('#nav').innerHTML = id ? Object.entries(ROLES).map(([k, t]) => `<a href="#${id}/${k}" ${k === role ? 'aria-current="page"' : ''}>${t}${k === 'review' && R ? `<i>${R.photos.filter(p => p.state === 'wait').length || ''}</i>` : ''}</a>`).join('') : '<a href="./">One-browser version</a>'; }
function start() {
  main.innerHTML = `<h1 class="page">One room, two devices</h1>
  <p class="intro">Open a room, send the carer's link to a phone or a second window, and both see the same pledge, photo, review and released money. Payments are simulated.</p>
  <section class="split"><div><h2>Who is it about?</h2><div class="pick" style="margin-top:14px">${A.slice(0, 16).map((x, i) => `<a href="#" data-act="who" data-id="${x.id}" ${x.id === lead ? 'aria-current="true"' : ''}><img src="photos/${x.photos[0]}" alt="" draggable="false"><b>${esc(x.name)}${x.id === lead ? ' (chosen)' : ''}</b><span>${meta(x)}</span></a>`).join('')}</div></div>
  <aside class="panel"><h2>${esc(by[lead].name)}'s room</h2><button class="btn main wide" data-act="create" style="margin-top:14px">Open a shared demo room</button>
  <h3 class="sm">Before you add your own photo there</h3><p>In a shared room your photo leaves this device. A copy reduced to 640 pixels, without location data, and the model's numbers for it go to our server. Everyone who has the link can see it and can play any role.</p><p>The room and its photos close after 24 hours, and you can delete them earlier. The database keeps a recovery history without photos for up to 30 days.</p><p>Our sample pictures are sent as a number only. To test with photos that stay on your device, use the <a href="./#/test">Judge test</a>.</p></aside></section>`;
}
function strip() { const o = []; for (let k = Math.max(1, R.week - 3); k <= R.week; k++) { const p = ofWeek(k), s = isSkip(k), st = !p ? 'none' : p.state === 'ok' ? 'ok' : 'wait', t = s ? 'Skipped, bowl sent anyway' : !p ? (k === R.week ? 'Waiting for a photo' : 'No photo') : p.state === 'ok' ? 'Confirmed' : p.early ? 'Bowl sent, still being checked' : 'A person is looking'; o.push(`<li class="cell ${st}${k === R.week ? ' now' : ''}"><span class="ph">${p && src(p) ? `<img src="${src(p)}" alt="${esc(animal().name)}, week ${k}" draggable="false">` : ''}</span><span class="wk">${k === R.week ? 'This week' : 'Week ' + k}</span><span class="st">${st === 'ok' || s ? TICK : ''}${t}</span></li>`); } return `<ol class="strip big">${o.join('')}</ol>`; }
const ledger = () => `<dl class="ledger"><div><dt>Pledged</dt><dd>${rm(paid())}</dd></div><div><dt>Released for food</dt><dd class="go">${rm(out())}</dd></div><div><dt>Waiting</dt><dd>${rm(paid() - out())}</dd></div></dl>`;
const log = () => R.releases.length ? `<ul class="log">${[...R.releases].reverse().map(r => `<li><span>${TICK}Week ${r.week}: ${rm(r.rm)}, ${HOW[r.how]}</span></li>`).join('')}</ul>` : '';
const PANEL = {
  donor() { const w = ofWeek(R.week), n = esc(animal().name); return `<h2>Donor</h2>${R.pledges.length ? `<p>${R.pledges.map(p => `Pledge ${p.id}: ${rm(p.rm)} a week, four weeks paid (simulated), from week ${p.start}.`).join('<br>')}</p>${log() || `<p class="quiet">Nothing released yet. ${w ? 'A person is looking at this week\'s photo.' : 'This week\'s photo has not arrived. Send it from the carer\'s side.'}</p>`}` : ''}
    ${R.pledges.length < 5 ? `${R.pledges.length ? '<details><summary>Add another pledge</summary>' : ''}<fieldset style="margin-top:12px"><legend>How much each week?</legend><div class="seg">${[5, 10, 20].map(v => `<label><input type="radio" name="rm" value="${v}" ${v === pickRm ? 'checked' : ''}><span>RM ${v}</span></label>`).join('')}</div></fieldset><button class="btn main wide" data-act="pledge">Pay ${rm(pickRm * 4 + FEE)}</button><p class="sim">Simulated payment. No money moves.</p><p class="quiet">Four weeks for ${n} at once, ${rm(FEE)} bank fee included. Each week's share is released by a confirmed photo.</p>${R.pledges.length ? '</details>' : ''}` : ''}`; },
  carer() {
    const a = animal(), n = esc(a.name), w = ofWeek(R.week); if (last && last.week === R.week) return result();
    if (isSkip(R.week)) return `<h2>Carer</h2><h3>${TICK}Skipped this week</h3><p>The bowl went out without a photo.</p>`;
    if (w?.state === 'ok') return `<h2>Carer</h2><h3>${TICK}Done for this week</h3><p>${n}'s photo is confirmed and the bowl is released.</p>`;
    if (w?.early) return `<h2>Carer</h2><h3>The bowl went out, the check goes on</h3><p>Nobody answered within 48 hours, so this week was released first.</p>`;
    const can = !R.skips.some(s => s.week > R.week - 4), diff = R.photos.some(p => p.week === R.week && p.state === 'diff');
    return `<h2>Carer</h2>${w ? `<h3>A person is looking at this photo</h3><p>${w.due ? `If nobody answers in ${hours(w.due)} hours, the bowl goes out first.` : 'You can send another one.'}</p>` : diff ? `<p>A person thought the last photo shows another animal. Please send a new one.</p>` : `<p>Send this week's photo of ${n}. ${open() ? rm(open()) + ' is waiting.' : ''}</p>`}
    <label class="agree"><input type="checkbox" id="agree" ${agreed ? 'checked' : ''}><span>My photo will leave this device. A reduced copy goes to the server, everyone with the link sees it, and it is deleted after 24 hours.</span></label>
    <label class="drop ${agreed ? '' : 'gone'}"><input type="file" accept="image/*,.heic,.heif" data-file="1" ${agreed ? '' : 'disabled'}><b>Add ${n}'s photo</b><span>${agreed ? 'Choose or take a photo. The animal should be near the middle.' : 'Tick the line above first.'}</span></label><div id="model">${barHTML()}</div>
    <h3 class="sm">Or send one of ours (only its number is sent)</h3><div class="samples">${samples().map(([k, t, u]) => `<button data-act="sample" data-k="${k}"><img src="${u}" alt="" draggable="false"><span>${t}</span></button>`).join('')}</div>
    ${can ? `<p class="skip-week"><button class="link" data-act="skip">No photo this week</button><span class="quiet">For a sick animal or a week without a camera. The bowl still goes out. Once in four weeks.</span></p>` : ''}`;
  },
  review() {
    const q = R.photos.filter(p => p.state === 'wait'), n = esc(animal().name), WHY = { unsure: 'The checker was not sure.', repeat: 'The checker found this photo in an earlier week.', nopet: 'The checker found no dog or cat.' };
    return `<h2>Reviewer</h2>${q.length ? q.map(p => `<article><h3 style="margin-top:12px">Is this ${n}?</h3><p>Week ${p.week}. ${p.second ? 'A first person could not tell.' : WHY[p.why]} ${p.early ? 'Nobody answered in 48 hours, so this week was released.' : p.due ? `The money goes out first in ${hours(p.due)} hours if nobody answers.` : 'The money waits.'}</p>${src(p) ? `<img class="shot" src="${src(p)}" alt="Photo to compare" draggable="false">` : ''}<p class="quiet">Compare it with ${n}'s confirmed photos on this page.</p><div class="acts"><button class="btn main" data-act="rv" data-v="same" data-id="${p.id}">Same animal</button><button class="btn" data-act="rv" data-v="diff" data-id="${p.id}">Different animal</button><button class="btn" data-act="rv" data-v="dunno" data-id="${p.id}">I can't tell</button></div></article>`).join('') : `<p>Nothing to look at. Photos come here when the checker is not sure.</p>${log()}`}`;
  }
};
const samples = () => { const a = animal(), t = by[a.twin]; return [['same', `Another photo of ${esc(a.name)}`, 'photos/' + a.photos[3]], ['twin', `Look-alike: ${esc(t.name)}`, 'photos/' + t.photos[3]], ['repeat', 'An old photo, cropped', 'photos/' + a.photos[1]], ['nopet', 'A bowl, no animal', 'samples/bowl.jpg']]; };
function result() { const v = last.v, n = esc(animal().name), T = { ok: `${TICK}Confirmed. ${last.rm ? rm(last.rm) + ' is released.' : 'The bowl is released.'}`, unsure: 'A person will take a second look.', repeat: 'This photo was used before.', nopet: 'No dog or cat found in this photo.' }, now = ofWeek(R.week); return `<h2>Carer</h2><div class="res ${v}"><h3>${v !== 'ok' && now?.state === 'ok' ? `${TICK}A person confirmed it.` : T[v]}</h3><p>${v === 'ok' && last.k === 'twin' ? `A miss. This was ${esc(by[animal().twin].name)}, not ${n}, and the checker let it through. In the test ${pct(N.op.false_pass_look_alike[0])} of look-alikes get through.` : v === 'ok' ? `The donor's window shows the photo now.` : v === 'unsure' ? `The checker was not sure this is ${n}. If nobody answers within 48 hours, the bowl goes out first.` : 'The money waits. A person will also take a look.'}</p><img class="shot" src="${last.thumb}" alt="The photo that was checked">${stepsHTML(last.r, animal().name, last.rep)}${v === 'ok' ? '' : '<p class="acts"><button class="btn" data-act="clear">Back</button></p>'}</div>`; }
function paint() {
  nav(); if (!id) return start(); if (!R) { main.innerHTML = lost ? closed() : '<p class="quiet" style="margin-top:40px">Opening the room.</p>'; return; }
  const a = animal(), others = Object.keys(ROLES).filter(k => k !== role);
  main.innerHTML = `<div class="roomhead"><h1>${esc(a.name)}'s shared room</h1><span class="live ${lost ? 'off' : ''}"><i></i>${lost ? 'Not connected' : 'Live, demo week ' + R.week}</span></div>${lost ? closed() : ''}
  <section class="split"><div>${strip()}${ledger()}</div><aside class="panel" id="work">${PANEL[role]()}</aside></section>
  <section><div class="rowhead"><h2>Open it on another device</h2><p>Anyone with the link can see this room and play any role.</p></div><div class="share">${others.map(k => `<a class="btn" href="#${id}/${k}" target="_blank" rel="noopener">New window: ${ROLES[k]}</a>`).join('')}<button class="btn" data-act="copy" data-k="${others[0]}">Copy the ${ROLES[others[0]].toLowerCase()}'s link</button></div></section>
  <section class="demo-tools"><p class="quiet">Demo clock. A real week takes too long to show.</p><p class="acts"><button class="btn small" data-act="hours">Let 48 hours pass</button><button class="btn small" data-act="week" ${R.week >= 12 ? 'disabled' : ''}>Go to next week</button><button class="btn small" data-act="remove">Delete this room now</button></p><p class="quiet">Closes ${new Date(R.expires).toLocaleString('en', { weekday: 'short', hour: '2-digit', minute: '2-digit' })}. ${R.photosLeft} photos left in this room. The match is computed in the carer's browser and this server does not repeat it, so a tampered browser could lie. The server only guards the money rules.</p></section>`;
  if (role === 'carer') warm();
}
const closed = () => `<div class="note"><h2>${{ idle: 'Paused after 15 quiet minutes.', day_full: 'The shared rooms have reached their limit for today.', ip_limit: 'Your connection has reached its limit for today.' }[lost] || 'The shared server does not answer.'}</h2><p>${lost === 'idle' ? '' : lost === 'network' || lost === 'server' ? 'Trying again. What you see may be old. ' : ''}<a href="./#/donor/${R?.animal || lead}">The one-browser version</a> works without the server.</p><p class="acts"><button class="btn small" data-act="retry">Connect again</button></p></div>`;

/* checking and sending */
async function check(blob, file, k) {
  if (busy) return; const bad = file && fileProblem(file); if (bad) return toast(bad); busy = true; const a = animal(), el = $('#work'), thumb = URL.createObjectURL(blob), week = R.week, wait = open();
  working(thumb, el, a.name); let mini; try { mini = file ? await small(blob) : null; } catch (e) { busy = false; toast(OOPS.decode(file)); return paint(); }
  const skip = k === 'twin' ? by[a.twin].photos[3] : '', seenP = []; for (const x of A) for (const f of x.photos.slice(0, 3)) if (f !== skip) seenP.push({ key: f, ...known(f) }); for (const p of R.photos) if (p.week !== week && p.state === 'ok' && vecOf(p)) seenP.push({ key: p.id, ...vecOf(p) });
  const r = await call('check', { blob, enrolled: template().map(p => vecOf(p).proj), seen: seenP }, s => mark(el, s)); if (r.error) { busy = false; toast(OOPS[r.error]?.(file) || OOPS.load()); return paint(); }
  const v = verdictOf(r), sample = file ? undefined : k === 'nopet' ? 'bowl' : k === 'repeat' ? 'crop:' + a.photos[1] : k === 'twin' ? by[a.twin].photos[3] : a.photos[3];
  try { const d = await send('photo', { week, verdict: v, score: +r.score.toFixed(4), ...(file ? { jpeg: b64(new Uint8Array(await mini.arrayBuffer())), vec: pack(r) } : { sample }) }); if (file) got[d.photo] = { url: URL.createObjectURL(mini), vec: unpack(pack(r)) }; R = d; last = { week, v, k, rm: wait, thumb, r: { ...r, raw: 0, proj: 0, bank: 0 }, rep: r.repeat ? 'Already used in an earlier week' : '' }; lost = false; busy = false; paint(); if (innerWidth < 1000) $('#work')?.scrollIntoView({ block: 'start' }); } catch (e) { busy = false; paint(); failed(e); }
}
async function small(b) { let m = await shrink(b); for (const q of [.7, .55, .4]) { if (m.size <= 195e3) break; const i = await createImageBitmap(m), c = document.createElement('canvas'); c.width = i.width; c.height = i.height; c.getContext('2d').drawImage(i, 0, 0); m = await new Promise(r => c.toBlob(r, 'image/jpeg', q)); } return m; }
async function sampleBlob(k) {
  const a = animal(), get = u => fetch(u).then(r => r.blob()); if (k === 'same') return get('photos/' + a.photos[3]); if (k === 'twin') return get('photos/' + by[a.twin].photos[3]); if (k === 'nopet') return get('samples/bowl.jpg');
  const b = await createImageBitmap(await get('photos/' + a.photos[1])), c = document.createElement('canvas'); c.width = b.width * .9; c.height = b.height * .9; c.getContext('2d').drawImage(b, -b.width * .06, -b.height * .05); return new Promise(r => c.toBlob(r, 'image/jpeg', .7));
}
let tt; const toast = t => { const e = $('#toast'); e.textContent = t; e.className = 'on'; clearTimeout(tt); tt = setTimeout(() => e.className = '', 6000); };
const act = async (op, o, msg) => { if (busy) return; try { const before = out(); R = await send(op, o); await fetchPhotos(); lost = false; if (op !== 'pledge') last = null; paint(); const n = out() - before; toast(msg(n)); } catch (e) { failed(e); } };
document.addEventListener('click', async ev => {
  const b = ev.target.closest('[data-act]'); if (!b) return; const { act: k, v } = b.dataset; if (b.tagName === 'A') ev.preventDefault();
  if (k === 'who') { lead = b.dataset.id; start(); }
  if (k === 'create') { b.disabled = true; b.textContent = 'Opening the room'; try { const d = await api({ op: 'create', animal: lead }); id = d.room; R = d; location.hash = `${d.room}/donor`; } catch (e) { alone(e.code); } }
  if (k === 'pledge') act('pledge', { rm: pickRm }, () => `Simulated payment done. ${rm(pickRm * 4)} is set aside for ${animal().name}.`);
  if (k === 'skip') act('skip', { week: R.week }, n => n ? `${rm(n)} is released without a photo.` : 'Skipped this week.');
  if (k === 'rv') act('review', { photo: b.dataset.id, answer: v }, n => v === 'same' ? (n ? `${rm(n)} is released.` : 'Confirmed.') : v === 'diff' ? 'The carer is asked for another photo.' : 'Passed to a second person.');
  if (k === 'hours') act('clock', { to: '48h' }, n => n ? `48 hours passed. ${rm(n)} went out before a person answered.` : '48 hours passed. Nothing new was released.');
  if (k === 'week') act('clock', { to: 'week', week: R.week }, () => `Now it is demo week ${R.week}.`);
  if (k === 'remove') { if (!confirm('Delete this room and its photos for everyone?')) return; try { await send('remove'); failed({ code: 'no_room' }); toast('The room is deleted.'); } catch (e) { failed(e); } }
  if (k === 'copy') { const u = location.href.split('#')[0] + `#${id}/${b.dataset.k}`; try { await navigator.clipboard.writeText(u); toast('Link copied.'); } catch (e) { prompt('Copy this link', u); } }
  if (k === 'sample') { if (!busy) check(await sampleBlob(b.dataset.k), null, b.dataset.k); }
  if (k === 'clear') { last = null; paint(); }
  if (k === 'retry') { if (id) { seen = Date.now(); poll(0); } if (model.s === 'fail') warm(); }
});
document.addEventListener('change', ev => { const t = ev.target; if (t.name === 'rm') { pickRm = +t.value; $('[data-act=pledge]').textContent = `Pay ${rm(pickRm * 4 + FEE)}`; } if (t.id === 'agree') { agreed = t.checked; paint(); } if (t.dataset.file && t.files[0]) { const f = t.files[0]; t.value = ''; check(f, f); } });
function route() { const [r, k] = location.hash.slice(1).split('/'); const ok = /^[\w-]{22}$/.test(r); if (!ok) { if (location.hash && r) return failed({ code: 'no_room' }); id = ''; R = null; return paint(); } if (r !== id) { R = null; last = null; } id = r; role = ROLES[k] ? k : 'donor'; paint(); poll(R ? 3000 : 0); }
addEventListener('hashchange', route);
(async () => {
  try { const [g, n, p, r, h] = await Promise.all([json('data/animals.json'), json('data/numbers.json'), buf('data/proj.bin'), buf('data/raw.bin'), buf('data/hash.bin')]); A = g.animals; A.forEach((a, i) => { a.ix = i; by[a.id] = a; }); lead = A[0].id; N = n; bank = { proj: new Float32Array(p), raw: new Int8Array(r), hash: new Uint8Array(h) }; route(); } catch (e) { main.innerHTML = '<h1 class="page">The room could not load.</h1><p>Please check the connection and reload the page.</p>'; console.error(e); }
})();
