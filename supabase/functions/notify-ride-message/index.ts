// Sends the app's push notifications: ride chat, rider status taps (Need help, EMERGENCY and
// the rest) and Ride Mode quick replies (plus a follow-up when one is cancelled), ride changes,
// new riders and roles, ride invites from a riding group and new rides from leaders a rider
// follows. A cancelled or deleted ride also gets an email to everyone who
// was on it.
//
// Called by the database triggers (see migrations 20261012000000_chat_leader_push.sql,
// 20261015000000_notification_settings.sql and 20261017000000_cancel_delete_ride.sql) with an event such as {"type":"status","id":"..."}
// and the shared secret in the x-onmylead-push-secret header. push_batch() in the database
// decides who gets what, applying each rider's notification settings and quiet hours, and
// writes the text; this function only delivers it. Ride invites and followed leaders' new rides
// come from push_batch_social instead (migration 20261017430000_riding_groups.sql). The older
// {"message_id": "..."} body is still accepted. Pro trial reminders ({"type":"trial"}, queued
// hourly by trial_reminder_batch) come from push_batch_account and email_batch_account
// (migration 20261018000000_pro_entitlements.sql); new rider badges ({"type":"badge"}) come from
// push_batch_account too (migration 20261101500000_rider_badges.sql), and so does "your shared trail is
// hidden" ({"type":"trail_hidden"}, migration 20261101600000_nav_trails.sql). Riding group chat messages
// ({"type":"group_message"}) come from push_batch_group (migration 20261019400000_group_chat.sql).
// Direct messages ({"type":"direct_message"}) come from push_batch_dm (migration
// 20261101700000_out_riding.sql), which itself skips riders who blocked the sender. Friend requests
// and accepted requests ({"type":"friend_request"} / {"type":"friend_accept"}) come from
// push_batch_friends (migration 20261101800000_friends.sql). Likes and comments on the Feed
// ({"type":"feed_like"} / {"type":"feed_comment"}) come from push_batch_feed (migration
// 20261102900000_social_hub.sql), which skips riders who blocked the other rider. A shared waypoint
// added on a live ride ({"type":"waypoint"}) comes from push_batch_waypoint (migration
// 20261104150000_waypoint_alerts.sql). "You're off <ride>" for a rider the leader took off a ride
// ({"type":"ride_removed"}) comes from push_batch_ride_removed (migration
// 20261206700000_remove_ride_member.sql).
// Chat pushes skip riders who blocked the sender (blockersOf, migration
// 20261020000000_blocked_riders.sql); status taps such as Need Help and EMERGENCY never do.
//
// email_batch() does the same for the emails, which go out through Resend.
//
// A new report about a rider or a ride ({"type":"report","id":"..."}, migration
// 20261102800000_abuse_reports.sql) sends no push: it emails the owner at REPORTS_TO (or CONTACT_TO)
// with report_email(). The email never holds the reported messages, only a link to the dashboard.
//
// iOS goes straight to Apple (APNs) with a token-based key. Android goes through Firebase Cloud
// Messaging (_shared/fcm.ts), Google's own push service, which every Android push has to use.
// Either side is skipped when its secret isn't set.
//
// Deploy:  supabase functions deploy notify-ride-message --no-verify-jwt
// Secrets: PUSH_WEBHOOK_SECRET   random string, same value as the onmylead_push_secret Vault secret
//          APNS_KEY_ID           10-character Key ID of the APNs auth key (.p8)
//          APNS_TEAM_ID          Apple Developer Team ID
//          APNS_PRIVATE_KEY      contents of the .p8 file
//          APNS_BUNDLE_ID        com.rusoffroad.onmylead.app (default)
//          FCM_SERVICE_ACCOUNT   Firebase service account JSON key for Android pushes (_shared/fcm.ts)
//          RESEND_API_KEY        Resend API key; without it no emails are sent
//          EMAIL_FROM            OnMyLead <rides@onmylead.com> (default); the domain must be verified in Resend
//          REPORTS_TO            optional, where report emails go; CONTACT_TO (the contact form's) otherwise
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase.
import { createClient } from 'npm:@supabase/supabase-js@2';

