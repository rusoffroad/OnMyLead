import { assert, assertEquals } from 'jsr:@std/assert@1';

import { parseServerAlert, sameToken, serverAlertMessage } from './server-alert.ts';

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
