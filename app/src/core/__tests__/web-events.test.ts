import { describe, expect, it } from 'vitest';

import {
  geocodeQuery, isFacebook, pageMeta, parseIcs, parseJsonLd, parseTribe, photoName, relevant, resolveTimes, robotsAllows,
  stateCode, stateFromGeocoder, toIngestRow, wallToIso, type WebSource,
} from '../../../../supabase/functions/_shared/web-events';
import { cleanEventLink, dayFromParam, foundActions, foundFrom, isFound, rideForEventHref, webEventsOn } from '../web-events';

const src = (kind: WebSource['kind'], activity: string, url: string, keywords: string[] = []): WebSource => ({ id: 's1', name: 'Test', url, kind, activity, keywords });
const NOW = new Date('2026-11-28T15:00:00Z');

// The shape of a real Events Calendar feed (lightningcustoms.com, 2026-11-28), trimmed.
const TRIBE = {
  events: [
    {
      id: 13360, status: 'publish', url: 'https://www.lightningcustoms.com/events/chasen-cure-benefit-ride/',
      title: 'Chasen the Cure Benefit Ride', description: '<p>Chase&#8217;n the Cure Benefit Motorcycle Ride.</p><p>Live music<br />Food</p>',
      image: { url: 'https://www.lightningcustoms.com/wp-content/uploads/2026/11/ride.jpg', sizes: { large: { url: 'https://www.lightningcustoms.com/large.jpg' } } },
      all_day: false, start_date: '2026-12-05 08:00:00', end_date: '2026-12-05 17:00:00',
      utc_start_date: '2026-12-05 08:00:00', utc_end_date: '2026-12-05 17:00:00', timezone: 'UTC+0',
      website: 'https://www.facebook.com/events/1629113902191643/',
      venue: { venue: 'High Octane Saloon', address: '1072 Watson Rd', city: 'Laconia', country: 'United States', state: 'NH', stateprovince: 'NH', zip: '03246' },
    },
    {
      id: 7, status: 'publish', url: 'https://example.org/e/7', title: 'Zoned Rally', description: '', all_day: false,
      start_date: '2027-03-01 09:00:00', end_date: '2027-03-01 15:00:00',
      utc_start_date: '2027-03-01 16:00:00', utc_end_date: '2027-03-01 22:00:00', timezone: 'America/Denver',
      venue: { venue: 'Fairgrounds', city: 'Moab', stateprovince: 'Utah', country: 'United States', geo_lat: '38.57', geo_lng: '-109.55' },
    },
    { id: 8, status: 'draft', title: 'Draft', start_date: '2027-03-01 09:00:00' },
  ],
};

describe('Events Calendar feeds', () => {
  const out = parseTribe(TRIBE, src('tribe', 'motorcycle', 'https://www.lightningcustoms.com/wp-json/tribe/events/v1/events'));

  it('reads name, place, photo and links, and skips drafts', () => {
    expect(out).toHaveLength(2);
    const e = out[0];
    expect(e.title).toBe('Chasen the Cure Benefit Ride');
    expect(e.details).toBe('Chase’n the Cure Benefit Motorcycle Ride.\nLive music\nFood');
    expect(e.location_name).toBe('High Octane Saloon');
    expect(e.location_address).toBe('1072 Watson Rd, Laconia, NH, 03246');
    expect(e.state).toBe('NH');
    expect(e.image_url).toBe('https://www.lightningcustoms.com/large.jpg');
    expect(e.website_url).toBe('https://www.facebook.com/events/1629113902191643/');
    expect(e.source_url).toBe('https://www.lightningcustoms.com/events/chasen-cure-benefit-ride/');
    expect(e.key).toBe('lightningcustoms.com|13360|2026-12-05');
  });

  it('a site with no time zone gets the place’s own clock; a real zone keeps its UTC times', () => {
    const r = toIngestRow(out[0], { lat: 43.5, lng: -71.47, state: 'NH' }, NOW);
    expect(r.ok && r.row.starts_at).toBe('2026-12-05T13:00:00.000Z'); // 8 AM Eastern
    expect(r.ok && r.row.ends_at).toBe('2026-12-05T22:00:00.000Z');
    const z = toIngestRow(out[1], null, NOW);
    expect(z.ok && z.row.starts_at).toBe('2027-03-01T16:00:00.000Z');
    expect(z.ok && [z.row.lat, z.row.lng, z.row.state]).toEqual([38.57, -109.55, 'UT']);
  });

  it('needs a place on the map, and drops past events', () => {
    expect(toIngestRow(out[0], null, NOW)).toEqual({ ok: false, reason: 'place not found on the map' });
    expect(toIngestRow(out[1], null, new Date('2027-04-01T00:00:00Z'))).toEqual({ ok: false, reason: 'over' });
  });
});

