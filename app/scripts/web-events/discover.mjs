#!/usr/bin/env node
// Finds event feeds the web events finder can read on a list of websites (dealers, clubs, parks).
// For each site it looks, in this order, for: a WordPress "The Events Calendar" REST feed, a public
// Google Calendar embedded in its events page, an iCalendar (.ics / webcal / ?ical=1) link, and
// schema.org Event data on its events page. It honors robots.txt and reads a handful of pages per
// site. Each feed it finds is parsed with the finder's own parser, and only feeds with upcoming
// events are printed, as JSON lines ready for a sources migration.
//
// Usage: node --experimental-strip-types scripts/web-events/discover.mjs sites.tsv > found.jsonl
// sites.tsv: one site per line: url <TAB> name <TAB> activity [<TAB> place]

import fs from 'node:fs';

const W = await import(new URL('../../../supabase/functions/_shared/web-events.ts', import.meta.url).href);
const { USER_AGENT, parseTribe, parseIcs, parseJsonLd, parseRoom58, parseDx1, parseDealerSpike, robotsAllows, feedUrl } = W;

const PATHS = ['', '/events', '/Events/Events-Calendar?view=list', '/--xlistevents', '/events/', '/calendar', '/event-calendar', '/calendar-of-events', '/upcoming-events', '/events-calendar'];
const robotsCache = new Map();

async function get(url, accept = 'text/html', ms = 15000) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(url, { headers: { 'user-agent': USER_AGENT, accept }, redirect: 'follow', signal: ctl.signal });
    const text = r.ok ? (await r.text()).slice(0, 3_000_000) : '';
    return { ok: r.ok, status: r.status, text, url: r.url, type: r.headers.get('content-type') ?? '' };
  } catch (e) {
    return { ok: false, status: 0, text: '', url, type: '', error: String(e?.message ?? e) };
  } finally {
    clearTimeout(t);
  }
}

async function allowed(url) {
  const origin = new URL(url).origin;
  if (!robotsCache.has(origin)) {
    const r = await get(`${origin}/robots.txt`, 'text/plain', 8000);
    robotsCache.set(origin, r.ok && !/<html/i.test(r.text) ? r.text : null);
  }
  return robotsAllows(robotsCache.get(origin), url);
}

const abs = (href, base) => {
  try {
    return new URL(href.replace(/&amp;/g, '&').replace(/^webcal:/i, 'https:'), base).toString();
  } catch {
    return null;
  }
};

