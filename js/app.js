import * as S from './store.js?v=10';
import { quad, model, esc, json, buf, TICK, pct, rm, age, call, warm, bar, barHTML, shrink, fileProblem, OOPS, net, meta, wordFor, STEPS, working, verdictOf, stepsHTML, mark } from './shared.js?v=10';
const $ = (q, e = document) => e.querySelector(q), main = $('#main');
let A = [], by = {}, N, bank, sel = { donor: null, carer: null, rm: 5 }, busy = null, last = null;

/* photos: file names point to the demo set, keys starting with u to photos added in this browser */
const urls = {}, src = p => p[0] === 'u' ? (urls[p] ||= URL.createObjectURL(S.state.photos[p].blob)) : 'photos/' + p;
const fileIx = p => { const a = by[p.slice(0, 4)]; return a.ix * 4 + +p[5]; };
function vec(p) {
  if (p[0] === 'u') return S.state.photos[p];
  const i = fileIx(p), raw = bank.raw.subarray(i * 768, i * 768 + 768); let n = 0; for (const v of raw) n += v * v; n = Math.sqrt(n);
  return { raw: Array.from(raw, v => v / n), proj: Array.from(bank.proj.subarray(i * 32, i * 32 + 32)), bank: Array.from({ length: 37 }, (_, k) => Array.from(bank.hash.subarray((i * 37 + k) * 8, (i * 37 + k) * 8 + 8))) };
}
const confirmed = id => Object.entries(S.state.animals[id].weeks).filter(([, w]) => w.ok).map(([k, w]) => ({ week: +k, photo: w.photo }));
// first photo as a fixed anchor plus the two latest confirmed ones: three photos, the setting that was tested
const template = id => { const c = confirmed(id); return c.length <= 3 ? c : [c[0], ...c.slice(-2)]; };

/* worker */

/* shared pieces */
const cell = (id, k, big) => { const w = S.state.animals[id].weeks[k], sk = S.skipped(id, k), early = S.state.animals[id].early.includes(k), st = !w ? 'none' : w.ok ? 'ok' : 'wait', t = sk ? 'Skipped, bowl sent anyway' : !w ? (k === S.state.week ? 'Waiting for a photo' : 'No photo') : w.ok ? 'Confirmed' : early ? 'Bowl sent, still being checked' : 'A person is looking'; return `<li class="cell ${st}${k === S.state.week ? ' now' : ''}"><span class="ph">${w ? `<img src="${src(w.photo)}" alt="${esc(by[id].name)}, week ${k}" loading="lazy" draggable="false">` : ''}</span><span class="wk">${k === S.state.week ? 'This week' : 'Week ' + k}</span>${big || k === S.state.week ? `<span class="st">${st === 'ok' ? TICK : ''}${t}</span>` : ''}</li>`; };
const strip = (id, n = 4, big) => { const o = []; for (let k = Math.max(1, S.state.week - n + 1); k <= S.state.week; k++) o.push(cell(id, k, big)); return `<ol class="strip${big ? ' big' : ''}">${o.join('')}</ol>`; };

/* four large photos of one animal. Weeks from before your own pledge are faded */
function frames(id, start) {
  const o = []; for (let k = Math.max(1, S.state.week - 3); k <= S.state.week; k++) { const w = S.state.animals[id].weeks[k], now = k === S.state.week, st = !w ? 'none' : w.ok ? 'ok' : 'wait', old = start && k < start; o.push({ src: w && src(w.photo), alt: `${by[id].name}, week ${k}`, cls: st + (now ? ' now' : '') + (old ? ' before' : ''), tag: now ? 'This week' : 'Week ' + k, ok: now && w?.ok, empty: w ? '' : S.skipped(id, k) ? 'Skipped' : now ? 'No photo yet' : 'No photo' }); }
  return quad(o);
}