describe('iCalendar feeds', () => {
  const ICS = [
    'BEGIN:VCALENDAR',
    'BEGIN:VEVENT',
    'UID:abc@club',
    'SUMMARY:Spring Trail Ride\\, Day 1',
    'DTSTART;TZID=America/Chicago:20270410T080000',
    'DTEND;TZID=America/Chicago:20270410T160000',
    'LOCATION:Hidden Falls Adventure Park\\, 7090 Spring Branch Rd\\, Marble Falls\\, TX 78654',
    'DESCRIPTION:Bring a radio.\\nAll levels wel',
    ' come.',
    'URL:https://club.example/rides/1',
    'END:VEVENT',
    'BEGIN:VEVENT',
    'SUMMARY:Monthly Meeting',
    'DTSTART;VALUE=DATE:20270115',
    'DTEND;VALUE=DATE:20270116',
    'RRULE:FREQ=MONTHLY',
    'LOCATION:Club House',
    'END:VEVENT',
    'BEGIN:VEVENT',
    'SUMMARY:Rally Weekend',
    'DTSTART;VALUE=DATE:20270605',
    'DTEND;VALUE=DATE:20270608',
    'GEO:44.08;-103.23',
    'LOCATION:Rapid City\\, SD',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
  const out = parseIcs(ICS, src('ics', 'offroad', 'https://club.example/calendar.ics'));

  it('unfolds lines, unescapes text and reads zoned times', () => {
    expect(out[0].title).toBe('Spring Trail Ride, Day 1');
    expect(out[0].details).toBe('Bring a radio.\nAll levels welcome.');
    expect(out[0].location_name).toBe('Hidden Falls Adventure Park');
    expect(out[0].state).toBe('TX');
    const r = toIngestRow(out[0], { lat: 30.6, lng: -98.3, state: 'TX' }, NOW);
    expect(r.ok && r.row.starts_at).toBe('2027-04-10T13:00:00.000Z');
  });

  it('drops repeating series and reads all-day events with GEO', () => {
    expect(toIngestRow(out[1], { lat: 1, lng: 1, state: null }, NOW)).toEqual({ ok: false, reason: 'repeats every week or month' });
    const r = toIngestRow(out[2], null, NOW);
    expect(r.ok && [r.row.lat, r.row.lng]).toEqual([44.08, -103.23]);
    // June 5 9 AM to June 7 5 PM, Central (South Dakota's main zone).
    expect(r.ok && r.row.starts_at).toBe('2027-06-05T14:00:00.000Z');
    expect(r.ok && r.row.ends_at).toBe('2027-06-07T22:00:00.000Z');
  });
});

describe('schema.org event pages and listings', () => {
  // The shape of an Eventbrite listing page's JSON-LD (2026-11-28).
  const html = `<html><head><script type="application/ld+json">${JSON.stringify({
    '@context': 'https://schema.org', '@type': 'ItemList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, item: {
        '@type': 'Event', name: '2026 SD Snowmobile Association Convention', description: 'Annual meeting and auction.',
        startDate: '2026-12-04', endDate: '2026-12-05', image: 'https://img.evbuc.com/x.jpg',
        url: 'https://www.eventbrite.com/e/sdsa-convention-tickets-1902518787909',
        location: { '@type': 'Place', name: 'Best Western Ramkota', address: { addressRegion: 'SD', streetAddress: '1400 8th Ave NE', addressLocality: 'Aberdeen', addressCountry: 'US', postalCode: '57401' },
          geo: { latitude: '45.473669', longitude: '-98.4672538' } },
        eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode' } },
      { '@type': 'ListItem', position: 2, item: { '@type': 'Event', name: 'Avalanche Webinar for Sledders', startDate: '2026-12-09T19:00:00-07:00',
        eventAttendanceMode: 'https://schema.org/OnlineEventAttendanceMode', location: { '@type': 'VirtualLocation', url: 'https://zoom.us' } } },
      { '@type': 'ListItem', position: 3, item: { '@type': 'Event', name: 'Snowport Sleigh-Ride', startDate: '2026-12-04', location: { name: 'Boston', address: { addressRegion: 'MA' } } } },
    ],
  })}</script></head></html>`;
  const s = src('jsonld', 'snowmobile', 'https://www.eventbrite.com/d/united-states/snowmobile/', ['snowmobile', 'sled', 'snocross']);
  const out = parseJsonLd(html, s.url, s);

  it('opens up lists and reads each event', () => {
    expect(out.map((e) => e.title)).toEqual(['2026 SD Snowmobile Association Convention', 'Avalanche Webinar for Sledders', 'Snowport Sleigh-Ride']);
    expect(out[0]).toMatchObject({ location_name: 'Best Western Ramkota', state: 'SD', lat: 45.473669, image_url: 'https://img.evbuc.com/x.jpg', allDay: true });
  });

  it('keeps only events with the activity’s words, and never online ones', () => {
    expect(out.map((e) => relevant(e, s.keywords))).toEqual([true, false, false]);
    expect(relevant({ title: 'Vegas Sunset ATV Tours', details: '', online: false }, ['atv'])).toBe(false);
    expect(relevant({ title: 'Big Rally', details: 'Bring your snowmobile. Sled games and a snowmobile parade.', online: false }, ['snowmobile', 'sled'])).toBe(true);
    expect(relevant({ title: 'Anything', details: '', online: false }, [])).toBe(true);
  });
});

describe('pasted links', () => {
  it('reads Open Graph when there is no event data, and spots Facebook', () => {
    const html = '<meta property="og:title" content="Bike Night at Moe&#039;s | Facebook"><meta property="og:image" content="https://scontent.xx.fbcdn.net/a.jpg"><meta property="og:description" content="Every rider welcome">';
    const p = pageMeta(html, 'https://www.facebook.com/events/123/', 'motorcycle');
    expect(p).toMatchObject({ title: 'Bike Night at Moe\'s', image_url: 'https://scontent.xx.fbcdn.net/a.jpg', details: 'Every rider welcome', starts_at: null, facebook: true });
    expect(isFacebook('https://m.facebook.com/events/1')).toBe(true);
    expect(isFacebook('https://notfacebook.com/x')).toBe(false);
  });

  it('cleans what the rider pasted', () => {
    expect(cleanEventLink('Check this out https://www.facebook.com/events/123/?ref=x.')).toBe('https://www.facebook.com/events/123/?ref=x');
    expect(cleanEventLink('www.club.org/rally')).toBe('https://www.club.org/rally');
    expect(cleanEventLink('not a link')).toBeNull();
  });
});

describe('places, time zones and manners', () => {
  it('turns wall clocks into UTC across daylight saving', () => {
    expect(wallToIso('2027-01-10T09:00', 'America/Denver')).toBe('2027-01-10T16:00:00.000Z');
    expect(wallToIso('2027-07-10T09:00', 'America/Denver')).toBe('2027-07-10T15:00:00.000Z');
    expect(wallToIso('2027-07-10T09:00', 'America/Phoenix')).toBe('2027-07-10T16:00:00.000Z');
  });

  it('builds a lookup only from a real address', () => {
    expect(geocodeQuery({ location_name: 'Fairgrounds', location_address: '', state: 'UT' })).toBe('Fairgrounds, UT');
    expect(geocodeQuery({ location_name: 'Club House', location_address: '', state: null })).toBeNull();
    expect(geocodeQuery({ location_name: 'X', location_address: '1 Main St, Moab, UT', state: 'UT' })).toBe('1 Main St, Moab, UT');
  });

  it('reads states from names, codes and geocoder answers', () => {
    expect([stateCode('Utah'), stateCode('ut'), stateCode('Ontario')]).toEqual(['UT', 'UT', null]);
    expect(stateFromGeocoder({ address: { 'ISO3166-2-lvl4': 'US-WI', state: 'Wisconsin' } })).toBe('WI');
  });

  it('follows robots.txt for everyone ("*")', () => {
    const robots = 'User-agent: Googlebot\nDisallow: /\n\nUser-agent: *\nDisallow: /directory/\nDisallow: *?x*\nAllow: /directory/sitemap/\n';
    expect(robotsAllows(robots, 'https://www.eventbrite.com/d/united-states/snowmobile/')).toBe(true);
    expect(robotsAllows(robots, 'https://www.eventbrite.com/directory/abc')).toBe(false);
    expect(robotsAllows(robots, 'https://www.eventbrite.com/directory/sitemap/')).toBe(true);
    expect(robotsAllows(robots, 'https://www.eventbrite.com/e/1?x=1')).toBe(false);
    expect(robotsAllows(null, 'https://a.example/')).toBe(true);
  });

  it('names copied photos inside the event’s folder', () => {
    const id = '0b6c9a3e-1111-4222-8333-944455556666';
    expect(photoName(id, 'image/png', 'ABCDEF0123456789abcd')).toBe(`${id}/web-abcdef0123456789abcd.png`);
    expect(photoName(id, 'image/gif', 'abcdef0123456789')).toBeNull();
    expect(photoName('../x', 'image/jpeg', 'abcdef0123456789')).toBeNull();
  });

  it('an all-day event runs 9 AM to 5 PM local', () => {
    const f = parseJsonLd(`<script type="application/ld+json">{"@type":"Event","name":"Ride-In","startDate":"2027-01-30","location":{"name":"Club","address":{"addressRegion":"WI"}}}</script>`,
      'https://x.example/', src('jsonld', 'snowmobile', 'https://x.example/'))[0];
    expect(resolveTimes(f, 'WI')).toEqual({ starts_at: '2027-01-30T15:00:00.000Z', ends_at: '2027-01-30T23:00:00.000Z' });
  });
});

describe('Found on the Web in the app', () => {
  it('the switch is on unless the rider turned it off', () => {
    expect([webEventsOn(null), webEventsOn('on'), webEventsOn('off')]).toEqual([true, true, false]);
  });

  it('tags web and pasted events, not riders’ own or claimed ones', () => {
    expect([isFound({ source: 'web' }), isFound({ source: 'link' }), isFound({ source: 'rider' }), isFound({})]).toEqual([true, true, false, false]);
    expect(foundFrom('www.eventbrite.com')).toBe('From eventbrite.com');
    expect(foundFrom(null)).toBeNull();
    expect(foundFrom('eventbrite.com', true)).toBe('Photo and details from eventbrite.com');
  });

  it('Create a Group Ride starts from the event’s name, day and place', () => {
    const href = rideForEventHref({ id: 'e1', title: 'Moab Jeep Jamboree', starts_at: '2099-06-01T15:00:00Z', location_name: 'Spanish Trail Arena', lat: 38.53, lng: -109.5, state: 'UT' });
    const q = new URLSearchParams(href.split('?')[1]);
    expect(href.startsWith('/ride/new?')).toBe(true);
    expect([q.get('type'), q.get('event'), q.get('name'), q.get('spot'), q.get('lat'), q.get('state')]).toEqual(['public', 'e1', 'Moab Jeep Jamboree', 'Spanish Trail Arena', '38.53', 'UT']);
    expect(Number(q.get('day'))).toBe(Date.parse('2099-06-01T15:00:00Z'));
  });

  it('reads the day back, refusing past or far-off days', () => {
    const now = new Date(2026, 10, 28, 12);
    expect(dayFromParam(String(new Date(2026, 11, 5, 15).getTime()), now)).toEqual(new Date(2026, 11, 5));
    expect(dayFromParam(String(new Date(2026, 10, 1).getTime()), now)).toBeNull();
    expect(dayFromParam('nope', now)).toBeNull();
  });

  it('offers claim once, and removal to signed-in riders', () => {
    expect(foundActions({ source: 'web', my_requests: [] }, true)).toEqual({ createRide: true, claim: true, claimPending: false, remove: true });
    expect(foundActions({ source: 'web', my_requests: ['claim'] }, true)).toMatchObject({ claim: false, claimPending: true });
    expect(foundActions({ source: 'web' }, false)).toMatchObject({ createRide: true, claim: false, remove: false });
    expect(foundActions({ source: 'rider' }, true)).toEqual({ createRide: false, claim: false, claimPending: false, remove: false });
  });
});
