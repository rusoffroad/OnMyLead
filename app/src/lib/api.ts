import AsyncStorage from '@react-native-async-storage/async-storage';
import { isTransientError } from '@/core/errors';
import Constants from 'expo-constants';
import * as Crypto from 'expo-crypto';
import { Platform } from 'react-native';

import type { ActivityId } from '@/core/activities';
import { boundsAround, inState, stateByCode, withinRadius, type Bounds } from '@/core/discovery';
import { fuzzLocation, type LatLng } from '@/core/geo';
import type { BubblePreset } from '@/core/bubble';
import { isDuplicateSend, type Receipt } from '@/core/broadcast';
import { friendlyCancelError } from '@/core/cancel';
import type { ChatMessage, MessageAudience, MessageKind } from '@/core/chat';
import type { ContactTopic } from '@/core/contact';
import { SUPPORT_EMAIL } from '@/constants/site';
import type { PollVote } from '@/core/polls';
import type { JoinPolicy, MemberStatus } from '@/core/joining';
import type { AreaId, VehicleKind } from '@/core/garage';
import { cleanRideName } from '@/core/profile';
import { joinCode } from '@/core/share-code';
import { fromStored, toStored, type RideRoute } from '@/core/route';
import { isEmptyPatch, type RidePatch } from '@/core/ride-edit';
import { bytesToHex, FAMILY_LINK_TOKEN_BYTES, startShare, type ShareScope } from '@/core/sharing';
import { itemsFromRideNotes, localDate, templateById, type TemplateItem, type TripCategory } from '@/core/trips';
import { track } from './analytics';
import { readPhotoBytes, type PickedPhoto } from './photo-bytes';
import { supabase } from './supabase';
import type {
  Position, RegroupPoint, Ride, RideMember, RidePrivateDetails, RiderStatusKind, StarlinkSetup, Trip, TripItem, Vehicle, VehicleItem, Visibility,
} from './types';

function unwrap<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data as T;
}

async function currentUserId(): Promise<string> {
  const { data } = await supabase.auth.getUser();
  if (!data.user) throw new Error('Please sign in first.');
  return data.user.id;
}

export type NewRide = {
  name: string;
  description?: string;
  meetAt: Date;
  departAt?: Date | null;
  expectedFinishAt?: Date | null;
  meetLat: number;
  meetLng: number;
  meetLabel?: string;
  /** Two-letter US state of the meeting area, for "rides in my state". */
  meetState?: string | null;
  destinationLabel?: string;
  instructions?: string;
  vehicleTypes: string[];
  difficulty?: string | null;
  experienceLevel?: string | null;
  maxRiders?: number | null;
  maxVehicles?: number | null;
  whatToBring?: string;
  requiredEquipment?: string;
  fuelNotes?: string;
  routeMiles?: number | null;
  visibility: Visibility;
  joinPolicy: JoinPolicy;
  bubblePreset: BubblePreset;
  /** No mapped route: everyone follows the leader. */
  freeride?: boolean;
  /** The rider's own invite code (core/share-code.ts). Left out, the database makes one. */
  inviteCode?: string | null;
  /** Activities (4.0): the activity the ride is for; left out (Offroad) while Activities is off. */
  activity?: ActivityId | null;
};

export async function createRide(r: NewRide): Promise<Ride> {
  const organizer_id = await currentUserId();
  const area = fuzzLocation({ lat: r.meetLat, lng: r.meetLng });
  const row = {
    organizer_id,
    name: r.name,
    description: r.description || null,
    meet_at: r.meetAt.toISOString(),
    depart_at: r.departAt?.toISOString() ?? null,
    expected_finish_at: r.expectedFinishAt?.toISOString() ?? null,
    meet_area_lat: area.lat,
    meet_area_lng: area.lng,
    meet_area_label: r.meetLabel ? r.meetLabel.split(',').slice(-2).join(',').trim() : null,
    destination_label: r.destinationLabel || null,
    vehicle_types: r.vehicleTypes,
    difficulty: r.difficulty ?? null,
    experience_level: r.experienceLevel ?? null,
    max_riders: r.maxRiders ?? null,
    max_vehicles: r.maxVehicles ?? null,
    what_to_bring: r.whatToBring || null,
    required_equipment: r.requiredEquipment || null,
    fuel_notes: r.fuelNotes || null,
    route_miles: r.routeMiles ?? null,
    visibility: r.visibility,
    join_policy: r.joinPolicy,
    bubble_preset: r.bubblePreset,
    meet_state: r.meetState ?? null,
    // Only sent for a freeride, so mapped rides save before the 20261018900000 migration too.
    ...(r.freeride ? { freeride: true } : {}),
    // Only sent when the rider typed one, so older databases and the made-up default are untouched.
    ...(r.inviteCode ? { invite_code: r.inviteCode } : {}),
    // Activities (4.0): only sent while the switcher is on, so Offroad rides save exactly as before.
    ...(r.activity ? { activity: r.activity } : {}),
  };
  let res = await supabase.from('rides').insert(row).select().single();
  if (res.error && /meet_state|freeride/.test(res.error.message)) {
    // The state column arrives with the 20261011 migration and freeride with 20261018900000;
    // save the ride without them until then.
    const { meet_state: _skip, freeride: _free, ...older } = row as typeof row & { freeride?: boolean };
    res = await supabase.from('rides').insert(older).select().single();
  }
  const ride = unwrap<Ride>(res);
  unwrap(
    await supabase.from('ride_private_details').insert({
      ride_id: ride.id,
      meet_lat: r.meetLat,
      meet_lng: r.meetLng,
      meet_label: r.meetLabel || null,
      instructions: r.instructions || null,
    }),
  );
  track('ride_created', { visibility: r.visibility, join_policy: r.joinPolicy, max_vehicles: r.maxVehicles ?? null });
  return ride;
}

