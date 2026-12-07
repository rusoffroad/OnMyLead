/**
 * Navigate to a Rider (5.0, Chris 2026-12-07): a rider taps another rider's dot in Group Ride and
 * the app draws a way to them along the roads and trails, worked out on the phone with the same
 * router the route builder snaps with (core/leg-router, core/trail-router).
 *
 * "Take the easiest and fastest route. Don't blindly send them down a hard trail because it's
 * closer." The open road-and-trail squares carry no difficulty, so the ratings come from the two
 * places the app really has them: Park Trails (a park's own levels, from OpenStreetMap) and rider
 * trails (Easy / Moderate / Hard / Extreme, picked by the rider who mapped them). A line of the
 * network that runs along a rated trail takes that trail's rating. Then:
 *
 * - the Faster Route is the plain shortest way;
 * - the Easier Route is the same search with Hard and Extreme trails counted many times their
 *   length, so it only takes one when there is no other way.
 *
 * Times use a plain riding speed, slowed on rated trails (a Hard trail is crawled, not ridden).
 * When the faster way uses a Hard trail and saves real time, the rider gets both with their times
 * and picks; otherwise there is one route. Where nothing nearby is rated, the screen says so
 * rather than call the route easy.
 *
 * Pure, so it is tested without a phone.
 */
import { distanceM, type LatLng } from './geo';
import type { Difficulty } from './nav-trails';
import type { ParkTrail } from './park-trails';
import { cumulativeM, locateOnRoute, lineLengthM } from './route';
import type { RoadLine, RouteProfile } from './trail-router';

import { tc } from './i18n';

/** A trail with a difficulty: a rated park trail or a rider trail. */
export type RatedLine = { pts: LatLng[]; difficulty: Difficulty };

const ORDER: Difficulty[] = ['easy', 'moderate', 'hard', 'extreme'];
const rank = (d: Difficulty) => ORDER.indexOf(d);
export const isHard = (d: Difficulty | null | undefined) => d === 'hard' || d === 'extreme';

/** A park's 1 (easiest) to 5 (hardest), the same way the map colours them (core/park-trails). */
export function parkDifficulty(level: number | null): Difficulty | null {
  if (level == null) return null;
  if (level <= 2) return 'easy';
  if (level === 3) return 'moderate';
  if (level === 4) return 'hard';
  return 'extreme';
}

/** The rated lines among park trails (unrated and closed ones carry no rating to use). */
export function ratedParkLines(trails: Pick<ParkTrail, 'level' | 'closed' | 'points'>[]): RatedLine[] {
  const out: RatedLine[] = [];
  for (const t of trails) {
    const d = t.closed ? null : parkDifficulty(t.level);
    if (d && t.points.length > 1) out.push({ pts: t.points, difficulty: d });
  }
  return out;
}

// --- Matching network lines to rated trails ----------------------------------------------------

/** A network point this close to a rated trail is on it (squares are simplified a few meters). */
export const MATCH_M = 20;
/** A line takes a rating when at least this share of its points lie along the rated trail. */
const MATCH_SHARE = 0.5;
const CELL = 60;

type Seg = { ax: number; ay: number; bx: number; by: number; d: Difficulty };

/** Rated trails indexed on a flat local grid, to ask "which rating is this spot on?" quickly. */
export class RatingIndex {
  private kx: number;
  private ky = 111_320;
  private ref: LatLng;
  private cells = new Map<string, Seg[]>();
  readonly empty: boolean;

  constructor(rated: RatedLine[]) {
    this.ref = rated[0]?.pts[0] ?? { lat: 0, lng: 0 };
    this.kx = 111_320 * Math.cos((this.ref.lat * Math.PI) / 180);
    this.empty = rated.length === 0;
    for (const r of rated) {
      for (let i = 1; i < r.pts.length; i++) {
        const [ax, ay] = this.xy(r.pts[i - 1]);
        const [bx, by] = this.xy(r.pts[i]);
        const s: Seg = { ax, ay, bx, by, d: r.difficulty };
        const x0 = Math.floor((Math.min(ax, bx) - MATCH_M) / CELL), x1 = Math.floor((Math.max(ax, bx) + MATCH_M) / CELL);
        const y0 = Math.floor((Math.min(ay, by) - MATCH_M) / CELL), y1 = Math.floor((Math.max(ay, by) + MATCH_M) / CELL);
        for (let cx = x0; cx <= x1; cx++) {
          for (let cy = y0; cy <= y1; cy++) {
            const k = `${cx},${cy}`;
            const cell = this.cells.get(k);
            if (cell) cell.push(s);
            else this.cells.set(k, [s]);
          }
        }
      }
    }
  }

  private xy(p: LatLng): [number, number] {
    return [(p.lng - this.ref.lng) * this.kx, (p.lat - this.ref.lat) * this.ky];
  }

