/* node tools/check_bookings.mjs: books made-up roof checks against storage held in memory, and reads them back the way the CRM does. Needs `npm install` in api/. */
import assert from 'node:assert/strict';
import { book, bookings, part } from '../api/book.js';
const OWN = 'squared-git-main-silasnbrga-6370s-projects.vercel.app', PUB = 'squared-three.vercel.app';
const box = new Map(), n = { list: 0 }, s = { put: async (p, v) => { box.set(p, v); }, get: async p => box.has(p) ? { stream: new Response(box.get(p)).body } : null, del: async L => L.forEach(p => box.delete(p)), list: async ({ prefix }) => { n.list++; return { blobs: [...box.keys()].filter(k => k.startsWith(prefix)).sort().map(pathname => ({ pathname })), hasMore: false }; } };
const good = { name: 'Test Person', phone: '+1 (512) 555-0142', addr: '1 Example St, Austin, TX 78701', reason: 'leak', quote: { total: 17900, low: 15600, high: 20200, squares: 20.4, square: 878, shingle: 'arch', color: 'brick' } };
const send = async (b, h = {}, st = s) => { const r = await book(new Request(`https://${PUB}/api/book`, { method: 'POST', body: typeof b === 'string' ? b : JSON.stringify(b), headers: { host: PUB, origin: `https://${PUB}`, ...h } }), st); return [r.status, await r.json()]; };
const see = async (q = '', host = OWN) => { const r = await bookings(new Request(`https://${host}/api/book${q}`, { headers: { host } }), s); return [r.status, await r.json()]; };

assert.equal((await send(good))[0], 200);
for (const bad of [{ name: ' ' }, { phone: '555' }, { phone: '0125550142' }, { email: 'nope' }, { addr: '' }]) assert.equal((await send({ ...good, ...bad }))[0], 400);
assert.equal((await send(good, { origin: 'null' }))[0], 403);
for (const bad of ['{', 'null', '[]', '5']) assert.equal((await send(bad))[0], 400);
assert.equal((await send('x'.repeat(250001)))[0], 413); assert.equal((await send(good, { origin: 'https://example.com' }))[0], 403);
assert.equal((await send({ ...good, website: 'x' }))[0], 200); assert.equal(box.size, 2, 'a robot is not saved');
assert.equal((await send(good, {}, { ...s, put: async () => { throw Error('full'); } }))[0], 503);
for (const h of [PUB, 'evil.example', 'squared-silasnbrga-6370s-projects.vercel.app']) for (const q of ['', '?test=1']) { const r = await see(q, h); assert.equal(r[0], 404); assert.ok(!r[1].bookings); }

let [, a] = await see(); assert.equal(a.bookings.length, 1); assert.equal(a.bookings[0].phone, '(512) 555-0142'); assert.equal(a.bookings[0].quote.color, 'brick');
const before = n.list; let [, b] = await see('?after=' + a.cursor); assert.deepEqual([b.bookings.length, b.cursor, n.list], [0, a.cursor, before], 'nothing new costs no listing');
await send({ ...good, name: '<img src=x onerror=alert(1)>\u202e', reason: 'hack', id: 'abcdefabcdef1', house: { how: 'measured', sq: 20, spec: { kind: 'gable', bad: '<script>', __proto__x: 1, real: { facets: [{ pts: [[1, 2, 3]] }] } } } });
[, b] = await see('?after=' + a.cursor); const x = b.bookings.at(-1); assert.ok(!/[<>\u202e]/.test(JSON.stringify(x))); assert.equal(x.reason, ''); assert.equal(x.id, 'web_abcdefabcdef1'); assert.deepEqual(x.house.spec.real.facets[0].pts, [[1, 2, 3]]);
for (let i = 0; i < 11; i++) await send({ ...good, name: 'P' + i }, { 'x-real-ip': '10.0.0.' + i });
for (let i = 0; i < 12; i++) assert.equal((await send(good, { 'x-real-ip': '10.0.1.1' }, { put: async () => { } }))[0], i < 10 ? 200 : 429);
const seen = new Set(); let c = '', turns = 0; do { const [code, r] = await see(c && '?after=' + c); assert.equal(code, 200); r.bookings.forEach(k => seen.add(k.id)); c = r.cursor; if (!r.more) break; } while (++turns < 9); assert.equal(seen.size, 13); assert.equal((await see('?after=' + c))[1].bookings.length, 0);
const T = 1798819200000, late = part([`${T}-a`, `${T + 50}-b`], `${T + 50}-b`, `${T}-a`); assert.ok(late.page.includes(`${T}-a`), 'one saved out of order is still handed over');
box.set(`bookings/${Date.now() - 200 * 864e5}-web_old-aaaaaa.json`, '{}'); await see(); assert.ok(![...box.keys()].some(k => k.includes('web_old')), 'old ones are deleted');
const [, t] = await see('?test=1'); assert.equal(t.bookings.length, 2); assert.ok(t.bookings[0].house.spec.real); assert.equal((await see('?test=1&after=' + t.cursor))[1].bookings.length, 0); assert.equal((await see('?after=../x'))[0], 400);
console.log('bookings are fine. The test answer is', JSON.stringify(t).length, 'characters');