import { channelFor, fcmAccessToken, readServiceAccount, sendFcm, SIREN_CHANNEL } from '../_shared/fcm.ts';

const SOCIAL_EVENTS = new Set(['invite', 'leader_ride']);
const ACCOUNT_EVENTS = new Set(['trial', 'badge', 'trail_hidden']);
// Events Near You (migration 20261128500000_events_near_push.sql).
const EVENT_NEAR_EVENTS = new Set(['event_near']);
const GROUP_EVENTS = new Set(['group_message']);
const DM_EVENTS = new Set(['direct_message']);
const FRIEND_EVENTS = new Set(['friend_request', 'friend_accept']);
const FEED_EVENTS = new Set(['feed_like', 'feed_comment']);
const WAYPOINT_EVENTS = new Set(['waypoint']);
const RIDE_REMOVED_EVENTS = new Set(['ride_removed']);

const env = (k: string) => Deno.env.get(k) ?? '';
const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });

type Push = {
  user_id: string;
  token: string;
  platform: 'ios' | 'android';
  title: string;
  body: string;
  thread_id: string;
  data: Record<string, unknown>;
  /** Set by withSiren: play the Emergency Siren instead of the plain sound. */
  siren?: boolean;
};

Deno.serve(async (req) => {
  const secret = env('PUSH_WEBHOOK_SECRET');
  if (!secret || req.headers.get('x-onmylead-push-secret') !== secret) return new Response('forbidden', { status: 403 });

  // deno-lint-ignore no-explicit-any
  const input: any = await req.json().catch(() => ({}));
  const event = typeof input?.message_id === 'string' ? { type: 'message', id: input.message_id } : input;
  if (typeof event?.type !== 'string') return new Response('event required', { status: 400 });
  if (event.type === 'report') return Response.json(await sendReportEmail(event));

  const [push, email] = await Promise.all([sendPushes(event), sendEmails(event)]);
  if ('error' in push) return new Response(push.error, { status: 500 });
  return Response.json({ ...push, ...email });
});

// deno-lint-ignore no-explicit-any
async function sendPushes(event: any): Promise<{ sent: number; removed?: number; note?: string } | { error: string }> {
  const batch = RIDE_REMOVED_EVENTS.has(event.type)
    ? 'push_batch_ride_removed'
    : EVENT_NEAR_EVENTS.has(event.type)
    ? 'push_batch_events_near'
    : ACCOUNT_EVENTS.has(event.type)
    ? 'push_batch_account'
    : SOCIAL_EVENTS.has(event.type)
      ? 'push_batch_social'
      : GROUP_EVENTS.has(event.type)
        ? 'push_batch_group'
        : DM_EVENTS.has(event.type)
          ? 'push_batch_dm'
          : FRIEND_EVENTS.has(event.type)
            ? 'push_batch_friends'
            : FEED_EVENTS.has(event.type)
              ? 'push_batch_feed'
              : WAYPOINT_EVENTS.has(event.type) ? 'push_batch_waypoint' : 'push_batch';
  const { data: rows, error } = await db.rpc(batch, { p_event: event });
  if (error) return { error: error.message };

  let all = (rows ?? []) as Push[];
  if (!all.length) return { sent: 0 };
  const blockers = await blockersOf(event);
  if (blockers.size) all = all.filter((r) => !blockers.has(r.user_id));
  if (!all.length) return { sent: 0 };

  if (event.type === 'status') all = await withSiren(all);

  const [ios, android] = await Promise.all([
    sendIos(all.filter((r) => r.platform === 'ios')),
    sendAndroid(all.filter((r) => r.platform === 'android')),
  ]);
  const results = [...ios.results, ...android.results];
  const gone = results.filter((r) => r.outcome === 'gone').map((r) => r.row.token);
  if (gone.length) await db.from('push_tokens').delete().in('token', gone);
  // Status taps and quick replies: tell the sender which riders were notified (migration
  // 20261019300000_status_broadcast.sql). Never fails the request.
  if (event.type === 'status' || event.type === 'message') {
    const reached = [...new Set(results.filter((r) => r.outcome === 'ok').map((r) => r.row.user_id))];
    if (reached.length) await db.rpc('record_push_reach', { p_item: event.id, p_users: reached }).then(() => {}, () => {});
  }
  const notes = [ios.note, android.note].filter(Boolean).join('; ');
  return { sent: results.filter((r) => r.outcome === 'ok').length, removed: gone.length, ...(notes ? { note: notes } : null) };
}

