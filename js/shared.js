// Pieces used by both pages: index.html (everything stays in the browser) and room.html (shared demo room).
const $ = (q, e = document) => e.querySelector(q);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const json = p => fetch(p, { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error(p); return r.json(); }), buf = p => fetch(p).then(r => r.arrayBuffer());
const TICK = '<svg class="tick" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.5l3.2 3.2L13 4.8" fill="none" stroke="currentColor" stroke-width="2.4"/></svg>';
const pct = (v, d = 0) => (100 * v).toFixed(d) + '%', rm = v => 'RM ' + (Math.abs(v % 1) < .005 ? Math.round(v).toLocaleString('en') : v.toLocaleString('en', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
const age = m => m < 12 ? `${m} months` : m % 12 ? `${Math.floor(m / 12)} year ${m % 12} months` : m === 12 ? '1 year' : `${m / 12} years`;
let worker, jobs = {}, jid = 0;
export let model = { s: 'idle' };
function call(cmd, o = {}, onstep) {
  if (!worker) { /* started from a blob so that it inherits this page's security policy: it can only talk to this site */ worker = new Worker(URL.createObjectURL(new Blob([`import '${new URL('js/worker.js', location.href.split('#')[0]).href}';`], { type: 'text/javascript' })), { type: 'module' }); worker.onmessage = ({ data: d }) => { if (d.type === 'progress') { model = { s: 'down', got: d.got, total: d.total }; bar(); } else if (d.type === 'starting') { model = { s: 'start' }; bar(); } else if (d.type === 'ready') { model = { s: 'ready' }; bar(); } else if (d.type === 'step') jobs[d.id]?.onstep?.(d.step); else if (d.type === 'done') { jobs[d.id]?.ok(d); delete jobs[d.id]; } }; worker.onerror = () => { model = { s: 'fail' }; bar(); for (const k in jobs) { jobs[k].ok({ error: 'load' }); delete jobs[k]; } worker = null; }; }
  const id = ++jid; return new Promise(ok => { jobs[id] = { ok, onstep }; worker.postMessage({ cmd, id, ...o }); });
}
const warm = () => { if (model.s === 'idle' || model.s === 'fail') { model = { s: 'start' }; call('load').then(r => { if (r.error) { model = { s: 'fail' }; bar(); } }); } };
function bar() { const e = $('#model'); if (e) e.innerHTML = barHTML(); }
function barHTML() {
  const mb = v => (v / 1e6).toFixed(1);
  return { idle: '', ready: `<p class="quiet">Checker ready, running in this browser.</p>`, start: '<p class="quiet">Starting the checker.</p>', fail: '<p class="quiet">The checker could not load. <button class="link" data-act="retry">Try again</button></p>', down: `<p class="quiet">Downloading the checker, ${mb(model.got || 0)} of ${mb(model.total || 1)} MB. Once per browser.</p><progress max="1" value="${(model.got || 0) / (model.total || 1)}"></progress>` }[model.s];
}
async function shrink(blob) { const b = await createImageBitmap(blob, { imageOrientation: 'from-image' }), k = Math.min(1, 640 / Math.max(b.width, b.height)), c = document.createElement('canvas'); c.width = b.width * k; c.height = b.height * k; c.getContext('2d').drawImage(b, 0, 0, c.width, c.height); return new Promise(r => c.toBlob(r, 'image/jpeg', .85)); }
const fileProblem = f => f.size > 40e6 ? 'This file is over 40 MB. Please choose a smaller photo.' : f.size === 0 ? 'This file is empty.' : null;
const OOPS = { decode: f => /hei[cf]/i.test(f?.type + f?.name) ? 'This is a HEIC photo and this browser cannot open it. Save it as JPEG, or open this page in Safari.' : 'This file could not be opened as a photo. Try a JPEG or PNG.', small: () => 'This picture is too small to check. Please use one at least 64 pixels wide.', load: () => 'The checker could not load. Your photo was not checked and nothing changed.' };
const net = async () => performance.getEntriesByType('resource').length + (worker ? (await call('net')).n || 0 : 0);
const meta = a => `${a.species === 'dog' ? 'Dog' : 'Cat'}, ${age(a.age)}`;
const wordFor = (s, t) => s >= .9 ? 'a very close match' : s >= t ? 'a close match' : s >= t - .12 ? 'not close enough to be sure' : 'looks like a different animal';
const STEPS = ['Is there a dog or cat?', 'Is it a new photo?', 'Is it the same animal?'];
function working(thumb, el, name) { el.innerHTML = `<div class="res"><img class="shot" src="${thumb}" alt="Photo being checked"><ol class="steps">${STEPS.map((s, i) => `<li class="${i ? '' : 'run'}">${i === 2 && name ? `Is it ${esc(name)}?` : s}</li>`).join('')}</ol><div id="model">${model.s === 'ready' ? '' : barHTML()}</div></div>`; el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
const verdictOf = r => !r.isPet ? 'nopet' : r.repeat ? 'repeat' : r.same ? 'ok' : 'unsure';
function stepsHTML(r, name, repeatText) {
  const v = verdictOf(r), li = (c, t) => `<li class="${c}">${c === 'yes' ? TICK : ''}${t}</li>`;
  return `<ol class="steps">${li(r.isPet ? 'yes' : 'ask', r.isPet ? `There is a ${r.species} in it` : 'No dog or cat found')}${!r.isPet ? li('', 'New photo: not checked') + li('', 'Same animal: not checked') : li(r.repeat ? 'ask' : 'yes', r.repeat ? repeatText : 'It is a new photo') + li(r.same ? 'yes' : 'ask', `${esc(name)}: ${wordFor(r.score, r.threshold)}`)}</ol>
  <details><summary>Show the numbers</summary><table class="nums"><tr><td>Likeness to the closest earlier photo</td><td>${r.score.toFixed(3)}</td></tr><tr><td>Passes from</td><td>${r.threshold.toFixed(3)}</td></tr><tr><td>Chance that a dog or cat is in it</td><td>${r.petP > .999 ? 'over 99.9%' : pct(r.petP, 1)}</td></tr><tr><td>Nearest used photo: likeness, bits apart</td><td>${r.near.cos.toFixed(3)}, ${r.near.ham}</td></tr><tr><td>Time in this browser</td><td>${(r.ms / 1000).toFixed(1)} s</td></tr></table></details>`;
}
const mark = (el, s) => { const li = el.querySelectorAll('.steps li'); if (!li.length) return; const i = s === 'read' ? 0 : 1; li.forEach((l, k) => l.className = k <= i ? 'run' : ''); };
// four photos: three earlier ones small, this week's large. Weeks from before the pledge are faded, so four photos and one paid week do not look like a sum gone wrong
const quad = (cells, row) => `<ol class="quad${row ? ' row' : ''}">${cells.map(c => `<li class="${c.cls || ''}">${c.src ? `<img src="${c.src}" alt="${esc(c.alt)}" draggable="false">` : ''}<span class="tag">${c.ok ? TICK : ''}${c.tag}${c.more ? `<em>, ${c.more}</em>` : ''}</span>${c.empty ? `<span class="hole">${c.empty}</span>` : ''}</li>`).join('')}</ol>`;
export { quad, esc, json, buf, TICK, pct, rm, age, call, warm, bar, barHTML, shrink, fileProblem, OOPS, net, meta, wordFor, STEPS, working, verdictOf, stepsHTML, mark };
