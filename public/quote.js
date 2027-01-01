/* quote.js: measured roof in, price out. No page code here. */
(function (root) {
  function measure(g, C = root.COMPANY) {
    const m = Roof.measure(g), s = { flat: 0, all: 0 }, steep = C.steep.map(() => 0); let top = null;
    g.facets.forEach(f => { s.all += f.area; if (f.pitch < 2) s.flat += f.area; const k = C.steep.findLastIndex(([p]) => f.pitch >= p); if (k >= 0) steep[k] += f.area / 100; if (!top || f.area > top.area) top = f; });
    return { ...m, area: Math.round(s.all), flat: s.flat / 100, steep, sq: s.all / 100, pitch: Math.round(top.pitch) };
  }
  function price(m, shingle, how, state, range, C = root.COMPANY) {
    const own = shingle.mine > 0, k = own ? 1 : C.states[state] || 1, slope = m.sq - m.flat, waste = C.waste((m.hip + m.valley) / m.sq), cold = !state || C.freezes.split(' ').includes(state);
    const wide = 3 * Math.ceil(3.25 * Math.hypot(1, Math.max(0, m.pitch) / 12) / 3), n1 = v => (Math.round(v * 10) / 10).toLocaleString('en-US'), ft = v => `${Math.round(v).toLocaleString('en-US')} ft`, sq = v => `${n1(v)} squares`; // ice shield comes in 3 ft rolls and has to reach 2 ft inside the wall
    const iced = (cold ? m.eave * wide : 0) + m.valley * 3, step = C.steep.reduce((a, [, c], i) => a + m.steep[i] * c, 0), tall = m.stories > 1 ? m.sq * C.high : 0;
    const rows = (own ? [
      ['shingles', `${shingle.name} shingles`, sq(slope), slope * shingle.mine * (1 + (waste - .10) * .5)],
    ] : [
      ['off', 'Take off the old roof', sq(m.sq), m.sq * C.tearOff],
      ['shingles', `${shingle.name} shingles`, `${sq(slope)}, plus ${Math.round(waste * 100)}% for cuts`, slope * (1 + waste) * shingle.square],
      ['under', 'Underlayment', sq(slope), slope * C.felt],
      ['under', 'Starter and metal edge', ft(m.eave + m.rake), (m.eave + m.rake) * C.edges],
      ['under', 'Ice and water shield', `${Math.round(iced).toLocaleString('en-US')} sq ft`, iced * C.ice],
      ['caps', 'Ridge and hip caps', ft(m.ridge + m.hip), (m.ridge + m.hip) * C.caps],
      ['off', 'Pipe boots', 'about 3', C.pipes],
    ]).concat([
      ['shingles', 'Flat roof covering', sq(m.flat), m.flat * C.flat],
      ['off', 'Wall flashing', ft(m.step), m.step * C.flashing],
      ['off', 'Steep slopes', sq(m.steep.reduce((a, v) => a + v, 0)), step],
      ['off', 'Work at height', `${m.stories} stories`, tall],
      ['off', 'Permit, dumpster and setup', '', own ? 0 : C.setup],
    ]).filter(r => r[3] >= 1).map(([part, name, how, cost]) => ({ part, name, how, cost: Math.round(cost * k) }));
    const total = rows.reduce((a, r) => a + r.cost, 0), size = range ? (range[1] - range[0]) / (range[1] + range[0]) : 0, w = Math.hypot(C.spread[how] || C.spread.rough, size), // how much bids differ, and how sure the size is
       to = v => Math.round(v / 100) * 100;
    return { rows, total, square: total / m.sq, factor: k, own, layer: to(m.sq * C.layer * k), low: to(total * (1 - w)), high: to(total * (1 + w)) };
  }
  root.Quote = { measure, price };
  if (typeof module !== 'undefined') module.exports = root.Quote;
})(typeof window !== 'undefined' ? window : globalThis);