/** push_tokens.siren for these tokens, 20 per lookup (all at once) so URLs stay short even with long Android tokens; a failed lookup only costs those 20 phones the siren sound. */
async function sirenTokens(all: string[]): Promise<{ token: string; siren: boolean | null }[]> {
  const slices: string[][] = [];
  for (let i = 0; i < all.length; i += 20) slices.push(all.slice(i, i + 20));
  const pages = await Promise.all(slices.map((part) => db.from('push_tokens').select('token, siren').in('token', part)));
  const out: { token: string; siren: boolean | null }[] = [];
  for (const { data, error } of pages) {
    if (error) continue;
    out.push(...((data ?? []) as { token: string; siren: boolean | null }[]));
  }
  return out;
}

/**
 * EMERGENCY status pushes (the button, CarPlay or a Crash Alert): phones whose app has the
 * Emergency Siren switched on (push_tokens.siren, migration 20261105070000_emergency_siren.sql)
 * get the siren as the push's sound, on its own Android channel. The tap data also names the rider,
 * so an app that is open can show who needs help. Phones with older apps (siren null) or the switch
 * off get the push exactly as before. Fails open to the plain push: any lookup error (say the
 * column isn't there yet) leaves the rows unchanged.
 */
export async function withSiren(rows: Push[]): Promise<Push[]> {
  // Every status push names the rider and the tap time, so an app with a siren sounding can tell
  // that rider's later I'm OK ends it, on any screen. Only EMERGENCY ones get the siren.
  const taps = rows.filter((r) => r.data?.type === 'status' && typeof r.data?.itemId === 'string');
  if (!taps.length) return rows;
  const sos = taps.filter((r) => r.data?.status === 'emergency');
  try {
    const itemId = taps[0].data!.itemId as string;
    const [tokens, who] = await Promise.all([
      sos.length ? sirenTokens(sos.map((r) => r.token)) : Promise.resolve([]),
      itemId
        ? db.from('rider_statuses').select('ride_id, user_id, tapped_at, profiles(display_name)').eq('id', itemId).maybeSingle()
        : Promise.resolve({ data: null, error: null }),
    ]);
    const siren = new Set(tokens.filter((t) => t.siren === true).map((t) => t.token));
    // deno-lint-ignore no-explicit-any
    const sender = (who as any)?.data as { ride_id?: string; user_id?: string; tapped_at?: string | null; profiles?: { display_name?: string | null } | null } | null;
    const extra: Record<string, unknown> = {};
    if (sender?.user_id) extra.userId = sender.user_id;
    // When it was tapped, so a later I'm OK on the rider's phone always counts as newer.
    if (sender?.tapped_at) extra.tappedAt = sender.tapped_at;
    const name = sender?.profiles?.display_name?.trim();
    if (name) extra.name = name;
    // A tap uploaded over an hour late (relayed after a long stretch with no service) gets the
    // plain sound, as the app keeps it quiet too (core/siren PUSH_LATE_MAX_MS).
    const tapped = sender?.tapped_at ? Date.parse(sender.tapped_at) : NaN;
    const tapOnly: Record<string, unknown> = {};
    if (extra.userId) tapOnly.userId = extra.userId;
    if (extra.tappedAt) tapOnly.tappedAt = extra.tappedAt;
    if (!sos.length) return rows.map((r) => (r.data?.type === 'status' ? { ...r, data: { ...r.data, ...tapOnly } } : r));
    let late = Number.isFinite(tapped) && Date.now() - tapped > 60 * 60_000;
    // Uploaded after the rider's own newer tap (both relayed late with no service, I'm OK first):
    // it's already over, so no siren. A failed lookup leaves the siren on.
    if (!late && sender?.ride_id && sender.user_id && sender.tapped_at) {
      // From the start of the same second, with the app's tie rule (core/siren): a tap later in time,
      // or one in the same second that isn't EMERGENCY (Bluetooth carries whole seconds).
      const sec = Math.floor(tapped / 1000);
      const { data: near } = await db.from('rider_statuses').select('id, status, tapped_at').eq('ride_id', sender.ride_id)
        .eq('user_id', sender.user_id).gte('tapped_at', new Date(sec * 1000).toISOString()).is('cancelled_at', null)
        .neq('id', itemId).order('tapped_at', { ascending: false }).limit(20);
      for (const r of (near ?? []) as { status: string; tapped_at: string }[]) {
        const t = Date.parse(r.tapped_at);
        // Milliseconds count only when both times have them (tapOrder in core/siren).
        const exact = t % 1000 !== 0 && tapped % 1000 !== 0;
        const s2 = Math.floor(t / 1000);
        if (exact ? t > tapped || (t === tapped && r.status !== 'emergency') : s2 > sec || (s2 === sec && r.status !== 'emergency')) late = true;
      }
    }
    return rows.map((r) =>
      // `over`: already over (a newer tap is in, or over an hour late), so open apps don't sound it either.
      // `siren` in the data too, so the app knows which channel the push is on.
      r.data?.status === 'emergency'
        ? { ...r, siren: !late && siren.has(r.token), data: { ...r.data, ...extra, siren: !late && siren.has(r.token), ...(late ? { over: true } : null) } }
        : r,
    );
  } catch {
    return rows;
  }
}

