// Still Here, shared demo room. Cloudflare Worker + D1 (rooms, pledges, releases) + KV (photos, expire by themselves).
// Money rules live here, in SQL, not in the browser. Payments are simulated.
// Known limit: the match itself is computed in the carer's browser. This server does not run the model again.
export const H = 3600e3, TTL = 24 * H, HOLD = 48 * H, WEEK = 7 * 24 * H, LAST_WEEK = 12, SKIP_EVERY = 4;
export const CAP = { requestsDay: 20000, requestsIpDay: 6000, roomsDay: 200, roomsIpDay: 10, photosDay: 1000, photosIpDay: 40, photosRoom: 12, photoBytes: 200e3, vecBytes: 4096, pledgesRoom: 5 };
const SITE = 'https://didrod205.github.io';
const okOrigin = (o, env) => o === SITE || (env.DEV_ORIGIN && o === env.DEV_ORIGIN);
class Stop extends Error { constructor(code, status, msg) { super(msg); this.code = code; this.status = status; } }
const stop = (code, status, msg) => { throw new Stop(code, status, msg); };
const token = n => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(n)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
const ROOM = /^[\w-]{22}$/, PHOTO = /^[\w-]{16}$/, SAMPLE = /^(a\d{3}_[0-3]\.jpg|bowl|crop:a\d{3}_1\.jpg)$/;

// adds one to a daily counter, only while it is under the cap. The conditional write makes the cap hold under parallel requests.
async function count(env, key, cap, code) {
  const now = Date.now(), k = new Date(now).toISOString().slice(0, 10) + ':' + key;
  const r = await env.DB.prepare('INSERT INTO quota(k,n,exp) VALUES(?1,1,?2) ON CONFLICT(k) DO UPDATE SET n=n+1 WHERE n<?3 RETURNING n').bind(k, now + 2 * TTL, cap).first();
  if (!r) stop(code, 429, 'A daily limit of this demo is reached.');
}
async function who(req, env) { // the address is only kept as a salted hash that changes every day
  const ip = req.headers.get('cf-connecting-ip') || 'local', day = new Date().toISOString().slice(0, 10);
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(env.IP_SALT + day + ip)));
  return btoa(String.fromCharCode(...d.slice(0, 12)));
}
async function room(env, id) {
  if (!ROOM.test(id || '')) stop('no_room', 404, 'No such room.');
  const r = await env.DB.prepare('SELECT * FROM rooms WHERE id=?1').bind(id).first();
  if (!r) stop('no_room', 404, 'No such room.');
  if (r.expires <= Date.now()) { await wipe(env, id); stop('expired', 410, 'This room was deleted after 24 hours.'); }
  return r;
}
async function wipe(env, id) {
  const p = await env.DB.prepare('SELECT id FROM photos WHERE room=?1 AND sample IS NULL').bind(id).all();
  await Promise.all(p.results.flatMap(x => [env.PHOTOS.delete(`p/${id}/${x.id}`), env.PHOTOS.delete(`v/${id}/${x.id}`)]));
  await env.DB.batch(['photos', 'pledges', 'skips', 'releases'].map(t => env.DB.prepare(`DELETE FROM ${t} WHERE room=?1`).bind(id)).concat(env.DB.prepare('DELETE FROM rooms WHERE id=?1').bind(id)));
}
const bump = (env, id) => env.DB.prepare('UPDATE rooms SET rev=rev+1 WHERE id=?1').bind(id);
// One statement releases a week. The primary key (room, pledge, week) stops a second release, the balance check stops paying out more than was pledged.
const release = (env, id, week, how, at, guard, g) => env.DB.prepare(`INSERT OR IGNORE INTO releases(room,pledge,week,rm,how,at)
  SELECT p.room,p.id,?2,p.rm,?3,?4 FROM pledges p WHERE p.room=?1 AND p.start<=?2
  AND p.paid-(SELECT COALESCE(SUM(r.rm),0) FROM releases r WHERE r.room=p.room AND r.pledge=p.id)>=p.rm AND EXISTS(${guard})`).bind(id, week, how, at, g);