function feedsIn(html, base) {
  const out = [];
  for (const m of html.matchAll(/calendar\.google\.com\/calendar\/(?:u\/\d+\/)?embed\?([^"'<> ]+)/gi)) {
    const q = new URLSearchParams(m[1].replace(/&amp;/g, '&'));
    for (const id of q.getAll('src')) {
      if (id && !/holiday|#contacts|addressbook/i.test(id)) out.push({ kind: 'ics', url: `https://calendar.google.com/calendar/ical/${encodeURIComponent(id)}/public/basic.ics`, how: 'google calendar' });
    }
  }
  for (const m of html.matchAll(/href=["']([^"']+)["']/gi)) {
    const h = m[1];
    if (/^webcal:|\.ics(\?|$)|[?&]ical=1|ai1ec_exporter_controller|outlook-ical=1|\/ical\/?(\?|$)/i.test(h)) {
      const u = abs(h, base);
      if (u && !/google\.com\/calendar\/render|addtocalendar|add-to-calendar/i.test(u)) out.push({ kind: 'ics', url: u, how: 'ics link' });
    }
  }
  return out;
}

const upcoming = (found) => found.filter((f) => {
  const s = 'iso' in f.starts ? f.starts.iso : f.starts.wall;
  return Date.parse(s) > Date.now() - 86400000;
});

async function tryFeed(feed, site) {
  const src = { id: 'x', name: site.name, url: feed.url, kind: feed.kind, activity: site.activity, keywords: [], state: site.state };
  const url = feedUrl(src);
  if (!(await allowed(url))) return { ...feed, n: 0, why: 'robots' };
  const r = await get(url, feed.kind === 'tribe' ? 'application/json' : feed.kind === 'ics' ? 'text/calendar' : 'text/html');
  if (!r.ok) return { ...feed, n: 0, why: `http ${r.status}` };
  try {
    let found = [];
    if (feed.kind === 'tribe') found = parseTribe(JSON.parse(r.text), src);
    else if (feed.kind === 'ics') found = /BEGIN:VCALENDAR/.test(r.text) ? parseIcs(r.text, src) : [];
    else if (feed.kind === 'room58') found = parseRoom58(r.text, url, src);
    else if (feed.kind === 'dx1') found = parseDx1(r.text, url, src);
    else if (feed.kind === 'dealerspike') found = parseDealerSpike(r.text, url, src);
    else found = parseJsonLd(r.text, url, src);
    const up = upcoming(found);
    return { ...feed, n: up.length, sample: up.slice(0, 3).map((f) => f.title) };
  } catch (e) {
    return { ...feed, n: 0, why: String(e?.message ?? e).slice(0, 80) };
  }
}

async function discover(site) {
  const origin = new URL(site.url).origin;
  const tried = new Set();
  const results = [];
  const tribe = await tryFeed({ kind: 'tribe', url: `${origin}/wp-json/tribe/events/v1/events`, how: 'events calendar' }, site);
  if (tribe.n) return [tribe];
  const pages = [...new Set([site.url, ...PATHS.map((p) => origin + p)])];
  for (const p of pages) {
    if (!(await allowed(p))) continue;
    const r = await get(p);
    if (!r.ok || !/html/i.test(r.type)) continue;
    const base = r.url;
    const platform = /class="eventsList-list-item"/.test(r.text) ? 'room58' : /<li class="event-item/.test(r.text) && /dx1app\.com/.test(r.text) ? 'dx1'
      : /class='event-item[ ']/.test(r.text) && /event-time/.test(r.text) ? 'dealerspike' : null;
    // A Dealer Spike calendar page links to its list page, which has the events.
    const dsList = /href="(\/[^"]*--xlistevents)"/i.exec(r.text)?.[1];
    if (dsList && !pages.includes(origin + dsList)) pages.push(origin + dsList);
    // A DX1 calendar page is drawn by script; its list view has the events in the page.
    if (/dx1-events-calendar-view/.test(r.text) && !/[?&]view=list/.test(base)) {
      const list = `${base.split('?')[0]}?view=list`;
      if (!pages.includes(list)) pages.push(list);
    }
    // The site's own events pages, wherever its menu puts them (the first few links only).
    if (p === site.url) {
      const own = [...r.text.matchAll(/href=["']([^"'#]*(?:event|calendar)[^"'#]*)["']/gi)].map((m) => abs(m[1], base))
        .filter((u) => u && new URL(u).origin === new URL(base).origin && !/\.(css|js|png|jpe?g|svg|xml|json)(\?|$)|wp-json|event-details|\/feed\/?$/i.test(u));
      for (const u of [...new Set(own)].slice(0, 4)) if (!pages.includes(u)) pages.push(u);
    }
    if (platform && !tried.has(base)) {
      tried.add(base);
      const t = await tryFeed({ kind: platform, url: base, how: platform }, site);
      if (t.n) results.push(t);
    }
    for (const f of feedsIn(r.text, base)) {
      if (tried.has(f.url)) continue;
      tried.add(f.url);
      const t = await tryFeed(f, site);
      if (t.n) results.push(t);
    }
    if (!tried.has(base) && /"@type"\s*:\s*"[A-Za-z]*Event"/.test(r.text)) {
      tried.add(base);
      const t = await tryFeed({ kind: 'jsonld', url: base, how: 'json-ld' }, site);
      if (t.n) results.push(t);
    }
    if (results.length) break;
  }
  return results;
}

const lines = fs.readFileSync(process.argv[2], 'utf8').split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
const sites = lines.map((l) => {
  const [url, name, activity, place] = l.split('\t');
  const state = /,\s*([A-Z]{2})\s*$/.exec(place ?? '')?.[1] ?? null;
  return { url: url.startsWith('http') ? url : `https://${url}`, name, activity, place: place || null, state };
});
const CONCURRENCY = 6;
let i = 0;
async function worker() {
  while (i < sites.length) {
    const site = sites[i++];
    try {
      const found = await discover(site);
      if (found.length) {
        const best = found.sort((a, b) => b.n - a.n)[0];
        console.log(JSON.stringify({ name: site.name, activity: site.activity, state: site.state, site: site.url, ...best }));
      } else console.error(`none\t${site.url}`);
    } catch (e) {
      console.error(`error\t${site.url}\t${e?.message ?? e}`);
    }
  }
}
await Promise.all(Array.from({ length: CONCURRENCY }, worker));
