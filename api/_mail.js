/* Sending email, through Resend. Off until RESEND_API_KEY and MAIL_FROM (an address at a domain checked there) are set for production. A preview never sends.
   On someone's own computer with MAIL_LOCAL=1, emails land in globalThis.MAILBOX and go nowhere. */
import { local } from './_db.js';
export const mailReady = () => local ? process.env.MAIL_LOCAL === '1' : process.env.VERCEL_ENV === 'production' && !!process.env.RESEND_API_KEY && !!process.env.MAIL_FROM;
const esc = t => String(t ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';'), line = t => String(t ?? '').replace(/[\r\n<>"]+/g, ' ').trim();
export function draw(m) {
  const foot = [m.stop && 'You’re getting this because you asked us to look at your roof.', m.post && m.post.replace(/\.?$/, '.')].filter(Boolean).join(' ');
  return { text: `${m.text}\n\n${m.button}: ${m.url}${foot ? `\n\n${foot}` : ''}${m.stop ? `\nStop these emails: ${m.stop}` : ''}`,
    html: `<!doctype html><html><body style="margin:0;background:#fff"><div style="max-width:520px;margin:0 auto;padding:28px 20px;font:17px/1.5 Helvetica,Arial,sans-serif;color:#0a0a0a"><p style="margin:0 0 20px;font-weight:600">${esc(m.from)}</p>${m.text.split('\n\n').map(p => `<p style="margin:0 0 16px">${esc(p).replace(/\n/g, '<br>')}</p>`).join('')}<p style="margin:24px 0"><a href="${esc(m.url)}" style="display:inline-block;background:#0a0a0a;color:#fff;text-decoration:none;padding:14px 22px;border-radius:8px">${esc(m.button)}</a></p>${foot ? `<p style="margin:28px 0 0;font-size:14px;color:#4d4d4d">${esc(foot)}${m.stop ? ` <a href="${esc(m.stop)}" style="color:#4d4d4d">Stop these emails</a>` : ''}</p>` : ''}</div></body></html>` };
}
export async function send(m) {
  const d = draw(m); if (local) return void (globalThis.MAILBOX ||= []).push({ ...m, ...d });
  const from = process.env.MAIL_FROM.match(/<([^>]+)>/)?.[1] || process.env.MAIL_FROM, r = await fetch('https://api.resend.com/emails', { method: 'POST', signal: AbortSignal.timeout(8000), headers: { authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'content-type': 'application/json', 'idempotency-key': m.id }, body: JSON.stringify({ from: `"${line(m.from)}" <${from}>`, to: [m.to], subject: line(m.subject).slice(0, 150), ...d, ...(m.reply ? { reply_to: m.reply } : {}) }) });
  if (!r.ok) throw Object.assign(Error(`resend ${r.status}`), { final: r.status === 422 }); // 422: the address itself was refused. Anything else may work next time
}
