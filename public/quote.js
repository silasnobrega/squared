/* quote.js: measured roof in, price out. No page code here. */
(function (root) {
  const pitchOf = f => f.pitch;
  function measure(g) {
    const m = Roof.measure(g), s = { flat: 0, steep: 0, all: 0 }; let top = null;
    g.facets.forEach(f => { s.all += f.area; if (pitchOf(f) < 2) s.flat += f.area; else if (pitchOf(f) >= 8) s.steep += f.area; if (!top || f.area > top.area) top = f; });
    return { ...m, area: Math.round(s.all), flat: s.flat / 100, steep: s.steep / 100, sq: s.all / 100, pitch: Math.round(top.pitch) };
  }
  function price(m, shingle, how, C = root.COMPANY) {
    const waste = C.waste[m.hip + m.valley > 60 ? 1 : 0], slope = m.sq - m.flat, n1 = v => (Math.round(v * 10) / 10).toLocaleString('en-US'), ft = v => `${Math.round(v).toLocaleString('en-US')} ft`;
    const rows = [
      ['Take off the old roof', `${n1(m.sq)} squares`, m.sq * C.tearOff],
      [`${shingle.name} shingles`, `${n1(slope)} squares, plus ${waste * 100 | 0}% for cuts`, slope * (1 + waste) * shingle.square],
      ['Flat roof covering', `${n1(m.flat)} squares`, m.flat * C.flat],
      ['Starter and metal edge', ft(m.eave + m.rake), (m.eave + m.rake) * C.edges],
      ['Ice and water shield', ft(m.eave + m.valley), (m.eave + m.valley) * C.ice],
      ['Ridge and hip caps', ft(m.ridge + m.hip), (m.ridge + m.hip) * C.caps],
      ['Wall flashing', ft(m.step), m.step * C.flashing],
      ['Steep slopes', `${n1(m.steep)} squares`, m.steep * C.steep],
      ['Work at height', `${m.stories} stories`, m.stories > 1 ? m.sq * C.high : 0],
    ].filter(r => r[2] >= 1).map(([name, how, cost]) => ({ name, how, cost: Math.round(cost) }));
    const total = rows.reduce((a, r) => a + r.cost, 0), k = C.spread[how] || C.spread.rough, to = v => Math.round(v / 100) * 100;
    return { rows, total, low: to(total * (1 - k)), high: to(total * (1 + k)) };
  }
  root.Quote = { measure, price };
  if (typeof module !== 'undefined') module.exports = root.Quote;
})(typeof window !== 'undefined' ? window : globalThis);
