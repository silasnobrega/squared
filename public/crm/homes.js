/* homes.js: the real house at each lead's address. This site's own /api/quote measures the roof from public laser scans and maps, and the finished house is kept in the database.
   Saved at houses/<key> {how:'measured'|'rough', sq, year, spec} or {err}. Houses are kept on this device too, apart from the jobs, because each is 10 to 25 KB. */
(function (root) {
  const KEY = 'squared-homes', KEEP = 120;
  const clean = a => String(a || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const keyOf = a => { let x = 0xdeadbeef, y = 0x41c6ce57; for (const c of clean(a)) { const k = c.charCodeAt(0); x = Math.imul(x ^ k, 2654435761); y = Math.imul(y ^ k, 1597334677); } x = Math.imul(x ^ x >>> 16, 2246822507) ^ Math.imul(y ^ y >>> 13, 3266489909); y = Math.imul(y ^ y >>> 16, 2246822507) ^ Math.imul(x ^ x >>> 13, 3266489909); return 'h' + (4294967296 * (2097151 & y) + (x >>> 0)).toString(36).padStart(11, '0'); };
  /* enough to look for: a house number and street, then a ZIP or a town. Commas are optional, as people type it. */
  const TYPE = /^(st|street|ave?|avenue|rd|road|ln|lane|dr|drive|ct|court|cir|circle|blvd|boulevard|pl|place|ter|terrace|hwy|highway|pkwy|parkway|trl|trail|way|sq|square)$/;
  const full = a => { const t = String(a || '').replace(/,?\s*\b(usa|us|united states)\.?\s*$/i, ''), w = clean(t).split(' '); if (!/^\d+[a-z]?$/.test(w[0]) || w.length < 3) return false; if (/\b\d{5}(-\d{4})?\s*$/.test(t) && w.length > 2) return true; const k = w.findIndex((x, i) => i > 1 && TYPE.test(x)); return k > 0 ? w.length > k + 1 : w.length > 3; };
  const OFF = KEY + '-off', shy = v => { try { if (v === undefined) return localStorage.getItem(OFF) === '1'; if (v) localStorage.setItem(OFF, '1'); else localStorage.removeItem(OFF); } catch { /* asks again next time */ } return false; };
  const M = new Map(), wait = new Map(), off = new Map(), specs = new Map(), met = new Set(), seen = new Set(), NOW = 6; let hear = () => { }, queue = new Map(), timer = 0, stop = '';
  const sound = s => s && s.real && Array.isArray(s.real.facets) && s.real.facets.length && s.real.facets.every(f => Array.isArray(f.pts) && f.pts.every(p => p.length === 3 && p.every(Number.isFinite))) && Number.isFinite(s.L) && Number.isFinite(s.W);
  const take = (k, d) => { M.delete(k); M.set(k, { addr: d.addr, how: d.how, sq: +d.sq || 0, range: Array.isArray(d.range) && d.range.length === 2 && d.range.every(Number.isFinite) ? d.range : null, year: +d.year || 0, many: d.many ? 1 : 0, v: +d.v || 1, err: d.err || '', why: d.test && d.test.why || d.why || '', spec: typeof d.spec === 'string' ? d.spec : '' }); specs.delete(k); };
  try { const d = JSON.parse(localStorage.getItem(KEY)) || {}; (d.have || []).forEach(([k, v]) => take(k, v)); (d.wait || []).forEach(([k, a, t]) => wait.set(k, { addr: a, t })); } catch { /* starts empty */ }
  const save = () => { for (let n = KEEP; n > 4; n = n >> 1) try { localStorage.setItem(KEY, JSON.stringify({ have: [...M].slice(-n), wait: [...wait].map(([k, w]) => [k, w.addr, w.t]) })); return; } catch { /* storage is full: keep fewer */ } };
  const use = n => root.claude?.use ? Promise.race([root.claude.use(n), new Promise(r => setTimeout(r, 20000, null))]).catch(() => null) : Promise.resolve(null);
  function spec(addr) { const k = keyOf(addr), h = M.get(k); if (!h || !h.spec || h.how !== 'measured') return null; /* a roof that failed its test is never drawn as theirs */ if (!specs.has(k)) { let s = null; try { s = JSON.parse(h.spec); } catch { } specs.set(k, sound(s) ? s : null); } return specs.get(k); }
  function done(k, d) { const w = wait.get(k); take(k, d); wait.delete(k); off.get(k)?.(); off.delete(k); save(); hear(k, w?.addr || d.addr); }
  async function watch(k) { if (off.has(k)) return; off.set(k, () => { }); const db = await use('db'); if (!db || !wait.has(k)) { off.delete(k); return; } off.set(k, db.doc('houses/' + k).onSnapshot(s => { if (s.exists && wait.has(k)) { done(k, s.data()); db.doc('asked/' + k).delete().catch(() => { }); } }, () => off.delete(k)) || (() => { })); }
  async function flush() {
    const L = [...queue]; queue = new Map(); if (!L.length) return; const fail = why => { stop = why; L.forEach(([k]) => { wait.delete(k); }); save(); hear(); };
    const db = await use('db'); if (!db) return fail('view'); let fresh = 0;
    for (const [k, a] of L) { try { const s = await db.doc('houses/' + k).get(); if (s.exists && !(s.data().err && a.again)) { done(k, s.data()); continue; } if (s.exists) await db.doc('houses/' + k).delete(); await db.doc('asked/' + k).set({ addr: a.addr, t: Date.now() }); fresh++; watch(k); } catch { wait.delete(k); } }
    save(); hear(); if (!fresh) return;
    const left = await direct(L.filter(([k]) => wait.has(k)), db); if (!left.length) return; L.splice(0, L.length, ...left);
fail('again');
  }
  /* the quote page's own server measures it in seconds. What it can't do now is left for another try. */
  async function direct(L, db) {
    const left = [], Q = [...L]; let out = !root.Inbox; const one = async () => { for (let t; t = Q.shift();) { const [k, a] = t; if (out) { left.push(t); continue; }
      try { const f = (await root.Inbox.ask('quote?find=' + encodeURIComponent(a.addr))).data; let d = f; if (f.at) d = (await root.Inbox.ask(`quote?house=${encodeURIComponent(a.addr)}&at=${f.at.join()}&points=0&v=9`)).data; else if (!f.err) throw Error('no answer');
        if (d.err && /try again|busy|did not load/i.test(d.err)) throw Error(d.err); await store(db, k, a.addr, d); done(k, (await db.doc('houses/' + k).get()).data()); await db.doc('asked/' + k).delete(); }
      catch (e) { if (['not_granted', 'server_not_connected', 'none', 'denied', 'revoked', 'tool_not_found'].includes(e?.code)) out = true; if (wait.has(k)) left.push(t); } } };
    await Promise.all([one(), one()]); return left;
  }
  const store = (db, k, addr, h) => { const { spec: s, points, ms, scan, at, ...r } = h; return db.doc('houses/' + k).set(JSON.parse(JSON.stringify({ addr: String(addr).slice(0, 160), v: NOW, ...r, ...(s && h.how === 'measured' ? { spec: typeof s === 'string' ? s : JSON.stringify(s) } : {}) }))); };
  /* a house kept here from before the helper learned more: see if a better one has been drawn since */
  async function fresher(list) { const L = [...new Set(list.map(keyOf))].filter(k => M.has(k) && M.get(k).v < NOW && !seen.has(k)).slice(0, 60); if (!L.length) return; L.forEach(k => seen.add(k)); const db = await use('db'); if (!db) return; let n = 0; for (const k of L) { const s = await db.doc('houses/' + k).get().catch(() => null); if (s?.exists && (+s.data().v || 1) > M.get(k).v) { take(k, s.data()); n++; } } if (n) { save(); hear(); } }
  root.Homes = {
    key: keyOf, full, spec, get: a => M.get(keyOf(a)) || null, tag: a => spec(a) ? keyOf(a) + 'v' + M.get(keyOf(a)).v : '', set onready(f) { hear = f; },
    /* ''  no address; 'zip' not enough to find it; 'wait' being measured; 'ok'; 'rough' found, but the scan can't confirm the roof; 'err'; 'stop' it could not start; 'new' never asked */
    state(a) { if (!clean(a)) return ''; const k = keyOf(a), h = M.get(k), w = wait.get(k); if (h) return h.err ? 'err' : h.how === 'rough' ? 'rough' : spec(a) ? 'ok' : 'err'; if (w) return Date.now() - w.t > 12e5 ? 'late' : 'wait'; return full(a) ? stop ? 'stop' : 'new' : 'zip'; },
    why: () => stop,
    /* a house that came with a booking */
    async give(addr, h) { const k = keyOf(addr), db = await use('db'); if (!db || !full(addr) || !h?.spec) return; const s = await db.doc('houses/' + k).get(); if (!s.exists || s.data().err) await store(db, k, addr, h); take(k, (await db.doc('houses/' + k).get()).data()); save(); },
    want(list, again) { let n = 0; for (const a of [].concat(list)) { const k = keyOf(a); if (!full(a) || (wait.has(k) || M.has(k)) && !again) continue; if (again) { M.delete(k); } wait.set(k, { addr: String(a).slice(0, 160), t: Date.now() }); queue.set(k, { addr: String(a).slice(0, 160), again }); n++; } if (n) { save(); clearTimeout(timer); timer = setTimeout(flush, 1200); } return n; },
    /* houses other devices already have, ones still on their way, and leads that never got one (unless the person said no to the helper) */
    async meet(list) { [...wait.keys()].forEach(watch); fresher(list); const L = [...new Set(list.filter(a => full(a) && !M.has(keyOf(a)) && !wait.has(keyOf(a)) && !met.has(keyOf(a))))].slice(0, 60); L.forEach(a => met.add(keyOf(a))); if (!L.length) return; const db = await use('db'); if (!db) return; let n = 0; const miss = []; for (const a of L) { const s = await db.doc('houses/' + keyOf(a)).get().catch(() => 0); if (s?.exists) { take(keyOf(a), s.data()); n++; } else if (s) miss.push(a); } if (n) { save(); hear(); } if (miss.length && !shy() && root.Homes.want(miss)) hear(); },
  };
})(window);
