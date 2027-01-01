/* own.js: picks where the 3D house is drawn. On phones and tablets it goes to its own thread (own.worker.js), so a busy page can't hold it up and Safari's
   limit of 60 page frames a second doesn't apply to it. Everywhere else, or when that thread can't start or breaks, house.js draws it in the page as before.
   Both give the page the same House3D(host, options). */
(function () {
  const inPage = () => { if (inPage.on) return; inPage.on = 1; delete window.House3D; const s = document.createElement('script'); s.src = '/crm/house.js'; document.head.append(s); };
  const fits = matchMedia('(hover:none) and (pointer:coarse)').matches && window.Worker && window.OffscreenCanvas && HTMLCanvasElement.prototype.transferControlToOffscreen;
  if (location.search !== '?own' && (!fits || location.search === '?inpage')) return inPage(); // the two switches are for testing
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches; let W;
  try { W = new Worker('/crm/own.worker.js', { name: JSON.stringify({ dpr: devicePixelRatio || 1, sw: screen.width, sh: screen.height, calm, apple: /^Apple/.test(navigator.vendor), font: getComputedStyle(document.documentElement).fontFamily || 'sans-serif' }) }); } catch (e) { return inPage(); }
  let up = false, dead = false, drop = () => {}; const give = why => { if (dead) return; dead = true; clearTimeout(slow); W.terminate(); console.info('The house is drawn in the page.', why || ''); drop(); inPage(); }, slow = setTimeout(give, 12000, 'slow start');
  W.onerror = e => { e.preventDefault(); give(e.message); }; W.onmessage = e => { if (e.data.is === 'fail') give(e.data.why); else if (e.data.is === 'ready' && !up) { up = true; clearTimeout(slow); window.House3D = own; if (window.onHouse) window.onHouse(); } };
  function own(host, start = {}) {
    if (dead) return null; const cv = document.createElement('canvas'), tags = document.createElement('div'); cv.style.cssText = 'display:block;width:100%;height:100%;touch-action:pan-y;visibility:hidden'; cv.setAttribute('role', 'img'); tags.style.cssText = 'position:absolute;inset:0;pointer-events:none;overflow:hidden';
    let n = 0, at = 0, busy = false, w = 0, h = 0, hid = 0, last = 0; const box = { ...start }, asked = new Map(), stamp = new WeakMap(), dark = start.theme !== 'light';
    const tell = (m, t) => { m.n = ++n; W.postMessage(m, t || []); return n; };
    const pick = c => ({ id: c.id, spec: c.spec, hits: c.hits, m: c.m, custom: c.custom, waste: c.waste, hue: c.hue, finds: c.finds && c.finds.map(f => ({ rule: f.rule, st: f.st, on: f.on, m: f.m, slopes: f.slopes, need: f.need })) }), plain = c => JSON.parse(JSON.stringify(pick(c)));
    const off = cv.transferControlToOffscreen(); host.append(cv, tags); tell({ do: 'start', canvas: off, opt: start }, [off]);
    drop = () => { cv.remove(); tags.remove(); document.removeEventListener('scroll', rolled, true); document.removeEventListener('visibilitychange', seen); ro.disconnect(); for (const f of asked.values()) f({ u: '' }); };
    const opt = new Proxy(box, { set(o, k, v) { if (o[k] !== v) { o[k] = v; if (typeof v !== 'function') tell({ do: 'opt', k, v }); } return true; } });
    const size = () => { const a = host.clientWidth, b = host.clientHeight; if (!a || !b || (a === w && b === h)) return false; w = a; h = b; tell({ do: 'size', w, h }); return true; };
    /* a new house stays hidden until its first picture is here. Its still picture lies underneath meanwhile. */
    const hide = k => { hid = k; cv.style.visibility = tags.style.visibility = 'hidden'; }, bare = () => { hid = 0; cv.style.visibility = tags.style.visibility = ''; if (!calm) cv.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160, easing: 'ease-out' }); };
    const ask = (m, k) => { const id = tell(m); stamp.set(k, id); asked.set(id, r => { if (stamp.get(k) !== id || !r.b) { if (r.b) r.b.close(); return; } if (k.width !== r.b.width || k.height !== r.b.height) { k.width = r.b.width; k.height = r.b.height; } k.getContext('2d', { alpha: false }).drawImage(r.b, 0, 0); r.b.close(); }); };
    const ON = {
      at(m) { at = m.n; busy = m.busy; }, scan(m) { if (m.n === last && opt.onscan) opt.onscan(m.e); }, shown(m) { if (hid && m.n >= hid) requestAnimationFrame(() => { if (hid && m.n >= hid) bare(); }); },
      tags(m) { const [o, L] = JSON.parse(m.t); tags.style.opacity = o; while (tags.children.length > L.length) tags.lastChild.remove(); L.forEach(([t, f], i) => { let d = tags.children[i]; if (!d) { d = document.createElement('div'); d.style.cssText = `position:absolute;left:0;top:0;font-size:13px;font-weight:500;line-height:26px;padding:0 10px;border-radius:13px;white-space:nowrap;background:${dark ? '#fff' : '#111'};color:${dark ? '#000' : '#fff'}`; tags.append(d); } if (d.textContent !== t) d.textContent = t; d.style.transform = f; }); },
      picture(m) { const f = asked.get(m.n); asked.delete(m.n); if (f) f(m); }, snap(m) { ON.picture(m); }, fail(m) { give(m.why); } };
    W.onmessage = e => { if (!dead && ON[e.data.is]) ON[e.data.is](e.data); };
    const V = { el: cv, opt, own: true, size() { size(); }, moving: () => at < n || busy, busy: () => false, halt() { tell({ do: 'halt' }); }, hold(ms) { tell({ do: 'hold', ms }); }, nudge(d) { tell({ do: 'nudge', d }); }, drift() { tell({ do: 'drift' }); }, native(on) { cv.style.touchAction = on ? 'auto' : 'pan-y'; opt.native = on; },
      show(c, rule, spin) { const other = size() || !shown || shown !== c.id; shown = c.id; last = tell({ do: 'show', c: plain(c), rule: rule || null, spin }); if (other) hide(last); },
      /* the picture on screen now, at once, then the same one at full sharpness */
      keep(k) { if (!hid && w) try { const r = Math.min(2, devicePixelRatio || 1); k.width = Math.floor(w * r); k.height = Math.floor(h * r); k.getContext('2d', { alpha: false }).drawImage(cv, 0, 0, k.width, k.height); } catch (e) { /* it comes from the other thread in a moment */ } ask({ do: 'keep' }, k); },
      still(c, k, top, bottom) { if (!c.spec || !w) return false; ask({ do: 'still', c: plain(c), top, bottom }, k); return true; },
      snap(a, b) { return new Promise(f => { asked.set(tell({ do: 'snap', w: a, h: b }), r => f(r.u || '')); }); } };
    let shown = null, rolls = 0; const rolled = () => { const t = performance.now(); if (t - rolls > 50) { rolls = t; tell({ do: 'scroll' }); } }, seen = () => tell({ do: 'hidden', v: document.hidden });
    document.addEventListener('scroll', rolled, { passive: true, capture: true }); document.addEventListener('visibilitychange', seen); if (document.hidden) seen(); const ro = new ResizeObserver(size); ro.observe(host);
    /* turning it by hand. touchmove comes as often as the screen refreshes, pointermove only 60 times a second in Safari. */
    let px = null, id = 0; const find = e => [...e.changedTouches].find(t => t.identifier === id), end = e => { if (px !== null && find(e)) px = null; };
    cv.addEventListener('touchstart', e => { if (opt.native || px !== null) return; const t = e.changedTouches[0]; id = t.identifier; px = t.clientX; tell({ do: 'grab' }); }, { passive: true });
    cv.addEventListener('touchmove', e => { const t = px !== null && find(e); if (!t) return; const d = t.clientX - px; px = t.clientX; if (d) tell({ do: 'turn', x: d, y: 0 }); }, { passive: true }); cv.addEventListener('touchend', end, { passive: true }); cv.addEventListener('touchcancel', end, { passive: true });
    return V;
  }
})();
