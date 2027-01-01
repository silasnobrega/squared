/* inbox.js: roof checks people book on the quote page become leads here. The page asks this site's own server for the list, with the owner's sign-in.
   Each booking has a fixed id, and that id is the lead's id. taken/<id> in the database remembers the ones already brought in, so a deleted lead stays deleted and two devices never add one twice.
   Everything in a booking was typed by a stranger, so it is cut to size and checked here too. */
(root => {
  const KEY = 'squared-inbox', EVERY = 3e5, DB = 'inbox/state';
  const use = n => root.claude?.use ? Promise.race([root.claude.use(n), new Promise(r => setTimeout(r, 20000, null))]).catch(() => null) : Promise.resolve(null), nap = ms => new Promise(r => setTimeout(r, ms));
  const mem = (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } })(), keep = o => { Object.assign(mem, o); try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch { /* this session only */ } };
  /* one GET from this site's own server: {status, data}. The booking list answers only a signed-in owner. */
  async function ask(path) {
    const r = await fetch('/api/' + path, { cache: path.startsWith('book') ? 'no-store' : 'default' }), d = await r.json().catch(() => null); if (!d || typeof d !== 'object') throw Object.assign(Error('no answer'), { code: 'empty' }); return { status: r.status, data: d };
  }
  const line = (v, n) => typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n) : '', num = (v, hi) => typeof v === 'number' && v >= 0 && v <= hi ? v : null;
  const plain = (v, d = 0) => v == null || typeof v === 'boolean' || (typeof v === 'number' ? Number.isFinite(v) : typeof v === 'string' ? /^[\w .,-]{0,40}$/.test(v) : d < 9 && (Array.isArray(v) ? v : Object.values(v)).every(x => plain(x, d + 1)));
  const WHY = { leak: 'Leak', storm: 'Storm damage', old: 'Old roof', price: 'Wants a price' }, AT = { morning: '09:00', afternoon: '13:00', evening: '17:00' };
  function read(b) { // a booking as the CRM wants it, or null
    if (!b || typeof b !== 'object' || !/^web_[a-z0-9_-]{6,40}$/i.test(b.id || '') || !line(b.name, 80)) return null; const q = b.quote, h = b.house, low = num(q?.low, 5e6), high = num(q?.high, 5e6);
    return { id: b.id, t0: Date.parse(b.at) || Date.now(), name: line(b.name, 80), phone: line(b.phone, 30), email: /^[^\s@"']+@[^\s@"']+\.[^\s@"']+$/.test(b.email || '') ? line(b.email, 120) : '', addr: line(b.addr, 160), issue: WHY[b.reason] || '', kind: b.reason === 'storm' ? 'claim' : 'cash', when: AT[b.when] ? b.when : '', at: AT[b.when] || '10:00',
      saw: low == null || high == null ? null : { total: num(q.total, 5e6), low, high, sq: num(q.squares, 5000), shingle: q.shingle === 'impact' ? 'impact' : 'arch', color: /^[a-z]{3,12}$/.test(q.color) ? q.color : 'charcoal', at: Date.parse(b.at) || Date.now() },
      house: h && ['measured', 'rough'].includes(h.how) && plain(h) && JSON.stringify(h).length < 2e5 ? h : null };
  }
  let busy = false, clock = 0, o = null; const added = new Set(), OFF = ['not_granted', 'server_not_connected', 'denied', 'revoked'];
  async function run() {
    if (busy || !o?.ready()) return; busy = true; let n = 0;
    try {
      const db = await use('db'); if (!db) return; const st = await db.doc(DB).get(); let cur = st.exists ? String(st.data().cursor || '') : '';
      for (let page = 0; page < 20; page++) {
        const r = await ask('book' + (cur ? '?after=' + encodeURIComponent(cur) : '')), L = r.data.bookings; if (r.status !== 200 || !Array.isArray(L)) throw Object.assign(Error(r.data.err || 'no list'), { code: 'list' });
        keep({ off: '', last: Date.now() }); let all = true;
        for (const raw of L) {
          const b = read(raw); if (!b || b.name === 'Test Booking') continue; const T = db.doc('taken/' + b.id), J = db.doc('jobs/' + b.id);
          if ((await T.get()).exists) continue;
          if (!o.has(b.id) && !added.has(b.id) && !(await J.get()).exists) { if (!o.ready()) { all = false; break; } if (b.house) await root.Homes?.give(b.addr, b.house).catch(() => { }); added.add(b.id); o.add(b); n++; }
          let there = false; for (let i = 0; i < 12 && !(there = (await J.get()).exists) && o.has(b.id); i++) await nap(1000); // the lead has to be saved before its booking is marked as brought in
          if (there || !o.has(b.id)) await T.set({ t: Date.now() }); else all = false;
        }
        if (!all) break; const next = String(r.data.cursor || cur); if (next !== cur) { await db.doc(DB).set({ cursor: next }); cur = next; } if (!r.data.more) break;
      }
    } catch (e) { keep({ off: OFF.includes(e?.code) ? 'ask' : e?.code === 'none' ? 'view' : 'late', last: Date.now() }); } finally { busy = false; o.done(n); }
  }
  root.Inbox = {
    ask, read,
    /* o: {ready() the real company is open and in step with the database, has(id), add(booking), done(how many)} */
    start(x) { o = x; if (clock) return; const go = () => { if (document.hidden || mem.off === 'ask' || Date.now() - (mem.last || 0) < EVERY - 5000) return; run(); }; clock = setInterval(go, 30000); setTimeout(() => { if (mem.off !== 'ask' && Date.now() - (mem.last || 0) > 6e4) run(); }, 4000); document.addEventListener('visibilitychange', go); },
    now() { keep({ off: '' }); return run(); },
    /* '' working, 'ask' the person has to allow it, 'late' it did not answer, 'view' not available here */
    state: () => mem.off || '', last: () => mem.last || 0,
  };
})(window);
