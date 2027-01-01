/* page.js: scrolling flies one camera through seven photographs. flight.js draws it on a thread of its own, decode.js opens the pictures, move.js holds the camera path.
   This file keeps the words, fetches the files and tells the flight where the scroll is. */
{
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, $ = i => document.getElementById(i), root = document.documentElement, clamp = t => Math.max(0, Math.min(1, t)), money = x => '$' + x.toLocaleString('en-US'), clock = () => performance.timeOrigin + performance.now();
  // name, what is happening, x and y on the street, and whether it waits on the owner
  const TAGS = [['Beth Moran', '$9,220 missing', 0, 0, 'you gap'], ['Tom Becker', 'Inspect at 10 am', -112, 0, 'you'], ['Luis Ortega', 'Approve his quote', 112, 0, 'you'], ['Priya Nair', 'Crew booked', -56, -176, ''], ['Ken Abbott', 'Owes $10,586', 56, -176, 'you'], ['Grace Kim', 'Replying now', 0, 134, ''], ['Walt Jensen', 'Following up', 112, 134, '']];
  $('labels').innerHTML = TAGS.map(([a, b, , , c]) => `<span class="${c}">${a}<b>${b}</b></span>`).join('');
  const tags = [...$('labels').children], secs = [...document.querySelectorAll('[data-k]')], K = secs.map(s => s.dataset.k), TOTAL = 9220;

  let ok = false; const said = [$('ah').textContent, $('ap').textContent];
  $('ok').addEventListener('click', () => { ok = !ok; $('ok').setAttribute('aria-pressed', ok); $('ok').textContent = ok ? 'Undo' : 'Send the supplement'; $('ah').textContent = ok ? 'Supplement sent' : said[0]; $('ap').textContent = ok ? 'Squared tracks the answer. If an item comes back short, it drafts a reply with the photos, measurements and price, for you to approve.' : said[1]; tell({ ok: +ok }); });

  /* files: kept compressed, then opened in a worker, so scrolling never waits for one. Without a worker the page opens them itself. */
  const got = {}, jobs = {}, flats = {}; let hand = null, turn = 0;
  const image = src => new Promise((yes, no) => { const i = new Image(); i.onload = () => yes(i); i.onerror = no; i.src = src; });
  const file_ = src => got[src] || (got[src] = fetch(src).then(r => { if (!r.ok) throw Error(src); return r.blob(); }).catch(() => image(src)).catch(e => { delete got[src]; throw e; }));
  const script = src => script[src] || (script[src] = new Promise((yes, no) => { const s = document.createElement('script'); s.src = src; s.onload = yes; s.onerror = no; document.head.append(s); }));
  const lost = () => { if (!hand) return; hand.terminate(); hand = null; for (const n in jobs) jobs[n].self(); };
  try { hand = new Worker('decode.js'); hand.onmessage = ({ data }) => { const q = jobs[data.n]; if (q) data.r ? q.yes(data.r) : q.self(); }; hand.onerror = lost; } catch { hand = null; }
  const flat = a => flats[a] || (flats[a] = fetch(`f/flat-${a}.json`).then(r => r.ok ? r.json() : {}).catch(() => ({})));
  async function opened(srcs, name, A) { const names = Object.keys(srcs), [map, ...b] = await Promise.all([flat(A), ...names.map(n => file_(srcs[n]))]), files = Object.fromEntries(names.map((n, i) => [n, b[i]])), f = map[name], n = ++turn;
    return new Promise((yes, no) => { const self = () => { clearTimeout(timer); delete jobs[n]; script('decode.js').then(() => Decode(files, f)).then(yes, no); }, timer = setTimeout(self, 8000); if (!hand || b.some(q => !(q instanceof Blob))) return self(); jobs[n] = { self, yes: r => { clearTimeout(timer); delete jobs[n]; yes(r); } }; hand.postMessage({ n, files, flat: f }); }); }

  /* the flight: in a worker where the browser can draw from one, else here */
  let flight = null, thread = null, begun = 0, tall = null, vh = 1, box = [], lay = null, size = [1, 1, 1], live = false; const tell = (m, move) => { try { flight && flight(m, move); } catch (e) { still(e); } };
  const safari = 'GestureEvent' in window, short = Math.min(screen.width, screen.height), hz = safari && !(short < 390 || short === 414) ? 120 : 60; // older iPhones have 60 Hz screens
  const settings = timer => ({ calm, moves: MOVE, small: innerWidth < 700, timer, hz });
  const hear = who => m => { if (who !== begun) return;
    if (m.want) { const n = m.want; opened(m.srcs, m.name, m.A).then(r => { const move = Object.values(r.pics).flatMap(p => p.s.map(q => q[1])); if (r.idx) move.push(r.idx.buffer); if (who === begun) tell({ got: n, r }, move); }).catch(() => who === begun && tell({ got: n })); }
    else if (m.ask) { const y = scrollY; tell({ y }); }
    else if (m.show !== undefined) { spots = m; nudge(); }
    else if (m.sum !== undefined) $('count').textContent = money(m.sum);
    else if (m.live) { live = true; root.classList.add('live'); }
    else if (m.warm) warm(m.warm, who);
    else if (m.miss) console.warn('Picture missing:', m.miss);
    else if (m.test) window.FLIGHT = m.test;
    else if (m.fail) here(m.fail); else if (m.lost) still('graphics lost'); };
  async function warm(list, who) { for (const l of list) { if (who !== begun) return; await Promise.all(l.map(s => file_(s).catch(() => 0))); } }
  const begin = () => { tell({ size }); tell({ lay: { ...lay, y: scrollY } }); if (ok) tell({ ok: 1 }); };
  function start() { const who = ++begun; try { if (calm) throw 'calm'; const q = $('c'), d = Math.min(size[2], 2); q.width = size[0] * d; q.height = size[1] * d; const c = q.transferControlToOffscreen(); thread = new Worker('flight.js'); thread.onmessage = e => hear(who)(e.data); thread.onerror = e => who === begun && here(e.message || 'no worker'); thread.postMessage({ start: { canvas: c, ...settings(safari) } }, [c]); flight = (m, move) => thread.postMessage(m, move || []); begin(); setTimeout(() => who === begun && !live && here('slow start'), 15000); } catch (e) { here(e); } }
  function here(why) { if (why !== 'calm') console.info('Flying on the page itself:', why); const who = ++begun; if (thread) thread.terminate(); thread = null; flight = null; live = false; root.classList.remove('live'); const old = $('c'), c = old.cloneNode(); old.replaceWith(c); script('flight.js').then(() => { if (who !== begun) return; flight = Engine(c, settings(false), hear(who)); begin(); }).catch(still); }
  function still(e) { console.warn('3D is off, showing still pictures.', e && e.message || e); begun++; if (thread) thread.terminate(); thread = flight = null; root.classList.remove('live'); $('count').textContent = money(TOTAL); plainly(); } // without 3D, still pictures
  const plainly = () => { if (flight || !lay) return; let i = 0; while (i < K.length - 1 && scrollY >= lay.stops[i + 1].a) i++; $('stage').style.backgroundImage = `url(img/${K[i]}-${lay.A}.webp)`; };

  function measure() {
    vh = $('stage').clientHeight || innerHeight; // the tallest the window gets: it stays put while a phone's address bar slides
    const Y = scrollY, q = secs.map(s => s.getBoundingClientRect()), plain = $('now').getBoundingClientRect(); tall = innerWidth / vh < .85; box = q.map(r => [r.top + Y, r.bottom + Y]);
    // a: the camera arrives, b: the words start to leave, c: the camera leaves
    lay = { A: tall ? 't' : 'w', plain: [plain.top + Y, plain.bottom + Y], stops: secs.map((s, n) => { const y = box[n][0], h = q[n].height, b = Math.max(0, y + h - vh); return { a: Math.max(0, y + Math.min(h, vh) * .92 - vh), b, c: s.dataset.k === 'money' ? Math.max(b, plain.bottom + Y - vh * .75) : b }; }) };
    size = [$('stage').clientWidth, vh, devicePixelRatio || 1]; tell({ size }); tell({ lay: { ...lay, y: Y } });
  }

  /* words and names: nothing reads the layout while scrolling, and nothing is written twice */
  const seen = {}, put = (e, n, k, v) => { const id = k + n; if (seen[id] !== v) { seen[id] = v; k[0] === '-' ? e.style.setProperty(k, v) : e.style[k] = v; } };
  function fade() { let top = 0; const y = scrollY, H = innerHeight; secs.forEach((s, n) => { const o = +(clamp(((box[n][1] - y) / H - .5) / .38) * clamp((H - box[n][0] + y) / H * 2.5 - 1)).toFixed(3); put(s, n, 'opacity', o); put(s, n, 'visibility', o ? '' : 'hidden'); top = Math.max(top, o); }); put($('stage'), '', '--shade', (.15 + .85 * top).toFixed(2)); } // words leave before they reach the header
  let spots = null, raf = 0, until = 0;
  function label() { if (!spots) return; const { show, at } = spots; spots = null; tags.forEach((e, n) => { if (!show) return put(e, 't' + n, 'opacity', 0); const [x, y] = at[n], w = (e.w ||= e.offsetWidth), h = (e.h ||= e.offsetHeight); put(e, 't' + n, 'opacity', x < -70 || x > innerWidth + 10 || y < 116 || y > vh * .7 ? 0 : show); put(e, 't' + n, 'transform', `translate3d(${Math.max(12, Math.min(innerWidth - w - 12, x)).toFixed(2)}px,${(y - h).toFixed(2)}px,0)`); }); }
  function step(t) { raf = 0; fade(); label(); plainly(); if (thread && safari) tell({ beat: performance.timeOrigin + t }); if (clock() < until) nudge(); }
  const nudge = () => { if (!raf) raf = requestAnimationFrame(step); };

  measure(); fade(); addEventListener('scroll', () => { until = clock() + 400; tell({ y: scrollY }); nudge(); }, { passive: true }); addEventListener('touchstart', () => { until = clock() + 400; nudge(); }, { passive: true }); document.addEventListener('visibilitychange', () => tell({ hidden: document.hidden }));
  if (matchMedia('(hover:hover)').matches) addEventListener('pointermove', e => tell({ mx: e.clientX / innerWidth * 2 - 1, my: 1 - e.clientY / innerHeight * 2 }), { passive: true });
  new ResizeObserver(() => { measure(); nudge(); }).observe(document.body); addEventListener('resize', () => { tags.forEach(e => e.w = e.h = 0); measure(); nudge(); });
  if (location.hash === '#pace') setInterval(() => tell({ test: 1 }), 500); // for checking the frame rate
  requestAnimationFrame(() => setTimeout(start, 0));
}