type Sent = { results: { row: Push; outcome: 'ok' | 'gone' | 'failed' }[]; note?: string };

/** iPhone and iPad, straight to Apple. */
async function sendIos(rows: Push[]): Promise<Sent> {
  if (!rows.length) return { results: [] };
  const jwt = await apnsJwt();
  if (!jwt) return { results: [], note: 'APNs not configured' };
  const outcomes = await Promise.all(
    rows.map((r) =>
      sendApns(
        r.token,
        {
          aps: apsFor(r),
          // expo-notifications exposes this as notification.request.content.data.
          body: r.data,
        },
        jwt,
        typeof r.data?.collapseId === 'string' ? r.data.collapseId : undefined,
      ),
    ),
  );
  return { results: rows.map((row, i) => ({ row, outcome: outcomes[i] })) };
}

/**
 * The aps part of an iPhone or iPad push. The siren is the bundled siren.wav (app.json,
 * expo-notifications "sounds"), sent as time-sensitive so it breaks through a Focus where the
 * rider allows it. (A Critical Alert, which also ignores the ring/silent switch, needs an
 * entitlement Apple has to grant: docs/feature-parity.md Exceptions.)
 */
export function apsFor(r: Pick<Push, 'title' | 'body' | 'thread_id' | 'siren'>): Record<string, unknown> {
  return {
    alert: { title: r.title, body: r.body },
    sound: r.siren ? 'siren.wav' : 'default',
    'thread-id': r.thread_id,
    ...(r.siren ? { 'interruption-level': 'time-sensitive' } : null),
  };
}

/** Android phones and tablets, through Firebase Cloud Messaging (_shared/fcm.ts). */
async function sendAndroid(rows: Push[]): Promise<Sent> {
  if (!rows.length) return { results: [] };
  const sa = readServiceAccount(env('FCM_SERVICE_ACCOUNT'));
  if (!sa) return { results: [], note: 'FCM not configured' };
  const access = await fcmAccessToken(sa);
  if (!access) return { results: [], note: 'FCM sign-in failed' };
  const outcomes = await Promise.all(
    rows.map((r) =>
      sendFcm(sa, access, {
        token: r.token,
        title: r.title,
        body: r.body,
        data: r.data,
        channelId: r.siren ? SIREN_CHANNEL : channelFor(r.data?.type),
        tag: typeof r.data?.collapseId === 'string' ? r.data.collapseId : undefined,
      }),
    ),
  );
  return { results: rows.map((row, i) => ({ row, outcome: outcomes[i] })) };
}

