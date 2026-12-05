/**
 * Recovering from a wedged connection (Hidden Falls ride, 2026-12-05). After iOS reported "The
 * network connection was lost", every request the app sent through React Native's fetch timed out,
 * with full service, until the app was closed. The phone was online the whole time.
 *
 * So after a few failures in a row with no answer at all (a timeout or a lost connection, never a
 * server error), requests switch to the other fetch the app ships (Expo's, which opens its own
 * connections). Each later run of failures switches back, and any answer resets the count.
 */
export const SWITCH_AFTER_FAILURES = 3;

const NO_ANSWER = /network request timed out|network connection was lost|network request failed|timed out|connection (was )?(lost|reset|abort)/i;

/** A failure where the server never answered (the only kind a fresh connection can help). */
export function isNoAnswer(message: string | null | undefined): boolean {
  return NO_ANSWER.test(message ?? '');
}

export type FetchRoute = { useAlternate: boolean; failures: number };

export const START_ROUTE: FetchRoute = { useAlternate: false, failures: 0 };

/** The route after a request: an answer resets the count; enough no-answers in a row switch fetch. */
export function nextRoute(route: FetchRoute, outcome: 'answer' | 'no-answer' | 'other-error'): FetchRoute {
  if (outcome === 'answer') return { ...route, failures: 0 };
  if (outcome === 'other-error') return route;
  const failures = route.failures + 1;
  if (failures >= SWITCH_AFTER_FAILURES) return { useAlternate: !route.useAlternate, failures: 0 };
  return { ...route, failures };
}
