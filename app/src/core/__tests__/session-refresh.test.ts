import { createClient } from '@supabase/supabase-js';
import { describe, expect, it, vi } from 'vitest';

import { guardRefreshAnswer, isRefreshRequest, refreshFailureIsFinal } from '../session-refresh';

const base = 'https://abc.supabase.co';
const json = (o: unknown) => JSON.stringify(o);

describe('isRefreshRequest', () => {
  it('spots token refreshes only', () => {
    expect(isRefreshRequest(`${base}/auth/v1/token?grant_type=refresh_token`)).toBe(true);
    expect(isRefreshRequest(`${base}/auth/v1/token?foo=1&grant_type=refresh_token`)).toBe(true);
    expect(isRefreshRequest(`${base}/auth/v1/token?grant_type=password`)).toBe(false);
    expect(isRefreshRequest(`${base}/auth/v1/token?grant_type=pkce`)).toBe(false);
    expect(isRefreshRequest(`${base}/auth/v1/user`)).toBe(false);
    expect(isRefreshRequest(`${base}/rest/v1/rides?grant_type=refresh_token`)).toBe(false);
  });
});

describe('refreshFailureIsFinal', () => {
  it('signs out when Supabase says the session is gone', () => {
    expect(refreshFailureIsFinal(400, json({ code: 'refresh_token_not_found', msg: 'Invalid Refresh Token: Refresh Token Not Found' }))).toBe(true);
    expect(refreshFailureIsFinal(400, json({ code: 'refresh_token_already_used' }))).toBe(true);
    expect(refreshFailureIsFinal(403, json({ code: 'session_not_found' }))).toBe(true);
    expect(refreshFailureIsFinal(400, json({ error_code: 'session_expired' }))).toBe(true);
    // Without the API version header Supabase sends a number in code and the name in error_code.
    expect(refreshFailureIsFinal(400, json({ code: 400, error_code: 'refresh_token_not_found', msg: 'Invalid Refresh Token' }))).toBe(true);
    expect(refreshFailureIsFinal(429, json({ code: 429, error_code: 'over_request_rate_limit' }))).toBe(false);
    expect(refreshFailureIsFinal(404, json({ code: 'user_not_found' }))).toBe(true);
    expect(refreshFailureIsFinal(400, json({ code: 'user_banned' }))).toBe(true);
    // Older answers with no code.
    expect(refreshFailureIsFinal(400, json({ error: 'invalid_grant', error_description: 'Invalid Refresh Token: Already Used' }))).toBe(true);
  });

  it('keeps the rider signed in on bad-signal answers', () => {
    // Carrier / Wi-Fi login pages and proxies answer with HTML.
    expect(refreshFailureIsFinal(403, '<html>Sign in to Wi-Fi</html>')).toBe(false);
    expect(refreshFailureIsFinal(407, '<html>Proxy Authentication Required</html>')).toBe(false);
    expect(refreshFailureIsFinal(408, '')).toBe(false);
    // Rate limits when many riders share one address.
    expect(refreshFailureIsFinal(429, json({ code: 'over_request_rate_limit', message: 'Request rate limit reached' }))).toBe(false);
    expect(refreshFailureIsFinal(429, json({ message: 'API rate limit exceeded' }))).toBe(false);
    // Anything else Supabase doesn't name as a dead session.
    expect(refreshFailureIsFinal(400, json({ code: 'validation_failed' }))).toBe(false);
    expect(refreshFailureIsFinal(401, json({ message: 'Invalid API key' }))).toBe(false);
    expect(refreshFailureIsFinal(400, 'null')).toBe(false);
  });

  it('leaves server errors and successes to supabase-js', () => {
    expect(refreshFailureIsFinal(500, json({ code: 'refresh_token_not_found' }))).toBe(false);
    expect(refreshFailureIsFinal(503, '')).toBe(false);
    expect(refreshFailureIsFinal(200, json({ access_token: 'x' }))).toBe(false);
  });
});

/**
 * The real supabase-js client, with a saved session whose access token has run out, refreshing
 * through guardRefreshAnswer like the app's loggedFetch does.
 */
describe('a refresh on bad signal with the real supabase-js client', () => {
  const storageKey = 'sb-test-auth-token';
  const expired = () => ({
    access_token: 'old-access',
    refresh_token: 'old-refresh',
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) - 600,
    user: { id: '00000000-0000-0000-0000-000000000001', aud: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' },
  });

  async function refreshWith(answer: () => Response) {
    const store = new Map<string, string>([[storageKey, JSON.stringify(expired())]]);
    const storage = {
      getItem: async (k: string) => store.get(k) ?? null,
      setItem: async (k: string, v: string) => void store.set(k, v),
      removeItem: async (k: string) => void store.delete(k),
    };
    const events: string[] = [];
    const fetcher = (async (input: RequestInfo | URL) => {
      const url = String(input);
      return guardRefreshAnswer(url, answer());
    }) as typeof fetch;
    const client = createClient('https://abc.supabase.co', 'anon', {
      auth: { storage, storageKey, autoRefreshToken: false, persistSession: true, detectSessionInUrl: false },
      global: { fetch: fetcher },
    });
    client.auth.onAuthStateChange((e) => events.push(e));
    // supabase-js backs off and retries a refresh with no answer for up to 30 s: run that clock fast.
    vi.useFakeTimers();
    try {
      let done = false;
      const pending = client.auth.getSession().finally(() => (done = true));
      for (let i = 0; i < 200 && !done; i++) await vi.advanceTimersByTimeAsync(1000);
      await pending;
    } finally {
      vi.useRealTimers();
    }
    return { kept: store.has(storageKey), signedOut: events.includes('SIGNED_OUT') };
  }

  const vers = { 'x-supabase-api-version': '2024-01-01', 'content-type': 'application/json' };

  it('stays signed in behind a Wi-Fi login page', async () => {
    const r = await refreshWith(() => new Response('<html>Sign in to Wi-Fi</html>', { status: 403, headers: { 'content-type': 'text/html' } }));
    expect(r).toEqual({ kept: true, signedOut: false });
  });

  it('stays signed in on a rate limit', async () => {
    const r = await refreshWith(() => new Response(JSON.stringify({ code: 'over_request_rate_limit', message: 'Request rate limit reached' }), { status: 429, headers: vers }));
    expect(r).toEqual({ kept: true, signedOut: false });
  });

  it('stays signed in on a proxy timeout', async () => {
    const r = await refreshWith(() => new Response('', { status: 408 }));
    expect(r).toEqual({ kept: true, signedOut: false });
  });

  it('signs out when Supabase says the session is gone', async () => {
    const r = await refreshWith(() => new Response(JSON.stringify({ code: 'refresh_token_not_found', message: 'Invalid Refresh Token: Refresh Token Not Found' }), { status: 400, headers: vers }));
    expect(r).toEqual({ kept: false, signedOut: true });
  });
});