/**
 * Saves an edit from the Edit Ride Details screen (core/ride-edit.ts makes the patch). The
 * edit_ride RPC (20261104120000) saves both rows at once and tells riders; before that migration
 * is applied the same change goes straight to the tables, which the ride's leaders could always
 * update, and the rides_notify trigger still sends the new time and meeting spot notifications.
 */
export async function editRide(rideId: string, patch: RidePatch): Promise<void> {
  if (isEmptyPatch(patch)) return;
  const res = await supabase.rpc('edit_ride', { p_ride: rideId, p_fields: patch.ride, p_private: patch.private });
  if (!res.error) {
    track('ride_edited', { changed: patch.changed.join(',') });
    return;
  }
  if (!/edit_ride|PGRST202|schema cache/i.test(`${res.error.code ?? ''} ${res.error.message}`)) throw new Error(res.error.message);
  if (patch.private) unwrap(await supabase.from('ride_private_details').update(patch.private).eq('ride_id', rideId));
  if (Object.keys(patch.ride).length) unwrap(await supabase.from('rides').update(patch.ride).eq('id', rideId));
  track('ride_edited', { changed: patch.changed.join(','), fallback: true });
}

export async function getRide(idOrCode: string): Promise<Ride | null> {
  const isUuid = /^[0-9a-f-]{36}$/i.test(idOrCode);
  const q = supabase.from('rides').select('*');
  const res = isUuid ? await q.eq('id', idOrCode).maybeSingle() : await q.eq('invite_code', joinCode(idOrCode)).maybeSingle();
  const ride = unwrap<Ride | null>(res);
  if (ride || isUuid) return ride;
  // Private rides are hidden from everyone but their riders; the invite code opens a preview.
  // The preview also matches a code typed loosely (redfoxtrail, 7F3A 9C2I) and returns the real one.
  const preview = await supabase.rpc('ride_preview', { p_code: idOrCode });
  if (preview.error) return null; // preview function not deployed yet
  return ((preview.data as Ride[] | null) ?? [])[0] ?? null;
}

/** Only returns data for joined riders; everyone else gets null (enforced by the database). */
export async function getPrivateDetails(rideId: string): Promise<RidePrivateDetails | null> {
  return unwrap(await supabase.from('ride_private_details').select('*').eq('ride_id', rideId).maybeSingle());
}

// ---------------------------------------------------------------------------
// The ride's route. It lives with the private details, so only the ride's riders can read it
// and only its organizers can change it (enforced by the database). Each phone keeps the last
// route it saw, because trails rarely have signal.
// ---------------------------------------------------------------------------
const routeKey = (rideId: string) => `ride.route.v1.${rideId}`;

export async function getRideRoute(rideId: string): Promise<{ route: RideRoute | null; offline: boolean }> {
  try {
    const row = unwrap<{ route_geojson: unknown; waypoints: unknown } | null>(
      await supabase.from('ride_private_details').select('route_geojson, waypoints').eq('ride_id', rideId).maybeSingle(),
    );
    const route = row ? fromStored(row.route_geojson, row.waypoints) : null;
    if (route) await AsyncStorage.setItem(routeKey(rideId), JSON.stringify(row)).catch(() => {});
    else await forgetRoute(rideId);
    return { route, offline: false };
  } catch {
    const raw = await AsyncStorage.getItem(routeKey(rideId)).catch(() => null);
    const row = raw ? JSON.parse(raw) : null;
    return { route: row ? fromStored(row.route_geojson, row.waypoints) : null, offline: true };
  }
}

export const forgetRoute = (rideId: string) => AsyncStorage.removeItem(routeKey(rideId)).catch(() => {});

/** Save (or with null, remove) the ride's route. The ride's listed miles follow the route. */
export async function saveRideRoute(rideId: string, route: RideRoute | null): Promise<void> {
  const stored = route ? toStored({ ...route, updatedAt: new Date().toISOString() }) : { route_geojson: null, waypoints: [] };
  const rows = unwrap<unknown[]>(await supabase.from('ride_private_details').update(stored).eq('ride_id', rideId).select('ride_id'));
  if (!rows.length) throw new Error('Only the ride’s organizer can change the route.');
  if (route) {
    await supabase.from('rides').update({ route_miles: Math.round((route.lengthM / 1609.344) * 10) / 10 }).eq('id', rideId);
    // A freeride that gets a route becomes a mapped ride.
    await supabase.from('rides').update({ freeride: false }).eq('id', rideId).eq('freeride', true);
    await AsyncStorage.setItem(routeKey(rideId), JSON.stringify(stored)).catch(() => {});
  } else {
    await forgetRoute(rideId);
  }
  track('ride_route_saved', { source: route?.source ?? 'removed', points: route?.points.length ?? 0 });
}

export async function getMembers(rideId: string): Promise<RideMember[]> {
  return unwrap(
    await supabase
      .from('ride_members')
      .select('*, profiles(display_name, photo_url)')
      .eq('ride_id', rideId)
      .order('created_at'),
  );
}

/**
 * Your rides. The last answer is kept on this phone, so a request that fails (no answer, a timeout)
 * shows the rides you had instead of an empty list where a live ride seems to vanish.
 */
export async function myRides(): Promise<(RideMember & { rides: Ride })[]> {
  const uid = await currentUserId();
  const key = `my-rides.v1.${uid}`;
  try {
    const rows = unwrap<(RideMember & { rides: Ride })[]>(
      await supabase
        .from('ride_members')
        .select('*, rides(*)')
        .eq('user_id', uid)
        .in('status', ['joined', 'pending', 'waitlisted', 'invited']),
    );
    AsyncStorage.setItem(key, JSON.stringify(rows)).catch(() => {});
    return rows;
  } catch (e) {
    const saved = await AsyncStorage.getItem(key).catch(() => null);
    if (saved && isTransientError(e instanceof Error ? e.message : null)) return JSON.parse(saved);
    throw e;
  }
}

