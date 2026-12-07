/**
 * Ride roles as riders see them: who leads, who rides at the rear, and what each person can
 * change on the roster. Mirrors hand_off_ride and set_tail_gunner in the database, which have
 * the final say.
 */
import { rideLeaderIds } from './chat';

import { tc } from './i18n';
export type RosterRole = 'organizer' | 'co_organizer' | 'leader' | 'sweep' | 'rider';
type Member = { user_id: string; status: string; role: RosterRole | string };

/** The rider at the rear. The database role is 'sweep'; the app calls it "Tail gunner". */
export function tailGunnerId(members: Member[]): string | null {
  return members.find((m) => m.status === 'joined' && m.role === 'sweep')?.user_id ?? null;
}

export const ROLE_LABEL: Record<RosterRole, string> = {
  organizer: 'Organizer',
  co_organizer: 'Co-Organizer',
  leader: 'Leader',
  sweep: 'Tail Gunner',
  rider: 'Rider',
};

/**
 * What a hand-off does. The organizer gives away the whole ride; a rider who was given the
 * Leader role hands over just the lead. Anyone else can't hand off.
 */
export type HandOff = 'ride' | 'lead' | null;

export type RosterActions = {
  /** Hand this rider the ride or the lead. */
  handOff: HandOff;
  /** Make this rider the Leader while you stay organizer (organizers and co-organizers). */
  leader: boolean;
  /** Make this rider the tail gunner, or clear it. */
  tailGunner: boolean;
};

const NONE: RosterActions = { handOff: null, leader: false, tailGunner: false };

/** What `me` can do to `target` on this ride's roster. */
export function rosterActions(
  members: Member[],
  organizerId: string | null | undefined,
  me: string | null | undefined,
  targetId: string,
  rideOver = false,
): RosterActions {
  if (!me || rideOver || me === targetId) return NONE;
  const mine = members.find((m) => m.user_id === me && m.status === 'joined');
  const target = members.find((m) => m.user_id === targetId && m.status === 'joined');
  if (!mine || !target) return NONE;

  const isOrganizer = organizerId === me;
  const isManager = isOrganizer || mine.role === 'co_organizer';
  const leads = rideLeaderIds(members, organizerId).includes(me);
  const handOff: HandOff = isOrganizer ? 'ride' : mine.role === 'leader' ? 'lead' : null;
  // Handing the lead to someone who already leads changes nothing.
  const handOffUseful = handOff === 'ride' || (handOff === 'lead' && target.role !== 'leader');

  return {
    handOff: handOffUseful ? handOff : null,
    leader: isManager && target.role !== 'organizer' && target.role !== 'co_organizer',
    tailGunner: (isManager || leads) && (target.role === 'rider' || target.role === 'sweep'),
  };
}

/**
 * Whether `me` can take `target` off the ride (remove_ride_member in the database has the final
 * say): for riders who went home without tapping Leave Ride and still show on the ride. The
 * organizer can remove anyone but themselves; a co-organizer or a rider given the Leader role can
 * remove riders and the tail gunner. Never the organizer, never yourself, never once it's over.
 */
export function canRemoveRider(
  members: Member[],
  organizerId: string | null | undefined,
  me: string | null | undefined,
  targetId: string,
  rideOver = false,
): boolean {
  if (!me || rideOver || me === targetId || targetId === organizerId) return false;
  const target = members.find((m) => m.user_id === targetId && ['joined', 'pending', 'waitlisted', 'invited'].includes(m.status));
  if (!target) return false;
  if (organizerId === me) return true;
  const mine = members.find((m) => m.user_id === me && m.status === 'joined');
  if (!mine || (mine.role !== 'co_organizer' && mine.role !== 'leader')) return false;
  return target.role === 'rider' || target.role === 'sweep';
}

/**
 * Whether `me` can pass the lead to `targetId` from Ride Mode by tapping their dot (pass_ride_lead
 * in the database has the final say). Whoever leads now can, and so can the organizer and
 * co-organizers at any time. Only the lead moves: the organizer stays the organizer. Never to
 * someone who already leads alone, someone who hasn't joined, or once the ride is over.
 */
