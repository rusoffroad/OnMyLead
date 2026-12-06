// Duplicate accounts (Admin > Users > Possible Duplicates). One rider can end up with two accounts
// when they sign in a second way that Supabase can't match to the first: Sign in with Apple with
// Hide My Email (an @privaterelay.appleid.com address), or a social sign-in while their email
// account wasn't confirmed yet. Pure helpers so the wording is tested.

const PROVIDER: Record<string, string> = { apple: 'Apple', google: 'Google', facebook: 'Facebook', email: 'Email' };

/** How an account signs in, in plain words: "Apple (Hide My Email)", "Email, Google". */
export function signInLabel(providers: readonly string[] | null | undefined, appleRelay = false): string {
  const list = [...new Set(providers ?? [])]
    .sort((a, b) => (a === 'email' ? -1 : b === 'email' ? 1 : a.localeCompare(b)))
    .map((p) => (p === 'apple' && appleRelay ? 'Apple (Hide My Email)' : PROVIDER[p] ?? p[0].toUpperCase() + p.slice(1)));
  return list.length ? list.join(', ') : 'Email';
}

/** True when an account was made moments ago (this sign-in created it). */
export function isBrandNewAccount(createdAt: string | null | undefined, now: Date = new Date(), withinMs = 2 * 60_000): boolean {
  if (!createdAt) return false;
  const t = Date.parse(createdAt);
  if (!Number.isFinite(t)) return false;
  const age = now.getTime() - t;
  return age >= -60_000 && age <= withinMs;
}