/** Upcoming and live public rides, optionally only those whose meeting area is inside a box. */
/** `activity` (Activities, 4.0) shows only that activity's rides; left out, every ride shows (as before). */
export async function discoverPublicRides(bounds?: Bounds, limit = 100, activity?: ActivityId): Promise<Ride[]> {
  let q = supabase
    .from('rides')
    .select('*')
    .eq('visibility', 'public')
    .in('status', ['scheduled', 'live'])
    // Rides that met more than 6 hours ago drop off, except live ones: a multi-day ride (Hidden
    // Falls, Dec 2026) stays findable until it ends (rides idle 3 days close on their own).
    .or(`status.eq.live,meet_at.gte."${new Date(Date.now() - 6 * 3600_000).toISOString()}"`);
  if (bounds) {
    q = q
      .gte('meet_area_lat', bounds.minLat)
      .lte('meet_area_lat', bounds.maxLat)
      .gte('meet_area_lng', bounds.minLng)
      .lte('meet_area_lng', bounds.maxLng);
  }
  if (activity) q = q.eq('activity', activity);
  return unwrap(await q.order('meet_at').limit(limit));
}

/** Public rides within `miles` of a point, nearest first. */
export async function publicRidesNear(center: LatLng, miles: number, activity?: ActivityId) {
  return withinRadius(await discoverPublicRides(boundsAround(center, miles), 300, activity), center, miles);
}

/** Public rides inside a map area. With the rider's location they come nearest first, with distances. */
export async function publicRidesInArea(area: Bounds, from: LatLng | null, activity?: ActivityId): Promise<(Ride & { distanceMi?: number })[]> {
  const found = await discoverPublicRides(area, 300, activity);
  return from ? withinRadius(found, from, Infinity) : found;
}

/** Public rides in a US state, soonest first. */
export async function publicRidesInState(code: string, activity?: ActivityId): Promise<Ride[]> {
  const state = stateByCode(code);
  if (!state) return [];
  return inState(await discoverPublicRides(state, 300, activity), state.code);
}

export async function joinRide(opts: { rideId?: string; inviteCode?: string; vehicleId?: string | null; riders?: number }): Promise<MemberStatus> {
  const status = unwrap<MemberStatus>(
    await supabase.rpc('join_ride', {
      p_ride: opts.rideId ?? null,
      p_invite_code: opts.inviteCode ?? null,
      p_vehicle: opts.vehicleId ?? null,
      p_riders: opts.riders ?? 1,
      p_vehicles: opts.vehicleId === null ? 0 : 1,
    }),
  );
  return status;
}

export const leaveRide = async (rideId: string) => {
  unwrap(await supabase.rpc('leave_ride', { p_ride: rideId }));
  await forgetRoute(rideId);
};
export const checkIn = async (rideId: string) => {
  unwrap(await supabase.rpc('check_in', { p_ride: rideId }));
  track('check_in', { ride_id: rideId });
};

/** Attach one of your own vehicles to your ride membership (or none). Keeps your rider count. */
export async function setMyVehicle(rideId: string, vehicleId: string | null, riders: number) {
  unwrap(await supabase.rpc('set_my_vehicle', { p_ride: rideId, p_vehicle: vehicleId, p_riders: riders }));
  track('ride_vehicle_set', { has_vehicle: !!vehicleId });
}

export async function setRideStatus(rideId: string, status: 'live' | 'ended' | 'cancelled') {
  unwrap(await supabase.rpc('set_ride_status', { p_ride: rideId, p_status: status }));
  track(status === 'live' ? 'ride_mode_started' : 'ride_mode_ended', { ride_id: rideId });
}

/** Call off a ride that hasn't ended. Everyone on it hears by push and email. */
export async function cancelRide(rideId: string) {
  const { error } = await supabase.rpc('cancel_ride', { p_ride: rideId });
  if (error) throw new Error(friendlyCancelError(error.message));
  track('ride_cancelled', { ride_id: rideId });
}

/** Remove a ride for good (organizer only). Anyone still on an upcoming ride hears it was cancelled. */
export async function deleteRide(rideId: string) {
  const { error } = await supabase.rpc('delete_ride', { p_ride: rideId });
  if (error) throw new Error(friendlyCancelError(error.message));
  track('ride_deleted', { ride_id: rideId });
}

/** Take a rider off the ride (organizer, co-organizer or Leader). Their location stops sharing with it. */
export async function removeRider(rideId: string, userId: string) {
  unwrap(await supabase.rpc('remove_ride_member', { p_ride: rideId, p_user: userId }));
  track('ride_rider_removed', { ride_id: rideId });
}

export async function setMemberRole(rideId: string, userId: string, role: 'leader' | 'rider' | 'co_organizer') {
  unwrap(await supabase.from('ride_members').update({ role }).eq('ride_id', rideId).eq('user_id', userId));
}

/**
 * Give the ride (organizer) or the lead (a rider with the Leader role) to another joined rider.
 * You stay on the ride as a rider; leader-only chat follows the new leader.
 */
export async function handOffRide(rideId: string, toUserId: string) {
  unwrap(await supabase.rpc('hand_off_ride', { p_ride: rideId, p_to: toUserId }));
  track('ride_handed_off', { ride_id: rideId });
}

/**
 * Pass just the lead to another joined rider (Ride Mode: tap their dot). The organizer stays the
 * organizer; passing it to the organizer means they lead again. Leader-only chat follows the lead.
 */
export async function passRideLead(rideId: string, toUserId: string) {
  unwrap(await supabase.rpc('pass_ride_lead', { p_ride: rideId, p_to: toUserId }));
  track('ride_lead_passed', { ride_id: rideId });
}

/** The leader (or an organizer) turns the Leader Trackline on or off for everyone on the ride. */
export async function setLeaderTrackline(rideId: string, on: boolean) {
  unwrap(await supabase.rpc('set_leader_trackline', { p_ride: rideId, p_on: on }));
  track('leader_trackline_set', { on });
}

