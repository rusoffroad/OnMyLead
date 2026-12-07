/**
 * Keeps riders signed in through bad signal.
 *
 * supabase-js signs the rider out when a token refresh fails with anything it doesn't count as a
 * network problem and the access token has already run out (it only counts a thrown fetch and
 * 5xx answers as network problems). On a trail that happens for reasons that say nothing about
 * the account: a carrier or Wi-Fi login page answering 403/407/408 with HTML, a rate limit (429)
 * when many riders share one cell tower's address, a proxy cutting the request off. Each of those
 * used to drop the rider back to the sign-in screen.
 *
 * Only the server saying the session itself is gone may sign a rider out. Every other failed
 * refresh is treated as "no answer", so supabase-js keeps the session and tries again.
 */

/** Auth error codes that mean the session can never be refreshed again. */
export const SIGNED_OUT_CODES: ReadonlySet<string> = new Set([
  'refresh_token_not_found',
  'refresh_token_already_used',
  'session_not_found',
  'session_expired',
  'user_not_found',
  'user_banned',
]);

/** A token refresh request (POST /auth/v1/token?grant_type=refresh_token). */
export function isRefreshRequest(url: string): boolean {
  return /\/auth\/v1\/token\?(?:[^#]*&)?grant_type=refresh_token(?:&|$)/.test(url);
}

/**
 * True when a failed refresh's answer really means the rider is signed out: a 4xx JSON answer from
 * Supabase Auth with one of SIGNED_OUT_CODES, or an older-style "Invalid Refresh Token" message.
 */
export function refreshFailureIsFinal(status: number, body: string): boolean {
  if (status < 400 || status >= 500) return false;
  let data: unknown;
  try {
    data = JSON.parse(body);
  } catch {
    return false; // HTML or empty: a login page or proxy, not Supabase Auth.
  }
  if (!data || typeof data !== 'object') return false;
  const d = data as Record<string, unknown>;
  const code = typeof d.code === 'string' ? d.code : typeof d.error_code === 'string' ? d.error_code : null;
  if (code) return SIGNED_OUT_CODES.has(code);
  const message = [d.msg, d.message, d.error_description].find((m) => typeof m === 'string') as string | undefined;
  return status === 400 && !!message && /invalid refresh token/i.test(message);
}

/** Thrown for a failed refresh that doesn't end the session; supabase-js retries it later. */
export class RefreshNoAnswerError extends Error {
  constructor(status: number) {
    super(`Sign-in refresh got no clear answer (${status}), staying signed in`);
    this.name = 'RefreshNoAnswerError';
  }
}

/**
 * Passes every answer through except a failed token refresh: that comes back (rebuilt, since its
 * body was read) only when refreshFailureIsFinal says the session is gone, and is otherwise thrown
 * as RefreshNoAnswerError, which supabase-js counts as a network problem and keeps the session.
 */
export async function guardRefreshAnswer(url: string, res: Response): Promise<Response> {
  if (res.ok || !isRefreshRequest(url)) return res;
  let body = '';
  try {
    body = await res.text();
  } catch {
    // An answer we can't read is no answer.
  }
  if (!refreshFailureIsFinal(res.status, body)) throw new RefreshNoAnswerError(res.status);
  // supabase-js reads the API version header to know how the error is spelled.
  const headers = new Headers({ 'content-type': 'application/json' });
  const version = res.headers?.get?.('x-supabase-api-version');
  if (version) headers.set('x-supabase-api-version', version);
  return new Response(body, { status: res.status, statusText: res.statusText, headers });
}
