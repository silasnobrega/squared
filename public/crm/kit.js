/* kit.js: the parts of the CRM that touch the outside world.
   Dates, photos, saving across devices, PDFs, spreadsheets and phone links. No screens in here. */
(function (root) {
  const DAY = 864e5, use = n => root.claude?.use ? root.claude.use(n).catch(() => null) : Promise.resolve(null);
  const esc = t => String(t ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');

  /* ---------- dates: one whole number per calendar day, in the viewer's own time zone ---------- */
  const num = (d = new Date()) => Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY);
  const fmt = (n, o) => new Date(n * DAY).toLocaleDateString('en-US', { timeZone: 'UTC', ...o });
  const dow = n => new Date(n * DAY).getUTCDay(), off = n => dow(n) === 0 || dow(n) === 6;
  function work(n, k) { const s = Math.sign(k); let left = Math.abs(k); while (left) { n += s; if (!off(n)) left--; } return n; }
  const iso = n => new Date(n * DAY).toISOString().slice(0, 10), fromIso = t => /^\d{4}-\d\d-\d\d$/.test(t) ? Math.floor(Date.parse(t + 'T00:00:00Z') / DAY) : null;
  const clock = t => { const [h, m] = String(t || '10:00').split(':').map(Number); return `${h % 12 || 12}${m ? ':' + String(m).padStart(2, '0') : ''} ${h < 12 ? 'am' : 'pm'}`; };

  /* ---------- phone and map links. They can fail inside a frame, so the text is always copied too ---------- */
  const digits = p => { const d = String(p || '').replace(/\D/g, ''); return d.length === 10 ? '+1' + d : d.length === 11 && d[0] === '1' ? '+' + d : d.length > 6 ? d : ''; };
  const phone = p => { const d = digits(p).replace(/^\+1/, ''); return d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : String(p || ''); };
  const sms = (p, t) => `sms:${digits(p)}?&body=${encodeURIComponent(t)}`, map = a => 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(a);
  const touch = matchMedia('(pointer:coarse)').matches;
  const copy = t => navigator.clipboard?.writeText(t).then(() => true, () => false) ?? Promise.resolve(false);

  /* ---------- photos: shrunk, then stored with the artifact, or in this browser when that isn't possible ---------- */
  let idb = null; const urls = new Map();
  const open = () => idb = idb || new Promise((ok, no) => { const r = indexedDB.open('squared-pics', 1); r.onupgradeneeded = () => r.result.createObjectStore('p'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  const box = async (mode, f) => { const d = await open(); return new Promise((ok, no) => { const r = f(d.transaction('p', mode).objectStore('p')); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }); };
  async function shrink(file, max = 1600) {
    const u = URL.createObjectURL(file); try {
      const i = new Image(); i.src = u; await i.decode(); const k = Math.min(1, max / Math.max(i.naturalWidth, i.naturalHeight)), c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(i.naturalWidth * k)); c.height = Math.max(1, Math.round(i.naturalHeight * k)); c.getContext('2d').drawImage(i, 0, 0, c.width, c.height);
      return await new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error('no image')), 'image/jpeg', .82));
    } finally { URL.revokeObjectURL(u); }
  }
  const pics = {
    async add(file, shared) {
      const b = await shrink(file), A = shared && await use('assets');
      if (A) { const r = await A.upload(b); return { id: r.id, at: 'a' }; }
      const id = 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); await box('readwrite', s => s.put(b, id)); urls.set(id, URL.createObjectURL(b)); return { id, at: 'l' };
    },
    async url(p) { if (p.at === 'a') return /^[\w.-]+$/.test(p.id) ? '/api/crm?op=photo&id=' + p.id : ''; if (urls.has(p.id)) return urls.get(p.id); const b = await box('readonly', s => s.get(p.id)).catch(() => null); if (!b) return ''; const u = URL.createObjectURL(b); urls.set(p.id, u); return u; },
    async drop(p) { if (p.at === 'a') { const A = await use('assets'); if (A) await A.delete(p.id).catch(() => { }); } else { await box('readwrite', s => s.delete(p.id)).catch(() => { }); urls.delete(p.id); } },
    /* fill every waiting <img data-pic> on the page */
    paint(find) { document.querySelectorAll('img[data-pic]:not([src])').forEach(async i => { const p = find(i.dataset.pic), u = p && await pics.url(p); if (u) i.src = u; else i.closest('[data-shot]')?.classList.add('lost'); }); },
    async jpeg(p, max = 1100) { const u = await pics.url(p); if (!u) return ''; const i = new Image(); i.src = u; await i.decode(); const k = Math.min(1, max / i.naturalWidth), c = document.createElement('canvas'); c.width = i.naturalWidth * k; c.height = i.naturalHeight * k; c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', .85); },
  };

  /* ---------- saving: this browser first, then the artifact's own database, one document per job ---------- */
  function sync(o) { // o: {key, state(), apply(jobs, company), say(status)}
    const mem = (() => { try { return JSON.parse(localStorage.getItem(o.key + '-sync')) || {}; } catch { return {}; } })();
    const sent = new Map(Object.entries(mem.sent || {})), gone = new Set(mem.gone || []); let db = null, ready = false, timer = 0, busy = false, again = false, dead = false;
    const hash = t => { let h = 7; for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 16777619) >>> 0; return t.length + '.' + h; };
    const canon = v => Array.isArray(v) ? '[' + v.map(canon).join() + ']' : v && typeof v === 'object' ? '{' + Object.keys(v).sort().filter(k => v[k] !== undefined).map(k => k + ':' + canon(v[k])).join() + '}' : JSON.stringify(v ?? null), mark = v => hash(canon(v));
    const docs = () => { const { jobs, ...co } = o.state(), m = new Map(jobs.map(j => ['jobs/' + j.id, j])); m.set('company/main', co); return m; };
    const note = () => { try { localStorage.setItem(o.key + '-sync', JSON.stringify({ sent: Object.fromEntries(sent), gone: [...gone] })); } catch { } };
    async function push() {
      if (!ready || dead) return; if (busy) { again = true; return; } busy = true;
      try {
        const now = docs();
        for (const k of [...gone]) { if (!now.has(k)) await db.doc(k).delete(); gone.delete(k); sent.delete(k); }
        for (const [k, v] of now) { const h = mark(v); if (sent.get(k) !== h) { await db.doc(k).set(JSON.parse(JSON.stringify(v))); sent.set(k, h); } }
        o.say('saved');
      } catch (e) { o.say(e?.code === 'quota_exceeded' ? 'full' : 'device'); if (['revoked', 'not_granted', 'invalid_argument'].includes(e?.code)) dead = true; else setTimeout(push, 15000 + Math.random() * 5000); }
      note(); busy = false; if (again) { again = false; push(); }
    }
    function pull(snaps, co) { // another device's changes win unless this device has something it hasn't sent yet
      const now = docs(), remote = new Map(snaps.map(d => ['jobs/' + d.id, d.data()])); if (co) remote.set('company/main', co); let hit = false; const jobs = [];
      const pick = (k, mine) => { const r = remote.get(k), dirty = mine && sent.has(k) && sent.get(k) !== mark(mine); if (r && !dirty && !gone.has(k)) { const h = mark(r); if (sent.get(k) !== h || !mine) { hit = true; sent.set(k, h); return JSON.parse(JSON.stringify(r)); } return mine; } if (!r && mine && sent.has(k) && !dirty && k !== 'company/main') { hit = true; sent.delete(k); return null; } return mine; };
      for (const [k, v] of now) if (k !== 'company/main') { const j = pick(k, v); if (j) jobs.push(j); }
      for (const k of remote.keys()) if (k.startsWith('jobs/') && !now.has(k) && !gone.has(k)) { const j = pick(k, null); if (j) jobs.push(j); }
      const c = pick('company/main', now.get('company/main')); if (hit) o.apply(jobs, c, (k, v) => sent.set(k, mark(v))); note();
    }
    let co, L; const both = () => { if (!L || co === undefined) return; pull(L.docs, co); if (!ready) { ready = true; push(); } };
    return {
      async start() {
        db = await use('db'); if (!db) return o.say('device'); o.say('checking'); const late = setTimeout(() => o.say('device'), 10000), bad = () => { clearTimeout(late); dead = true; o.say('device'); };
        db.collection('jobs').onSnapshot(s => { if (s.metadata.fromCache || s.metadata.hasPendingWrites) return; clearTimeout(late); L = s; both(); }, bad);
        db.doc('company/main').onSnapshot(s => { if (s.metadata.fromCache || s.metadata.hasPendingWrites) return; co = s.exists ? s.data() : null; both(); }, bad);
      },
      remove(id) { gone.add('jobs/' + id); note(); },
      save() { clearTimeout(timer); timer = setTimeout(push, 700); },
      async peek() { const d = await use('db'); if (!d) return null; const s = await d.doc('company/main').get().catch(() => null); return s?.exists ? s.data() : null; },
    };
  }

  /* ---------- PDFs, written by hand: Letter size, Helvetica, JPEG pictures ---------- */
  function pdf(doc) { // doc: {title, blocks:[{h}|{p}|{row:[a,b],bold}|{list:[]}|{img,w,h,cap}|{line}|{gap}]}
    const W = 612, H = 792, M = 54, pages = [], imgs = [], ctx = document.createElement('canvas').getContext('2d'); let y, out;
    const ansi = t => String(t ?? '').replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[\u2013\u2014]/g, '-').replace(/\u00a0/g, ' ').replace(/\u2026/g, '...').replace(/[^\x20-\x7e\xa1-\xff\n]/g, '?'), safe = t => ansi(t).replace(/[\\()]/g, '\\$&');
    const wide = (t, s, b) => { ctx.font = `${b ? 'bold ' : ''}100px Helvetica,Arial,sans-serif`; return ctx.measureText(t).width * s / 100 * 1.01; };
    const page = () => { out = []; pages.push(out); y = H - M; }, need = h => { if (y - h < M) page(); };
    const put = (t, x, s, b, g = 0) => out.push(`BT /F${b ? 2 : 1} ${s} Tf ${g} g ${x.toFixed(1)} ${y.toFixed(1)} Td (${safe(t)}) Tj ET`);
    const wrap = (t, s, b, max) => ansi(t).split('\n').flatMap(L => { const o = []; let l = ''; for (let w of L.split(' ')) { while (wide(w, s, b) > max && w.length > 4) { let n = w.length - 1; while (n > 1 && wide(w.slice(0, n), s, b) > max) n--; if (l) { o.push(l); l = ''; } o.push(w.slice(0, n)); w = w.slice(n); } const x = l ? l + ' ' + w : w; if (wide(x, s, b) > max && l) { o.push(l); l = w; } else l = x; } return [...o, l]; });
    const text = (t, s, b, g, x = M, max = W - 2 * M) => wrap(t, s, b, max).forEach(l => { need(s * 1.45); y -= s * 1.1; put(l, x, s, b, g); y -= s * .35; });
    page();
    for (const b of doc.blocks) {
      if (b.img) { const m = b.img.match(/^data:image\/jpeg;base64,(.+)$/); if (!m) continue; const k = Math.min((b.max || W - 2 * M) / b.w, (b.tall || 240) / b.h), w = b.w * k, h = b.h * k; need(h + 16); y -= h + 6; imgs.push({ d: atob(m[1]), w: b.w, h: b.h }); out.push(`q ${w.toFixed(1)} 0 0 ${h.toFixed(1)} ${M} ${y.toFixed(1)} cm /I${imgs.length} Do Q`); y -= 6; if (b.cap) text(b.cap, 8.5, 0, .4); }
      else if (b.big) text(b.big, 25, 1); else if (b.h) { need(60); y -= 14; text(b.h, 12.5, 1); y -= 3; } else if (b.p) { text(b.p, b.s || 10.5, 0, b.g || 0); y -= 4; }
      else if (b.list) b.list.forEach(t => { const L = wrap(t, 10.5, 0, W - 2 * M - 14); need(L.length * 15.2); L.forEach((l, i) => { y -= 11.5; if (!i) out.push(`0 g ${M + 1} ${(y + 2.4).toFixed(1)} 2.6 2.6 re f`); put(l, M + 14, 10.5); y -= 3.7; }); y -= 2; });
      else if (b.row) { const s = b.bold ? 13 : 10.5, v = ansi(b.row[1]), vw = wide(v, s, b.bold), L = wrap(b.row[0], s, b.bold, W - 2 * M - vw - 20); need(L.length * s * 1.45 + 10); y -= 4; L.forEach((l, i) => { y -= s * 1.1; put(l, M, s, b.bold); if (!i) put(v, W - M - vw, s, b.bold); y -= s * .35; }); y -= 4; out.push(`.88 G .6 w ${M} ${y.toFixed(1)} m ${W - M} ${y.toFixed(1)} l S`); }
      else if (b.line) { need(44); y -= 34; out.push(`0 G .7 w ${M} ${y.toFixed(1)} m ${M + 230} ${y.toFixed(1)} l S ${M + 270} ${y.toFixed(1)} m ${W - M} ${y.toFixed(1)} l S`); y -= 12; put(b.line[0], M, 8.5, 0, .4); put(b.line[1], M + 270, 8.5, 0, .4); }
      else if (b.gap) y -= b.gap;
    }
    const obj = [], add = s => obj.push(s); add('<</Type/Catalog/Pages 2 0 R>>'); const P0 = 5 + imgs.length;
    add(`<</Type/Pages/Count ${pages.length}/Kids[${pages.map((_, i) => `${P0 + 1 + i * 2} 0 R`).join(' ')}]>>`); add('<</Type/Font/Subtype/Type1/BaseFont/Helvetica/Encoding/WinAnsiEncoding>>'); add('<</Type/Font/Subtype/Type1/BaseFont/Helvetica-Bold/Encoding/WinAnsiEncoding>>');
    imgs.forEach(i => add(`<</Type/XObject/Subtype/Image/Width ${i.w}/Height ${i.h}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${i.d.length}>>\nstream\n${i.d}\nendstream`));
    add(`<</Title(${safe(doc.title)})/Producer(Squared)>>`);
    pages.forEach((p, i) => { const s = p.join('\n'); add(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${W} ${H}]/Resources<</Font<</F1 3 0 R/F2 4 0 R>>/XObject<<${imgs.map((_, n) => `/I${n + 1} ${5 + n} 0 R`).join(' ')}>>>>/Contents ${P0 + 2 + i * 2} 0 R>>`); add(`<</Length ${s.length}>>\nstream\n${s}\nendstream`); });
    let t = '%PDF-1.4\n%\xe2\xe3\xcf\xd3\n'; const at = obj.map((o, i) => { const p = t.length; t += `${i + 1} 0 obj\n${o}\nendobj\n`; return p; }), x = t.length;
    t += `xref\n0 ${obj.length + 1}\n0000000000 65535 f \n${at.map(p => String(p).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<</Size ${obj.length + 1}/Root 1 0 R/Info ${P0} 0 R>>\nstartxref\n${x}\n%%EOF`;
    return Uint8Array.from(t, c => c.charCodeAt(0) & 255);
  }
  async function save(filename, data) { // returns '' when it worked, or what to tell the person
    const d = await use('downloads'); if (!d) return 'The file didn’t save. Try again in a moment.';
    try { await d.save({ filename, data }); return ''; } catch (e) { return e?.code === 'declined' ? 'Not saved.' : e?.code === 'host_unavailable' ? 'This app can’t save files. Open the page in a browser to save it.' : 'The file didn’t save. Try again in a moment.'; }
  }

  /* ---------- spreadsheets ---------- */
  function table(t) { // commas or tabs, with quotes
    const s = t.replace(/\r\n?/g, '\n'), sep = (s.split('\n')[0].match(/\t/g) || []).length ? '\t' : ','; const R = []; let r = [], c = '', q = false;
    for (let i = 0; i < s.length; i++) { const x = s[i]; if (q) { if (x === '"') { if (s[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += x; } else if (x === '"' && !c) q = true; else if (x === sep) { r.push(c.trim()); c = ''; } else if (x === '\n') { r.push(c.trim()); R.push(r); r = []; c = ''; } else c += x; }
    r.push(c.trim()); R.push(r); return R.filter(r => r.some(Boolean));
  }
  const COL = { first: /^first/i, last: /^last/i, name: /name|customer|client|contact/i, phone: /phone|mobile|cell/i, email: /e-?mail/i, addr: /address|street|location|property/i, city: /^city|town/i, issue: /problem|issue|note|descr|detail/i, stage: /status|stage/i, price: /price|amount|total|value|estimate|contract/i, src: /source|referr/i };
  const STAGE = [[/lost|dead|cancel|declin/i, 'lost'], [/paid|complete|closed|finish/i, 'closed'], [/invoic|bill|collect/i, 'bill'], [/sold|sign|schedul|produc|build|progress|won|approved/i, 'build'], [/insur|claim|adjust|supplement/i, 'claim'], [/quot|estimat|propos|bid/i, 'quote'], [/inspect|appoint/i, 'inspect']];
  function people(t) {
    const R = table(t); if (!R.length) return []; const H = R[0], known = H.filter(h => Object.values(COL).some(x => x.test(h))).length >= 1 && !H.some(h => /\d{4}/.test(h)), at = {};
    if (known) H.forEach((h, i) => { const k = Object.keys(COL).find(k => COL[k].test(h) && at[k] == null); if (k) at[k] = i; });
    return (known ? R.slice(1) : R).map(r => {
      const g = k => at[k] == null ? '' : r[at[k]] || '', o = known ? { name: g('name') || [g('first'), g('last')].filter(Boolean).join(' '), phone: g('phone'), email: g('email'), addr: [g('addr'), g('city')].filter(Boolean).join(', '), issue: g('issue'), src: g('src'), price: +g('price').replace(/[^\d.]/g, '') || 0, stage: (STAGE.find(x => x[0].test(g('stage'))) || [0, 'lead'])[1] }
        : { name: r[0], phone: r.find((x, i) => i && digits(x).length > 9 && !/[a-z]/i.test(x)) || '', email: r.find(x => /@/.test(x)) || '', addr: r.find((x, i) => i && /^\d+\s+\S+/.test(x) && /[a-z]/i.test(x)) || '', issue: '', src: '', price: 0, stage: 'lead' };
      if (known && at.first != null && at.last != null) o.name = [g('first'), g('last')].filter(Boolean).join(' ') || o.name; return o;
    }).filter(o => o.name);
  }
  const csv = rows => rows.map(r => r.map(x => { let t = String(x ?? ''); if (/^[=+\-@]/.test(t) && !/^[+-]?[\d(). -]+$/.test(t)) t = "'" + t; return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; }).join(',')).join('\n');
  /* pick a phone, email and street address out of a pasted message */
  function guess(t) { const p = t.match(/(?:\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}/), e = t.match(/[\w.+-]+@[\w-]+\.[\w.]+/), a = t.match(/\b\d{1,6}\s+(?:[NSEW]\.?\s+)?[A-Z][\w']*(?:\s+[A-Z][\w']*)*\s+(?:St|Street|Ave|Avenue|Rd|Road|Dr|Drive|Ln|Lane|Ct|Court|Blvd|Way|Pl|Place|Cir|Circle|Ter|Terrace|Hwy|Trail|Pkwy)\b\.?/i); const n = t.match(/(?:my name is|this is|i'm|i am|name:)\s+([A-Z][\w'-]+(?:\s+[A-Z][\w'-]+)?)/i); return { phone: p ? phone(p[0]) : '', email: e ? e[0].replace(/\.$/, '') : '', addr: a ? a[0].replace(/\.$/, '') : '', name: n && /^[A-Z]/.test(n[1]) ? n[1] : '' }; }

  root.Kit = { DAY, use, num, fmt, dow, off, work, iso, fromIso, clock, digits, phone, sms, map, touch, copy, pics, sync, pdf, save, table, people, csv, guess, esc };
})(window);
