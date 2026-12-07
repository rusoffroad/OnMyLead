import { describe, expect, it } from 'vitest';

import {
  DEFAULT_UNTIL, friendsAvailableLabel, isAvailable, myStatusLine, parseAvailableRiders, parseMine, pickedProblem,
  UNTIL_CHOICES, untilFor, untilLabel, availabilityNotSwitchedOn, rowCounts,
} from '../availability';

// Wednesday 2026-12-09, 10:00 AM local time.
const now = new Date(2026, 11, 9, 10, 0);

describe('Riding Availability', () => {
  it('offers Tonight, Tomorrow, the Weekend, a picked time and Always On', () => {
    expect(UNTIL_CHOICES.map((c) => c.value)).toEqual(['tonight', 'tomorrow', 'weekend', 'pick', 'always']);
    expect(DEFAULT_UNTIL).toBe('weekend');
  });

  it('works out when each choice turns off', () => {
    expect(untilFor('always', now)).toBeNull();
    expect(untilFor('tonight', now)).toEqual(new Date(2026, 11, 9, 23, 59));
    expect(untilFor('tomorrow', now)).toEqual(new Date(2026, 11, 10, 23, 59));
    expect(untilFor('weekend', now)).toEqual(new Date(2026, 11, 13, 23, 59));
    // On a Sunday the weekend ends tonight.
    expect(untilFor('weekend', new Date(2026, 11, 13, 9))).toEqual(new Date(2026, 11, 13, 23, 59));
    const picked = new Date(2026, 11, 20, 18, 0);
    expect(untilFor('pick', now, picked)).toBe(picked);
  });

  it('checks a picked time', () => {
    expect(pickedProblem(null, now)).toMatch(/Pick a day/);
    expect(pickedProblem(new Date(2026, 11, 9, 9), now)).toMatch(/later than now/);
    expect(pickedProblem(new Date(2028, 0, 1), now)).toMatch(/within a year/);
    expect(pickedProblem(new Date(2026, 11, 12, 18), now)).toBeNull();
  });

  it('is on while Always On or before its end', () => {
    expect(isAvailable(null, now.getTime())).toBe(false);
    expect(isAvailable({ until: null, setAt: now.toISOString() }, now.getTime())).toBe(true);
    expect(isAvailable({ until: new Date(2026, 11, 9, 11).toISOString(), setAt: '' }, now.getTime())).toBe(true);
    expect(isAvailable({ until: new Date(2026, 11, 9, 9).toISOString(), setAt: '' }, now.getTime())).toBe(false);
  });

  it('says how long it stays on', () => {
    const at = (d: Date) => untilLabel(d.toISOString(), now.getTime());
    expect(untilLabel(null, now.getTime())).toBe('Always On');
    expect(at(new Date(2026, 11, 9, 23, 59))).toBe('Until Tonight');
    expect(at(new Date(2026, 11, 9, 18, 0))).toBe('Until 6 PM');
    expect(at(new Date(2026, 11, 13, 23, 59))).toBe('Through Sun');
    expect(at(new Date(2026, 11, 12, 18, 30))).toBe('Until Sat 6:30 PM');
    expect(at(new Date(2026, 11, 24, 23, 59))).toBe('Through Dec 24');
    expect(at(new Date(2026, 11, 9, 9))).toBe('Ended');
    expect(myStatusLine(null, now.getTime())).toMatch(/free to ride/);
    expect(myStatusLine({ until: null, setAt: '' }, now.getTime())).toBe('Always On');
  });

  it('reads the database rows', () => {
    expect(parseMine(null)).toBeNull();
    expect(parseMine({ available_until: null, set_at: '2026-12-09T10:00:00Z' })).toEqual({ until: null, setAt: '2026-12-09T10:00:00Z' });
    const rows = parseAvailableRiders([
      { user_id: 'a', display_name: ' Ann ', photo_url: null, available_until: null, set_at: '2026-12-08T10:00:00Z' },
      { user_id: 'b', display_name: '', photo_url: 'x', available_until: new Date(2026, 11, 9, 9).toISOString(), set_at: '2026-12-09T10:00:00Z' },
      { user_id: 'c', display_name: 'Cy', available_until: new Date(2026, 11, 10).toISOString(), set_at: '2026-12-09T11:00:00Z' },
      { junk: true },
    ], now.getTime());
    expect(rows.map((r) => r.name)).toEqual(['Cy', 'Ann']);
    expect(parseAvailableRiders('nope')).toEqual([]);
  });

  it('shows friends riding now and friends available on the row', () => {
    expect(rowCounts(0, 0)).toEqual([]);
    expect(rowCounts(3, 0).map((c) => c.text)).toEqual(['3 Friends Available']);
    expect(rowCounts(0, 1).map((c) => c.text)).toEqual(['1 Friend Riding Now']);
    expect(rowCounts(0, 2).map((c) => c.text)).toEqual(['2 Friends Riding Now']);
    expect(rowCounts(3, 2)).toEqual([{ tone: 'out', text: '2 Riding Now' }, { tone: 'available', text: '3 Available' }]);
  });

  it('counts friends and spots a database without it', () => {
    expect(friendsAvailableLabel(0)).toBeNull();
    expect(friendsAvailableLabel(1)).toBe('1 Friend Available');
    expect(friendsAvailableLabel(3)).toBe('3 Friends Available');
    expect(availabilityNotSwitchedOn('Could not find the function public.available_riders', 'PGRST202')).toBe(true);
    expect(availabilityNotSwitchedOn('permission denied')).toBe(false);
  });
});
