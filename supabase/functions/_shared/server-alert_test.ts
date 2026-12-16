import { assert, assertEquals } from 'jsr:@std/assert@1';

import { checkWithRetry, parseServerAlert, sameToken, serverAlertMessage } from './server-alert.ts';

const at = new Date('2026-12-09T20:11:00Z');

Deno.test('parse: refuses unknown states and keeps only our issue links', () => {
  assertEquals(parseServerAlert({ state: 'boom' }), null);
  assertEquals(parseServerAlert(null), null);
  assertEquals(parseServerAlert({ state: 'down', issueUrl: 'https://evil.example/x' })?.issueUrl, '');
  assertEquals(parseServerAlert({ state: 'up', issueUrl: 'https://github.com/rusoffroad/OnMyLead/issues/448' })?.issueUrl,
    'https://github.com/rusoffroad/OnMyLead/issues/448');
});

Deno.test('down alert names what failed, the time in Central and the restart', () => {
  const m = serverAlertMessage({ state: 'down', failing: 'Data API', details: '- Data API: no answer in 15 s' }, at);
  assertEquals(m.subject, 'OnMyLead server down: Data API');
  assert(m.text.includes('2:11 PM CST'));
  assert(m.text.includes('restarts Supabase by itself'));
  assertEquals(m.push.event, 'server_down');
});

Deno.test('website-only down alert says the app keeps working and nothing restarts', () => {
  const m = serverAlertMessage({ state: 'down', failing: 'Website', details: '- Website: no answer in 12 s' }, at);
  assert(m.text.includes('app, rides and sign-in keep working'));
  assert(!m.text.includes('restarts Supabase by itself'));
  assert(!m.text.includes("Riders can't load rides"));
  const both = serverAlertMessage({ state: 'down', failing: 'Website, Data API' }, at);
  assert(both.text.includes('restarts Supabase by itself'));
});

Deno.test('up, restarted and test alerts', () => {
  assertEquals(serverAlertMessage({ state: 'up' }, at).subject, 'OnMyLead server back up');
  assertEquals(serverAlertMessage({ state: 'restarted' }, at).push.event, 'server_restarted');
  assert(serverAlertMessage({ state: 'test' }, at).text.includes('Nothing is wrong'));
});

Deno.test('token compare', () => {
  assert(sameToken('abc', 'abc'));
  assert(!sameToken('abc', 'abd'));
  assert(!sameToken('', ''));
});

import { EMPTY_STATE, nextMonitorState, type MonitorState } from './server-alert.ts';

const t = (min: number) => new Date(Date.parse('2026-12-09T20:00:00Z') + min * 60_000);
function run(seq: string[][], auto = true, start: MonitorState = EMPTY_STATE) {
  let s = start;
  const out: string[] = [];
  seq.forEach((failing, i) => {
    const r = nextMonitorState(s, failing, t(i), auto);
    s = r.state;
    out.push(r.actions.join('+') || '-');
  });
  return { s, out };
}

Deno.test('one or two failing minutes never alert', () => {
  assertEquals(run([['Data API'], ['Data API'], [], []]).out, ['-', '-', '-', '-']);
});

Deno.test('down after 3 minutes, back up after 2 good minutes, one alert each', () => {
  const down = Array(5).fill(['Data API']);
  assertEquals(run([...down, [], []]).out, ['-', '-', 'alert_down', '-', '-', '-', 'alert_up']);
});

Deno.test('restarts after 10 minutes down, then not again within the hour', () => {
  const { out } = run(Array(80).fill(['Data API']));
  assertEquals(out[2], 'alert_down');
  assertEquals(out.indexOf('restart'), 10);
  assertEquals(out.filter((a) => a === 'restart').length, 2); // minute 10 and minute 70
  assertEquals(out.lastIndexOf('restart'), 70);
});

Deno.test('no restart for a website-only outage or when switched off', () => {
  assert(!run(Array(20).fill(['Website'])).out.includes('restart'));
  assert(!run(Array(20).fill(['Data API']), false).out.includes('restart'));
});

Deno.test('a good minute in the middle of an outage does not send back up', () => {
  const { out } = run([['Data API'], ['Data API'], ['Data API'], [], ['Data API'], [], []]);
  assertEquals(out, ['-', '-', 'alert_down', '-', '-', '-', 'alert_up']);
});

Deno.test('a check that fails once and then passes is not a failure', async () => {
  let n = 0;
  assertEquals(await checkWithRetry('Website', async () => (n++ === 0 ? 'no answer in 12 s' : null), 0), null);
  assertEquals(n, 2);
  let m = 0;
  assertEquals(await checkWithRetry('Website', async () => { m++; return null; }, 0), null);
  assertEquals(m, 1);
  assertEquals(await checkWithRetry('Website', async () => '502', 0), 'Website: 502 (tried twice)');
});