/**
 * Riders who blocked the sender of a chat message: ride chat (kind 'chat', which includes polls and
 * leader-only messages) and group chat only. Never status taps, quick replies or announcements,
 * so Need Help and EMERGENCY always go out. Fails open: on any error (say the blocked_riders
 * table isn't there yet) nobody is skipped.
 */
// deno-lint-ignore no-explicit-any
async function blockersOf(event: any): Promise<Set<string>> {
  try {
    if (typeof event.id !== 'string') return new Set();
    let sender: string | undefined;
    if (event.type === 'group_message') {
      const { data } = await db.from('group_messages').select('user_id').eq('id', event.id).maybeSingle();
      sender = data?.user_id;
    } else if (event.type === 'message') {
      const { data } = await db.from('ride_messages').select('user_id, kind').eq('id', event.id).maybeSingle();
      if (data?.kind === 'chat') sender = data.user_id;
    }
    if (!sender) return new Set();
    const { data, error } = await db.from('blocked_riders').select('blocker_id').eq('blocked_id', sender);
    if (error || !data) return new Set();
    return new Set((data as { blocker_id: string }[]).map((r) => r.blocker_id));
  } catch {
    return new Set();
  }
}

type Email = {
  email: string;
  rider_name: string | null;
  ride_name: string;
  organizer_name: string;
  meet_local: string | null;
  deleted: boolean;
};

type AccountEmail = { email: string; rider_name: string | null; subject: string; body: string; ends_at: string | null };

/** Cancelled and deleted rides, and Pro trial reminders. Never fails the request: push matters more. */
// deno-lint-ignore no-explicit-any
async function sendEmails(event: any): Promise<{ emailed?: number; email_note?: string }> {
  const isCancel = event.type === 'ride_deleted' || (event.type === 'ride' && event.change === 'cancelled');
  const isAccount = ACCOUNT_EVENTS.has(event.type);
  if (!isCancel && !isAccount) return {};
  const key = env('RESEND_API_KEY');
  if (!key) return { emailed: 0, email_note: 'email not configured' };
  const { data, error } = await db.rpc(isAccount ? 'email_batch_account' : 'email_batch', { p_event: event });
  if (error) return { emailed: 0, email_note: error.message };
  const rows = (data ?? []) as (Email | AccountEmail)[];
  if (!rows.length) return { emailed: 0 };
  const from = env('EMAIL_FROM') || 'OnMyLead <rides@onmylead.com>';
  const build = (r: Email | AccountEmail) => (isAccount ? accountEmail(r as AccountEmail) : cancelEmail(r as Email));
  let emailed = 0;
  // Resend takes up to 100 emails per batch call.
  for (let i = 0; i < rows.length; i += 100) {
    const res = await fetch('https://api.resend.com/emails/batch', {
      method: 'POST',
      headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
      body: JSON.stringify(rows.slice(i, i + 100).map((r) => ({ from, to: [r.email], ...build(r) }))),
    }).catch(() => null);
    if (res?.ok) emailed += Math.min(100, rows.length - i);
    else return { emailed, email_note: `Resend said ${res?.status ?? 'nothing'}` };
  }
  return { emailed };
}

type ReportEmail = {
  id: string; kind: 'ride' | 'rider'; reason: string; details: string | null; source: string | null; created_at: string;
  reporter_name: string | null; reported_name: string | null; ride_name: string | null; group_name: string | null;
  reports_on_user: number; reporters_on_user: number; messages_copied: number;
};

