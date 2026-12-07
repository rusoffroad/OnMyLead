import { describe, expect, it } from 'vitest';

import { extendTrail, type LeaderTrail } from '../freeride';
import type { LatLng } from '../geo';
import {
  keepSame, lastCrossing, ridden, TRACKLINE_BREAK_M, TRACKLINE_TAIL_KEEP_M, TRACKLINE_TAIL_STALE_MS, TrailTail, tracklineError, tracklineWithPassed, tracklineMode, tracklineOn, tracklinePieces,
} from '../leader-trackline';
import { cumulativeM } from '../route';

const start: LatLng = { lat: 38.5, lng: -109.5 };
const M_LAT = 111_195;
const M_LNG = 111_195 * Math.cos((start.lat * Math.PI) / 180);
/** A spot `n` meters north and `e` meters east of the start. */
const at = (n: number, e = 0): LatLng => ({ lat: start.lat + n / M_LAT, lng: start.lng + e / M_LNG });

/** Spots every `step` meters along straight legs between the given corners (meters north/east). */
function path(corners: [number, number][], step = 15): LatLng[] {
  const out: LatLng[] = [at(corners[0][0], corners[0][1])];
  for (let c = 1; c < corners.length; c++) {
    const [n0, e0] = corners[c - 1];
    const [n1, e1] = corners[c];
    const len = Math.hypot(n1 - n0, e1 - e0);
    const k = Math.max(1, Math.round(len / step));
    for (let i = 1; i <= k; i++) out.push(at(n0 + ((n1 - n0) * i) / k, e0 + ((e1 - e0) * i) / k));
  }
  return out;
}

/** Through the real trail builder, so the test sees what a phone would draw. */
function trail(spots: LatLng[]): LatLng[] {
  let t: LeaderTrail | null = null;
  for (const p of spots) t = extendTrail(t, 'ride', 'lead', p, 1000);
  return t!.points;
}

