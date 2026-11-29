// Events Found on the Web: reading public event calendars and event pages into OnMyLead events
// (the find-web-events edge function, migration 20261128100000_web_events.sql). Pure, no imports,
// so vitest covers it (app/src/core/__tests__/web-events.test.ts) and Deno runs it unchanged.
//
// Three formats, all published by sites for calendars and search engines:
//   tribe   WordPress "The Events Calendar" REST feed (/wp-json/tribe/events/v1/events)
//   ics     an iCalendar feed
//   jsonld  a page with schema.org Event data (one event, a list of them, or an @graph)
// Facebook is never read automatically; a rider pastes a Facebook link and pageMeta reads what the
// public page shows (often no date, which the rider then fills in).
//
// Strict on purpose: nothing is reviewed before riders see it, so an event needs a name, a start,
// a place that can be found on the map, and (on listings that mix in other things) one of the
// activity's words in its title. Online events, past events and recurring series are dropped.

// room58, dx1 and dealerspike: the events pages of three website platforms many Harley-Davidson and powersports
// dealers use (cdn.room58.com, dx1app.com, Dealer Spike's --xlistevents pages). Their events are read from the page itself, at the
// dealer's own address from its schema.org MotorcycleDealer block unless the event names another.
export type SourceKind = 'tribe' | 'ics' | 'jsonld' | 'room58' | 'dx1' | 'dealerspike';

export type WebSource = { id: string; name: string; url: string; kind: SourceKind; activity: string; keywords: string[]; state?: string | null };

/** A time exactly (ISO with zone), or a wall-clock time at the event's place (zone worked out later). */
export type Moment = { iso: string } | { wall: string; tz: string | null };

export type Found = {
  key: string;
  title: string;
  details: string;
  starts: Moment;
  ends: Moment | null;
  allDay: boolean;
  location_name: string;
  location_address: string;
  lat: number | null;
  lng: number | null;
  state: string | null;
  website_url: string | null;
  source_url: string;
  source_site: string;
  activity: string;
  image_url: string | null;
  online: boolean;
  recurring: boolean;
};

/** What web_events_ingest takes. */
export type IngestRow = {
  key: string; title: string; details: string; starts_at: string; ends_at: string;
  location_name: string; location_address: string; lat: number; lng: number; state: string | null;
  website_url: string | null; source_url: string; source_site: string; activity: string;
};

export const USER_AGENT = 'OnMyLead-EventFinder/1.0 (+https://onmylead.com/help)';
export const MAX_PER_SOURCE = 150;
export const MAX_IMAGE_BYTES = 3 * 1024 * 1024;

// ---------------------------------------------------------------------------------------- text

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', hellip: '…', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', reg: '®', trade: '™', copy: '©' };

export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === '#') {
      const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m;
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

/** HTML to plain text: paragraphs and line breaks kept as new lines, tags and scripts dropped. */
export function plainText(html: string | null | undefined, max = 5000): string {
  if (!html) return '';
  const text = decodeEntities(
    String(html)
      .replace(/<(script|style)[\s\S]*?<\/\1>/gi, '')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|div|li|h[1-6])>/gi, '\n')
      .replace(/<[^>]+>/g, ''),
  )
    .replace(/[ \t ]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return text.length > max ? text.slice(0, max - 1).trimEnd() + '…' : text;
}

function oneLine(s: unknown, max: number): string {
  const t = plainText(typeof s === 'string' ? s : '', max * 2).replace(/\s+/g, ' ').trim();
  return t.length > max ? t.slice(0, max).trimEnd() : t;
}

