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
      'Riders can\'t load rides or sign in, and the Admin Dashboard says "Network request timed out".',
      'If the data service is still down on the next check (5 to 15 minutes), the monitor restarts Supabase by itself.',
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

/** Constant-time string compare for the monitor's token. */
export function sameToken(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