// A photo that shows a pet and is new, but waited 48 hours for a person: that week's share goes out first and the review stays open.
// Only one such early release until a photo is confirmed again.
async function overdue(env, r) {
  const now = Date.now() + r.shift, q = await env.DB.prepare("SELECT id,week FROM photos WHERE room=?1 AND state='wait' AND why='unsure' AND early=0 AND due<=?2 ORDER BY due,week").bind(r.id, now).all();
  for (const x of q.results) await env.DB.batch([
    env.DB.prepare(`UPDATE photos SET early=1 WHERE room=?1 AND id=?2 AND state='wait' AND early=0 AND NOT EXISTS(
      SELECT 1 FROM photos e WHERE e.room=?1 AND e.early=1 AND e.week>(SELECT COALESCE(MAX(k.week),0) FROM photos k WHERE k.room=?1 AND k.state='ok'))`).bind(r.id, x.id),
    release(env, r.id, x.week, 'early', now, "SELECT 1 FROM photos f WHERE f.room=p.room AND f.id=?5 AND f.early=1 AND f.state='wait'", x.id), bump(env, r.id)]);
}
async function view(env, id) {
  let r = await room(env, id); await overdue(env, r); r = await room(env, id);
  const [a, b, c, d] = await env.DB.batch(['SELECT id,rm,start,paid FROM pledges WHERE room=?1 ORDER BY id', 'SELECT id,week,sample,why,score,state,early,second,at,due FROM photos WHERE room=?1 ORDER BY at', 'SELECT week,at FROM skips WHERE room=?1', 'SELECT pledge,week,rm,how,at FROM releases WHERE room=?1 ORDER BY week,pledge'].map(q => env.DB.prepare(q).bind(id)));
  return { animal: r.animal, week: r.week, now: Date.now() + r.shift, expires: r.expires, rev: r.rev, photosLeft: CAP.photosRoom - r.photos, pledges: a.results, photos: b.results, skips: c.results, releases: d.results };
}
const settled = "EXISTS(SELECT 1 FROM skips s WHERE s.room=?1 AND s.week=?2) OR EXISTS(SELECT 1 FROM photos f WHERE f.room=?1 AND f.week=?2 AND (f.state='ok' OR (f.state='wait' AND f.early=1)))";

