// Events Found on the Web (migration 20261128100000_web_events.sql). Reads public event calendars
// and listings for every activity and saves the events riders can go to as OnMyLead events tagged
// Found on the Web, with their photo or logo copied into event-photos. Riders' pasted event links
// (Facebook and any other event page) come through here too. Facebook is never read on a timer.
//
// POST { action } with either
//   x-onmylead-push-secret  (pg_cron every hour, web_events_nightly(); the same secret as ride
//                            chat push)                         run     read the sources that are due
//   an admin's Authorization (two-factor)                        run     { source_id?, all? } Find Now
//   a rider's Authorization                                      preview { url, activity }  what a link shows
//                                                                import  { url, activity, event } save it
//
// Polite by design: it reads each source at most once a day, honors robots.txt, sends its own
// User-Agent with a link to the Help Center, waits between place lookups, and stops a run after
// about two minutes (the next run carries on).
//
// Deploy:  supabase functions deploy find-web-events --no-verify-jwt
// Secrets: PUSH_WEBHOOK_SECRET  (already set for notify-ride-message)
//          MAPBOX_TOKEN         optional: Mapbox place lookups; without it OpenStreetMap's free
//                               Nominatim is used (one lookup a second, each address once)
// SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase.
import { createClient } from 'npm:@supabase/supabase-js@2';

import {
  feedUrl, geocodeQuery, isFacebook, MAX_IMAGE_BYTES, MAX_PER_SOURCE, pageMeta, parseDealerSpike, parseDx1, parseIcs, parseJsonLd, parseRoom58, parseTribe, photoName,
  relevant, robotsAllows, stateCode, stateFromGeocoder, toIngestRow, townOf, USER_AGENT, type Found, type IngestRow, type WebSource,
} from '../_shared/web-events.ts';

const env = (k: string) => Deno.env.get(k) ?? '';
const service = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-onmylead-push-secret',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: CORS });

const RUN_BUDGET_MS = 120_000;
const DUE_AFTER_MS = 20 * 3600_000;
const BUCKET = 'event-photos';

// ---------------------------------------------------------------------------------------- fetching

const robotsCache = new Map<string, string | null>();

async function get(url: string, accept: string, maxBytes = 5 * 1024 * 1024): Promise<{ ok: boolean; status: number; type: string; body: Uint8Array }> {
  const res = await fetch(url, {
    headers: { 'User-Agent': USER_AGENT, Accept: accept },
    redirect: 'follow',
    signal: AbortSignal.timeout(20_000),
  });
  const type = res.headers.get('content-type') ?? '';
  const len = Number(res.headers.get('content-length') ?? 0);
  if (len > maxBytes) {
    await res.body?.cancel();
    return { ok: false, status: 413, type, body: new Uint8Array() };
  }
  const buf = new Uint8Array(await res.arrayBuffer());
  return { ok: res.ok && buf.byteLength <= maxBytes, status: res.status, type, body: buf };
}

async function allowed(url: string): Promise<boolean> {
  const origin = new URL(url).origin;
  if (!robotsCache.has(origin)) {
    try {
      const r = await get(`${origin}/robots.txt`, 'text/plain', 512 * 1024);
      robotsCache.set(origin, r.ok ? new TextDecoder().decode(r.body) : null);
    } catch {
      robotsCache.set(origin, null);
    }
  }
  return robotsAllows(robotsCache.get(origin) ?? null, url);
}

async function readSource(src: WebSource): Promise<Found[]> {
  const found: Found[] = [];
  const pages = src.kind === 'tribe' ? 3 : 1;
  for (let page = 1; page <= pages && found.length < MAX_PER_SOURCE; page++) {
    const url = feedUrl(src, page);
    if (!(await allowed(url))) throw new Error('robots.txt asks us not to read it');
    const r = await get(url, src.kind === 'tribe' ? 'application/json' : src.kind === 'ics' ? 'text/calendar' : 'text/html');
    if (!r.ok) {
      if (page > 1) break;
      throw new Error(`the site answered ${r.status}`);
    }
    const text = new TextDecoder().decode(r.body);
    if (src.kind === 'tribe') {
      let body;
      try {
        body = JSON.parse(text);
      } catch {
        throw new Error('the feed is not JSON (the site may be blocking automated reads)');
      }
      const got = parseTribe(body, src);
      found.push(...got);
      if (!body?.next_rest_url || !got.length) break;
    } else if (src.kind === 'ics') {
      found.push(...parseIcs(text, src));
    } else if (src.kind === 'room58') {
      found.push(...parseRoom58(text, url, src));
    } else if (src.kind === 'dx1') {
      found.push(...parseDx1(text, url, src));
    } else if (src.kind === 'dealerspike') {
      found.push(...parseDealerSpike(text, url, src));
    } else {
      found.push(...parseJsonLd(text, url, src));
    }
  }
  return found.slice(0, MAX_PER_SOURCE);
}

