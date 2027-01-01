/* Roof checks people book, kept in private storage.
   POST /api/book                 a homeowner books. Open to anyone.
   GET  /api/book?after=CURSOR    the bookings, oldest first, for the CRM. Only on OWN, the address that Vercel asks the owner to sign in for, or to the signed-in CRM on this site.
   GET  /api/book?test=1          the same answer with two made-up bookings. Also only on OWN.
   A booking is never removed when it is read. It is deleted KEEP days after it came in. */
import { put, get, list, del } from '@vercel/blob';
import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { OWN, signedIn } from './_db.js';
import { intake, deliver, within } from './_office.js';

const KEEP = 180, PAGE = 5, DIR = 'bookings/', LAST = 'last.txt', DAY = 864e5;
const store = { put, get, list, del };
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff' } });
const no = (err, status = 400) => json({ err }, status);

/* ---------- checking what came in: it is typed by strangers ---------- */
const text = (v, n) => typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n) : '';
const one = (v, all) => all.includes(v) ? v : '', number = (v, lo, hi) => typeof v === 'number' && v >= lo && v <= hi ? v : null;
const REASON = ['leak', 'storm', 'old', 'price', 'other'], WHEN = ['any', 'morning', 'afternoon', 'evening'], COLOR = ['charcoal', 'weathered', 'pewter', 'harbor', 'forest', 'brick'], SHINGLE = ['arch', 'impact'];
function plain(v, deep = 0) { // the drawn house: numbers, yes or no, and short plain words only
  if (v == null) return null;
  if (typeof v === 'boolean') return v;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v === 'string') return /^[\w .,-]{0,40}$/.test(v) ? v : '';
  if (deep > 8) return null;
  if (Array.isArray(v)) return v.slice(0, 4000).map(x => plain(x, deep + 1));
  return Object.fromEntries(Object.entries(v).slice(0, 60).filter(([k]) => /^[a-zA-Z]\w{0,20}$/.test(k)).map(([k, x]) => [k, plain(x, deep + 1)]));
}
export function check(b) {
  if (!b || typeof b !== 'object' || Array.isArray(b)) return { err: 'That did not come through. Please try again.' };
  const name = text(b.name, 80), digits = text(b.phone, 30).replace(/\D/g, '').replace(/^1(?=\d{10}$)/, ''), email = text(b.email, 120), addr = text(b.addr, 160);
  if (!name) return { err: 'Please add your name.' };
  if (!/^[2-9]\d{9}$/.test(digits)) return { err: 'Please check the phone number. It needs 10 digits.' };
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return { err: 'Please check the email address.' };
  if (addr.length < 5) return { err: 'The address is missing. Please look up your house again.' };
  const q = b.quote && typeof b.quote === 'object' ? b.quote : {}, h = b.house && typeof b.house === 'object' ? b.house : null, usd = v => number(v, 0, 5e6), total = usd(q.total), low = usd(q.low), high = usd(q.high);
  return { ok: {
    name, phone: `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`, email, addr, reason: one(b.reason, REASON), when: one(b.when, WHEN) || 'any',
    quote: low === null || high === null ? null : { total, low, high, squares: number(q.squares, 0, 5000), square: usd(q.square), shingle: one(q.shingle, SHINGLE) || 'arch', color: one(q.color, COLOR) || 'charcoal' },
    house: h && h.spec ? plain({ how: h.how, sq: h.sq, range: h.range, year: h.year, test: h.test, at: h.at, spec: h.spec }) : null } };
}

