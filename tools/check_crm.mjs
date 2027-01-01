/* Walks the CRM the way its owner and a homeowner do. Needs an EMPTY local database, never the real one:
   DATABASE_URL=postgres://...localhost... SQUARED_LOCAL=1 node tools/check_crm.mjs [folder for screenshots]
   Everyone in here is made up. */
import assert from 'node:assert';
import { createRequire } from 'node:module';
import { readFileSync, mkdirSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright'), out = process.argv[2];
if (!/@?(localhost|127\.0\.0\.1)/.test(process.env.DATABASE_URL || '')) { console.error('This only runs on a local database.'); process.exit(1); }
process.env.PORT ||= '3107'; if (out) mkdirSync(out, { recursive: true });
const { server } = await import('./serve_crm.mjs'), { db, change } = await import('../api/_db.js'), H = `http://localhost:${process.env.PORT}`;
const d = await db(); assert.equal(+(await d.query(`select count(*) from docs`)).rows[0].count, 0, 'the database is not empty');
const ok = t => console.log('ok  ', t), errs = [], spec = JSON.parse(readFileSync(new URL('../public/sample.json', import.meta.url))).spec, nap = ms => new Promise(r => setTimeout(r, ms));
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const dev = async (w, h) => { const c = await b.newContext({ viewport: { width: w, height: h }, isMobile: w < 800, hasTouch: w < 800, acceptDownloads: true }); await c.route(/fonts\.g/, r => r.abort()); await c.route('**/api/quote*', r => { const u = new URL(r.request().url()); r.fulfill({ json: u.searchParams.get('find') ? { at: [-97.7, 30.3] } : { how: 'measured', sq: 20.4, range: [19.6, 21.3], year: 2021, test: { hit: .97 }, spec } }); }); const p = await c.newPage(); p.on('pageerror', e => errs.push(e.stack.slice(0, 400))); p.setDefaultTimeout(9000); return p; };
const pic = (p, n) => out && p.screenshot({ path: `${out}/${n}.png` }), press = (p, k, v) => p.evaluate(([k, v]) => { const x = document.createElement('button'); x.dataset[k] = v; document.body.append(x); x.click(); x.remove(); }, [k, v]);
const jobs = async () => (await d.query(`select k, v from docs where k like 'jobs/%' and v is not null order by k`)).rows.map(r => r.v), until = async (f, why) => { for (let i = 0; i < 60; i++) { const x = await f(); if (x) return x; await nap(250); } assert.fail(why); };
try {
  const p = await dev(1360, 850); await p.goto(H + '/crm/'); await p.waitForSelector('#gate'); assert.equal(await p.evaluate(() => typeof Kit), 'undefined'); await pic(p, 'gate'); ok('nothing opens before signing in');
  const t = (await fetch(H + '/api/crm?op=enter', { redirect: 'manual' })).headers.get('location'), one = await fetch(t, { redirect: 'manual' }), two = await fetch(t, { redirect: 'manual' }); assert.match(one.headers.get('set-cookie') || '', /HttpOnly; Secure; SameSite=Strict/); assert.equal(two.headers.get('set-cookie'), null); ok('a pass works once');
  const jar = one.headers.get('set-cookie').split(';')[0], api = (op, body, h = {}) => fetch(`${H}/api/crm?op=${op}`, { method: body ? 'POST' : 'GET', headers: { cookie: jar, ...(body ? { origin: H } : {}), ...h }, body: body && JSON.stringify(body) });
  assert.equal((await api('set', { k: 'jobs/x', v: {} }, { origin: 'https://evil.example' })).status, 403); assert.equal((await api('set', { k: 'other/x', v: {} })).status, 400); assert.equal((await fetch(H + '/api/book')).status, 404); ok('another site can’t save, odd names are refused, bookings are closed to strangers');

  await p.click('#gate .a'); await p.waitForSelector('#coF'); await p.fill('#c1', 'Test Roofing'); await p.fill('#c2', 'Sam'); await pic(p, 'setup'); await p.click('#coF .go'); await until(async () => (await d.query(`select 1 from docs where k = 'company/main'`)).rowCount, 'company saved'); ok('signs in and sets up a company');
  await press(p, 'sheet', 'add'); await p.fill('#n1', 'Pat Example'); await p.fill('#np', '5125550142'); await p.fill('#n2', '1 Example St, Austin, TX 78701'); await p.click('#nf .go');
  const j = await until(async () => (await jobs()).find(j => j.name === 'Pat Example' && j.sized), 'lead saved and measured'); assert.equal(j.size, 20); ok('a lead is saved, and its roof is measured with no helper');
  const m = await dev(390, 844); await m.goto(H + '/crm/'); await m.click('#gate .a'); await m.waitForSelector('#main h1, #main h2'); await until(async () => /Pat/.test(await m.textContent('body')), 'second device'); await pic(m, 'phone'); ok('the second device has the lead');

  /* a stage with a card */
  await p.evaluate(() => 0); const saved = { ...j, stage: 'quote', kind: 'cash', price: 17900, sent: 0, okd: 1, need: null, due: null }; await api('set', { k: 'jobs/' + j.id, v: saved }); const key = await until(async () => (await jobs())[0].card?.key, 'card key'); assert.match(key, /^[A-Za-z0-9]{24}$/); ok('the job gets its own card link');
  const raw = await (await fetch(`${H}/api/card?key=${key}`)).text(); for (const secret of ['5550142', 'Pat Example', j.id, '"log"', '"texts"', '"base"', key]) assert(!raw.includes(secret), 'the card gives away ' + secret); assert.equal(JSON.parse(raw).house.real, true); ok('the card’s answer holds no phone, notes or costs');
  const q0 = await jobs(); await api('set', { k: 'jobs/' + j.id, v: { ...q0[0], sent: 20000 } }); await until(async () => (await jobs())[0].card?.sent?.at(-1)?.k === 'quote', 'quote stage');
  const c = await dev(390, 844); await c.goto(`${H}/c/${key}`); await c.waitForSelector('#card h1'); await nap(2500); assert.match(await c.textContent('#card'), /17,900/); assert.equal(await c.evaluate(() => document.documentElement.scrollWidth), 390); await pic(c, 'card'); await c.click('[data-hue=harbor]'); await until(async () => (await jobs())[0].hue === 'harbor', 'color saved'); ok('the homeowner opens their card and picks a color');
  await until(() => p.evaluate(() => JSON.parse(localStorage['squared-crm-mine']).jobs[0].hue === 'harbor'), 'color in the CRM'); await nap(1500); assert.equal((await jobs())[0].hue, 'harbor'); ok('the CRM shows the color they picked');
  await press(p, 'open', j.id); await p.waitForTimeout(800); await p.click('[data-pane=card]'); await p.waitForTimeout(900); assert.match(await p.textContent('.cardt'), new RegExp('/c/' + key)); await pic(p, 'cardbox'); await p.click('#relink'); await p.click('#relink'); await until(async () => (await jobs())[0].card.key !== key, 'new key'); assert.equal((await fetch(`${H}/api/card?key=${key}`)).status, 404); ok('a new link stops the old one');

  /* photos */
  const jpg = Buffer.from(await p.evaluate(async () => { const k = document.createElement('canvas'); k.width = 90; k.height = 60; k.getContext('2d').fillRect(0, 0, 50, 50); return [...new Uint8Array(await (await new Promise(r => k.toBlob(r, 'image/jpeg'))).arrayBuffer())]; })); await p.keyboard.press('Escape'); await press(p, 'open', j.id); await p.waitForTimeout(600); await p.setInputFiles('.acts input[type=file]', { name: 'a.jpg', mimeType: 'image/jpeg', buffer: jpg });
  const pid = (await until(async () => (await jobs())[0].pics?.[0], 'photo saved')); assert.equal(pid.at, 'a'); assert.equal((await api('photo&id=' + pid.id)).headers.get('content-type'), 'image/jpeg'); assert.equal((await fetch(`${H}/api/crm?op=photo&id=${pid.id}`)).status, 401); ok('a photo is stored, and only the owner can see it');

  /* the sample never shows real customers, even on the owner's own device */
  const s = await p.context().newPage(); s.on('pageerror', e => errs.push(e.stack.slice(0, 400))); await s.goto(H + '/demo/'); await s.waitForSelector('#sh[open]'); await pic(s, 'hello'); await s.click('[data-hello=sample]'); await s.waitForTimeout(900); const words = await s.textContent('body'); assert(!/Pat|Test Roofing/.test(words)); assert.match(words, /Alder Ridge/); await press(s, 'sheet', 'menu'); await s.waitForTimeout(500); assert(!/Test Roofing/.test(await s.textContent('#sh'))); await pic(s, 'demo-menu'); await s.close(); ok('the sample shows only made-up customers');

  /* out */
  await p.keyboard.press('Escape'); await press(p, 'sheet', 'menu'); await p.click('#leave'); await p.waitForSelector('#gate'); assert.deepEqual(await p.evaluate(() => Object.keys(localStorage).filter(k => /mine|homes|inbox/.test(k))), []); ok('signing out clears this device'); assert.equal((await api('me')).status, 200); await api('out', {}); assert.equal((await api('me')).status, 401); ok('a signed-out session is dead');
  assert.equal((await jobs()).length, 1); console.log('page errors:', errs); process.exitCode = errs.length ? 1 : 0;
} catch (e) { console.error('FAILED', e.stack.slice(0, 900), errs); process.exitCode = 1; }
await b.close(); server.close(); process.exit();
