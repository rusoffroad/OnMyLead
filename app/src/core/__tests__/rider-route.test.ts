import { describe, expect, it } from 'vitest';

import { distanceM, type LatLng } from '../geo';
import {
  ARRIVED_M, chooseRoutes, easierLines, hardNote, lineRatings, measureRoute, needsReroute, parkDifficulty, RatingIndex,
  ratedParkLines, remaining, REROUTE_EVERY_MS, RIDE_MPH, wayAhead,
} from '../rider-route';
import { lineLengthM } from '../route';
import { lineCost, routeAlongTrails, type RoadLine } from '../trail-router';

// Open country near Moab: meters east and north of O.
const O = { lat: 38.57, lng: -109.55 };
const at = (dx: number, dy: number): LatLng => ({ lat: O.lat + dy / 111_320, lng: O.lng + dx / (111_320 * Math.cos((O.lat * Math.PI) / 180)) });

function pts(corners: [number, number][]): LatLng[] {
  const out: LatLng[] = [];
  for (let i = 1; i < corners.length; i++) {
    const [ax, ay] = corners[i - 1], [bx, by] = corners[i];
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 50));
    for (let k = i === 1 ? 0 : 1; k <= n; k++) out.push(at(ax + ((bx - ax) * k) / n, ay + ((by - ay) * k) / n));
  }
  return out;
}
const road = (corners: [number, number][]): RoadLine => ({ cost: 1, cls: 'track', pts: pts(corners) });

// A and B 1 km apart. The straight track between them is a park trail rated 4 (Hard); the way
// round is unrated and much longer.
const A = at(0, 0);
const B = at(1000, 0);
const direct = road([[0, 0], [1000, 0]]);
const longWay = road([[0, 0], [0, 1500], [1000, 1500], [1000, 0]]);
const shortWay = road([[0, 0], [0, 300], [1000, 300], [1000, 0]]);
const hardPark = { level: 4, closed: false, points: pts([[0, 0], [1000, 0]]) };
const mph = RIDE_MPH.trails;

describe('trail ratings the app has', () => {
  it('reads park levels the way the map colours them', () => {
    expect([1, 2, 3, 4, 5, null].map(parkDifficulty)).toEqual(['easy', 'easy', 'moderate', 'hard', 'extreme', null]);
  });
  it('skips closed and unrated park trails', () => {
    expect(ratedParkLines([hardPark, { ...hardPark, closed: true }, { ...hardPark, level: null }])).toHaveLength(1);
  });
  it('finds the rating at a spot, within a few meters of the rated line', () => {
    const idx = new RatingIndex(ratedParkLines([hardPark]));
    expect(idx.at(at(500, 8))).toBe('hard');
    expect(idx.at(at(500, 200))).toBeNull();
    expect(new RatingIndex([]).empty).toBe(true);
  });
  it('gives a network line the rating of the trail it runs along, and none to the rest', () => {
    const idx = new RatingIndex(ratedParkLines([hardPark]));
    expect(lineRatings([direct, longWay], idx)).toEqual(['hard', null]);
  });
  it('weighs a rated Hard line many times its length, and nothing else changes', () => {
    const idx = new RatingIndex(ratedParkLines([hardPark]));
    const [d, w] = easierLines([direct, longWay], idx);
    expect(lineCost(d)).toBeGreaterThan(5);
    expect(lineCost(w)).toBe(1);
    expect(lineCost(direct)).toBe(1);
  });
});