describe('lastCrossing', () => {
  it('a straight ride never crosses itself: the whole line is fresh', () => {
    const pts = trail(path([[0, 0], [3000, 0]]));
    expect(lastCrossing(pts)).toEqual({ from: 0, crossings: 0 });
    const t = tracklinePieces(pts);
    expect(t.old).toEqual([]);
    expect(t.fresh).toHaveLength(1);
    expect(t.fresh[0]).toHaveLength(pts.length);
  });

  it('a tight hairpin is not a crossing (the line just behind the leader never counts)', () => {
    // Up 400 m, across 10 m, back down 40 m: the two legs are 10 m apart but only ~50 m apart along the line.
    const pts = trail(path([[0, 0], [400, 0], [400, 10], [360, 10]], 5));
    expect(lastCrossing(pts).crossings).toBe(0);
  });

  it('crossing the line at a right angle starts the fresh line at the crossing', () => {
    // North 600 m, east 300, south 300, then west across the first leg and on for 300 m.
    const pts = trail(path([[0, 0], [600, 0], [600, 300], [300, 300], [300, -300]]));
    const { from, crossings } = lastCrossing(pts);
    expect(crossings).toBe(1);
    // The fresh line starts within a couple of spots of where the leader reached the first leg (east 0).
    const crossAt = pts[from + 1];
    expect(Math.abs((crossAt.lng - start.lng) * M_LNG)).toBeLessThan(30);
    expect(Math.abs((crossAt.lat - start.lat) * M_LAT - 300)).toBeLessThan(5);
    const t = tracklinePieces(pts);
    expect(t.old.length).toBe(1);
    expect(t.fresh.length).toBe(1);
    // The two meet at the same spot, so there's no gap in the drawn line.
    expect(t.old[0][t.old[0].length - 1]).toEqual(t.fresh[0][0]);
  });

  it('doubling back on an out-and-back trail: the whole way back is one fresh line', () => {
    // Out 1500 m, a 30 m turnaround, then back down the same trail with GPS wandering up to 6 m.
    const out = path([[0, 0], [1500, 0], [1500, 30]]);
    const back = path([[1500, 30], [0, 4]]).map((p, i) => at((p.lat - start.lat) * M_LAT, 4 + 6 * Math.sin(i / 3)));
    const pts = trail([...out, ...back]);
    const { from, crossings } = lastCrossing(pts);
    expect(crossings).toBe(1);
    // The fresh line starts at the turnaround (within the few dozen meters a tight turn counts as
    // standing still, TRACKLINE_STILL_M), not part way back down.
    expect((pts[from].lat - start.lat) * M_LAT).toBeGreaterThan(1400);
    const t = tracklinePieces(pts);
    const freshLen = t.fresh.flat().length;
    expect(freshLen).toBeGreaterThan(back.length * 0.85);
  });

  it('drifting off the old line for a moment on the way back is still the same pass', () => {
    // Back down the trail, but 40 m off it for 30 m in the middle (went round a rock), then back on.
    const out = path([[0, 0], [1200, 0], [1200, 20]]);
    const back = path([[1200, 20], [700, 0], [690, 40], [660, 40], [650, 0], [0, 0]]);
    const pts = trail([...out, ...back]);
    expect(lastCrossing(pts).crossings).toBe(1);
  });

  it('a second lap of a loop makes the first lap old and the second fresh', () => {
    const lap: [number, number][] = [[0, 0], [800, 0], [800, 800], [0, 800], [0, 0]];
    const once = path(lap);
    const pts = trail([...once, ...path(lap).slice(1), ...path([[0, 0], [400, 0]]).slice(1)]);
    const t = tracklinePieces(pts);
    expect(t.crossings).toBeGreaterThanOrEqual(1);
    // Everything from before the leader came back to the start is old.
    expect(t.freshFrom).toBeGreaterThan(once.length * 0.9);
    expect(t.freshFrom).toBeLessThan(once.length + 3);
  });

  it('catches a crossing between widely spaced spots (a fast leader, or spots heard only now and then)', () => {
    // Spots 150 m apart: no two spots are near each other, but the lines cross.
    const pts = path([[0, 0], [1500, 0], [1500, 600], [750, 600], [750, -600]], 150);
    expect(lastCrossing(pts).crossings).toBe(1);
  });

  it('the latest crossing wins when the leader crosses the line more than once', () => {
    // A zigzag that crosses the first leg twice.
    const pts = trail(path([[0, 0], [1000, 0], [1000, 200], [700, 200], [700, -200], [400, -200], [400, 200]]));
    const { from, crossings } = lastCrossing(pts);
    expect(crossings).toBe(2);
    expect((pts[from + 1].lat - start.lat) * M_LAT).toBeLessThan(450);
  });

  it('handles a long day quickly', () => {
    const pts: LatLng[] = [];
    for (let i = 0; i < 5000; i++) pts.push(at(Math.sin(i / 400) * 3000, i * 3));
    const t0 = Date.now();
    tracklinePieces(pts);
    expect(Date.now() - t0).toBeLessThan(250);
  });
});

describe('stops', () => {
  it('GPS wander while the leader is stopped never fades the line behind them', () => {
    // 2 km out, then 40 spots wandering up to 15 m each way around a lunch stop (a phone in a
    // pocket under trees), then on another 1 km.
    const out = path([[0, 0], [2000, 0]]);
    const wander = Array.from({ length: 40 }, (_, i) => at(2000 + 15 * Math.sin(i * 1.7), 15 * Math.cos(i * 2.3)));
    const on = path([[2000, 0], [3000, 0]]).slice(1);
    const pts = trail([...out, ...wander, ...on]);
    const { from } = lastCrossing(pts);
    // Whatever the scribble at the stop does, the morning's 2 km stays bright.
    expect((pts[from].lat - start.lat) * M_LAT).toBeLessThan(10);
  });
});

