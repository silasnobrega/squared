/* The daily round. Vercel calls this once a day with CRON_SECRET (see "crons" in vercel.json). Without that secret set, it refuses everyone, and the round only happens when the CRM is opened. */
import { timingSafeEqual } from 'node:crypto';
import { json } from './_db.js';
import { run } from './_office.js';
const same = (a, b) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };
export async function GET(req) {
  const s = process.env.CRON_SECRET || ''; if (s.length < 16 || !same(req.headers.get('authorization') || '', `Bearer ${s}`)) return json({ err: 'Not here.' }, 401);
  try { return json({ ok: true, did: await run({ brief: true }) }); } catch (e) { console.error('office', e?.code, e?.message); return json({ err: 'The daily round did not finish.' }, 500); }
}
