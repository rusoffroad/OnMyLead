import { useMemo } from 'react';
import { View } from 'react-native';
import { Marker, Polyline } from 'react-native-maps';

import { Colors, RideColors, themedStyles } from '@/constants/theme';
import type { LatLng } from '@/core/geo';
import { GUIDE_CASING, GUIDE_DASH, GUIDE_WIDTH, type GuideLine } from './guide-line';

import { t } from '@/lib/i18n';
const coords = (points: LatLng[]) => points.map((p) => ({ latitude: p.lat, longitude: p.lng }));

/**
 * The ride's route on a native map: logo red over a navy casing, so it reads on satellite
 * imagery, desert sand and snow alike.
 */
export function RouteLine({ points }: { points: LatLng[] }) {
  // Kept the same while the route is: Apple Maps takes a line off the map and puts it back on any
  // change, so a fresh copy on every rider update made the route flash.
  const c = useMemo(() => coords(points), [points]);
  return (
    <>
      <Polyline coordinates={c} strokeColor={Colors.background} strokeWidth={9} lineCap="round" lineJoin="round" zIndex={1} />
      <Polyline coordinates={c} strokeColor={Colors.accent} strokeWidth={5} lineCap="round" lineJoin="round" zIndex={2} />
    </>
  );
}

/** Navigate to a Rider's way on the flat map (components/guide-line). */
export function GuidePolyline({ guide }: { guide: GuideLine }) {
  const c = useMemo(() => coords(guide.points), [guide.points]);
  const dash = guide.straight ? GUIDE_DASH : undefined;
  return (
    <>
      <Polyline coordinates={c} strokeColor={Colors.background} strokeWidth={GUIDE_CASING} lineCap="round" lineJoin="round" zIndex={4} />
      <Polyline coordinates={c} strokeColor={Colors.sky} strokeWidth={GUIDE_WIDTH} lineDashPattern={dash} lineCap="round" lineJoin="round" zIndex={5} />
    </>
  );
}

/** Start (green) and finish (checkered navy and white ring) of the route. */
export function RouteEnds({ points }: { points: LatLng[] }) {
  if (points.length < 2) return null;
  const a = points[0];
  const b = points[points.length - 1];
  return (
    <>
      <Marker coordinate={{ latitude: a.lat, longitude: a.lng }} anchor={{ x: 0.5, y: 0.5 }} title={t('Start')} tracksViewChanges={false} zIndex={3}>
        <View style={[styles.end, { backgroundColor: RideColors.green }]} />
      </Marker>
      <Marker coordinate={{ latitude: b.lat, longitude: b.lng }} anchor={{ x: 0.5, y: 0.5 }} title={t('Finish')} tracksViewChanges={false} zIndex={3}>
        <View style={[styles.end, { backgroundColor: Colors.text }]}>
          <View style={styles.finishCore} />
        </View>
      </Marker>
    </>
  );
}

const styles = themedStyles(() => ({
  end: { width: 20, height: 20, borderRadius: 10, borderWidth: 3, borderColor: Colors.background, alignItems: 'center', justifyContent: 'center' },
  finishCore: { width: 6, height: 6, borderRadius: 3, backgroundColor: Colors.background },
}));
