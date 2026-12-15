import { useEffect, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { currentRide, type CurrentRide, type MineLike } from '@/core/current-ride';
import { rideInvites, type InviteRowLike, type RideInvite } from '@/core/ride-invites';
import { myRides } from './api';
import { supabase } from './supabase';
import { useSession } from './session';

// The "Your Ride" bar's data (core/current-ride.ts has the rules). One copy for the whole app:
// Home hands over the rides it just loaded, and the bar asks again when the app comes back to the
// front or the rider switches tabs (at most every 20 s). No timer runs, so it costs no battery.

const REFRESH_MS = 20_000;
let mine: (MineLike & InviteRowLike)[] = [];
let loadedAt = 0;
let loading = false;
let ownerId: string | null = null;
let shown: CurrentRide | null = null;
let invites: RideInvite[] = [];
const names = new Map<string, string>();
const listeners = new Set<() => void>();

function publish() {
  const next = currentRide(mine);
  const nextInvites = rideInvites(mine);
  // Only redraw when what the bar says changes (the minutes on "Meets in" included).
  if (JSON.stringify(next) === JSON.stringify(shown) && JSON.stringify(nextInvites) === JSON.stringify(invites)) return;
  shown = next;
  invites = nextInvites;
  listeners.forEach((l) => l());
  loadNames(nextInvites);
}

// "You're Invited by Chris": the names of whoever sent the invitations, looked up once each.
function loadNames(list: RideInvite[]) {
  const ids = [...new Set(list.map((i) => i.fromId).filter((id): id is string => !!id && !names.has(id)))];
  if (!ids.length) return;
  ids.forEach((id) => names.set(id, ''));
  supabase
    .from('profiles')
    .select('id, display_name')
    .in('id', ids)
    .then(({ data }) => {
      (data ?? []).forEach((p: { id: string; display_name: string | null }) => names.set(p.id, p.display_name ?? ''));
      invites = [...invites];
      listeners.forEach((l) => l());
    }, () => ids.forEach((id) => names.delete(id)));
}

/** Called whenever the bar's ride changes (lib/auto-ride-share), and once now. Returns the unsubscribe. */
export function onCurrentRide(listener: (ride: CurrentRide | null) => void): () => void {
  const l = () => listener(shown);
  listeners.add(l);
  l();
  return () => {
    listeners.delete(l);
  };
}

/** Home calls this with the rides it just loaded, so the bar never needs a second request. */
export function rememberMyRides(rows: (MineLike & InviteRowLike)[]) {
  mine = rows;
  loadedAt = Date.now();
  publish();
}

/** Asks the server again (unless it did a moment ago). The cached rides from lib/api cover no service. */
export function refreshCurrentRide(force = false) {
  if (loading || (!force && Date.now() - loadedAt < REFRESH_MS)) {
    publish();
    return;
  }
  loading = true;
  myRides()
    .then(rememberMyRides)
    .catch(() => publish())
    .finally(() => {
      loading = false;
    });
}

/** The ride the bar points at, or null. Signed out, always null. */
export function useCurrentRide(): CurrentRide | null {
  const { session } = useSession();
  const uid = session?.user.id ?? null;
  const ride = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => shown,
    () => shown,
  );
  useWatchRides(uid);
  return uid ? ride : null;
}

/** Ride invitations still to answer (core/ride-invites has the rules), with who sent each. */
export function useRideInvites(): { invites: RideInvite[]; nameOf: (id: string | null) => string | null } {
  const { session } = useSession();
  const uid = session?.user.id ?? null;
  const list = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => invites,
    () => invites,
  );
  useWatchRides(uid);
  return { invites: uid ? list : [], nameOf: (id) => (id ? names.get(id) || null : null) };
}

/** An invite was answered here: drop it from the banner straight away, then ask the server. */
export function forgetInvite(rideId: string) {
  mine = mine.map((m) => (m.ride_id === rideId && m.status === 'invited' ? { ...m, status: 'answered' } : m));
  publish();
  refreshCurrentRide(true);
}

function useWatchRides(uid: string | null) {
  useEffect(() => {
    if (uid !== ownerId) {
      // Signing out (or into another account) never leaves the last rider's ride on the bar.
      ownerId = uid;
      mine = [];
      loadedAt = 0;
      publish();
    }
    if (!uid) return;
    refreshCurrentRide(true);
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') refreshCurrentRide();
    });
    return () => sub.remove();
  }, [uid]);
}