/* home */
function home() {
  const w = S.state.week, list = A.filter(a => !S.state.animals[a.id].adopted), arrived = list.filter(a => S.state.animals[a.id].weeks[w]).length, L = list[0], lw = S.state.animals[L.id].weeks[w];
  main.innerHTML = `<section class="hero"><div class="lead"><h1>Feed one rescue animal. See it every week.</h1>
  <p>You pledge RM 5 to 20 a week for food. The carer sends a new photo each week. A model checks that it is the same animal, then that week's money goes out.</p>
  <p class="acts"><a class="btn main" href="#/test">Test it with your own pet</a> <a class="btn" href="room.html">Open a shared room</a></p></div>
  <a class="heroshot" href="#/donor/${L.id}">${frames(L.id)}<p><b>${esc(L.name)}, week ${w}.</b> ${lw?.ok ? `Same ${L.species}, new photo: the food money went out.` : lw ? 'A person is looking at the new photo.' : 'The new photo is still expected.'}</p></a></section>
  <section><div class="rowhead"><h2>Week ${w}</h2><p>${arrived} of ${list.length} photos are in. The money for the others waits.</p></div>
  ${L === A[0] ? `<p class="intro">${esc(L.name)}'s four photos were taken in four places, the hard case for the checker. <a href="#/how">How often it is right</a></p>` : ''}
  <div class="register">${list.slice(1).map(a => `<a class="reg" href="#/donor/${a.id}"><h3>${esc(a.name)}</h3><p>${meta(a)}</p>${strip(a.id)}</a>`).join('')}</div></section>`;
}

/* donor */
function donor(id) {
  const st = S.state, mine = st.pledges.filter(p => p.who === 'you'); if (id && by[id]) sel.donor = id;
  const free = A.filter(a => !st.animals[a.id].adopted); if (!sel.donor || st.animals[sel.donor].adopted) sel.donor = (mine[0] && !st.animals[mine[0].animal].adopted ? mine[0].animal : free[0].id);
  const a = by[sel.donor], p = mine.find(p => p.animal === a.id), four = sel.rm * S.PERIOD;
  main.innerHTML = `<h1 class="page">${p ? `You feed ${esc(a.name)}` : 'Pledge a weekly bowl'}</h1>
  ${mine.filter(p => st.animals[p.animal].adopted).map(p => `<div class="note"><h2>${esc(by[p.animal].name)} was adopted.</h2><p>${rm(S.balance(p))} of your pledge has not been used. Choose who gets the next bowl below, and it moves with you.</p></div>`).join('')}
  <section class="split"><div><h2>${esc(a.name)}</h2><p class="quiet">${meta(a)}</p>${frames(a.id, p?.start)}${p ? `<p class="money">${p.start > 1 ? 'Faded: before your pledge, which started in week ${p.start}.' : ''}</p>` : ''}</div>
  <aside class="panel">${p ? pledgeHTML(p) : `<fieldset><legend>How much each week?</legend><div class="seg">${[5, 10, 20].map(v => `<label><input type="radio" name="rm" value="${v}" ${v === sel.rm ? 'checked' : ''}><span>RM ${v}</span></label>`).join('')}</div></fieldset>
    <dl class="sum"><div><dt>Paid now, for four weeks</dt><dd>${rm(four)}</dd></div><div><dt>Bank fee (FPX list price)</dt><dd>${rm(S.FEE)}</dd></div><div class="tot"><dt>Total</dt><dd>${rm(four + S.FEE)}</dd></div></dl>
    ${mine.some(p => st.animals[p.animal].adopted) ? `<button class="btn main wide" data-act="move" data-id="${a.id}">Move my pledge to ${esc(a.name)}</button>` : `<button class="btn main wide" data-act="pay" data-id="${a.id}">Pay ${rm(four + S.FEE)}</button><p class="sim">Simulated payment. No money moves and no details are asked.</p>`}
    <p class="quiet">Each week ${rm(sel.rm)} is released after ${esc(a.name)}'s photo is confirmed. If a new photo of a pet is still waiting for a person after 48 hours, that week's bowl goes out first. The carer can also skip one photo in four weeks. In any other week without a confirmed photo it waits. One payment every four weeks keeps the bank fee at ${pct(S.FEE / four, 1)} of the pledge.</p>`}</aside></section>
  <section><div class="rowhead"><h2>${p ? 'Other animals' : 'Or choose another animal'}</h2></div><div class="pick">${free.filter(x => x.id !== a.id).map(x => `<a href="#/donor/${x.id}"><img src="${src(x.photos[0])}" alt="" loading="lazy" draggable="false"><b>${esc(x.name)}</b><span>${meta(x)}</span></a>`).join('')}</div></section>`;
}
function pledgeHTML(p) {
  const w = S.state.week, b = S.balance(p), cur = S.state.animals[p.animal].weeks[w], rel = [...p.releases].reverse();
  const paidW = p.paid / p.weekly, k = p.releases.length;
  return `<h2 class="${k ? 'go' : ''}">${k} of ${paidW} weeks ${k === 1 ? 'has' : 'have'} gone out</h2><p>Your pledge${p.moves.length ? ` for ${esc(by[p.animal].name)}` : ''} ${p.start > w ? 'starts' : 'started'} in week ${p.start}, ${rm(p.weekly)} a week.</p><dl class="sum"><div><dt>Paid for ${paidW} weeks (simulated)</dt><dd>${rm(p.paid)}</dd></div><div><dt>Gone out for food, ${k} week${k === 1 ? '' : 's'}</dt><dd class="go">${rm(S.released(p))}</dd></div><div class="tot"><dt>Waiting for the next ${paidW - k} photos</dt><dd>${rm(b)}</dd></div></dl>
  <ul class="log">${rel.map(r => { const w = S.state.animals[r.animal].weeks[r.week]; return `<li>${w ? `<img src="${src(w.photo)}" alt="" draggable="false">` : ''}<span>${TICK}Week ${r.week}: ${rm(r.rm)} for ${esc(by[r.animal].name)}${{ skip: ', no photo, skip used', early: ', sent after 48 hours without an answer' }[r.how] || ''}</span></li>`; }).join('') || `<li><span>Nothing released yet. ${p.start > w ? 'Your first bowl is next week.' : cur ? 'A person is looking at this week\'s photo.' : 'This week\'s photo has not arrived.'}</span></li>`}${p.moves.map(m => `<li><span>Week ${m.week}: moved from ${esc(by[m.from].name)} to ${esc(by[m.to].name)}</span></li>`).join('')}</ul>
  ${cur?.ok ? `<button class="link" data-act="flag" data-id="${p.animal}">This week's photo does not look like ${esc(by[p.animal].name)}</button>` : `<a class="link" href="#/carer/${p.animal}">See the carer's side and send this week's photo</a>`}`;
}

/* carer */
function carer(id) {
  const st = S.state, list = A.filter(a => !st.animals[a.id].adopted); if (id && by[id]) { if (sel.carer !== id) last = null; sel.carer = id; }
  if (!sel.carer || st.animals[sel.carer].adopted) sel.carer = (list.find(a => !S.done(a.id, st.week)) || list[0]).id;
  const a = by[sel.carer], cur = st.animals[a.id].weeks[st.week], used = confirmed(a.id).some(c => c.photo === a.photos[3]) || cur?.photo === a.photos[3], todo = list.filter(x => !S.done(x.id, st.week)), sk = S.skipped(a.id, st.week);
  main.innerHTML = `<h1 class="page">Send this week's photo</h1>
  <p class="intro">One clear photo of each animal, about as long as it takes to fill the bowl. ${todo.length ? `${todo.length} still to go this week.` : 'Everyone is done this week.'}</p>
  <div class="faces" role="list">${list.map(x => { const w = st.animals[x.id].weeks[st.week]; return `<a role="listitem" href="#/carer/${x.id}" class="${x.id === a.id ? 'on' : ''} ${S.skipped(x.id, st.week) ? 'ok' : w ? (w.ok ? 'ok' : 'wait') : ''}" title="${esc(x.name)}"><img src="${src(x.photos[0])}" alt="${esc(x.name)}" draggable="false"></a>`; }).join('')}</div>
  <section class="split"><div><h2>${esc(a.name)}</h2><p class="quiet">${meta(a)}${cur?.ok ? '' : `, ${rm(S.waiting(a.id, st.week))} waiting for this week`}</p>${strip(a.id, 4, true)}</div>
  <aside class="panel" id="work">${last && last.where === a.id ? resultHTML(last) : cur?.ok ? `<h3>${TICK}Done for this week</h3><p>${esc(a.name)}'s photo is confirmed and the bowl is released.</p><p class="acts"><button class="btn" data-act="next">Go to next week</button></p>` : sk ? `<h3>${TICK}Skipped this week</h3><p>The bowl went out without a photo. The next skip is possible four weeks after this one.</p><p class="acts"><button class="btn" data-act="next">Go to next week</button></p>` : `${cur ? `<h3>${st.animals[a.id].early.includes(st.week) ? 'The bowl went out, the check goes on' : 'A person is looking at this photo'}</h3><p>${st.animals[a.id].early.includes(st.week) ? 'Nobody answered within 48 hours, so this week was released first.' : `You can leave it, or send another one that shows ${esc(a.name)} more clearly. If nobody answers within 48 hours, the bowl goes out first.`}</p>` : ''}${drop('carer', `Add ${esc(a.name)}'s photo`)}<div id="model">${barHTML()}</div>
    <h3 class="sm">No photo at hand? Try one of these</h3>${samples(a, used)}${S.canSkip(a.id) ? `<p class="skip-week"><button class="link" data-act="skip" data-id="${a.id}">No photo this week</button><span class="quiet">For a sick animal or a week without a camera. The bowl still goes out. Once in four weeks.</span></p>` : ''}`}</aside></section>
  <p class="quiet"><button class="link" data-act="adopt" data-id="${a.id}">${esc(a.name)} was adopted</button></p>`;
  warm();
}
const drop = (kind, label, multi) => `<label class="drop"><input type="file" accept="image/*,.heic,.heif" data-file="${kind}" ${multi ? 'multiple' : ''}><b>${label}</b><span>Choose, take or drop a photo. The animal should be near the middle.</span></label>`;
const samples = (a, used) => `<div class="samples">${[['same', `Another photo of ${esc(a.name)}`, used ? null : src(a.photos[3])], ['twin', `Look-alike: ${esc(by[a.twin].name)}`, src(by[a.twin].photos[3])], ['repeat', 'An old photo, cropped', src(a.photos[1])], ['nopet', 'A bowl, no animal', 'samples/bowl.jpg']].map(([k, t, u]) => `<button data-act="sample" data-k="${k}" ${u ? '' : 'disabled'}>${u ? `<img src="${u}" alt="" draggable="false">` : '<i></i>'}<span>${u ? t : 'Already used'}</span></button>`).join('')}</div>`;
async function sampleBlob(k, a) {
  const get = u => fetch(u).then(r => r.blob()); if (k === 'same') return get(src(a.photos[3])); if (k === 'twin') return get(src(by[a.twin].photos[3])); if (k === 'nopet') return get('samples/bowl.jpg');
  const b = await createImageBitmap(await get(src(a.photos[1]))), c = document.createElement('canvas'); c.width = b.width * .9; c.height = b.height * .9; c.getContext('2d').drawImage(b, -b.width * .06, -b.height * .05); return new Promise(r => c.toBlob(r, 'image/jpeg', .7));
}
function resultHTML(l) {
  const v = l.v, n = esc(l.name), share = pct(1 - N.op.true_pass[0]);
  const T = { ok: [`${TICK}Confirmed. ${l.rm ? rm(l.rm) + ' is released.' : 'The bowl is released.'}`, `The supporters of ${n} can see this photo now. Thank you.`], unsure: ['A person will take a second look.', `The checker was not sure this is ${n}. That happens with about ${share} of honest test photos, more often when the place or light changes. ${l.rm ? rm(l.rm) + ' waits' : 'The money waits'}. If nobody answers within 48 hours, it goes out first.`], repeat: ['This photo was used before.', `A fresh photo releases the bowl right away. If this is a mistake, a person will sort it out. ${l.rm ? rm(l.rm) + ' waits' : 'The money waits'}, nothing is lost.`], nopet: ['No dog or cat found in this photo.', `Try one where ${n} is near the middle. A person will also take a look. ${l.rm ? rm(l.rm) + ' waits' : 'The money waits'}, nothing is lost.`] }[v];
  return `<div class="res ${v}"><h3>${T[0]}</h3><p>${v === 'ok' && l.k === 'twin' ? `A miss. This was ${esc(by[by[l.where].twin].name)}, not ${n}, and the checker let it through. In the test ${pct(N.op.false_pass_look_alike[0])} of look-alikes get through. A supporter who sees the photo can ask for a second look.` : T[1]}</p><img class="shot" src="${l.thumb}" alt="The photo that was checked">${stepsHTML(l.r, l.name, l.rep)}<p class="acts">${v === 'ok' ? `<button class="btn main" data-act="another">Next animal</button> <a class="btn" href="#/donor/${l.where}">What the supporter sees</a>` : `<button class="btn main" data-act="clear">Send another photo</button> <a class="btn" href="#/review">Open the reviewer's view</a>`}</p></div>`;
}
async function carerCheck(blob, file, skip, k) {
  const id = sel.carer, a = by[id], el = $('#work'); if (busy) return; const bad = file && fileProblem(file); if (bad) return toast(bad); busy = true;
  const thumb = URL.createObjectURL(blob); working(thumb, el, a.name); let mini; try { mini = await shrink(blob); } catch (e) { busy = null; toast(OOPS.decode(file)); return carer(); }
  const st = S.state, seen = []; for (const x of A) for (const [k, w] of Object.entries(st.animals[x.id].weeks)) if (!(x.id === id && +k === st.week) && w.photo !== skip) seen.push({ key: `${x.id}/${k}`, ...vec(w.photo) });
  const r = await call('check', { blob, enrolled: template(id).map(t => vec(t.photo).proj), seen }, s => mark(el, s)); busy = null;
  if (r.error) { toast(OOPS[r.error]?.(file) || OOPS.load()); return carer(); }
  const v = verdictOf(r), key = 'u' + st.seq++, wait = S.waiting(id, st.week); st.photos[key] = { blob: mini, raw: r.raw, proj: r.proj, bank: r.bank };
  const old = st.queue.find(q => q.animal === id && q.week === st.week); st.queue = st.queue.filter(q => q !== old); st.animals[id].weeks[st.week] = { photo: key, ok: v === 'ok', score: r.score };
  if (v === 'ok') S.release(id, st.week); else st.queue.unshift({ id: 'q' + st.seq++, animal: id, week: st.week, photo: key, score: r.score, why: v, same: r.repeat?.key, due: S.dueFor(v, old?.due) });
  const [ra, rw] = (r.repeat?.key || '/').split('/'); last = { where: id, name: a.name, v, k, r: { ...r, raw: 0, proj: 0, bank: 0 }, rm: wait, thumb, rep: r.repeat ? `Already used for ${esc(by[ra].name)} in week ${rw}` : '' }; await S.save(); paint(); if (innerWidth < 900) $('#work')?.scrollIntoView({ block: 'start' });
}

/* reviewer */
function review() {
  const q = S.state.queue, WHY = { unsure: 'The checker was not sure.', repeat: 'The checker found this photo in an earlier week.', nopet: 'The checker found no dog or cat.', donor: 'A supporter asked for a second look.', second: 'A first person could not tell.' };
  main.innerHTML = `<h1 class="page">A second pair of eyes</h1><p class="intro">${q.length ? `${q.length} photo${q.length > 1 ? 's' : ''} to look at. Honest photos taken in a new place often end up here, so read them kindly. A new photo of a pet waits at most 48 hours. After that the week's bowl goes out first and you can still answer.` : 'Nothing to look at. Every photo that came in was confirmed.'}</p>
  ${q.map(x => { const a = by[x.animal], w = S.waiting(x.animal, x.week); return `<article class="case"><header><h2>Is this ${esc(a.name)}?</h2><p>Week ${x.week}. ${WHY[x.why]} ${S.state.animals[x.animal].early.includes(x.week) ? 'Nobody answered in 48 hours, so this week was released.' : `${rm(w)} is waiting${x.due ? `, released first in ${S.hoursLeft(x.due)} hours if nobody answers` : ''}.`}</p></header><div class="pair"><figure><div class="known">${template(x.animal).filter(t => t.week !== x.week).map(t => `<img src="${src(t.photo)}" alt="${esc(a.name)}, week ${t.week}" draggable="false">`).join('')}</div><figcaption>${esc(a.name)}, confirmed earlier</figcaption></figure><figure><img class="new" src="${src(x.photo)}" alt="New photo" draggable="false"><figcaption>This week's photo</figcaption></figure></div>
  <div class="acts"><button class="btn main" data-act="rv" data-v="same" data-id="${x.id}">Same animal${w ? `, release ${rm(w)}` : ''}</button><button class="btn" data-act="rv" data-v="diff" data-id="${x.id}">Different animal</button><button class="btn" data-act="rv" data-v="dunno" data-id="${x.id}">I can't tell</button></div></article>`; }).join('')}
  <p class="quiet">"Different animal" asks the carer for another photo. "I can't tell" passes it to a second person. Nobody is refused by the machine. After an early release, the next one is only possible once a photo of that animal is confirmed.</p>${q.some(x => x.due) ? '<p class="acts"><button class="btn small" data-act="hours">Demo clock: let 48 hours pass</button></p>' : ''}`;
}
async function decide(id, v) {
  const st = S.state, x = st.queue.find(q => q.id === id); if (!x) return; const a = by[x.animal], W = st.animals[x.animal].weeks; st.queue = st.queue.filter(q => q !== x);
  if (v === 'same') { W[x.week].ok = true; const n = S.release(x.animal, x.week); toast(n ? `Released ${rm(n)} for ${a.name}.` : `Confirmed. This week's bowl for ${a.name} had already gone out.`); }
  else if (v === 'diff') { delete W[x.week]; toast(`${a.name}'s carer is asked for another photo.`); }
  else { x.why = 'second'; st.queue.push(x); toast('Passed to a second person. The money waits.'); }
  if (last?.where === x.animal) last = null; await S.save(); paint();
}

/* judge test */
function test() {
  const J = S.state.judge, own = J.mode === 'own', demo = J.mode === 'demo', a = demo ? by[J.animal] : null, ready = demo || (own && J.photos.length);
  main.innerHTML = `<h1 class="page">Test it on photos it has never seen</h1><p class="intro">Register your own pet with one to three photos, then try another photo of it, a friend's pet, or anything else. No pet nearby? Use one of ours.</p>
  <section class="two"><div class="panel"><h2>1. Who is it?</h2>${!J.mode || (own && !J.photos.length) ? `<label class="field">Name <input id="jn" maxlength="24" placeholder="Your pet" value="${esc(J.name)}"></label>${drop('enrol', 'Add one to three photos of your pet', true)}<p class="or">or use one of ours</p><div class="pick mini">${A.filter(x => ['a081', 'a042', 'a058', 'a093', 'a095', 'a138'].includes(x.id)).map(x => `<button data-act="jdemo" data-id="${x.id}"><img src="${src(x.photos[0])}" alt="" draggable="false"><b>${esc(x.name)}</b></button>`).join('')}</div>` : `<h3>${esc(demo ? a.name : J.name || 'Your pet')}</h3><div class="known">${(demo ? a.photos.slice(0, 3) : J.photos).map(p => `<img src="${src(p)}" alt="Registered photo" draggable="false">`).join('')}</div>${own && J.photos.length < 3 ? drop('enrol', `Add another photo (${3 - J.photos.length} left)`, true) : ''}<p><button class="link" data-act="jreset">Start over with another animal</button></p>`}<div id="model">${barHTML()}</div></div>
  <div class="panel ${ready ? '' : 'off'}"><h2>2. Is this the same one?</h2>${ready ? `${drop('probe', 'Add photos to test', true)}${demo ? `<h3 class="sm">Or try these</h3>${samples(a, false)}` : ''}<div id="work"></div>` : '<p class="quiet">Register an animal first.</p>'}</div></section>
  ${J.tests.length ? `<section><div class="rowhead"><h2>Results</h2><p>${tally(J.tests)}</p></div><div class="tests">${J.tests.map(testHTML).join('')}</div></section>` : ''}
  <section class="plain"><h2>Where your photos go</h2><p>Nowhere. They are read by the model inside this page and kept in this browser until you reset. The page's security policy only lets it talk to its own address, and that address is a static file host that cannot receive uploads. ${J.net0 != null ? `<b id="net">Counting requests.</b>` : 'A request counter appears here after your first photo.'}</p></section>`;
  warm(); if (J.net0 != null) net().then(n => { const e = $('#net'); if (e) e.textContent = `Requests made by this page since you added your own photo, not counting our sample pictures: ${Math.max(0, n - J.net0 - (J.own || 0))}.`; });
}
const tally = t => { const g = t.filter(x => x.good === true).length, b = t.filter(x => x.good === false).length; return g + b ? `You marked ${g} right and ${b} wrong.` : 'Tell it whether each answer was right, to keep count.'; };
const testHTML = t => { const H = { ok: `${TICK}Same animal, new photo`, unsure: 'Not sure, a person would look', repeat: 'Seen before, a person would look', nopet: 'No dog or cat, a person would look' }[t.v]; return `<article class="test ${t.v}"><img src="${src(t.photo)}" alt="Tested photo" draggable="false"><div><h3>${H}</h3><p class="quiet">${t.label ? esc(t.label) + '. ' : ''}${t.v === 'ok' && t.k === 'twin' ? `A miss: the look-alike got through. In the test ${pct(N.op.false_pass_look_alike[0])} of look-alikes do.` : ''}</p>${stepsHTML(t.r, t.name, 'You already used this photo')}<p class="mark">Was that right? <button data-act="good" data-id="${t.id}" data-v="1" aria-pressed="${t.good === true}">Yes</button><button data-act="good" data-id="${t.id}" data-v="0" aria-pressed="${t.good === false}">No</button></p></div></article>`; };
async function keep(blob, r) { const key = 'u' + S.state.seq++; S.state.photos[key] = { blob: await shrink(blob), raw: r.raw, proj: r.proj, bank: r.bank }; return key; }
const markNet = async () => { if (S.state.judge.net0 == null || model.s !== 'ready') { await call('load'); S.state.judge.net0 = await net(); S.state.judge.own = 0; } };
async function enrol(files) {
  if (busy) return; const J = S.state.judge, name = $('#jn')?.value.trim(); if (name) J.name = name; files = [...files].slice(0, 3 - J.photos.length); const drop = $('.two .panel .drop'); busy = true; await markNet();
  for (const f of files) { const bad = fileProblem(f); if (bad) { toast(bad); continue; } if (drop) drop.classList.add('busy'); const r = await call('embed', { blob: f }); if (r.error) { toast(OOPS[r.error]?.(f) || OOPS.load()); continue; } if (r.petP < .5) toast('No dog or cat was found in that photo, so it was not registered.'); else { J.mode = 'own'; J.photos.push(await keep(f, r)); } }
  busy = null; await S.save(); test();
}
async function probe(blob, file, k) {
  const J = S.state.judge, a = J.mode === 'demo' ? by[J.animal] : null, name = a ? a.name : J.name || 'Your pet', el = $('#work'); const bad = file && fileProblem(file); if (bad) return toast(bad); if (busy) return; busy = true;
  if (file) await markNet(); working(URL.createObjectURL(blob), el, name); const reg = a ? a.photos.slice(0, 3) : J.photos, seen = [...reg.map(p => ({ key: p, ...vec(p) })), ...J.tests.filter(t => !k || t.k !== k).map(t => ({ key: t.photo, ...vec(t.photo) }))];
  const r = await call('check', { blob, enrolled: reg.map(p => vec(p).proj), seen }, s => mark(el, s)); busy = null; if (r.error) { toast(OOPS[r.error]?.(file) || OOPS.load()); return test(); }
  const v = verdictOf(r), L = { same: `Another photo of ${name}`, twin: a && `${by[a.twin].name}, the closest look-alike among our animals`, repeat: 'An old photo, cropped and saved again', nopet: 'A bowl of rice, no animal' };
  J.tests.unshift({ id: 't' + S.state.seq++, v, k, name, label: k ? L[k] : '', photo: await keep(blob, r), r: { isPet: r.isPet, repeat: !!r.repeat, same: r.same, score: r.score, threshold: r.threshold, petP: r.petP, species: r.species, near: r.near, ms: r.ms }, good: k ? (v === 'ok') === (k === 'same') : null }); await S.save(); test(); $('.tests')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

/* how it works: every figure is read from data/numbers.json, which the build writes from the result files */
function how() {
  const o = N.op, e = N.eco, s = e.per_1000_supporters, v = e.per_1000_monthly_visitors, q = o.by_scene, src_ = e.sources, c = N.recycled.caught, base = 'DINOv2 class + patches, untouched', of = x => pct(x), ci = x => `${pct(x[0], 1)} (${pct(x[1], 1)} to ${pct(x[2], 1)})`, per = (l, f) => ['low', 'mid', 'high'].map(k => `<td>${f(l[k])}</td>`).join('');
  main.innerHTML = `<h1 class="page">How it works, and where it does not</h1>
  <div class="prose"><p class="intro">Every figure here is read from the result files of the public notebook. ${N.n.toLocaleString('en')} animals from ${N.rescuers.toLocaleString('en')} rescuers the model never trained on.</p>
  <h2>The check</h2><p>The photo passes through three questions. Is there a dog or cat in it? Was it, or a cropped, mirrored or re-saved copy of it, used before? Does it look like this animal's earlier photos? Three yeses release the week. Anything else goes to a person. The model never refuses anyone.</p>
  <h2>When an honest carer is held up</h2><p>A new photo of a pet waits at most 48 hours for a person. After that the week's bowl goes out first and the check goes on. A carer can also skip one photo in four weeks, for a sick animal or a week without a camera, and the bowl still goes out.</p><p>Both can be abused. If nobody ever reviewed, a dishonest carer could get two weeks in four without a confirmed photo: one skip and one early release. A second early release needs a confirmed photo in between, and copies or photos without a pet are never paid early.</p>
  <p>Photos are turned into numbers by DINOv2-small (Meta, Apache 2.0). On top sits a small layer we fitted on photos of the same animals in different surroundings, so that it looks at the animal more than at the room.</p>
  <h2>How often it is right</h2>
  <table><thead><tr><th>At the setting this site uses</th><th>Passes by itself</th></tr></thead><tbody><tr><td>Right animal, new photo</td><td>${ci(o.true_pass)}</td></tr><tr><td>Wrong animal from the same rescuer</td><td>${ci(o.false_pass_same_rescuer)}</td></tr><tr><td>Wrong animal, same species, breed and colour</td><td>${ci(o.false_pass_look_alike)}</td></tr><tr><td>Any other animal of the same species</td><td>${ci(o.false_pass_random)}</td></tr></tbody></table>
  <p class="quiet">Brackets: 95% intervals over whole rescuers. Same setting without our layer: ${of(o.untouched_true_pass)} of right animals pass. With colour alone: ${of(o.histogram_true_pass)}.</p>
  <h2>Weak spot: a new background</h2><p>We split the test by how different the surroundings are from the earlier photos. When the place changes most, only ${of(q['most different scene'].true_pass)} of honest photos pass by themselves. When it barely changes, ${of(q['most similar scene'].true_pass)} do. Real weekly photos may sit closer to the hard end, so expect more work for people than the average suggests.</p>
  <div class="bars">${['most different scene', '2', '3', 'most similar scene'].map(k => [k, q[k]]).map(([k, x]) => `<div><span>${{ 'most different scene': 'Very different place', 2: 'Rather different', 3: 'Rather similar', 'most similar scene': 'Nearly the same place' }[k]}</span><b style="--w:${x.true_pass * 100}%"><i></i></b><em>${of(x.true_pass)}</em></div>`).join('')}</div>
  <p>Cats pass less often (${of(o.by_species.cat)}) than dogs (${of(o.by_species.dog)}). Look-alikes get through ${of(o.false_pass_look_alike[0])} of the time. In this demo we always offer the closest look-alike among the other animals, the hardest one we have, and for ${A.filter(a => a.twin_passes).length} of ${A.length} animals it gets through. ${esc(A[0].name)}, the first animal, was picked by hand among animals that pass. Ranked by how different the backgrounds of the four photos are, it is number ${N.lead.rank} of ${N.lead.passing}. The demo animals were picked for tidy photos without people, and so that a similar share as in the test needs a person (${A.filter(a => !a.passes).length} of ${A.length}).</p>
  <h2>Used and unsuitable photos</h2><p>Old photos were caught ${of(c['crop 10%'])} of the time after a 10% crop, ${of(c['crop 20%'])} after a 20% crop, ${of(c.mirror)} when mirrored and ${of(c['screenshot frame'])} as a screenshot. ${pct(N.recycled.false_alarm_new_photo_same_animal, 1)} of honest new photos were flagged by mistake. ${pct(N.pet.pets_wrongly_refused, 2)} of pets were taken for something else, and ${pct(N.pet.other_animals_accepted, 1)} of other animals passed as a dog or cat.</p>
  <h2>Why this setting</h2><p>${(() => { const [a, b] = e.threshold_choice; return `A stricter setting (${of(a.far)} of wrong animals pass on validation) sends ${Math.round(a.reviews)} of 1,000 photos to a person, this one (${of(b.far)}) sends ${Math.round(b.reviews)}. If 2 in 100 uploads were wrong, the stricter one would let ${a.wrong.toFixed(1)} through and this one ${b.wrong.toFixed(1)}. With 20 seconds per look at the minimum wage and RM 10 a week, the two cost about the same: ${rm(a.review_rm + a.wrong_rm)} and ${rm(b.review_rm + b.wrong_rm)} per 1,000 photos. What decides it is people: ${of(a.honest_waiting)} of honest carers would wait under the stricter one, ${of(b.honest_waiting)} under this one. Supporters also see every photo and can ask for a second look.`; })()}</p>
  <h2>What it brings in and what it costs</h2><h3>${rm(Math.round(v.mid.month_1.net_rm))} in the first month, ${rm(Math.round(v.mid.year.net_rm))} in the first year</h3>
  <p>1,000 new visitors come every month and about ${v.mid.new_supporters_per_month.toFixed(1)} of them start a weekly bowl. They add up faster than they leave, so by month 12 there are ${Math.round(v.mid.month_12.supporters)}.</p>
  <div class="scroll"><table id="ramp"><thead><tr><th>Middle case, RM ${v.mid.weekly_rm} a week</th><th>Supporters</th><th>Raised</th><th>Costs</th><th>For the animals</th></tr></thead><tbody>${[['Month 1', 'month_1'], ['Month 6', 'month_6'], ['Month 12', 'month_12']].map(([t, k]) => { const x = v.mid[k]; return `<tr><td>${t}</td><td>${x.supporters.toFixed(1)}</td><td>${rm(Math.round(x.gross_rm))}</td><td>${rm(Math.round(x.gross_rm) - Math.round(x.net_rm))}</td><td>${rm(Math.round(x.net_rm))}</td></tr>`; }).join('')}<tr><td><b>All twelve months</b></td><td></td><td>${rm(Math.round(v.mid.year.gross_rm))}</td><td>${rm(Math.round(v.mid.year.gross_rm) - Math.round(v.mid.year.net_rm))}</td><td><b>${rm(Math.round(v.mid.year.net_rm))}</b></td></tr></tbody></table></div>
  <p class="quiet">Raised in a month: supporters x RM ${v.mid.weekly_rm} x 52 / 12 weeks. Costs: ${rm(e.sources.fpx_fee.v)} bank fee per supporter every four weeks, ${rm(v.mid.month_1.hosting_rm)} hosting a month, and people looking at photos. ${pct(v.mid.left_after_12_months)} of supporters are gone after a year, as with monthly donors elsewhere.</p>
  <h3>Low, middle and high</h3>
  <div class="scroll"><table><thead><tr><th></th><th>Low</th><th>Middle</th><th>High</th></tr></thead><tbody><tr><td>New supporters</td>${per(v, x => x.new_supporters_per_month.toFixed(1))}</tr><tr><td>Weekly pledge (assumed)</td>${per(v, x => rm(x.weekly_rm))}</tr>
  <tr><td>First month, raised</td>${per(v, x => rm(Math.round(x.month_1.gross_rm)))}</tr><tr><td><b>First month, left for the animals</b></td>${per(v, x => `<b>${rm(Math.round(x.month_1.net_rm))}</b>`)}</tr>
  <tr><td>Twelve months, raised</td>${per(v, x => rm(Math.round(x.year.gross_rm)))}</tr><tr><td>Bank fees</td>${per(v, x => rm(Math.round(x.year.fee_rm)))}</tr><tr><td>Hosting and storage</td>${per(v, x => rm(Math.round(x.year.hosting_rm)))}</tr><tr><td>People looking at photos</td>${per(v, x => rm(Math.round(x.year.review_rm)))}</tr><tr><td><b>Twelve months, left for the animals</b></td>${per(v, x => `<b>${rm(Math.round(x.year.net_rm))}</b>`)}</tr>
  <tr><td>Of the money raised, held for a person first</td>${per(v, x => rm(Math.round(x.year.held_rm)))}</tr></tbody></table></div>
  <p class="quiet">Held money is late, not lost. A doubtful new photo of a pet is paid after 48 hours at the latest. Copies, photos without a pet and a second doubtful photo in a row wait for a person.</p>
  <h3>Once 1,000 people already support</h3><p>This is scale, not a forecast. At the middle rate it takes about ${v.mid.visitors_for_1000_supporters.toLocaleString('en')} visitors to win 1,000 supporters.</p>
  <div class="scroll"><table><thead><tr><th>Per month</th><th>Low</th><th>Middle</th><th>High</th></tr></thead><tbody><tr><td>Raised</td>${per(s, x => rm(Math.round(x.gross_rm)))}</tr><tr><td>Bank fees</td>${per(s, x => rm(Math.round(x.fee_rm)))}</tr><tr><td>Hosting and storage</td>${per(s, x => rm(x.hosting_rm))}</tr><tr><td>Running the model</td>${per(s, () => rm(0))}</tr><tr><td>Photos looked at by a person</td>${per(s, x => Math.round(x.reviews))}</tr><tr><td>Hours of looking, paid at the minimum wage</td>${per(s, x => `${x.review_hours.toFixed(1)} h, ${rm(Math.round(x.review_rm))}`)}</tr><tr><td>Held for a person first</td>${per(s, x => rm(Math.round(x.held_rm)))}</tr><tr><td>Left for the animals</td>${per(s, x => rm(Math.round(x.net_rm)))}</tr></tbody></table></div>
  <p>If every weekly photo were as hard as the hardest quarter of the test, people would look at ${Math.round(e.stress.reviews_per_1000_uploads)} of 1,000 photos, ${e.stress.review_hours_per_1000_supporters.toFixed(1)} hours a month for 1,000 supporters.</p>
  <h3>Checked, with sources (${e.checked})</h3><ul class="srcs">${Object.values(src_).map(x => `<li><b>${Array.isArray(x.v) ? x.v.map(y => of(y)).join(', ') : x.unit.startsWith('share') ? pct(x.v, 2) : x.v}</b> ${esc(x.unit)}. <a href="${x.src}" rel="noopener">Source</a></li>`).join('')}</ul>
  <h3>Assumed, not measured</h3><ul class="srcs">${Object.values(e.assumptions).map(x => `<li>${esc(x[0].toUpperCase() + x.slice(1))}.</li>`).join('')}<li>Bank fees are counted as a cost here, although this demo adds them on top of the pledge.</li></ul>
  <h2>Limits</h2><ul class="srcs"><li>The data has no dates. We could not test a puppy that grows over months.</li><li>After seeing weak results on new backgrounds in a first test run, we added the version that is used here. Settings were chosen on validation data only, but the test set was not completely untouched.</li><li>We know of no proof that weekly photos make people give longer. Published experiments point both ways, so the plan above assumes no lift.</li><li>The middle of the photo counts. With two animals in the frame the checker may look at the wrong one.</li><li>The main demo keeps its memory in your browser. The <a href="room.html">shared room</a> keeps one animal's pledge, photo, review and released money on a small server for 24 hours. It has no accounts, so anyone with the link can play any role.</li><li>The match is computed in the carer's browser. The server guards the money rules but does not run the model again, so a tampered browser could lie. A real service must repeat the check on the server.</li><li>Payments are simulated. The planned route is FPX through a Malaysian payment provider into the rescue's own account.</li><li>Nobody outside this project has tried it yet.</li></ul>
  <h2>Put it on another site</h2><p>One line shows an animal's weekly record and a pledge button on a listing page. <a href="embed-test.html">See it on a test page</a> or <a href="https://github.com/didrod205/still-here/blob/main/docs/INTEGRATE.md">read the short guide</a>.</p>
  <h2>Credits</h2><p>Photos and listing data: PetFinder.my, via the Kaggle competition "PetFinder.my AI Fur Good". Model: DINOv2-small by Meta, Apache 2.0, 8-bit file by Xenova. Runtime: ONNX Runtime Web, MIT. Typeface: Pretendard, SIL OFL 1.1. Photos without pets for training that check: Open Images V5, CC BY 2.0. Rice bowl: <a href="https://www.flickr.com/photos/tamaiyuya/8195992529">Yuya Tamai</a>, CC BY 2.0, resized.</p>
  <p>Idea, code, model training, copy and video were made by Claude (AI agent). Entrant: Kyoungchan Yang.</p></div>`;
}

/* shell */
// room.html sends people here when the shared server is closed or full
function alone() { const why = new URLSearchParams(location.search).get('alone'); if (!why) return; const d = document.createElement('div'); d.className = 'wrap'; d.innerHTML = `<div class="note top-note"><h2>You are in the one-browser version.</h2><p>${{ day_full: 'The shared rooms have reached their limit for today.', ip_limit: 'Your connection has reached its limit of shared rooms for today.' }[why] || 'The shared server did not answer.'} Everything below works the same way, but only this browser sees it.</p></div>`; main.before(d); }
let tt; const toast = t => { const e = $('#toast'); e.textContent = t; e.className = 'on'; clearTimeout(tt); tt = setTimeout(() => e.className = '', 6000); };
const views = { '': home, donor, carer, review, test, how };
let lastView = null;
function paint(jump) {
  const [, v = '', id] = location.hash.split('/'), f = views[v] || home; $('#wk').textContent = S.state.week; $('#qn').textContent = S.state.queue.length || '';
  document.querySelectorAll('#nav a').forEach(a => a.toggleAttribute('aria-current', a.hash === '#/' + v)); f(id); if (jump) { $('#toast').className = ''; if (lastView !== v || v === 'donor') scrollTo(0, 0); lastView = v; }
}
addEventListener('hashchange', () => paint(true));
document.addEventListener('click', async ev => {
  const b = ev.target.closest('[data-act]'); if (!b) return; const { act, id, v, k } = b.dataset, st = S.state;
  if (act === 'pay') { const p = S.pledge(id, sel.rm); await S.save(); paint(); toast(`Simulated payment done. ${rm(p.paid)} is set aside for ${by[id].name}.`); scrollTo({ top: 0, behavior: 'smooth' }); }
  if (act === 'move') { const p = st.pledges.find(p => p.who === 'you' && st.animals[p.animal].adopted); S.move(p, id); await S.save(); paint(); toast(`Your pledge now feeds ${by[id].name}.`); scrollTo(0, 0); }
  if (act === 'skip') { const n = S.skip(id); await S.save(); last = null; paint(); toast(`No photo this week. ${n ? rm(n) + ' is released' : 'The bowl goes out'} for ${by[id].name} anyway.`); }
  if (act === 'hours') { const n = S.pass(48); await S.save(); paint(); toast(n ? `48 hours passed. ${rm(n)} went out before a person answered.` : '48 hours passed. Nothing new was released.'); }
  if (act === 'flag') { const w = st.animals[id].weeks[st.week]; w.ok = false; st.pledges.forEach(p => p.releases = p.releases.filter(r => !(r.animal === id && r.week === st.week))); st.queue.unshift({ id: 'q' + st.seq++, animal: id, week: st.week, photo: w.photo, score: w.score || 0, why: 'donor', due: S.dueFor('donor') }); await S.save(); paint(); toast('Thank you. A person will take a second look, and this week\'s share waits.'); }
  if (act === 'sample') { if (busy) return; const J = st.judge, a = location.hash.startsWith('#/test') ? by[J.animal] : by[sel.carer], t0 = performance.getEntriesByType('resource').length, blob = await sampleBlob(k, a); if (J.net0 != null) J.own = (J.own || 0) + performance.getEntriesByType('resource').length - t0; location.hash.startsWith('#/test') ? probe(blob, null, k) : carerCheck(blob, null, k === 'twin' ? by[a.twin].photos[3] : null, k); /* the look-alike sample stands for a fresh photo of the other animal */ }
  if (act === 'rv') decide(id, v);
  if (act === 'clear') { last = null; paint(); }
  if (act === 'another') { last = null; const n = A.find(a => !st.animals[a.id].adopted && !S.done(a.id, st.week)); if (n) location.hash = '#/carer/' + n.id; else paint(); }
  if (act === 'adopt') { const a = by[id]; st.animals[id].adopted = true; st.queue = st.queue.filter(q => q.animal !== id); last = null; sel.carer = null; const to = A.find(x => !st.animals[x.id].adopted && x.species === a.species); st.pledges.filter(p => p.animal === id && p.who === 'demo').forEach(p => S.move(p, to.id)); await S.save(); location.hash = st.pledges.some(p => p.who === 'you' && p.animal === id) ? '#/donor' : '#/carer'; paint(); toast(`${a.name} has a home. Open pledges move on to the next animal.`); }
  if (act === 'next') { S.nextWeek(); last = null; await S.save(); paint(); toast(`Now it is demo week ${st.week}. New photos are expected.`); }
  if (act === 'reset') { if (!confirm('Reset the demo? Your test photos in this browser will be deleted.')) return; await S.reset(A); for (const u in urls) { URL.revokeObjectURL(urls[u]); delete urls[u]; } last = null; sel = { donor: null, carer: null, rm: 5 }; paint(); toast('The demo is back to the start.'); }
  if (act === 'jdemo') { Object.assign(st.judge, { mode: 'demo', animal: id, photos: [], tests: [] }); await S.save(); paint(); }
  if (act === 'jreset') { st.judge = { mode: null, name: '', photos: [], tests: [] }; await S.save(); paint(); }
  if (act === 'good') { st.judge.tests.find(t => t.id === id).good = v === '1'; await S.save(); const y = scrollY; paint(); scrollTo(0, y); }
  if (act === 'retry') { warm(); bar(); }
});
const take = async (kind, files) => { if (!files.length) return; if (kind === 'carer') carerCheck(files[0], files[0]); else if (kind === 'enrol') enrol(files); else for (const f of files) await probe(f, f); };
document.addEventListener('change', ev => { const t = ev.target; if (t.name === 'rm') { sel.rm = +t.value; paint(); $(`input[value="${sel.rm}"]`)?.focus(); } if (t.dataset.file) { const f = [...t.files]; t.value = ''; take(t.dataset.file, f); } if (t.id === 'jn') { S.state.judge.name = t.value.trim(); S.save(); } });
['dragover', 'drop', 'dragleave'].forEach(n => document.addEventListener(n, ev => { const d = ev.target.closest?.('.drop'); if (n !== 'dragleave') ev.preventDefault(); document.querySelectorAll('.drop.over').forEach(x => x !== d && x.classList.remove('over')); if (d) d.classList.toggle('over', n === 'dragover'); if (d && n === 'drop') take($('input', d).dataset.file, [...ev.dataTransfer.files]); }));
document.addEventListener('contextmenu', ev => { if (ev.target.matches?.('img')) ev.preventDefault(); });
(async () => {
  try {
    performance.setResourceTimingBufferSize(5000);
    const [g, n, p, r, h] = await Promise.all([json('data/animals.json'), json('data/numbers.json'), buf('data/proj.bin'), buf('data/raw.bin'), buf('data/hash.bin')]);
    A = g.animals; A.forEach((a, i) => { a.ix = i; by[a.id] = a; }); N = n; bank = { proj: new Float32Array(p), raw: new Int8Array(r), hash: new Uint8Array(h) }; await S.boot(A); alone(); paint(true);
    if (!S.persistent) toast('This browser does not allow storage here, so the demo will forget everything when you reload.');
  } catch (e) { main.innerHTML = '<h1 class="page">The demo could not load.</h1><p>Please check the connection and reload the page.</p>'; console.error(e); }
})();
