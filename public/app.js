/* app.js: address in, then the visitor's own house, its price and its measurements. The picture, and the giant words in it, are stage.js. */
(function () {
  const $ = s => document.querySelector(s), C = COMPANY, body = document.body, esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`), usd = n => '$' + Math.round(n).toLocaleString('en-US'), num = n => Math.round(n).toLocaleString('en-US'), calm = matchMedia('(prefers-reduced-motion: reduce)').matches, hundred = n => Math.round(n / 100) * 100;
  $('#home').textContent = C.name;
  const host = $('#stage');
  const real = Stage(host), nop = async () => true, stage = real || Object.fromEntries(['room', 'color', 'wait', 'show', 'view', 'pick', 'layers', 'big', 'cap', 'day'].map(k => [k, nop])), wide = matchMedia('(min-width:1001px),(min-width:600px) and (max-height:500px)'), sample = fetch('sample.json').then(r => r.json()).catch(() => null);
  if (!real) { $('#big').classList.remove('sr'); $('#big').style.cssText = 'position:fixed;top:26%;left:0;right:0;text-align:center;font-size:clamp(44px,11vw,150px);line-height:1;letter-spacing:-.05em'; }
  let color = C.colors[0], shingle = C.shingles[0], now = null, turn = 0, tab = 'design', at = ''; // at: the address on screen or on its way
  stage.color(color.tones, true);

  /* day and night: the sun sets over the whole page at once, and the choice is kept for the next visit */
  const root = document.documentElement, dark = () => root.classList.contains('night'), lamp = $('#night'); let set = 0; lamp.setAttribute('aria-checked', dark()); if (dark()) stage.day(false, true);
  lamp.addEventListener('click', () => {
    const n = !dark(), me = ++set; root.classList.add('turning'); root.classList.toggle('night', n); lamp.setAttribute('aria-checked', n); $('meta[name=theme-color]').content = n ? '#06080c' : '#c4cad1'; stage.day(!n); setTimeout(() => me === set && root.classList.remove('turning'), 2700);
    try { localStorage.setItem('light', n ? 'night' : 'day'); } catch { }
  });

  /* who gets which part of the screen: the giant words up top in a space of their own, and the house below them */
  function room() {
    const W = host.clientWidth, H = host.clientHeight, v = body.dataset.view, big = wide.matches, d = v === 'result' ? $('#dock').offsetHeight : 0, top = ($('#say').offsetHeight ? $('#say').getBoundingClientRect().bottom : 70) + (big ? 20 : 16), side = big ? W * .04 : 14;
    const under = (w, h, y = top) => { const b = { x: W * (1 - w) / 2, y, w: W * w, h: H * h }, t = said.at || ' '; stage.big(null, b); return y + (+stage.cap(t, b) || b.h) * (/[gpqy]/.test(t) ? 1.3 : 1.16) + H * (big ? .022 : .018); }; // where the words end
    const house = (y, end, x = side, w = W - side * 2) => stage.room({ x, y, w, h: Math.max(60, end - y) });
    if (v === 'start' && keys && !keys.tight) { const y = under(.86, keys.h * .2 / H, keys.t + 62); house(y - H * .018 + 8, keys.ask - 12); } // the phone's keyboard is up: the same picture, in what is left of the screen
    else if (v === 'start') { const y = under(big ? .8 : .88, big ? .17 : .22, big ? Math.min(96, H * .115) : Math.max(64, H * .1)); house(y, $('#say').getBoundingClientRect().top - (big ? 20 : 14)); }
    else if (v === 'work') house(H * (big ? .42 : .39), H * .71); // close to where the price will leave it
    else if (now && !now.h.points && !now.sure) under(.9, .17, H * .36);
    else if (tab === 'price') { const y = under(big ? .8 : .9, big ? .12 : .085); big ? house(y, H - (H < 500 ? 64 : 90), W * .17, W * .46) : house(y, H - d - 10, 10, W * .56); }
    else if (tab === 'measure') house(under(big ? .8 : .9, big ? .12 : .085), H - d - 14);
    else house(under(big ? .9 : .88, big ? .19 : .2), H - (big ? d * .55 + 24 : d + 12));
  }
  /* nothing is ever cut: a part of the page that leaves is copied where it stood and fades out, while the next one comes in */
  function ghost(el, to = el?.parentElement) {
    if (calm || !el || !el.getClientRects().length || !el.textContent.trim()) return; const r = el.getBoundingClientRect(), s = getComputedStyle(el), g = el.cloneNode(true), I = el.querySelectorAll('input'); g.inert = true; g.removeAttribute('role'); g.removeAttribute('aria-live'); g.setAttribute('aria-hidden', 'true'); g.classList.remove('new');
    g.querySelectorAll('input').forEach((x, i) => { x.value = I[i].value; }); g.querySelectorAll('[id]').forEach(x => x.removeAttribute('id')); Object.assign(g.style, { position: 'fixed', left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px', right: 'auto', bottom: 'auto', margin: 0, transform: 'none', animation: 'none', transition: 'none', pointerEvents: 'none', translate: 'none', display: s.display });
    to === el.parentElement ? el.after(g) : to.append(g); g.animate({ opacity: [s.opacity, 0] }, { duration: 200, easing: 'ease-out', fill: 'forwards' }).onfinish = () => g.remove();
  }
  function leave(v) { const was = body.dataset.view; if (was === v) return; body.classList.add('live'); if (was === 'start') ghost($('#ask')); else if (was === 'work') ghost($('#work')); else { [...$('#dock').children].forEach(e => ghost(e, body)); ghost($('#where')); } }
  /* a phone's keyboard covers the page instead of shrinking it, and may push it up too. visualViewport says what can still be seen: the address box stands on the keyboard, and the rest moves up with it */
  let keys = null, soon = 0, full = [0, 0];
  function tidy(quick) {
    const E = visualViewport, H = host.clientHeight, f = $('#ask'), a = $('#addr'), was = keys, low = f.offsetTop + f.offsetHeight, h = E && E.scale < 1.05 ? Math.min(H, E.height) : H, t = E ? Math.max(0, Math.min(E.offsetTop, H - h)) : 0;
    const typing = body.dataset.view === 'start' && document.activeElement === a, W = host.clientWidth; if (!typing || full[0] !== W) full = [W, H]; const short = full[1] - H > 120; // some phones do shrink the page
    keys = typing && low && (H - h > 120 || short) ? { t, h, up: Math.min(0, t + h - 12 - low), ask: 0 } : null; if (keys) { keys.ask = f.offsetTop + keys.up; keys.tight = keys.ask - t < 210; } const few = keys && keys.ask - t < 180; // too little left for a picture, or for the header over a list
    const S = body.style; body.classList.toggle('keys', !!keys); body.classList.toggle('tight', !!keys?.tight); body.classList.toggle('few', !!few); if (keys) { S.setProperty('--up', keys.up + 'px'); S.setProperty('--top', keys.t + 'px'); S.setProperty('--list', keys.ask - t - (few ? 16 : 62) + 'px'); } else for (const k of ['--up', '--top', '--list']) S.removeProperty(k);
    if (!quick && (keys && !keys.tight || was && !was.tight) && body.dataset.view === 'start') room();
  }
  const later = () => { cancelAnimationFrame(soon); soon = requestAnimationFrame(() => tidy()); };
  if (window.visualViewport) for (const k of ['resize', 'scroll']) visualViewport.addEventListener(k, later);
  function view(v) { body.dataset.view = v; tidy(true); $('#work').hidden = v !== 'work'; $('#dock').hidden = $('#where').hidden = v !== 'result'; room(); }
  function say(t, fine = '') { const e = $('#say'); if (e.textContent === (fine ? t + ' ' + fine : t)) return; ghost(e); e.textContent = t; if (fine) { const s = document.createElement('small'); s.textContent = fine; e.append(' ', s); } e.classList.remove('new'); void e.offsetWidth; e.classList.add('new'); }
  const HELLO = ['Price a new roof', 'Type your address to see your house in 3D and what a new roof costs.', "It's free, and you don't have to give your phone number."]; // also in index.html, for the first paint
  const said = { at: '' };
  function words(t) { const two = t === HELLO[0] && !wide.matches; said.at = two ? 'Price a\nnew roof' : t; $('#big').textContent = t; stage.big(said.at); room(); }
  const clean = () => { for (const d of document.querySelectorAll('dialog[open]')) d.close(); $('#dock').innerHTML = ''; };
  const quiet = () => { if (location.hash) history.pushState(null, '', location.pathname); };
  async function home(msg) { const me = ++turn; leave('start'); now = null; at = ''; tab = 'design'; shingle = C.shingles[0]; clean(); say(HELLO[1], HELLO[2]); words(HELLO[0]); view('start'); const o = $('#oops'); o.hidden = !msg; o.textContent = msg || ''; if (/try again/i.test(msg || '') && $('#addr').value) { const b = document.createElement('button'); b.textContent = 'Try again'; b.onclick = () => $('#ask').requestSubmit(); o.append(b); } document.title = `${C.name}: what a new roof costs on your house`; const d = await sample; if (me === turn && d) stage.show(d.spec, d.points, true, false, () => { }, color.tones); }

  const tell = (a, b = '') => { for (const [k, t] of [['#w1', a], ['#w2', b]]) { const e = $(k); if (e.textContent === t) continue; ghost(e); e.textContent = t; e.classList.remove('new'); void e.offsetWidth; e.classList.add('new'); } };
  async function ask(q) { const r = await fetch('api/quote?' + new URLSearchParams({ ...q, v: 8 })), d = await r.json().catch(() => null); if (!d) throw Error('The quote did not load. Please try again.'); if (d.err) throw Error(d.err); return d; }
  async function go(addr) {
    addr = addr.trim(); if (!addr) return; leave('work'); clean(); now = null; at = addr; if (read() !== addr) history.pushState(null, '', '#' + encodeURIComponent(addr)); const me = ++turn, line = addr.split(',')[0].replace(/\d+(ST|ND|RD|TH)\b|\b[A-Z]{4,}\b/g, w => w[0] + w.slice(1).toLowerCase()); document.activeElement?.blur(); $('#oops').hidden = true; say(''); view('work'); tell('Finding your house', line); $('#big').textContent = said.at = ''; stage.wait();
    const late = setTimeout(() => me === turn && tell($('#w1').textContent, 'Still going. The first one takes longer.'), 9000), later = setTimeout(() => me === turn && tell($('#w1').textContent, 'The scan for this area is slow to load. It can take about a minute.'), 20000);
    try {
      const { at: spot } = await ask({ find: addr }); if (me !== turn) return; tell('Reading the laser scan', line);
      const [h, st] = await Promise.all([ask({ house: addr, at: spot.join() }), Places.state(addr, spot).catch(() => '')]); if (me !== turn) return; clearTimeout(late); clearTimeout(later);
      const g = Roof.build(h.spec); h.spec.real.facets.forEach((f, i) => { f.area = g.facets[i].area; }); if (h.points) tell(`${num(h.points.seen)} laser points`, h.year ? `Your lot, scanned from the air in ${h.year}` : 'Your lot, scanned from the air'); else tell('Drawing your house');
      const sure = h.how === 'measured'; now = { addr, spot, st, h, g, sure, m: Quote.measure(g), pick: null }; tab = 'design'; let seen; const met = new Promise(r => { seen = r; }), done = stage.show(h.spec, h.points, false, !sure, seen);
      await Promise.race([met, done, new Promise(r => setTimeout(r, 7000))]); // a slow screen never holds back the price
      if (me !== turn) return; document.title = `${line} roof price, ${C.name}`; $('#where span').textContent = line; leave('result'); dock(); view('result'); headline(); room(); await done;
    } catch (e) { clearTimeout(late); clearTimeout(later); if (me === turn) { history.replaceState(null, '', location.pathname); home(e instanceof TypeError ? 'You seem to be offline. Check your connection and try again.' : e.message); } }
  }

  /* ---------- the result ---------- */
  const PARTS = [['ridge', 'Ridges'], ['hip', 'Hips'], ['valley', 'Valleys'], ['eave', 'Eaves'], ['rake', 'Rakes'], ['step', 'Wall flashing']], cost = (s = shingle) => Quote.price(now.m, s, now.h.how, now.st, now.h.range);
  const FINE = "Estimate only. Prices aren't 100% accurate.";
  const WHY = { // why a roof is not drawn: the line up top, then the note below the scan
    which: ["We can't tell which building this address is", "This is the real laser scan of the closest building{y}. If it isn't yours, try the full address with the city and ZIP code."],
    scan: ["The laser scan doesn't cover this whole house", "This is the part it reached{y}."],
    scans: ["Two laser scans of this roof disagree", "The roof may have changed since the one shown here{y}."],
    fit: ["We can't confirm the shape of this roof yet", "This is the real laser scan of your lot{y}. The roof we drew from it didn't match closely enough to show you."] };
  function headline() { // the one big fact of each view
    const { h, m, sure } = now, p = cost(), q = h.test;
    if (h.many) { say('This building is large and may hold several homes, so we can measure it but not price your part.'); if (tab !== 'measure') return words("Let's visit"); }
    if (tab === 'measure') { const near = h.range ? `${h.range[0].toFixed(1)} to ${h.range[1].toFixed(1)} squares` : ''; say(near && q?.hit ? `Most likely ${near}. ${Math.round(q.hit * 100)}% of ${num(q.n)} test points landed within 10 inches.` : q?.hit && !wide.matches ? `${m.sq.toFixed(1)} squares. ${Math.round(q.hit * 100)}% of ${num(q.n)} test points landed within 10 inches.` : q?.hit ? `Tested on ${num(q.n)} laser points we held back. ${Math.round(q.hit * 100)}% landed within 10 inches${h.year ? `, on a ${h.year} scan` : ''}.` : 'Measured from a public laser scan.'); return words(`${num(m.area)} sq ft`); }
    if (!sure) { say(`${h.points ? (WHY[q?.why] || WHY.fit)[0] : 'No laser scan covers this house yet'}, so this is a wide range.`, FINE); return words(`${usd(p.low)} – ${usd(p.high)}`); }
    say(tab === 'price' ? `${num(m.area)} sq ft of roof at ${usd(p.square)} per square (100 sq ft).` : `Your new roof, installed. Most likely ${usd(p.low)} to ${usd(p.high)}.`, FINE); words(usd(hundred(p.total)));
  }
  function dock() {
    const { h, m, sure } = now, T = [['design', 'Design'], ['measure', 'Measurements'], ...(h.many ? [] : [['price', 'Price']])], off = `<button class="go" data-act="book"${now.booked ? ' disabled' : ''}>${now.booked ? 'Roof check requested' : 'Book a free roof check'}</button>`; let left = '', top = '';
    if (!sure) left = `<p class="note left">${h.points && h.many ? `This is the real laser scan of the building${h.year ? `, made in ${h.year}` : ''}.` : h.points ? (WHY[h.test?.why] || WHY.fit)[1].replace('{y}', h.year ? `, made in ${h.year}` : '') : 'There is nothing to measure from yet.'} We'll measure it at a free roof check.</p>`;
    else if (tab === 'design') left = `<div class="left"><p class="cname">${color.name}</p><div class="sw" role="radiogroup" aria-label="Shingle color">${C.colors.map((c, i) => `<button role="radio" aria-label="${c.name}" aria-checked="${c === color}" data-color="${i}" style="--d:${c.tones[0]};--c:${c.tones[1]};--l:${c.tones[2]}"></button>`).join('')}</div></div>`;
    else if (tab === 'price') { const base = cost(C.shingles[0]).total; left = `<div class="left opts" role="radiogroup" aria-label="Shingle type">${C.shingles.map((s, i) => `<button role="radio" aria-checked="${s === shingle}" data-kind="${i}"><b>${s.name}</b><span>${i ? '+' + usd(hundred(cost(s).total) - hundred(base)) : 'Included'}</span></button>`).join('')}<button class="more" data-act="lines">See every line</button></div>`; }
    else { top = `<ul class="spec"><li class="sq"><div><b>${m.sq.toFixed(1)}</b><small>Squares</small></div></li><li><div><b>${m.pitch < 1 ? 'Flat' : m.pitch + '/12'}</b><small>Main slope</small></div></li>${PARTS.filter(([k]) => m[k] >= 3).map(([k, n]) => `<li><button aria-pressed="false" data-pick="${k}"><b>${num(m[k])} ft</b><small>${n}</small></button></li>`).join('')}</ul>`; left = '<span class="left"></span>'; }
    const D = $('#dock'), had = D.querySelector('.tabs'), N = document.createElement('div'); N.innerHTML = `${top}${left}${sure ? `<div class="tabs" role="tablist">${T.map(([k, n]) => `<button role="tab" data-tab="${k}" aria-selected="${k === tab}">${n}</button>`).join('')}</div>` : '<span></span>'}${off}`;
    if (!had || !sure) { D.dataset.tab = tab; N.childNodes.forEach(x => x.classList.add('new')); D.replaceChildren(...N.childNodes); return; }
    T.forEach(([k]) => had.querySelector(`[data-tab=${k}]`).setAttribute('aria-selected', k === tab)); D.querySelector('.go').replaceWith(N.querySelector('.go')); // the tabs and the button stay put, only what belongs to the tab changes
    if (D.dataset.tab !== tab) { D.querySelectorAll('.spec,.left').forEach(x => { ghost(x, body); x.remove(); }); [...N.querySelectorAll('.spec,.left')].reverse().forEach(x => { x.classList.add('new'); D.prepend(x); }); }
    D.dataset.tab = tab;
  }
  function layers() { // the price, as the roof coming apart
    const W = wide.matches, low = innerHeight < 500, R = cost().rows, sum = part => R.filter(r => r.part === part).reduce((a, r) => a + r.cost, 0), L = [[3, 'caps', 'Ridge and hip caps'], [2, 'shingles', W ? `${shingle.name} shingles` : 'New shingles'], [1, 'under', W ? 'Underlayment, ice shield and edge' : 'Underlayment']];
    stage.layers([...L.map(([k, part, n]) => ({ k, v: sum(part), n })).filter(o => o.v), { k: 0, v: sum('off'), n: W ? 'Old roof off, and the work' : 'Old roof and labor' }].map(o => ({ k: o.k, html: `<b>${usd(o.v)}</b><small>${o.n}</small>`, h: low ? 33 : W ? 56 : innerHeight < 620 ? 31 : innerHeight < 640 ? 39 : 46 })));
  }
  function show(t) { const was = tab; if (t === was) return; tab = t; now.pick = null; dock(); if (t === 'price') layers(); stage.view(t === 'measure' ? 'plan' : t === 'price' ? 'layers' : 'hero'); headline(); room(); $(`[data-tab=${t}]`).focus({ preventScroll: true }); }
  function lines() { // every line of the price, and where the numbers come from
    const p = cost(), d = $('#lines'), pct = Math.round((p.factor - 1) * 100), where = Places.called(now.st);
    d.innerHTML = `<form method="dialog"><h2>${usd(hundred(p.total))}</h2><button aria-label="Close">Close</button></form><p>${num(now.m.area)} sq ft of roof, ${(now.m.sq).toFixed(1)} squares, at ${usd(p.square)} per square. ${FINE}</p><table>${p.rows.map(r => `<tr><th scope="row">${r.name}<small>${r.how}</small></th><td>${usd(r.cost)}</td></tr>`).join('')}</table>
      <p class="keep"><button data-do="share">Share this quote</button><button data-do="print">Print it</button></p>
      <div class="paper"><h3>Measurements</h3><p>${esc(now.addr)}${now.h.year ? `. Measured from a ${now.h.year} laser scan from the air` : ''}. Main slope ${now.m.pitch < 1 ? 'flat' : now.m.pitch + '/12'}. ${PARTS.filter(([k]) => now.m[k] >= 3).map(([k, n]) => `${n} ${num(now.m[k])} ft`).join(', ')}.</p></div>
      <p>Not included: a second old layer adds about ${usd(p.layer)}, and rotten wood is about $80 a sheet. Nobody can see either from the air.</p>
      ${p.own ? '' : `<p>${where ? `${where} prices run ${pct ? `about ${Math.abs(pct)}% ${pct > 0 ? 'above' : 'below'}` : 'close to'} the US average. ` : ''}These are researched prices, not an offer. Most lines come from an <a href="https://cityofpaola.com/DocumentCenter/View/4160/Adjusters-Estimate-April-Hail-Storm" target="_blank" rel="noopener">April 2026 insurance price list</a>, adjusted for local pay and prices. The totals were checked against <a href="https://roofmarketplace.com/roof-replacement-guide/roof-replacement-cost/" target="_blank" rel="noopener">real bids from the past year</a>.</p>`}`; d.showModal(); d.scrollTop = 0;
  }
  $('#lines').addEventListener('click', async e => {
    if (e.target === e.currentTarget) return e.target.close(); const b = e.target.closest('[data-do]'); if (!b) return; if (b.dataset.do === 'print') return print();
    if (navigator.share && matchMedia('(pointer:coarse)').matches) return navigator.share({ title: document.title, url: location.href }).catch(() => { });
    try { await navigator.clipboard.writeText(location.href); b.textContent = 'Link copied'; } catch { b.textContent = 'Copy the address bar to share'; }
  });
  const mark = (sel, b) => document.querySelectorAll(sel).forEach(x => x.setAttribute('aria-checked', x === b));
  function back() { if (!now) return; const a = now.addr; quiet(); home(); $('#addr').value = a; $('#addr').focus(); $('#addr').select(); }
  $('#where button').addEventListener('click', back);
  $('#dock').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (d.tab) show(d.tab);
    else if (d.color) { color = C.colors[d.color]; mark('[data-color]', b); $('.cname').textContent = color.name; stage.color(color.tones); }
    else if (d.kind) { shingle = C.shingles[d.kind]; mark('[data-kind]', b); layers(); headline(); }
    else if (d.pick) { now.pick = now.pick === d.pick ? null : d.pick; document.querySelectorAll('[data-pick]').forEach(x => x.setAttribute('aria-pressed', x.dataset.pick === now.pick)); stage.pick(now.pick ? { edge: now.pick } : null); }
    else if (d.act === 'lines') lines();
    else if (d.act === 'book') ask4visit();
  });
  $('#dock').addEventListener('keydown', e => { if (!/^Arrow(Left|Right)$/.test(e.key) || !e.target.matches('[role=tab],[role=radio]')) return; const role = e.target.getAttribute('role'), L = [...e.target.parentElement.querySelectorAll(`[role=${role}]`)], n = L[(L.indexOf(e.target) + (e.key === 'ArrowRight' ? 1 : L.length - 1)) % L.length]; n.focus(); n.click(); e.preventDefault(); });