// ---------------------------------------------------------------------------------------- places

let lastLookup = 0;

type Hit = { lat: number; lng: number; state: string | null };

/**
 * One place lookup. `answered` is false when no geocoder gave a real answer (it refused us, timed
 * out or was down), so the caller doesn't remember "not found" for a place nobody looked up.
 * Mapbox when MAPBOX_TOKEN is set; else OpenStreetMap's Nominatim, then Photon (the same map data,
 * another free service) when Nominatim refuses or finds nothing.
 */
async function lookup(query: string): Promise<{ answered: boolean; hit: Hit | null }> {
  let answered = false;
  const token = env('MAPBOX_TOKEN');
  if (token) {
    try {
      const u = `https://api.mapbox.com/search/geocode/v6/forward?q=${encodeURIComponent(query)}&country=us&limit=1&access_token=${token}`;
      const r = await get(u, 'application/json', 512 * 1024);
      if (r.ok) {
        answered = true;
        const f = JSON.parse(new TextDecoder().decode(r.body))?.features?.[0];
        if (f?.geometry?.coordinates) return { answered, hit: { lng: f.geometry.coordinates[0], lat: f.geometry.coordinates[1], state: stateFromGeocoder(f) } };
      }
    } catch {
      // try the free services
    }
  }
  const wait = lastLookup + 1100 - Date.now();
  if (wait > 0) await new Promise((ok) => setTimeout(ok, wait));
  lastLookup = Date.now();
  try {
    const u = `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=1&countrycodes=us&q=${encodeURIComponent(query)}`;
    const r = await get(u, 'application/json', 512 * 1024);
    if (r.ok) {
      answered = true;
      const f = JSON.parse(new TextDecoder().decode(r.body))?.[0];
      if (f?.lat) return { answered, hit: { lat: Number(f.lat), lng: Number(f.lon), state: stateFromGeocoder(f) } };
    }
  } catch {
    // try Photon
  }
  try {
    const u = `https://photon.komoot.io/api?limit=1&lang=en&q=${encodeURIComponent(query)}`;
    const r = await get(u, 'application/json', 512 * 1024);
    if (r.ok) {
      answered = true;
      const f = JSON.parse(new TextDecoder().decode(r.body))?.features?.[0];
      const c = f?.geometry?.coordinates;
      if (c && f.properties?.countrycode === 'US') return { answered, hit: { lng: Number(c[0]), lat: Number(c[1]), state: stateCode(f.properties?.state) } };
    }
  } catch {
    // nobody answered
  }
  return { answered, hit: null };
}

async function placeFor(query: string, widen = true): Promise<Hit | null> {
  const { data: cached } = await service.from('web_event_geocodes').select('lat, lng, state').eq('query', query).maybeSingle();
  if (cached?.lat != null && cached?.lng != null) return { lat: cached.lat, lng: cached.lng, state: cached.state };
  let hit: Hit | null = null;
  if (!cached) {
    const got = await lookup(query);
    hit = got.hit;
    // Only a real answer is remembered; a refusal is tried again next run.
    if (got.answered) await service.from('web_event_geocodes').upsert({ query, lat: hit?.lat ?? null, lng: hit?.lng ?? null, state: hit?.state ?? null });
  }
  // A street address nobody knows still has a town: better on the map there than not at all.
  const town = widen && !hit ? townOf(query) : null;
  return hit ?? (town && town !== query ? await placeFor(town, false) : null);
}

// ---------------------------------------------------------------------------------------- photos

