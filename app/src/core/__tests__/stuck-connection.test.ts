import { describe, expect, it } from 'vitest';

import { isNoAnswer, nextRoute, START_ROUTE, SWITCH_AFTER_FAILURES } from '../stuck-connection';

describe('stuck connection', () => {
  it('counts only failures where the server never answered', () => {
    expect(isNoAnswer('Network request timed out')).toBe(true);
    expect(isNoAnswer('The network connection was lost.')).toBe(true);
    expect(isNoAnswer('Network request failed')).toBe(true);
    expect(isNoAnswer('JWT expired')).toBe(false);
    expect(isNoAnswer(null)).toBe(false);
  });

  it('switches fetch after enough no-answers in a row, and back after the next run', () => {
    let r = START_ROUTE;
    for (let i = 0; i < SWITCH_AFTER_FAILURES - 1; i++) r = nextRoute(r, 'no-answer');
    expect(r.useAlternate).toBe(false);
    r = nextRoute(r, 'no-answer');
    expect(r).toEqual({ useAlternate: true, failures: 0 });
    for (let i = 0; i < SWITCH_AFTER_FAILURES; i++) r = nextRoute(r, 'no-answer');
    expect(r.useAlternate).toBe(false);
  });

  it('an answer resets the count; other errors leave it alone', () => {
    let r = nextRoute(nextRoute(START_ROUTE, 'no-answer'), 'no-answer');
    r = nextRoute(r, 'other-error');
    expect(r.failures).toBe(2);
    r = nextRoute(r, 'answer');
    expect(r).toEqual({ useAlternate: false, failures: 0 });
  });
});