/* ---------- booking a roof check: who to call, sent with the house and the price on screen ---------- */
  function ask4visit() {
    const d = $('#visit'), pick = (n, label, O) => `<label>${label}<select name="${n}">${O.map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select></label>`, line = $('#where span').textContent;
    d.innerHTML = `<form id="book"><h2>Book a free roof check</h2><p>For ${esc(line)}. A roofer will call you to set a time.</p>
      <label>Name<input name="name" autocomplete="name" maxlength="80" required></label><label>Phone<input name="phone" type="tel" autocomplete="tel" maxlength="30" required></label>
      <label class="wide">Email (optional)<input name="email" type="email" autocomplete="email" maxlength="120"></label>
      ${pick('reason', 'Reason', [['', 'Choose one'], ['leak', 'It leaks'], ['storm', 'Storm damage'], ['old', "It's getting old"], ['price', 'Just comparing prices'], ['other', 'Something else']])}${pick('when', 'Best time to call', [['any', 'Any time'], ['morning', 'Morning'], ['afternoon', 'Afternoon'], ['evening', 'Evening']])}
      <input class="trap" name="website" tabindex="-1" autocomplete="off" aria-hidden="true"><p class="wide bad" role="alert" hidden></p>
      <button class="go wide">Book my roof check</button><button type="button" class="no wide" data-act="cancel">Cancel</button><p class="wide fine">We send the roofer what you type here, your address, and the measurements and price you saw.</p></form>`;
    const f = $('#book'), id = Array.from(crypto.getRandomValues(new Uint8Array(10)), x => x.toString(16).padStart(2, '0')).join(''), me = now;
    f.querySelector('.no').onclick = () => d.close(); d.onclick = e => { if (e.target === d && !f.name.value && !f.phone.value) d.close(); }; d.onclose = () => { setTimeout(() => { if (!d.open) d.innerHTML = ''; }, 300); $('[data-act=book]')?.focus(); };
    f.onsubmit = async e => {
      e.preventDefault(); const b = f.querySelector('.go'), bad = f.querySelector('.bad'), v = Object.fromEntries(new FormData(f)), p = me.h.many ? null : cost(), h = me.h; if (b.disabled) return;
      bad.hidden = true; if (v.phone.replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '').length !== 10) { bad.textContent = 'Please check the phone number. It needs 10 digits.'; bad.hidden = false; return f.phone.focus(); }
      b.disabled = true; b.textContent = 'Sending';
      const quote = p && { total: me.sure ? hundred(p.total) : null, low: hundred(p.low), high: hundred(p.high), squares: +me.m.sq.toFixed(2), square: me.sure ? Math.round(p.square) : null, shingle: shingle.id, color: color.id };
      const post = () => fetch('api/book', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...v, id, addr: me.addr, quote, house: { how: h.how, sq: h.sq, range: h.range, year: h.year, test: h.test, at: me.spot, spec: h.spec } }) });
      let err, link = ''; try { let r = await post(); if (r.status >= 500) r = await post(); if (!r.ok) err = r.status === 429 ? 'That was a lot of tries. Please wait ten minutes and try again.' : (await r.json().catch(() => ({}))).err || 'Your request did not go through. Please try again.'; else { const c = (await r.json().catch(() => ({}))).card; if (/^\/c\/[A-Za-z0-9]{24}$/.test(c || '')) link = c; } } catch { err = 'You seem to be offline. Check your connection and try again.'; }
      if (now !== me || !f.isConnected) return; if (err) { bad.textContent = err; bad.hidden = false; b.disabled = false; b.textContent = 'Book my roof check'; return; }
      me.booked = true; const next = link ? `<h2 id="sent" tabindex="-1">Request sent</h2><p>Now pick a time for the roof check at ${esc(line)}. The roofer already has your measurements${p ? ' and the price you saw' : ''}.</p><a class="go wide" href="${link}">Pick a time</a><button type="button" class="no wide">Later</button>` : '';
      f.innerHTML = next || `<h2 id="sent" tabindex="-1">Request sent</h2><p>A roofer will call ${esc(v.phone.trim())} to set a time for ${esc(line)}. They already have your measurements${p ? ' and the price you saw' : ''}.</p><button type="button" class="go wide">Done</button>`; f.querySelector('button').onclick = () => d.close(); f.onsubmit = e => e.preventDefault(); $('#sent').focus(); dock(); room();
    };
    d.showModal(); d.scrollTop = 0;
  }
  $('#ask').addEventListener('submit', e => { e.preventDefault(); go($('#addr').value); });
  $('#addr').addEventListener('input', e => { if (e.detail === 'picked') $('#ask').requestSubmit(); else $('#oops').hidden = true; });
  $('#addr').addEventListener('focus', later); $('#addr').addEventListener('blur', () => setTimeout(later, 60));
  $('#home').addEventListener('click', e => { e.preventDefault(); quiet(); $('#addr').value = ''; home(); });
  addEventListener('resize', () => { if (body.dataset.view === 'start') words(HELLO[0]); tidy(true); room(); if (tab === 'price' && now) layers(); }); addEventListener('popstate', () => { const a = read(); if (a === at) return; $('#addr').value = a; if (a) go(a); else home(); }); // the browser's back and forward buttons
  const read = () => { try { return decodeURIComponent(location.hash.slice(1)); } catch { return ''; } }, first = read();
  document.fonts.load('600 100px Geist').catch(() => { }).then(() => { if (first) { $('#addr').value = first; go(first); } else home(); });
})();