  /** The hardest rating of a rated trail within MATCH_M of p, or null. */
  at(p: LatLng): Difficulty | null {
    if (this.empty) return null;
    const [x, y] = this.xy(p);
    const cell = this.cells.get(`${Math.floor(x / CELL)},${Math.floor(y / CELL)}`);
    if (!cell) return null;
    let best: Difficulty | null = null;
    for (const s of cell) {
      const dx = s.bx - s.ax, dy = s.by - s.ay;
      const len2 = dx * dx + dy * dy;
      const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((x - s.ax) * dx + (y - s.ay) * dy) / len2));
      const d = Math.hypot(x - (s.ax + t * dx), y - (s.ay + t * dy));
      if (d <= MATCH_M && (!best || rank(s.d) > rank(best))) best = s.d;
    }
    return best;
  }
}

/**
 * How many times its length a line counts on the Easier Route: Hard and Extreme trails are taken
 * only when there's no reasonable way round. Never below 1 (the router's guess must not overshoot).
 */
export const AVOID_COST: Record<Difficulty, number> = { easy: 1, moderate: 1.2, hard: 6, extreme: 20 };

/** How fast a rated trail is ridden, as a share of the plain riding speed. */
export const SPEED_SHARE: Record<Difficulty, number> = { easy: 1, moderate: 0.75, hard: 0.4, extreme: 0.25 };

/** The rating each network line runs along, or null (most lines: nothing rated there). */
export function lineRatings(lines: RoadLine[], index: RatingIndex): (Difficulty | null)[] {
  if (index.empty) return lines.map(() => null);
  return lines.map((l) => {
    const votes = new Map<Difficulty, number>();
    for (const p of l.pts) {
      const d = index.at(p);
      if (d) votes.set(d, (votes.get(d) ?? 0) + 1);
    }
    let pick: Difficulty | null = null;
    let n = 0;
    for (const c of votes.values()) n += c;
    if (n < Math.max(2, l.pts.length * MATCH_SHARE)) return null;
    let most = 0;
    for (const [d, c] of votes) {
      if (c > most || (c === most && pick && rank(d) > rank(pick))) {
        most = c;
        pick = d;
      }
    }
    return pick;
  });
}

/** The lines as the Easier Route weighs them: rated trails carry their AVOID_COST. */
export function easierLines(lines: RoadLine[], index: RatingIndex): RoadLine[] {
  const ratings = lineRatings(lines, index);
  return lines.map((l, i) => {
    const d = ratings[i];
    return d && AVOID_COST[d] !== 1 ? { ...l, avoid: AVOID_COST[d] } : l;
  });
}

// --- Measuring a found way -------------------------------------------------------------------

/** Plain riding speed for a route to a rider, in mph: trails are slow, roads less so. */
export const RIDE_MPH: Record<RouteProfile, number> = { trails: 12, roads: 30 };
const MPS_PER_MPH = 0.44704;

export type RouteMeasure = {
  lengthM: number;
  /** Moving time at the plain speed, slower on rated trails. */
  seconds: number;
  /** Meters along each rating (rated stretches only). */
  ratedM: Partial<Record<Difficulty, number>>;
  /** The hardest rating the way uses, or null when it uses none. */
  hardest: Difficulty | null;
};

export function measureRoute(points: LatLng[], index: RatingIndex, mph: number): RouteMeasure {
  const mps = mph * MPS_PER_MPH;
  let lengthM = 0, seconds = 0;
  const ratedM: Partial<Record<Difficulty, number>> = {};
  let hardest: Difficulty | null = null;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i];
    const m = distanceM(a, b);
    if (m <= 0) continue;
    const mid = { lat: (a.lat + b.lat) / 2, lng: (a.lng + b.lng) / 2 };
    const d = index.at(mid);
    lengthM += m;
    seconds += m / (mps * (d ? SPEED_SHARE[d] : 1));
    if (d) {
      ratedM[d] = (ratedM[d] ?? 0) + m;
      // A few meters of crossing doesn't make a way Hard.
      if ((ratedM[d] ?? 0) >= 50 && (!hardest || rank(d) > rank(hardest))) hardest = d;
    }
  }
  return { lengthM, seconds, ratedM, hardest };
}

// --- Picking what to show --------------------------------------------------------------------

export type RouteKind = 'easier' | 'faster' | 'only' | 'straight';
export type RouteOption = { kind: RouteKind; points: LatLng[] } & RouteMeasure;

/** The Faster Route is only offered when it saves this much: at least 3 minutes and 15%. */
export const MIN_SAVE_SEC = 180;
export const MIN_SAVE_SHARE = 0.15;

export type RouteChoice = {
  /** One or two ways; with two, the easier one is first and picked by default. */
  options: RouteOption[];
  /** No trail in this area carries a rating, so nothing here can say how hard the way is. */
  noRatings: boolean;
};

/**
 * What the rider sees from the two searches. `fast` is the plain shortest way, `easy` the one that
 * avoids rated Hard trails; either may be missing (no way found). With neither, a straight line
 * from `from` to `to`, said plainly.
 */