const OPS = {
  async create(env, q, ip) {
    if (!/^a\d{3}$/.test(q.animal || '')) stop('bad', 400, 'Unknown animal.');
    await count(env, 'rooms:' + ip, CAP.roomsIpDay, 'ip_limit'); await count(env, 'rooms', CAP.roomsDay, 'day_full');
    const id = token(16), now = Date.now();
    await env.DB.prepare('INSERT INTO rooms(id,animal,week,created,expires) VALUES(?1,?2,4,?3,?4)').bind(id, q.animal, now, now + TTL).run();
    return { room: id, ...await view(env, id) };
  },
  async pledge(env, q) {
    const r = await room(env, q.room); if (![5, 10, 20].includes(q.rm)) stop('bad', 400, 'Choose RM 5, 10 or 20.');
    // four weeks are paid at once. If this week is already settled, the pledge starts next week.
    const x = await env.DB.prepare(`INSERT INTO pledges(room,id,rm,start,paid) SELECT ?1,(SELECT COALESCE(MAX(id),0)+1 FROM pledges WHERE room=?1),?3,CASE WHEN ${settled} THEN ?2+1 ELSE ?2 END,?3*4 WHERE (SELECT COUNT(*) FROM pledges WHERE room=?1)<?4 RETURNING id`).bind(r.id, r.week, q.rm, CAP.pledgesRoom).first();
    if (!x) stop('room_full', 409, 'This room already has five pledges.'); await bump(env, r.id).run(); return view(env, r.id);
  },
  async photo(env, q, ip) {
    const r = await room(env, q.room), why = q.verdict; if (!['ok', 'unsure', 'repeat', 'nopet'].includes(why)) stop('bad', 400, 'Unknown verdict.');
    if (q.week !== r.week) stop('week', 409, 'The room moved to another week.');
    const sample = q.sample ?? null; let bytes = null, vec = null;
    if (sample !== null) { if (!SAMPLE.test(sample)) stop('bad', 400, 'Unknown sample.'); }
    else {
      if (typeof q.jpeg !== 'string' || q.jpeg.length > CAP.photoBytes * 1.34 + 4) stop('too_big', 413, 'The photo is too large.');
      try { bytes = Uint8Array.from(atob(q.jpeg), c => c.charCodeAt(0)); } catch (e) { stop('bad', 400, 'Not a photo.'); }
      if (bytes.length > CAP.photoBytes) stop('too_big', 413, 'The photo is too large.');
      if (bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) stop('bad', 400, 'Only JPEG is accepted.');
      vec = JSON.stringify(q.vec ?? null); if (vec.length > CAP.vecBytes) stop('bad', 400, 'Too much data.');
    }
    await count(env, 'photos:' + ip, CAP.photosIpDay, 'ip_limit'); await count(env, 'photos', CAP.photosDay, 'day_full');
    if (!await env.DB.prepare('UPDATE rooms SET photos=photos+1 WHERE id=?1 AND photos<?2 RETURNING photos').bind(r.id, CAP.photosRoom).first()) stop('room_full', 409, 'This room has reached its twelve photos.');
    const id = token(12), now = Date.now() + r.shift, ttl = Math.max(60, Math.ceil((r.expires - Date.now()) / 1000));
    if (bytes) await Promise.all([env.PHOTOS.put(`p/${r.id}/${id}`, bytes, { expirationTtl: ttl }), env.PHOTOS.put(`v/${r.id}/${id}`, vec, { expirationTtl: ttl })]);
    // a second try replaces the waiting photo and keeps its earlier deadline, so trying again never means waiting longer
    const out = await env.DB.batch([
      env.DB.prepare(`INSERT INTO photos(room,id,week,sample,why,score,state,at,due) SELECT ?1,?3,?2,?4,?5,?6,?7,?8,CASE WHEN ?5='unsure' THEN MIN(?8+${HOLD},COALESCE((SELECT MIN(due) FROM photos WHERE room=?1 AND week=?2 AND state='wait'),?8+${HOLD})) END
        WHERE NOT (${settled}) AND (SELECT week FROM rooms WHERE id=?1)=?2`).bind(r.id, r.week, id, sample, why, +q.score || 0, why === 'ok' ? 'ok' : 'wait', now),
      env.DB.prepare("UPDATE photos SET state='old' WHERE room=?1 AND week=?2 AND state='wait' AND early=0 AND id<>?3 AND EXISTS(SELECT 1 FROM photos f WHERE f.room=?1 AND f.id=?3)").bind(r.id, r.week, id),
      release(env, r.id, r.week, 'photo', now, "SELECT 1 FROM photos f WHERE f.room=p.room AND f.id=?5 AND f.state='ok'", id), bump(env, r.id)]);
    if (!out[0].meta.changes) { if (bytes) await Promise.all([env.PHOTOS.delete(`p/${r.id}/${id}`), env.PHOTOS.delete(`v/${r.id}/${id}`)]); stop('settled', 409, 'This week is already settled.'); }
    return { photo: id, ...await view(env, r.id) };
  },
  async review(env, q) {
    const r = await room(env, q.room), now = Date.now() + r.shift; await overdue(env, r);
    if (!PHOTO.test(q.photo || '') || !['same', 'diff', 'dunno'].includes(q.answer)) stop('bad', 400, 'Unknown answer.');
    if (q.answer === 'dunno') { const x = await env.DB.prepare("UPDATE photos SET second=1 WHERE room=?1 AND id=?2 AND state='wait'").bind(r.id, q.photo).run(); if (!x.meta.changes) stop('reviewed', 409, 'Somebody already answered this one.'); await bump(env, r.id).run(); return view(env, r.id); }
    const w = await env.DB.prepare('SELECT week FROM photos WHERE room=?1 AND id=?2').bind(r.id, q.photo).first(); if (!w) stop('no_photo', 404, 'No such photo.');
    const out = await env.DB.batch([env.DB.prepare("UPDATE photos SET state=?3 WHERE room=?1 AND id=?2 AND state='wait'").bind(r.id, q.photo, q.answer === 'same' ? 'ok' : 'diff'),
      release(env, r.id, w.week, 'person', now, "SELECT 1 FROM photos f WHERE f.room=p.room AND f.id=?5 AND f.state='ok'", q.photo), bump(env, r.id)]);
    if (!out[0].meta.changes) stop('reviewed', 409, 'Somebody already answered this one.'); return view(env, r.id);
  },
  async skip(env, q) {
    const r = await room(env, q.room), now = Date.now() + r.shift; if (q.week !== r.week) stop('week', 409, 'The room moved to another week.');
    const out = await env.DB.batch([env.DB.prepare(`INSERT OR IGNORE INTO skips(room,week,at) SELECT ?1,?2,?3 WHERE NOT (${settled}) AND NOT EXISTS(SELECT 1 FROM skips s WHERE s.room=?1 AND s.week>?2-${SKIP_EVERY})`).bind(r.id, r.week, now),
      env.DB.prepare("UPDATE photos SET state='old' WHERE room=?1 AND week=?2 AND state='wait' AND EXISTS(SELECT 1 FROM skips s WHERE s.room=?1 AND s.week=?2)").bind(r.id, r.week),
      release(env, r.id, r.week, 'skip', now, 'SELECT 1 FROM skips s WHERE s.room=p.room AND s.week=?5', r.week), bump(env, r.id)]);
    if (!out[0].meta.changes) stop('no_skip', 409, 'The skip for these four weeks is used, or this week is already settled.'); return view(env, r.id);
  },
  async clock(env, q) { // demo only: moves the clock of this room
    const r = await room(env, q.room);
    if (q.to === '48h') await env.DB.batch([env.DB.prepare('UPDATE rooms SET shift=shift+?2 WHERE id=?1 AND shift<?3').bind(r.id, HOLD, 200 * 24 * H), bump(env, r.id)]);
    else if (q.to === 'week') { const x = await env.DB.prepare('UPDATE rooms SET week=week+1,shift=shift+?2,rev=rev+1 WHERE id=?1 AND week=?3 AND week<?4').bind(r.id, WEEK, q.week, LAST_WEEK).run(); if (!x.meta.changes) stop('week', 409, 'The room is already in another week, or at its last one.'); }
    else stop('bad', 400, 'Unknown step.'); return view(env, r.id);
  },
  async remove(env, q) { const r = await room(env, q.room); await wipe(env, r.id); return { removed: true }; }
};