/** The leader (or an organizer) picks whether the trackline clears behind the group or stays for the whole ride. */
export async function setLeaderTracklineMode(rideId: string, mode: 'clear' | 'keep') {
  unwrap(await supabase.rpc('set_leader_trackline_mode', { p_ride: rideId, p_mode: mode }));
  track('leader_trackline_mode_set', { mode });
}

/** Name the one rider at the rear (stored as the 'sweep' role), or clear it with null. */
export async function setTailGunner(rideId: string, userId: string | null) {
  unwrap(await supabase.rpc('set_tail_gunner', { p_ride: rideId, p_user: userId }));
  track('tail_gunner_set', { cleared: !userId });
}

export async function approveMember(rideId: string, userId: string, approve: boolean) {
  unwrap(
    await supabase
      .from('ride_members')
      .update({ status: approve ? 'joined' : 'declined' })
      .eq('ride_id', rideId)
      .eq('user_id', userId),
  );
}

// --- Location sharing -------------------------------------------------------

export type ActiveShare = { id: string; scope: ShareScope; ride_id: string | null; started_at: string; expires_at: string | null; revoked_at: string | null; link_token: string | null };

export async function startLocationShare(opts: { scope: ShareScope; rideId?: string; durationMin: number | null; recipientIds?: string[]; withFamilyLink?: boolean }): Promise<ActiveShare> {
  const user_id = await currentUserId();
  const session = startShare(opts.scope, Date.now(), opts.durationMin);
  const link_token = opts.withFamilyLink ? randomToken() : null;
  const share = unwrap<ActiveShare>(
    await supabase
      .from('location_shares')
      .insert({
        user_id,
        scope: opts.scope,
        ride_id: opts.rideId ?? null,
        expires_at: session.expiresAt ? new Date(session.expiresAt).toISOString() : null,
        link_token,
      })
      .select()
      .single(),
  );
  if (opts.recipientIds?.length) {
    unwrap(await supabase.from('location_share_recipients').insert(opts.recipientIds.map((recipient_id) => ({ share_id: share.id, recipient_id }))));
  }
  track('share_started', { scope: opts.scope, duration_min: opts.durationMin, recipients: opts.recipientIds?.length ?? 0, family_link: !!link_token });
  return share;
}

export async function extendLocationShare(share: ActiveShare, addMin: number): Promise<ActiveShare> {
  const base = Math.max(Date.now(), share.expires_at ? Date.parse(share.expires_at) : Date.now());
  const updated = unwrap<ActiveShare>(
    await supabase.from('location_shares').update({ expires_at: new Date(base + addMin * 60_000).toISOString() }).eq('id', share.id).select().single(),
  );
  track('share_extended', { scope: share.scope, add_min: addMin });
  return updated;
}

export async function stopLocationShare(shareId: string) {
  unwrap(await supabase.from('location_shares').update({ revoked_at: new Date().toISOString() }).eq('id', shareId));
  track('share_stopped_early', {});
}

export async function myActiveShares(): Promise<ActiveShare[]> {
  const uid = await currentUserId();
  const rows = unwrap<ActiveShare[]>(
    await supabase.from('location_shares').select('*').eq('user_id', uid).is('revoked_at', null),
  );
  const now = Date.now();
  return rows.filter((s) => !s.expires_at || Date.parse(s.expires_at) > now);
}

/**
 * This rider's shares for one ride, on or not: whether one is on now, and whether one was stopped
 * or ran out (so the app never starts sharing again on its own, lib/auto-ride-share).
 */
export async function mySharesForRide(rideId: string): Promise<{ active: ActiveShare | null; ended: boolean }> {
  const uid = await currentUserId();
  const rows = unwrap<ActiveShare[]>(
    await supabase.from('location_shares').select('*').eq('user_id', uid).eq('scope', 'ride').eq('ride_id', rideId),
  );
  const now = Date.now();
  const on = (s: ActiveShare) => !s.revoked_at && (!s.expires_at || Date.parse(s.expires_at) > now);
  return { active: rows.find(on) ?? null, ended: rows.some((s) => !on(s)) };
}

/** People you have been on a ride with, as candidates for personal sharing. */
export async function ridingFriends(): Promise<{ id: string; name: string }[]> {
  const uid = await currentUserId();
  const mine = unwrap<{ ride_id: string }[]>(
    await supabase.from('ride_members').select('ride_id').eq('user_id', uid).eq('status', 'joined'),
  );
  if (!mine.length) return [];
  type Row = { user_id: string; profiles: { display_name: string } | null };
  const rows = unwrap<Row[]>(
    (await supabase
      .from('ride_members')
      .select('user_id, profiles(display_name)')
      .in('ride_id', mine.map((m) => m.ride_id))
      .eq('status', 'joined')
      .neq('user_id', uid)) as unknown as { data: Row[] | null; error: { message: string } | null },
  );
  const seen = new Map<string, string>();
  for (const r of rows) seen.set(r.user_id, r.profiles?.display_name || 'Rider');
  return [...seen].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
}

export type SharedLocation = { display_name: string; lat: number | null; lng: number | null; recorded_at: string | null; expires_at: string | null; ride_name: string | null; expected_finish_at: string | null };

export async function sharedLocationByToken(token: string): Promise<SharedLocation | null> {
  const rows = unwrap<SharedLocation[]>(
    await supabase.rpc('get_shared_location', { p_token: token }),
  );
  return rows[0] ?? null;
}

// expo-crypto, not the global `crypto`: Hermes on iPhone and Android has no `crypto` global, so
// `crypto.getRandomValues` threw "Property 'crypto' doesn't exist" on Share My Location.
function randomToken(): string {
  return bytesToHex(Crypto.getRandomBytes(FAMILY_LINK_TOKEN_BYTES));
}

// --- Ride Mode --------------------------------------------------------------

