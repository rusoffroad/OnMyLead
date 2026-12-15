import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState } from 'react-native';

import { autoShareAction, worthChecking, type AutoShareAction } from '@/core/auto-ride-share';
import type { CurrentRide } from '@/core/current-ride';
import { mySharesForRide, startLocationShare } from './api';
import { logEvent } from './app-log';
import { showNotice } from './confirm';
import { onCurrentRide, refreshCurrentRide } from './current-ride';
import { t } from './i18n';
import { requestLocationPermission, sentFromThisDevice, sharingRideId, startSendingLocation } from './location';
import { supabase } from './supabase';

// Share location as soon as riders join (core/auto-ride-share has the rules). Watches the ride the
// Your Ride bar points at: once it's live, this rider shares with it without opening Group Ride.
// Runs only while the app is open, so nothing here starts location in the background on its own.

const DECLINED_KEY = 'ride.autoShareDeclined.v1';
const tried = new Set<string>();
const running = new Map<string, Promise<AutoShareAction>>();

async function declinedRides(): Promise<string[]> {
  try {
    const v = JSON.parse((await AsyncStorage.getItem(DECLINED_KEY)) ?? '[]');
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

/** Group Ride's Share sheet got Not Now for this ride: never start sharing with it on its own. */
export async function declineAutoShare(rideId: string) {
  const list = (await declinedRides()).filter((id) => id !== rideId);
  // Only the newest few rides matter; the list never grows without end.
  await AsyncStorage.setItem(DECLINED_KEY, JSON.stringify([rideId, ...list].slice(0, 20))).catch(() => {});
}

type RideToShare = Pick<CurrentRide, 'rideId' | 'name' | 'live' | 'meetAt' | 'startedAt' | 'expectedFinishAt'>;

/**
 * Start (or resume) sharing with this ride if the rules allow. Resolves with what it did: 'start',
 * 'resume', or 'none' (nothing to do, not allowed, or it couldn't, such as no service or location
 * declined). Group Ride calls it too and shows its Share sheet only when this did nothing.
 */
export function autoShareRide(ride: RideToShare | null): Promise<AutoShareAction> {
  if (!ride) return Promise.resolve('none');
  const busy = running.get(ride.rideId);
  if (busy) return busy;
  const job = run(ride).finally(() => running.delete(ride.rideId));
  running.set(ride.rideId, job);
  return job;
}

async function run(ride: RideToShare): Promise<AutoShareAction> {
  const rideId = ride.rideId;
  try {
    if (!worthChecking(ride, await sharingRideId(), tried.has(rideId))) return 'none';
    const { data } = await supabase.auth.getSession();
    if (!data.session) return 'none';
    const [shares, declined, sentHere] = await Promise.all([mySharesForRide(rideId), declinedRides(), sentFromThisDevice(rideId)]);
    const action = autoShareAction({
      ride,
      sendingRideId: await sharingRideId(),
      activeShare: !!shares.active,
      sentHere,
      endedShare: shares.ended,
      declined: declined.includes(rideId),
      triedThisLaunch: tried.has(rideId),
    });
    // Counted as tried only once the server answered: with no service it tries again later.
    tried.add(rideId);
    if (action === 'none') return 'none';
    if (action === 'resume') {
      const until = shares.active?.expires_at ? Date.parse(shares.active.expires_at) : null;
      await startSendingLocation(rideId, until);
      logEvent('app', 'Ride sharing resumed outside Group Ride');
      return 'resume';
    }
    // Ask for location first: with it declined no share is made, so nobody sees a rider who isn't there.
    if ((await requestLocationPermission()) === 'denied') {
      logEvent('warn', 'Ride sharing not started: location permission declined');
      return 'none';
    }
    await startLocationShare({ scope: 'ride', rideId, durationMin: null });
    await startSendingLocation(rideId);
    logEvent('app', 'Ride sharing started on its own (live ride joined)');
    showNotice(
      t('You’re Sharing Your Location'),
      t('Riders on {name} can see you on the map. Sharing stops when the ride ends or you leave it. To stop sooner, tap Stop in Group Ride.', { name: ride.name }),
    );
    return 'start';
  } catch {
    // No service or a refused start: Group Ride still offers its Share sheet.
    return 'none';
  }
}

/** Started once from the root layout. Returns the stop. */
export function startAutoRideShare(): () => void {
  let latest: CurrentRide | null = null;
  const off = onCurrentRide((ride) => {
    latest = ride;
    void autoShareRide(ride);
  });
  // Back in front: ask the server again, and try the ride the bar already shows.
  const sub = AppState.addEventListener('change', (s) => {
    if (s !== 'active') return;
    refreshCurrentRide();
    void autoShareRide(latest);
  });
  return () => {
    off();
    sub.remove();
  };
}
