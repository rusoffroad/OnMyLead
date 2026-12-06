import { useEffect, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { currentRide, type CurrentRide, type MineLike } from '@/core/current-ride';
import { myRides } from './api';
import { useSession } from './session';

// The "Your Ride" bar's data (core/current-ride.ts has the rules). One copy for the whole app:
// Home hands over the rides it just loaded, and the bar asks again when the app comes back to the
// front or the rider switches tabs (at most every 20 s). No timer runs, so it costs no battery.

const REFRESH_MS = 20_000;
let mine: MineLike[] = [];
let loadedAt = 0;
let loading = false;
let ownerId: string | null = null;
let shown: CurrentRide | null = null;
const listeners = new Set<() => void>();

function publish() {
  const next = currentRide(mine);
  // Only redraw when what the bar says changes (the minutes on "Meets in" included).
  if (JSON.stringify(next) === JSON.stringify(shown)) return;
  shown = next;
  listeners.forEach((l) => l());
}

/** Home calls this with the rides it just loaded, so the bar never needs a second request. */
export function rememberMyRides(rows: MineLike[]) {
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
  return uid ? ride : null;
}
