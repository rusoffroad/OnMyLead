import { memo, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type Ref } from 'react';
import { Platform, Pressable, View } from 'react-native';

import { Colors, RideColors, themedStyles } from '@/constants/theme';
import { followCamShouldMove } from '@/core/follow-camera';
import type { LatLng } from '@/core/geo';
import { followCamDurationMs } from '@/core/glide';
import { symbolLabel, waypointSymbol } from '@/core/waypoint-symbols';
import { stopNumber, stopTimeLabel, type Waypoint } from '@/core/waypoints';
import type { TrailMap } from '@/hooks/use-trail-map';
import { track } from '@/lib/analytics';
import type { TracklinePieces } from '@/core/leader-trackline';
import { guideMapLine, type GuideLine } from './guide-line';
import type { GroupMapHandle, MapRider } from './group-map-types';
import { tracklineMapLines } from './leader-trackline-ink';
import { useFollowCamera, type FollowFix } from './use-follow-camera';
import type { MapGesture } from './mapbox-map-types';
import { useKeepCenteredPref } from '@/hooks/use-keep-centered';
import { useGlide } from './use-glide';
import { RiderPin } from './rider-pin';
import { MapboxMap, MapboxMarker, type MapLine, type MapboxMapHandle, type MapboxOwnFix } from './mapbox-map';
import { StopPin, WaypointPin } from './waypoint-blaze';

import { t } from '@/lib/i18n';
type Inset = { top: number; right: number; bottom: number; left: number };

/** The map's own location feed counts as quiet after this long without a fix (ms). */
const NATIVE_QUIET_MS = 4000;

/**
 * Ride Mode's live map on Mapbox: the same riders, route, waypoints and regroup pin as the flat
 * map (group-map.tsx), framed and followed the same way, in the rider's look (satellite, topo or
 * 3D Terrain's raised satellite ground).
 */
