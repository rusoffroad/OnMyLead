import { useState } from 'react';

import type { LatLng } from '@/core/geo';
import { keepSame, tracklinePieces, type TracklinePieces } from '@/core/leader-trackline';

/**
 * The Leader Trackline to draw from the leader's trail (hooks/use-leader-trail), or null when it
 * is off. `cut` is the first trail spot still drawn (core TrailTail: the line clears behind the
 * last rider; 0 keeps it all). Worked out again only when the trail grows or the cut moves,
 * reusing unchanged pieces (core keepSame) so the maps redraw only the piece that changed.
 */
export function useLeaderTrackline(points: LatLng[] | null | undefined, on: boolean, cut = 0): TracklinePieces | null {
  const src = on && points && points.length > 1 ? points : null;
  const from = src ? Math.max(0, Math.min(cut, src.length - 2)) : 0;
  const [seen, setSeen] = useState<{ src: LatLng[] | null; from: number; out: TracklinePieces | null }>({ src: null, from: 0, out: null });
  if (seen.src !== src || seen.from !== from) {
    // Adjusted while rendering (React's way to follow a prop), like use-leader-trail.
    const out = src ? keepSame(seen.out, tracklinePieces(from ? src.slice(from) : src)) : null;
    setSeen({ src, from, out });
    return out;
  }
  return seen.out;
}
