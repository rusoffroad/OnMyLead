import { describe, expect, it } from 'vitest';

import { autoShareAction, rideIsCurrent, worthChecking, type AutoShareInput } from '../auto-ride-share';

const NOW = Date.parse('2026-12-15T15:00:00Z');
const h = 3600_000;
const iso = (ms: number) => new Date(ms).toISOString();

const base: AutoShareInput = {
  ride: { rideId: 'a', live: true, meetAt: iso(NOW - 2 * h), startedAt: iso(NOW - h), expectedFinishAt: null },
  now: NOW,
  sendingRideId: null,
  activeShare: false,
  sentHere: false,
  endedShare: false,
  declined: false,
  triedThisLaunch: false,
};

describe('Share location as soon as riders join', () => {
  it('starts sharing on a live ride the rider joined', () => {
    expect(autoShareAction(base)).toBe('start');
  });

  it('shares nothing for a ride that has not started, or no ride', () => {
    expect(autoShareAction({ ...base, ride: { rideId: 'a', live: false } })).toBe('none');
    expect(autoShareAction({ ...base, ride: null })).toBe('none');
  });

  it('never starts again after the rider stopped, a timed share ran out, or said Not Now', () => {
    expect(autoShareAction({ ...base, endedShare: true })).toBe('none');
    expect(autoShareAction({ ...base, declined: true })).toBe('none');
  });

  it('resumes a share that is on when the phone is not sending', () => {
    expect(autoShareAction({ ...base, activeShare: true, sentHere: true })).toBe('resume');
    expect(autoShareAction({ ...base, activeShare: true, sentHere: true, endedShare: true })).toBe('resume');
  });

  it('never resumes a share started on another device signed in to the same account', () => {
    expect(autoShareAction({ ...base, activeShare: true })).toBe('none');
    expect(autoShareAction({ ...base, activeShare: true, endedShare: true })).toBe('none');
  });

  it('leaves a phone already sending (this ride or another) alone', () => {
    expect(autoShareAction({ ...base, sendingRideId: 'a' })).toBe('none');
    expect(autoShareAction({ ...base, sendingRideId: 'b' })).toBe('none');
  });

  it('tries once per launch so a declined location prompt never loops', () => {
    expect(autoShareAction({ ...base, triedThisLaunch: true })).toBe('none');
  });

  it('asks the server only when it could matter', () => {
    expect(worthChecking(base.ride, null, false)).toBe(true);
    expect(worthChecking({ rideId: 'a', live: false }, null, false)).toBe(false);
    expect(worthChecking(base.ride, 'b', false)).toBe(false);
    expect(worthChecking(base.ride, null, true)).toBe(false);
    expect(worthChecking(null, null, false)).toBe(false);
  });

  it('never starts on its own for a ride left live and forgotten (Group Ride asks instead)', () => {
    const old = { rideId: 'a', live: true, meetAt: iso(NOW - 80 * h), startedAt: iso(NOW - 78 * h), expectedFinishAt: null };
    expect(autoShareAction({ ...base, ride: old })).toBe('none');
    // A share already on from this device still picks back up.
    expect(autoShareAction({ ...base, ride: old, activeShare: true, sentHere: true })).toBe('resume');
  });

  it('counts a multi-day ride as current until a few hours after its planned finish', () => {
    const trip = { meetAt: iso(NOW - 50 * h), startedAt: iso(NOW - 48 * h), expectedFinishAt: iso(NOW + 20 * h) };
    expect(rideIsCurrent(trip, NOW)).toBe(true);
    expect(rideIsCurrent({ ...trip, expectedFinishAt: iso(NOW - 5 * h) }, NOW)).toBe(true);
    expect(rideIsCurrent({ ...trip, expectedFinishAt: iso(NOW - 7 * h) }, NOW)).toBe(false);
  });

  it('uses the meeting time when the start time is missing, and nothing when both are', () => {
    expect(rideIsCurrent({ meetAt: iso(NOW - 3 * h) }, NOW)).toBe(true);
    expect(rideIsCurrent({ meetAt: iso(NOW - 30 * h) }, NOW)).toBe(false);
    expect(rideIsCurrent({}, NOW)).toBe(false);
  });
});
