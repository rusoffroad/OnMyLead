/**
 * Share location as soon as riders join (Chris 2026-12-15: "When someone joins a ride, ... start
 * sharing her location with the others without them having to join ride mode, and as soon as she
 * joins the ride"). Decides what the app does about location for the ride the Your Ride bar points
 * at (core/current-ride). Pure, so it's tested without a phone.
 *
 * - Only a LIVE ride shares. Joining a ride that meets next week shares nothing until it starts:
 *   then the first time the app is open (or the "is starting" push arrives) sharing begins.
 * - A rider who stopped sharing with this ride (Stop in Group Ride, a timed share that ran out) or
 *   said Not Now is never started again for it. Group Ride's own Share sheet still lets them.
 * - A share that is on but the phone isn't sending (app closed, phone restarted) resumes, but only on
 *   the device that sent for it: a second device signed in to the same account (an iPad at home)
 *   never takes over the rider's dot just by opening the app. Group Ride on it can still share.
 * - Sharing with another ride already: left alone.
 * - Tried once per app launch per ride, so a declined location prompt never loops.
 * - Only a CURRENT live ride starts on its own: started (or meeting) within the last day, or before
 *   its planned finish plus a few hours for a multi-day ride. A ride left live and forgotten never
 *   shares a rider's location just because they opened the app at home; Group Ride asks instead.
 */

/** How long after it started (or met) a live ride still counts as current. */
export const AUTO_SHARE_FRESH_MS = 24 * 3600_000;
/** Grace after a multi-day ride's planned finish. */
export const AUTO_SHARE_FINISH_GRACE_MS = 6 * 3600_000;

export type RideTimes = { meetAt?: string | null; startedAt?: string | null; expectedFinishAt?: string | null };

/** A live ride that is really going on now, not one left live and forgotten. */
export function rideIsCurrent(r: RideTimes, now: number): boolean {
  const since = Date.parse(r.startedAt ?? '') || Date.parse(r.meetAt ?? '');
  const finish = Date.parse(r.expectedFinishAt ?? '');
  if (Number.isFinite(finish) && now <= finish + AUTO_SHARE_FINISH_GRACE_MS) return true;
  return Number.isFinite(since) && now - since <= AUTO_SHARE_FRESH_MS;
}

export type AutoShareAction = 'start' | 'resume' | 'none';

export type AutoShareInput = {
  /** The ride the Your Ride bar points at, or null. */
  ride: ({ rideId: string; live: boolean } & RideTimes) | null;
  /** Now, in ms (tests pass a fixed time). */
  now?: number;
  /** The ride this phone is sending location for right now, or null. */
  sendingRideId: string | null;
  /** This rider has a share for the ride that is still on. */
  activeShare: boolean;
  /** This device has sent location for the ride before (the share was started or resumed here). */
  sentHere: boolean;
  /** This rider had a share for the ride that was stopped or ran out. */
  endedShare: boolean;
  /** The rider tapped Not Now on Group Ride's Share sheet for this ride. */
  declined: boolean;
  /** Already tried for this ride since the app opened. */
  triedThisLaunch: boolean;
};

export function autoShareAction(i: AutoShareInput): AutoShareAction {
  if (!i.ride?.live || i.triedThisLaunch) return 'none';
  if (i.sendingRideId != null) return 'none';
  // On, but started on another device: leave it to that one.
  if (i.activeShare) return i.sentHere ? 'resume' : 'none';
  if (i.endedShare || i.declined) return 'none';
  // A share that is already on keeps going above; a new one starts only on a current ride.
  return rideIsCurrent(i.ride, i.now ?? Date.now()) ? 'start' : 'none';
}

/** Only the ride and the phone's state are needed before asking the server anything. */
export function worthChecking(ride: AutoShareInput['ride'], sendingRideId: string | null, triedThisLaunch: boolean): boolean {
  return !!ride?.live && !triedThisLaunch && sendingRideId == null;
}