describe('the two ways to a rider', () => {
  const idx = new RatingIndex(ratedParkLines([hardPark]));
  const fastOn = (lines: RoadLine[]) => routeAlongTrails(lines, A, B, 50)!.points;
  const easyOn = (lines: RoadLine[]) => routeAlongTrails(easierLines(lines, idx), A, B, 50)!.points;

  it('the plain search takes the Hard trail; the easier one goes round', () => {
    expect(lineLengthM(fastOn([direct, longWay]))).toBeLessThan(1100);
    expect(lineLengthM(easyOn([direct, longWay]))).toBeGreaterThan(3900);
  });

  it('a Hard trail is ridden slower', () => {
    const m = measureRoute(fastOn([direct, longWay]), idx, mph);
    expect(m.hardest).toBe('hard');
    expect(m.seconds).toBeGreaterThan(m.lengthM / (mph * 0.44704) * 2);
    expect(hardNote(m)).toBe('Uses 0.6 mi of Hard Trail');
  });

  it('offers both, easier first, when the Hard trail saves real time', () => {
    const c = chooseRoutes({ fast: fastOn([direct, longWay]), easy: easyOn([direct, longWay]), from: A, to: B, index: idx, mph });
    expect(c.options.map((o) => o.kind)).toEqual(['easier', 'faster']);
    expect(c.options[0].hardest).toBeNull();
    expect(c.options[1].seconds).toBeLessThan(c.options[0].seconds);
    expect(c.noRatings).toBe(false);
  });

  it('keeps only the easier way when the Hard trail barely saves anything', () => {
    const c = chooseRoutes({ fast: fastOn([direct, shortWay]), easy: easyOn([direct, shortWay]), from: A, to: B, index: idx, mph });
    expect(c.options.map((o) => o.kind)).toEqual(['only']);
    expect(c.options[0].hardest).toBeNull();
  });

  it('with nothing rated nearby, one way and an honest note', () => {
    const none = new RatingIndex([]);
    const p = fastOn([direct, longWay]);
    const c = chooseRoutes({ fast: p, easy: p, from: A, to: B, index: none, mph });
    expect(c.options.map((o) => o.kind)).toEqual(['only']);
    expect(c.noRatings).toBe(true);
  });

  it('with no way along the trails, a straight line said plainly', () => {
    const c = chooseRoutes({ fast: null, easy: null, from: A, to: B, index: idx, mph });
    expect(c.options[0].kind).toBe('straight');
    expect(c.options[0].points).toEqual([A, B]);
  });

  it('when the only way is the Hard trail, one way that says so', () => {
    const p = fastOn([direct]);
    const c = chooseRoutes({ fast: p, easy: p, from: A, to: B, index: idx, mph });
    expect(c.options.map((o) => o.kind)).toEqual(['only']);
    expect(hardNote(c.options[0])).toMatch(/Hard Trail/);
  });
});

describe('following a moving rider', () => {
  const way = pts([[0, 0], [1000, 0]]);
  const base = { routedAt: 0, saver: false, routedTo: B, me: A, points: way };

  it('waits, then re-routes only once the rider has moved on', () => {
    expect(needsReroute({ ...base, now: REROUTE_EVERY_MS - 1, target: at(1200, 0) })).toBe(false);
    expect(needsReroute({ ...base, now: REROUTE_EVERY_MS, target: at(1200, 0) })).toBe(true);
    expect(needsReroute({ ...base, now: REROUTE_EVERY_MS * 5, target: at(1030, 0) })).toBe(false);
  });
  it('Battery Saver re-routes half as often', () => {
    expect(needsReroute({ ...base, saver: true, now: REROUTE_EVERY_MS, target: at(1200, 0) })).toBe(false);
    expect(needsReroute({ ...base, saver: true, now: REROUTE_EVERY_MS * 2, target: at(1200, 0) })).toBe(true);
  });
  it('re-routes when this rider leaves the way', () => {
    expect(needsReroute({ ...base, now: 11_000, target: B, me: at(500, 200) })).toBe(true);
    expect(needsReroute({ ...base, now: 11_000, target: B, me: at(500, 20) })).toBe(false);
  });
  it('counts down what is left and drops the ridden part', () => {
    const idx = new RatingIndex([]);
    const o = { kind: 'only' as const, points: way, ...measureRoute(way, idx, mph) };
    const left = remaining(o, at(400, 0));
    expect(left.m).toBeGreaterThan(590);
    expect(left.m).toBeLessThan(610);
    const ahead = wayAhead(way, at(400, 0));
    expect(distanceM(ahead[0], at(400, 0))).toBeLessThan(2);
    expect(lineLengthM(ahead)).toBeCloseTo(600, -1);
    expect(ARRIVED_M).toBeLessThan(100);
  });
});
