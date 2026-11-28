/**
 * Events Found on the Web (Chris 2026-11-28). A nightly finder (supabase/functions/find-web-events)
 * saves public events for every activity from event calendars and listings, and riders can paste an
 * event link (Facebook or any event page). They show in Events like any event, tagged Found on the
 * Web, with a note to double check details with the organizer and a link to where they were found.
 * Any rider can create a group ride for one; riders who don't want them turn them off.
 *
 * The rules every device shares. Pure, unit tested (core/__tests__/web-events.test.ts).
 */

import { tc } from './i18n';

export type EventSource = 'rider' | 'web' | 'link';

/** The rider's switch (synced to their account): "off" hides events found on the web. */
export const WEB_EVENTS_KEY = 'events.webFound.v1';

export function webEventsOn(stored: string | null | undefined): boolean {
  return stored !== 'off';
}

/** Found on the web (by the finder or a pasted link), and nobody has claimed it yet. */
export function isFound(e: { source?: string | null } | null | undefined): boolean {
  return e?.source === 'web' || e?.source === 'link';
}

export const FOUND_TAG = 'Found on the Web';

/** The note on every found event. */
export function foundNote(): string {
  return tc('Found on the web. Double check the dates and details with the organizer before you go.');
}

/**
 * "From lightningcustoms.com", or "From Facebook". With a photo (copied from the listing) it credits
 * both: "Photo and details from lightningcustoms.com".
 */
export function foundFrom(site: string | null | undefined, withPhoto = false): string | null {
  const s = site?.trim().replace(/^www\./, '');
  if (!s) return null;
  return withPhoto ? tc('Photo and details from {site}', { site: s }) : tc('From {site}', { site: s });
}

/**
 * The New Ride link for "Create a Group Ride for This Event": the ride is added to the event, its
 * meeting point starts at the event's place, and its name and day start from the event's.
 */
export function rideForEventHref(e: {
  id: string; title: string; starts_at: string; location_name: string; lat: number | null; lng: number | null; state: string | null;
}): string {
  const q = new URLSearchParams({ type: 'public', event: e.id, name: e.title.slice(0, 60) });
  const start = Date.parse(e.starts_at);
  if (Number.isFinite(start) && start > Date.now()) q.set('day', String(start));
  if (e.lat != null && e.lng != null) {
    q.set('spot', e.location_name.slice(0, 120));
    q.set('lat', String(e.lat));
    q.set('lng', String(e.lng));
    if (e.state) q.set('state', e.state);
  }
  return `/ride/new?${q.toString()}`;
}

/** The day a New Ride link asks for (local midnight), if it is a real future day. */
export function dayFromParam(v: string | string[] | null | undefined, now: Date = new Date()): Date | null {
  const raw = Array.isArray(v) ? v[0] : v;
  const ms = Number(raw);
  if (!raw || !Number.isFinite(ms)) return null;
  const d = new Date(ms);
  const day = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (day < today || day.getTime() - today.getTime() > 400 * 86400000) return null;
  return day;
}

/** A pasted event link, cleaned, or null when it isn't one. */
export function cleanEventLink(text: string): string | null {
  const m = /https?:\/\/[^\s<>"']+/i.exec(text.trim()) ?? (/^(www\.|m\.)?[a-z0-9-]+(\.[a-z0-9-]+)+\/\S*$/i.test(text.trim()) ? [`https://${text.trim()}`] : null);
  if (!m) return null;
  try {
    const u = new URL(m[0].replace(/[).,]+$/, ''));
    if (!/\./.test(u.hostname)) return null;
    return u.toString();
  } catch {
    return null;
  }
}

export function isFacebookLink(url: string): boolean {
  try {
    return /(^|\.)(facebook\.com|fb\.me|fb\.com)$/i.test(new URL(url).hostname);
  } catch {
    return false;
  }
}

/** What a found event's page offers the rider, by who they are. */
export function foundActions(e: { source?: string | null; my_requests?: string[] | null }, signedIn: boolean) {
  const found = isFound(e);
  const asked = e.my_requests ?? [];
  return {
    createRide: found,
    claim: found && signedIn && !asked.includes('claim'),
    claimPending: found && asked.includes('claim'),
    remove: found && signedIn,
  };
}
