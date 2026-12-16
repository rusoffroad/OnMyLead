// The Server monitor (docs/server-monitor.md). Two ways in:
//
// 1. {"action":"check"} every minute from pg_cron (server_monitor_tick(), migration 20261209100000),
//    with the x-onmylead-push-secret header (PUSH_WEBHOOK_SECRET, the same Vault secret as ride chat
//    push and the web events finder). It checks the data API, sign-in, onmylead.com and /admin,
//    keeps its state in server_monitor_state over a direct database connection (so it works while
//    the data API is frozen), and on a change alerts Chris and, after 10 minutes of a data API or
//    sign-in outage, restarts the Supabase project (at most once an hour). Supabase's scheduler kept
//    running during the 2026-12-09 freeze; GitHub's schedule for this repo runs hours late.
// 2. {"state":"down"|"up"|"restarted"|"test",...} from .github/workflows/server-monitor.yml (the
//    backup for when all of Supabase is down, and the way to send a test), with header
//    x-monitor-token = SERVER_MONITOR_TOKEN (the workflow derives it from its Supabase access token
//    and sets the secret itself, so nobody copies it).
//
// Alerts go through the Pro signup alert channels: a Resend email and the Basecamp push webhook.
//
// Deploy:  supabase functions deploy server-alert --no-verify-jwt
// Secrets: PUSH_WEBHOOK_SECRET, SERVER_MONITOR_TOKEN (both above)
//          MONITOR_MANAGEMENT_TOKEN  Supabase access token for the automatic restart; set by the
//                                    Update server workflow from its own token. Without it: alerts only.
//          RESEND_API_KEY, PRO_ALERTS_TO (else CONTACT_TO), EMAIL_FROM   as for the Pro alerts
//          PRO_ALERTS_WEBHOOK, PRO_ALERTS_WEBHOOK_TOKEN                  Basecamp push, as for the Pro alerts
// SUPABASE_URL and SUPABASE_DB_URL are provided by Supabase.
import postgres from 'npm:postgres@3.4.5';

import {
  EMPTY_STATE, checkWithRetry, nextMonitorState, parseServerAlert, sameToken, serverAlertMessage,
  type MonitorState, type ServerAlertInput,
} from '../_shared/server-alert.ts';

const env = (k: string) => Deno.env.get(k) ?? '';
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

// The same public key the website ships with: it can only do what a signed-out visitor can.
const PUBLISHABLE_KEY = 'sb_publishable_RvOJ7J3hFqBhP4CBJuXYow_OzCJ3zV3';

async function deliver(alert: ServerAlertInput, at?: Date) {
  const msg = serverAlertMessage(alert, at);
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
        }).then((r) => (r.ok ? 'sent' : `failed ${r.status}`), (e) => `failed ${e}`)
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
  return { delivered, email, push };
}

/** Each check gets up to 2 tries of 12 s, 2 s apart, all checks at once (at most ~26 s, inside
 *  pg_net's 50 s). One lost request is not an outage: on 2026-12-16 a few requests to onmylead.com
 *  never reached the (healthy) web server and the monitor alerted. */
async function probe() {
  const base = env('SUPABASE_URL');
  const checks: [string, string, RequestInit][] = [
    ['Data API', `${base}/rest/v1/rpc/public_app_settings`, { method: 'POST', body: '{}' }],
    ['Sign-in', `${base}/auth/v1/health`, { method: 'GET' }],
    ['Website', 'https://onmylead.com/', { method: 'GET' }],
    ['Admin Dashboard page', 'https://onmylead.com/admin', { method: 'GET' }],
  ];
  const results = await Promise.all(checks.map(([name, url, init]) => checkWithRetry(name, async () => {
    try {
      const r = await fetch(url, {
        ...init,
        headers: { apikey: PUBLISHABLE_KEY, 'content-type': 'application/json' },
        signal: AbortSignal.timeout(12_000),
      });
      await r.body?.cancel();
      return r.ok ? null : `${r.status}`;
    } catch {
      return 'no answer in 12 s';
    }
  })));
  const details = results.filter((x): x is string => !!x);
  return { failing: details.map((d) => d.split(':')[0]), details };
}

async function check() {
  const sql = postgres(env('SUPABASE_DB_URL'), { max: 1, prepare: false, idle_timeout: 5, connect_timeout: 10 });
  try {
    const { failing, details } = await probe();
    const now = new Date();
    return await sql.begin(async (tx) => {
      const [row] = await tx`select state from public.server_monitor_state where id = 1 for update`;
      const prev: MonitorState = { ...EMPTY_STATE, ...(row?.state ?? {}) };
      const mgmt = env('MONITOR_MANAGEMENT_TOKEN');
      const { state, actions } = nextMonitorState(prev, failing, now, !!mgmt);
      const sent: Record<string, unknown> = {};
      for (const a of actions) {
        if (a === 'alert_down') {
          sent.down = await deliver({ state: 'down', failing: failing.join(', '), details: details.map((d) => `- ${d}`).join('\n') }, new Date(state.downSince!));
        } else if (a === 'alert_up') {
          sent.up = await deliver({ state: 'up' }, now);
        } else if (a === 'restart') {
          const ref = new URL(env('SUPABASE_URL')).hostname.split('.')[0];
          const r = await fetch(`https://api.supabase.com/v1/projects/${ref}/restart`, {
            method: 'POST', headers: { authorization: `Bearer ${mgmt}` }, signal: AbortSignal.timeout(30_000),
          }).then((x) => x.status, () => 0);
          sent.restart = r;
          if (r === 200 || r === 201) sent.restarted = await deliver({ state: 'restarted' }, now);
          else console.error('Automatic restart refused', r);
        }
      }
      await tx`insert into public.server_monitor_state (id, state, checked_at) values (1, ${tx.json(state as never)}, now())
               on conflict (id) do update set state = excluded.state, checked_at = excluded.checked_at`;
      return { failing, actions, sent };
    });
  } finally {
    await sql.end({ timeout: 2 });
  }
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json(405, { error: 'POST only' });
  const body = await req.json().catch(() => null);

  if ((body as { action?: string } | null)?.action === 'check') {
    const secret = env('PUSH_WEBHOOK_SECRET');
    if (!secret || !sameToken(req.headers.get('x-onmylead-push-secret') ?? '', secret)) return json(401, { error: 'bad secret' });
    try {
      return json(200, await check());
    } catch (e) {
      console.error('Server monitor check failed', e instanceof Error ? e.message : e);
      return json(500, { error: 'check failed' });
    }
  }

  if (!sameToken(req.headers.get('x-monitor-token') ?? '', env('SERVER_MONITOR_TOKEN'))) return json(401, { error: 'bad token' });
  const alert = parseServerAlert(body);
  if (!alert) return json(400, { error: 'bad body' });
  const r = await deliver(alert);
  return json(r.delivered ? 200 : 502, { email: r.email, push: r.push });
});
