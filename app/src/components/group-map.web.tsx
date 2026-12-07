import type { Ref } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Colors, font, RideColors, themedStyles } from '@/constants/theme';
import type { LatLng } from '@/core/geo';
import type { TracklinePieces } from '@/core/leader-trackline';
import type { Waypoint } from '@/core/waypoints';
import type { TrailMap } from '@/hooks/use-trail-map';
import type { GuideLine } from './guide-line';
import type { GroupMapHandle, MapRider } from './group-map-types';
import { GroupMapboxMap } from './group-mapbox-map';
import { BreakdownBadge } from './rider-status-badge';
import { RiderDot } from './rider-dot';
import { RouteSketch } from './route-sketch';
import { waypointDots } from './waypoint-blaze';

import { t } from '@/lib/i18n';
export type { GroupMapHandle, MapRider } from './group-map-types';

type GroupMapProps = Parameters<typeof SketchGroupMap>[0];

/**
 * Ride Mode's map on the website: the live Mapbox map when this build and the owner allow it
 * (the same riders, route and waypoints as the apps), otherwise the sketch below.
 */
export function GroupMap(props: GroupMapProps) {
  if (props.trail?.mapbox) return <GroupMapboxMap {...props} trail={props.trail} edgePadding={props.edgePadding ?? { top: 80, right: 60, bottom: 80, left: 60 }} />;
  return <SketchGroupMap {...props} />;
}

/**
 * Without Mapbox the web build has no live map. With a route, draw it with the riders on it;
 * without one, show the group as a list so the screen still works.
 */
function SketchGroupMap({
  riders, regroup, route, waypoints,
}: {
  riders: MapRider[];
  route?: { lat: number; lng: number }[] | null;
  /** Navigate to a Rider needs the live map: the sketch has no tappable dots (parity exception). */
  guide?: GuideLine | null;
  /** The Leader Trackline needs the live map; the sketch shows the route only. */
  trackline?: TracklinePieces | null;
  regroup: { lat: number; lng: number; label: string | null } | null;
  onPressRider?: (id: string) => void;
  trail?: TrailMap;
  waypoints?: Waypoint[];
  onPressWaypoint?: (w: Waypoint) => void;
  onLongPressMap?: (p: LatLng) => void;
  edgePadding?: { top: number; right: number; bottom: number; left: number };
  fallback?: LatLng | null;
  onReady?: () => void;
  onUserMove?: () => void;
  /** The rider pinched, double-tapped or turned the map (the Mapbox maps; Follow Me keeps going, 5.0). */
  onUserZoom?: () => void;
  /** Follow Me needs the phone's live map; the web draws the route instead. */
  follow?: { inset: { top: number; right: number; bottom: number; left: number } } | null;
  locationEveryMs?: number;
  /** No live map on the web, so Ride Mode shows no center-on-me button there. */
  ref?: Ref<GroupMapHandle>;
}) {
  if (route && route.length > 1) {
    const dots = riders
      .filter((r) => r.lat != null && r.lng != null)
      .map((r) => ({
        id: r.id,
        lat: r.lat!,
        lng: r.lng!,
        // As in the app: a live rider is a white ring on a dark centre, the leader solid blue; a
        // last-seen point is greyed out.
        color: r.freshness?.state !== 'live' ? Colors.backgroundSelected : r.role === 'leader' ? RideColors.leader : Colors.background,
        ring: r.freshness?.state === 'live' ? '#FFFFFF' : undefined,
        heading: r.headingDeg ?? null,
        big: r.role === 'leader',
        name: r.name,
      }));
    // The planned stops, so the web shows where the group will stop too.
    const stops = waypointDots((waypoints ?? []).filter((w) => w.planned_stop));
    return (
      <View style={[StyleSheet.absoluteFill, styles.sketchWrap]}>
        <RouteSketch points={route} dots={[...stops, ...dots]} width={360} height={300} style={{ borderRadius: 0 }} label={t('The route with the group on it')} />
      </View>
    );
  }
  return (
    <View style={[StyleSheet.absoluteFill, styles.wrap]}>
      {regroup ? <Text style={styles.regroup}>{t('Regroup point: {v}, {v2}', { v: regroup.lat.toFixed(4), v2: regroup.lng.toFixed(4) })}</Text> : null}
      {riders.map((r) => (
        <View key={r.id} style={styles.row}>
          <RiderDot role={r.role} freshness={r.freshness?.state ?? null} />
          <Text style={[styles.name, r.role === 'leader' && { color: RideColors.leader }, r.role === 'sweep' && { color: RideColors.sweep }]}>
            {r.name}{r.role === 'leader' ? t(', leader') : r.role === 'sweep' ? t(', tail gunner') : ''}
          </Text>
          {r.breakdown ? <BreakdownBadge /> : null}
          <Text style={styles.detail}>{t(r.detail)}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = themedStyles(() => ({
  wrap: { padding: 16, paddingTop: 140, gap: 10, backgroundColor: Colors.background },
  sketchWrap: { paddingTop: 120, backgroundColor: '#0D1C31' },
  regroup: { color: RideColors.yellow, fontFamily: font(700), fontSize: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  name: { color: Colors.text, fontFamily: font(700), fontSize: 16 },
  detail: { color: Colors.textSecondary, fontFamily: font(500), flex: 1 },
}));
