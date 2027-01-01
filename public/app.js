/* app.js: address in, then the visitor's own house, its price and its measurements. */
(function () {
  const $ = s => document.querySelector(s), C = COMPANY, esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`), usd = n => '$' + n.toLocaleString('en-US'), num = n => Math.round(n).toLocaleString('en-US');
  $('#co').textContent = C.name;

  /* what house3d.js needs to know about a house */
  const shapes = new WeakMap();
  window.Engine = { geom(c) { if (!shapes.has(c.spec)) shapes.set(c.spec, Roof.build(c.spec)); return shapes.get(c.spec); }, damaged: () => null, n0: num, EDGES: { eave: ['eave'], rake: ['rake'], ridge: ['ridge'], hip: ['hip'], valley: ['valley'], step: ['step'] } };
  const stage = $('#stage'), wide = matchMedia('(min-width:861px)'), house = House3D(stage, { theme: 'day', drift: true, elev: 20 });
  const sample = { id: 'sample', finds: [], m: {}, spec: { kind: 'gable', L: 46, W: 30, p: 9, stories: 2, wing: { cx: 33, w: 18, d: 7 }, garage: { g: 22, w: 24 }, chimney: 1, pipes: 2, vents: 0 } };
  let color = C.colors[0], shingle = C.shingles[0], now = null, turn = 0;

  function view(v) {
    document.body.dataset.view = v; for (const k of ['start', 'work', 'result']) $('#' + k).hidden = k !== v; $('#tip').hidden = v !== 'result' || !house;
    if (house) { Object.assign(house.opt, v === 'start' ? { top: innerHeight * (wide.matches ? .16 : .56), bottom: 0, zoom: wide.matches ? .88 : .8 } : { top: wide.matches ? 40 : 30, bottom: 20, zoom: wide.matches ? .9 : .78 }); house.size(); }
  }
  const quiet = () => { history.replaceState(null, '', location.pathname); };
  function home(msg) { turn++; now = null; view('start'); const o = $('#oops'); o.hidden = !msg; o.textContent = msg || ''; document.title = `${C.name}: see your roof, get your price`; if (house) { house.tint(color.hue); house.show(sample, null, true); } scrollTo(0, 0); }

  async function ask(q) {
    const r = await fetch('api/quote?' + new URLSearchParams(q)), d = await r.json().catch(() => null);
    if (!d) throw Error('The quote did not load. Please try again.'); if (d.err) throw Error(d.err); return d;
  }
  async function go(addr) {
    addr = addr.trim(); if (!addr) return; const me = ++turn, step = (a, b) => { $('#w1').className = a; $('#w2').className = b; };
    $('#w-addr').textContent = addr; $('#oops').hidden = true; $('#slow').hidden = true; step('now', ''); view('work'); scrollTo(0, 0); document.activeElement?.blur();
    const late = setTimeout(() => { if (me === turn) $('#slow').hidden = false; }, 9000);
    try {
      const { at } = await ask({ find: addr }); if (me !== turn) return; step('ok', 'now');
      const h = await ask({ house: addr, at: at.join() }); if (me !== turn) return; step('ok', 'ok'); show(addr, h);
    } catch (e) { if (me === turn) { quiet(); home(e instanceof TypeError ? 'You seem to be offline. Check your connection and try again.' : e.message); } } finally { clearTimeout(late); }
  }

  const PARTS = [['eave', 'Eaves', 'The bottom edges, where gutters hang'], ['rake', 'Rakes', 'The sloped edges at the ends'], ['ridge', 'Ridges', 'The level lines at the top'], ['hip', 'Hips', 'Outside corners where slopes meet'], ['valley', 'Valleys', 'Inside corners, where water runs'], ['step', 'Wall flashing', 'Where the roof meets a wall']];
  function show(addr, h) {
    const g = Engine.geom({ spec: h.spec }), m = Quote.measure(g), slopes = g.facets.slice().sort((a, b) => b.area - a.area);
    const claim = { id: addr + h.sq, spec: h.spec, m, finds: [...PARTS.map(([k]) => ({ rule: k, m, on: 0 })), { rule: 'measure', m, on: 0, label: `${num(m.area)} sq ft` }, ...slopes.map(f => ({ rule: 'slope:' + f.id, m, on: 0, ids: [f.id], label: `${num(f.area)} sq ft` }))] };
    now = { addr, h, m, claim, slopes, focus: null }; history.replaceState(null, '', '#' + encodeURIComponent(addr)); document.title = `${addr.split(',')[0]} roof price, ${C.name}`;
    draw(); view('result'); scrollTo(0, 0); $('#tip').style.opacity = 1; if (house) { house.tint(color.hue); house.show(claim, null, true); } $('#r-addr').focus({ preventScroll: true });
  }
  const side = { front: 'front', back: 'back', left: 'left side', right: 'right side', flat: 'flat' };
  const steepness = p => p < 1 ? 'Nearly flat' : `${p}/12`;
  function draw() {
    const { addr, h, m, slopes } = now, [line, ...town] = addr.split(','), rough = h.how !== 'measured';
    const sw = C.colors.map(c => `<button role="radio" aria-label="${c.name}" aria-checked="${c === color}" data-color="${c.name}" style="--c:${c.hue}"></button>`).join(''), kinds = C.shingles.map(s => `<button role="radio" aria-checked="${s === shingle}" data-kind="${s.id}"><b>${s.name}</b><span>${s.about}</span></button>`).join('');
    const row = (k, name, how, v) => `<li><button class="row" aria-pressed="false" data-focus="${k}"><b>${name}</b><em>${v}</em>${how ? `<small>${how}</small>` : ''}</button></li>`;
    $('#result').innerHTML = `<h2 id="r-addr" tabindex="-1" style="outline:0">${esc(line)}</h2><p class="near"><span>${esc(town.join(',').trim())}</span><button class="text" data-act="again">Not your house?</button></p>
      <div id="cost" aria-live="polite"></div>
      <h3>Color: <span id="c-name">${color.name}</span></h3><div class="sw" role="radiogroup" aria-label="Shingle color">${sw}</div><div class="kind" role="radiogroup" aria-label="Shingle type">${kinds}</div>
      <div id="act"><button class="go" data-act="book">Book a free roof check</button></div>
      <h3>Your roof, measured</h3><ul class="list">${row('measure', 'Roof area', `${(m.area / 100).toFixed(1)} squares, as roofers count it`, num(m.area) + ' sq ft')}<li><div class="row"><b>Main slope</b><em>${steepness(m.pitch)}</em><small>${m.pitch < 1 ? 'Hardly any rise' : `Rises ${m.pitch} inches for every foot across`}</small></div></li>${PARTS.filter(([k]) => m[k] > 0).map(([k, n, w]) => row(k, n, w, num(m[k]) + ' ft')).join('')}</ul>
      <details><summary>Every slope (${slopes.length})</summary><ul class="list">${slopes.map((f, i) => row('slope:' + f.id, `Slope ${i + 1}, ${side[f.name.split(', ').pop()] || 'roof'}`, steepness(Math.round(f.pitch)), num(f.area) + ' sq ft')).join('')}</ul></details>
      <div id="lines"></div>
      <p class="note">${h.year ? `The roof comes from a public laser scan${h.year ? ` from ${h.year}` : ''}, so newer additions won't show.` : 'No scan covers this house yet, so the roof is a guess from its outline on the map.'} ${rough && h.year ? 'Trees or a complicated shape hid part of it, so parts of the roof are estimated.' : ''} Doors, windows and plants are guesses.</p>`;
    money();
  }
  function money() {
    const { h, m } = now, p = Quote.price(m, shingle, h.how), rough = h.how !== 'measured';
    if (h.many) { $('#cost').innerHTML = '<p class="cost" style="white-space:normal">This one needs a visit</p><p class="why">The building at this address is large and may hold several homes, so we can measure it but not price your part of it.</p>'; $('#lines').innerHTML = ''; return; }
    $('#cost').innerHTML = `<p class="cost">${usd(p.low)} to ${usd(p.high)}</p><p class="why">${rough ? 'A wide range, because we could only see part of your roof. A roof check settles it.' : 'For a full new roof. We confirm the exact price at a free roof check.'}</p>`;
    $('#lines').innerHTML = `<h3>How we got the price</h3><ul class="list">${p.rows.map(r => `<li><div class="row"><b>${r.name}</b><em>${usd(r.cost)}</em><small>${r.how}</small></div></li>`).join('')}<li><div class="row sum"><span>Middle of your range</span><em>${usd(p.total)}</em></div></li></ul>`;
  }
  function focus(k) { now.focus = now.focus === k ? null : k; document.querySelectorAll('[data-focus]').forEach(b => b.setAttribute('aria-pressed', b.dataset.focus === now.focus)); if (house) house.focus(now.focus); }

  $('#result').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset, mark = (sel, on) => document.querySelectorAll(sel).forEach(x => x.setAttribute('aria-checked', x === on));
    if (d.color) { color = C.colors.find(c => c.name === d.color); mark('[data-color]', b); $('#c-name').textContent = color.name; house && house.tint(color.hue); }
    else if (d.kind) { shingle = C.shingles.find(s => s.id === d.kind); mark('[data-kind]', b); money(); }
    else if (d.focus) focus(d.focus);
    else if (d.act === 'again') { const a = now.addr; quiet(); home(); $('#addr').value = a; $('#addr').focus(); $('#addr').select(); }
    else if (d.act === 'book') { $('#act').innerHTML = `<form id="book"><label for="b-name">Name</label><input id="b-name" autocomplete="name" required><label for="b-tel">Phone</label><input id="b-tel" type="tel" autocomplete="tel" required><button class="go">Ask for a visit</button></form>`; $('#b-name').focus(); }
  });
  $('#result').addEventListener('submit', e => { e.preventDefault(); $('#act').innerHTML = `<p id="sent" tabindex="-1">This is a demo and ${esc(C.name)} isn't a real company, so nothing was sent. A real roofer would now have your name, your number and this house.</p>`; $('#sent').focus(); });
  $('#ask').addEventListener('submit', e => { e.preventDefault(); go($('#addr').value); });
  $('#addr').addEventListener('input', e => { if (e.detail === 'picked') $('#ask').requestSubmit(); });
  $('#home').addEventListener('click', e => { e.preventDefault(); quiet(); $('#addr').value = ''; home(); });
  stage.addEventListener('pointerdown', () => { $('#tip').style.opacity = 0; });
  addEventListener('resize', () => view(document.body.dataset.view));
  addEventListener('hashchange', () => { const a = read(); if (a && a !== now?.addr) go(a); });
  const read = () => { try { return decodeURIComponent(location.hash.slice(1)); } catch { return ''; } };
  const first = read(); home(); if (first) { $('#addr').value = first; go(first); }
})();
