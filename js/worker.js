// Runs the checker off the main thread. Photos come in as blobs and never leave this file: the only fetches here are the model and small data files.
import * as ort from '../vendor/ort.wasm.min.mjs';
import * as P from './pipeline.js';
globalThis.ort = ort;
ort.env.wasm.numThreads = 1;
ort.env.wasm.wasmPaths = new URL('../vendor/', import.meta.url).href;
const at = p => new URL('../' + p, import.meta.url).href;
let session, head, proj, loading;

async function getModel() {
  const url = at('model/model_int8.onnx'); let cache = null, hit = null;
  try { cache = await caches.open('still-here-model-1'); hit = await cache.match(url); } catch (e) { /* private mode: no cache, still works */ }
  if (hit) return new Uint8Array(await hit.arrayBuffer());
  const r = await fetch(url); if (!r.ok) throw new Error('model ' + r.status);
  const total = +r.headers.get('content-length') || 24451943, rd = r.body.getReader(), parts = []; let got = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; postMessage({ type: 'progress', got, total: Math.max(total, 24451943) }); }
  const buf = new Uint8Array(got); let o = 0; for (const p of parts) { buf.set(p, o); o += p.length; }
  try { if (cache) await cache.put(url, new Response(buf)); } catch (e) { /* no room: download again next time */ }
  return buf;
}
function load() {
  return loading ||= (async () => {
    const [h, p, m] = await Promise.all([fetch(at('data/head.json')).then(r => r.json()), fetch(at('data/projection.bin')).then(r => r.arrayBuffer()), getModel()]);
    head = h; proj = new Float32Array(p); postMessage({ type: 'starting' });
    session = await ort.InferenceSession.create(m, { executionProviders: ['wasm'] });
    postMessage({ type: 'ready' });
  })().catch(e => { loading = null; throw e; });
}
async function features(blob, step) {
  let im; try { im = await P.decode(blob); } catch (e) { throw Object.assign(new Error('decode'), { code: 'decode' }); }
  if (Math.min(im.w, im.h) < 64) throw Object.assign(new Error('small'), { code: 'small' });
  step?.('read');
  const e = await P.embed(session, im); step?.('embed');
  return { im, raw: e.raw, proj: P.project(e.cat, proj, head.projection_shape[0] - 1) };
}
self.onmessage = async ({ data: q }) => {
  const reply = o => postMessage({ type: 'done', id: q.id, ...o });
  try {
    if (q.cmd === 'net') return reply({ n: performance.getEntriesByType('resource').length });
    await load();
    if (q.cmd === 'load') return reply({});
    const t0 = performance.now(), f = await features(q.blob, s => postMessage({ type: 'step', id: q.id, step: s }));
    const pet = P.petCheck(f.raw, head), petP = 1 - pet.notPet, bank = P.hashBank(f.im).map(b => Array.from(b));
    const out = { raw: f.raw, proj: f.proj, bank, petP, species: pet.dog > pet.cat ? 'dog' : 'cat', w: f.im.w, h: f.im.h };
    if (q.cmd === 'check') {
      const qh = P.queryHashes(f.im); let rep = null, best = { cos: -1, ham: 64 };
      for (const s of q.seen) { // every photo used before, for any animal
        const c = P.dot(f.raw, s.raw), d = Math.min(...qh.map(a => Math.min(...s.bank.map(b => P.hamming(a, b)))));
        if (c >= head.recycled_cosine || d <= head.recycled_hash_distance) { const v = c + (64 - d) / 64; if (!rep || v > rep.v) rep = { v, key: s.key, cos: c, ham: d }; }
        best = { cos: Math.max(best.cos, c), ham: Math.min(best.ham, d) };
      }
      const sc = q.enrolled.map(e => P.dot(f.proj, e)), score = Math.max(...sc);
      Object.assign(out, { isPet: petP >= head.pet_threshold, repeat: rep, near: best, score, bestIndex: sc.indexOf(score), threshold: head.operating_threshold ?? head.thresholds['0.05'], same: score >= (head.operating_threshold ?? head.thresholds['0.05']) });
    }
    out.ms = Math.round(performance.now() - t0); reply(out);
  } catch (e) { reply({ error: e.code || 'load', detail: String(e.message || e).slice(0, 160) }); }
};
