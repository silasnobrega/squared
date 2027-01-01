/* cloud.js: what the CRM stands on when it runs on this site.
   The CRM asks for saving, photos and downloads through window.claude.use(name). Here they come from /api/crm, behind the owner's sign-in.
   On /demo/ there is no sign-in and nothing is sent: the same calls keep things in memory, and only the sample company opens.
   It also draws the sign-in screen, and starts the CRM's own scripts once the person is in. */
(() => {
  const SITE = window.SITE = document.documentElement.dataset.site === 'crm' ? 'crm' : 'demo', API = '/api/crm?op=', copy = v => v === undefined ? undefined : JSON.parse(JSON.stringify(v));
  const snap = (id, v) => ({ id, exists: v !== undefined && v !== null, data: () => copy(v) ?? undefined, metadata: { fromCache: false, hasPendingWrites: false } }), last = k => k.split('/').pop();

  /* ---------- the server ---------- */
  async function api(op, body, raw) {
    let r; try { r = await fetch(API + op, body === undefined ? { cache: 'no-store' } : { method: 'POST', body: raw ? body : JSON.stringify(body), headers: { 'content-type': raw ? 'image/jpeg' : 'application/json' } }); } catch { throw Object.assign(Error('offline'), { code: 'offline' }); }
    const d = await r.json().catch(() => ({})); if (r.ok) return d;
    if (r.status === 401) gate('in', d.enter); throw Object.assign(Error(d.err || 'server'), { code: d.code || 'server', enter: d.enter });
  }

  /* ---------- the database: one numbered feed of what changed, asked for every few seconds while the page is in view ---------- */
  const have = new Map(), cols = new Map(), docs = new Map(); let seen = 0, first = false, timer = 0, asking = null, slow = 1;
  const tellCol = (c, f) => f({ docs: [...have].filter(([k, x]) => k.startsWith(c + '/') && x.v != null).map(([k, x]) => snap(last(k), x.v)), metadata: { fromCache: false, hasPendingWrites: false } }), tellDoc = (k, f) => f(snap(last(k), have.get(k)?.v));
  const put = (k, v, seq) => { const x = have.get(k); if (x && x.seq >= seq) return false; have.set(k, { v, seq }); return true; };
  async function feed() {
    const hit = new Set(); let d;
    do { d = await api('feed&since=' + seen); for (const [k, v, seq] of d.rows) { if (put(k, v, seq)) hit.add(k); seen = Math.max(seen, seq); } } while (d.more);
    const fresh = !first; first = true; for (const [c, s] of cols) if (fresh || [...hit].some(k => k.startsWith(c + '/'))) s.forEach(f => tellCol(c, f)); for (const [k, s] of docs) if (fresh || hit.has(k)) s.forEach(f => tellDoc(k, f));
  }
  const poll = () => { clearTimeout(timer); if (document.hidden || !cols.size && !docs.size) return; asking ||= feed().then(() => { slow = 1; }, () => { slow = Math.min(slow * 2, 12); }).finally(() => { asking = null; clearTimeout(timer); timer = setTimeout(poll, 5000 * slow); }); };
  document.addEventListener('visibilitychange', poll);
  const live = k => k.startsWith('jobs/') || k === 'company/main';
  const cloud = {
    collection: c => ({ onSnapshot(f) { const s = cols.get(c) || cols.set(c, new Set()).get(c); s.add(f); if (first) setTimeout(() => s.has(f) && tellCol(c, f), 0); poll(); return () => s.delete(f); } }),
    doc: k => ({
      async get() { return snap(last(k), (await api('doc&k=' + encodeURIComponent(k))).v); },
      async set(v) { const r = await api('set', { k, v }); if (live(k)) put(k, copy(r.v || v), r.seq); if (r.v) setTimeout(() => cols.get(k.split('/')[0])?.forEach(f => tellCol(k.split('/')[0], f)), 60); }, /* r.v: the server added something, such as a visit time the homeowner picked */
      async delete() { const r = await api('del', { k }); if (live(k)) put(k, null, r.seq); },
      onSnapshot(f) {
        if (live(k)) { const s = docs.get(k) || docs.set(k, new Set()).get(k); s.add(f); if (first) setTimeout(() => s.has(f) && tellDoc(k, f), 0); poll(); return () => s.delete(f); }
        let on = true; const ask = async () => { if (!on) return; if (!document.hidden) try { const x = await cloud.doc(k).get(); if (on) f(x); } catch { /* asks again */ } if (on) setTimeout(ask, 6000); }; ask(); return () => { on = false; };
      },
    }),
  };
  window.officeRun = () => api('run', {});
  const box = new Map(), memory = { doc: k => ({ get: async () => snap(last(k), box.get(k)), set: async v => void box.set(k, copy(v)), delete: async () => void box.delete(k), onSnapshot(f) { f(snap(last(k), box.get(k))); return () => { }; } }), collection: () => ({ onSnapshot: () => () => { } }) };

  const downloads = { async save({ filename, data }) { const u = URL.createObjectURL(new Blob([data])), a = document.createElement('a'); a.href = u; a.download = filename; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); } };
  const assets = { upload: async b => ({ id: (await api('photo', b, true)).id }), delete: id => api('unphoto', { id }) };
  const give = SITE === 'crm' ? { db: cloud, assets, downloads } : { db: memory, downloads };
  window.claude = { use: async n => give[n] || null };

  /* ---------- in and out ---------- */
  const css = `#gate{position:fixed;inset:0;z-index:99999;background:#fff;color:#0a0a0a;display:grid;place-items:center;padding:24px;font:17px/1.5 Geist,"Helvetica Neue",Arial,sans-serif}#gate>div{width:min(400px,100%);display:grid;gap:14px}#gate i{width:40px;height:40px;background:#1f5bff}#gate h1{font-size:32px;line-height:1.12;letter-spacing:-.025em;font-weight:500;margin:6px 0 0}#gate p{margin:0;color:#3d3d3d}#gate a,#gate button{display:flex;align-items:center;justify-content:center;min-height:52px;border:0;border-radius:8px;font:inherit;font-weight:500;text-decoration:none;cursor:pointer}#gate .a{background:#0a0a0a;color:#fff}#gate .b{background:#f0f0f0;color:#0a0a0a}#gate :focus-visible{outline:2px solid #0a0a0a;outline-offset:2px}`;
  function gate(kind, enter) {
    document.getElementById('gate')?.remove(); if (!document.getElementById('gate-css')) { const s = document.createElement('style'); s.id = 'gate-css'; s.textContent = css; document.head.append(s); }
    const g = document.createElement('div'), again = location.search === '?again'; g.id = 'gate'; g.setAttribute('role', 'dialog'); g.setAttribute('aria-label', 'Sign in');
    const ok = typeof enter === 'string' && /^https?:\/\//.test(enter);
    g.innerHTML = kind === 'in' ? `<div><i></i><h1>${again ? 'That sign-in ran out' : 'Sign in to your CRM'}</h1><p>It opens with your own Vercel account, so there’s no extra password.</p><a class="a" href="#">Sign in with Vercel</a><a class="b" href="/demo/">Look around the sample company</a></div>` : `<div><i></i><h1>The CRM didn’t load</h1><p>${kind === 'off' ? 'Its database isn’t connected here.' : 'Check your connection, then try again. Your customers are safe.'}</p><button class="a">Try again</button><a class="b" href="/demo/">Look around the sample company</a></div>`;
    if (kind === 'in') { if (ok) g.querySelector('.a').href = enter; } else g.querySelector('.a').onclick = () => location.reload();
    document.body.append(g); g.querySelector('.a').focus({ preventScroll: true });
  }
  /* Signing out takes the customers off this device too. */
  const MINE = ['squared-crm-mine', 'squared-crm-mine-sync', 'squared-crm-mode', 'squared-homes', 'squared-homes-off', 'squared-inbox'];
  window.signOut = async () => { await api('out', {}).catch(e => { if (e.code !== 'signed_out') throw e; }); onbeforeunload = null; window.LEFT = true; MINE.forEach(k => localStorage.removeItem(k)); await new Promise(r => { const d = indexedDB.deleteDatabase('squared-pics'); d.onsuccess = d.onerror = d.onblocked = r; }); location.replace('/crm/'); };

  const run = () => ['desk', 'kit', 'motion', 'own', 'inbox', 'homes', 'places', 'card', 'app'].forEach(n => { const s = document.createElement('script'); s.src = `/crm/${n}.js`; s.async = n === 'own'; document.body.append(s); });
  if (SITE === 'demo') return run();
  api('me').then(d => { if (location.search) history.replaceState(null, '', '/crm/'); window.COMPANY = d.company; window.OFFICE = d.office || {}; run(); }, e => { if (e.code !== 'signed_out') gate(e.code === 'off' ? 'off' : 'net'); });
})();
