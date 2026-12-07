import { Colors } from '@/constants/theme';
import type { LatLng } from '@/core/geo';
import type { MapLine } from './mapbox-map-types';

/**
 * Navigate to a Rider's way on the map (5.0): logo blue over a navy casing, drawn above the ride's
 * red route so the two never read as one. A straight line (no trail found between the riders)
 * is dashed, so it never passes for a way along a trail.
 */
export type GuideLine = { points: LatLng[]; straight?: boolean };

export const GUIDE_WIDTH = 6;
export const GUIDE_CASING = 10;
export const GUIDE_DASH = [12, 9];

export function guideMapLine(g: GuideLine): MapLine {
  return {
    id: 'rider-guide',
    points: g.points,
    color: Colors.sky,
    width: GUIDE_WIDTH,
    casing: Colors.background,
    casingWidth: GUIDE_CASING,
    ...(g.straight ? { dash: GUIDE_DASH } : {}),
  };
}
