import { describe, expect, it } from 'vitest';

import {
  businessPlace, dealerDates, geocodeQuery, isFacebook, pageMeta, parseDealerSpike, parseDx1, parseIcs, parseJsonLd, parseRoom58, parseTribe, photoName,
  relevant, resolveTimes, robotsAllows,
  stateCode, stateFromGeocoder, toIngestRow, townOf, wallToIso, type WebSource,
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
    const off = ['off-road', 'off road', 'offroad', 'jeep', 'atv', 'utv'];
    for (const title of ['Roadies Play Off Road Trip: Nashville SC at Cincinnati', 'JEEP SESSIONS SEASON 1 PREMIERE THE RED CARPET KICKOFF',
      'Pitch Practice- ATV Sylvan', 'ATV Workshop: Know Your Margins', 'Bikepacking 101: The Mystical Magical world of off road bike touring']) {
      expect(relevant({ title, details: '', online: false }, off)).toBe(false);
    }
    for (const title of ['Tillman Ranch Trail Ride & Bonfire ATV', 'Bayou Jeep Bash 2027', 'Mid-America Offroad', 'Off Road Days Winter Series at Sterling Ranch']) {
      expect(relevant({ title, details: '', online: false }, off)).toBe(true);
    }
  });

  it('drops in-store holiday filler from dealer calendars, and keeps what riders go to', () => {
    for (const title of ['FREE Gift Wrapping & Hot Cocoa EVERY WEEKEND \'Til Christmas!',
      'Ladies\' Night Out Paint & Sip Party', 'Guys Night Out Shopping Event with Rams Cheerleaders']) {
      expect(relevant({ title, details: '', online: false }, [])).toBe(false);
    }
    for (const title of ['Annual Polar Bear Run', 'Holiday Open House', 'HOG Breakfast', 'Hogs & Dogs', 'Bike Night at The Elwood', 'Santa Toy Run', 'Photos With Santa & The Elves EVERY SATURDAY']) {
      expect(relevant({ title, details: '', online: false }, [])).toBe(true);
    }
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

// Dealer website platforms (shapes from blackgoldhd.com, longhornhd.com and hdbloomington.com, 2026-11-28, trimmed).
const DEALER_LD = (o: Record<string, unknown>) => `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', ...o })}</script>`;
const ROOM58 = `${DEALER_LD({ '@type': 'MotorcycleDealer', name: 'Black Gold Harley-Davidson&reg;', address: { '@type': 'PostalAddress', streetAddress: '1007 State Highway 121', addressLocality: 'Allen', postalCode: '75013' }, geo: { '@type': 'GeoCoordinates', latitude: 33.14, longitude: -96.68 } })}
<div class="eventsList-list">
<div class="eventsList-list-item">
  <header class="eventsList-list-item-header">
    <a href="/event/52910/bike-night-the-elwood"><h3 class="eventsList-list-title">Bike Night at The Elwood</h3></a>
    <p class="eventsList-list-title-date"><span class="icon-container"><span class="icon icon--year"></span>
      December 30, 2026 6:30PM          -               9:30PM   </span></p>
  </header>
  <a href="/event/52910/bike-night-the-elwood" class="eventsList-list-item-img"><img src="//cdn.room58.com/2026/11/11/elwood.jpg" alt="" /></a>
  <div class="eventsList-list-item-content"><p>Door prizes every 30 minutes.</p><a class="eventsList-list-item-content-link" href="/event/52910/x">Find out more</a></div>
</div>
<div class="eventsList-list-item">
  <header class="eventsList-list-item-header"><a href="/event/52823/x"><h3 class="eventsList-list-title">November Store Promotions</h3></a>
    <p class="eventsList-list-title-date"><span>November 01, 2026 12:00PM - November 30, 2026 7:00PM</span></p></header>
  <div class="eventsList-list-item-content"><p>Save big.</p></div>
</div>
<div class="eventsList-list-item"><header><h3 class="eventsList-list-title">Dealership Holiday Hours</h3></header></div>
</div>`;

const DX1 = `${DEALER_LD({ '@type': 'MotorcycleDealer', name: 'Longhorn Harley-Davidson', address: { '@type': 'PostalAddress', streetAddress: '2830 W I-20', addressLocality: 'Grand Prairie', addressRegion: 'TX', postalCode: '75052' }, geo: { latitude: 32.67, longitude: -97.05 } })}
<ol><li class="event-item col-md-12"><div class="row">
 <div class="event-img"><img src="//cdpcdn.dx1app.com/products-private/prod/a/F1_480px.jpg" alt="x" /></div>
 <h3 class="event-title col-xs-12">
   <!-- <engage:eventlink> -->
   Toy Run to the Children&#39;s Hospital
   <!-- </engage:eventlink> -->
 </h3>
 <div class="event-detail row col-md-12">
   <strong class="col-xs-4 col-sm-3"><i>When:</i></strong>
   <span class="col-xs-8 col-sm-9">
     Saturday, Dec 12, 2026
   </span>
   <strong class="col-xs-4 col-sm-3"></strong>
   <span class="col-xs-8 col-sm-9">
     10:00 AM - 2:00 PM
   </span>
 </div>
 <div class="event-detail row col-md-12">
   <strong class="col-xs-4 col-sm-3"><i>Location:</i></strong>
   <span class="col-xs-8 col-sm-9">Cook Children's Medical Center</span>
   <strong class="col-xs-4 col-sm-3"></strong><span class="col-xs-8 col-sm-9">801 7th Ave</span>
   <span class="col-xs-4 col-sm-3"></span><span class="col-xs-8 col-sm-9">Fort Worth, Texas 76104</span>
 </div>
 <div class="overview"><div class="more1 collapse"><strong><i>Overview: </i></strong><div><p>Bring a new, unwrapped toy.</p></div></div></div>
</div></li>
<li class="event-item col-md-12"><div class="row">
 <h3 class="event-title col-xs-12">Black Friday Weekend</h3>
 <div class="event-detail row col-md-12">
   <strong class="col-xs-4 col-sm-3"><i>When:</i></strong>
   <span class="col-xs-8 col-sm-9">Friday, Nov 27, 2026 - Saturday, Nov 28, 2026</span>
   <strong class="col-xs-4 col-sm-3"></strong>
   <span class="col-xs-8 col-sm-9">All Day</span>
 </div>
 <div class="event-detail row col-md-12"><strong><i>Location:</i></strong><span>Longhorn Harley-Davidson</span><strong></strong><span>2830 W. Interstate - 20</span></div>
</div></li></ol>`;

const DEALERSPIKE = `${DEALER_LD({ '@type': 'AutomotiveBusiness', name: 'Harley-Davidson&reg; of Bloomington', address: { '@type': 'PostalAddress', streetAddress: '522 West Gourley Pike', addressLocality: 'Bloomington', addressRegion: 'IN', postalCode: '47404' } })}
<div class='event-by-date-results'><div class='event-month events-december'>
 <div  data-categoryname='Events' class='event-item'><div class='event-info'>
  <h3><a href='/default.asp?page=xlistevents&id=613223&eventname=Photos with Santa&EventCategory=Events'>Photos with Santa</a> <span class='EventCategory'>(Events)</span></h3>
  <div class='event-desc'><span class='short-desc'>Bring your camera and come get your pictures taken with Santa! </span></div>
  <div class='event-time'><span>When: </span>Saturday, December 12, 2026 (All Day Event)</div>
 </div></div>
 <div  data-categoryname='Events' class='event-item'><div class='event-info'>
  <h3><a href='/default.asp?page=xlistevents&id=613225&eventname=Christmas Day'>Christmas Day</a></h3>
  <div class='event-desc'><span class='short-desc'>Closed</span></div>
  <div class='event-time'><span>When: </span>Friday, December 25, 2026 (All Day Event)</div>
 </div></div>
 <div  data-categoryname='Events' class='event-item'><div class='event-info'>
  <h3><a href='/default.asp?page=xlistevents&id=613300'>Winter Ride</a></h3>
  <div class='event-time'><span>When: </span>Saturday, January 9, 2027 10:00 AM - 2:00 PM</div>
 </div></div>
 <div  data-categoryname='Event' class='event-item has-image'>
  <div class='event-image'><a href='/default.asp?page=xlistevents&CalendarIDs=11873&id=613514'><img src='//cdn.dealerspike.com/imglib/v1/300x225/imglib/Calendars/58/toy-run.png' /></a></div>
  <div class='event-info'>
  <h3><a href='/default.asp?page=xlistevents&id=613514&eventname=Hog Toy Run&EventCategory=Event'>Hog Toy Run</a> <span class='EventCategory'>(Event)</span></h3>
  <div class='event-desc'><span class='short-desc'>Registration for the ride begins at 9am.</span></div>
  <div class='event-time'><span>When: </span>Saturday, January 9, 2027 (All Day Event)</div>
 </div></div>
 <div  data-categoryname='Events' class='event-item'><div class='event-info'>
  <h3><a href='/default.asp?page=xlistevents&id=613301'>open</a></h3>
  <div class='event-time'><span>When: </span>Monday, January 11, 2027 10:00 AM - 6:00 PM</div>
 </div></div>
</div></div>`;

describe('placing an event on the map', () => {
  it('falls back to the town when nobody knows the street address', () => {
    expect(townOf('4591 Kraeger Rd, Constableville, NY, 13325')).toBe('Constableville, NY');
    expect(townOf('1201-1323 Gaukel Dr, Onawa, IA 51040')).toBe('Onawa, IA');
    expect(townOf('St. Louis, MO')).toBe('St. Louis, MO');
    expect(townOf('High Octane Saloon')).toBeNull();
    expect(townOf('Somewhere, ZZ')).toBeNull();
  });
});

describe('dealer website pages', () => {
  it('reads dates the way dealer pages write them', () => {
    expect(dealerDates('December 30, 2026 6:30PM - 9:30PM')).toEqual({ start: '2026-12-30T18:30', end: '2026-12-30T21:30', allDay: false });
    expect(dealerDates('Friday, Nov 27, 2026 - Saturday, Nov 28, 2026', 'All Day')).toEqual({ start: '2026-11-27T09:00', end: '2026-11-28T17:00', allDay: true });
    expect(dealerDates('January 01, 2027 7:00AM - 12:00PM')).toEqual({ start: '2027-01-01T07:00', end: '2027-01-01T12:00', allDay: false });
    expect(dealerDates('Saturday, December 12, 2026 (All Day Event)')).toEqual({ start: '2026-12-12T09:00', end: null, allDay: true });
    expect(dealerDates('Saturday, Sept 12, 2026 12:00 PM')).toEqual({ start: '2026-09-12T12:00', end: null, allDay: false });
    expect(dealerDates('Coming soon')).toBeNull();
  });

  it('finds the dealer itself from its schema.org block', () => {
    expect(businessPlace(DX1)).toEqual({ name: 'Longhorn Harley-Davidson', address: '2830 W I-20, Grand Prairie, TX, 75052', state: 'TX', lat: 32.67, lng: -97.05 });
    expect(businessPlace('<p>no data</p>')).toBeNull();
  });

  it('reads a Room58 events page at the dealer, with the state from the source when the page leaves it out', () => {
    const s = { ...src('room58', 'motorcycle', 'https://blackgoldhd.com/events'), state: 'TX' };
    const out = parseRoom58(ROOM58, 'https://blackgoldhd.com/events', s);
    expect(out.map((e) => e.title)).toEqual(['Bike Night at The Elwood', 'November Store Promotions']);
    const e = out[0];
    expect(e).toMatchObject({
      location_name: 'Black Gold Harley-Davidson®', lat: 33.14, lng: -96.68, state: 'TX', image_url: 'https://cdn.room58.com/2026/11/11/elwood.jpg',
      source_url: 'https://blackgoldhd.com/event/52910/bike-night-the-elwood', source_site: 'blackgoldhd.com', details: 'Door prizes every 30 minutes.',
    });
    expect(resolveTimes(e, e.state)).toEqual({ starts_at: '2026-12-31T00:30:00.000Z', ends_at: '2026-12-31T03:30:00.000Z' });
    expect(relevant(out[1], [])).toBe(false);
  });

  it('reads a DX1 events page, using the event\'s own place when it is somewhere else', () => {
    const out = parseDx1(DX1, 'https://www.longhornhd.com/Events/Events-Calendar?view=list', src('dx1', 'motorcycle', 'https://www.longhornhd.com/Events/Events-Calendar?view=list'));
    expect(out).toHaveLength(2);
    expect(out[0]).toMatchObject({
      title: "Toy Run to the Children's Hospital", location_name: "Cook Children's Medical Center", location_address: '801 7th Ave, Fort Worth, Texas 76104',
      state: 'TX', lat: null, details: 'Bring a new, unwrapped toy.', image_url: 'https://cdpcdn.dx1app.com/products-private/prod/a/F1_480px.jpg', allDay: false,
    });
    expect(out[1]).toMatchObject({ location_name: 'Longhorn Harley-Davidson', lat: 32.67, allDay: true, image_url: null });
    expect(relevant(out[1], [])).toBe(false);
  });

  it('reads a Dealer Spike event list and drops closed days and store hours', () => {
    const out = parseDealerSpike(DEALERSPIKE, 'https://www.hdbloomington.com/--xlistevents', src('dealerspike', 'motorcycle', 'https://www.hdbloomington.com/--xlistevents'));
    expect(out.map((e) => e.title)).toEqual(['Photos with Santa', 'Christmas Day', 'Winter Ride', 'Hog Toy Run', 'open']);
    // An event with a picture has a different class on its block, and the picture comes along.
    expect(out[3]).toMatchObject({ image_url: 'https://cdn.dealerspike.com/imglib/v1/300x225/imglib/Calendars/58/toy-run.png', source_url: 'https://www.hdbloomington.com/default.asp?page=xlistevents&id=613514' });
    expect(out[0].image_url).toBeNull();
    expect(out[0]).toMatchObject({ location_name: 'Harley-Davidson® of Bloomington', state: 'IN', source_url: 'https://www.hdbloomington.com/default.asp?page=xlistevents&id=613223', allDay: true });
    expect(out.filter((e) => relevant(e, [])).map((e) => e.title)).toEqual(['Photos with Santa', 'Winter Ride', 'Hog Toy Run']);
  });

  it('finds the dealer from the address card in its header when the page has no schema.org block', () => {
    const card = `<div class="vcard" id="vcard"><div class="fn org">Gruene Harley-Davidson&reg;</div><div class="adr"><div class="street-address">1288 Loop 337</div>
      <div> <span class="locality">New Braunfels</span>, <span class="region"><abbr class="region" title="Texas">TX</abbr></span> <span class="postal-code">78130</span></div></div></div>`;
    expect(businessPlace(card)).toEqual({ name: 'Gruene Harley-Davidson®', address: '1288 Loop 337, New Braunfels, TX, 78130', state: 'TX', lat: null, lng: null });
  });
});
