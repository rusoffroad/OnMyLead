import { describe, expect, it } from 'vitest';

import { actionLabel } from '../admin-format';
import { isBrandNewAccount, signInLabel } from '../duplicate-accounts';

describe('signInLabel', () => {
  it('names each sign-in way, email first', () => {
    expect(signInLabel(['google', 'email'])).toBe('Email, Google');
    expect(signInLabel(['facebook'])).toBe('Facebook');
  });
  it('calls out Hide My Email on Apple accounts', () => {
    expect(signInLabel(['apple'], true)).toBe('Apple (Hide My Email)');
    expect(signInLabel(['apple'], false)).toBe('Apple');
  });
  it('falls back to Email when nothing is listed', () => {
    expect(signInLabel([])).toBe('Email');
    expect(signInLabel(null)).toBe('Email');
  });
});

describe('isBrandNewAccount', () => {
  const now = new Date('2026-12-06T22:00:00Z');
  it('is true for an account made in the last two minutes', () => {
    expect(isBrandNewAccount('2026-12-06T21:59:30Z', now)).toBe(true);
    expect(isBrandNewAccount('2026-12-06T22:00:20Z', now)).toBe(true); // a little clock skew
  });
  it('is false for an older account or a bad date', () => {
    expect(isBrandNewAccount('2026-12-06T21:50:00Z', now)).toBe(false);
    expect(isBrandNewAccount('2026-11-01T00:00:00Z', now)).toBe(false);
    expect(isBrandNewAccount(null, now)).toBe(false);
    expect(isBrandNewAccount('soon', now)).toBe(false);
  });
});

describe('audit label', () => {
  it('names the merge', () => expect(actionLabel('account.merge')).toBe('Merged a Duplicate Account'));
});
