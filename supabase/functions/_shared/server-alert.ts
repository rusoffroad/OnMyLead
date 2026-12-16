// What the Server monitor's alert says (.github/workflows/server-monitor.yml, docs/server-monitor.md).
// Pure, so it is unit tested (server-alert_test.ts). Sent by ../server-alert/index.ts.

export type ServerAlertState = 'down' | 'up' | 'test' | 'restarted';
export interface ServerAlertInput {
  state: ServerAlertState;
  failing?: string; // "Data API, Sign-in"
  details?: string; // one "- name: status (url)" line per failing check
  issueUrl?: string;
}

const clip = (s: unknown, n: number) => (typeof s === 'string' ? s : '').slice(0, n);

export function parseServerAlert(body: unknown): ServerAlertInput | null {
  if (!body || typeof body !== 'object') return null;
  const b = body as Record<string, unknown>;
  if (!['down', 'up', 'test', 'restarted'].includes(b.state as string)) return null;
  const issueUrl = clip(b.issueUrl, 300);
  return {
    state: b.state as ServerAlertState,
    failing: clip(b.failing, 200),
    details: clip(b.details, 2000),
    issueUrl: /^https:\/\/github\.com\/rusoffroad\/OnMyLead\/issues\/\d+$/i.test(issueUrl) ? issueUrl : '',
  };
}

const central = (at: Date) =>
  at.toLocaleTimeString('en-US', { timeZone: 'America/Chicago', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' });

/** True when only the onmylead.com web server failed (the app's Supabase checks passed). */
const websiteOnly = (failing?: string) =>
  !!failing && failing.split(',').map((f) => f.trim()).every((f) => f === 'Website' || f === 'Admin Dashboard page');

export function serverAlertMessage(a: ServerAlertInput, at: Date = new Date()) {
  const when = central(at);
  const failing = a.failing || 'a server';
  const title =
    a.state === 'down' ? `OnMyLead server down: ${failing}`
    : a.state === 'up' ? 'OnMyLead server back up'
    : a.state === 'restarted' ? 'OnMyLead: Supabase restarted automatically'
    : 'OnMyLead server alert test';
  const lines =
    a.state === 'down' ? [
      `Down since about ${when}: ${failing}.`,
      a.details || '',
      ...(websiteOnly(a.failing) ? [
        'Only the onmylead.com web server is affected: the app, rides and sign-in keep working. A Supabase restart can\'t fix this, so the monitor won\'t restart anything.',
      ] : [
        'Riders can\'t load rides or sign in, and the Admin Dashboard says "Network request timed out".',
        'If the data service is still down after about 10 minutes, the monitor restarts Supabase by itself.',
      ]),
    ]
    : a.state === 'up' ? [`Back up at ${when}. Every check passes again.`]
    : a.state === 'restarted' ? [`The monitor restarted the Supabase project at ${when}. It takes about 5 minutes to come back; you'll get a "back up" alert when it does.`]
    : [`Test sent at ${when}. This is what a server-down alert looks like. Nothing is wrong.`];
  if (a.issueUrl) lines.push(`Details: ${a.issueUrl}`);
  const text = lines.filter(Boolean).join('\n\n');
  return {
    subject: title,
    text,
    push: { event: `server_${a.state}`, title, body: lines[0], url: a.issueUrl || 'https://onmylead.com/admin' },
  };
}

/** Runs one check (null = passed, else what went wrong) and, if it fails, once more after `pauseMs`.
 *  Returns null when either try passed, else "name: problem" from the second try. */
export async function checkWithRetry(name: string, tryOnce: () => Promise<string | null>, pauseMs = 2_000): Promise<string | null> {
  if ((await tryOnce()) === null) return null;
  await new Promise((r) => setTimeout(r, pauseMs));
  const second = await tryOnce();
  return second === null ? null : `${name}: ${second} (tried twice)`;
}

/** Constant-time string compare for the monitor's token. */
export function sameToken(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

// ------------------------------------------------------------------ every-minute check (pg_cron)
// pg_cron calls server-alert with {"action":"check"} every minute (server_monitor_tick(), migration
// 20261209100000). Supabase's scheduler kept running during the 2026-12-09 freeze, unlike GitHub's
// schedule for this repo (hours late). State lives in server_monitor_state (one row), read and
// written over a direct database connection, so it works while the data API is frozen.

export interface MonitorState {
  failStreak: number; // checks in a row with something failing
  okStreak: number; // checks in a row with everything passing
  alerted: boolean; // a "down" alert went out and no "up" yet
  downSince: string | null; // ISO time of the first failing check of this outage
  lastRestart: string | null; // ISO time of the last automatic restart
}

export const EMPTY_STATE: MonitorState = { failStreak: 0, okStreak: 0, alerted: false, downSince: null, lastRestart: null };

/** Checks in a row before alerting (about 3 minutes), and before saying it's back. */
export const DOWN_AFTER = 3;
export const UP_AFTER = 2;
/** Minutes down before an automatic restart, and the least time between two restarts. */
export const RESTART_AFTER_MIN = 10;
export const RESTART_GAP_MIN = 60;

export type MonitorAction = 'alert_down' | 'alert_up' | 'restart';

/** Supabase-side checks a project restart can fix (not the website server). */
export const restartFixes = (failing: string[]) => failing.some((f) => f === 'Data API' || f === 'Sign-in');

export function nextMonitorState(prev: MonitorState, failing: string[], now: Date, autoRestart: boolean): { state: MonitorState; actions: MonitorAction[] } {
  const actions: MonitorAction[] = [];
  if (!failing.length) {
    const okStreak = prev.okStreak + 1;
    if (prev.alerted && okStreak >= UP_AFTER) {
      actions.push('alert_up');
      return { state: { ...EMPTY_STATE, lastRestart: prev.lastRestart }, actions };
    }
    return { state: { ...prev, okStreak, failStreak: prev.alerted ? prev.failStreak : 0, downSince: prev.alerted ? prev.downSince : null }, actions };
  }
  const state: MonitorState = { ...prev, okStreak: 0, failStreak: prev.failStreak + 1, downSince: prev.downSince ?? now.toISOString() };
  if (!state.alerted && state.failStreak >= DOWN_AFTER) {
    state.alerted = true;
    actions.push('alert_down');
  }
  const downMin = (now.getTime() - Date.parse(state.downSince!)) / 60_000;
  const sinceRestart = state.lastRestart ? (now.getTime() - Date.parse(state.lastRestart)) / 60_000 : Infinity;
  if (autoRestart && state.alerted && restartFixes(failing) && downMin >= RESTART_AFTER_MIN && sinceRestart >= RESTART_GAP_MIN) {
    state.lastRestart = now.toISOString();
    actions.push('restart');
  }
  return { state, actions };
}