/** A new report: one email to the owner. Never fails loudly; the report is already saved. */
// deno-lint-ignore no-explicit-any
async function sendReportEmail(event: any): Promise<{ emailed: number; email_note?: string }> {
  const key = env('RESEND_API_KEY');
  const to = (env('REPORTS_TO') || env('CONTACT_TO')).split(',').map((s) => s.trim()).filter(Boolean);
  if (!key || !to.length) return { emailed: 0, email_note: 'email not configured' };
  if (typeof event.id !== 'string') return { emailed: 0, email_note: 'id required' };
  const { data, error } = await db.rpc('report_email', { p_id: event.id });
  if (error || !data) return { emailed: 0, email_note: error?.message ?? 'report not found' };
  const from = env('EMAIL_FROM') || 'OnMyLead <rides@onmylead.com>';
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
    body: JSON.stringify({ from, to, ...reportEmail(data as ReportEmail) }),
  }).catch(() => null);
  return res?.ok ? { emailed: 1 } : { emailed: 0, email_note: `Resend said ${res?.status ?? 'nothing'}` };
}

const REPORT_SOURCES: Record<string, string> = {
  dm: 'Direct Messages', group_chat: 'Riding group chat', ride_chat: 'Ride chat', ride: 'Ride page',
  roster: 'Ride’s Going list', out_riding: 'Out Riding', you: 'You > Report a Rider',
  post: 'A post on the Feed', comment: 'A comment on the Feed', profile: 'Rider profile', event: 'Event page',
};

export function reportEmail(r: ReportEmail): { subject: string; text: string; html: string } {
  const who = r.kind === 'rider' ? r.reported_name || 'a rider' : r.ride_name || 'a ride';
  const where = [r.source ? REPORT_SOURCES[r.source] ?? r.source : null, r.group_name, r.kind === 'rider' ? r.ride_name : null]
    .filter(Boolean).join(', ');
  const lines = [
    `${r.reporter_name || 'A rider'} reported ${who} for ${r.reason}.`,
    ...(where ? [`Where: ${where}.`] : []),
    ...(r.kind === 'rider' && r.reports_on_user > 1
      ? [`${r.reported_name || 'This rider'} has ${r.reports_on_user} reports from ${r.reporters_on_user} ${r.reporters_on_user === 1 ? 'rider' : 'different riders'}.`]
      : []),
    ...(r.details ? [`Their note: “${r.details.slice(0, 600)}”`] : []),
    r.messages_copied > 0
      ? `${r.messages_copied} messages between them were saved with the report. Read them in the Admin Dashboard; they are not in this email.`
      : 'Review it in the Admin Dashboard.',
  ];
  const footer = 'You’re getting this because you are the OnMyLead admin. Every report also shows on the Admin Dashboard’s Reports page.';
  return darkEmail(`New report: ${r.reason} (${who})`, `${r.kind === 'rider' ? 'A rider' : 'A ride'} was reported for ${r.reason}`, lines, footer,
    { label: 'Review in Admin', url: `https://onmylead.com/admin/reports/${r.id}` });
}

/** The email itself: plain words, dark like the app. */
export function cancelEmail(r: Email): { subject: string; text: string; html: string } {
  const when = r.meet_local ? `, planned for ${r.meet_local}` : '';
  const lines = [
    r.rider_name ? `Hi ${r.rider_name},` : 'Hi,',
    `${r.organizer_name} cancelled ${r.ride_name}${when}.${r.deleted ? ' The ride has been removed from OnMyLead.' : ''}`,
    'You don’t need to do anything. Your other rides are unchanged.',
  ];
  const footer = 'You’re getting this because you were on this ride in OnMyLead. Turn these emails off in the app under Profile, Settings, Notifications.';
  return darkEmail(`${r.ride_name} is cancelled`, `${r.ride_name} is cancelled`, lines, footer);
}

/** A Pro trial reminder. The text comes from the database (trial_notice_text). */
export function accountEmail(r: AccountEmail): { subject: string; text: string; html: string } {
  const ends = r.ends_at ? new Date(r.ends_at).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' }) : null;
  const lines = [r.rider_name ? `Hi ${r.rider_name},` : 'Hi,', r.body];
  if (ends) lines.push(`Trial end date: ${ends}.`);
  lines.push('No payment information is on file for your trial, and nothing is charged automatically.');
  const footer = 'You’re getting this because you have an OnMyLead account. Turn these emails off in the app under Profile, Settings, Notifications.';
  return darkEmail(r.subject, r.subject, lines, footer);
}