describe('ridden', () => {
  it('breaks the line where the phone missed the leader for a long way, never drawing across', () => {
    const a = path([[0, 0], [300, 0]]);
    const b = path([[300 + TRACKLINE_BREAK_M + 200, 0], [1200, 0]]);
    const pieces = ridden([...a, ...b]);
    expect(pieces).toHaveLength(2);
    expect(pieces[0]).toHaveLength(a.length);
  });

  it('still draws the line when the leader is heard only every 45 s at highway speed', () => {
    // Max Battery Saver or the backup poll: about 1.3 km between spots at 30 m/s.
    const pts = trail(path([[0, 0], [13_000, 0]], 1_300));
    expect(ridden(pts)).toHaveLength(1);
    expect(tracklinePieces(pts).fresh.flat().length).toBe(pts.length);
  });

  it('drops a lone spot that has nothing to join', () => {
    expect(ridden([at(0), at(5000)])).toEqual([]);
    expect(tracklinePieces([at(0)]).fresh).toEqual([]);
    expect(tracklinePieces(null).fresh).toEqual([]);
  });
});

describe('tracklineOn', () => {
  it('is on unless the leader turned it off, and on for rides from before the switch existed', () => {
    expect(tracklineOn({ leader_trackline: true })).toBe(true);
    expect(tracklineOn({ leader_trackline: false })).toBe(false);
    expect(tracklineOn({})).toBe(true);
    expect(tracklineOn(null)).toBe(true);
  });
});

describe('keepSame', () => {
  it('reuses the pieces that did not change, so the map redraws only the growing one', () => {
    const base = trail(path([[0, 0], [600, 0], [600, 300], [300, 300], [300, -300]]));
    const a = tracklinePieces(base);
    const b = keepSame(a, tracklinePieces([...base, at(300, -320)]));
    expect(b.old[0]).toBe(a.old[0]);
    expect(b.fresh[0]).not.toBe(a.fresh[0]);
    expect(b.fresh[0].length).toBe(a.fresh[0].length + 1);
    // Nothing new: the very same object comes back.
    expect(keepSame(b, tracklinePieces([...base, at(300, -320)]))).toBe(b);
    expect(keepSame(null, a)).toBe(a);
  });
});

describe('tracklineError', () => {
  it('explains a server without the switch, a rider who isn’t the leader, and no signal', () => {
    expect(tracklineError('Could not find the function public.set_leader_trackline(p_on, p_ride) in the schema cache')).toMatch(/next server update/);
    expect(tracklineError('Only the leader can do that.')).toBe('Only the leader can do that.');
    expect(tracklineError('TypeError: Network request failed')).toMatch(/No signal/);
    expect(tracklineError('Something else')).toBe('Something else');
  });
});