export function canPassLead(
  members: Member[],
  organizerId: string | null | undefined,
  me: string | null | undefined,
  targetId: string,
  rideOver = false,
): boolean {
  if (!me || rideOver) return false;
  const joined = (id: string) => members.find((m) => m.user_id === id && m.status === 'joined');
  if (!joined(targetId) && targetId !== organizerId) return false;
  const leaders = rideLeaderIds(members, organizerId);
  const mine = joined(me);
  const manager = organizerId === me || mine?.role === 'co_organizer';
  if (!leaders.includes(me) && !manager) return false;
  // Handing the lead to the one rider who already has it changes nothing.
  return !(leaders.length === 1 && leaders[0] === targetId);
}

/** The confirmation before passing the lead, so a stray tap on a dot while riding can't do it. */
export function passLeadPrompt(name: string, toOrganizer: boolean): { title: string; message: string; confirm: string } {
  return {
    title: tc('Make {name} the Leader?', { name }),
    message: toOrganizer
      ? tc('{name} leads again from here: their dot turns blue and moves to the front of the rider line, and messages to the leader go to them.', { name })
      : tc('{name} leads from here: their dot turns blue and moves to the front of the rider line, and messages to the leader go to them. The organizer stays the organizer.', { name }),
    confirm: 'Make Leader',
  };
}

/** The confirmation before taking a rider off the ride. */
export function removePrompt(name: string): { title: string; message: string; confirm: string } {
  return {
    title: tc('Remove {name} from the ride?', { name }),
    message: tc('{name} comes off the ride and the map, and their location stops sharing with the group. They get a notification and can join again.', { name }),
    confirm: 'Remove',
  };
}

/** The confirmation for a hand-off, in the leader's words. */
export function handOffPrompt(kind: Exclude<HandOff, null>, name: string): { title: string; message: string; confirm: string } {
  return kind === 'ride'
    ? {
        title: tc('Give the ride to {name}?', { name }),
        message: tc('{name} becomes the organizer and leader. You stay on the ride as a rider and can\'t undo this yourself.', { name }),
        confirm: 'Give Ride',
      }
    : {
        title: tc('Hand the lead to {name}?', { name }),
        message: tc('{name} leads from here, and messages to the leader go to them. You stay on the ride as a rider.', { name }),
        confirm: 'Hand Off',
      };
}

/** Turn a hand-off or tail gunner error into something a rider can act on. */
export function friendlyRoleError(message: string): string {
  if (/hand_off_ride|set_tail_gunner/.test(message) && /could not find|schema cache|does not exist/i.test(message)) {
    return tc('Handing off the ride and picking a tail gunner aren’t switched on yet.');
  }
  if (/pass_ride_lead/.test(message) && /could not find|schema cache|does not exist/i.test(message)) {
    return tc('Passing the lead from Group Ride isn’t switched on yet.');
  }
  if (/already lead/i.test(message)) return tc('They’re already leading.');
  if (/only the leader can pass/i.test(message)) return tc('Only the leader can pass the lead.');
  if (/joined the ride first/i.test(message)) return tc('They need to join the ride first.');
  if (/ride is over/i.test(message)) return tc('This ride is over, so roles can’t change.');
  if (/only the leader/i.test(message)) return tc('Only the leader can do that.');
  if (/remove_ride_member/.test(message) && /could not find|schema cache|does not exist/i.test(message)) {
    return tc('Removing riders isn’t switched on yet.');
  }
  if (/only the organizer or leader can remove/i.test(message)) return tc('Only the organizer or leader can remove riders.');
  if (/only the organizer can remove/i.test(message)) return tc('Only the organizer can remove a co-organizer or leader.');
  if (/organizer can.t be removed/i.test(message)) return tc('The organizer can’t be removed.');
  if (/isn.t on this ride/i.test(message)) return tc('They’re already off the ride.');
  if (/can.t also be tail gunner/i.test(message)) return tc('The leader and organizers ride up front, so pick another rider for tail gunner.');
  return message;
}