function darkEmail(
  subject: string, heading: string, lines: string[], footer: string,
  link: { label: string; url: string } = { label: 'Open OnMyLead', url: 'https://onmylead.com' },
): { subject: string; text: string; html: string } {
  const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const html = `<!doctype html><html><body style="margin:0;background:#0A1626;padding:32px 16px;font-family:-apple-system,Helvetica,Arial,sans-serif">
<table role="presentation" width="100%" style="max-width:520px;margin:0 auto;background:#12223A;border-radius:16px;border-top:4px solid #E5262E">
<tr><td style="padding:28px 24px;color:#F1F4F8;font-size:16px;line-height:24px">
<p style="margin:0 0 4px;color:#3B86F7;font-weight:700">OnMyLead</p>
<h1 style="margin:0 0 20px;color:#F1F4F8;font-size:24px;line-height:30px">${esc(heading)}</h1>
${lines.map((l) => `<p style="margin:0 0 14px">${esc(l)}</p>`).join('\n')}
<p style="margin:24px 0 0"><a href="${esc(link.url)}" style="color:#3B86F7;font-weight:700;text-decoration:none">${esc(link.label)}</a></p>
</td></tr></table>
<p style="max-width:520px;margin:16px auto 0;color:#97A7BE;font-size:12px;line-height:18px">${esc(footer)}</p>
</body></html>`;
  return {
    subject,
    text: `${lines.join('\n\n')}\n\n${link.label}: ${link.url}\n\n${footer}\n`,
    html,
  };
}

const APNS_HOSTS = ['https://api.push.apple.com', 'https://api.sandbox.push.apple.com'];

/**
 * Production first; builds installed from Xcode use the sandbox, so a token production rejects
 * as BadDeviceToken is retried there. 'gone' means the app was removed from that phone.
 */
async function sendApns(token: string, payload: unknown, jwt: string, collapseId?: string): Promise<'ok' | 'gone' | 'failed'> {
  for (const host of APNS_HOSTS) {
    const res = await fetch(`${host}/3/device/${token}`, {
      method: 'POST',
      headers: {
        authorization: `bearer ${jwt}`,
        'apns-topic': env('APNS_BUNDLE_ID') || 'com.rusoffroad.onmylead.app',
        'apns-push-type': 'alert',
        'apns-priority': '10',
        // A later push with the same id (a cancelled status) replaces this one on the lock screen.
        ...(collapseId ? { 'apns-collapse-id': collapseId.slice(0, 64) } : null),
      },
      body: JSON.stringify(payload),
    }).catch(() => null);
    if (!res) return 'failed';
    if (res.ok) return 'ok';
    const reason = ((await res.json().catch(() => ({}))) as { reason?: string }).reason;
    if (res.status === 410 || reason === 'Unregistered') return 'gone';
    if (reason !== 'BadDeviceToken') return 'failed';
  }
  return 'gone';
}

let cachedJwt: { token: string; at: number } | null = null;

/**
 * ES256 provider token for APNs, built with Web Crypto. Null when the key isn't configured.
 * Apple wants the same token reused for 20 to 60 minutes, so it is kept for 40.
 */
async function apnsJwt(): Promise<string | null> {
  if (cachedJwt && Date.now() - cachedJwt.at < 40 * 60_000) return cachedJwt.token;
  const keyId = env('APNS_KEY_ID');
  const teamId = env('APNS_TEAM_ID');
  const pem = env('APNS_PRIVATE_KEY');
  if (!keyId || !teamId || !pem) return null;
  const der = Uint8Array.from(atob(pem.replace(/-----[^-]+-----|\s/g, '')), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const b64url = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const enc = (o: unknown) => b64url(new TextEncoder().encode(JSON.stringify(o)));
  const unsigned = `${enc({ alg: 'ES256', kid: keyId })}.${enc({ iss: teamId, iat: Math.floor(Date.now() / 1000) })}`;
  const sig = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, new TextEncoder().encode(unsigned)));
  cachedJwt = { token: `${unsigned}.${b64url(sig)}`, at: Date.now() };
  return cachedJwt.token;
}
