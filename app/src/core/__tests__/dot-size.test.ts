import { describe, expect, it } from 'vitest';

import { DOT_D, DOT_SIZES, dotScale, parseDotSize, RIDER_LINE_DOT, RIDER_LINE_TRACK_H, RIDER_MAP_DOT } from '../dot-size';

describe('dot size', () => {
  it('defaults to Medium for anything unknown', () => {
    expect(parseDotSize(null)).toBe('medium');
    expect(parseDotSize('huge')).toBe('medium');
    expect(parseDotSize('small')).toBe('small');
    expect(parseDotSize('large')).toBe('large');
  });
  it('grows from Small to Large, Medium is 1.5x the 2.0 dot', () => {
    expect(DOT_SIZES.map((s) => DOT_D[s])).toEqual([...DOT_SIZES.map((s) => DOT_D[s])].sort((a, b) => a - b));
    expect(DOT_D.medium).toBe(33);
    expect(dotScale('medium')).toBe(1);
    expect(dotScale('large')).toBeGreaterThan(1);
    expect(dotScale('small')).toBeLessThan(1);
  });
});

describe('rider dot sizes (2026-12-06: bigger on the map and the leader line)', () => {
  it('draws other riders on the map about as big as your own Medium dot, leader biggest', () => {
    expect(RIDER_MAP_DOT.rider).toBeGreaterThanOrEqual(30);
    expect(Math.abs(RIDER_MAP_DOT.rider - DOT_D.medium)).toBeLessThanOrEqual(3);
    expect(RIDER_MAP_DOT.leader).toBeGreaterThan(RIDER_MAP_DOT.sweep);
    expect(RIDER_MAP_DOT.sweep).toBeGreaterThan(RIDER_MAP_DOT.rider);
  });

  it('keeps every leader line dot inside the track, you biggest, and readable after shrinking', () => {
    const all = Object.values(RIDER_LINE_DOT);
    expect(Math.max(...all)).toBe(RIDER_LINE_DOT.me);
    expect(RIDER_LINE_TRACK_H).toBeGreaterThanOrEqual(Math.max(...all));
    // Big groups shrink dots to 60%; the initial still shows from 18 pt.
    expect(Math.min(...all) * 0.6).toBeGreaterThanOrEqual(18);
  });
});