export function chooseRoutes(o: {
  fast: LatLng[] | null;
  easy: LatLng[] | null;
  from: LatLng;
  to: LatLng;
  index: RatingIndex;
  mph: number;
}): RouteChoice {
  const noRatings = o.index.empty;
  const m = (points: LatLng[], kind: RouteKind): RouteOption => ({ kind, points, ...measureRoute(points, o.index, o.mph) });
  if (!o.fast && !o.easy) return { options: [m([o.from, o.to], 'straight')], noRatings };
  if (!o.fast || !o.easy) return { options: [m((o.fast ?? o.easy)!, 'only')], noRatings };
  const fast = m(o.fast, 'faster');
  const easy = m(o.easy, 'easier');
  // The quickest way uses no Hard trail: it's the easiest too.
  if (!isHard(fast.hardest)) return { options: [{ ...fast, kind: 'only' }], noRatings };
  // No way round the Hard trail: one way, and the card says it has one.
  if (isHard(easy.hardest) && rank(easy.hardest!) >= rank(fast.hardest!)) return { options: [{ ...fast, kind: 'only' }], noRatings };
  const saves = easy.seconds - fast.seconds;
  if (saves >= Math.max(MIN_SAVE_SEC, easy.seconds * MIN_SAVE_SHARE)) return { options: [easy, fast], noRatings };
  // The Hard trail barely saves anything: just the easier way.
  return { options: [{ ...easy, kind: 'only' }], noRatings };
}

/** The option's name on the card. */
export function routeTitle(kind: RouteKind): string {
  if (kind === 'easier') return tc('Easier Route');
  if (kind === 'faster') return tc('Faster Route');
  if (kind === 'straight') return tc('Straight Line');
  return tc('Route');
}

/** "Uses 0.4 mi of a Hard Trail", or null when the way uses no Hard or Extreme trail. */
export function hardNote(o: Pick<RouteMeasure, 'hardest' | 'ratedM'>): string | null {
  if (!isHard(o.hardest)) return null;
  const m = (o.ratedM.hard ?? 0) + (o.ratedM.extreme ?? 0);
  const mi = (m / 1609.344).toFixed(1);
  return o.hardest === 'extreme' ? tc('Uses {mi} mi of Hard or Extreme Trail', { mi }) : tc('Uses {mi} mi of Hard Trail', { mi });
}

// --- Following the target --------------------------------------------------------------------

/** Re-route at most this often while the other rider moves (Battery Saver doubles it). */
export const REROUTE_EVERY_MS = 30_000;
/** ...and only once they're this far from where the route ends. */
export const TARGET_MOVED_M = 75;
/** Off the drawn way by this much: route again from here (not sooner than OFF_ROUTE_EVERY_MS). */
export const OFF_WAY_M = 80;
export const OFF_ROUTE_EVERY_MS = 10_000;
/** This close to the rider: you're with them. */
export const ARRIVED_M = 40;

/** Whether to work the way out again now. */
export function needsReroute(o: {
  now: number;
  routedAt: number;
  saver: boolean;
  target: LatLng;
  routedTo: LatLng;
  me: LatLng | null;
  points: LatLng[];
}): boolean {
  const since = o.now - o.routedAt;
  const every = REROUTE_EVERY_MS * (o.saver ? 2 : 1);
  if (since >= every && distanceM(o.target, o.routedTo) > TARGET_MOVED_M) return true;
  if (o.me && since >= OFF_ROUTE_EVERY_MS && o.points.length > 1) {
    const place = locateOnRoute(o.points, cumulativeM(o.points), o.me);
    if (place && place.offRouteM > OFF_WAY_M) return true;
  }
  return false;
}

/** How much of the way is left from where this rider is now: meters and moving seconds. */
export function remaining(o: RouteOption, me: LatLng | null): { m: number; sec: number } {
  if (!me || o.points.length < 2 || o.lengthM <= 0) return { m: o.lengthM, sec: o.seconds };
  if (o.kind === 'straight') {
    const m = distanceM(me, o.points[o.points.length - 1]);
    return { m, sec: (o.seconds * m) / o.lengthM };
  }
  const cum = cumulativeM(o.points);
  const total = cum[cum.length - 1] || lineLengthM(o.points);
  const place = locateOnRoute(o.points, cum, me);
  const left = Math.max(0, total - (place?.alongM ?? 0));
  return { m: left, sec: (o.seconds * left) / total };
}

/** The part of the way still ahead of this rider, for the map (the ridden part drops away). */
export function wayAhead(points: LatLng[], me: LatLng | null): LatLng[] {
  if (!me || points.length < 2) return points;
  const cum = cumulativeM(points);
  const place = locateOnRoute(points, cum, me);
  if (!place || place.offRouteM > OFF_WAY_M) return points;
  let i = 1;
  while (i < cum.length - 1 && cum[i] <= place.alongM) i++;
  const a = points[i - 1], b = points[i];
  const seg = cum[i] - cum[i - 1];
  const t = seg > 0 ? (place.alongM - cum[i - 1]) / seg : 0;
  const at = { lat: a.lat + (b.lat - a.lat) * t, lng: a.lng + (b.lng - a.lng) * t };
  return [at, ...points.slice(i)];
}