describe('clearing behind the group (TrailTail)', () => {
  const NOW = 10_000_000;
  /** The leader's trail as a phone keeps it (ride 'ride', leader 'lead'). */
  function keptTrail(spots: LatLng[]): LeaderTrail {
    let t: LeaderTrail | null = null;
    for (const p of spots) t = extendTrail(t, 'ride', 'lead', p, NOW);
    return t!;
  }
  const rider = (id: string, spot: LatLng | null, atMs: number | null = NOW) => ({ id, at: spot, atMs });
  /** Meters along the trail where the line now starts. */
  const startsAt = (t: LeaderTrail, cut: number) => cumulativeM(t.points)[cut];

  it('picks the mode: clear by default and for rides saved before the column, keep only when asked', () => {
    expect(tracklineMode(null)).toBe('clear');
    expect(tracklineMode({})).toBe('clear');
    expect(tracklineMode({ leader_trackline_mode: null })).toBe('clear');
    expect(tracklineMode({ leader_trackline_mode: 'clear' })).toBe('clear');
    expect(tracklineMode({ leader_trackline_mode: 'keep' })).toBe('keep');
    expect(tracklineMode({ leader_trackline_mode: 'junk' })).toBe('clear');
  });

  it('clears the line up to just behind the last rider in line', () => {
    const t = keptTrail(path([[0, 0], [3000, 0]]));
    const tail = new TrailTail();
    const cut = tail.cut(t, [rider('lead', at(3000)), rider('a', at(2500)), rider('b', at(1200)), rider('c', at(2000))], NOW);
    expect(startsAt(t, cut)).toBeGreaterThan(1200 - TRACKLINE_TAIL_KEEP_M - 40);
    expect(startsAt(t, cut)).toBeLessThanOrEqual(1200 - TRACKLINE_TAIL_KEEP_M + 1);
    // And the pieces drawn from there start there.
    expect(tracklinePieces(t.points.slice(cut)).fresh[0][0]).toEqual(t.points[cut]);
  });

  it('keeps the whole line while the group is still at the start, or nobody else is on the trail', () => {
    const t = keptTrail(path([[0, 0], [2000, 0]]));
    expect(new TrailTail().cut(t, [rider('lead', at(2000)), rider('a', at(20))], NOW)).toBe(0);
    expect(new TrailTail().cut(t, [rider('lead', at(2000))], NOW)).toBe(0);
    // A rider who took another way (far off the trail) holds nothing back, and clears nothing either.
    expect(new TrailTail().cut(t, [rider('lead', at(2000)), rider('x', at(1000, 5000))], NOW)).toBe(0);
    expect(new TrailTail().cut(null, [rider('a', at(10))], NOW)).toBe(0);
  });

  it('moves up as the last rider rides on, and never past the leader\'s newest piece', () => {
    const t = keptTrail(path([[0, 0], [2000, 0]]));
    const tail = new TrailTail();
    const c1 = tail.cut(t, [rider('lead', at(2000)), rider('a', at(500))], NOW);
    const c2 = tail.cut(t, [rider('lead', at(2000)), rider('a', at(1500))], NOW);
    expect(c2).toBeGreaterThan(c1);
    const c3 = tail.cut(t, [rider('lead', at(2000)), rider('a', at(2000))], NOW);
    expect(c3).toBeLessThanOrEqual(t.points.length - 2);
  });

  it('on an out-and-back, a rider still on the way out keeps the line they have yet to ride', () => {
    // Leader rides 1.5 km north and back 1 km; a rider is 300 m in on the way out, right beside the way back.
    const t = keptTrail(path([[0, 0], [1500, 0], [1500, 8], [500, 8]]));
    const tail = new TrailTail();
    const cut = tail.cut(t, [rider('lead', at(500, 8)), rider('a', at(300))], NOW);
    expect(startsAt(t, cut)).toBeLessThan(300);
    // Riding on north, then back south past where the line first came alongside the way back.
    for (const n of [600, 900, 1200, 1400, 1490]) tail.cut(t, [rider('lead', at(500, 8)), rider('a', at(n))], NOW);
    let back = 0;
    for (const n of [1500, 1450, 1400, 1350, 1300, 1250, 1200]) back = tail.cut(t, [rider('lead', at(500, 8)), rider('a', at(n, 8))], NOW);
    // Now the way out is behind everyone: the line runs from just behind the rider on the way back.
    expect(startsAt(t, back)).toBeGreaterThan(1500 + 150);
    // So the old way out no longer shows where the group comes back over it.
    expect(tracklinePieces(t.points.slice(back)).old).toEqual([]);
  });

  it('a rider who left the ride, or has shared no spot for a while, stops holding the line back', () => {
    const t = keptTrail(path([[0, 0], [3000, 0]]));
    const tail = new TrailTail();
    tail.cut(t, [rider('lead', at(3000)), rider('a', at(2500)), rider('slow', at(100))], NOW);
    // 'slow' left the ride.
    expect(startsAt(t, tail.cut(t, [rider('lead', at(3000)), rider('a', at(2500))], NOW))).toBeGreaterThan(2000);
    // 'gone' stopped sharing long ago: their old spot no longer holds the line.
    const t2 = new TrailTail();
    const stale = NOW - TRACKLINE_TAIL_STALE_MS - 1;
    expect(startsAt(t, t2.cut(t, [rider('lead', at(3000)), rider('a', at(2500)), rider('gone', at(100), stale)], NOW))).toBeGreaterThan(2000);
    // ...but once they share again, the line comes back behind them.
    expect(startsAt(t, t2.cut(t, [rider('lead', at(3000)), rider('a', at(2500)), rider('gone', at(100))], NOW))).toBeLessThan(100);
  });

  it('a rider with no spot right now still holds the line where they were last seen', () => {
    const t = keptTrail(path([[0, 0], [3000, 0]]));
    const tail = new TrailTail();
    tail.cut(t, [rider('lead', at(3000)), rider('a', at(2500)), rider('b', at(800))], NOW);
    const cut = tail.cut(t, [rider('lead', at(3000)), rider('a', at(2600)), rider('b', null, NOW - 60_000)], NOW);
    expect(startsAt(t, cut)).toBeLessThan(800);
  });

  it('starts over with a new leader', () => {
    const t = keptTrail(path([[0, 0], [3000, 0]]));
    const tail = new TrailTail();
    tail.cut(t, [rider('lead', at(3000)), rider('a', at(2500))], NOW);
    let other: LeaderTrail | null = null;
    for (const p of path([[0, 100], [3000, 100]])) other = extendTrail(other, 'ride', 'lead2', p, NOW);
    expect(tail.cut(other!, [rider('lead2', at(3000, 100)), rider('a', at(5000, 5000))], NOW)).toBe(0);
  });
});

