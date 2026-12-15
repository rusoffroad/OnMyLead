import { describe, expect, it } from 'vitest';

import { currentRide, currentRideAction, currentRideLine, SOON_AFTER_MS, SOON_BEFORE_MS, type MineLike } from '../current-ride';

const NOW = Date.parse('2026-12-05T18:00:00Z');
const at = (msFromNow: number) => new Date(NOW + msFromNow).toISOString();
const row = (id: string, rideStatus: string, meetIn: number, status = 'joined'): MineLike => ({
  ride_id: id,
  status,
  rides: { id, invite_code: `C${id}`, name: `Ride ${id}`, meet_at: at(meetIn), status: rideStatus },
});

describe('Back to Your Ride bar', () => {
  it('shows nothing without a ride you are on', () => {
    expect(currentRide([], NOW)).toBeNull();
    expect(currentRide(null, NOW)).toBeNull();
    expect(currentRide([row('a', 'ended', -3600_000), row('b', 'cancelled', 0)], NOW)).toBeNull();
  });

  it('a live ride you joined opens Ride Mode, even one that met days ago (multi-day rides)', () => {
    const c = currentRide([row('a', 'live', -30 * 3600_000)], NOW)!;
    expect(c).toMatchObject({ rideId: 'a', live: true, href: '/ride/a/live', meetsInMin: null });
    expect(currentRideLine(c)).toBe('Live Now');
    expect(currentRideAction(c)).toBe('Group Ride');
  });

  it('a live ride beats a ride meeting soon; with two live, the newer one', () => {
    const c = currentRide([row('soon', 'scheduled', 10 * 60_000), row('old', 'live', -48 * 3600_000), row('new', 'live', -3600_000)], NOW)!;
    expect(c.rideId).toBe('new');
  });

  it('requests, waitlists and invitations do not count', () => {
    expect(currentRide([row('a', 'live', 0, 'pending'), row('b', 'live', 0, 'waitlisted'), row('c', 'live', 0, 'invited')], NOW)).toBeNull();
  });

  it('a ride that has not started shows from 2 h before to 12 h after the meeting time and opens the ride page', () => {
    expect(currentRide([row('a', 'scheduled', SOON_BEFORE_MS + 60_000)], NOW)).toBeNull();
    expect(currentRide([row('a', 'scheduled', -SOON_AFTER_MS - 60_000)], NOW)).toBeNull();
    const c = currentRide([row('a', 'scheduled', 25 * 60_000)], NOW)!;
    expect(c).toMatchObject({ live: false, href: '/r/Ca', meetsInMin: 25 });
    expect(currentRideLine(c)).toBe('Meets in 25 Min');
    expect(currentRideAction(c)).toBe('Open Ride');
  });

  it('picks the scheduled ride closest to now', () => {
    expect(currentRide([row('far', 'scheduled', 90 * 60_000), row('near', 'scheduled', -20 * 60_000)], NOW)!.rideId).toBe('near');
  });

  it('says how long until the meeting', () => {
    const line = (min: number) => currentRideLine({ rideId: 'a', code: 'A', name: 'A', live: false, href: '', meetsInMin: min, meetAt: '', startedAt: null, expectedFinishAt: null });
    expect(line(0)).toBe('Meeting Now');
    expect(line(-40)).toBe('Meeting Now');
    expect(line(60)).toBe('Meets in 1 h');
    expect(line(95)).toBe('Meets in 1 h 35 Min');
  });
});