async function copyPhoto(eventId: string, imageUrl: string): Promise<boolean> {
  try {
    if (!(await allowed(imageUrl))) return false;
    const r = await get(imageUrl, 'image/jpeg,image/png,image/webp', MAX_IMAGE_BYTES);
    if (!r.ok || !/^image\/(jpeg|png|webp)/i.test(r.type) || r.body.byteLength < 2000) return false;
    const path = photoName(eventId, r.type, crypto.randomUUID().replace(/-/g, ''));
    if (!path) return false;
    const up = await service.storage.from(BUCKET).upload(path, r.body, { contentType: r.type.split(';')[0], upsert: false });
    if (up.error) return false;
    const { error } = await service.from('rider_event_photos').insert({ event_id: eventId, path, sort: 0 });
    if (error) {
      await service.storage.from(BUCKET).remove([path]);
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------------------- one source

type SourceResult = { id: string; name: string; ok: boolean; message: string; found: number; added: number; updated: number; skipped: Record<string, number> };

async function runSource(src: WebSource, deadline: number): Promise<SourceResult> {
  const skipped: Record<string, number> = {};
  const skip = (why: string) => (skipped[why] = (skipped[why] ?? 0) + 1);
  let found: Found[];
  try {
    found = await readSource(src);
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    await service.rpc('web_source_ran', { p_source: src.id, p_ok: false, p_message: message, p_found: 0, p_added: 0 });
    return { id: src.id, name: src.name, ok: false, message, found: 0, added: 0, updated: 0, skipped };
  }
  const rows: IngestRow[] = [];
  const images = new Map<string, string>();
  for (const f of found) {
    if (Date.now() > deadline) {
      skip('out of time (next run)');
      continue;
    }
    if (!relevant(f, src.keywords)) {
      skip('not this activity');
      continue;
    }
    let at = null;
    if (f.lat == null || f.lng == null) {
      const q = geocodeQuery(f);
      at = q ? await placeFor(q) : null;
    }
    const r = toIngestRow(f, at);
    if (!r.ok) {
      skip(r.reason);
      continue;
    }
    rows.push(r.row);
    if (f.image_url) images.set(f.key, f.image_url);
  }
  let added = 0;
  let updated = 0;
  if (rows.length) {
    const { data, error } = await service.rpc('web_events_ingest', { p_source: src.id, p_rows: rows });
    if (error) {
      await service.rpc('web_source_ran', { p_source: src.id, p_ok: false, p_message: error.message, p_found: found.length, p_added: 0 });
      return { id: src.id, name: src.name, ok: false, message: error.message, found: found.length, added: 0, updated: 0, skipped };
    }
    for (const o of (data ?? []) as { key: string; id?: string; result: string; reason?: string; needs_photo?: boolean }[]) {
      if (o.result === 'added') added++;
      else if (o.result === 'updated') updated++;
      else skip(o.reason ?? o.result);
      const img = images.get(o.key);
      if (o.id && o.needs_photo && img && Date.now() < deadline + 20_000) await copyPhoto(o.id, img);
    }
  }
  const why = Object.entries(skipped).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, n]) => `${n} ${k}`).join(', ');
  const message = `${found.length} read, ${added} new, ${updated} updated${why ? `; left out: ${why}` : ''}`;
  await service.rpc('web_source_ran', { p_source: src.id, p_ok: true, p_message: message, p_found: found.length, p_added: added });
  return { id: src.id, name: src.name, ok: true, message, found: found.length, added, updated, skipped };
}

async function run(opts: { sourceId?: string; all?: boolean } = {}): Promise<{ results: SourceResult[]; left: number }> {
  const { data: on } = await service.rpc('web_events_on');
  if (on === false) return { results: [], left: 0 };
  const { data, error } = await service.from('web_event_sources').select('id, name, url, kind, activity, keywords, enabled, last_run_at, state')
    .eq('enabled', true).order('last_run_at', { ascending: true, nullsFirst: true });
  if (error) throw new Error(error.message);
  const now = Date.now();
  const due = (data ?? []).filter((s) =>
    opts.sourceId ? s.id === opts.sourceId : opts.all || !s.last_run_at || now - Date.parse(s.last_run_at) > DUE_AFTER_MS);
  const deadline = now + RUN_BUDGET_MS;
  const results: SourceResult[] = [];
  for (const s of due) {
    if (Date.now() > deadline) break;
    results.push(await runSource(s as WebSource, deadline));
  }
  return { results, left: due.length - results.length };
}

// ---------------------------------------------------------------------------------------- links

async function preview(url: string, activity: string) {
  if (!(await allowed(url)) && !isFacebook(url)) throw new Error('That site asks apps not to read its pages. Fill in the event yourself.');
  let html = '';
  try {
    const r = await get(url, 'text/html', 3 * 1024 * 1024);
    if (r.ok) html = new TextDecoder().decode(r.body);
  } catch {
    // shown as an empty preview: the rider fills it in
  }
  const p = pageMeta(html, url, activity);
  if (p.lat == null && (p.location_address || p.location_name)) {
    const q = geocodeQuery({ location_name: p.location_name, location_address: p.location_address, state: p.state });
    const at = q ? await placeFor(q) : null;
    if (at) Object.assign(p, { lat: at.lat, lng: at.lng, state: p.state ?? at.state });
  }
  return p;
}

