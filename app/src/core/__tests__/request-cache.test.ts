import { describe, expect, it } from 'vitest';

import { FRESH_ANSWER_HEADER, freshAnswerHeader } from '../request-cache';

const REST = 'https://x.supabase.co/rest/v1/ride_members?select=*,rides(*)&user_id=eq.1';
const AUTH = 'https://x.supabase.co/auth/v1/user';

describe('freshAnswerHeader', () => {
  it('makes phones ask the server for every data and sign-in read', () => {
    for (const platform of ['android', 'ios']) {
      expect(freshAnswerHeader(REST, 'GET', platform)).toBe(FRESH_ANSWER_HEADER);
      expect(freshAnswerHeader(AUTH, 'get', platform)).toBe(FRESH_ANSWER_HEADER);
      expect(freshAnswerHeader(REST, 'HEAD', platform)).toBe(FRESH_ANSWER_HEADER);
    }
  });

  it('skips reading an old answer and keeping the new one', () => {
    expect(FRESH_ANSWER_HEADER).toContain('no-cache');
    expect(FRESH_ANSWER_HEADER).toContain('no-store');
  });

  it('leaves the website alone (the browser needs no extra header, and it would need CORS)', () => {
    expect(freshAnswerHeader(REST, 'GET', 'web')).toBeNull();
  });

  it('leaves writes, uploads and functions as they are', () => {
    expect(freshAnswerHeader(REST, 'POST', 'android')).toBeNull();
    expect(freshAnswerHeader(REST, 'PATCH', 'ios')).toBeNull();
    expect(freshAnswerHeader('https://x.supabase.co/storage/v1/object/public/a.jpg', 'GET', 'android')).toBeNull();
    expect(freshAnswerHeader('https://x.supabase.co/functions/v1/weather', 'GET', 'android')).toBeNull();
  });
});
