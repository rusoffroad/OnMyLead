/**
 * Supabase answers must always come from the server, never from the phone's HTTP cache.
 *
 * React Native's fetch on Android keeps a disk cache of answers (OkHttp). Supabase's data API
 * sends no caching headers, so a repeated GET of the exact same address can be answered from that
 * cache with an old copy: Home and the Your Ride bar always ask for the same "my rides" address,
 * and kept showing the list from hours earlier (new and live rides missing; found testing 5.1.1,
 * 2026-12-19). A request that carries `Cache-Control: no-cache, no-store` skips the cache both
 * ways: no old answer is read and the new one isn't kept.
 *
 * Phones only. On the website the browser's own fetch handles this correctly, and an extra
 * request header there would need the server's cross-origin permission. The `cache: 'no-store'`
 * fetch option is NOT used: React Native's fetch turns it into a `_=<time>` query parameter, which
 * the data API would read as a filter on a column named `_` and refuse.
 */
export const FRESH_ANSWER_HEADER = 'no-cache, no-store';

/** The Cache-Control value a request must carry, or null when it should be left as it is. */
export function freshAnswerHeader(url: string, method: string, platform: string): string | null {
  if (platform === 'web') return null;
  const m = method.toUpperCase();
  if (m !== 'GET' && m !== 'HEAD') return null;
  return /\/(auth|rest)\/v1\//.test(url) ? FRESH_ANSWER_HEADER : null;
}
