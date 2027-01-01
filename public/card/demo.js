/* demo.js: a homeowner's phone. "Next update" is the roofer's job moving on: a text arrives, and opening it shows the new stage on the card. */
{
  const $ = q => document.querySelector(q), calm = matchMedia('(prefers-reduced-motion: reduce)').matches, esc = t => String(t).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const HUES = {charcoal:['Charcoal','#5b5d61'],weathered:['Weathered wood','#93826d'],pewter:['Pewter','#a6aaad'],harbor:['Harbor blue','#5f7c96'],forest:['Forest','#567260'],brick:['Brick red','#9a4a3c']};
  let rated = 0, who = 'frank', at = 0, sent = 0, hue = { frank: 'charcoal', grace: 'charcoal' }, house = null, pics = {}; // at: the stage on the card. sent: the newest one texted
  const KEY = 'squared-card-demo', story = () => window.STORY[who], stage = i => story().stages[i];
  try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && window.STORY[s.who] && window.STORY[s.who].stages[s.at]) { who = s.who; at = sent = s.at; Object.keys(hue).forEach(k => { if (HUES[s.hue?.[k]]) hue[k] = s.hue[k]; }); } } catch { /* starts from the beginning */ }
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify({ who, at, hue })); } catch { /* only for coming back to the same place */ } };
  const host = document.createElement('div'); host.className = 'host';
  const model = i => { const s = stage(i); return { id: who, ...story().house, finds: s.finds, hue: Card.fresh(s.k) ? HUES[hue[who]][1] : Card.OLD }; };
  function place(spin) { const a = $('#card [data-house]'); if (!a) return; a.append(host); if (!house) return; house.opt.top = 44; house.opt.bottom = 0; house.opt.zoom = innerWidth < 900 ? .94 : 1; house.size(); house.el.setAttribute('aria-label', `Model of ${story().name}’s house. Drag to turn it.`); house.show(model(at), null, spin); }
  function draw(top) {
    const s = stage(at), v = { ...s.v, hue: hue[who], rated: s.k === 'review' ? rated : 0 }; $('#card').innerHTML = Card.html({ v, sent: story().stages.slice(0, at + 1), hues: HUES }); place(1100); bar(); keep();
    if (top) { scrollTo(0, 0); $('#card h1').focus({ preventScroll: true }); if (!calm) document.querySelectorAll('.cc-b>*').forEach((e, i) => i < 5 && e.animate([{ opacity: 0, transform: 'translateY(16px)' }, { opacity: 1, transform: 'none' }], { duration: 480, delay: i * 45, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'backwards' })); }
  }
  const last = () => story().stages.length - 1;
  function bar() { $('#next').textContent = at < sent ? 'Open the new text' : at < last() ? 'Next update' : who === 'frank' ? 'See one without insurance' : 'Start again'; }
  function ping() { const s = stage(sent), p = $('#ping'); p.innerHTML = `<i class="av" style="font-style:normal">AR</i><b>${esc(s.v.co)}</b><span>${esc(Card.text(s.v))}</span><em>Open your card</em>`; p.hidden = false; if (!calm) p.animate([{ transform: 'translateY(-130%)' }, { transform: 'none' }], { duration: 520, easing: 'cubic-bezier(.32,.72,0,1)' }); }
  function open(i) { at = i; $('#ping').hidden = true; if ($('#thread').open) $('#thread').close(); draw(true); }
  function turn(k) { who = k; rated = 0; at = sent = 0; open(0); }
  $('#next').onclick = () => { if (at < sent) return open(sent); if (at < last()) { sent = at + 1; bar(); return ping(); } turn(who === 'frank' ? 'grace' : 'frank'); };
  $('#ping').onclick = () => open(sent);
  /* the thread of texts, each with the card it opens */
  function thread() {
    $('#to').textContent = `Texts to ${story().name}`; document.querySelectorAll('[data-who]').forEach(b => b.setAttribute('aria-pressed', b.dataset.who === who)); let day = '';
    $('#log').innerHTML = story().stages.slice(0, sent + 1).map((s, i) => { const d = s.when !== day ? `<p>${esc(day = s.when)}</p>` : ''; return `${d}<div class="msg">${esc(Card.text(s.v))}</div><button class="link" data-open="${i}"><span><b>${esc(Card.name(s.k))}</b><small>${esc(s.v.first)}’s card</small></span></button>`; }).join(''); $('#log').scrollTop = 1e6;
  }
  $('#texts').onclick = () => { $('#ping').hidden = true; thread(); const d = $('#thread'); d.showModal(); $('#log').scrollTop = 1e6; if (!calm) d.animate([{ transform: 'translateY(60%)', opacity: .4 }, { transform: 'none', opacity: 1 }], { duration: 420, easing: 'cubic-bezier(.32,.72,0,1)' }); };
  $('#shut').onclick = () => $('#thread').close(); $('#thread').addEventListener('click', e => { if (e.target === e.currentTarget) e.currentTarget.close(); });
  document.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.hue) { hue[who] = b.dataset.hue; document.querySelectorAll('[data-hue]').forEach(x => x.setAttribute('aria-pressed', x === b)); $('.cc-hn').textContent = b.dataset.hname; keep(); place(0); }
    if (b.dataset.open) open(+b.dataset.open); if (b.dataset.who) { turn(b.dataset.who); }
  });
  document.addEventListener('cardreview', e => { rated = e.detail.stars; draw(true); });
  draw(); 
  const ready = () => { try { house = window.House3D(host, { theme: 'light' }); } catch { house = null; } if (house) place(1100); else host.textContent = ''; };
  window.onHouse = () => setTimeout(ready, 0); if (window.House3D) ready(); addEventListener('resize', () => house && house.size());
}
