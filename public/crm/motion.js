/* touch.js: what both pages share about fingers and movement on a phone.
   A phone runs its own scrolling, and slide and fade animations, at the full rate of the screen (120 on newer iPhones).
   Anything a script draws frame by frame stops at 60. So pages and sheets here ARE scrollers, and scripts only start and finish things. */
(function (root) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)'), small = matchMedia('(max-width:899px)'); let last = 0, down = 0, felt = 0;
  document.addEventListener('touchstart', () => { felt = last = Date.now(); down = 1; }, { passive: true }); // also lets Safari show the pressed look at once
  ['touchend', 'touchcancel'].forEach(t => document.addEventListener(t, e => { felt = last = Date.now(); down = e.touches.length; }, { passive: true }));
  document.addEventListener('scroll', () => { last = Date.now(); }, { passive: true, capture: true });
  const PUSH = 'cubic-bezier(.32,.72,0,1)', go = (e, k, o) => e && e.animate && !calm.matches ? e.animate(k, { easing: PUSH, fill: 'backwards', ...o }) : null;
  /* rest(scroller, x or y, at): calls at(position) when a swipe has come to rest and no finger is down */
  function rest(el, axis, at, during) { let t = 0; const read = () => el[axis === 'x' ? 'scrollLeft' : 'scrollTop'], check = () => { if (!el.isConnected) return; if (down) { t = setTimeout(check, 60); return; } at(read()); }; el.addEventListener('scroll', () => { during && during(read()); clearTimeout(t); t = setTimeout(check, 55); }, { passive: true }); }
  /* a page slides in over the one below, or away again */
  const slideIn = (el, o) => go(el, [{ transform: 'translateX(100%)' }, { transform: 'translateX(0)' }], { duration: 460, ...o });
  function slideOut(el, y = 0) { // el was just taken out of the page: show it once more on top, leaving
    el.removeAttribute('id'); el.querySelectorAll('[id]').forEach(e => e.removeAttribute('id')); el.inert = true; el.setAttribute('aria-hidden', 'true'); el.classList.add('leaving'); document.body.append(el); el.scrollTop = y;
    const a = go(el, [{ transform: 'translateX(0)' }, { transform: 'translateX(100%)' }], { duration: 380, fill: 'both' }), off = () => el.remove(); if (!a) return off(); a.onfinish = a.oncancel = off; setTimeout(off, 700);
  }
  /* a row unfolds: what is below slides down as whole layers, and the text fades in */
  function below(d) { const l = []; for (let e = d; e && !e.matches('main,dialog,.dr,.pane,.side,#d,#sw,body'); e = e.parentElement) for (let n = e.nextElementSibling; n; n = n.nextElementSibling) l.push(n); return l.slice(0, 24); }
  document.addEventListener('click', e => {
    const s = e.target.closest?.('summary'), d = s?.parentElement; if (!d || calm.matches || !d.animate || d.dataset.busy) return; e.preventDefault(); const kids = () => [...d.children].slice(1), h0 = d.offsetHeight, L = below(d);
    if (!d.open) { d.open = true; const h = d.offsetHeight - h0; kids().forEach(k => go(k, [{ opacity: 0, transform: 'translateY(-10px)' }, { opacity: 1, transform: 'none' }], { duration: 340, delay: 50 })); L.forEach(x => go(x, [{ transform: `translateY(${-h}px)` }, { transform: 'none' }], { duration: 380 })); d.dispatchEvent(new CustomEvent('unfold', { bubbles: true })); }
    else { const h = h0 - s.offsetHeight; d.dataset.busy = 1; d.classList.add('shut'); const A = [...kids().map(k => go(k, [{ opacity: 1 }, { opacity: 0 }], { duration: 160, fill: 'both' })), ...L.map(x => go(x, [{ transform: 'none' }, { transform: `translateY(${-h}px)` }], { duration: 300, fill: 'both' }))]; setTimeout(() => { delete d.dataset.busy; d.classList.remove('shut'); d.open = false; A.forEach(a => a && a.cancel()); }, 300); }
  });
  root.Touch = { small, rest, slideIn, slideOut, go, PUSH, byHand: () => !!down || Date.now() - felt < 1600, busy: () => !!down || Date.now() - last < 700 };
})(window);
/* motion.js: how things move. Screens call Motion.before() and Motion.after() around a redraw,
   and this works out what changed: a page, a job opening from its card, a tile opening, cards changing places. */
