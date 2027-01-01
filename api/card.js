/* One homeowner's own card. The long random key in their link is the only way in, and the answer holds only what the card shows: never the job, phone, notes, costs or photos.
   GET  /api/card?key=KEY          the card
   POST /api/card {key, hue}       they picked a shingle color
   POST /api/card {key, pick:{d,at}} or {key, yes:TOTAL} or {key, ask:'text'} or {key, stop:1}   see press() in _office.js */
import { on, local, PUBLIC, db, change, json, ours } from './_db.js';
import { keyOf, can, slots, company, press, deliver, within } from './_office.js';

const KEY = /^[A-Za-z0-9]{24}$/, HUES = ['charcoal', 'weathered', 'pewter', 'harbor', 'forest', 'brick'], PICK = ['quote', 'approved', 'booked'];
const SHOWN = ['k', 'kind', 'co', 'me', 'first', 'addr', 'insurer', 'crew', 'date', 'time', 'saw', 'dep', 'total', 'paid', 'ded', 'last', 'now', 'part', 'sheet', 'warranty', 'hue', 'offer', 'ask', 'won'];
const gone = () => json({ err: 'This link doesn’t open a card. Ask your roofer for a new one.' }, 404);
const FIND = `from docs where k like 'jobs/%' and v->'card'->>'key' = $1`;
export function shown(j, house) {
  const C = j?.card, sent = Array.isArray(C?.sent) ? C.sent : []; if (!sent.length || j.stage === 'lost') return null;
  const v = s => ({ ...Object.fromEntries(SHOWN.filter(k => s?.v?.[k] !== undefined).map(k => [k, s.v[k]])), link: /^https:\/\//.test(s?.v?.link || '') ? s.v.link : '', list: (Array.isArray(s?.v?.list) ? s.v.list : []).map(x => ({ r: x.r, n: x.n, st: x.st })) });
  const real = house?.how === 'measured' && house.spec ? house.spec : null, finds = Array.isArray(C.model?.finds) ? C.model.finds.map(f => ({ rule: f.rule, on: true, st: f.st, got: f.got || 0, m: {} })) : null;
  return { ok: true, hue: HUES.includes(j.hue) ? j.hue : '', sent: sent.map(s => ({ k: s.k, d: s.d, v: v(s) })), house: { real: !!real, spec: real ? typeof real === 'string' ? JSON.parse(real) : real : C.model?.spec || null, finds } };
}
async function handle(req) {
  if (!on()) return json({ err: 'Cards aren’t set up here.' }, 503); if (!local && req.headers.get('host') !== PUBLIC) return gone();
  if (req.method === 'GET') {
    const key = new URL(req.url, 'https://x').searchParams.get('key') || ''; if (!KEY.test(key)) return gone();
    const d = await db(), j = (await d.query(`select v ${FIND}`, [key])).rows[0]?.v; if (!j) return gone();
    const h = (await d.query('select v from docs where k = $1', ['houses/' + keyOf(j.addr)])).rows[0]?.v, r = shown(j, h); if (!r) return gone();
    const co = await company(d), may = can(j, co), L = may.pick || may.move ? slots(co, (await d.query(`select v from docs where k like 'jobs/%' and v is not null and v->>'stage' in ('inspect', 'claim', 'build')`)).rows.map(x => x.v), j.id) : []; return json({ ...r, can: may, slots: L, ...(co.office?.on && co.tel ? { tel: String(co.tel) } : {}) });
  }
  if (!ours(req)) return json({ err: 'That did not come from this site.' }, 403);
  const raw = await req.text(); let b; try { b = raw.length < 4000 && JSON.parse(raw); } catch { /* refused below */ } if (!KEY.test(b?.key || '')) return gone();
  const P = b.pick; if (P && Number.isInteger(P.d) && /^\d\d:\d\d$/.test(P.at) || Number.isInteger(b.yes) && b.yes > 0 || typeof b.ask === 'string' || b.stop === 1) { const err = await press(b.key, b); if (err === 'gone') return gone(); if (err) return json({ err }, 409); await within(3000, deliver().catch(e => console.error('mail', e?.message))); return json({ ok: true }); }
  if (!HUES.includes(b.hue)) return gone();
  const ok = await change(async c => {
    const r = (await c.query(`select k, v ${FIND} for update`, [b.key])).rows[0]; if (!r || !PICK.includes(r.v.card?.sent?.at(-1)?.k) || r.v.ordered) return false; if (r.v.hue === b.hue) return true;
    await c.query(`update docs set v = jsonb_set(v, '{hue}', to_jsonb($2::text)), seq = nextval('docs_seq'), at = now() where k = $1`, [r.k, b.hue]); return true;
  });
  return ok ? json({ ok: true }) : json({ err: 'Your color is already ordered. Text your roofer to ask about a change.' }, 409);
}
const safe = async req => { try { return await handle(req); } catch (e) { console.error('card', e?.code, e?.message); return json({ err: 'Your card didn’t load. Please try again in a minute.' }, 503); } };
export const GET = safe, POST = safe;