export async function getPositions(userIds: string[]): Promise<Position[]> {
  if (!userIds.length) return [];
  // Rows for riders who are not sharing with us are filtered out by the database.
  return unwrap(await supabase.from('positions_latest').select('*').in('user_id', userIds));
}

/**
 * Pass the id the phone picked for the tap: a retry of a send that actually landed the first
 * time then counts as sent instead of showing up twice.
 */
export async function sendRiderStatus(
  rideId: string, status: RiderStatusKind, at?: { lat: number; lng: number } | null, tappedAt = new Date(), id?: string,
) {
  const user_id = await currentUserId();
  const res = await supabase.from('rider_statuses')
    .insert({ ...(id ? { id } : null), ride_id: rideId, user_id, status, lat: at?.lat ?? null, lng: at?.lng ?? null, tapped_at: tappedAt.toISOString() });
  if (res.error && !(id && isDuplicateSend(res.error.message))) throw new Error(res.error.message);
  track('rider_status', { status });
}

export type StatusRow = {
  id: string; user_id: string; status: RiderStatusKind; tapped_at: string; lat: number | null; lng: number | null; cancelled_at?: string | null;
};

/** The ride's recent status taps, newest first, without the ones their riders cancelled. */
export async function latestStatuses(rideId: string) {
  // '*' rather than a column list so this keeps working before the cancelled_at column exists.
  const rows = unwrap<StatusRow[]>(
    await supabase.from('rider_statuses').select('*').eq('ride_id', rideId).order('created_at', { ascending: false }).limit(200),
  );
  return rows.filter((r) => !r.cancelled_at);
}

/** Takes back one of my status taps or quick replies. Says which it was. */
export async function cancelRideItem(itemId: string): Promise<'status' | 'message'> {
  const res = await supabase.rpc('cancel_ride_item', { p_item: itemId });
  if (res.error) throw new Error(res.error.message);
  track('ride_status_cancelled');
  return res.data as 'status' | 'message';
}

/** Tells the senders that these taps reached this phone. */
export async function ackRideItems(rideId: string, itemIds: string[]): Promise<void> {
  if (!itemIds.length) return;
  const res = await supabase.rpc('ack_ride_items', { p_ride: rideId, p_items: itemIds });
  if (res.error) throw new Error(res.error.message);
}

/** Who got these taps of mine (the database only shows a sender their own). */
export async function myReceipts(itemIds: string[]): Promise<Receipt[]> {
  if (!itemIds.length) return [];
  return unwrap<Receipt[]>(
    await supabase.from('ride_receipts').select('item_id, user_id, seen_at, pushed_at').in('item_id', itemIds),
  );
}

export async function dropRegroup(rideId: string, lat: number, lng: number, label?: string) {
  const created_by = await currentUserId();
  await supabase.from('regroup_points').update({ cleared_at: new Date().toISOString() }).eq('ride_id', rideId).is('cleared_at', null);
  unwrap(await supabase.from('regroup_points').insert({ ride_id: rideId, created_by, lat, lng, label: label ?? null }));
  track('regroup_here', {});
}

export async function activeRegroup(rideId: string): Promise<RegroupPoint | null> {
  return unwrap(
    await supabase.from('regroup_points').select('*').eq('ride_id', rideId).is('cleared_at', null).order('created_at', { ascending: false }).limit(1).maybeSingle(),
  );
}

// --- Ride chat ----------------------------------------------------------------

/** The newest messages for a ride, oldest first. Only joined riders get rows (enforced by the database). */
export async function rideMessages(rideId: string, limit = 100): Promise<ChatMessage[]> {
  const rows = unwrap<ChatMessage[]>(
    await supabase.from('ride_messages').select('*').eq('ride_id', rideId).order('created_at', { ascending: false }).limit(limit),
  );
  return rows.reverse();
}

/** The pinned announcement for a ride, or null. */
export async function latestRideAnnouncement(rideId: string): Promise<ChatMessage | null> {
  return unwrap(
    await supabase.from('ride_messages').select('*').eq('ride_id', rideId).eq('kind', 'announcement')
      .order('created_at', { ascending: false }).limit(1).maybeSingle(),
  );
}

export async function sendRideMessage(
  rideId: string, body: string, kind: MessageKind = 'chat', sentAt = new Date(), audience: MessageAudience = 'everyone', id?: string,
): Promise<ChatMessage> {
  const user_id = await currentUserId();
  // audience is only sent when it isn't the default, so messages to everyone keep working on a
  // database that hasn't had the leader-only update yet.
  const res = await supabase.from('ride_messages')
    .insert({ ...(id ? { id } : null), ride_id: rideId, user_id, kind, body, sent_at: sentAt.toISOString(), ...(audience === 'leader' ? { audience } : null) })
    .select().single();
  // A retry of a send that landed the first time (the phone picked the id): it's already there.
  if (res.error && id && isDuplicateSend(res.error.message)) {
    return unwrap<ChatMessage>(await supabase.from('ride_messages').select('*').eq('id', id).single());
  }
  const row = unwrap<ChatMessage>(res);
  track('ride_message', { kind, audience });
  return row;
}

/** Marks one of your own messages resolved, or opens it again. Returns the resolved time (null when open). */
export async function setMessageResolved(messageId: string, resolved: boolean): Promise<string | null> {
  const res = await supabase.rpc('set_message_resolved', { p_message: messageId, p_resolved: resolved });
  if (res.error) throw new Error(res.error.message);
  track('ride_message_resolved', { resolved });
  return (res.data as string | null) ?? null;
}

/** Clears (deletes) one of your own messages for everyone on the ride. */
export async function clearRideMessage(messageId: string): Promise<void> {
  const res = await supabase.rpc('clear_ride_message', { p_message: messageId });
  if (res.error) throw new Error(res.error.message);
  track('ride_message_cleared', {});
}

