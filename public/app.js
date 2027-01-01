/* app.js: address in, then the visitor's own house, its price and its measurements. The picture is stage.js. */
(function () {
  const $ = s => document.querySelector(s), C = COMPANY, body = document.body, esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`), usd = n => '$' + n.toLocaleString('en-US'), num = n => Math.round(n).toLocaleString('en-US'), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  $('#home').textContent = C.name;
  const nop = async () => true, real = Stage($('#stage')), stage = real || { room: nop, color: nop, wait: nop, show: nop, view: nop, pick: nop }, wide = matchMedia('(min-width:861px)'), sample = fetch('sample.json').then(r => r.json()).catch(() => null);
  let color = C.colors[0], shingle = C.shingles[0], now = null, turn = 0, tab = 'design', shown = 0, roll = 0;
  stage.color(color.tones, true); if (!real) $('#tip').textContent = "This browser can't draw the 3D view";

  /* the part of the screen that belongs to the house */
  function room() {
    const W = innerWidth, H = innerHeight, v = body.dataset.view, big = wide.matches;
    if (v === 'start') stage.room(big ? { x: 0, y: H * .25, w: W, h: H * .54 } : { x: 0, y: H * .27, w: W, h: H * .44 });
    else if (v === 'work') stage.room({ x: 0, y: H * .08, w: W, h: H * .68 });
    else { const r = $('#result').offsetWidth; stage.room(big ? { x: 24, y: 70, w: W - r - 64, h: H - 140 } : { x: 8, y: 56, w: W - 16, h: H * .46 - 70 }); }
  }
  function view(v) { body.dataset.view = v; body.classList.remove('form', 'typing'); for (const k of ['start', 'work', 'result']) $('#' + k).hidden = k !== v; $('#tip').hidden = v !== 'result'; room(); }
  const quiet = () => history.replaceState(null, '', location.pathname);
  async function home(msg) { const me = ++turn; now = null; view('start'); const o = $('#oops'); o.hidden = !msg; o.textContent = msg || ''; document.title = `${C.name}: see your roof, get your price`; const d = await sample; if (me === turn && d) stage.show(d.spec, d.points, true); }

  const say = (a, b = '') => { for (const [k, t] of [['#w1', a], ['#w2', b]]) { const e = $(k); if (e.textContent === t) continue; e.textContent = t; e.classList.remove('new'); void e.offsetWidth; e.classList.add('new'); } };
  async function ask(q) { const r = await fetch('api/quote?' + new URLSearchParams({ ...q, v: 3 })), d = await r.json().catch(() => null); if (!d) throw Error('The quote did not load. Please try again.'); if (d.err) throw Error(d.err); return d; }
  async function go(addr) {
    addr = addr.trim(); if (!addr) return; const me = ++turn, line = addr.split(',')[0]; document.activeElement?.blur(); $('#oops').hidden = true; view('work'); say('Finding your house', line); stage.wait();
    const late = setTimeout(() => me === turn && say($('#w1').textContent, 'Still going. The first one takes longer.'), 9000);
    try {
      const { at } = await ask({ find: addr }); if (me !== turn) return; say('Reading the laser scan', line);
      const h = await ask({ house: addr, at: at.join() }); if (me !== turn) return; clearTimeout(late);
      const g = Roof.build(h.spec); h.spec.real.facets.forEach((f, i) => { f.area = g.facets[i].area; }); if (h.points) say(`${num(h.points.seen)} laser points`, h.year ? `Your lot, scanned from the air in ${h.year}` : 'Your lot, scanned from the air'); else say('Drawing your house');
      const done = stage.show(h.spec, h.points, false, h.how !== 'measured'); now = { addr, h, g, m: Quote.measure(g), slopes: g.facets.map((f, i) => ({ ...f, i })).sort((a, b) => b.area - a.area), pick: null };
      await new Promise(r => setTimeout(r, calm ? 0 : 2700)); if (me !== turn) return; history.replaceState(null, '', '#' + encodeURIComponent(addr)); document.title = `${line} roof price, ${C.name}`; tab = h.how === 'measured' ? 'design' : 'measure'; draw(); view('result'); $('#tip').hidden = !h.points; await done;
    } catch (e) { clearTimeout(late); if (me === turn) { quiet(); home(e instanceof TypeError ? 'You seem to be offline. Check your connection and try again.' : e.message); } }
  }

  const PARTS = [['eave', 'Eaves', 'Bottom edges, where gutters hang'], ['rake', 'Rakes', 'Sloped edges at the ends'], ['ridge', 'Ridges', 'Level lines at the top'], ['hip', 'Hips', 'Outside corners'], ['valley', 'Valleys', 'Inside corners, where water runs'], ['step', 'Wall flashing', 'Where the roof meets a wall']];
  const side = { front: 'Front', back: 'Back', left: 'Left side', right: 'Right side', flat: 'Flat' }, rough = () => now.h.how !== 'measured', cost = (s = shingle) => Quote.price(now.m, s, now.h.how);
  function draw() {
    const { addr, h } = now;
    $('#result').innerHTML = `<div class="where"><span>${esc(addr.split(',')[0])}</span><button data-act="again">Change</button></div><div aria-live="polite">${h.many ? '<p class="price say">This one needs a visit</p><p class="under">The building is large and may hold several homes, so we can measure it but not price your part.</p>' : `<p class="price"></p><p class="under">${rough() ? 'A wide range, because we can’t confirm this roof' : 'Your new roof, installed'}</p>`}</div>
      <div class="tabs" role="tablist">${[...(rough() ? [] : [['design', 'Design']]), ['measure', rough() ? 'What we know' : 'Measurements'], ...(h.many ? [] : [['price', 'Price']])].map(([k, n]) => `<button role="tab" id="t-${k}" aria-controls="panel" data-tab="${k}">${n}</button>`).join('')}</div><div class="body" id="panel" role="tabpanel" tabindex="-1" style="outline:0"></div><div id="act"><button class="go" data-act="book">Book a free roof check</button></div>`;
    shown = 0; money(1400); panel();
  }
  const row = (k, n, v, how) => `<li><button class="row two" aria-pressed="false" data-pick="${k}"><span>${n}${how ? `<small>${how}</small>` : ''}</span><span>${v}</span></button></li>`, steep = p => p < 1 ? 'Nearly flat' : `${p}/12 pitch`;
  function panel() {
    const { h, m, slopes } = now; document.querySelectorAll('[data-tab]').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === tab)); $('#panel').setAttribute('aria-labelledby', 't-' + tab); $('#panel').scrollTop = 0;
    if (tab === 'design') { const base = cost(C.shingles[0]).total; $('#panel').innerHTML = `<div><p class="cname">${color.name}</p><div class="sw" role="radiogroup" aria-label="Shingle color">${C.colors.map((c, i) => `<button role="radio" aria-label="${c.name}" aria-checked="${c === color}" data-color="${i}" style="--d:${c.tones[0]};--c:${c.tones[1]};--l:${c.tones[2]}"></button>`).join('')}</div><div role="radiogroup" aria-label="Shingle type">${C.shingles.map((s, i) => `<button class="opt" role="radio" aria-checked="${s === shingle}" data-kind="${i}"><b>${s.name}</b><em>${h.many ? '' : i ? '+' + usd(Math.round((cost(s).total - base) / 100) * 100) : 'Included'}</em><small>${s.about}</small></button>`).join('')}</div></div>`; }
    else if (tab === 'measure' && rough()) $('#panel').innerHTML = `<div><ul class="list"><li><div class="row two"><span>Roof area<small>${h.points ? 'Our best estimate' : 'Estimated from the map outline'}</small></span><span>About ${num(Math.round(m.area / 100) * 100)} sq ft</span></div></li></ul><p class="note">${h.points ? `This is the real laser scan of your lot${h.year ? `, made in ${h.year}` : ''}. We drew a roof from it, and it didn't match the scan closely enough, so we won't show you one that may be wrong.` : 'No laser scan covers this house yet, so there is nothing to measure from.'} We'll measure it at a free roof check.</p></div>`;
    else if (tab === 'measure') $('#panel').innerHTML = `<div><ul class="list">${row('all', 'Roof area', num(m.area) + ' sq ft', `${m.sq.toFixed(1)} squares`)}<li><div class="row two"><span>Main slope<small>${m.pitch < 1 ? 'Hardly any rise' : `Rises ${m.pitch} inches every foot`}</small></span><span>${m.pitch < 1 ? 'Nearly flat' : m.pitch + '/12'}</span></div></li>${PARTS.filter(([k]) => m[k] > 0).map(([k, n, w]) => row(k, n, num(m[k]) + ' ft', w)).join('')}</ul><details><summary>Every slope, ${slopes.length} in all</summary><ul class="list">${slopes.map(f => row('f' + f.i, side[f.name.split(', ').pop()] || 'Slope', num(f.area) + ' sq ft', steep(Math.round(f.pitch)))).join('')}</ul></details><p class="note">${h.year ? `From a public laser scan made in ${h.year}. Anything built since won't show.` : 'No scan covers this house yet, so the roof is a guess from its outline on the map.'}${h.test?.hit ? ` We checked this roof against ${h.test.n} laser points it was not drawn from, and it was within 10 inches of ${Math.round(h.test.hit * 100)}% of them.` : ''} Doors and windows are guesses.</p></div>`;
    else { const p = cost(); $('#panel').innerHTML = `<div><ul class="list">${p.rows.map(r => `<li><div class="row two"><span>${r.name}<small>${r.how}</small></span><span>${usd(r.cost)}</span></div></li>`).join('')}<li><div class="row sum"><span>Middle of your range</span><span>${usd(p.total)}</span></div></li></ul><p class="note">We confirm the exact price at a free roof check.</p></div>`; }
  }
  function money(ms = 700) { // the price rolls to its new value
    const e = $('.price'); if (!e || e.classList.contains('say')) return; const p = cost(), from = shown || p.total * .6, ratio = [p.low / p.total, p.high / p.total], id = ++roll, t0 = performance.now(), put = v => { shown = v; e.textContent = `${usd(Math.round(v * ratio[0] / 100) * 100)} – ${usd(Math.round(v * ratio[1] / 100) * 100)}`; }; e.setAttribute('aria-label', `${usd(p.low)} to ${usd(p.high)}`);
    const step = t => { if (id !== roll) return; const k = calm ? 1 : Math.min(1, (t - t0) / ms); put(from + (p.total - from) * (1 - Math.pow(1 - k, 4))); if (k < 1) requestAnimationFrame(step); else e.textContent = `${usd(p.low)} – ${usd(p.high)}`; }; step(t0);
  }
  function pick(k) { now.pick = now.pick === k ? null : k; document.querySelectorAll('[data-pick]').forEach(b => b.setAttribute('aria-pressed', b.dataset.pick === now.pick)); const p = now.pick; stage.pick(!p ? null : p === 'all' ? { all: 1 } : /^f\d/.test(p) ? { facet: +p.slice(1) } : { edge: p }); }

  $('#result').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset, mark = sel => document.querySelectorAll(sel).forEach(x => x.setAttribute('aria-checked', x === b));
    if (d.tab && d.tab !== tab) { const was = tab; tab = d.tab; now.pick = null; panel(); if (tab === 'measure' && !rough()) stage.view('plan'); else if (was === 'measure') stage.view('hero'); $('#tip').hidden = tab === 'measure' && !rough() || !now.h.points; }
    else if (d.color) { color = C.colors[d.color]; mark('[data-color]'); $('.cname').textContent = color.name; stage.color(color.tones); }
    else if (d.kind) { shingle = C.shingles[d.kind]; mark('[data-kind]'); money(); }
    else if (d.pick) pick(d.pick);
    else if (d.act === 'again') { const a = now.addr; quiet(); home(); $('#addr').value = a; $('#addr').focus(); $('#addr').select(); }
    else if (d.act === 'book') { body.classList.add('form'); $('#act').innerHTML = `<form id="book"><input id="b-name" aria-label="Your name" placeholder="Your name" autocomplete="name" required><input type="tel" aria-label="Phone number" placeholder="Phone number" autocomplete="tel" required><button class="go">Ask for a visit</button></form>`; $('#b-name').focus(); }
  });
  $('#result').addEventListener('keydown', e => { if (!/^Arrow(Left|Right)$/.test(e.key) || !e.target.matches('[role=tab],[role=radio]')) return; const L = [...e.target.parentElement.querySelectorAll(`[role=${e.target.getAttribute('role')}]`)], n = L[(L.indexOf(e.target) + (e.key === 'ArrowRight' ? 1 : L.length - 1)) % L.length]; n.focus(); n.click(); e.preventDefault(); });
  $('#result').addEventListener('submit', e => { e.preventDefault(); body.classList.remove('form'); $('#act').innerHTML = `<p id="sent" tabindex="-1" style="outline:0">This is a demo, so nothing was sent.</p>`; $('#sent').focus(); });
  $('#ask').addEventListener('submit', e => { e.preventDefault(); go($('#addr').value); });
  $('#addr').addEventListener('input', e => { if (e.detail === 'picked') $('#ask').requestSubmit(); else $('#oops').hidden = true; });
  $('#addr').addEventListener('focus', () => body.classList.add('typing')); $('#addr').addEventListener('blur', () => setTimeout(() => document.activeElement !== $('#addr') && body.classList.remove('typing'), 120));
  $('#home').addEventListener('click', e => { e.preventDefault(); quiet(); $('#addr').value = ''; home(); });
  $('#stage').addEventListener('touched', () => { $('#tip').style.opacity = 0; }, { once: true });
  addEventListener('resize', room); addEventListener('hashchange', () => { const a = read(); if (a && a !== now?.addr) go(a); });
  const read = () => { try { return decodeURIComponent(location.hash.slice(1)); } catch { return ''; } }, first = read(); if (first) { $('#addr').value = first; go(first); } else home();
})();
