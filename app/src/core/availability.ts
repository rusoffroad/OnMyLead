import { coreLocale, tc } from './i18n';

/**
 * Riding Availability (5.0, Chris 2026-12-07): "Add a spot on the home page to set your riding
 * availability status ... change it after a certain date and time ... keep it on all the time."
 *
 * A rider switches on Available to Ride from Home, until a time they pick (then it turns itself
 * off) or Always On. Friends and riders they know see it (migration
 * 20261207520000_riding_availability.sql holds who-sees-what; never a location). Free on every plan:
 * it only helps riders find each other for a ride, like Out Riding and messages.
 *
 * This file holds the choices and the words; it's pure so it's tested without a phone.
 */

/** My status as the database keeps it: `until` null = Always On. */
export type MyAvailability = { until: string | null; setAt: string };

/** A friend or rider I know who is Available to Ride now. */
export type AvailableRider = { userId: string; name: string; photoUrl: string | null; until: string | null; setAt: string };

export type UntilChoice = 'tonight' | 'tomorrow' | 'weekend' | 'pick' | 'always';

/** The choices in the sheet, in order. Through the Weekend is picked first: most rides are then. */
export const UNTIL_CHOICES: { value: UntilChoice; title: string }[] = [
  { value: 'tonight', title: 'Tonight' },
  { value: 'tomorrow', title: 'Through Tomorrow' },
  { value: 'weekend', title: 'Through the Weekend' },
  { value: 'pick', title: 'Pick a Date and Time' },
  { value: 'always', title: 'Always On' },
];
export const DEFAULT_UNTIL: UntilChoice = 'weekend';

/** The furthest ahead a rider can pick (the database refuses more than a year). */
export const MAX_DAYS_AHEAD = 365;

/** 11:59 PM on the day `days` after `now` (local time). */
function endOfDay(now: Date, days: number): Date {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, 23, 59, 0, 0);
  return d;
}

/**
 * When a choice ends, as a Date (null = Always On). Tonight is 11:59 PM today; Through the Weekend is
 * 11:59 PM this Sunday (today if it's Sunday). `picked` is the day and time for Pick a Date and Time.
 */
export function untilFor(choice: UntilChoice, now: Date, picked?: Date | null): Date | null {
  switch (choice) {
    case 'always':
      return null;
    case 'tonight':
      return endOfDay(now, 0);
    case 'tomorrow':
      return endOfDay(now, 1);
    case 'weekend':
      return endOfDay(now, (7 - now.getDay()) % 7);
    case 'pick':
      return picked ?? null;
  }
}

/** Why a picked time can't be used, or null when it's fine. */
export function pickedProblem(picked: Date | null, now: Date): string | null {
  if (!picked) return tc('Pick a day and a time.');
  if (picked.getTime() <= now.getTime() + 60_000) return tc('Pick a time later than now.');
  if (picked.getTime() > now.getTime() + MAX_DAYS_AHEAD * 86_400_000) return tc('Pick a time within a year.');
  return null;
}

/** Is it on right now? */
export function isAvailable(me: MyAvailability | null | undefined, now = Date.now()): boolean {
  if (!me) return false;
  return me.until == null || Date.parse(me.until) > now;
}

const sameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

/**
 * How long it stays on, short: "Always On", "Until Tonight", "Through Sun", "Until 6 PM",
 * "Until Sat 6 PM", "Through Dec 24", "Until Dec 24 6 PM". Ended ones say "Ended".
 */
export function untilLabel(until: string | null, now = Date.now()): string {
  if (until == null) return tc('Always On');
  const end = new Date(until);
  if (end.getTime() <= now) return tc('Ended');
  const today = new Date(now);
  const lastMinute = end.getHours() === 23 && end.getMinutes() === 59;
  const days = Math.round((new Date(end.getFullYear(), end.getMonth(), end.getDate()).getTime()
    - new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime()) / 86_400_000);
  const day = days < 7
    ? end.toLocaleDateString(coreLocale(), { weekday: 'short' })
    : end.toLocaleDateString(coreLocale(), { month: 'short', day: 'numeric' });
  const time = end.toLocaleTimeString(coreLocale(), { hour: 'numeric', minute: end.getMinutes() ? '2-digit' : undefined });
  if (sameDay(end, today)) return lastMinute ? tc('Until Tonight') : tc('Until {time}', { time });
  if (lastMinute) return tc('Through {day}', { day });
  return tc('Until {day} {time}', { day, time });
}

/** The Home row's second line for my own status. */
export function myStatusLine(me: MyAvailability | null | undefined, now = Date.now()): string {
  if (!isAvailable(me, now)) return tc('Let friends know you’re free to ride.');
  return untilLabel(me!.until, now);
}

/** Read the database row (or nothing) into my status. */
export function parseMine(row: unknown): MyAvailability | null {
  const r = (Array.isArray(row) ? row[0] : row) as { available_until?: string | null; set_at?: string } | null | undefined;
  if (!r || typeof r !== 'object' || !r.set_at) return null;
  return { until: r.available_until ?? null, setAt: r.set_at };
}

/** Read available_riders() rows: drop junk and ended ones, newest first. */
export function parseAvailableRiders(rows: unknown, now = Date.now()): AvailableRider[] {
  if (!Array.isArray(rows)) return [];
  const out: AvailableRider[] = [];
  for (const r of rows as Record<string, unknown>[]) {
    if (!r || typeof r.user_id !== 'string' || typeof r.set_at !== 'string') continue;
    const until = typeof r.available_until === 'string' ? r.available_until : null;
    if (until && Date.parse(until) <= now) continue;
    out.push({
      userId: r.user_id,
      name: typeof r.display_name === 'string' && r.display_name.trim() ? r.display_name.trim() : 'Rider',
      photoUrl: typeof r.photo_url === 'string' ? r.photo_url : null,
      until,
      setAt: r.set_at,
    });
  }
  return out.sort((a, b) => Date.parse(b.setAt) - Date.parse(a.setAt));
}

/** "2 Friends Available", "1 Friend Available", or nothing. */
export function friendsAvailableLabel(n: number): string | null {
  if (n <= 0) return null;
  return n === 1 ? tc('1 Friend Available') : tc('{n} Friends Available', { n });
}

/**
 * The small counts on the Home row: friends out riding now (Out Riding, folded in from the old Out
 * Riding Now section, Chris 2026-12-07) and friends available. One count reads in full ("2 Friends
 * Riding Now"); both together are short ("2 Riding Now", "3 Available") so they fit.
 */
export function rowCounts(available: number, out: number): { text: string; tone: 'out' | 'available' }[] {
  const list: { text: string; tone: 'out' | 'available' }[] = [];
  const both = available > 0 && out > 0;
  if (out > 0) {
    list.push({ tone: 'out', text: both ? tc('{n} Riding Now', { n: out }) : out === 1 ? tc('1 Friend Riding Now') : tc('{n} Friends Riding Now', { n: out }) });
  }
  if (available > 0) list.push({ tone: 'available', text: both ? tc('{n} Available', { n: available }) : friendsAvailableLabel(available)! });
  return list;
}

/** The database doesn't have Riding Availability yet (before the server update). */
export function availabilityNotSwitchedOn(message: string | null | undefined, code?: string | null): boolean {
  if (code === 'PGRST202' || code === '42883' || code === '42P01') return true;
  return /could not find the function|does not exist/i.test(message ?? '');
}
