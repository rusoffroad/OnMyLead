import { describe, expect, it } from 'vitest';

import { inviteCandidates, inviteKicker, matchesSearch, moreInvitesLine, rideInvites, ridersInvitedLine, sendInvitesLabel } from '../ride-invites';

const NOW = Date.parse('2026-12-10T15:00:00Z');
const ride = (id: string, status: string, meet: string, extra: object = {}) => ({
  id, invite_code: `CODE-${id}`, name: `Ride ${id}`, meet_at: meet, status, organizer_id: 'org', ...extra,
});

describe('which invitations the banner shows', () => {
  const rows = [
    { ride_id: 'a', status: 'invited', invited_by: 'chris', rides: ride('a', 'scheduled', '2026-12-12T15:00:00Z') },
    { ride_id: 'b', status: 'invited', rides: ride('b', 'scheduled', '2026-12-11T15:00:00Z') },
    { ride_id: 'c', status: 'invited', rides: ride('c', 'live', '2026-12-10T13:00:00Z') },
    { ride_id: 'd', status: 'joined', rides: ride('d', 'scheduled', '2026-12-10T16:00:00Z') },
    { ride_id: 'e', status: 'invited', rides: ride('e', 'ended', '2026-12-09T15:00:00Z') },
    { ride_id: 'f', status: 'invited', rides: ride('f', 'cancelled', '2026-12-12T15:00:00Z') },
    { ride_id: 'g', status: 'invited', rides: ride('g', 'scheduled', '2026-12-09T15:00:00Z') },
    { ride_id: 'h', status: 'invited', rides: null },
  ];

  it('keeps open invitations only, live first, then soonest', () => {
    expect(rideInvites(rows, NOW).map((i) => i.rideId)).toEqual(['c', 'b', 'a']);
  });

  it('says who sent it, falling back to the organizer, and opens the ride page', () => {
    const [c, , a] = rideInvites(rows, NOW);
    expect(a.fromId).toBe('chris');
    expect(c.fromId).toBe('org');
    expect(c.live).toBe(true);
    expect(a.href).toBe('/r/CODE-a');
  });

  it('is empty with nothing loaded', () => {
    expect(rideInvites(null, NOW)).toEqual([]);
  });
});

describe('banner words', () => {
  it('names the sender when known', () => {
    expect(inviteKicker('Chris')).toBe('You’re Invited by Chris');
    expect(inviteKicker('  ')).toBe('You’re Invited');
    expect(inviteKicker(null)).toBe('You’re Invited');
  });
  it('counts the rest', () => {
    expect(moreInvitesLine(1)).toBeNull();
    expect(moreInvitesLine(2)).toBe('+1 More Invite');
    expect(moreInvitesLine(4)).toBe('+3 More Invites');
  });
  it('labels the send button and the result', () => {
    expect(sendInvitesLabel(0)).toBe('Send Invite');
    expect(sendInvitesLabel(1)).toBe('Send Invite');
    expect(sendInvitesLabel(3)).toBe('Send 3 Invites');
    expect(ridersInvitedLine(0)).toMatch(/already invited/);
    expect(ridersInvitedLine(1)).toMatch(/^Invited 1 rider\./);
    expect(ridersInvitedLine(2)).toMatch(/^Invited 2 riders\./);
  });
});

describe('who Invite Riders You Know offers', () => {
  it('lists friends first, then riders you rode with, each once, minus the ride and you', () => {
    const list = inviteCandidates(
      [{ id: 'f1', name: 'Finn' }, { id: 'on', name: 'Already' }],
      [{ id: 'f1', name: 'Finn', ridesTogether: 3 }, { id: 'm1', name: 'Mo', ridesTogether: 1 }, { id: 'me', name: 'Me', ridesTogether: 9 }],
      new Set(['on']),
      'me',
    );
    expect(list).toEqual([
      { id: 'f1', name: 'Finn', note: 'Friend', named: true },
      { id: 'm1', name: 'Mo', note: '1 Ride Together', named: true },
    ]);
  });

  it('puts riders with no ride name last, so the list never opens on "Rider"', () => {
    const list = inviteCandidates(
      [{ id: 'u1', name: 'Rider' }, { id: 'u2', name: '' }, { id: 'f1', name: 'Finn' }],
      [{ id: 'm1', name: 'Mo', ridesTogether: 2 }],
      new Set(),
      'me',
    );
    expect(list.map((c) => c.id)).toEqual(['f1', 'm1', 'u1', 'u2']);
    expect(list[3]).toMatchObject({ name: 'Rider', named: false });
  });

  it('searches names ignoring case and accents', () => {
    expect(matchesSearch('José Ramírez', 'jose')).toBe(true);
    expect(matchesSearch('Dusty', 'DUS')).toBe(true);
    expect(matchesSearch('Dusty', 'mia')).toBe(false);
    expect(matchesSearch('Dusty', '  ')).toBe(true);
  });
});