/** Posts a quick poll: a chat message to everyone whose body is the question. Leaders only (enforced by the database). */
export async function sendRidePoll(rideId: string, question: string, choices: string[]): Promise<ChatMessage> {
  const user_id = await currentUserId();
  const row = unwrap<ChatMessage>(
    await supabase.from('ride_messages')
      .insert({ ride_id: rideId, user_id, kind: 'chat', body: question, poll_options: choices, sent_at: new Date().toISOString() })
      .select().single(),
  );
  track('ride_poll', { choices: choices.length });
  return row;
}

/** Every vote on the ride's polls. Only joined riders get rows (enforced by the database). */
export async function ridePollVotes(rideId: string): Promise<PollVote[]> {
  return unwrap<PollVote[]>(await supabase.from('ride_poll_votes').select('*').eq('ride_id', rideId));
}

/** Casts or changes the signed-in rider's vote (choice is the 0-based position). */
export async function voteOnPoll(messageId: string, choice: number): Promise<void> {
  const res = await supabase.rpc('vote_on_poll', { p_message: messageId, p_choice: choice });
  if (res.error) throw new Error(res.error.message);
  track('ride_poll_vote', {});
}

// --- Post-ride summary ---------------------------------------------------------

/** The signed-in rider's own track for a ride (raw points; parse with core/summary parseTrack). */
export async function myTrack(rideId: string): Promise<unknown[] | null> {
  const uid = await currentUserId();
  const row = unwrap<{ points: unknown[] } | null>(
    await supabase.from('ride_tracks').select('points').eq('ride_id', rideId).eq('user_id', uid).maybeSingle(),
  );
  return row?.points ?? null;
}

export type GroupSummary = {
  riders_tracked: number;
  total_miles: number | null;
  average_miles: number | null;
  longest_miles: number | null;
  top_speed_mph: number | null;
};

/** Group totals for an ended ride (no one's points). Null before the ride ends or for non-members. */
export async function groupSummary(rideId: string): Promise<GroupSummary | null> {
  const rows = unwrap<GroupSummary[]>(await supabase.rpc('ride_group_summary', { p_ride: rideId }));
  const row = rows?.[0];
  if (!row) return null;
  const n = (v: unknown) => (v == null ? null : Number(v));
  return {
    riders_tracked: Number(row.riders_tracked) || 0,
    total_miles: n(row.total_miles),
    average_miles: n(row.average_miles),
    longest_miles: n(row.longest_miles),
    top_speed_mph: n(row.top_speed_mph),
  };
}

// --- Garage -----------------------------------------------------------------

export const VEHICLE_PHOTO_BUCKET = 'vehicle-photos';

export type VehicleInput = {
  kind: VehicleKind;
  nickname: string | null;
  year: number | null;
  make: string | null;
  model: string | null;
  trim: string | null;
  vin: string | null;
  purchase_price_cents: number | null;
  engine_hours: number | null;
  odometer_miles: number | null;
  tank_gallons: number | null;
  extra_fuel_gallons: number;
  mpg: number | null;
  /** Left out until the rider enters one, so saving works before the server has the column. */
  width_in?: number | null;
};

export type VehicleWithCost = Vehicle & { build_cost_cents: number; item_count: number };

export async function myVehicles(): Promise<VehicleWithCost[]> {
  const uid = await currentUserId();
  type Row = Vehicle & { vehicle_items: { cost_cents: number | null }[] | null };
  const rows = unwrap<Row[]>(
    await supabase.from('vehicles').select('*, vehicle_items(cost_cents)').eq('owner_id', uid).order('created_at'),
  );
  return rows.map(({ vehicle_items, ...v }) => ({
    ...v,
    build_cost_cents: (vehicle_items ?? []).reduce((sum, i) => sum + (i.cost_cents ?? 0), 0),
    item_count: vehicle_items?.length ?? 0,
  }));
}

export async function getVehicle(id: string): Promise<Vehicle | null> {
  return unwrap(await supabase.from('vehicles').select('*').eq('id', id).maybeSingle());
}

export async function createVehicle(v: VehicleInput): Promise<Vehicle> {
  const owner_id = await currentUserId();
  const row = unwrap<Vehicle>(await supabase.from('vehicles').insert({ ...v, owner_id }).select().single());
  track('vehicle_added', { kind: v.kind });
  return row;
}

export async function updateVehicle(id: string, v: Partial<VehicleInput> & { photo_url?: string | null }): Promise<Vehicle> {
  return unwrap(await supabase.from('vehicles').update(v).eq('id', id).select().single());
}

export async function deleteVehicle(v: Pick<Vehicle, 'id' | 'photo_url'>) {
  unwrap(await supabase.from('vehicles').delete().eq('id', v.id));
  const path = photoPath(v.photo_url);
  if (path) await supabase.storage.from(VEHICLE_PHOTO_BUCKET).remove([path]);
}

/** Storage path inside the bucket for a public photo URL we created, else null. */
function photoPath(url: string | null): string | null {
  const marker = `/${VEHICLE_PHOTO_BUCKET}/`;
  const at = url?.indexOf(marker) ?? -1;
  return url && at >= 0 ? decodeURIComponent(url.slice(at + marker.length).split('?')[0]) : null;
}

const PHOTO_EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/heic': 'heic' };

/** Upload a photo into the owner's folder and point the vehicle at it. Replaces any previous photo. */
export async function setVehiclePhoto(vehicle: Pick<Vehicle, 'id' | 'photo_url'>, photo: PickedPhoto): Promise<Vehicle> {
  const uid = await currentUserId();
  const contentType = photo.mimeType && PHOTO_EXT[photo.mimeType] ? photo.mimeType : 'image/jpeg';
  const path = `${uid}/${vehicle.id}-${Date.now()}.${PHOTO_EXT[contentType]}`;
  const bucket = supabase.storage.from(VEHICLE_PHOTO_BUCKET);
  unwrap(await bucket.upload(path, await readPhotoBytes(photo), { contentType, upsert: false }));
  const { data } = bucket.getPublicUrl(path);
  const updated = await updateVehicle(vehicle.id, { photo_url: data.publicUrl });
  const old = photoPath(vehicle.photo_url);
  if (old && old !== path) await bucket.remove([old]);
  return updated;
}

