import { useCallback, useEffect, useRef, useState } from 'react';

import type { ActivityId } from '@/core/activities';
import type { LatLng } from '@/core/geo';
import { findLeg, routeProfileFor } from '@/core/leg-router';
import {
  chooseRoutes, easierLines, needsReroute, RatingIndex, ratedParkLines, RIDE_MPH,
  type RatedLine, type RouteChoice, type RouteKind,
} from '@/core/rider-route';
import { MAX_SNAP_M, type RoadLine } from '@/core/trail-router';
import type { Tile } from '@/core/trails';
import { parkTrailsIn, savedParkTrailsIn } from '@/lib/park-trails';
import { publicTrailsIn, type Box } from '@/lib/nav-trails';
import { loadRoadLines } from '@/lib/trail-tiles';

/** Room round the two riders when asking which trails here are rated. */
const RATED_PAD_M = 2000;

function boxAround(a: LatLng, b: LatLng): Box {
  const dLat = RATED_PAD_M / 111_320;
  const dLng = RATED_PAD_M / (111_320 * Math.cos((((a.lat + b.lat) / 2) * Math.PI) / 180));
  return {
    minLat: Math.min(a.lat, b.lat) - dLat, maxLat: Math.max(a.lat, b.lat) + dLat,
    minLng: Math.min(a.lng, b.lng) - dLng, maxLng: Math.max(a.lng, b.lng) + dLng,
  };
}
const inside = (inner: Box, outer: Box) =>
  inner.minLat >= outer.minLat && inner.maxLat <= outer.maxLat && inner.minLng >= outer.minLng && inner.maxLng <= outer.maxLng;

/**
 * The rated trails round two spots: rated park trails (from the server, or the parks kept on the
 * phone with no signal) and rider trails (server only). Either can come back empty; a failed
 * request counts as nothing rated rather than stopping the route.
 */
async function ratedAround(box: Box, offline: boolean): Promise<RatedLine[]> {
  const parks = offline
    ? await savedParkTrailsIn(box).catch(() => [])
    : await parkTrailsIn(box).catch(() => savedParkTrailsIn(box).catch(() => []));
  const riders = offline ? [] : await publicTrailsIn(box).catch(() => []);
  return [
    ...ratedParkLines(parks),
    ...riders.filter((t) => t.status === 'public' && t.points.length > 1).map((t) => ({ pts: t.points, difficulty: t.difficulty })),
  ];
}

export type RiderRouteState = {
  /** Who the way leads to, or null when not navigating. */
  targetId: string | null;
  busy: boolean;
  choice: RouteChoice | null;
  /** The option on the map: the Easier Route unless the rider picked the Faster one. */
  picked: RouteKind | null;
  /** Where the current way ends (the target's spot when it was worked out). */
  routedTo: LatLng | null;
  routedAt: number;
};

const IDLE: RiderRouteState = { targetId: null, busy: false, choice: null, picked: null, routedTo: null, routedAt: 0 };

/**
 * Navigate to a Rider in Group Ride (core/rider-route): works out the way to another rider on the
 * phone, then keeps it up to date as they move, as this rider leaves the way, and as service
 * comes and goes. Only riders already on the map can be picked, so nothing new is shared.
 */
export function useRiderRoute(o: {
  /** Where a rider on the map is now (their last spot when they've gone quiet), or null. */
  spotOf: (riderId: string) => LatLng | null;
  me: LatLng | null;
  activity: ActivityId | null | undefined;
  offline: boolean;
  saver: boolean;
  now: number;
}) {
  const [state, setState] = useState<RiderRouteState>(IDLE);
  const ref = useRef(state);
  const run = useRef(0);
  const rated = useRef<{ box: Box; index: RatingIndex } | null>(null);
  const inputs = useRef(o);
  useEffect(() => {
    inputs.current = o;
  });

  const commit = useCallback((next: RiderRouteState) => {
    ref.current = next;
    setState(next);
  }, []);

  const solve = useCallback(async () => {
    const { spotOf, me, activity, offline } = inputs.current;
    const cur = ref.current;
    const target = cur.targetId ? spotOf(cur.targetId) : null;
    if (!cur.targetId || !target || !me) return;
    const mine = ++run.current;
    commit({ ...cur, busy: true });
    const box = boxAround(me, target);
    if (!rated.current || !inside(box, rated.current.box)) {
      const lines = await ratedAround(box, offline);
      if (mine !== run.current) return;
      rated.current = { box, index: new RatingIndex(lines) };
    }
    const index = rated.current.index;
    const profile = routeProfileFor(activity);
    const load = (tiles: Tile[]): Promise<RoadLine[]> => loadRoadLines(tiles, offline).catch(() => []);
    const fast = await findLeg(me, target, MAX_SNAP_M, load, profile).catch(() => null);
    if (mine !== run.current) return;
    // Nothing rated here: the easier search would only find the same way again.
    const easy = index.empty || !fast
      ? fast
      : await findLeg(me, target, MAX_SNAP_M, (t) => load(t).then((ls) => easierLines(ls, index)), profile).catch(() => null);
    if (mine !== run.current) return;
    const ends = (p: LatLng[] | null | undefined) => (p ? [me, ...p, target] : null);
    const choice = chooseRoutes({ fast: ends(fast?.points), easy: ends(easy?.points), from: me, to: target, index, mph: RIDE_MPH[profile] });
    const was = ref.current.picked;
    const kinds = choice.options.map((x) => x.kind);
    commit({
      ...ref.current,
      busy: false,
      choice,
      // A rider who picked the Faster Route keeps it while there is one.
      picked: was && kinds.includes(was) ? was : kinds[0],
      routedTo: target,
      routedAt: Date.now(),
    });
  }, [commit]);

  const start = useCallback(
    (targetId: string) => {
      run.current++;
      rated.current = null;
      commit({ ...IDLE, targetId });
      void solve();
    },
    [commit, solve],
  );

  const stop = useCallback(() => {
    run.current++;
    rated.current = null;
    commit(IDLE);
  }, [commit]);

  const pick = useCallback((kind: RouteKind) => commit({ ...ref.current, picked: kind }), [commit]);

  // Keep the way up to date: the other rider moved on, or this rider left the way.
  const { saver, now } = o;
  const target = state.targetId ? o.spotOf(state.targetId) : null;
  const tLat = target?.lat, tLng = target?.lng, mLat = o.me?.lat, mLng = o.me?.lng;
  useEffect(() => {
    const { spotOf, me } = inputs.current;
    const s = ref.current;
    const target = s.targetId ? spotOf(s.targetId) : null;
    if (!s.targetId || s.busy) return;
    if (!s.choice) {
      // Waiting for a first fix of either rider.
      if (target && me) void solve();
      return;
    }
    if (!target || !s.routedTo) return;
    const way = s.choice.options.find((x) => x.kind === s.picked) ?? s.choice.options[0];
    if (needsReroute({ now: Date.now(), routedAt: s.routedAt, saver, target, routedTo: s.routedTo, me, points: way.points })) void solve();
  }, [tLat, tLng, mLat, mLng, saver, now, solve]);

  return { ...state, target, start, stop, pick };
}
