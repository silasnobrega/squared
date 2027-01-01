/* The office: what Squared does on its own, whether or not anyone has the CRM open.
   It acts at three moments: when a homeowner does something (books, picks a time, says yes, asks), when the owner saves a job, and once a day.
   Everything it or a homeowner does to a job is an act {id, k, ...} kept in j.acts. The CRM saves a job as one whole document, so a device that hasn't seen an act yet would wipe it out. rebase() puts such acts back before saving.
   It looks at where a job stands and does what is due, so running it twice, or missing a day, does no harm.
   It never sets a price, a work day or an order, and it never touches an insurance claim. Those wait for the owner. */
import { randomBytes } from 'node:crypto';
import { db, change, local, PUBLIC } from './_db.js';
import { mailReady, send } from './_mail.js';

const DAY = 864e5, KEEP_ACTS = 60, KEEP_MAIL = 30;
/* ---------- days: one whole number per calendar day in the owner's time zone, the same numbers the CRM uses ---------- */
const parts = (tz, t) => { const o = {}; let f; try { f = new Intl.DateTimeFormat('en-US', { timeZone: tz || 'America/Chicago', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', hourCycle: 'h23' }); } catch { return parts('America/Chicago', t); } for (const p of f.formatToParts(t)) o[p.type] = +p.value; return o; };
export const today = (tz, t = Date.now()) => { const p = parts(tz, t); return Math.floor(Date.UTC(p.year, p.month - 1, p.day) / DAY); };
const hour = (tz, t = Date.now()) => parts(tz, t).hour;
const fmt = (n, o) => new Date(n * DAY).toLocaleDateString('en-US', { timeZone: 'UTC', ...o }), longDay = n => n ? fmt(n, { weekday: 'long', month: 'long', day: 'numeric' }) : '', dow = n => new Date(n * DAY).getUTCDay();
export const clock = t => { const [h, m] = String(t || '10:00').split(':').map(Number); return `${h % 12 || 12}${m ? ':' + String(m).padStart(2, '0') : ''} ${h < 12 ? 'am' : 'pm'}`; };
const usd = n => '$' + Math.abs(Math.round(n)).toLocaleString('en-US'), first = j => String(j.name || '').split(' ')[0] || 'there', list = v => Array.isArray(v) ? v : [], num = v => Number.isFinite(+v) ? +v : 0;

/* ---------- the owner's settings ---------- */
export function settings(co) {
  const o = co?.office || {}, T = list(o.times).filter(t => /^([01]\d|2[0-3]):[0-5]\d$/.test(t)).sort(), D = list(o.days).filter(d => Number.isInteger(d) && d >= 0 && d < 7), r = co?.rules || {}, rule = (k, d) => r[k] === undefined ? d : num(r[k]);
  return { on: !!(o.on && co?.co && co?.me), tz: typeof o.tz === 'string' ? o.tz : '', days: D, times: T, follow: rule('follow', 2), pay: rule('pay', 3), review: rule('review', 1), owner: okMail(co?.mail) ? co.mail : '', co: String(co?.co || ''), me: String(co?.me || ''), tel: String(co?.tel || ''), post: String(co?.post || '') };
}
const okMail = m => typeof m === 'string' && m.length < 121 && /^[^\s@"'<>,;]+@[^\s@"'<>,;]+\.[^\s@"'<>,;]{2,}$/.test(m);
/* ---------- money, the same sums as the CRM ---------- */
const CAP = { AZ: .5, CA: 'k', ME: 1 / 3, MD: 1 / 3, MA: 1 / 3, NV: 'k', PA: 1 / 3, TN: 1 / 3 };
export const total = (j, co) => num(j.price) + Math.max(0, num(j.sheets) * num(co?.num?.sheet) - num(j.deck)), got = j => list(j.in).reduce((a, x) => a + num(x.a), 0), owed = (j, co) => j.stage === 'bill' ? total(j, co) - got(j) : 0;
const deposit = (j, co) => { if (j.kind !== 'cash') return 0; const c = CAP[co?.num?.state], w = num(j.price) * num(co?.num?.dep) / 100; return Math.floor(c === 'k' ? Math.min(1000, j.price * .1, w) : c ? Math.min(w, j.price * c) : w); };
const sawText = s => s && typeof s === 'object' ? num(s.low) > 0 && num(s.high) >= num(s.low) ? `${usd(s.low)} to ${usd(s.high)}` : num(s.total) > 0 ? `about ${usd(s.total)}` : '' : '';

/* ---------- the homeowner's card, for the stages that can begin with nobody at the desk. The CRM draws the same facts when it opens ---------- */
const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789', STEP = ['pick', 'visit', 'adjuster', 'estimate', 'check', 'asked', 'partly', 'quote', 'approved', 'booked', 'ready', 'day', 'built', 'last', 'done', 'review'];
export const newKey = () => { let t = ''; while (t.length < 24) for (const b of randomBytes(32)) if (b < 228 && t.length < 24) t += ABC[b % 57]; return t; };
export function facts(j, co, k) {
  const cl = j.kind === 'claim', tot = num(j.price) ? total(j, co) : 0;
  return { k, kind: j.kind, co: co.co, me: co.me, first: first(j), addr: j.addr || j.name, insurer: cl ? j.ins || '' : '', crew: '', date: longDay(k === 'visit' ? j.stage === 'inspect' ? j.vday : 0 : k === 'booked' ? j.build : 0), time: k === 'visit' ? clock(j.at) : '', saw: sawText(j.saw), dep: k === 'quote' || k === 'booked' && !j.build ? deposit(j, co) : 0, total: tot, paid: got(j), ded: num(j.ded), last: 0, now: 0, part: cl ? num(j.ded) + Math.max(0, tot - num(j.price)) : 0, sheet: num(co.num?.sheet), warranty: false, link: co.review || '', rated: num(j.rated), hue: j.hue || 'charcoal', offer: num(j.est) || num(j.price), ask: 0, won: num(j.added), list: [] };
}
function card(j, co, k, d) {
  const C = j.card && Array.isArray(j.card.sent) ? j.card : j.card = { sent: [] }; C.key ||= newKey(); const i = STEP.indexOf(k), v = facts(j, co, k), was = C.sent.find(x => x.k === k);
  C.sent = C.sent.filter(x => STEP.indexOf(x.k) >= 0 && STEP.indexOf(x.k) < i); C.sent.push({ k, d: was ? was.d : d, v }); C.told = k;
}

/* ---------- acts: each one changes a job the same way every time it is applied ---------- */
const log = (j, a, who, t) => (j.log = list(j.log)).push({ d: a.d, n: Math.floor(a.t / 1000), a: who, t });
const THEN = {
  quote(j, a, co) { if (j.stage === 'quote' && j.okd && !j.sent) { j.sent = a.d; j.nudge = 0; j.need = null; j.due = a.d + a.wait; card(j, co, 'quote', a.d); } },
  follow(j, a) { if (j.stage === 'quote' && j.sent) { j.nudge = Math.max(num(j.nudge), a.n); j.need = null; j.due = a.d + a.wait; } },
  invoice(j, a) { if (j.stage === 'bill' && !j.inv) { j.inv = a.d; j.need = null; j.due = a.d + a.wait; } },
  remind(j, a) { if (j.stage === 'bill' && !j.closed) { j.rem = Math.max(num(j.rem), a.n); j.need = null; j.due = a.d + a.wait; } },
  review(j, a, co) { if (j.closed && !j.asked) { j.asked = 1; j.revd = a.d; j.need = null; j.due = null; card(j, co, 'review', a.d); } },
};
const ACT = {
  pick(j, a, co) { if (!['lead', 'inspect'].includes(j.stage)) return; const moved = j.stage === 'inspect' && j.vday; j.stage = 'inspect'; j.vday = a.day; j.at = a.at; j.need = null; j.due = a.day; log(j, a, 'desk', `${first(j)} ${moved ? 'moved the visit to' : 'picked'} ${longDay(a.day)} at ${clock(a.at)}`); card(j, co, 'visit', a.d); },
  yes(j, a, co) { if (j.stage !== 'quote' || Math.round(total(j, co)) !== a.total) return; j.stage = 'build'; j.won = a.d; j.build = 0; j.ordered = false; j.due = null; j.need = { k: 'plan' }; j.yes = { d: a.d, total: a.total }; (j.texts = list(j.texts)).push({ d: a.d, w: 'h', t: `Yes to ${usd(a.total)}, from the card.` }); log(j, a, 'close', `${first(j)} said yes to ${usd(a.total)} on their card`); card(j, co, 'booked', a.d); },
  ask(j, a) { (j.texts = list(j.texts)).push({ d: a.d, w: 'h', t: a.text }); (j.tasks = list(j.tasks)).push({ t: `Answer ${first(j)}: “${a.text}”`, d: a.d, ask: 1 }); log(j, a, 'desk', `${first(j)} asked a question on their card`); },
  stop(j, a) { j.quiet = 1; log(j, a, 'desk', `${first(j)} asked for no more emails. Call or text instead`); },
  mail(j, a, co) { (j.mailed = j.mailed && typeof j.mailed === 'object' ? j.mailed : {})[a.key] = a.d; (j.texts = list(j.texts)).push({ d: a.d, w: 'c', t: a.body, by: 'email' }); log(j, a, a.who, a.did); THEN[a.then]?.(j, a, co); },
  failed(j, a) { (j.tasks = list(j.tasks)).push({ t: `An email to ${first(j)} didn’t go through. Call or text them`, d: a.d }); log(j, a, 'desk', `An email to ${first(j)} didn’t go through`); },
};
export function apply(j, a, co) { j.acts = list(j.acts); if (j.acts.some(x => x.id === a.id)) return j; ACT[a.k]?.(j, a, co); j.acts.push(a); if (j.acts.length > KEEP_ACTS) j.acts = j.acts.slice(-KEEP_ACTS); return j; }
/* a save from a device that hadn't seen everything yet: put back what it was missing */
export function rebase(was, now, co) { const have = new Set(list(now.acts).map(a => a.id)), miss = list(was?.acts).filter(a => a && !have.has(a.id) && ACT[a.k]); miss.forEach(a => apply(now, a, co)); return miss.length; }
const act = (k, d, more) => ({ id: randomBytes(8).toString('hex'), k, d, t: Date.now(), ...more });

/* ---------- free visit times ---------- */
const min = t => { const [h, m] = String(t).split(':').map(Number); return h * 60 + (m || 0); };
export function slots(co, jobs, self, t = Date.now()) {
  const s = settings(co); if (!s.on) return []; const now = today(s.tz, t), out = [], L = jobs.filter(j => j && j.id !== self && !j.closed);
  for (let d = now + 1; d <= now + 21 && out.length < 6; d++) {
    if (!s.days.includes(dow(d)) || L.some(j => j.stage === 'build' && j.build === d && !j.crew)) continue;
    const taken = L.filter(j => j.stage === 'inspect' && j.vday === d || j.stage === 'claim' && j.step === 'adjuster' && j.aday === d).map(j => min(j.at)), T = s.times.filter(x => !taken.some(y => Math.abs(y - min(x)) < 90)); if (T.length) out.push({ d, day: fmt(d, { weekday: 'short', month: 'short', day: 'numeric' }), long: longDay(d), at: T.map(x => [x, clock(x)]) });
  }
  return out;
}
/* what this homeowner can do from their card right now */
export function can(j, co, t = Date.now()) {
  const s = settings(co), d = today(s.tz, t); if (!s.on || j.stage === 'lost') return {};
  return { pick: j.stage === 'lead' && !!j.offered, move: j.stage === 'inspect' && j.vday > d, yes: j.stage === 'quote' && !!j.okd && !!j.sent && num(j.price) > 0 && j.kind !== 'claim' && d - j.sent <= 30 ? Math.round(total(j, co)) : 0, ask: list(j.tasks).filter(x => x.ask).length < 4 };
}

/* ---------- what is due on a job. Only for jobs handed to Squared, only by email, and only while email is connected ---------- */
const site = () => local ? process.env.SQUARED_SITE || 'http://localhost:3100' : `https://${PUBLIC}`, link = j => `${site()}/c/${j.card.key}`;
export function duties(j, co, t = Date.now()) {
  const s = settings(co); if (!s.on || !j.auto || j.quiet || j.stage === 'lost' || !okMail(j.email) || !mailReady()) return null;
  const d = today(s.tz, t), h = hour(s.tz, t), day = h >= 8 && h < 20, f = first(j), M = j.mailed || {}, by = `${s.me}, ${s.co}`, due = k => j.need?.k === k || j.due != null && j.due <= d, rep = j.kind === 'repair', roof = rep ? 'repair' : 'roof', open = list(j.tasks).some(x => x.ask);
  const mail = (key, who, subject, body, did, then = '', more = {}) => M[key] ? null : act('mail', d, { t, key, who, subject, body: `${body}\n\n${by}`, did, then, ...more }), at = `${longDay(j.vday)} at ${clock(j.at)}`;
  if (j.stage === 'lead' && j.offered) {
    const age = d - j.offered, key = !M.offer ? 'offer' : !day ? '' : age >= 3 ? 'offer3' : age >= 1 && !M.offer3 ? 'offer1' : ''; if (!key || age > 14) return null; if (j.card?.sent?.at(-1)?.k !== 'pick') card(j, co, 'pick', d);
    return mail(key, 'desk', key === 'offer' ? 'Pick a time for your roof check' : 'Your roof check still needs a time', key === 'offer' ? `Hi ${f}, thanks for asking us to check the roof at ${j.addr || 'your home'}. Pick the time that suits you here. It costs nothing.` : `Hi ${f}, we’re ready to check your roof when you are. Pick a time here, or reply and tell us what works.`, key === 'offer' ? `Emailed ${f} a link to pick a visit time` : `Reminded ${f} to pick a visit time`);
  }
  if (j.stage === 'inspect' && j.vday && j.vday >= d) return mail(`visit/${j.vday}/${j.at}`, 'desk', `Your roof check is ${at}`, `Hi ${f}, ${s.me} will check your roof ${at}. Plan on about an hour. If the time stops working, you can change it here up to the day before.`, `Emailed ${f} the visit time`) || (j.vday === d + 1 && day ? mail(`eve/${j.vday}/${j.at}`, 'desk', `Tomorrow at ${clock(j.at)}: your roof check`, `Hi ${f}, a reminder that ${s.me} checks your roof tomorrow at ${clock(j.at)}. Please unlock any gates and keep pets inside.`, `Reminded ${f} about tomorrow’s visit`) : null);
  if (j.kind === 'claim') return null;
  if (j.stage === 'quote' && j.okd && num(j.price) > 0) {
    const p = usd(total(j, co)), wait = n => [3, 4, 7][n - 1]; if (!j.sent) return mail(`quote/${d}/${Math.round(total(j, co))}`, 'est', `Your ${rep ? 'repair' : 'new roof'} quote: ${p}`, `Hi ${f}, your quote is ready. The ${rep ? 'repair' : 'new roof'} is ${p}. Everything it covers is here, and you can say yes or ask a question on the same page.`, `Emailed ${f} the quote for ${p}`, 'quote', { wait: s.follow || 60 });
    const n = num(j.nudge) + 1; if (s.follow && n <= 3 && day && !open && due('follow') && d > j.sent) return mail(`follow/${j.sent}/${n}`, 'close', ['Any questions about your quote?', 'Your roof quote', 'Should we keep your spot?'][n - 1], [`Hi ${f}, any questions about the ${p} quote? You can ask them right on your page, and ${s.me} will answer.`, `Hi ${f}, we’re still happy to help with the ${roof}. Would a quick call be easier? Reply with a good time.`, `Hi ${f}, should we keep a spot open for your ${roof}, or close out the quote for now? Either answer is fine.`][n - 1], `Sent ${f} follow-up ${n} of 3`, 'follow', { n, wait: wait(n) });
  }
  if (j.stage === 'build' && j.build > d && num(j.won)) return mail(`work/${j.build}`, 'job', `Your ${roof} is booked for ${longDay(j.build)}`, `Hi ${f}, you’re on the schedule for ${longDay(j.build)}. We start around 7 am. Your page shows how to get ready.`, `Emailed ${f} the work day`) || (j.build === d + 1 && day ? mail(`workeve/${j.build}`, 'job', `Tomorrow: your ${roof}`, `Hi ${f}, we start on your ${roof} tomorrow around 7 am. Please move cars out of the driveway tonight and keep pets inside.`, `Reminded ${f} about tomorrow’s work`) : null);
  if (j.stage === 'bill' && !j.closed && num(j.price) > 0 && owed(j, co) >= 1) {
    const p = usd(owed(j, co)); if (!j.inv) return mail(`invoice/${num(j.done)}`, 'books', `Your invoice: ${p}`, `Hi ${f}, the ${roof} is done. The balance is ${p}. Thank you for trusting us with it. Reply to this email if anything looks off.`, `Emailed ${f} the balance of ${p}`, 'invoice', { wait: s.pay || 60 });
    const n = num(j.rem) + 1; if (s.pay && n <= 2 && day && !open && due('collect') && d > j.inv) return mail(`remind/${j.inv}/${n}`, 'books', `A reminder about your ${p} balance`, `Hi ${f}, a quick reminder that ${p} is still open for the ${roof}. If you’ve just sent it, thank you. Is anything about the job holding it up?`, `Reminded ${f} about the ${p} balance`, 'remind', { n, wait: n === 1 ? 4 : 5 });
  }
  if (j.stage === 'bill' && j.closed && !j.asked && s.review) return mail('review', 'books', 'How did we do?', `Hi ${f}, thanks again for choosing ${s.co}. An honest review helps your neighbors pick a roofer.`, `Asked ${f} for a review`, 'review');
  return null;
}

/* ---------- saving, with the emails that go with it, all or nothing ---------- */
export const company = async c => (await c.query(`select v from docs where k = 'company/main'`)).rows[0]?.v || {};
export const store = async (c, k, v) => +(await c.query(`insert into docs (k, v, seq) values ($1, $2, nextval('docs_seq')) on conflict (k) do update set v = excluded.v, seq = excluded.seq, at = now() returning seq`, [k, v === null ? null : JSON.stringify(v).replace(/\\u0000/g, '')])).rows[0].seq;
const queue = (c, m) => c.query('insert into mail (id, job, m) values ($1, $2, $3) on conflict (id) do nothing', [m.id, m.job || '', JSON.stringify(m)]);
/* do everything that is due on one job. Returns how many things it did */
export async function work(c, j, co, t) {
  let n = 0; for (let a; n < 4 && (a = duties(j, co, t)); n++) { apply(j, a, co); const s = settings(co); await queue(c, { id: a.id, job: j.id, to: j.email, reply: s.owner, from: s.co, subject: a.subject, text: a.body, button: BUTTON[a.key.split('/')[0]] || 'Open your page', url: link(j), stop: `${link(j)}#stop`, post: s.post }); } return n;
}
const BUTTON = { offer: 'Pick a time', offer1: 'Pick a time', offer3: 'Pick a time', quote: 'See your quote', follow: 'See your quote', visit: 'See or change the time' };
/* a short note to the owner when a homeowner did something */
async function tell(c, co, id, subject, text) { const s = settings(co); if (s.owner && mailReady()) await queue(c, { id: 'own-' + id, to: s.owner, from: 'Squared', subject, text, button: 'Open the CRM', url: `${site()}/crm/` }); }

/* ---------- a booking becomes a lead at once. The same ids and marks as public/crm/inbox.js, so neither adds it twice ---------- */
const WHY = { leak: 'Leak', storm: 'Storm damage', old: 'Old roof', price: 'Wants a price' }, SHINGLE = { arch: 'architectural shingles', impact: 'impact-rated shingles' };
export const keyOf = a => { let x = 0xdeadbeef, y = 0x41c6ce57; for (const c of String(a || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()) { const k = c.charCodeAt(0); x = Math.imul(x ^ k, 2654435761); y = Math.imul(y ^ k, 1597334677); } x = Math.imul(x ^ x >>> 16, 2246822507) ^ Math.imul(y ^ y >>> 13, 3266489909); y = Math.imul(y ^ y >>> 16, 2246822507) ^ Math.imul(x ^ x >>> 13, 3266489909); return 'h' + (4294967296 * (2097151 & y) + (x >>> 0)).toString(36).padStart(11, '0'); }; // the same key the CRM files a house under: see homes.js
export async function intake(b) { // b: a checked booking. Returns the card's address on this site, or ''
  if (!process.env.DATABASE_URL || !local && process.env.VERCEL_ENV !== 'production' || b.name === 'Test Booking') return '';
  const key = await change(async c => {
    const co = await company(c), s = settings(co); if (!s.on || !s.days.length || !s.times.length) return '';
    const old = (await c.query('select v from docs where k = $1', ['jobs/' + b.id])).rows[0]; if (old) return old.v?.card?.key || ''; if ((await c.query('select 1 from docs where k = $1 and v is not null', ['taken/' + b.id])).rowCount) return '';
    const t = Date.parse(b.at) || Date.now(), d = today(s.tz, t), q = b.quote, issue = [WHY[b.reason] || '', b.when !== 'any' && `prefers ${{ morning: 'a morning', afternoon: 'an afternoon', evening: 'an evening' }[b.when]} visit`].filter(Boolean).join(', '), h = b.house;
    const j = { id: b.id, size: 22, waste: 15, base: 950, mood: 'yes', kind: b.reason === 'storm' ? 'claim' : 'cash', src: 'Quote page', stage: 'lead', at: '10:00', t0: t, name: b.name, phone: b.phone, email: b.email, addr: b.addr, issue: issue && issue[0].toUpperCase() + issue.slice(1), price: 0, sheets: 0, ded: 0, depr: 0, nudge: 0, deck: 0, texts: [], log: [], drafts: [], in: [], out: [], tasks: [], pics: [], time: [], acts: [], need: { k: 'lead' }, due: null, auto: 1, offered: d };
    if (q) { j.saw = { total: q.total, low: q.low, high: q.high, sq: q.squares, shingle: q.shingle, color: q.color, at: t }; j.hue = q.color; }
    const a = { d, t }; log(j, a, 'desk', 'Booked a roof check on your quote page'); if (q) log(j, a, 'desk', `Saw ${q.total != null ? `${usd(q.total)}, likely ` : ''}${usd(q.low)} to ${usd(q.high)} online, for ${SHINGLE[q.shingle]}`); log(j, a, 'desk', `Offered ${first(j)} your free visit times`); card(j, co, 'pick', d);
    if (h?.spec) { const k = 'houses/' + keyOf(b.addr), { spec, at, ...r } = h; await c.query(`insert into docs (k, v, seq) values ($1, $2, nextval('docs_seq')) on conflict (k) do update set v = excluded.v, seq = excluded.seq, at = now() where docs.v is null or docs.v ? 'err'`, [k, JSON.stringify({ addr: b.addr.slice(0, 160), v: 6, ...r, ...(h.how === 'measured' ? { spec: JSON.stringify(spec) } : {}) })]); }
    await work(c, j, co); await store(c, 'jobs/' + b.id, j); await store(c, 'taken/' + b.id, { t: Date.now() }); await tell(c, co, b.id, `New roof check: ${b.name}`, `${b.name}, ${b.phone}\n${b.addr}${j.issue ? `\n${j.issue}` : ''}\n\nThey can pick a visit time themselves. If you have a minute, a call now still helps.`); return j.card.key;
  });
  return key ? '/c/' + key : '';
}

/* ---------- a homeowner presses something on their card ---------- */
const clean = (v, n) => typeof v === 'string' ? v.replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n) : '';
export async function press(key, b) { // returns '' or what went wrong, in words for them
  return change(async c => {
    const r = (await c.query(`select k, v from docs where k like 'jobs/%' and v->'card'->>'key' = $1 for update`, [key])).rows[0]; if (!r) return 'gone'; const j = r.v, co = await company(c), s = settings(co), may = can(j, co), d = today(s.tz), f = first(j); let a;
    if (b.pick) {
      if (!may.pick && !may.move) return `That can’t be changed here any more. Call or text ${s.me || 'your roofer'} instead.`; const P = b.pick, all = (await c.query(`select v from docs where k like 'jobs/%' and v is not null and v->>'stage' in ('inspect', 'claim', 'build')`)).rows.map(x => x.v);
      if (may.move && j.vday === P.d && j.at === P.at) return ''; if (!slots(co, all, j.id).some(x => x.d === P.d && x.at.some(y => y[0] === P.at))) return 'Someone just took that time. Please pick another.';
      if (list(j.acts).filter(x => x.k === 'pick' && x.d === d).length >= 5) return `That’s a lot of changes for one day. Call or text ${s.me} instead.`; a = act('pick', d, { day: P.d, at: P.at });
    } else if (b.yes) { if (j.yes && j.stage === 'build' && j.yes.total === b.yes) return ''; if (!may.yes) return 'This quote is no longer open. Ask us for a new one.'; if (may.yes !== b.yes) return 'The price has changed since this page opened. Please look again.'; a = act('yes', d, { total: b.yes }); }
    else if (b.ask) { const text = clean(b.ask, 500); if (text.length < 2) return 'Write your question first.'; if (!may.ask) return `${s.me || 'Your roofer'} already has your questions and will get back to you.`; a = act('ask', d, { text }); }
    else if (b.stop) { if (j.quiet) return ''; a = act('stop', d); } else return 'gone';
    apply(j, a, co); await work(c, j, co); await store(c, r.k, j);
    if (a.k === 'pick') await tell(c, co, a.id, `${f} picked ${longDay(a.day)} at ${clock(a.at)}`, `${j.name}, ${j.phone || ''}\n${j.addr}\n\nIt’s on your calendar.`); if (a.k === 'yes') await tell(c, co, a.id, `${f} said yes to ${usd(a.total)}`, `${j.name}, ${j.addr}\n\nNext, get your agreement signed${deposit(j, co) ? `, collect the ${usd(deposit(j, co))} deposit` : ''} and pick the work day.`); if (a.k === 'ask') await tell(c, co, a.id, `${f} has a question`, `${j.name}, ${j.phone || ''}\n\n${a.text}`);
    return '';
  });
}

/* ---------- once a day, and when the CRM opens: look at every job ---------- */
export async function run({ brief = false } = {}) {
  const p = await db(), ids = (await p.query(`select k from docs where k like 'jobs/%' and v->>'auto' = '1' and v->>'stage' <> 'lost'`)).rows.map(r => r.k); let did = 0;
  for (const k of ids) did += await change(async c => { const r = (await c.query('select v from docs where k = $1 and v is not null for update', [k])).rows[0]; if (!r) return 0; const n = await work(c, r.v, await company(c)); if (n) await store(c, k, r.v); return n; });
  if (brief) await change(async c => {
    const co = await company(c), s = settings(co); await c.query(`insert into docs (k, v, seq) values ('office/state', $1, nextval('docs_seq')) on conflict (k) do update set v = excluded.v, at = now()`, [JSON.stringify({ ran: Date.now() })]); await c.query(`delete from mail where at < now() - $1 * interval '1 day'`, [KEEP_MAIL]); if (!s.on) return;
    const J = (await c.query(`select v from docs where k like 'jobs/%' and v is not null`)).rows.map(r => r.v), d = today(s.tz), done = J.flatMap(j => list(j.log).filter(x => x.a !== 'you' && !/^(Booked a roof check|Saw )/.test(x.t) && x.d >= d - 1 && Date.now() / 1000 - num(x.n) < 86400).map(x => `- ${x.t}`)), now = J.flatMap(waiting(d, co)), vis = J.filter(j => j.stage === 'inspect' && j.vday === d || j.stage === 'build' && j.build === d || j.stage === 'claim' && j.step === 'adjuster' && j.aday === d).map(j => `- ${j.stage === 'build' ? '7 am, work day' : `${clock(j.at)}, ${j.stage === 'claim' ? 'adjuster' : 'visit'}`}: ${j.name}, ${j.addr}`);
    if (!done.length && !now.length && !vis.length) return; await tell(c, co, `day-${d}`, now.length ? `${now.length} ${now.length === 1 ? 'thing needs' : 'things need'} you today` : 'Nothing needs you today', [vis.length && `Today\n${vis.join('\n')}`, now.length && `Needs you\n${now.slice(0, 12).join('\n')}`, done.length && `Done for you since yesterday\n${done.slice(-15).join('\n')}`].filter(Boolean).join('\n\n'));
  });
  await deliver(); return did;
}
const NEEDS = { lead: 'Call back', visit: 'Visit', price: 'Approve the price for', send: 'Send the quote to', follow: 'Call about the quote:', adjdate: 'Get the adjuster’s date from', adjuster: 'Meet the adjuster for', est: 'Enter the insurer’s estimate for', ask: 'Check the insurer’s estimate for', answer: 'Enter the insurer’s answer for', plan: 'Pick the work day for', order: 'Order materials for', work: 'Work day:', invoice: 'Send the invoice to', collect: 'Ask about the balance:', review: 'Ask for a review:' };
const waiting = (d, co) => j => j.stage === 'lost' ? [] : [...(NEEDS[j.need?.k] ? [`- ${NEEDS[j.need.k]} ${j.name}${j.need.k === 'collect' ? `, ${usd(owed(j, co))}` : ''}`] : !j.need && j.due != null && j.due <= d && ['quote', 'bill', 'build', 'claim'].includes(j.stage) ? [`- Check on ${j.name}`] : []), ...list(j.tasks).filter(t => num(t.d) <= d).map(t => `- ${t.t}`)];
export const state = async () => (await (await db()).query(`select v from docs where k = 'office/state'`)).rows[0]?.v || {};

/* ---------- sending what was queued. The same id is never delivered twice, even if this stops halfway ---------- */
export async function deliver(max = 25) {
  if (!mailReady()) return; const p = await db(), L = (await p.query(`update mail set state = 'sending', tries = tries + 1, at = now() where id in (select id from mail where (state = 'wait' or state = 'sending' and at < now() - interval '5 minutes') and tries < 4 order by at limit $1 for update skip locked) returning id, job, m, tries`, [max])).rows;
  await Promise.all(L.map(async r => {
    try { if (r.job && !(await p.query('select 1 from docs where k = $1 and v is not null', ['jobs/' + r.job])).rowCount) return void await p.query('delete from mail where id = $1', [r.id]); await send(r.m); await p.query(`update mail set state = 'sent', at = now() where id = $1`, [r.id]); }
    catch (e) { const dead = e.final || r.tries >= 4; console.error('mail not sent', r.id, e?.code || '', e?.message); await p.query('update mail set state = $2, at = now() where id = $1', [r.id, dead ? 'failed' : 'wait']); if (dead && r.job) await change(async c => { const k = 'jobs/' + r.job, x = (await c.query('select v from docs where k = $1 and v is not null for update', [k])).rows[0]; if (!x) return; const co = await company(c); apply(x.v, act('failed', today(settings(co).tz)), co); await store(c, k, x.v); }).catch(e => console.error('failure not noted', e?.message)); }
  }));
}
/* something that must not hold up the person waiting */
export const within = (ms, p, other) => Promise.race([p, new Promise(r => setTimeout(r, ms, other).unref?.())]);
