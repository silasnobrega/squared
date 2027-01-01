/* The CRM's database, and who is signed in. Files that start with _ are not addresses.
   Signing in uses the owner's own Vercel account, so there is no password or signing key to keep: passes and sessions are long random values, and only their hashes are stored. */
import pg from 'pg';
import { createHash, randomBytes } from 'node:crypto';

export const OWN = 'squared-git-main-silasnbrga-6370s-projects.vercel.app', PUBLIC = 'squared-three.vercel.app';
export const local = !process.env.VERCEL && process.env.SQUARED_LOCAL === '1'; // running on someone's own computer, never true on Vercel
const NAME = '__Host-squared', DAYS = 60, hash = t => createHash('sha256').update(t).digest('hex');
export const on = () => !!process.env.DATABASE_URL;

let pool, ready;
const TABLES = `
  create sequence if not exists docs_seq;
  create table if not exists docs (k text primary key, v jsonb, seq bigint not null, at timestamptz not null default now());
  create index if not exists docs_seq_i on docs (seq);
  create index if not exists docs_card_i on docs ((v->'card'->>'key')) where k like 'jobs/%';
  create table if not exists mail (id text primary key, job text not null default '', m jsonb not null, state text not null default 'wait', tries int not null default 0, at timestamptz not null default now());
  create table if not exists passes (h text primary key, kind text not null, exp timestamptz not null);`;
export async function db() {
  if (!on()) throw Object.assign(Error('no database'), { code: 'off' });
  pool ||= new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 3, idleTimeoutMillis: 10000, connectionTimeoutMillis: 10000 });
  ready ||= (async () => { const c = await pool.connect(); try { await c.query('begin'); await c.query('select pg_advisory_xact_lock(7101)'); await c.query(TABLES); await c.query('commit'); } catch (e) { await c.query('rollback').catch(() => { }); throw e; } finally { c.release(); } })().catch(e => { ready = null; throw e; });
  await ready; return pool;
}
/* Changes are numbered in the order they are saved, so a reader that has seen number N has missed nothing before it. */
export async function change(f) {
  const c = await (await db()).connect();
  try { await c.query('begin'); await c.query('select pg_advisory_xact_lock(7102)'); const r = await f(c); await c.query('commit'); return r; }
  catch (e) { await c.query('rollback').catch(() => { }); throw e; } finally { c.release(); }
}

async function make(kind, seconds) {
  const t = randomBytes(32).toString('base64url'), d = await db(); await d.query('delete from passes where exp < now()');
  await d.query(`insert into passes (h, kind, exp) values ($1, $2, now() + $3 * interval '1 second')`, [hash(t), kind, seconds]); return t;
}
export const newPass = () => make('pass', 60); // works once, for a minute
/* A used pass is gone. Returns the cookie for a new session, or '' */
export async function trade(pass) {
  if (!/^[\w-]{43}$/.test(pass || '')) return '';
  const r = await (await db()).query(`delete from passes where h = $1 and kind = 'pass' and exp > now() returning 1`, [hash(pass)]); if (!r.rowCount) return '';
  return `${NAME}=${await make('session', DAYS * 86400)}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${DAYS * 86400}`;
}
const cookie = req => (req.headers.get('cookie') || '').split(/;\s*/).find(c => c.startsWith(NAME + '='))?.slice(NAME.length + 1) || '';
export async function signedIn(req) {
  const t = cookie(req); if (!/^[\w-]{43}$/.test(t) || !on()) return false;
  return !!(await (await db()).query(`select 1 from passes where h = $1 and kind = 'session' and exp > now()`, [hash(t)])).rowCount;
}
export async function signOut(req) { const t = cookie(req); if (t) await (await db()).query('delete from passes where h = $1', [hash(t)]); return `${NAME}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0`; }

export const json = (body, status = 200, more = {}) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff', ...more } });
/* A change has to come from our own page, not from another site that the owner happens to have open. */
export const ours = req => { const from = req.headers.get('origin'), host = req.headers.get('host'); return !!from && !!host && from.replace(/^https?:\/\//, '') === host; };
