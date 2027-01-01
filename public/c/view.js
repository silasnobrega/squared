/* view.js: one homeowner's own card, opened from the link their roofer texts them. It asks for that card only and keeps nothing on the device. */
{
  const $ = q => document.querySelector(q), KEY = location.pathname.split('/')[2] || '', DAY = 864e5, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const HUES = {charcoal:['Charcoal','#5b5d61'],weathered:['Weathered wood','#93826d'],pewter:['Pewter','#a6aaad'],harbor:['Harbor blue','#5f7c96'],forest:['Forest','#567260'],brick:['Brick red','#9a4a3c']};
  const host = document.createElement('div'); host.className = 'host'; host.style.cssText = 'position:absolute;inset:0;width:100%;height:100%'; let house = null, d = null, was = '', busy = false, hush = 0;
  const when = n => new Date(n * DAY).toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric' }), now = () => d.sent.at(-1).v;
  const say = t => { const e = $('#say'); e.textContent = t; e.hidden = !t; clearTimeout(hush); if (t) hush = setTimeout(() => e.hidden = true, 4500); };
  function word(h, p, again) { $('#card').hidden = true; const m = $('#msg'); m.hidden = false; m.innerHTML = '<div><i></i><h1></h1><p></p></div>'; m.querySelector('h1').textContent = h; m.querySelector('p').textContent = p; if (again) { const b = document.createElement('button'); b.textContent = 'Try again'; b.onclick = () => load(); m.firstChild.append(b); } }
  const model = () => ({ id: 'mine', spec: d.house.spec, hits: null, waste: 12, finds: Card.marked(now().k) ? d.house.finds : null, hue: Card.fresh(now().k) || now().k === 'visit' && d.hue ? (HUES[d.hue] || HUES.charcoal)[1] : Card.OLD });
  function place(spin) { const a = $('#card [data-house]'); if (!a) return; a.append(host); if (!house || !d.house.spec) return; house.opt.top = 44; house.opt.bottom = 0; house.opt.zoom = innerWidth < 900 ? .94 : 1; house.size(); house.el.setAttribute('aria-label', 'Model of your house. Drag to turn it.'); try { house.show(model(), null, spin); } catch (e) { console.error(e); host.textContent = ''; } }
  function draw() {
    const sent = d.sent.map(s => ({ k: s.k, d: s.d, when: when(s.d), v: s.v })); $('#msg').hidden = true; $('#card').hidden = false; document.title = `${now().co}: your roof`;
    $('#card').innerHTML = Card.html({ v: { ...now(), hue: HUES[d.hue] ? d.hue : 'charcoal' }, sent, hues: HUES, can: d.can || {}, slots: d.slots || [], tel: d.tel });
    if (!d.house.real && d.house.spec) { const n = document.createElement('p'); n.className = 'note'; n.textContent = 'Example house, not a drawing of yours'; $('.cc-h').append(n); }
    place(1100);
  }
  let hold = 0; /* a new price has to be on screen for a moment before a tap can agree to it */
  async function load(quiet) {
    if (busy || quiet && typing()) return; busy = true; try {
      const r = await fetch('/api/card?key=' + encodeURIComponent(KEY), { cache: 'no-store' }), x = await r.json().catch(() => null);
      if (r.ok && x) { const t = JSON.stringify(x); if (t !== was) { const old = d?.can?.yes; was = t; d = x; draw(); if (old && x.can?.yes && x.can.yes !== old) { hold = Date.now() + 1500; say('The price has changed since this page opened. Please look again.'); } } } else if (r.status === 404) { was = ''; word('This link doesn’t open a card', 'It may have been replaced. Text your roofer to ask for a new one.'); } else throw Error(x && x.err);
    } catch { if (!quiet || !d) word('Your card didn’t load', 'Check your connection, then try again.', true); } finally { busy = false; }
  }
  /* nothing they are in the middle of is redrawn under their finger */
  const typing = () => !!$('#card [data-slot][aria-pressed=true]') || !!$('.cc-ask textarea')?.value.trim();
  async function press(b, body, ok) {
    if (busy) return; busy = true; b.disabled = true; const was0 = b.textContent; b.textContent = 'Saving'; let good = false; try { const r = await fetch('/api/card', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ key: KEY, ...body }) }), x = await r.json().catch(() => ({})); if (!r.ok) throw x; good = true; } catch (x) { say(x && x.err || 'That didn’t go through. Please try again.'); } busy = false;
    if (!good) { b.disabled = false; b.textContent = was0; document.querySelectorAll('#card [data-slot]').forEach(x => x.setAttribute('aria-pressed', false)); } else if (ok) { document.querySelectorAll('.cc-ask textarea').forEach(x => x.value = ''); document.querySelectorAll('#card [data-slot]').forEach(x => x.setAttribute('aria-pressed', false)); }
    await load(); if (good) { if (b.isConnected) { b.disabled = false; b.textContent = was0; } if (body.pick || body.yes) { scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' }); $('#card h1')?.focus({ preventScroll: true }); } say(ok); }
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('#card button'); if (!b || !d) return; const x = b.dataset;
    if (x.slot) { const box = b.closest('[data-slots]'), go = box.nextElementSibling; box.querySelectorAll('[data-slot]').forEach(y => y.setAttribute('aria-pressed', y === b)); go.disabled = false; go.textContent = `Book ${x.say}`; go.dataset.at = x.slot; }
    else if ('book' in x && x.at) { const [n, at] = x.at.split('/'); press(b, { pick: { d: +n, at } }, 'You’re booked.'); }
    else if (x.yes && Date.now() > hold) press(b, { yes: +x.yes }, `Thank you. ${now().me || 'Your roofer'} will set the work day with you.`);
    else if ('ask' in x) { const t = $('.cc-ask textarea'); if (t.value.trim().length < 2) return t.focus(); press(b, { ask: t.value }, `${now().me || 'Your roofer'} has your question.`); }
  });
  /* the link at the foot of an email. It asks first, because some mail apps open links by themselves */
  const stop = () => { if (location.hash !== '#stop' || $('#stop')) return; const b = document.createElement('button'); b.id = 'stop'; b.textContent = 'Stop emails about my roof'; b.onclick = async () => { b.disabled = true; const r = await fetch('/api/card', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ key: KEY, stop: 1 }) }).catch(() => null); if (r?.ok) { b.textContent = 'You won’t get more emails'; history.replaceState(null, '', location.pathname); } else { b.disabled = false; b.textContent = 'That didn’t work. Try again'; } }; document.body.prepend(b); scrollTo(0, 0); }; stop(); addEventListener('hashchange', stop);
  document.addEventListener('click', async e => {
    const b = e.target.closest('button[data-hue]'); if (!b || !d) return; const old = d.hue, pick = h => { d.hue = h; document.querySelectorAll('[data-hue]').forEach(x => x.setAttribute('aria-pressed', x.dataset.hue === (h || 'charcoal'))); $('.cc-hn').textContent = (HUES[h] || HUES.charcoal)[0]; place(0); };
    pick(b.dataset.hue); busy = true; try { const r = await fetch('/api/card', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ key: KEY, hue: b.dataset.hue }) }), x = await r.json(); if (!r.ok) throw x; say(`${now().me || 'Your roofer'} can see you picked ${HUES[b.dataset.hue][0].toLowerCase()}.`); } catch (x) { pick(old); say(x && x.err || 'That didn’t save. Please try again.'); } finally { busy = false; }
  });
  const ready = () => { try { house = window.House3D(host, { theme: 'light' }); } catch { house = null; } if (house && d) place(calm ? 0 : 1100); };
  window.onHouse = () => setTimeout(ready, 0); if (window.House3D) ready(); addEventListener('resize', () => house && house.size());
  document.addEventListener('visibilitychange', () => { if (!document.hidden) load(true); }); setInterval(() => { if (!document.hidden && d) load(true); }, 60000); load();
}
