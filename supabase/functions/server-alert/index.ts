// Delivers the Server monitor's alerts to Chris through the same channels as the Pro signup alerts:
// a Resend email and the Basecamp push webhook (docs/server-monitor.md). Called only by
// .github/workflows/server-monitor.yml when a server goes down, comes back, is restarted
// automatically, or for a test. It runs on Supabase's Edge Functions, which kept working when the
// data API froze on 2026-12-09; the GitHub issue that @-mentions Chris is the backup when all of
// Supabase is down.
//
// Body: {"state":"down"|"up"|"restarted"|"test","failing":"Data API","details":"- ...","issueUrl":"https://github.com/..."}
// Auth: header x-monitor-token must equal the SERVER_MONITOR_TOKEN secret. The workflow derives the
// token from its own Supabase access token and sets the secret through the Management API, so no
// person ever copies it.
//
// Deploy:  supabase functions deploy server-alert --no-verify-jwt
// Secrets: SERVER_MONITOR_TOKEN   set by the workflow (above)
//          RESEND_API_KEY, PRO_ALERTS_TO (else CONTACT_TO), EMAIL_FROM   as for the Pro alerts
//          PRO_ALERTS_WEBHOOK, PRO_ALERTS_WEBHOOK_TOKEN                  Basecamp push, as for the Pro alerts
import { parseServerAlert, sameToken, serverAlertMessage } from '../_shared/server-alert.ts';

const env = (k: string) => Deno.env.get(k) ?? '';
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json(405, { error: 'POST only' });
  if (!sameToken(req.headers.get('x-monitor-token') ?? '', env('SERVER_MONITOR_TOKEN'))) return json(401, { error: 'bad token' });
  const alert = parseServerAlert(await req.json().catch(() => null));
  if (!alert) return json(400, { error: 'bad body' });

  const msg = serverAlertMessage(alert);
  const key = env('RESEND_API_KEY');
  const to = (env('PRO_ALERTS_TO') || env('CONTACT_TO')).split(',').map((s) => s.trim()).filter(Boolean);
  const hook = env('PRO_ALERTS_WEBHOOK');

  const [email, push] = await Promise.all([
    key && to.length
      ? fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
          body: JSON.stringify({ from: env('EMAIL_FROM') || 'OnMyLead <rides@onmylead.com>', to, subject: msg.subject, text: msg.text }),
          signal: AbortSignal.timeout(10_000),
        }).then(async (r) => (r.ok ? 'sent' : `failed ${r.status}`), (e) => `failed ${e}`)
      : Promise.resolve('not set up'),
    hook.startsWith('https://')
      ? fetch(hook, {
          method: 'POST',
          headers: { 'content-type': 'application/json', ...(env('PRO_ALERTS_WEBHOOK_TOKEN') ? { authorization: `Bearer ${env('PRO_ALERTS_WEBHOOK_TOKEN')}` } : {}) },
          body: JSON.stringify(msg.push),
          signal: AbortSignal.timeout(10_000),
        }).then((r) => (r.ok ? 'sent' : `failed ${r.status}`), (e) => `failed ${e}`)
      : Promise.resolve('not set up'),
  ]);
  const delivered = email === 'sent' || push === 'sent';
  if (!delivered) console.error('Server alert not delivered', { email, push });
  return json(delivered ? 200 : 502, { email, push });
});