export function GroupMapboxMap({
  riders, regroup, route, trackline, meId, onPressRider, trail, waypoints, onPressWaypoint, onLongPressMap, edgePadding, fallback,
  onReady, onUserMove, onUserZoom, follow, locationEveryMs = 1000, myFix, guide, ref,
}: {
  riders: MapRider[];
  meId?: string;
  route?: LatLng[] | null;
  /** Navigate to a Rider (5.0): the way to the rider being navigated to, over everything else. */
  guide?: GuideLine | null;
  trackline?: TracklinePieces | null;
  regroup: { lat: number; lng: number; label: string | null } | null;
  onPressRider?: (id: string) => void;
  trail: TrailMap;
  waypoints?: Waypoint[];
  onPressWaypoint?: (w: Waypoint) => void;
  onLongPressMap?: (p: LatLng) => void;
  edgePadding: Inset;
  fallback?: LatLng | null;
  onReady?: () => void;
  onUserMove?: () => void;
  /** The rider pinched, double-tapped or turned the map (the Mapbox maps; Follow Me keeps going, 5.0). */
  onUserZoom?: () => void;
  follow?: { inset: Inset } | null;
  locationEveryMs?: number;
  myFix?: FollowFix | null;
  ref?: Ref<GroupMapHandle>;
}) {
  const map = useRef<MapboxMapHandle>(null);
  // How many riders open a Mapbox map, and in which look (Admin > Analytics), to watch Mapbox's free allowance.
  useEffect(() => {
    track('mapbox_map_opened', { platform: Platform.OS, screen: 'ride_mode', look: trail.look });
    // Once per map, not per look change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [ready, setReady] = useState(false);
  const fitted = useRef<'no' | 'riders' | 'route'>('no');
  const [mapHeading, setMapHeading] = useState(0);
  const lastFix = useRef<LatLng | null>(null);
  const followed = useRef<LatLng | null>(null);
  const followRun = useRef(0);
  const followRef = useRef(follow);
  const everyMs = useRef(locationEveryMs);
  useEffect(() => {
    followRef.current = follow;
    everyMs.current = locationEveryMs;
  }, [follow, locationEveryMs]);

  // Any touch that moves the map keeps the opening frame from coming back.
  const userMoved = useCallback(() => {
    fitted.current = 'route';
  }, []);

  const cam = useFollowCamera(map);
  useImperativeHandle(ref, () => ({
    centerOn: async (p, inset, opts) => {
      fitted.current = 'route';
      // Center on Me allows the follow camera's one zoom out again.
      cam.stop();
      map.current?.centerOn(p, inset, opts);
    },
  }), [cam]);

  // Follow Me: keep the rider's own spot on screen as they move (core/follow-camera: zoom out
  // once, then move the map), zooming in at intersections when that's on (jitter under a couple of meters skipped).
  // When the map's own location feed last reported (it drives the camera while it does).
  const nativeAt = useRef(0);
  const onOwnFix = useCallback((f: FollowFix) => {
    lastFix.current = { lat: f.lat, lng: f.lng };
    const fl = followRef.current;
    if (!fl || !followCamShouldMove(followed.current, f)) return;
    fitted.current = 'route';
    // Only a fix the camera used counts as followed, so one skipped while a step is still
    // running (a slow junction lookup) doesn't make the next one look like jitter.
    const run = followRun.current;
    void cam.step(f, fl.inset, followCamDurationMs(everyMs.current)).then((took) => {
      // Not after Follow Me was switched off or restarted while the step ran.
      if (took && run === followRun.current) followed.current = { lat: f.lat, lng: f.lng };
    });
  }, [cam]);
  // Ride Mode's own GPS keeps the camera going whenever the map's location feed is quiet.
  const backupLat = myFix?.lat;
  const backupLng = myFix?.lng;
  useEffect(() => {
    // Quiet means no map fix for longer than its own interval (15 s or more on Battery Saver).
    if (!myFix || Date.now() - nativeAt.current < Math.max(NATIVE_QUIET_MS, 2 * (everyMs.current ?? 0))) return;
    onOwnFix(myFix);
    // Only when the fix moves.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [backupLat, backupLng]);
  const followOn = !!follow;
  useEffect(() => {
    followRun.current++;
    if (!followOn) {
      followed.current = null;
      cam.stop();
      return;
    }
    const f = lastFix.current;
    if (f && followRef.current) {
      followed.current = f;
      cam.start(f, followRef.current.inset);
    }
  }, [followOn, cam]);

  // A drag pauses Follow Me (the screen decides); a pinch, double tap or turn keeps following, and
  // with Keep Me Centered puts the dot straight back in the middle at the new zoom (5.0).
  const [keepCentered] = useKeepCenteredPref();
  const userGesture = useCallback((g: MapGesture) => {
    if (g === 'drag') return onUserMove?.();
    onUserZoom?.();
    const f = lastFix.current;
    const fl = followRef.current;
    if (!keepCentered || !f || !fl) return;
    followed.current = f;
    cam.start(f, fl.inset);
  }, [onUserMove, onUserZoom, keepCentered, cam]);

  // Frame the group (and the route) once, as the flat map does; then the rider's moves win.
  useEffect(() => {
    if (!ready) return;
    const pts: LatLng[] = riders.filter((r) => r.lat != null && r.lng != null).map((r) => ({ lat: r.lat!, lng: r.lng! }));
    if (route?.length) pts.push(...route);
    const want = route?.length ? 'route' : 'riders';
    if (fitted.current !== want && fitted.current !== 'route' && pts.length) {
      map.current?.fit(pts, edgePadding, false);
      fitted.current = want;
    } else if (fitted.current === 'no' && !pts.length && fallback) {
      map.current?.fit([fallback], edgePadding, false);
      fitted.current = 'riders';
    }
  }, [ready, riders, route, edgePadding, fallback]);

  // The route, then the Leader Trackline over it (old passes first, the fresh one on top).
  const lines = useMemo<MapLine[]>(
    () => [
      ...(route && route.length > 1 ? [{ id: 'route', points: route, color: Colors.accent, width: 5, casing: Colors.background, casingWidth: 9 }] : []),
      ...tracklineMapLines(trackline),
      ...(guide && guide.points.length > 1 ? [guideMapLine(guide)] : []),
    ],
    [route, trackline, guide],
  );
  const pressRider = useRef(onPressRider);
  useEffect(() => {
    pressRider.current = onPressRider;
  }, [onPressRider]);
  const onRider = useCallback((id: string) => pressRider.current?.(id), []);

  return (
    <MapboxMap
      ref={map}
      trail={trail}
      initial={fallback ? { center: fallback } : null}
      lines={lines}
      onLongPress={onLongPressMap}
      onUserMove={userMoved}
      onUserGesture={userGesture}
      onReady={() => {
        setReady(true);
        onReady?.();
      }}
      onCamera={(c) => setMapHeading(c.heading)}
      onOwnFix={(f: MapboxOwnFix) => {
        nativeAt.current = Date.now();
        onOwnFix(f);
      }}>
      {route && route.length > 1 ? <RouteEnds3d points={route} /> : null}
      {waypoints?.map((w) => (
        <MapboxMarker key={`w-${w.id}`} at={w}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={w.planned_stop ? t('Planned stop {v}, {name}, {v2}', { v: stopNumber(w, waypoints), name: w.name, v2: symbolLabel(waypointSymbol(w)) }) : t('{v} waypoint, {name}', { v: symbolLabel(waypointSymbol(w)), name: w.name })}
            onPress={() => onPressWaypoint?.(w)}>
            {w.planned_stop ? (
              <StopPin name={w.name} n={stopNumber(w, waypoints)} time={stopTimeLabel(w.stop_time)} />
            ) : (
              <WaypointPin name={w.name} symbol={waypointSymbol(w)} shared={w.shared} />
            )}
          </Pressable>
        </MapboxMarker>
      ))}
      {riders
        .filter((r) => r.lat != null && r.lng != null && r.id !== meId)
        .map((r) => (
          <RiderPin3d key={r.id} rider={r} mapHeading={mapHeading} onPress={onRider} />
        ))}
      {regroup ? (
        <MapboxMarker at={{ lat: regroup.lat, lng: regroup.lng }} anchor={{ x: 0.5, y: 1 }}>
          <View accessible accessibilityLabel={regroup.label ?? 'Regroup here'} style={styles.regroup}>
            <View style={styles.regroupDot} />
          </View>
        </MapboxMarker>
      ) : null}
    </MapboxMap>
  );
}

/** A rider's pin, sliding to each new fix like the flat map's (rider-marker useGlide). */
const RiderPin3d = memo(function RiderPin3d({ rider: r, mapHeading, onPress }: { rider: MapRider; mapHeading: number; onPress: (id: string) => void }) {
  const at = useGlide(r.lat!, r.lng!);
  return (
    <MapboxMarker at={at}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${r.name}, ${r.detail}`} onPress={() => onPress(r.id)}>
        <RiderPin rider={r} mapHeading={mapHeading} />
      </Pressable>
    </MapboxMarker>
  );
});

function RouteEnds3d({ points }: { points: LatLng[] }) {
  const a = points[0];
  const b = points[points.length - 1];
  return (
    <>
      <MapboxMarker at={a}>
        <View accessible accessibilityLabel={t('Start')} style={[styles.end, { backgroundColor: RideColors.green }]} />
      </MapboxMarker>
      <MapboxMarker at={b}>
        <View accessible accessibilityLabel={t('Finish')} style={[styles.end, { backgroundColor: Colors.text }]}>
          <View style={styles.finishCore} />
        </View>
      </MapboxMarker>
    </>
  );
}

const styles = themedStyles(() => ({
  end: { width: 20, height: 20, borderRadius: 10, borderWidth: 3, borderColor: Colors.background, alignItems: 'center', justifyContent: 'center' },
  finishCore: { width: 6, height: 6, borderRadius: 3, backgroundColor: Colors.background },
  regroup: {
    width: 26, height: 26, borderRadius: 13, borderBottomRightRadius: 2, transform: [{ rotate: '45deg' }],
    backgroundColor: RideColors.yellow, borderWidth: 3, borderColor: Colors.background, alignItems: 'center', justifyContent: 'center',
  },
  regroupDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: Colors.background },
}));