describe('the part behind the group drawn as old (tracklineWithPassed)', () => {
  it('draws everything before the passed spot faded and the rest fresh, sharing the spot where they meet', () => {
    const pts = trail(path([[0, 0], [3000, 0]]));
    const cut = 40;
    const t = tracklineWithPassed(pts, cut);
    expect(t.old).toHaveLength(1);
    expect(t.old[0]).toEqual(pts.slice(0, cut + 1));
    expect(t.fresh).toHaveLength(1);
    expect(t.fresh[0]).toEqual(pts.slice(cut));
    expect(t.freshFrom).toBe(cut);
  });

  it('with nothing passed it is the plain trackline', () => {
    const pts = trail(path([[0, 0], [1500, 0], [1500, 8], [0, 8]]));
    expect(tracklineWithPassed(pts, 0)).toEqual(tracklinePieces(pts));
    expect(tracklineWithPassed(null, 5)).toEqual(tracklinePieces(null));
  });

  it('keeps the newest piece fresh even when everything else is passed', () => {
    const pts = trail(path([[0, 0], [1000, 0]]));
    const t = tracklineWithPassed(pts, 10_000);
    expect(t.fresh[0]).toEqual(pts.slice(-2));
    expect(t.old[0]).toHaveLength(pts.length - 1);
  });

  it('the leader heading back out over the passed line: old runs on to where the fresh pass starts', () => {
    // Out 1.5 km and back 1 km; the group has passed the first 1.2 km of the way out.
    const pts = trail(path([[0, 0], [1500, 0], [1500, 8], [500, 8]]));
    const cum = cumulativeM(pts);
    const cut = cum.findIndex((m) => m >= 1200);
    const t = tracklineWithPassed(pts, cut);
    // The fresh line is the way back only, and the whole way out reads as old.
    expect(t.freshFrom).toBeGreaterThan(cut);
    expect(cum[t.freshFrom]).toBeGreaterThan(1400);
    expect(t.old.flat().length).toBe(t.freshFrom + 1);
    expect(t.fresh[0][0]).toEqual(t.old[t.old.length - 1].at(-1));
  });

  it('a crossing in the part the group already passed never fades the line ahead', () => {
    // A small loop back over the start early on, then a long straight run.
    const pts = trail(path([[0, 0], [300, 0], [300, 300], [-100, 300], [-100, 150], [3000, 150]]));
    const cum = cumulativeM(pts);
    const cut = cum.findIndex((m) => m >= 1600);
    const t = tracklineWithPassed(pts, cut);
    expect(t.freshFrom).toBe(cut);
    expect(t.crossings).toBe(0);
  });
});
