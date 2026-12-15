/**
 * Back to Your Ride (Chris after the Hidden Falls ride, 2026-12-06: "Easier way to get back to the
 * ride you have joined"). Which of your rides the always-there "Your Ride" bar points at, and where
 * a tap takes you. Pure, so it's tested without a phone.
 *
 * - A live ride you've joined wins (any role, organizer included): the tap opens Ride Mode. With
 *   more than one live, the one that met most recently.
 * - Else a ride you've joined that meets soon or met a little while ago and hasn't been started:
 *   the tap opens the ride page (Start, directions to the meeting point, chat).
 * - Requests, waitlists and invitations don't count: you aren't on those rides yet.
 */
import { tc } from './i18n';

/** How long before the meeting time the bar shows a ride that hasn't started. */
export const SOON_BEFORE_MS = 2 * 3600_000;
/** How long after the meeting time a ride that was never started still shows. */
export const SOON_AFTER_MS = 12 * 3600_000;

type RideLike = {
  id: string; invite_code: string; name: string; meet_at: string; status: string;
  started_at?: string | null; expected_finish_at?: string | null;
};
export type MineLike = { ride_id: string; status: string; rides: RideLike | null };

export type CurrentRide = {
  rideId: string;
  code: string;
  name: string;
  live: boolean;
  /** Where a tap goes: Ride Mode for a live ride, else the ride page. */
  href: string;
  /** Minutes until the meeting time (negative once it's passed); null for a live ride. */
  meetsInMin: number | null;
  /** When the ride meets, was started, and should finish (share on join checks the ride is current). */
  meetAt: string;
  startedAt: string | null;
  expectedFinishAt: string | null;
};

export function currentRide(mine: readonly MineLike[] | null | undefined, now: number = Date.now()): CurrentRide | null {
  const joined = (mine ?? []).filter((m) => m.status === 'joined' && m.rides);
  const at = (m: MineLike) => Date.parse(m.rides!.meet_at);
  const live = joined.filter((m) => m.rides!.status === 'live').sort((a, b) => at(b) - at(a))[0];
  if (live) return shape(live, true, now);
  const soon = joined
    .filter((m) => m.rides!.status === 'scheduled')
    .filter((m) => {
      const t = at(m);
      return Number.isFinite(t) && t - now <= SOON_BEFORE_MS && now - t <= SOON_AFTER_MS;
    })
    .sort((a, b) => Math.abs(at(a) - now) - Math.abs(at(b) - now))[0];
  return soon ? shape(soon, false, now) : null;
}

function shape(m: MineLike, live: boolean, now: number): CurrentRide {
  const r = m.rides!;
  return {
    rideId: r.id,
    code: r.invite_code,
    name: r.name,
    live,
    href: live ? `/ride/${r.id}/live` : `/r/${r.invite_code}`,
    meetsInMin: live ? null : Math.round((Date.parse(r.meet_at) - now) / 60_000),
    meetAt: r.meet_at,
    startedAt: r.started_at ?? null,
    expectedFinishAt: r.expected_finish_at ?? null,
  };
}

/** The small line over the ride's name: "Live Now", "Meets in 25 Min", "Meeting Now". */
export function currentRideLine(c: CurrentRide): string {
  if (c.live) return tc('Live Now');
  const m = c.meetsInMin ?? 0;
  if (m <= 0) return tc('Meeting Now');
  if (m < 60) return tc('Meets in {n} Min', { n: m });
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return rest ? tc('Meets in {h} h {m} Min', { h, m: rest }) : tc('Meets in {h} h', { h });
}

/** The button on the bar: "Ride Mode" for a live ride, else "Open Ride". */
export function currentRideAction(c: CurrentRide): string {
  return c.live ? tc('Group Ride') : tc('Open Ride');
}
