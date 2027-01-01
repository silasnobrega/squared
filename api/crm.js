/* The CRM's server. Everything here needs the owner's session, except signing in.
   GET  ?op=enter        only on OWN, the address Vercel protects with the owner's own sign-in: makes a pass and goes to the public address
   GET  ?op=in&pass=     trades the pass for a session
   GET  ?op=me           am I signed in, and which company is this
   GET  ?op=feed&since=N jobs and the company that changed after number N. A deleted one has no value
   GET  ?op=doc&k=       one document
   POST ?op=set {k,v}    save one. POST ?op=del {k} delete one
   POST ?op=photo        a JPEG. GET ?op=photo&id= shows it. POST ?op=unphoto {id} deletes it
   POST ?op=run          do what is due on the jobs Squared handles
   POST ?op=out          sign out */
import { put, get, del } from '@vercel/blob';
import { randomBytes } from 'node:crypto';
import { OWN, PUBLIC, local, on, db, change, newPass, trade, signedIn, signOut, json, ours } from './_db.js';
import { company, rebase, work, store as keep, run, deliver, state } from './_office.js';
import { mailReady } from './_mail.js';

const KEY = /^(jobs|houses|asked|taken|inbox|company)\/[\w-]{1,80}$/, PIC = /^[a-z0-9]{24}$/, MAX = 1.5e6, PHOTO = 4e6;
const store = process.env.SQUARED_LOCAL === '1' && !process.env.VERCEL ? (() => { const m = new Map(); return { put: async (p, b) => { m.set(p, Buffer.from(b)); }, get: async p => m.has(p) ? { stream: new Response(m.get(p)).body } : null, del: async p => { m.delete(p); } }; })() : { put, get, del };
const no = (err, status = 400, code = '') => json({ err, code }, status), go = (to, more = {}) => new Response(null, { status: 302, headers: { location: to, 'cache-control': 'no-store', 'referrer-policy': 'no-referrer', ...more } });
const enterAt = req => local ? `http://${req.headers.get('host')}/api/crm?op=enter` : `https://${OWN}/api/crm?op=enter`;

async function handle(req) {
  const host = req.headers.get('host'), q = new URL(req.url, 'https://x').searchParams, op = q.get('op'), post = req.method === 'POST';
  if (!on()) return no('The CRM has no database here.', 503, 'off');
  if (op === 'enter' && !post) return local || host === OWN ? go(`${local ? 'http' : 'https'}://${local ? host : PUBLIC}/api/crm?op=in&pass=${await newPass()}`) : no('Not here.', 404);
  if (!local && host !== PUBLIC) return no('Not here.', 404);
  if (op === 'in' && !post) { const c = await trade(q.get('pass')); return c ? go('/crm/', { 'set-cookie': c }) : go('/crm/?again'); }
  if (!await signedIn(req)) return json({ err: 'Sign in first.', code: 'signed_out', enter: enterAt(req) }, 401);
  if (post && !ours(req)) return no('That did not come from this site.', 403);

  if (op === 'me') return json({ ok: true, company: (await (await db()).query(`select v from docs where k = 'company/main'`)).rows[0]?.v || null, office: { mail: mailReady(), ran: (await state()).ran || 0 } });
  if (op === 'feed') {
    const since = Math.max(0, Math.floor(+q.get('since')) || 0), r = (await (await db()).query(`select k, v, seq from docs where seq > $1 and (k like 'jobs/%' or k = 'company/main') and ($1 > 0 or v is not null) order by seq limit 300`, [since])).rows;
    return json({ ok: true, rows: r.map(x => [x.k, x.v, +x.seq]), more: r.length === 300 });
  }
  if (op === 'photo' && !post) {
    const id = q.get('id') || ''; if (!PIC.test(id)) return no('No such photo.', 404); const f = await store.get(`photos/${id}.jpg`, { access: 'private' }); if (!f?.stream) return no('No such photo.', 404);
    return new Response(f.stream, { headers: { 'content-type': 'image/jpeg', 'cache-control': 'private, max-age=86400', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'" } });
  }
  if (op === 'doc' && !post) { const k = q.get('k') || ''; if (!KEY.test(k)) return no('No such thing.', 400, 'bad'); return json({ ok: true, v: (await (await db()).query('select v from docs where k = $1', [k])).rows[0]?.v ?? null }); }
  if (!post) return no('Not here.', 404);

  if (op === 'out') return json({ ok: true }, 200, { 'set-cookie': await signOut(req), 'clear-site-data': '"cache"' });
  if (op === 'photo') {
    const b = Buffer.from(await req.arrayBuffer()); if (b.length > PHOTO) return no('That photo is too big.', 413); if (b.length < 100 || b[0] !== 0xff || b[1] !== 0xd8) return no('That is not a photo.');
    const id = randomBytes(12).toString('hex'); await store.put(`photos/${id}.jpg`, b, { access: 'private', contentType: 'image/jpeg' }); return json({ ok: true, id });
  }
  const raw = await req.text(); if (raw.length > MAX) return no('That is too big to save.', 413, 'big'); let b; try { b = JSON.parse(raw); } catch { return no('That did not come through.'); }
  if (op === 'run') return json({ ok: true, did: await run() });
  if (op === 'unphoto') { if (!PIC.test(b?.id || '')) return no('No such photo.'); await store.del(`photos/${b.id}.jpg`); return json({ ok: true }); }
  if (!KEY.test(b?.k || '')) return no('No such thing.', 400, 'bad');
  if (op === 'set' || op === 'del') {
    const v = op === 'set' ? b.v : null; if (op === 'set' && (!v || typeof v !== 'object' || Array.isArray(v))) return no('Nothing to save.', 400, 'bad');
    let more = 0, did = 0; const seq = await change(async c => {
      if (v && b.k.startsWith('jobs/')) { const co = await company(c), was = (await c.query('select v from docs where k = $1 for update', [b.k])).rows[0]?.v; more = rebase(was, v, co); did = await work(c, v, co); }
      return keep(c, b.k, v);
    });
    if (did) await deliver().catch(e => console.error('mail', e?.message));
    return json({ ok: true, seq, ...(more || did ? { v } : {}) }); // v: the job as saved, when that isn't what was sent
  }
  return no('Not here.', 404);
}
const safe = async req => { try { return await handle(req); } catch (e) { console.error('crm', new URL(req.url, 'https://x').searchParams.get('op'), e?.code, e?.message); return no('That did not work. Please try again.', 503, 'down'); } };
export const GET = safe, POST = safe;