function cleanLink(u: unknown): string | null {
  if (typeof u !== 'string') return null;
  try {
    const url = new URL(u.trim());
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    if (/^(localhost|127\.|10\.|192\.168\.|169\.254\.|\[)/.test(url.hostname) || !url.hostname.includes('.')) return null;
    url.hash = '';
    for (const k of [...url.searchParams.keys()]) if (/^(utm_|fbclid|mibextid|ref|acontext|aref)/i.test(k)) url.searchParams.delete(k);
    return url.toString();
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------------------- serve

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return reply({ error: 'POST only' }, 405);
  // deno-lint-ignore no-explicit-any
  const input: any = await req.json().catch(() => ({}));
  const action = String(input?.action ?? '');

  // The timer: answer at once and keep going in the background.
  const secret = env('PUSH_WEBHOOK_SECRET');
  if (secret && req.headers.get('x-onmylead-push-secret') === secret) {
    if (action !== 'run') return reply({ error: 'unknown action' }, 400);
    const job = run().catch((e) => console.error('find-web-events', e));
    // deno-lint-ignore no-explicit-any
    const rt = (globalThis as any).EdgeRuntime;
    if (rt?.waitUntil) rt.waitUntil(job);
    else await job;
    return reply({ started: true });
  }

  const auth = req.headers.get('authorization') ?? '';
  const caller = createClient(env('SUPABASE_URL'), env('SUPABASE_ANON_KEY'), {
    auth: { persistSession: false }, global: { headers: { Authorization: auth } },
  });
  const { data: who } = await caller.auth.getUser();
  if (!who?.user) return reply({ error: 'Sign in first.' }, 401);

  if (action === 'run') {
    const { data: session, error } = await caller.rpc('admin_session');
    if (error || !session?.is_admin) return reply({ error: 'admin only' }, 403);
    if (session.aal !== 'aal2') return reply({ error: 'admin needs two-factor sign-in' }, 403);
    try {
      return reply(await run({ sourceId: typeof input.source_id === 'string' ? input.source_id : undefined, all: !!input.all }));
    } catch (e) {
      return reply({ error: e instanceof Error ? e.message : String(e) }, 500);
    }
  }

  if (action === 'preview' || action === 'import') {
    const url = cleanLink(input?.url);
    const activity = typeof input?.activity === 'string' && /^[a-z][a-z_]{1,23}$/.test(input.activity) ? input.activity : 'offroad';
    if (!url) return reply({ error: 'Paste the whole link, starting with https://' }, 400);
    const { error: denied } = await caller.rpc('event_link_import_check');
    if (denied) return reply({ error: denied.message.replace(/^pro_required:.*/, 'OnMyLead Pro is needed to add events.'), pro: /pro_required/.test(denied.message) }, 403);
    if (action === 'preview') {
      try {
        return reply({ preview: await preview(url, activity) });
      } catch (e) {
        return reply({ error: e instanceof Error ? e.message : String(e) }, 400);
      }
    }
    // import: the rider checked (and filled in) what the link shows.
    const ev = input?.event ?? {};
    const row: IngestRow = {
      key: `link|${url}`.slice(0, 300),
      title: String(ev.title ?? '').trim().slice(0, 100),
      details: String(ev.details ?? '').trim().slice(0, 5000),
      starts_at: String(ev.starts_at ?? ''),
      ends_at: String(ev.ends_at ?? ev.starts_at ?? ''),
      location_name: String(ev.location_name ?? '').trim().slice(0, 120),
      location_address: String(ev.location_address ?? '').trim().slice(0, 200),
      lat: Number(ev.lat), lng: Number(ev.lng),
      state: typeof ev.state === 'string' ? ev.state : null,
      website_url: url, source_url: url, source_site: isFacebook(url) ? 'Facebook' : new URL(url).hostname.replace(/^www\./, ''),
      activity,
    };
    if (!Number.isFinite(row.lat) || !Number.isFinite(row.lng)) return reply({ error: 'Pick where the event is.' }, 400);
    const { data, error } = await service.rpc('web_events_ingest', { p_source: null, p_rows: [row], p_found_by: who.user.id });
    if (error) return reply({ error: error.message }, 500);
    const o = (data ?? [])[0] as { id?: string; result: string; reason?: string; needs_photo?: boolean } | undefined;
    if (!o?.id) return reply({ error: o?.reason ? `That event can’t be added: ${o.reason}.` : 'That event can’t be added.' }, 400);
    const { data: e } = await service.from('rider_events').select('share_code').eq('id', o.id).single();
    const image = typeof ev.image_url === 'string' ? cleanLink(ev.image_url) : null;
    if (o.needs_photo && image) await copyPhoto(o.id, image);
    return reply({ id: o.id, share_code: e?.share_code ?? null, result: o.result });
  }

  return reply({ error: 'unknown action' }, 400);
});
