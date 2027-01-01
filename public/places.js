/* places.js: address suggestions while someone types. Nothing leaves the page and no Claude is used: the street list is a set of plain files beside it (ad/).
   ad/places.txt  one town and ZIP a line, biggest first: town|state|ZIP|degrees west x100|degrees north x100|addresses
   ad/first.txt   the first street of each numbered file; ad/0.txt and on: street|place,lowest,span;...  in base 36, places as steps
   Built from Overture Maps. It knows each street's range of house numbers, not every number. */
(function () {
  const AB = { street: 'st', avenue: 'ave', road: 'rd', lane: 'ln', drive: 'dr', court: 'ct', circle: 'cir', boulevard: 'blvd', place: 'pl', terrace: 'ter', highway: 'hwy', parkway: 'pkwy', trail: 'trl', square: 'sq', north: 'n', south: 's', east: 'e', west: 'w', northeast: 'ne', northwest: 'nw', southeast: 'se', southwest: 'sw', mount: 'mt', saint: 'st', extension: 'ext', crossing: 'xing', point: 'pt', ridge: 'rdg', hill: 'hl', hollow: 'holw', valley: 'vly', heights: 'hts', av: 'ave', turnpike: 'tpke' };
  const ST = { alabama: 'al', alaska: 'ak', arizona: 'az', arkansas: 'ar', california: 'ca', colorado: 'co', connecticut: 'ct', delaware: 'de', florida: 'fl', georgia: 'ga', hawaii: 'hi', idaho: 'id', illinois: 'il', indiana: 'in', iowa: 'ia', kansas: 'ks', kentucky: 'ky', louisiana: 'la', maine: 'me', maryland: 'md', massachusetts: 'ma', michigan: 'mi', minnesota: 'mn', mississippi: 'ms', missouri: 'mo', montana: 'mt', nebraska: 'ne', nevada: 'nv', 'new hampshire': 'nh', 'new jersey': 'nj', 'new mexico': 'nm', 'new york': 'ny', 'north carolina': 'nc', 'north dakota': 'nd', ohio: 'oh', oklahoma: 'ok', oregon: 'or', pennsylvania: 'pa', 'rhode island': 'ri', 'south carolina': 'sc', 'south dakota': 'sd', tennessee: 'tn', texas: 'tx', utah: 'ut', vermont: 'vt', virginia: 'va', washington: 'wa', 'west virginia': 'wv', wisconsin: 'wi', wyoming: 'wy' };
  const LONG = Object.entries(ST).reduce((o, [k, v]) => (o[v] = norm(k), o), {});
  const DIR = new Set('n s e w ne nw se sw'.split(' ')), TYPE = new Set('st ave rd ln dr ct cir blvd pl ter hwy pkwy trl way sq'.split(' '));
  function norm(s) { return String(s || '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(Boolean).map(w => Object.hasOwn(AB, w) ? AB[w] : w).join(' '); }
  const core = w => w.length > 2 && DIR.has(w[0]) ? w.slice(1) : w;
  const FULL = { hl: 'Hill', vly: 'Valley', rdg: 'Ridge', pt: 'Point', hts: 'Heights', holw: 'Hollow', xing: 'Crossing' };
  const name = k => k.split(' ').map(w => FULL[w] ? FULL[w] : DIR.has(w) ? w.toUpperCase() : /^\d/.test(w) ? w : w[0].toUpperCase() + w.slice(1)).join(' ').replace(/\bMc([a-z])/g, (m, c) => 'Mc' + c.toUpperCase()).replace(/^((?:[NSEW]{1,2} )?)O ([A-Z]{1}[a-z]{2})/, "$1O'$2");
  const text = u => fetch(u).then(r => { if (!r.ok) throw Error(u); return r.text(); });
  let base = null; const files = new Map();
  const load = () => base ||= Promise.all([text('ad/places.txt'), text('ad/first.txt')]).then(([p, f]) => {
    const P = p.split('\n').map(l => { const [c, s, z, x, y, n] = l.split('|'), k = norm(c); return { c, s, z, x: -x / 100, y: y / 100, n: +n, k: k + ' ' + s.toLowerCase() + (z ? ' ' + z : ''), l: k + ' ' + LONG[s.toLowerCase()] + (z ? ' ' + z : '') }; }), zip = new Map(), town = new Map();
    for (const q of P) { if (q.z && !zip.has(q.z)) zip.set(q.z, q); const c = norm(q.c), a = c + ' ' + q.s.toLowerCase(); if (!town.has(a)) town.set(a, q); if (!town.has(c)) town.set(c, q); }
    return { P, zip, town, first: f.split('\n') };
  }).catch(e => { base = null; throw e; });
  const file = i => { let f = files.get(i); if (!f) { f = text(`ad/${i}.txt`).then(t => t.split('\n').map(l => { const b = l.indexOf('|'), k = l.slice(0, b), w = k.split(' '); return { k, d: w.length > 2 && DIR.has(w[0]) ? w[0] : '', c: core(w).join(' '), r: l.slice(b + 1) }; })).catch(e => { files.delete(i); throw e; }); files.set(i, f); if (files.size > 24) files.delete(files.keys().next().value); } return f; };
  /* where this company works: the towns of its latest leads */
  function around(B, list) { const out = []; for (const a of list.slice(-30).reverse()) { const z = /\b(\d{5})(-\d{4})?\s*$/.exec(a); let p = z && B.zip.get(z[1]); if (!p) { let w = norm(a).split(' '); for (const n of [2, 1]) { const s = w.slice(-n).join(' '), v = Object.keys(ST).find(k => norm(k) === s); if (v && w.length > n + 1) { w = [...w.slice(0, -n), ST[v]]; break; } } for (let i = Math.max(1, w.length - 5); i < w.length && !p; i++) p = B.town.get(w.slice(i).join(' ')); } if (p && !out.includes(p)) out.push(p); if (out.length > 4) break; } return out; }
  async function suggest(typed, list = [], max = 5) {
    const m = /^\s*(\d{1,6})[a-z]?\s+(.+)$/i.exec(typed); if (!m) return []; const num = +m[1], open = !/[\s,]$/.test(typed), w0 = norm(m[2]).split(' ').filter(Boolean); if (!w0.length) return [];
    const B = await load(), near = around(B, list), tail = w0.at(-1), ways = [w0];
    if (open && tail.length > 1) for (const k in AB) if (k.startsWith(tail) && k !== tail && AB[k] !== tail) { ways.push([...w0.slice(0, -1), AB[k]]); }
    const got = new Map(), seen = new Set();
    for (const w1 of ways) {
      const d = w1.length > 1 && DIR.has(w1[0]) ? w1[0] : '', w = d ? w1.slice(1) : w1; if (w[0].length < 2) continue;
      for (let n = w.length; n > 0; n--) {
        const pre = w.slice(0, n).join(' '), rest = w.slice(n).join(' '), bare = DIR.has(w[n]) && w.length > n + 1 ? w.slice(n + 1).join(' ') : '', id = d + '|' + pre + '|' + rest; if (seen.has(id)) continue; seen.add(id);
        let a = 0, b = B.first.length; while (a < b) { const c = a + b >> 1; if (B.first[c] < pre) a = c + 1; else b = c; } let i = Math.max(0, a - 1); const L = [];
        for (; i < B.first.length && L.length < 3 && (i < a || B.first[i].startsWith(pre)); i++) L.push(i);
        for (const F of await Promise.all(L.map(file))) for (const s of F) {
          if (!s.c.startsWith(pre) || d && s.d !== d) continue; const more = s.c.slice(pre.length).trim();
          if (rest) { if (s.c.length > pre.length && (s.c[pre.length] !== ' ' || !TYPE.has(more))) continue; }
          else if (!(open && w1 === w0) && s.c.length > pre.length && s.c[pre.length] !== ' ') continue;
          const plain = more && !TYPE.has(more) ? more.split(' ').length : 0; let p = 0;
          for (const t of s.r.split(';')) {
            const [q, lo, span] = t.split(','); p += parseInt(q, 36); const l = parseInt(lo, 36); if (num < l || num > l + parseInt(span, 36)) continue; const o = B.P[p];
            if (rest && !o.k.startsWith(rest) && !o.l.startsWith(rest) && !(o.z && o.z.startsWith(rest)) && !(bare && o.k.startsWith(bare))) continue;
            let far = near.length ? 99 : 0; for (const h of near) far = Math.min(far, Math.hypot((o.x - h.x) * .77, o.y - h.y));
            const v = (near.length ? Math.log(1 + far * 8) * 2 : 0) - Math.log(o.n + 1) * (near.length ? .12 : 1) + plain * 1.2 + (d || !s.d ? 0 : .6), key = s.k + '|' + (o.z || o.c + o.s), g = got.get(key); if (!g || v < g.v) got.set(key, { v, line: `${m[1]} ${name(s.k)}`, town: `${o.c}, ${o.s}${o.z ? ' ' + o.z : ''}` });
          }
        }
        if (got.size >= max) break;
      }
    }
    return [...got.values()].sort((a, b) => a.v - b.v).slice(0, max).map(g => ({ line: g.line, town: g.town, full: g.line + ', ' + g.town }));
  }
  /* which state a house is in: from the address, else from the towns nearest the map point */
  async function state(addr, pt) {
    const w = norm(addr.replace(/\b\d{5}(-\d{4})?\s*$/, '')).split(' '), all = new Set(Object.values(ST)), end = w.at(-1); if (/,|\d{5}(-\d{4})?\s*$/.test(addr) && (all.has(end) || end === 'dc')) return end.toUpperCase();
    for (const n of [2, 1]) { const t = w.slice(-n).join(' '), v = Object.keys(ST).find(k => norm(k) === t); if (v && w.length > n + 2) return ST[v].toUpperCase(); }
    const B = await load(), z = /\b(\d{5})(-\d{4})?\s*$/.exec(addr), p = z && B.zip.get(z[1]); if (p) return p.s.toUpperCase(); if (!pt) return '';
    let best = null, d0 = 9; for (const q of B.P) { const d = Math.hypot((q.x - pt[0]) * Math.cos(pt[1] / 57.3), q.y - pt[1]); if (d < d0) { d0 = d; best = q; } } return best ? best.s.toUpperCase() : '';
  }
  /* the list under an address box. Works for any input in BOXES, by mouse, touch or keys. */
  const BOXES = '#addr', esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`); let box = null, L = [], at = -1, turn = 0, timer = 0, leads = () => [];
  const shut = () => { turn++; clearTimeout(timer); at = -1; L = []; box?.nextElementSibling?.matches?.('.adl') && box.nextElementSibling.remove(); box?.setAttribute('aria-expanded', 'false'); box?.removeAttribute('aria-activedescendant'); };
  function draw() { let u = box.nextElementSibling; if (!u?.matches?.('.adl')) { u = document.createElement('ul'); u.className = 'adl'; u.id = 'adl'; u.setAttribute('role', 'listbox'); u.setAttribute('aria-label', 'Addresses'); box.after(u); } u.innerHTML = L.map((g, i) => `<li role="option" id="adl${i}" data-i="${i}" aria-selected="${i === at}"><b>${esc(g.line)}</b><span>${esc(g.town)}</span></li>`).join(''); box.setAttribute('aria-expanded', 'true'); if (at >= 0) { box.setAttribute('aria-activedescendant', 'adl' + at); } else box.removeAttribute('aria-activedescendant'); }
  function pick(i) { const e = box, g = L[i]; if (!g) return; shut(); e.value = g.full; e.dispatchEvent(new CustomEvent('input', { bubbles: true, detail: 'picked' })); e.blur(); }
  const look = () => { const me = ++turn, e = box; suggest(e.value, leads()).then(r => { if (me !== turn || document.activeElement !== e) return; if (!r.length) return shut(); L = r; at = -1; draw(); }).catch(() => { if (me === turn) shut(); }); };
  const on = e => e.target.matches?.(BOXES);
  document.addEventListener('focusin', e => { if (!on(e)) return; if (box !== e.target) { shut(); box = e.target; } for (const [k, v] of [['role', 'combobox'], ['aria-autocomplete', 'list'], ['aria-controls', 'adl'], ['aria-expanded', 'false'], ['autocomplete', 'off'], ['autocorrect', 'off'], ['spellcheck', 'false']]) box.setAttribute(k, v); load().catch(() => { }); });
  document.addEventListener('focusout', e => { if (on(e)) shut(); });
  document.addEventListener('input', e => { if (!on(e) || e.detail === 'picked') return; box = e.target; turn++; clearTimeout(timer); timer = setTimeout(look, 90); });
  document.addEventListener('pointerdown', e => { if (e.target.closest?.('.adl')) e.preventDefault(); }, true); document.addEventListener('mousedown', e => { if (e.target.closest?.('.adl')) e.preventDefault(); }, true);
  document.addEventListener('click', e => { const o = e.target.closest?.('.adl li'); if (o) { e.preventDefault(); e.stopPropagation(); pick(+o.dataset.i); } }, true);
  document.addEventListener('keydown', e => { if (!on(e) || !L.length) return; const k = e.key; if (k === 'ArrowDown' || k === 'ArrowUp') { at = (at + (k === 'ArrowDown' ? 1 : L.length + (at < 0 ? 0 : -1))) % L.length; draw(); } else if (k === 'Enter' && at >= 0) pick(at); else if (k === 'Escape') shut(); else return; e.preventDefault(); e.stopPropagation(); }, true);
  window.Places = { suggest, state, called: c => (Object.keys(ST).find(k => ST[k] === c.toLowerCase()) || '').replace(/\b[a-z]/g, x => x.toUpperCase()), norm, set leads(f) { leads = f; } };
})();
