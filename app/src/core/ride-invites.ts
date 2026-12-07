/**
 * You're Invited (Chris after the Hidden Falls ride, 2026-12-06: "if a rider is invited to a ride,
 * maybe we should show a banner"). Which ride invitations a rider still has to answer, in the order
 * the banner shows them, and the words on it. Pure, so it's tested without a phone.
 *
 * - Only invitations (status 'invited') to rides that haven't ended or been cancelled.
 * - A scheduled ride whose meeting time passed more than 12 hours ago is stale and drops off
 *   (the same window as the Your Ride bar).
 * - Live rides first (the group is out now), then the soonest meeting time.
 */
import { SOON_AFTER_MS } from './current-ride';
import { togetherLabel } from './groups';
import { FALLBACK_RIDE_NAME, shownName } from './profile';
import { tc } from './i18n';

type RideLike = { id: string; invite_code: string; name: string; meet_at: string; status: string; organizer_id?: string | null };
export type InviteRowLike = { ride_id: string; status: string; invited_by?: string | null; rides: RideLike | null };

export type RideInvite = {
  rideId: string;
  code: string;
  name: string;
  meetAt: string;
  live: boolean;
  /** Who sent it: the rider who tapped Invite, else (older invitations) the organizer. */
  fromId: string | null;
  /** The ride page, where the full You're Invited card is. */
  href: string;
};

export function rideInvites(mine: readonly InviteRowLike[] | null | undefined, now: number = Date.now()): RideInvite[] {
  return (mine ?? [])
    .filter((m) => m.status === 'invited' && m.rides)
    .filter((m) => {
      const r = m.rides!;
      if (r.status === 'live') return true;
      if (r.status !== 'scheduled') return false;
      const t = Date.parse(r.meet_at);
      return !Number.isFinite(t) || now - t <= SOON_AFTER_MS;
    })
    .sort((a, b) => {
      const la = a.rides!.status === 'live' ? 0 : 1;
      const lb = b.rides!.status === 'live' ? 0 : 1;
      return la - lb || Date.parse(a.rides!.meet_at) - Date.parse(b.rides!.meet_at);
    })
    .map((m) => {
      const r = m.rides!;
      return {
        rideId: r.id,
        code: r.invite_code,
        name: r.name,
        meetAt: r.meet_at,
        live: r.status === 'live',
        fromId: m.invited_by ?? r.organizer_id ?? null,
        href: `/r/${r.invite_code}`,
      };
    });
}

/** The small line over the ride's name: "You're Invited", "You're Invited · From Chris". */
export function inviteKicker(fromName: string | null | undefined): string {
  const name = fromName?.trim();
  return name ? tc('You’re Invited by {name}', { name }) : tc('You’re Invited');
}

/** When the ride meets, short: "Live Now" or "Sat, Dec 12, 8:00 AM". */
export function inviteWhen(inv: RideInvite, locale?: string): string {
  if (inv.live) return tc('Live Now');
  const d = new Date(inv.meetAt);
  if (!Number.isFinite(d.getTime())) return '';
  return d.toLocaleString(locale, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

/** Under the first invite when there are more: "+2 More Invites". */
export function moreInvitesLine(total: number): string | null {
  const more = total - 1;
  if (more <= 0) return null;
  return more === 1 ? tc('+1 More Invite') : tc('+{n} More Invites', { n: more });
}

/** What the invite picker says once it's sent. */
export function ridersInvitedLine(count: number): string {
  if (count === 0) return tc('They’re already invited or on the ride.');
  return count === 1
    ? tc('Invited 1 rider. They get a notification and a You’re Invited banner in the app.')
    : tc('Invited {n} riders. They get a notification and a You’re Invited banner in the app.', { n: count });
}

/** The picker's send button: "Send Invite" or "Send 3 Invites". */
export function sendInvitesLabel(count: number): string {
  if (count <= 1) return tc('Send Invite');
  return tc('Send {n} Invites', { n: count });
}

/**
 * Who the picker offers: friends first, then riders you've ridden with, each person once, minus
 * anyone already on the ride or invited. Riders who never picked a ride name (shown as "Rider")
 * go last, so the list doesn't open on a wall of "Rider" (Chris testing 5.0, 2026-12-07).
 */
export type InviteCandidate = { id: string; name: string; note: string; named: boolean };
export function inviteCandidates(
  friends: readonly { id: string; name: string }[],
  mates: readonly { id: string; name: string; ridesTogether: number }[],
  onRide: ReadonlySet<string>,
  me: string | null | undefined,
): InviteCandidate[] {
  const seen = new Set<string>(onRide);
  if (me) seen.add(me);
  const out: InviteCandidate[] = [];
  const add = (id: string, raw: string, note: string) => {
    if (seen.has(id)) return;
    seen.add(id);
    const name = shownName(raw);
    out.push({ id, name, note, named: name !== FALLBACK_RIDE_NAME });
  };
  for (const f of friends) add(f.id, f.name, tc('Friend'));
  for (const m of mates) add(m.id, m.name, togetherLabel(m.ridesTogether));
  return [...out.filter((c) => c.named), ...out.filter((c) => !c.named)];
}

/** The picker's search: names containing what was typed, ignoring case and accents. */
export function matchesSearch(name: string, query: string): boolean {
  const fold = (v: string) => v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const q = fold(query);
  return !q || fold(name).includes(q);
}