export default {
  async fetch(req, env) {
    const o = req.headers.get('origin'), h = { 'content-type': 'application/json', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'vary': 'origin', ...(okOrigin(o, env) ? { 'access-control-allow-origin': o } : {}) };
    const send = (b, s = 200) => new Response(JSON.stringify(b), { status: s, headers: h });
    try {
      const u = new URL(req.url), m = u.pathname.match(/^\/(r|p|v)\/([\w-]{22})(?:\/([\w-]{16}))?$/);
      if (u.pathname === '/' && req.method === 'GET') return new Response('Still Here, shared demo rooms. https://didrod205.github.io/still-here/room.html', { headers: { 'content-type': 'text/plain' } });
      if (!okOrigin(o, env)) return send({ error: 'origin' }, 403);
      const post = u.pathname === '/api' && req.method === 'POST'; if (!post && !(m && req.method === 'GET')) return send({ error: 'not_found' }, 404);
      if (+(req.headers.get('content-length') || 0) > 300e3) stop('too_big', 413, 'Too large.');
      const ip = await who(req, env); await count(env, 'req:' + ip, CAP.requestsIpDay, 'ip_limit'); await count(env, 'req', CAP.requestsDay, 'day_full');
      if (m) {
        const [, kind, id, ph] = m; if (kind === 'r') return send(await view(env, id));
        await room(env, id); if (!ph) return send({ error: 'not_found' }, 404); const f = await env.PHOTOS.get(`${kind}/${id}/${ph}`, 'arrayBuffer'); if (!f) return send({ error: 'no_photo' }, 404);
        return new Response(f, { headers: { ...h, 'content-type': kind === 'p' ? 'image/jpeg' : 'application/json', 'content-security-policy': "default-src 'none'" } });
      }
      const t = await req.text(); if (t.length > 300e3) stop('too_big', 413, 'Too large.'); let q; try { q = JSON.parse(t); } catch (e) { stop('bad', 400, 'Not JSON.'); }
      if (!q || !Object.hasOwn(OPS, q.op)) stop('bad', 400, 'Unknown step.'); return send(await OPS[q.op](env, q, ip));
    } catch (e) { if (e instanceof Stop) return send({ error: e.code, message: e.message }, e.status); console.error(e.message); return send({ error: 'server', message: 'The server had a problem.' }, 500); }
  },
  async scheduled(ev, env) {
    const now = Date.now(), q = await env.DB.prepare('SELECT id FROM rooms WHERE expires<=?1 LIMIT 300').bind(now).all(); for (const r of q.results) await wipe(env, r.id);
    await env.DB.prepare('DELETE FROM quota WHERE exp<=?1').bind(now).run();
  }
};