(function (root) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)'), OUT = 'cubic-bezier(.16,1,.3,1)', SOFT = 'cubic-bezier(.4,0,.2,1)', $ = q => document.querySelector(q), all = (q, r = document) => [...r.querySelectorAll(q)];
  const go = (e, k, o) => e && !calm.matches && e.animate ? e.animate(k, { easing: OUT, fill: 'backwards', ...o }) : null, seen = e => { const r = e.getBoundingClientRect(); return r.bottom > -40 && r.top < innerHeight + 40 && r.width; };
  let src = null, was = null; // where the last press came from, so what opens can grow out of it
  addEventListener('click', e => { const b = e.target.closest?.('[data-open],[data-pane],[data-goto],[data-cust],[data-sheet],.tile'); src = b ? { r: b.getBoundingClientRect(), t: performance.now() } : null; }, true);
  const from = () => src && performance.now() - src.t < 900 ? src.r : null;
  const cut = (a, b, r = 10) => `inset(${Math.max(0, a.top - b.top)}px ${Math.max(0, b.right - a.right)}px ${Math.max(0, b.bottom - a.bottom)}px ${Math.max(0, a.left - b.left)}px round ${r}px)`;
  const low = () => innerWidth < 900;
  const rise = (l, o = {}) => l.filter(seen).slice(0, low() ? 8 : 14).forEach((e, i) => go(e, [{ opacity: 0, transform: `translate(${o.x || 0}px,${o.y ?? 14}px)` }, { opacity: 1, transform: 'none' }], { duration: 480, delay: (o.delay || 0) + i * 32 }));
  const grow = (el, r) => { const b = el.getBoundingClientRect(); if (r) { go(el, [{ clipPath: cut(r, b) }, { clipPath: 'inset(0px 0px 0px 0px round 0px)' }], { duration: 460 }); if (el.matches('.pane')) go(el, [{ backgroundColor: '#ebebeb' }, { backgroundColor: '#fff' }], { duration: 420, easing: 'ease-in' }); } else go(el, [{ opacity: 0, transform: 'translateY(24px)' }, { opacity: 1, transform: 'none' }], { duration: 380 }); };
  /* figures roll to their value */
  function num(e, a, ms = 750) {
    if (!e || calm.matches) return; const t = e.textContent, m = t.match(/-?\$?[\d,]+(\.\d+)?/); if (!m) return; const to = +m[0].replace(/[$,]/g, ''), dec = (m[1] || '').length - 1; if (!to || a === to) return; a = a ?? 0;
    const t0 = performance.now(), put = v => { const f = Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: Math.max(0, dec), maximumFractionDigits: Math.max(0, dec) }); e.textContent = t.slice(0, m.index) + (v < 0 ? '-' : '') + (m[0].includes('$') ? '$' : '') + f + t.slice(m.index + m[0].length); };
    e.setAttribute('aria-label', t); const step = n => { if (!e.isConnected) return; const k = Math.min(1, (n - t0) / ms); if (k >= 1) { e.textContent = t; e.removeAttribute('aria-label'); return; } put(a + (to - a) * (1 - Math.pow(1 - k, 4))); requestAnimationFrame(step); }; put(a); requestAnimationFrame(step);
  }
  const charts = r => { all('.t i,.hb i,.age i', r).filter(seen).forEach((e, i) => go(e, [{ transform: 'scaleX(0)' }, { transform: 'none' }], { duration: 800, delay: 80 + i * 30 })); all('.vb i', r).forEach((e, i) => go(e, [{ transform: 'scaleY(0)' }, { transform: 'none' }], { duration: 700, delay: 80 + i * 35 })); all('.kpi b', r).filter(seen).forEach(e => num(e)); };
  const spots = () => new Map(all('.board [data-open],[data-key]').map(e => [e.dataset.key || e.dataset.open, e.getBoundingClientRect()]));
  const pills = () => new Map(all('.seg').map(s => [s.getAttribute('aria-label'), s.querySelector('[aria-pressed=true]')?.getBoundingClientRect()]));
  function pill(old) { all('.seg').forEach(s => { const b = s.querySelector('[aria-pressed=true]'); if (!b) return; const i = document.createElement('i'); i.className = 'pill'; i.style.cssText = `left:${b.offsetLeft}px;top:${b.offsetTop}px;width:${b.offsetWidth}px;height:${b.offsetHeight}px`; s.prepend(i); const a = old && old.get(s.getAttribute('aria-label')), z = b.getBoundingClientRect(); if (a && Math.abs(a.left - z.left) > 2) go(i, [{ transform: `translateX(${a.left - z.left}px) scaleX(${a.width / z.width})` }, { transform: 'translateX(0) scaleX(1)' }], { duration: 380 }); }); }
  function mark() { const n = $('#nav'), b = n?.querySelector('[aria-current=page]'), i = n?.querySelector('.ind'); if (!i) return; i.style.opacity = b ? 1 : 0; if (b) { i.style.width = b.offsetWidth + 'px'; i.style.height = b.offsetHeight + 'px'; i.style.transform = `translate(${b.offsetLeft}px,${b.offsetTop}px)`; } }
  addEventListener('resize', mark);

  const M = {
    quick: false, page: 1, // the finger already moved it away
    lift: null, // a card dropped by hand lands from where it was let go
    before(s) { // s: {tab, view, open, pane, stage, ask}
      const d = $('#d'), o = { ...was, spots: spots(), pills: pills(), old: null }; if (M.lift) { o.spots.set(M.lift.id, M.lift.r); M.lift = null; }
      if (M.quick) { M.quick = false; o.quick = true; }
      else if (d && was?.open && !s.open && !calm.matches) { o.old = low() ? $('#pg') || $('#jd') || d : d; o.y = o.old.scrollTop; const k = $('#pg') ? null : root.houseStill?.(); if (k) d.querySelector('.qh')?.append(k); }
      else if (low() && was?.pane && !s.pane && $('#pg')) { o.pg = $('#pg'); o.y = o.pg.scrollTop; }
      return o;
    },
    after(o, s) {
      const first = !was, main = $('#main'), d = $('#d'), r = from(); was = s; pill(o.pills); mark(); if (first) return;
      if (d?.matches('.sw')) M.pages(d, s.pane ? 2 : 1);
      const back = (e, a, b) => Touch.go(e, [{ transform: `translateX(${a})` }, { transform: `translateX(${b})` }], { duration: 440 });
      if (low() && o.old) { Touch.slideOut(o.old, o.y); back(main, '-22%', '0'); }
      else if (o.pg) Touch.slideOut(o.pg, o.y);
      else if (o.old) { // the job folds back into its card
        const g = o.old; g.removeAttribute('id'); all('[id]', g).forEach(e => e.removeAttribute('id')); g.inert = true; g.setAttribute('aria-hidden', 'true'); g.classList.add('bye'); document.body.append(g);
        const c = all(`#main [data-open="${CSS.escape(o.open)}"]`).find(seen), b = g.getBoundingClientRect(), a = c ? g.animate([{ clipPath: 'inset(0px 0px 0px 0px round 0px)', opacity: 1 }, { opacity: 1, offset: .6 }, { clipPath: cut(c.getBoundingClientRect(), b), opacity: 0 }], { duration: 340, easing: SOFT, fill: 'forwards' }) : g.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(28px)' }], { duration: 240, easing: SOFT, fill: 'forwards' }); a.onfinish = a.oncancel = () => g.remove(); setTimeout(() => g.remove(), 600);
      }
      if (d?.matches('.sw') && o.open !== s.open) { Touch.slideIn($('#jd')); Touch.slideIn($('#pg')); back(main, '0', '-22%'); go($('#dim'), [{ opacity: 0 }, { opacity: 1 }], { duration: 300 }); M.steps(); }
      else if (d?.matches('.sw') && o.pane !== s.pane) { if (s.pane) { Touch.slideIn($('#pg')); charts($('#pg')); } }
      else if (d && o.open !== s.open) { grow(d, r); go($('#dim'), [{ opacity: 0 }, { opacity: 1 }], { duration: 250 }); const k = s.pane ? $('.pane') : d.querySelector('.qside'); rise([...k.children], { delay: 70 }); M.steps(); }
      else if (d && o.pane !== s.pane) { const p = $('.pane'); if (p) { grow(p, r); rise([...p.children], { delay: 50, y: 10 }); charts(p); } else rise([...d.querySelector('.qside').children], { x: -14, y: 0 }); }
      else if (d && o.stage !== s.stage) { M.steps(); rise([...(d.querySelector('.box') || d.querySelector('.qside')).children], { x: 22, y: 0 }); }
      if (!d && (o.tab !== s.tab || o.view !== s.view)) { const w = main.querySelector('.w:not(.calm)'); if (w) { rise(o.tab !== s.tab ? [...w.children].flatMap(e => e.matches('.board,.cards,.cols,.mores') ? [...e.children] : [e]) : [...w.children].slice(1)); charts(w); } }
      else if (!d) all('.board [data-open],[data-key]', main).forEach(e => { const a = o.spots.get(e.dataset.key || e.dataset.open), z = e.getBoundingClientRect(); if (!a) { if (o.spots.size) go(e, [{ opacity: 0, transform: 'scale(.94)' }, { opacity: 1, transform: 'none' }], { duration: 320 }); return; } const x = a.left - z.left, y = a.top - z.top; if (Math.abs(x) + Math.abs(y) > 2) { e.style.zIndex = 2; const m = go(e, [{ transform: `translate(${x}px,${y}px)` }, { transform: 'none' }], { duration: 460 }); if (m) m.onfinish = () => e.style.zIndex = ''; } });
      if (s.tab === 'Today' && o.ask !== s.ask && !s.glide) rise([...all('.home.on .say > *'), ...all('.hero .btns > *')], { y: 12 });
      if (s.last && s.last !== o.last) go($('.hero .ok'), [{ opacity: 0, transform: 'translate(-50%,16px)' }, { opacity: 1, transform: 'translate(-50%,0)' }], { duration: 420 });
    },
    steps() { all('#d .stp i').forEach((e, i) => e.className && go(e, [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: 420, delay: 160 + i * 110, easing: SOFT })); },
    /* on a phone a job is a row of pages in the phone's own scroller: the list behind, the job, and the part you opened */
    pages(d, n) {
      const w = d.clientWidth, dim = $('#dim'); d.scrollLeft = n * w; if (d.dataset.on) return; d.dataset.on = 1;
      Touch.rest(d, 'x', x => { if (Math.abs(d.scrollLeft - n * w) < 3 || d.clientWidth !== w) return; if (!Touch.byHand()) { d.scrollLeft = n * w; return; } if (x < 3) { M.quick = true; root.swiped(0); M.quick = false; } else if (n === 2 && Math.abs(x - w) < 3) { M.quick = true; root.swiped(1); M.quick = false; } }, x => { if (dim) dim.style.opacity = Math.min(1, x / w); });
    },
    num, rise,
    /* a sheet comes up from the bottom on a phone, and settles into place on a computer */
    sheet(d, fresh, y) {
      const w = d.querySelector('.shw'), up = innerWidth < 701; if (up) { d.scrollTop = 1e5; w.scrollTop = fresh ? 0 : y; if (!d.dataset.on) { d.dataset.on = 1; Touch.rest(d, 'y', t => { if (!d.open || innerWidth > 700) return; if (!Touch.byHand()) { d.scrollTop = 1e5; return; } if (t < 3) { M.quick = true; root.shutSheet(); M.quick = false; } }, t => d.style.setProperty('--dim', Math.min(1, t / Math.max(1, d.scrollHeight - d.clientHeight)))); } d.style.setProperty('--dim', 1); }
      if (!fresh) return rise([...w.children], { y: 8 }); if (up) Touch.go(w, [{ transform: 'translateY(100%)' }, { transform: 'translateY(0)' }], { duration: 460 }); else go(d, [{ opacity: 0, transform: 'translateY(18px) scale(.97)' }, { opacity: 1, transform: 'none' }], { duration: 300 });
    },
    leave(d) { // the real one shuts at once, so nothing is blocked while its picture slides away
      if (!d.open) return; if (M.quick) { M.quick = false; return d.close(); } const up = innerWidth < 701, w = d.querySelector('.shw'), e = up ? w : d, r = e.getBoundingClientRect(), y = e.scrollTop, g = calm.matches || !d.animate ? null : e.cloneNode(true); d.close(); if (!g) return;
      g.removeAttribute('id'); all('[id]', g).forEach(e => e.removeAttribute('id')); g.inert = true; g.setAttribute('aria-hidden', 'true'); const v = document.createElement('div'); v.className = 'veil'; g.classList.add('gone'); g.style.cssText = `position:fixed;margin:0;left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;max-width:none;max-height:none;overflow:hidden;z-index:46;pointer-events:none`; if (up) { const c = getComputedStyle(w); g.style.padding = c.padding; g.style.display = c.display; } document.body.append(v, g); g.scrollTop = y; const ms = up ? 340 : 220;
      v.animate([{ opacity: 1 }, { opacity: 0 }], { duration: ms, fill: 'forwards' }); g.animate(up ? [{ transform: 'translateY(0)' }, { transform: 'translateY(100%)' }] : [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(8px) scale(.97)' }], { duration: ms, easing: up ? Touch.PUSH : SOFT, fill: 'forwards' }); setTimeout(() => { g.remove(); v.remove(); }, ms + 10);
    },
    toast(t, undo) { let e = $('#toast'); if (!e) { e = document.createElement('div'); e.id = 'toast'; e.setAttribute('role', 'status'); document.body.append(e); } clearTimeout(M.tt); e.textContent = t; if (undo) { const b = document.createElement('button'); b.className = 'txt'; b.id = 'undo2'; b.textContent = 'Undo'; e.append(' ', b); } e.classList.add('on'); M.tt = setTimeout(() => e.classList.remove('on'), 5200); },
    /* pick a card up with the mouse and drop it somewhere with data-drop */
    drags(card, drop) {
      let c = null, x, y, g = null, at = null, off;
      addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse' || e.button) return; c = e.target.closest?.(card); if (c) { x = e.clientX; y = e.clientY; } });
      addEventListener('pointermove', e => {
        if (!c) return; if (!g) { if (Math.hypot(e.clientX - x, e.clientY - y) < 6) return; const r = c.getBoundingClientRect(); off = [x - r.left, y - r.top]; g = c.cloneNode(true); g.className += ' lifted'; g.style.width = r.width + 'px'; document.body.append(g); c.classList.add('hole'); document.body.classList.add('dragging'); getSelection()?.removeAllRanges(); }
        g.style.transform = `translate(${e.clientX - off[0]}px,${e.clientY - off[1]}px) rotate(${Math.max(-4, Math.min(4, e.movementX * .4))}deg)`; const n = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-drop]'); if (n !== at) { at?.classList.remove('over'); at = n; at?.classList.add('over'); }
      });
      const end = e => { if (!c) return; const k = c; c = null; if (!g) return; const r = g.getBoundingClientRect(), t = at; g.remove(); g = null; at?.classList.remove('over'); at = null; k.classList.remove('hole'); document.body.classList.remove('dragging'); addEventListener('click', q => { q.stopPropagation(); q.preventDefault(); }, { capture: true, once: true }); setTimeout(() => dispatchEvent(new Event('dragdone')), 0); if (e.type === 'pointerup' && t && !t.contains(k)) { M.lift = { id: k.dataset.key || k.dataset.open, r }; drop(k.dataset.open, t.dataset.drop); } else { const z = k.getBoundingClientRect(); go(k, [{ transform: `translate(${r.left - z.left}px,${r.top - z.top}px)` }, { transform: 'none' }], { duration: 380 }); } };
      addEventListener('pointerup', end); addEventListener('pointercancel', end);
    },
  };
  document.addEventListener('unfold', e => charts(e.target));
  root.Motion = M;
})(window);