export type VehicleItemInput = {
  area: AreaId;
  name: string;
  brand: string | null;
  cost_cents: number | null;
  installed_on: string | null;
  notes: string | null;
};

export async function vehicleItems(vehicleId: string): Promise<VehicleItem[]> {
  return unwrap(
    await supabase
      .from('vehicle_items')
      .select('id, vehicle_id, area, name, brand, cost_cents, installed_on, notes, created_at')
      .eq('vehicle_id', vehicleId)
      .order('created_at'),
  );
}

export async function addVehicleItem(vehicleId: string, item: VehicleItemInput): Promise<VehicleItem> {
  const row = unwrap<VehicleItem>(await supabase.from('vehicle_items').insert({ ...item, vehicle_id: vehicleId }).select().single());
  track('vehicle_item_added', { area: item.area });
  return row;
}

export async function updateVehicleItem(id: string, item: VehicleItemInput): Promise<VehicleItem> {
  return unwrap(await supabase.from('vehicle_items').update(item).eq('id', id).select().single());
}

export async function deleteVehicleItem(id: string) {
  unwrap(await supabase.from('vehicle_items').delete().eq('id', id));
}

/** Free year/make/model lookup from NHTSA vPIC. Returns the raw JSON; parse with core/garage parseVpic. */
export async function decodeVin(vin: string): Promise<unknown> {
  const res = await fetch(`https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVinValues/${encodeURIComponent(vin.trim())}?format=json`);
  if (!res.ok) throw new Error('VIN lookup is not responding. Enter the details by hand.');
  return res.json();
}

// --- Trip planner -----------------------------------------------------------

export type TripInput = {
  name: string;
  starts_on: string | null;
  ends_on: string | null;
  ride_id: string | null;
  vehicle_id: string | null;
};

export type TripWithCounts = Trip & { packed: number; total: number };

export async function myTrips(): Promise<TripWithCounts[]> {
  const uid = await currentUserId();
  type Row = Trip & { trip_items: { checked: boolean }[] | null };
  const rows = unwrap<Row[]>(
    await supabase.from('trips').select('*, trip_items(checked)').eq('owner_id', uid).order('created_at', { ascending: false }),
  );
  return rows.map(({ trip_items, ...trip }) => ({
    ...trip,
    total: trip_items?.length ?? 0,
    packed: (trip_items ?? []).filter((i) => i.checked).length,
  }));
}

export async function getTrip(id: string): Promise<Trip | null> {
  return unwrap(await supabase.from('trips').select('*').eq('id', id).maybeSingle());
}

export async function createTrip(input: TripInput, items: TemplateItem[] = []): Promise<Trip> {
  const owner_id = await currentUserId();
  const trip = unwrap<Trip>(await supabase.from('trips').insert({ ...input, owner_id }).select().single());
  if (items.length) await addTripItems(trip.id, items);
  track('trip_created', { from_ride: !!input.ride_id, items: items.length });
  return trip;
}

export async function updateTrip(id: string, input: Partial<TripInput>): Promise<Trip> {
  return unwrap(await supabase.from('trips').update(input).eq('id', id).select().single());
}

export async function deleteTrip(id: string) {
  unwrap(await supabase.from('trips').delete().eq('id', id));
}

/**
 * The rider's trip for a ride: opens the existing one or starts a new one named after the
 * ride, dated to the meet day, with their ride vehicle, the day-ride basics and anything
 * the organizer listed under Bring or Required.
 */
export async function tripForRide(ride: Ride, vehicleId: string | null): Promise<Trip> {
  const uid = await currentUserId();
  const existing = unwrap<Trip | null>(
    await supabase.from('trips').select('*').eq('owner_id', uid).eq('ride_id', ride.id).maybeSingle(),
  );
  if (existing) return existing;
  const fromRide = itemsFromRideNotes(ride.what_to_bring, ride.required_equipment);
  const basics = templateById('day_ride')!.items;
  const seen = new Set(fromRide.map((i) => i.name.toLowerCase()));
  const items = [...fromRide, ...basics.filter((i) => !seen.has(i.name.toLowerCase()))];
  return createTrip(
    { name: ride.name.slice(0, 120), starts_on: localDate(ride.meet_at), ends_on: null, ride_id: ride.id, vehicle_id: vehicleId },
    items,
  );
}

export async function tripItems(tripId: string): Promise<TripItem[]> {
  return unwrap(
    await supabase.from('trip_items').select('*').eq('trip_id', tripId).order('position').order('created_at'),
  );
}

export async function addTripItems(tripId: string, items: TemplateItem[], startAt = 0): Promise<TripItem[]> {
  if (!items.length) return [];
  return unwrap(
    await supabase
      .from('trip_items')
      .insert(items.map((i, n) => ({
        trip_id: tripId,
        name: i.name,
        category: i.category,
        quantity: i.quantity ?? 1,
        notes: i.notes ?? null,
        position: startAt + n,
      })))
      .select(),
  );
}

export type TripItemInput = { name: string; category: TripCategory; quantity: number; notes: string | null };

export async function updateTripItem(id: string, patch: Partial<TripItemInput> & { checked?: boolean }): Promise<TripItem> {
  return unwrap(await supabase.from('trip_items').update(patch).eq('id', id).select().single());
}

export async function deleteTripItem(id: string) {
  unwrap(await supabase.from('trip_items').delete().eq('id', id));
}

export async function uncheckAll(tripId: string) {
  unwrap(await supabase.from('trip_items').update({ checked: false }).eq('trip_id', tripId).eq('checked', true));
  track('trip_unchecked_all', {});
}

