/* node tools/check_paths.js [phone]: walks every way between the screens, with the real animation running, and makes sure each one starts clean.
   Needs `python tools/serve.py` running, and Playwright. It uses the sample house for every address, so nothing is looked up. */
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), S = JSON.parse(fs.readFileSync(path.join(__dirname, '../public/sample.json'))), phone = process.argv[2] === 'phone';
const good = { ...S, how: 'measured', test: { hit: .95, n: 200 }, year: 2020, sq: 30 }, rough = { ...good, how: 'rough', test: { why: 'fit' } }, A = '1 Oak St, Austin, TX 78701', B = '2 Elm St, Boston, MA 02108', R = '3 Rough Rd, Austin, TX 78701', BAD = '4 Nowhere Ln, Austin, TX 78701';
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }); let bad = 0, ran = 0;
  const open = async () => { const c = await b.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 640, height: 480 } }), p = await c.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
    await p.addInitScript(() => { let f; Object.defineProperty(window, 'Stage', { get: () => f && (h => window.__s = f(h)), set: v => { f = v; } }); });
    await p.route('**/api/quote*', async r => { const q = new URL(r.request().url()).searchParams; await new Promise(k => setTimeout(k, 150)); const a = q.get('find') || q.get('house'); await r.fulfill({ json: a === BAD ? { err: 'We could not find that address.' } : q.get('find') ? { at: [-97.7, 30.3] } : a === R ? rough : good }).catch(() => { }); }); await p.route('**/api/book', r => r.fulfill({ json: { ok: true } })); await p.goto('http://localhost:3000/'); await p.waitForFunction(() => window.__s?.state.mesh); return p; };
  const go = async (p, a) => { await p.fill('#addr', a); await p.keyboard.press('Enter'); }, tab = (p, t) => p.click(`[data-tab=${t}]`), result = p => p.waitForSelector('#dock .go', { timeout: 15000 }), wait = (p, ms) => p.waitForTimeout(ms), home = p => p.click('#home'), change = p => p.click('#where button');
  const state = p => p.evaluate(() => ({ ...window.__s.state, view: document.body.dataset.view, dialog: !!document.querySelector('dialog[open]'), dock: !document.querySelector('#dock').hidden, h1: document.querySelector('#big').textContent, oops: !document.querySelector('#oops').hidden, hash: decodeURIComponent(location.hash.slice(1)), tab: document.querySelector('[role=tab][aria-selected=true]')?.dataset.tab, book: !!document.querySelector('#book') }));
  const HOME = { view: 'start', day: 1, mode: 'hero', raw: false, lift: 0, plan: 0, line: 0, focus: 0, yaw: -32, pitch: 9, tags: 0, edge: -1, mesh: true, formed: 1, loose: 0, show: 1, dialog: false, dock: false, h1: 'Price a new roof', big: 'Price a new roof', hash: '', oops: false, book: false };
  const HOUSE = { view: 'result', day: 1, mode: 'hero', raw: false, lift: 0, plan: 0, line: 0, focus: 0, tags: 0, edge: -1, mesh: true, formed: 1, show: 1, dialog: false, dock: true, tab: 'design', book: false, oops: false };
  const PRICE = { ...HOUSE, mode: 'layers', lift: 1, tags: 4, tab: 'price' }, PLAN = { ...HOUSE, mode: 'plan', lift: 0, plan: 1, line: 1, tags: undefined, tab: 'measure' }, ROUGH = { view: 'result', mode: 'hero', raw: true, mesh: false, lift: 0, plan: 0, tags: 0, dock: true };
  const book = async p => { await go(p, A); await result(p); await p.click('[data-act=book]'); await p.fill('#book [name=name]', 'Test Person'); await p.fill('#book [name=phone]', '5125550142'); await p.click('#book .go'); await p.waitForSelector('#sent'); };
  const P = {
    'price, then home': [async p => { await go(p, A); await result(p); await tab(p, 'price'); await wait(p, 900); await home(p); }, HOME],
    'price, then Change': [async p => { await go(p, A); await result(p); await tab(p, 'price'); await wait(p, 900); await change(p); }, HOME],
    'price, then browser back': [async p => { await go(p, A); await result(p); await tab(p, 'price'); await wait(p, 900); await p.goBack(); }, HOME],
    'open price lines, then browser back': [async p => { await go(p, A); await result(p); await tab(p, 'price'); await p.click('[data-act=lines]'); await p.goBack(); }, HOME],
    'measurements with an edge lit, then home': [async p => { await go(p, A); await result(p); await tab(p, 'measure'); await p.click('[data-pick=eave]'); await wait(p, 500); await home(p); }, HOME],
    'booking open, then browser back': [async p => { await go(p, A); await result(p); await p.click('[data-act=book]'); await p.goBack(); }, HOME],
    'home while the scan is forming': [async p => { await go(p, A); await wait(p, 1500); await home(p); }, HOME],
    'browser back while loading': [async p => { await go(p, A); await wait(p, 120); await p.goBack(); }, HOME],
    'home during the sweep': [async p => { await go(p, A); await result(p); await wait(p, 300); await home(p); }, HOME],
    'home as the trees grow': [async p => { await go(p, A); await result(p); await wait(p, 3200); await home(p); }, HOME],
    'color and impact rated, then home': [async p => { await go(p, A); await result(p); await p.click('[data-color="5"]'); await tab(p, 'price'); await p.click('[data-kind="1"]'); await wait(p, 100); await home(p); }, HOME],
    'failed address from home': [async p => { await go(p, BAD); await p.waitForSelector('#oops:not([hidden])'); }, { ...HOME, oops: true }],
    'failed address after price': [async p => { await go(p, A); await result(p); await tab(p, 'price'); await change(p); await go(p, BAD); await p.waitForSelector('#oops:not([hidden])'); }, { ...HOME, oops: true }],
    'rough roof, then home': [async p => { await go(p, R); await result(p); await wait(p, 600); await home(p); }, HOME],
    'price, then a second address': [async p => { await go(p, A); await result(p); await tab(p, 'price'); await wait(p, 600); await change(p); await go(p, B); await result(p); }, { ...HOUSE, hash: B }],
    'second address, then back twice, then forward': [async p => { await go(p, A); await result(p); await change(p); await go(p, B); await result(p); await p.goBack(); await wait(p, 300); await p.goBack(); await wait(p, 300); await p.goForward(); await p.goForward(); await wait(p, 300); await result(p); }, { ...HOUSE, hash: B }],
    'back from home to the house': [async p => { await go(p, A); await result(p); await tab(p, 'price'); await change(p); await p.goBack(); await wait(p, 200); await result(p); }, { ...HOUSE, hash: A }],
    'price, then a rough roof': [async p => { await go(p, A); await result(p); await tab(p, 'price'); await change(p); await go(p, R); await result(p); }, ROUGH],
    'rough roof, then a good one': [async p => { await go(p, R); await result(p); await change(p); await go(p, A); await result(p); }, HOUSE],
    'price the moment it appears': [async p => { await go(p, A); await result(p); await tab(p, 'price'); }, PRICE],
    'measurements the moment it appears': [async p => { await go(p, A); await result(p); await tab(p, 'measure'); }, PLAN],
    'quick tabs, ending on price': [async p => { await go(p, A); await result(p); for (const t of ['price', 'measure', 'design', 'measure', 'price']) { await tab(p, t); await wait(p, 120); } }, PRICE],
    'quick tabs, ending on design': [async p => { await go(p, A); await result(p); for (const t of ['measure', 'price', 'design']) { await tab(p, t); await wait(p, 120); } }, HOUSE],
    'booked, then price': [async p => { await book(p); await p.click('#book .go'); await tab(p, 'price'); }, PRICE],
    'booked, then browser back': [async p => { await book(p); await p.goBack(); }, HOME],
    'night during the sweep, then price': [async p => { await go(p, A); await result(p); await p.click('#night'); await wait(p, 300); await tab(p, 'price'); }, { ...PRICE, day: 0 }],
    'night kept after a reload, then day': [async p => { await p.click('#night'); await wait(p, 400); await p.reload(); await p.waitForFunction(() => window.__s?.state.mesh && window.__s.state.day === 0 && document.documentElement.classList.contains('night')); await p.click('#night'); }, HOME],
    'night and back in a hurry, then home': [async p => { await go(p, A); await result(p); for (let i = 0; i < 4; i++) { await p.click('#night'); await wait(p, 150); } await home(p); }, HOME],
    'book, cancel, price': [async p => { await go(p, A); await result(p); await p.click('[data-act=book]'); await p.click('[data-act=cancel]'); await tab(p, 'price'); }, PRICE],
  };
  const todo = Object.entries(P).filter(([n]) => !process.argv[3] || n.includes(process.argv[3])), run = async () => { while (todo.length) { const [name, [f, want]] = todo.shift(), p = await open(); let off = ['did not finish'], got; ran++;
    try { await f(p); for (let i = 0; i < 90; i++) { got = await state(p); off = Object.entries(want).filter(([k, v]) => v !== undefined && !(typeof v === 'number' ? Math.abs(got[k] - v) < .02 : got[k] === v)).map(([k, v]) => `${k} is ${got[k]}, not ${v}`); if (!off.length && !got.playing.length) break; await wait(p, 250); } } catch (e) { off = [e.message.split('\n')[0]]; }
    if (got && !(got.gap > 0)) off.push(`the house covers the words by ${Math.round(-got.gap)} pixels`);
    off.push(...p.errs); if (off.length) bad++; console.log(off.length ? 'BAD' : 'ok ', name, off.join('; ')); await p.context().close(); } };
  await Promise.all([run(), run(), run(), run()]); console.log(`${ran - bad} of ${ran} paths are clean`); await b.close(); process.exit(bad ? 1 : 0);
})();
