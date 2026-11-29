import { describe, expect, it } from 'vitest';

import { tapData, tapTarget } from '../push-tap';

const status = { type: 'status', rideId: 'ride-1', inviteCode: 'ABC123', status: 'help' };
const chat = { type: 'message', rideId: 'ride-1', inviteCode: 'ABC123', messageId: 'm1' };

describe('push tap data', () => {
  it('reads the object as iPhone and Android in Expo format deliver it', () => {
    expect(tapData(status)).toEqual(status);
  });

  it('reads raw Android FCM data with the object as a JSON string', () => {
    const raw = { title: 'Need Help', message: 'Sam needs help', body: JSON.stringify(status), channelId: 'ride-alerts' };
    expect(tapData(raw)).toEqual(status);
    expect(tapData({ dataString: JSON.stringify(chat) })).toEqual(chat);
    expect(tapData(JSON.stringify(chat))).toEqual(chat);
  });

  it('ignores junk', () => {
    expect(tapData(undefined)).toBeUndefined();
    expect(tapData(null)).toBeUndefined();
    expect(tapData([1])).toBeUndefined();
    expect(tapData({ body: 'not json' })).toEqual({ body: 'not json' });
    expect(tapTarget(tapData({ body: '{broken' }))).toBeNull();
  });
});

describe('push tap target', () => {
  it('opens Ride Mode for status taps, quick replies, cancellations and a ride going live', () => {
    expect(tapTarget(status)).toBe('/ride/ride-1/live');
    expect(tapTarget({ type: 'cancelled', rideId: 'ride-1', itemId: 'i1' })).toBe('/ride/ride-1/live');
    expect(tapTarget({ ...chat, itemId: 'i1' })).toBe('/ride/ride-1/live');
    expect(tapTarget({ type: 'ride', change: 'live', rideId: 'ride-1', inviteCode: 'ABC123' })).toBe('/ride/ride-1/live');
  });

  it('opens the ride chat for a chat message and the ride page for other ride news', () => {
    expect(tapTarget(chat)).toBe('/r/ABC123?section=chat');
    expect(tapTarget(tapData({ type: 'badge', url: '/badges' }))).toBe('/badges');
    expect(tapTarget({ type: 'ride', change: 'moved', rideId: 'ride-1', inviteCode: 'ABC123' })).toBe('/r/ABC123');
    expect(tapTarget({ type: 'member', change: 'joined', rideId: 'ride-1', inviteCode: 'ABC123' })).toBe('/r/ABC123');
    expect(tapTarget({ type: 'reminder', rideId: 'ride-1', inviteCode: 'ABC123' })).toBe('/r/ABC123');
  });

  it('opens a riding group chat for group messages', () => {
    expect(tapTarget({ type: 'group_message', groupId: 'g1' })).toBe('/groups/g1/chat');
    expect(tapTarget({ type: 'direct_message', threadId: 't1', userId: 'u1' })).toBe('/messages/u1');
    expect(tapTarget({ type: 'direct_message', threadId: 't1' })).toBeNull();
    expect(tapTarget({ type: 'friend_request', userId: 'u1' })).toBe('/friends');
    expect(tapTarget({ type: 'friend_accept', userId: 'u1' })).toBe('/friends');
  });

  it('opens My Trails when a shared trail was hidden', () => {
    expect(tapTarget({ type: 'trail_hidden', trailId: 't1' } as never)).toBe('/nav/trails');
  });

  it('routes the same from every delivery shape', () => {
    const android = { title: 'Ride Chat', message: 'Hi', body: JSON.stringify(chat) };
    expect(tapTarget(tapData(android))).toBe(tapTarget(tapData(chat)));
  });

  it('stays put when the push is not about a ride or group', () => {
    expect(tapTarget(undefined)).toBeNull();
    expect(tapTarget({ type: 'trial' })).toBeNull();
    expect(tapTarget({ type: 'status', rideId: '' })).toBeNull();
    expect(tapTarget({ type: 'group_message', groupId: 5 })).toBeNull();
  });
});

describe('event invite taps', () => {
  it('opens the event page by its link code', () => {
    expect(tapTarget({ type: 'event_invite', eventId: 'e1', eventCode: 'AB12CD34' })).toBe('/e/AB12CD34');
    expect(tapTarget(tapData({ body: JSON.stringify({ type: 'event_invite', eventId: 'e1', eventCode: 'AB12CD34' }) }))).toBe('/e/AB12CD34');
  });
  it('falls back to the event id', () => {
    expect(tapTarget({ type: 'event_invite', eventId: '0f0e' })).toBe('/e/0f0e');
    expect(tapTarget({ type: 'event_invite' })).toBeNull();
    // Events Near You (4.1): the same page, told it came from that push.
    expect(tapTarget({ type: 'event_invite', eventId: 'e1', eventCode: 'AB12CD34', near: true })).toBe('/e/AB12CD34?near=1');
    expect(tapTarget(tapData({ body: JSON.stringify({ type: 'event_invite', eventCode: 'AB12CD34', near: true }) }))).toBe('/e/AB12CD34?near=1');
  });
});