/** Start a fresh trip with the same list, nothing packed, no dates or ride. */
export async function copyTrip(trip: Trip, items: TripItem[]): Promise<Trip> {
  return createTrip(
    { name: `${trip.name} (copy)`.slice(0, 120), starts_on: null, ends_on: null, ride_id: null, vehicle_id: trip.vehicle_id },
    items.map((i) => ({ name: i.name, category: i.category, quantity: i.quantity, notes: i.notes ?? undefined })),
  );
}

// --- Starlink -----------------------------------------------------------------

export type StarlinkSetupInput = Omit<StarlinkSetup, 'id' | 'owner_id' | 'vehicle_id' | 'updated_at'>;

/** The rider's Starlink setup: the general one (vehicleId null) or the one for a vehicle. */
export async function getStarlinkSetup(vehicleId: string | null): Promise<StarlinkSetup | null> {
  const uid = await currentUserId();
  const q = supabase.from('starlink_setups').select('*').eq('owner_id', uid);
  return unwrap(await (vehicleId ? q.eq('vehicle_id', vehicleId) : q.is('vehicle_id', null)).maybeSingle());
}

export async function saveStarlinkSetup(vehicleId: string | null, input: StarlinkSetupInput): Promise<StarlinkSetup> {
  const owner_id = await currentUserId();
  const existing = await getStarlinkSetup(vehicleId);
  const row = existing
    ? unwrap<StarlinkSetup>(await supabase.from('starlink_setups').update(input).eq('id', existing.id).select().single())
    : unwrap<StarlinkSetup>(await supabase.from('starlink_setups').insert({ ...input, owner_id, vehicle_id: vehicleId }).select().single());
  if (!existing) track('starlink_setup_saved', { dish_model: input.dish_model, per_vehicle: !!vehicleId });
  return row;
}

/** The signed-in rider's own ride name ('' until they pick one). */
export async function myRideName(): Promise<string> {
  const id = await currentUserId();
  const row = unwrap(await supabase.from('profiles').select('display_name').eq('id', id).maybeSingle());
  return (row as { display_name: string } | null)?.display_name ?? '';
}

/** Saves the name other riders see on the map, the rider list and in chat. */
export async function saveRideName(name: string): Promise<string> {
  const id = await currentUserId();
  const clean = cleanRideName(name);
  unwrap(await supabase.from('profiles').update({ display_name: clean }).eq('id', id));
  track('ride_name_saved');
  return clean;
}

/**
 * Deletes this account right away (Apple requires it in the app). Until the delete-account
 * function is deployed, it falls back to a deletion request the owner handles.
 */
export async function deleteMyAccount(): Promise<'deleted' | 'requested'> {
  const { error } = await supabase.functions.invoke('delete-account', { body: {} });
  if (!error) {
    track('account_deleted');
    return 'deleted';
  }
  const status = (error as { context?: Response }).context?.status;
  if (status !== 404) {
    let message = error.message;
    try {
      const j = await (error as { context?: Response }).context?.json();
      if (j?.error) message = j.error;
    } catch {
      // keep the generic message
    }
    throw new Error(message);
  }
  await requestAccountDeletion();
  return 'requested';
}

/** Ask for this account to be deleted. The owner deletes it. */
export async function requestAccountDeletion(reason?: string) {
  const { error } = await supabase.rpc('request_account_deletion', { p_reason: reason ?? null });
  if (error) throw new Error(error.message);
  track('account_deletion_requested');
}

let bugReportsReady: Promise<boolean> | null = null;
/**
 * Whether the server takes bug report extras (screenshot, device, log): the contact-form function
 * from migration 20261031000000 on answers a GET, older ones refuse it. Asked once per launch.
 */
export function canSendBugReports(): Promise<boolean> {
  bugReportsReady ??= supabase.functions
    .invoke('contact-form', { method: 'GET' })
    .then(({ data, error }) => !error && (data as { bug_reports?: boolean } | null)?.bug_reports === true)
    .catch(() => false)
    .then((ok) => {
      if (!ok) bugReportsReady = null; // ask again next time the form opens
      return ok;
    });
  return bugReportsReady;
}

export type BugReport = {
  device: string;
  screen: string | null;
  log: string;
  screenshot: { base64: string; type: string } | null;
};

/**
 * Sends a contact form message (onmylead.com/contact, You > Contact Us). It is saved for the owner
 * even when email is off. Works signed out on the website; a signed-in rider's account is linked.
 */
export async function sendContactMessage(m: {
  topic: ContactTopic; name: string; email: string; message: string; elapsedMs: number; website?: string;
  /** Bug reports ("Something Isn't Working"): device details, the screen before, the activity log, a screenshot. */
  report?: BugReport;
}): Promise<void> {
  const app = Platform.OS !== 'web';
  const { error } = await supabase.functions.invoke('contact-form', {
    body: {
      source: app ? 'app' : 'website',
      topic: m.topic, name: m.name, email: m.email, message: m.message,
      platform: app ? `${Platform.OS === 'ios' ? 'iOS' : 'Android'} ${String(Platform.Version)}` : null,
      app_version: app ? (Constants.expoConfig?.version ?? null) : null,
      elapsed_ms: m.elapsedMs, website: m.website ?? '',
      ...(m.report
        ? {
          device: m.report.device || null,
          screen: m.report.screen,
          app_log: m.report.log || null,
          screenshot: m.report.screenshot ? { data: m.report.screenshot.base64, type: m.report.screenshot.type } : null,
        }
        : {}),
    },
  });
  if (error) {
    const ctx = (error as { context?: Response }).context;
    if (ctx?.status === 404) throw new Error('Messages can’t be sent from here yet. Email ' + SUPPORT_EMAIL + ' instead.');
    let message = 'We couldn’t send that. Check your connection and try again.';
    try {
      const j = await ctx?.json();
      if (j?.error) message = j.error;
    } catch {
      // keep the generic message
    }
    throw new Error(message);
  }
  track('contact_sent', { topic: m.topic });
}