export function siteName(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

function httpUrl(u: unknown, base?: string): string | null {
  if (typeof u !== 'string' || !u.trim()) return null;
  try {
    const url = new URL(decodeEntities(u.trim()), base);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString() : null;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------------------- relevance

/**
 * Titles that are never a riding event, whatever words they share with one: lessons, tours for
 * hire, business workshops, screenings, other sports and bicycles. Mirrored in SQL by
 * web_event_not_riding() (migration 20261128200000_web_events_tighter), which hid the first run's misses.
 */
export const NOT_RIDING =
  /\b(tours?|rentals?|lessons?|class(es)?|course|certification|boat|marine|yacht|bicycles?|cycling|bikepacking|mountain bik(e|es|ing)|mtb|spin|tennis|golf|texas hold'?em|poker tournament|workshops?|seminar|webinar|conference|networking|pitch|banking|startups?|investors?|premiere|screening|red carpet|soccer|football|basketball|baseball|hockey|watch party|(sc|fc) at|board of directors|board meeting)\b/;

/** Store promotions dealers list on their events pages: sales, offers and gifts with purchase. */
export const NOT_AN_EVENT =
  /\b(promotions?|gift with purchase|sales?|specials|black friday|cyber monday|offers?|financing|clearance|trade[- ]in|rebates?|giveaway|closed|holiday hours|store hours|new event|last open day|christmas (eve|day)|new year'?s (eve|day)|thanksgiving( day)?|easter( sunday)?|memorial day|labor day|independence day|\d+% off)\b/;

/** In-store filler on dealer calendars (Santa photos and open houses stay): never a ride or a meet, even as a "party" or "night out". */
export const STORE_FILLER =
  /\b(gift wrapping|paint (&|and|n|'n') sip|shopping (event|night|party|spree))\b/;

/** A promotion that is also something to ride to ("Black Friday Bike Night") stays. */
const RIDING_WORDS = /\b(rides?|run|night|rally|meet|meetup|party|show|bash|fest|festival|cruise|poker|demo|open house|bbq|cookout)\b/;

/**
 * Kept when the source lists only this activity's events (no keywords), or one of its words is in
 * the title, or two of them are in the description. Lessons, tours for hire and online events are
 * not group rides or events riders go to together.
 */
export function relevant(f: Pick<Found, 'title' | 'details' | 'online'>, keywords: string[]): boolean {
  if (f.online) return false;
  const title = ` ${f.title.toLowerCase()} `;
  if (/\b(online|virtual|webinar|livestream)\b/.test(title)) return false;
  if (STORE_FILLER.test(title)) return false;
  if (NOT_RIDING.test(title) || (NOT_AN_EVENT.test(title) && !RIDING_WORDS.test(title))) return false;
  // Store hours a dealer calendar lists as events ("open", "CLOSED").
  if (/^\s*(open|closed|open late|hours)\s*$/.test(title)) return false;
  if (!keywords.length) return true;
  const body = ` ${f.details.toLowerCase()} `;
  // "ATV" is also Atlanta Tech Village, a business campus that lists startup workshops.
  if (/atlanta tech village/.test(body) || /\batv (sylvan|buckhead|workshop)\b/.test(title)) return false;
  const words = keywords.map((k) => k.toLowerCase().trim()).filter(Boolean);
  const has = (text: string, w: string) => new RegExp(`(^|[^a-z0-9])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z0-9]|$)`).test(text);
  // "Play Off Road Trip" (a soccer playoff) isn't off-road.
  const titleWords = title.replace(/\bplay[- ]?offs?\b/g, ' ');
  if (words.some((w) => has(titleWords, w))) return true;
  return words.filter((w) => has(body, w)).length >= 2;
}

// ---------------------------------------------------------------------------------------- time

/** The main time zone of each US state (a few states span two; the larger part wins). */
const STATE_TZ: Record<string, string> = {
  AL: 'America/Chicago', AK: 'America/Anchorage', AZ: 'America/Phoenix', AR: 'America/Chicago', CA: 'America/Los_Angeles',
  CO: 'America/Denver', CT: 'America/New_York', DE: 'America/New_York', DC: 'America/New_York', FL: 'America/New_York',
  GA: 'America/New_York', HI: 'Pacific/Honolulu', ID: 'America/Boise', IL: 'America/Chicago', IN: 'America/Indiana/Indianapolis',
  IA: 'America/Chicago', KS: 'America/Chicago', KY: 'America/New_York', LA: 'America/Chicago', ME: 'America/New_York',
  MD: 'America/New_York', MA: 'America/New_York', MI: 'America/Detroit', MN: 'America/Chicago', MS: 'America/Chicago',
  MO: 'America/Chicago', MT: 'America/Denver', NE: 'America/Chicago', NV: 'America/Los_Angeles', NH: 'America/New_York',
  NJ: 'America/New_York', NM: 'America/Denver', NY: 'America/New_York', NC: 'America/New_York', ND: 'America/Chicago',
  OH: 'America/New_York', OK: 'America/Chicago', OR: 'America/Los_Angeles', PA: 'America/New_York', RI: 'America/New_York',
  SC: 'America/New_York', SD: 'America/Chicago', TN: 'America/Chicago', TX: 'America/Chicago', UT: 'America/Denver',
  VT: 'America/New_York', VA: 'America/New_York', WA: 'America/Los_Angeles', WV: 'America/New_York', WI: 'America/Chicago',
  WY: 'America/Denver', PR: 'America/Puerto_Rico',
};

export function stateTimeZone(state: string | null | undefined): string | null {
  return state ? STATE_TZ[state.toUpperCase()] ?? null : null;
}

const STATE_NAMES: Record<string, string> = {
  alabama: 'AL', alaska: 'AK', arizona: 'AZ', arkansas: 'AR', california: 'CA', colorado: 'CO', connecticut: 'CT', delaware: 'DE',
  'district of columbia': 'DC', florida: 'FL', georgia: 'GA', hawaii: 'HI', idaho: 'ID', illinois: 'IL', indiana: 'IN', iowa: 'IA',
  kansas: 'KS', kentucky: 'KY', louisiana: 'LA', maine: 'ME', maryland: 'MD', massachusetts: 'MA', michigan: 'MI', minnesota: 'MN',
  mississippi: 'MS', missouri: 'MO', montana: 'MT', nebraska: 'NE', nevada: 'NV', 'new hampshire': 'NH', 'new jersey': 'NJ',
  'new mexico': 'NM', 'new york': 'NY', 'north carolina': 'NC', 'north dakota': 'ND', ohio: 'OH', oklahoma: 'OK', oregon: 'OR',
  pennsylvania: 'PA', 'rhode island': 'RI', 'south carolina': 'SC', 'south dakota': 'SD', tennessee: 'TN', texas: 'TX', utah: 'UT',
  vermont: 'VT', virginia: 'VA', washington: 'WA', 'west virginia': 'WV', wisconsin: 'WI', wyoming: 'WY', 'puerto rico': 'PR',
};

/** "TX", "Texas" or "texas" to "TX"; anything else null. */
export function stateCode(s: unknown): string | null {
  if (typeof s !== 'string') return null;
  const t = s.trim();
  if (/^[A-Za-z]{2}$/.test(t) && STATE_TZ[t.toUpperCase()]) return t.toUpperCase();
  return STATE_NAMES[t.toLowerCase()] ?? null;
}

/** The UTC instant of a wall-clock time ("2026-12-04T09:00") in a time zone. */
export function wallToIso(wall: string, tz: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(wall);
  if (!m) return null;
  const [y, mo, d, h, mi] = m.slice(1).map(Number);
  const guess = Date.UTC(y, mo - 1, d, h, mi);
  const offset = (t: number) => {
    try {
      const parts = new Intl.DateTimeFormat('en-US', {
        timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
      }).formatToParts(new Date(t));
      const get = (k: string) => Number(parts.find((p) => p.type === k)?.value);
      return Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute')) - t;
    } catch {
      return NaN;
    }
  };
  let t = guess - offset(guess);
  t = guess - offset(t);
  return Number.isFinite(t) ? new Date(t).toISOString() : null;
}

/** "2026-12-04", "2026-12-04T09:00", "2026-12-04T09:00:00-05:00", "2026-12-04T14:00:00Z" to a Moment. */
export function isoMoment(s: unknown, tz: string | null = null): { moment: Moment; dateOnly: boolean } | null {
  if (typeof s !== 'string') return null;
  const t = s.trim();
  let m = /^(\d{4}-\d{2}-\d{2})$/.exec(t);
  if (m) return { moment: { wall: `${m[1]}T09:00`, tz }, dateOnly: true };
  m = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})(:\d{2}(\.\d+)?)?\s*(Z|[+-]\d{2}:?\d{2})?$/i.exec(t);
  if (!m) return null;
  if (m[5]) {
    const ms = Date.parse(`${m[1]}T${m[2]}${m[3] ?? ':00'}${m[5].length === 5 ? `${m[5].slice(0, 3)}:${m[5].slice(3)}` : m[5]}`);
    return Number.isFinite(ms) ? { moment: { iso: new Date(ms).toISOString() }, dateOnly: false } : null;
  }
  return { moment: { wall: `${m[1]}T${m[2]}`, tz }, dateOnly: false };
}

/** Works out the exact times once the place (and so the state's time zone) is known. */
export function resolveTimes(f: Found, state: string | null): { starts_at: string; ends_at: string } | null {
  const fallback = stateTimeZone(state) ?? 'America/Chicago';
  const at = (m: Moment) => ('iso' in m ? m.iso : wallToIso(m.wall, m.tz ?? fallback));
  // An all-day event starts at 9 AM on its first day.
  const starts = f.allDay && 'wall' in f.starts ? wallToIso(f.starts.wall.slice(0, 10) + 'T09:00', f.starts.tz ?? fallback) : at(f.starts);
  if (!starts) return null;
  let ends = f.ends ? at(f.ends) : null;
  if (f.allDay && f.ends && 'wall' in f.ends) {
    // An all-day event ends at 5 PM on its last day.
    ends = wallToIso(f.ends.wall.slice(0, 10) + 'T17:00', f.ends.tz ?? fallback);
  } else if (f.allDay && !f.ends && 'wall' in f.starts) {
    ends = wallToIso(f.starts.wall.slice(0, 10) + 'T17:00', f.starts.tz ?? fallback);
  }
  if (!ends || Date.parse(ends) < Date.parse(starts)) ends = starts;
  return { starts_at: starts, ends_at: ends };
}

function dayOf(m: Moment): string {
  return 'iso' in m ? m.iso.slice(0, 10) : m.wall.slice(0, 10);
}

export function foundKey(site: string, id: string, starts: Moment): string {
  return `${site}|${id}|${dayOf(starts)}`.slice(0, 300);
}

// ---------------------------------------------------------------------------------------- tribe

// deno-lint-ignore no-explicit-any
type Json = any;

/** The Events Calendar REST feed: { events: [...] }. */
export function parseTribe(body: Json, src: WebSource): Found[] {
  const events: Json[] = Array.isArray(body?.events) ? body.events : [];
  const site = siteName(src.url);
  const out: Found[] = [];
  for (const e of events) {
    if (!e || e.status && e.status !== 'publish' || e.hide_from_listings) continue;
    const title = oneLine(e.title, 100);
    const tz = typeof e.timezone === 'string' && /^[A-Za-z]+\/[A-Za-z_\/-]+$/.test(e.timezone) ? e.timezone : null;
    // A real zone: the UTC times are right. "UTC+0" style: the site never set one, so the times are
    // the place's own wall clock.
    const startUtc = tz && typeof e.utc_start_date === 'string' ? isoMoment(e.utc_start_date.replace(' ', 'T') + 'Z') : null;
    const start = startUtc ?? isoMoment(typeof e.start_date === 'string' ? e.start_date.replace(' ', 'T') : '', tz);
    if (!title || !start) continue;
    const endUtc = tz && typeof e.utc_end_date === 'string' ? isoMoment(e.utc_end_date.replace(' ', 'T') + 'Z') : null;
    const end = endUtc ?? isoMoment(typeof e.end_date === 'string' ? e.end_date.replace(' ', 'T') : '', tz);
    const v = Array.isArray(e.venue) ? e.venue[0] : e.venue;
    const state = stateCode(v?.stateprovince) ?? stateCode(v?.state) ?? stateCode(v?.province);
    const country = String(v?.country ?? '').toLowerCase();
    const lat = Number(v?.geo_lat);
    const lng = Number(v?.geo_lng);
    const address = [v?.address, v?.city, state ?? v?.stateprovince, v?.zip].map((x) => oneLine(x, 80)).filter(Boolean).join(', ');
    const place = oneLine(v?.venue, 120) || [oneLine(v?.city, 60), state].filter(Boolean).join(', ');
    const image = httpUrl(e.image?.sizes?.large?.url) ?? httpUrl(e.image?.url);
    const url = httpUrl(e.url) ?? src.url;
    out.push({
      key: foundKey(site, String(e.id ?? url), start.moment),
      title,
      details: plainText(e.description),
      starts: start.moment,
      ends: end?.moment ?? null,
      allDay: !!e.all_day,
      location_name: place,
      location_address: address.slice(0, 200),
      lat: Number.isFinite(lat) && lat !== 0 ? lat : null,
      lng: Number.isFinite(lng) && lng !== 0 ? lng : null,
      state: country && !/united states|usa|^us$/.test(country) ? null : state,
      website_url: httpUrl(e.website) ?? url,
      source_url: url,
      source_site: site,
      activity: src.activity,
      image_url: image,
      online: false,
      recurring: false,
    });
  }
  return out;
}

// ---------------------------------------------------------------------------------------- ics

function icsUnescape(s: string): string {
  return s.replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1');
}

/** "20261204T090000Z", "20261204T090000" (+TZID) or "20261204" (VALUE=DATE). */
function icsMoment(value: string, params: string): { moment: Moment; dateOnly: boolean } | null {
  const tzid = /TZID=("?)([^;:"]+)\1/i.exec(params)?.[2] ?? null;
  const m = /^(\d{4})(\d{2})(\d{2})(T(\d{2})(\d{2})(\d{2})?(Z)?)?$/.exec(value.trim());
  if (!m) return null;
  const date = `${m[1]}-${m[2]}-${m[3]}`;
  if (!m[4]) return { moment: { wall: `${date}T09:00`, tz: null }, dateOnly: true };
  if (m[8]) return { moment: { iso: new Date(`${date}T${m[5]}:${m[6]}:00Z`).toISOString() }, dateOnly: false };
  return { moment: { wall: `${date}T${m[5]}:${m[6]}`, tz: tzid && /^[A-Za-z]+\/[A-Za-z_\/-]+$/.test(tzid) ? tzid : null }, dateOnly: false };
}

export function parseIcs(text: string, src: WebSource): Found[] {
  const lines = text.replace(/\r\n/g, '\n').replace(/\n[ \t]/g, '').split('\n');
  const site = siteName(src.url);
  const out: Found[] = [];
  let cur: Record<string, { value: string; params: string }> | null = null;
  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') { cur = {}; continue; }
    if (line === 'END:VEVENT') {
      if (cur) {
        const f = icsEvent(cur, src, site);
        if (f) out.push(f);
      }
      cur = null;
      continue;
    }
    if (!cur) continue;
    const m = /^([A-Z-]+)((?:;[^:]*)?):(.*)$/.exec(line);
    if (m && !(m[1] in cur)) cur[m[1]] = { params: m[2], value: m[3] };
  }
  return out;
}

function icsEvent(p: Record<string, { value: string; params: string }>, src: WebSource, site: string): Found | null {
  const title = oneLine(icsUnescape(p.SUMMARY?.value ?? ''), 100);
  const start = p.DTSTART ? icsMoment(p.DTSTART.value, p.DTSTART.params) : null;
  if (!title || !start || (p.STATUS?.value ?? '').toUpperCase() === 'CANCELLED') return null;
  let end = p.DTEND ? icsMoment(p.DTEND.value, p.DTEND.params) : null;
  if (end && end.dateOnly && 'wall' in end.moment) {
    // DTEND of an all-day event is the day after it ends.
    const d = new Date(end.moment.wall.slice(0, 10) + 'T12:00:00Z');
    d.setUTCDate(d.getUTCDate() - 1);
    end = { moment: { wall: `${d.toISOString().slice(0, 10)}T09:00`, tz: null }, dateOnly: true };
  }
  const location = icsUnescape(p.LOCATION?.value ?? '');
  const parts = location.split(',').map((s) => s.trim()).filter(Boolean);
  const geo = /^(-?\d+(\.\d+)?);(-?\d+(\.\d+)?)$/.exec(p.GEO?.value ?? '');
  const state = parts.map((x) => stateCode(x.replace(/\s+\d{5}(-\d{4})?$/, ''))).find(Boolean) ?? null;
  const url = httpUrl(p.URL?.value) ?? src.url;
  const details = plainText(icsUnescape(p.DESCRIPTION?.value ?? ''));
  return {
    key: foundKey(site, p.UID?.value || url, start.moment),
    title,
    details,
    starts: start.moment,
    ends: end?.moment ?? null,
    allDay: start.dateOnly,
    location_name: oneLine(parts[0] ?? '', 120),
    location_address: oneLine(parts.slice(1).join(', '), 200),
    lat: geo ? Number(geo[1]) : null,
    lng: geo ? Number(geo[3]) : null,
    state,
    website_url: url,
    source_url: url,
    source_site: site,
    activity: src.activity,
    image_url: httpUrl(p.ATTACH?.value && /image|\.(jpe?g|png|webp)/i.test(p.ATTACH.params + p.ATTACH.value) ? p.ATTACH.value : null),
    online: /^https?:\/\//i.test(location.trim()),
    recurring: !!p.RRULE,
  };
}

// ---------------------------------------------------------------------------------------- json-ld

/** Every schema.org Event in a page's JSON-LD blocks (lists and graphs opened up). */
export function jsonLdEvents(html: string): Json[] {
  const out: Json[] = [];
  const re = /<script[^>]*type=["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi;
  let m: RegExpExecArray | null;
  const walk = (node: Json, depth: number) => {
    if (!node || typeof node !== 'object' || depth > 6) return;
    if (Array.isArray(node)) return node.forEach((n) => walk(n, depth + 1));
    const type = ([] as string[]).concat(node['@type'] ?? []).join(' ');
    if (/(^|\s|:)(\w*Event)\b/.test(type) && !/BusinessEvent$/.test(type) && node.startDate) out.push(node);
    for (const k of ['@graph', 'itemListElement', 'item', 'mainEntity', 'subEvent']) if (node[k]) walk(node[k], depth + 1);
  };
  while ((m = re.exec(html))) {
    try {
      walk(JSON.parse(m[1].trim().replace(/^<!--|-->$/g, '')), 0);
    } catch {
      // a broken block on someone else's page: skip it
    }
  }
  return out;
}

export function parseJsonLd(html: string, pageUrl: string, src: WebSource): Found[] {
  const site = siteName(pageUrl);
  const out: Found[] = [];
  for (const e of jsonLdEvents(html)) {
    const title = oneLine(e.name, 100);
    const loc = Array.isArray(e.location) ? e.location.find((l: Json) => !/Virtual/.test(String(l?.['@type']))) ?? e.location[0] : e.location;
    const addr = typeof loc?.address === 'string' ? { streetAddress: loc.address } : loc?.address ?? {};
    const state = stateCode(addr.addressRegion);
    const country = String(typeof addr.addressCountry === 'object' ? addr.addressCountry?.name ?? '' : addr.addressCountry ?? '').toLowerCase();
    const tz = stateTimeZone(state);
    const start = isoMoment(e.startDate, tz);
    if (!title || !start) continue;
    const end = isoMoment(e.endDate, tz);
    const lat = Number(loc?.geo?.latitude);
    const lng = Number(loc?.geo?.longitude);
    const url = httpUrl(e.url, pageUrl) ?? pageUrl;
    const image = Array.isArray(e.image) ? e.image[0] : e.image;
    const status = String(e.eventStatus ?? '');
    if (/Cancelled|Postponed|MovedOnline/i.test(status)) continue;
    const address = [addr.streetAddress, addr.addressLocality, state ?? addr.addressRegion, addr.postalCode].map((x) => oneLine(x, 80)).filter(Boolean).join(', ');
    out.push({
      key: foundKey(site, url, start.moment),
      title,
      details: plainText(e.description),
      starts: start.moment,
      ends: end?.moment ?? null,
      allDay: start.dateOnly,
      location_name: oneLine(loc?.name, 120) || [oneLine(addr.addressLocality, 60), state].filter(Boolean).join(', '),
      location_address: address.slice(0, 200),
      lat: Number.isFinite(lat) && lat !== 0 ? lat : null,
      lng: Number.isFinite(lng) && lng !== 0 ? lng : null,
      state: country && !/united states|usa|^us$/.test(country) ? null : state,
      website_url: url,
      source_url: url,
      source_site: site,
      activity: src.activity,
      image_url: httpUrl(typeof image === 'object' ? image?.url : image, pageUrl),
      online: /Online/i.test(String(e.eventAttendanceMode ?? '')) || /VirtualLocation/.test(String(loc?.['@type'] ?? '')),
      recurring: false,
    });
  }
  return out;
}

// ---------------------------------------------------------------------------------------- dealer pages

type Place = { name: string; address: string; state: string | null; lat: number | null; lng: number | null };

/** The business itself (a dealer, a park, a club) from the page's schema.org block: its name, address and spot. */
export function businessPlace(html: string): Place | null {
  const re = /<script[^>]*type=["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi;
  let m: RegExpExecArray | null;
  let found: Place | null = null;
  const walk = (node: Json, depth: number) => {
    if (found || !node || typeof node !== 'object' || depth > 5) return;
    if (Array.isArray(node)) return node.forEach((n) => walk(n, depth + 1));
    const type = ([] as string[]).concat(node['@type'] ?? []).join(' ');
    const addr = typeof node.address === 'object' && !Array.isArray(node.address) ? node.address : null;
    if (/Dealer|Store|LocalBusiness|Organization|Park|Place|SportsClub|AutomotiveBusiness/i.test(type) && addr?.addressLocality) {
      const state = stateCode(addr.addressRegion);
      const lat = Number(node.geo?.latitude);
      const lng = Number(node.geo?.longitude);
      found = {
        name: oneLine(node.name, 120),
        address: [addr.streetAddress, addr.addressLocality, state ?? addr.addressRegion, addr.postalCode].map((x: unknown) => oneLine(x, 80)).filter(Boolean).join(', ').slice(0, 200),
        state,
        lat: Number.isFinite(lat) && lat !== 0 ? lat : null,
        lng: Number.isFinite(lng) && lng !== 0 ? lng : null,
      };
      return;
    }
    if (node['@graph']) walk(node['@graph'], depth + 1);
  };
  while ((m = re.exec(html)) && !found) {
    try {
      walk(JSON.parse(m[1].trim().replace(/^<!--|-->$/g, '')), 0);
    } catch {
      // a broken block: skip it
    }
  }
  return found ?? vcardPlace(html);
}

/** The dealer's address from the hCard in its page header, for sites with no schema.org block. */
function vcardPlace(html: string): Place | null {
  const card = /class=["']vcard["'][\s\S]{0,1500}/.exec(html)?.[0];
  if (!card) return null;
  const part = (cls: string) => plainText(new RegExp(`class=["'](?:[\\w-]+ )*${cls}["'][^>]*>([\\s\\S]*?)</(?:div|span)>`).exec(card)?.[1] ?? '', 120).replace(/\s+/g, ' ').trim();
  const city = part('locality');
  const name = part('fn org') || part('org') || part('fn');
  if (!city || !name) return null;
  const state = stateCode(/class=["']region["'][^>]*title=["']([^"']+)["']/.exec(card)?.[1] ?? part('region'));
  return {
    name: oneLine(name, 120),
    address: [part('street-address'), city, state, part('postal-code')].filter(Boolean).join(', ').slice(0, 200),
    state, lat: null, lng: null,
  };
}

const MONTHS: Record<string, number> = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };
const pad = (n: number) => String(n).padStart(2, '0');

function clock(h: string, mi: string | undefined, ap: string): string {
  let hour = Number(h) % 12;
  if (/p/i.test(ap)) hour += 12;
  return `${pad(hour)}:${mi ?? '00'}`;
}

/**
 * The dates on a dealer page: "December 30, 2026 6:30PM - 9:30PM", "Friday, Dec 25, 2026",
 * "Friday, Nov 27, 2026 - Saturday, Nov 28, 2026" with a separate "All Day" or "6:00 PM - 9:00 PM".
 */
export function dealerDates(when: string, times = ''): { start: string; end: string | null; allDay: boolean } | null {
  const days = [...when.matchAll(/([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})/g)]
    .map((m) => ({ mo: MONTHS[m[1].toLowerCase().slice(0, 4) === 'sept' ? 'sept' : m[1].toLowerCase().slice(0, 3)], d: Number(m[2]), y: Number(m[3]) }))
    .filter((x) => x.mo && x.d >= 1 && x.d <= 31);
  if (!days.length) return null;
  const day = (x: { y: number; mo: number; d: number }) => `${x.y}-${pad(x.mo)}-${pad(x.d)}`;
  const clocks = [...`${when} ${times}`.matchAll(/(\d{1,2})(?::(\d{2}))?\s*([ap])\.?m\.?/gi)].map((m) => clock(m[1], m[2], m[3]));
  const first = day(days[0]);
  const last = day(days[days.length - 1]);
  if (!clocks.length) return { start: `${first}T09:00`, end: last !== first ? `${last}T17:00` : null, allDay: true };
  return { start: `${first}T${clocks[0]}`, end: clocks[1] ? `${last}T${clocks[1]}` : last !== first ? `${last}T17:00` : null, allDay: false };
}

function dealerFound(o: {
  title: string; details: string; when: { start: string; end: string | null; allDay: boolean }; place: Place | null;
  url: string; pageUrl: string; image: string | null; src: WebSource; id: string;
}): Found {
  const site = siteName(o.pageUrl);
  const state = o.place?.state ?? stateCode(o.src.state) ?? null;
  const tz = stateTimeZone(state);
  const starts: Moment = { wall: o.when.start, tz };
  return {
    key: foundKey(site, o.id, starts),
    title: o.title,
    details: o.details,
    starts,
    ends: o.when.end ? { wall: o.when.end, tz } : null,
    allDay: o.when.allDay,
    location_name: o.place?.name || o.src.name,
    location_address: o.place?.address ?? '',
    lat: o.place?.lat ?? null,
    lng: o.place?.lng ?? null,
    state,
    website_url: o.url,
    source_url: o.url,
    source_site: site,
    activity: o.src.activity,
    image_url: o.image,
    online: false,
    recurring: false,
  };
}

const textOf = (html: string | undefined, max = 5000) => plainText(html ?? '', max).replace(/\s+\n/g, '\n').trim();

/** A Room58 dealer site's /events page. */
export function parseRoom58(html: string, pageUrl: string, src: WebSource): Found[] {
  const place = businessPlace(html);
  const out: Found[] = [];
  for (const block of html.split(/class="eventsList-list-item"/).slice(1)) {
    const title = oneLine(/eventsList-list-title"[^>]*>([\s\S]*?)<\/h3>/.exec(block)?.[1], 100);
    const href = /href="(\/event\/(\d+)[^"]*)"/.exec(block);
    const when = dealerDates(plainText(/eventsList-list-title-date"[^>]*>([\s\S]*?)<\/p>/.exec(block)?.[1] ?? '', 300));
    if (!title || !when) continue;
    const url = httpUrl(href?.[1], pageUrl) ?? pageUrl;
    out.push(dealerFound({
      title, when, place, url, pageUrl, src, id: title.toLowerCase(),
      details: textOf(/eventsList-list-item-content"[^>]*>\s*<p>([\s\S]*?)<\/p>/.exec(block)?.[1]),
      image: httpUrl(/eventsList-list-item-img"[^>]*>\s*<img[^>]+src="([^"]+)"/.exec(block)?.[1]?.replace(/^\/\//, 'https://'), pageUrl),
    }));
  }
  return out;
}

/** A DX1 dealer site's Events Calendar page (?view=list). */
export function parseDx1(html: string, pageUrl: string, src: WebSource): Found[] {
  const site = businessPlace(html);
  const out: Found[] = [];
  for (const block of html.split(/<li class="event-item/).slice(1)) {
    const title = oneLine(/class="event-title[^"]*"[^>]*>([\s\S]*?)<\/h3>/.exec(block)?.[1]?.replace(/<!--[\s\S]*?-->/g, ''), 100);
    const detail = /<i>When:<\/i><\/strong>\s*<span[^>]*>([\s\S]*?)<\/span>\s*<strong[^>]*><\/strong>\s*<span[^>]*>([\s\S]*?)<\/span>/.exec(block);
    const when = detail ? dealerDates(plainText(detail[1], 200), plainText(detail[2], 100)) : null;
    if (!title || !when) continue;
    const loc = /<i>Location:<\/i><\/strong>([\s\S]*?)<\/div>/.exec(block)?.[1] ?? '';
    const spans = [...loc.matchAll(/<span[^>]*>([\s\S]*?)<\/span>/g)].map((m) => plainText(m[1], 200).replace(/\s+/g, ' ').trim()).filter(Boolean);
    const here = spans.length ? spans[0] : '';
    // The event's own place when it isn't the dealer's (a ride starting from a bar, a rally).
    const elsewhere = here && site && here.toLowerCase() !== site.name.toLowerCase() && !spans.slice(1).join(' ').includes(site.address.split(',')[0]);
    const lastLine = spans[spans.length - 1] ?? '';
    const place: Place | null = elsewhere
      ? { name: here.slice(0, 120), address: spans.slice(1).join(', ').slice(0, 200), state: stateCode(/([A-Za-z ]+)\s+\d{5}/.exec(lastLine)?.[1]?.trim()), lat: null, lng: null }
      : site;
    out.push(dealerFound({
      title, when, place, url: pageUrl, pageUrl, src, id: title.toLowerCase(),
      details: textOf(/<strong><i>Overview: <\/i><\/strong>([\s\S]*?)<\/div><\/div>/.exec(block)?.[1]),
      image: (() => {
        const u = /<img[^>]+src="([^"]+)"/.exec(block)?.[1]?.replace(/^\/\//, 'https://');
        return u && !/defaultproductimage/.test(u) ? httpUrl(u, pageUrl) : null;
      })(),
    }));
  }
  return out;
}

/** A Dealer Spike dealer site's event list (the "--xlistevents" page). */
export function parseDealerSpike(html: string, pageUrl: string, src: WebSource): Found[] {
  const place = businessPlace(html);
  const out: Found[] = [];
  for (const block of html.split(/class=['"]event-item(?: [\w -]*)?['"]/).slice(1)) {
    const link = /<h3>\s*<a href=['"]([^'"]+)['"][^>]*>([\s\S]*?)<\/a>/.exec(block);
    const title = oneLine(link?.[2], 100);
    const when = dealerDates(plainText(/class=['"]event-time['"][^>]*>([\s\S]*?)<\/div>/.exec(block)?.[1] ?? '', 300));
    if (!title || !when) continue;
    const id = /[?&]id=(\d+)/.exec(link?.[1] ?? '')?.[1];
    const url = id ? `${new URL(pageUrl).origin}/default.asp?page=xlistevents&id=${id}` : pageUrl;
    out.push(dealerFound({
      title, when, place, url, pageUrl, src, id: title.toLowerCase(),
      details: textOf(/class=['"]short-desc['"][^>]*>([\s\S]*?)<\/span>/.exec(block)?.[1]),
      image: httpUrl(/class=['"]event-image['"][^>]*>\s*(?:<a[^>]*>)?\s*<img[^>]+src=['"]([^'"]+)['"]/.exec(block)?.[1]?.replace(/^\/\//, 'https://'), pageUrl),
    }));
  }
  return out;
}

// ---------------------------------------------------------------------------------------- one link

/** What a pasted event link shows: its schema.org event if it has one, else its Open Graph tags. */
export type LinkPreview = {
  url: string; site: string; title: string; details: string; image_url: string | null;
  starts_at: string | null; ends_at: string | null; location_name: string; location_address: string;
  lat: number | null; lng: number | null; state: string | null;
  facebook: boolean;
};

function meta(html: string, name: string): string | null {
  const re = new RegExp(`<meta[^>]+(?:property|name)=["']${name.replace(/[.:]/g, '\\$&')}["'][^>]*>`, 'i');
  const tag = re.exec(html)?.[0];
  const content = tag ? /content=["']([^"']*)["']/i.exec(tag)?.[1] : null;
  return content ? decodeEntities(content).trim() || null : null;
}

export function isFacebook(url: string): boolean {
  return /(^|\.)(facebook\.com|fb\.me|fb\.com)$/i.test(siteName(url).replace(/^m\./, ''));
}

export function pageMeta(html: string, url: string, activity: string): LinkPreview {
  const src: WebSource = { id: '', name: '', url, kind: 'jsonld', activity, keywords: [] };
  const ev = parseJsonLd(html, url, src)[0];
  const times = ev ? resolveTimes(ev, ev.state) : null;
  const title = ev?.title || oneLine(meta(html, 'og:title') ?? /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] ?? '', 100);
  return {
    url,
    site: siteName(url),
    title: title.replace(/\s*\|\s*Facebook$/i, ''),
    details: ev?.details || plainText(meta(html, 'og:description') ?? meta(html, 'description') ?? ''),
    image_url: ev?.image_url ?? httpUrl(meta(html, 'og:image'), url),
    starts_at: times?.starts_at ?? null,
    ends_at: times?.ends_at ?? null,
    location_name: ev?.location_name ?? '',
    location_address: ev?.location_address ?? '',
    lat: ev?.lat ?? null,
    lng: ev?.lng ?? null,
    state: ev?.state ?? null,
    facebook: isFacebook(url),
  };
}

// ---------------------------------------------------------------------------------------- places

/** The text to look up on the map for an event without coordinates, or null when there's too little. */
export function geocodeQuery(f: Pick<Found, 'location_name' | 'location_address' | 'state'>): string | null {
  const addr = f.location_address.trim();
  const q = addr && /\d|,/.test(addr) ? addr : [f.location_name, addr, f.state].filter((x) => x && x.trim()).join(', ');
  // A bare state, or one word with no state, isn't a place.
  if (q.length < 4 || (!/,/.test(q) && !f.state)) return null;
  return q.slice(0, 300);
}

/** "Constableville, NY" from "4591 Kraeger Rd, Constableville, NY, 13325": the town of an address, or null. */
export function townOf(query: string): string | null {
  const m = /(?:^|,)\s*([A-Za-z][A-Za-z .'-]{1,40}),\s*([A-Z]{2})(?:,?\s*\d{5}(?:-\d{4})?)?\s*$/.exec(query);
  return m && stateCode(m[2]) ? `${m[1].trim()}, ${m[2]}` : null;
}

/** Two-letter state from an OpenStreetMap or Mapbox place answer. */
export function stateFromGeocoder(o: Json): string | null {
  const iso = o?.address?.['ISO3166-2-lvl4'] ?? o?.properties?.context?.region?.region_code_full;
  if (typeof iso === 'string' && /^US-[A-Z]{2}$/.test(iso)) return iso.slice(3);
  return stateCode(o?.address?.state) ?? stateCode(o?.properties?.context?.region?.region_code) ?? null;
}

// ---------------------------------------------------------------------------------------- the run

/** A found event ready for the database, or why it isn't. */
export function toIngestRow(f: Found, at: { lat: number; lng: number; state: string | null } | null, now: Date = new Date()):
  { ok: true; row: IngestRow } | { ok: false; reason: string } {
  if (f.online) return { ok: false, reason: 'online' };
  if (f.recurring) return { ok: false, reason: 'repeats every week or month' };
  const lat = f.lat ?? at?.lat ?? null;
  const lng = f.lng ?? at?.lng ?? null;
  if (lat == null || lng == null) return { ok: false, reason: 'place not found on the map' };
  if (!f.location_name) return { ok: false, reason: 'no place' };
  const state = f.state ?? at?.state ?? null;
  const times = resolveTimes(f, state);
  if (!times) return { ok: false, reason: 'no date' };
  if (Date.parse(times.ends_at) < now.getTime()) return { ok: false, reason: 'over' };
  return {
    ok: true,
    row: {
      key: f.key, title: f.title, details: f.details, starts_at: times.starts_at, ends_at: times.ends_at,
      location_name: f.location_name, location_address: f.location_address, lat, lng, state,
      website_url: f.website_url, source_url: f.source_url, source_site: f.source_site, activity: f.activity,
    },
  };
}

/** The feed address to read: tribe feeds only ask for upcoming events, 50 at a time. */
export function feedUrl(src: WebSource, page = 1, now: Date = new Date()): string {
  if (src.kind !== 'tribe') return src.url;
  const u = new URL(src.url);
  u.searchParams.set('start_date', now.toISOString().slice(0, 10));
  u.searchParams.set('per_page', '50');
  u.searchParams.set('page', String(page));
  return u.toString();
}

/** Does robots.txt let anyone ("User-agent: *") read this path? Unknown or unreadable: yes. */
export function robotsAllows(robots: string | null, url: string): boolean {
  if (!robots) return true;
  let path: string;
  try {
    const u = new URL(url);
    path = u.pathname + u.search;
  } catch {
    return false;
  }
  const rules: { allow: boolean; pattern: string }[] = [];
  let mine = false;
  let inGroup = false;
  for (const raw of robots.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, '').trim();
    const m = /^([A-Za-z-]+)\s*:\s*(.*)$/.exec(line);
    if (!m) continue;
    const field = m[1].toLowerCase();
    if (field === 'user-agent') {
      if (!inGroup) mine = false;
      inGroup = true;
      if (m[2].trim() === '*') mine = true;
      continue;
    }
    inGroup = false;
    if (mine && (field === 'allow' || field === 'disallow') && m[2]) rules.push({ allow: field === 'allow', pattern: m[2].trim() });
  }
  let best: { allow: boolean; len: number } | null = null;
  for (const r of rules) {
    const re = new RegExp('^' + r.pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\\\$$/, '$'));
    if (re.test(path) && (!best || r.pattern.length > best.len || (r.pattern.length === best.len && r.allow))) {
      best = { allow: r.allow, len: r.pattern.length };
    }
  }
  return best ? best.allow : true;
}

/** The photo's file name inside the event's folder in event-photos. */
export function photoName(eventId: string, contentType: string, token: string): string | null {
  const ext = /png/i.test(contentType) ? 'png' : /webp/i.test(contentType) ? 'webp' : /jpe?g/i.test(contentType) ? 'jpg' : null;
  const clean = token.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 24);
  if (!ext || clean.length < 12 || !/^[0-9a-f-]{36}$/i.test(eventId)) return null;
  return `${eventId}/web-${clean}.${ext}`;
}