/* ---------- a homeowner books ---------- */
const tries = new Map(); // at most 10 bookings in ten minutes from one visitor, so nobody can fill the store. Kept in memory, so it is a speed bump and not a wall
function tooMany(who, t = Date.now()) { if (tries.size > 5000) tries.clear(); const L = (tries.get(who) || []).filter(x => t - x < 6e5); L.push(t); tries.set(who, L.slice(-11)); return L.length > 10; }
export async function book(req, s = store) {
  const from = req.headers.get('origin'), host = req.headers.get('host');
  if (from && host && from.replace(/^https?:\/\//, '') !== host) return no('That did not come through. Please try again.', 403);
  const raw = await req.text(); if (raw.length > 250000) return no('That did not come through. Please try again.', 413);
  let b; try { b = JSON.parse(raw); } catch { return no('That did not come through. Please try again.'); }
  if (b?.website) return json({ ok: true }); // a box people can't see: only a robot fills it in
  const { ok, err } = check(b); if (err) return no(err);
  if (tooMany(req.headers.get('x-real-ip') || 'unknown')) return no('That was a lot of tries. Please wait ten minutes and try again.', 429);
  let link = ''; const t = Date.now(), id = 'web_' + (/^[a-z0-9]{12,32}$/.test(b.id) ? b.id : randomBytes(10).toString('hex')), key = `${t}-${id}-${randomBytes(3).toString('hex')}`;
  try {
    await s.put(`${DIR}${key}.json`, JSON.stringify({ id, at: new Date(t).toISOString(), ...ok }), { access: 'private', contentType: 'application/json' });
    /* with the office switched on, the lead is in the CRM before anyone opens it. If that fails or is slow, the CRM brings the booking in later, the way it always has */
    link = await within(4000, intake({ id, at: new Date(t).toISOString(), ...ok }).catch(e => { console.error('lead not made', e?.code, e?.message); return ''; }), '');
    await s.put(LAST, key, { access: 'private', contentType: 'text/plain', allowOverwrite: true });
  } catch (e) { console.error('booking not saved', e?.name, e?.message); return no('Your request did not go through. Please try again in a minute.', 503); }
  if (link) await within(3000, deliver().catch(e => console.error('mail', e?.message)));
  return json({ ok: true, ...(link ? { card: link } : {}) });
}

/* ---------- the CRM reads ---------- */
const read = async (s, path) => { const f = await s.get(path, { access: 'private', useCache: false }); return f?.stream ? new Response(f.stream).text() : null; };
export async function bookings(req, s = store) {
  if (req.headers.get('host') !== OWN && !await signedIn(req).catch(() => false)) return no('Not here.', 404);
  const q = new URL(req.url, `https://${OWN}`).searchParams, after = q.get('after') || ''; if (after && !/^\d{13}-[\w-]{1,60}$/.test(after)) return no('That cursor is not one of ours.');
  if (q.get('test')) return json(await madeUp(after));
  try {
    const last = await read(s, LAST); // one cheap read answers "anything new?". Listing is limited to 2,000 a month on the free plan
    if (!last || last === after) return json({ ok: true, bookings: [], cursor: after, more: false });
    let all = [], cursor; do { const r = await s.list({ prefix: DIR, limit: 1000, cursor }); all.push(...r.blobs.map(b => b.pathname)); cursor = r.hasMore ? r.cursor : null; } while (cursor);
    const key = p => p.slice(DIR.length, -5), age = p => Date.now() - +key(p).slice(0, 13), old = all.filter(p => age(p) > KEEP * DAY); if (old.length) await s.del(old).catch(e => console.error('old bookings not deleted', e?.message));
    all = all.filter(p => age(p) <= KEEP * DAY).sort(); const { page, next, more } = part(all.map(key), after, last);
    const got = await Promise.all(page.map(async k => JSON.parse(await read(s, `${DIR}${k}.json`))));
    return json({ ok: true, bookings: got, cursor: next, more });
  } catch (e) { console.error('bookings not read', e?.name, e?.message); return no('The bookings did not load.', 503); }
}
/* Two people can book in the same second and be saved in the other order, so a finished reader is handed the last two minutes again. It tells repeats apart by id. */
export function part(keys, after, last) {
  const mid = after.endsWith('-more'), from = mid ? after.slice(0, -5) : after ? String(+after.slice(0, 13) - 12e4) : '', rest = keys.filter(k => k > from), page = rest.slice(0, PAGE), more = rest.length > PAGE;
  return { page, more, next: more ? page.at(-1) + '-more' : last };
}
async function madeUp(after) {
  const { spec } = JSON.parse(await readFile(new URL('../public/sample.json', import.meta.url))), t = 1798819200000, K = [`${t}-web_madeup0000001-aaaaaa`, `${t + 36e5}-web_madeup0000002-bbbbbb`];
  if (after === K[1]) return { ok: true, bookings: [], cursor: after, more: false };
  return { ok: true, more: false, cursor: K[1], bookings: [
    { id: 'web_madeup0000001', at: new Date(t).toISOString(), ...check({ name: 'Test Person One', phone: '5125550142', email: 'one@example.com', addr: '1 Example St, Austin, TX 78701', reason: 'storm', when: 'morning', quote: { total: 17900, low: 15600, high: 20200, squares: 20.4, square: 878, shingle: 'impact', color: 'harbor' }, house: { how: 'measured', sq: 20.4, range: [19.6, 21.3], year: 2021, test: { hit: .97, n: 400 }, at: [-97.7, 30.3], spec } }).ok },
    { id: 'web_madeup0000002', at: new Date(t + 36e5).toISOString(), ...check({ name: 'Test Person Two', phone: '5125550177', addr: '2 Example Ave, Austin, TX 78702', reason: 'leak', quote: { total: null, low: 11000, high: 24000, squares: null, square: null, shingle: 'arch', color: 'charcoal' } }).ok }] };
}

export const POST = req => book(req), GET = req => bookings(req);
