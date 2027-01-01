/* node tools/check_prices.js: does a quote land on what people are really bid? Medians from real bids, sources in public/prices.js. */
const fs = require('fs'), path = require('path'), dir = path.join(__dirname, '..', 'public'); global.window = globalThis;
for (const f of ['roof.js', 'prices.js', 'quote.js']) (0, eval)(fs.readFileSync(path.join(dir, f), 'utf8'));
const BIDS = { 15: [9300, 10350, 11450], 20: [12000, 13250, 14650], 25: [15050, 16350, 17700], 30: [17750, 19300, 21000] }, usd = v => '$' + Math.round(v).toLocaleString('en-US'); let bad = 0;
/* an ordinary house of each size: a gable and a hip roof, 6/12 and 8/12, one story and two */
for (const [q, [lo, mid, hi]] of Object.entries(BIDS)) { const T = [];
  for (const kind of ['gable', 'hip']) for (const p of [6, 8]) for (const stories of [1, 2]) { const foot = q * 100 / Math.hypot(1, p / 12), W = Math.sqrt(foot / 1.6), g = Roof.build({ kind, L: W * 1.6, W, p, stories }), m = Quote.measure(g); m.step = 15; T.push(Quote.price(m, COMPANY.shingles[0], 'measured', '').total * q / m.sq); }
  const avg = T.reduce((a, v) => a + v, 0) / T.length, ok = avg >= lo && avg <= hi; if (!ok) bad++; console.log(`${q} squares: ours ${usd(avg)} (${usd(Math.min(...T))} to ${usd(Math.max(...T))}), real bids ${usd(mid)}, middle half ${usd(lo)} to ${usd(hi)} ${ok ? 'ok' : 'OUTSIDE'}`); }
process.exit(bad ? 1 : 0);
