import type { Map as MapboxMap_, Marker as MapboxMarker_ } from 'mapbox-gl';
import { createContext, useContext, useEffect, useImperativeHandle, useMemo, useRef, useState, type ReactNode, type Ref } from 'react';
import { createPortal } from 'react-dom';
import { StyleSheet, View } from 'react-native';

import { Colors } from '@/constants/theme';
import { isLatLng, type LatLng } from '@/core/geo';
import { JUNCTION_QUERY_FILTER, junctionLines } from '@/core/intersections';
import { RIDER_TRAIL_EDGE, RIDER_TRAIL_INK } from '@/core/nav-trails';
import { parkPieces, parkSummaryLine, PARK_NAMES_MIN_Z } from '@/core/park-trails';
import {
  AGENCY_TILE_SIZE, cameraPadding, EMPTY_LINES, fitCorners, flatLook, linesGeoJSON, lookPitch, mapboxAgencyTemplate, mapboxStyleFor, metersPerPointAt,
  NATIVE_TRACKS_MIN_ZOOM, nativeTracks, OSM_SOURCE_ID, pointsGeoJSON,
  regionFromCamera, TERRAIN_IDS, TERRAIN_MAX_PITCH, TERRAIN_SOURCES, terrainExaggeration, terrainLayers, TOPO_LAYER_ID, TOPO_RASTER_SOURCE,
  TOPO_SOURCE_ID, trailZoomFromMapbox, type MapLook,
} from '@/core/terrain';
import { OSM_TILEJSON } from '@/core/osm-trails';
import { FEATURE_BY_ID, osmFeatureLayers, type AgencyLayer } from '@/core/map-features';
import { LAND_FADE_IN, TRAIL_INK } from '@/core/trails';
import { RADAR_MAX_Z, RADAR_OPACITY, RADAR_TILE_SIZE, type RadarLayer } from '@/core/weather';
import type { TrailMap } from '@/hooks/use-trail-map';
import type { ActivityMap } from '@/hooks/use-activity-map';
import {
  CAMP_FILTER, CAMP_INK, CAMPS_MIN_Z, OSM_POI_LAYER, OSM_ROADS_LAYER, SLED_INK, STATIONS_MIN_Z, TWISTY_COLOR, TWISTY_FILTER, TWISTY_MIN_Z, twistyGeoJSON,
  twistyPieces, webRasterPaint,
} from '@/core/activity-layers';
import { MAPBOX_TOKEN } from '@/lib/terrain';
import type { MapFill, MapGesture, MapIdle, MapLine, MapboxMapHandle, MapboxOwnFix } from './mapbox-map-types';
import { GESTURE_END_MS, gestureKind, type GestureCam } from '@/core/follow-camera';
import { OwnPuck, useOwnPuckStore } from './own-puck';

export type { MapFill, MapIdle, MapLine, MapboxMapHandle, MapboxOwnFix } from './mapbox-map-types';

const RIDE_ZOOM = 13.5;
const FAR_OUT_ZOOM = 8;
const MapCtx = createContext<MapboxMap_ | null>(null);

type GL = typeof import('mapbox-gl');
let glLoad: Promise<GL> | null = null;
/** mapbox-gl is big, so the website loads it only when a map opens. */
function loadGl(): Promise<GL> {
  glLoad ??= import('@/lib/mapbox-web').then((m) => m.default);
  return glLoad;
}

const CLOSED_DASH = [5 / 3.2, 5 / 3.2];
/** Rider trails: logo blue dashes (in line widths) on a white edge (5.0). */
const RIDER_DASH = [8 / 4, 5 / 4];
const HIKE = FEATURE_BY_ID.hiking.ink;
const HIKE_DASH = (HIKE.dash ?? []).map((d) => Math.max(0.1, d / HIKE.width));
const OSM_LAYERS = osmFeatureLayers();
/** An empty layer marking where the agency squares go: below OpenStreetMap lines (added after it). */
const AGENCY_ANCHOR = 'oml-agency-anchor';

/** Everything the app adds to a Mapbox style for a look, in drawing order (added again after each style change). */
function addLayers(m: MapboxMap_, look: MapLook) {
  if (look === 'terrain') {
    for (const [id, src] of Object.entries(TERRAIN_SOURCES)) m.addSource(id, src as never);
    m.setTerrain({ source: TERRAIN_IDS.dem, exaggeration: terrainExaggeration(m.getPitch()) });
    m.setFog({ color: '#9DB8D6', 'high-color': '#24466F', 'horizon-blend': 0.08, 'space-color': Colors.background, 'star-intensity': 0 } as never);
    for (const l of terrainLayers()) m.addLayer(l as never);
  }
  if (look === 'topo') {
    m.addSource(TOPO_SOURCE_ID, TOPO_RASTER_SOURCE as never);
    m.addLayer({ id: TOPO_LAYER_ID, type: 'raster', source: TOPO_SOURCE_ID });
  }
  // The agencies' trail and land squares go in under this marker as the Map Features change (see syncAgency).
  m.addSource(AGENCY_ANCHOR, { type: 'geojson', data: EMPTY_LINES });
  m.addLayer({ id: AGENCY_ANCHOR, type: 'line', source: AGENCY_ANCHOR, paint: { 'line-opacity': 0 } });
  // OpenStreetMap roads, tracks and paths drawn by Mapbox from the vector squares (core/map-features).
  m.addSource(OSM_SOURCE_ID, { type: 'vector', url: OSM_TILEJSON });
  for (const l of OSM_LAYERS) {
    m.addLayer({
      id: l.id, type: l.type, source: OSM_SOURCE_ID, 'source-layer': l.sourceLayer, minzoom: l.minzoom, filter: l.filter as never,
      layout: { ...l.layout, visibility: 'none' } as never, paint: l.paint as never,
    });
  }
  m.addSource('oml-tracks', { type: 'geojson', data: EMPTY_LINES });
  m.addLayer({ id: 'oml-tracks-hike', type: 'line', source: 'oml-tracks', filter: ['==', ['get', 'path'], true], paint: { 'line-color': HIKE.color, 'line-width': HIKE.width, 'line-dasharray': HIKE_DASH } });
  m.addLayer({ id: 'oml-tracks-case', type: 'line', source: 'oml-tracks', filter: ['!=', ['get', 'path'], true], layout: { 'line-join': 'round' }, paint: { 'line-color': TRAIL_INK.casing, 'line-width': 7 } });
  m.addLayer({ id: 'oml-tracks-open', type: 'line', source: 'oml-tracks', filter: ['all', ['!=', ['get', 'closed'], true], ['!=', ['get', 'path'], true]], layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': TRAIL_INK.trail, 'line-width': 3.6 } });
  m.addLayer({ id: 'oml-tracks-closed', type: 'line', source: 'oml-tracks', filter: ['all', ['==', ['get', 'closed'], true], ['!=', ['get', 'path'], true]], paint: { 'line-color': TRAIL_INK.closed, 'line-width': 3.2, 'line-dasharray': CLOSED_DASH } });
  m.addSource('oml-closures', { type: 'geojson', data: EMPTY_LINES });
  m.addLayer({ id: 'oml-closures-case', type: 'line', source: 'oml-closures', layout: { 'line-join': 'round' }, paint: { 'line-color': TRAIL_INK.casing, 'line-width': 6.5 } });
  m.addLayer({ id: 'oml-closures-line', type: 'line', source: 'oml-closures', paint: { 'line-color': TRAIL_INK.closed, 'line-width': 3.2, 'line-dasharray': CLOSED_DASH } });
  m.addSource('oml-rider-trails', { type: 'geojson', data: EMPTY_LINES });
  m.addLayer({ id: 'oml-rider-trails-case', type: 'line', source: 'oml-rider-trails', layout: { 'line-join': 'round' }, paint: { 'line-color': RIDER_TRAIL_EDGE, 'line-width': 6.5 } });
  m.addLayer({ id: 'oml-rider-trails-dots', type: 'line', source: 'oml-rider-trails', paint: { 'line-color': RIDER_TRAIL_INK, 'line-width': 4, 'line-dasharray': RIDER_DASH } });
  m.addSource('oml-park-trails', { type: 'geojson', data: EMPTY_LINES });
  m.addLayer({ id: 'oml-park-trails-case', type: 'line', source: 'oml-park-trails', layout: { 'line-join': 'round' }, paint: { 'line-color': TRAIL_INK.casing, 'line-width': ['case', ['get', 'road'], 5.2, 7] } });
  m.addLayer({
    id: 'oml-park-trails-line', type: 'line', source: 'oml-park-trails', layout: { 'line-join': 'round', 'line-cap': 'round' },
    paint: { 'line-color': ['get', 'color'], 'line-width': ['case', ['get', 'road'], 2.4, 4], 'line-dasharray': ['case', ['get', 'closed'], ['literal', CLOSED_DASH], ['literal', [1, 0]]] },
  });
  m.addSource('oml-park-names', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
  m.addLayer({
    id: 'oml-park-names', type: 'symbol', source: 'oml-park-names',
    layout: { 'text-field': ['get', 'name'], 'text-size': 12, 'text-font': ['DIN Pro Bold', 'Arial Unicode MS Bold'], 'text-max-width': 14 },
    paint: { 'text-color': ['case', ['get', 'closed'], '#FF8A80', '#FFFFFF'], 'text-halo-color': 'rgba(10,22,38,0.92)', 'text-halo-width': 1.6 },
  });
  m.addSource('oml-park-titles', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
  m.addLayer({
    id: 'oml-park-titles', type: 'symbol', source: 'oml-park-titles', minzoom: PARK_NAMES_MIN_Z,
    layout: { 'text-field': ['format', ['get', 'name'], { 'font-scale': 1 }, '\n', {}, ['get', 'sub'], { 'font-scale': 0.8 }], 'text-size': 14, 'text-font': ['DIN Pro Bold', 'Arial Unicode MS Bold'], 'text-justify': 'center', 'text-max-width': 12 },
    paint: { 'text-color': '#FFFFFF', 'text-halo-color': 'rgba(10,22,38,0.95)', 'text-halo-width': 2 },
  });
  m.addSource('oml-trail-names', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
  m.addLayer({
    id: 'oml-trail-names', type: 'symbol', source: 'oml-trail-names',
    layout: { 'text-field': ['get', 'name'], 'text-size': 12, 'text-font': ['DIN Pro Bold', 'Arial Unicode MS Bold'], 'text-max-width': 14 },
    paint: { 'text-color': ['case', ['get', 'closed'], '#FF8A80', '#FFFFFF'], 'text-halo-color': 'rgba(10,22,38,0.92)', 'text-halo-width': 1.6 },
  });
}

/** The app's own track lines and names: drawn only out to where Mapbox draws the tracks itself. */
const OWN_TRACK_IDS = ['oml-tracks-hike', 'oml-tracks-case', 'oml-tracks-open', 'oml-tracks-closed', 'oml-trail-names'];
const TRAIL_LAYER_IDS = [...OWN_TRACK_IDS, 'oml-closures-case', 'oml-closures-line'];

/**
 * Puts the agency trail and land squares for the Map Features that are on onto the map, under
 * the app's own lines, and takes off the ones no longer wanted. Each layer's id carries its key,
 * so changing the choices makes a fresh layer rather than reusing squares drawn for other ones.
 */
function syncAgency(m: MapboxMap_, want: AgencyLayer[], offline: boolean) {
  const keep = new Set(offline ? [] : want.map((a) => `oml-agency-${a.key}`));
  const style = m.getStyle();
  for (const l of style?.layers ?? []) {
    if (l.id.startsWith('oml-agency-') && !keep.has(l.id)) {
      m.removeLayer(l.id);
      if (m.getSource(l.id)) m.removeSource(l.id);
    }
  }
  if (offline) return;
  for (const a of want) {
    const id = `oml-agency-${a.key}`;
    if (m.getLayer(id)) continue;
    m.addSource(id, { type: 'raster', tiles: [mapboxAgencyTemplate(a.template)], tileSize: AGENCY_TILE_SIZE, minzoom: a.minZ - 1 });
    // Land first, under the trails; everything under the OpenStreetMap lines and the app's own.
    const before = a.land ? want.find((b) => !b.land && m.getLayer(`oml-agency-${b.key}`)) : undefined;
    m.addLayer({ id, type: 'raster', source: id, minzoom: a.minZ, paint: { 'raster-fade-duration': 0, 'raster-opacity': a.land ? (LAND_FADE_IN as never) : 1 } }, before ? `oml-agency-${before.key}` : AGENCY_ANCHOR);
  }
}


/** The rider's activity's look (core/activity-layers.ts), mirroring activity-map-layers.tsx in the apps. */
const ACT = 'oml-act-';
const ACT_OSM = `${ACT}osm`;
const ACT_FONT = ['DIN Pro Bold', 'Arial Unicode MS Bold'];
const ACT_LABEL = { 'text-color': '#FFFFFF', 'text-halo-color': 'rgba(10,22,38,0.9)', 'text-halo-width': 1.6 };

function activitySignature(a: ActivityMap): string {
  return JSON.stringify([a.rasters.map((r) => r.key), !!a.avalanche, !!a.stations, a.twisty, a.camps]);
}

function syncActivity(m: MapboxMap_, a: ActivityMap, below: string | undefined, drawnSig: { current: string }, twisty: GeoJSON.FeatureCollection | null) {
  const sig = activitySignature(a);
  const setData = (id: string, data: unknown) => (m.getSource(id) as { setData?: (d: unknown) => void } | undefined)?.setData?.(data);
  if (sig !== drawnSig.current || !m.getLayer(`${ACT}mark`)) {
    for (const l of [...(m.getStyle()?.layers ?? [])].reverse()) if (l.id.startsWith(ACT)) m.removeLayer(l.id);
    for (const id of Object.keys(m.getStyle()?.sources ?? {})) if (id.startsWith(ACT)) m.removeSource(id);
    drawnSig.current = sig;
    const top = m.getLayer('oml-tracks-hike') ? 'oml-tracks-hike' : undefined;
    const under = below && m.getLayer(below) ? below : AGENCY_ANCHOR;
    // A marker, so a style change (which wipes everything) is noticed.
    m.addSource(`${ACT}mark`, { type: 'geojson', data: EMPTY_LINES });
    m.addLayer({ id: `${ACT}mark`, type: 'line', source: `${ACT}mark`, paint: { 'line-opacity': 0 } }, top);
    for (const r of a.rasters) {
      const id = `${ACT}${r.key}`;
      m.addSource(id, { type: 'raster', tiles: [r.template], tileSize: r.tileSize, minzoom: Math.max(0, r.minZ - 1), maxzoom: r.maxZ });
      m.addLayer({ id, type: 'raster', source: id, minzoom: r.minZ, paint: webRasterPaint(r.paint) as never }, r.under ? under : top);
    }
    if (a.avalanche) {
      m.addSource(`${ACT}avalanche`, { type: 'geojson', data: a.avalanche });
      m.addLayer({ id: `${ACT}avalanche-fill`, type: 'fill', source: `${ACT}avalanche`, filter: ['get', 'rated'], paint: { 'fill-color': ['get', 'color'], 'fill-opacity': 0.26 } }, under);
      m.addLayer({ id: `${ACT}avalanche-line`, type: 'line', source: `${ACT}avalanche`, paint: { 'line-color': ['case', ['get', 'rated'], ['get', 'color'], 'rgba(255,255,255,0.45)'], 'line-width': 1.6, 'line-dasharray': [3, 2] } }, under);
      m.addLayer({ id: `${ACT}avalanche-name`, type: 'symbol', source: `${ACT}avalanche`, minzoom: 6, layout: { 'text-field': ['get', 'label'], 'text-size': 12, 'text-font': ACT_FONT }, paint: ACT_LABEL }, top);
    }
    if (a.twisty || a.camps) m.addSource(ACT_OSM, { type: 'vector', url: OSM_TILEJSON });
    if (a.twisty) {
      m.addLayer({ id: `${ACT}roads`, type: 'line', source: ACT_OSM, 'source-layer': OSM_ROADS_LAYER, minzoom: TWISTY_MIN_Z, filter: TWISTY_FILTER as never, paint: { 'line-opacity': 0 } }, top);
      m.addSource(`${ACT}twisty`, { type: 'geojson', data: twisty ?? EMPTY_LINES });
      m.addLayer({ id: `${ACT}twisty-case`, type: 'line', source: `${ACT}twisty`, minzoom: TWISTY_MIN_Z, layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': 'rgba(10,22,38,0.8)', 'line-width': 7 } }, top);
      m.addLayer({ id: `${ACT}twisty-line`, type: 'line', source: `${ACT}twisty`, minzoom: TWISTY_MIN_Z, layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': TWISTY_COLOR as never, 'line-width': 4 } }, top);
    }
    if (a.camps) {
      m.addLayer({
        id: `${ACT}camps`, type: 'circle', source: ACT_OSM, 'source-layer': OSM_POI_LAYER, minzoom: CAMPS_MIN_Z, filter: CAMP_FILTER as never,
        paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 9, 3.5, 14, 7], 'circle-color': CAMP_INK, 'circle-stroke-color': '#3B2A05', 'circle-stroke-width': 1.5 },
      }, top);
      m.addLayer({
        id: `${ACT}camps-name`, type: 'symbol', source: ACT_OSM, 'source-layer': OSM_POI_LAYER, minzoom: 12, filter: CAMP_FILTER as never,
        layout: { 'text-field': ['get', 'name'], 'text-size': 11, 'text-offset': [0, 1.2], 'text-anchor': 'top', 'text-font': ACT_FONT },
        paint: { ...ACT_LABEL, 'text-color': CAMP_INK, 'text-halo-width': 1.4 },
      }, top);
    }
    if (a.stations) {
      m.addSource(`${ACT}stations`, { type: 'geojson', data: a.stations });
      m.addLayer({
        id: `${ACT}stations-dot`, type: 'circle', source: `${ACT}stations`, minzoom: STATIONS_MIN_Z,
        paint: { 'circle-radius': 5, 'circle-color': ['case', ['get', 'bare'], 'rgba(255,255,255,0.35)', '#FFFFFF'], 'circle-stroke-color': SLED_INK, 'circle-stroke-width': 2 },
      }, top);
      m.addLayer({
        id: `${ACT}stations-depth`, type: 'symbol', source: `${ACT}stations`, minzoom: 7, filter: ['!', ['get', 'bare']],
        layout: { 'text-field': ['get', 'label'], 'text-size': 12, 'text-offset': [0, -1.3], 'text-font': ACT_FONT }, paint: ACT_LABEL,
      }, top);
    }
    return;
  }
  if (a.avalanche) setData(`${ACT}avalanche`, a.avalanche);
  if (a.stations) setData(`${ACT}stations`, a.stations);
  if (a.twisty) setData(`${ACT}twisty`, twisty ?? EMPTY_LINES);
}

/** Twisty Roads from the roads the map has loaded (see core/activity-layers twistyPieces). */
function scoreTwisty(m: MapboxMap_): GeoJSON.FeatureCollection | null {
  if (m.getZoom() < TWISTY_MIN_Z || !m.getSource(ACT_OSM)) return null;
  try {
    const fs = m.querySourceFeatures(ACT_OSM, { sourceLayer: OSM_ROADS_LAYER, filter: TWISTY_FILTER as never });
    return twistyGeoJSON(twistyPieces(fs.map((f) => ({ geometry: f.geometry as never }))));
  } catch {
    return null;
  }
}

/** Weather Radar (core/weather): one raster layer over the agency squares, under every line; a new one each 5-minute slot. */
function syncRadar(m: MapboxMap_, radar: RadarLayer | null) {
  const want = radar ? `oml-${radar.key}` : null;
  for (const l of m.getStyle()?.layers ?? []) {
    if (l.id.startsWith('oml-radar-') && l.id !== want) {
      m.removeLayer(l.id);
      if (m.getSource(l.id)) m.removeSource(l.id);
    }
  }
  if (!radar || !want || m.getLayer(want)) return;
  m.addSource(want, { type: 'raster', tiles: [radar.template], tileSize: RADAR_TILE_SIZE, maxzoom: RADAR_MAX_Z });
  m.addLayer({ id: want, type: 'raster', source: want, paint: { 'raster-fade-duration': 0, 'raster-opacity': RADAR_OPACITY } }, AGENCY_ANCHOR);
}

/**
 * The Mapbox map on the website (mapbox-gl), the same picture and the same props as the apps'
 * (mapbox-map.tsx). Drag pans, scroll zooms; in 3D Terrain, right-drag or Ctrl-drag (two fingers on a
 * touch screen) turns and tilts, and the further it tilts the more the terrain is raised.
 */
export function MapboxMap({
  trail, look, tilt, rotate = true, compass = true, scaleBar = false, interactive = true, initial, lines, fills, onPress, onLongPress, onUserMove, onUserGesture, onReady, onCamera,
  onOwnFix, onIdle, children, ref,
}: {
  trail: TrailMap;
  look?: MapLook;
  tilt?: boolean;
  rotate?: boolean;
  compass?: boolean;
  scaleBar?: boolean;
  /** Off: a still map that ignores the mouse (no pan, zoom, tilt or clicks). */
  interactive?: boolean;
  initial?: { center: LatLng; zoom?: number } | null;
  lines?: MapLine[];
  fills?: MapFill[];
  onPress?: (p: LatLng) => void;
  onLongPress?: (p: LatLng) => void;
  onUserMove?: () => void;
  /** The rider's drag or zoom has finished (Follow Me pauses only for a drag, 5.0). */
  onUserGesture?: (g: MapGesture) => void;
  onReady?: () => void;
  onCamera?: (c: { heading: number }) => void;
  onOwnFix?: (f: MapboxOwnFix) => void;
  onIdle?: (c: MapIdle) => void;
  children?: ReactNode;
  ref?: Ref<MapboxMapHandle>;
}) {
  // A map told to stay flat shows 3D Terrain as plain satellite.
  const shown: MapLook = look ?? (tilt === false ? flatLook(trail.look) : trail.look);
  const tilts = tilt ?? shown === 'terrain';
  const el = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<MapboxMap_ | null>(null);
  // Counts style loads: the app's layers and lines are added again after each one.
  const [styled, setStyled] = useState(0);
  const lookRef = useRef(shown);
  const own = useOwnPuckStore();
  const cb = useRef({ onPress, onLongPress, onUserMove, onUserGesture, onReady, onCamera, onOwnFix, onIdle, trail });
  useEffect(() => {
    cb.current = { onPress, onLongPress, onUserMove, onUserGesture, onReady, onCamera, onOwnFix, onIdle, trail };
  });
  // The rider's drag, scroll or pinch in progress (core/follow-camera gestureKind), and its end timer.
  const gesture = useRef<{ from: GestureCam; to: GestureCam } | null>(null);
  const gestureEnd = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (gestureEnd.current) clearTimeout(gestureEnd.current);
  }, []);

  useEffect(() => {
    let gone = false;
    let made: MapboxMap_ | null = null;
    loadGl().then((gl) => {
      if (gone || !el.current) return;
      gl.accessToken = MAPBOX_TOKEN;
      const m = new gl.Map({
        container: el.current,
        style: mapboxStyleFor(lookRef.current),
        center: initial ? [initial.center.lng, initial.center.lat] : [-105.8, 39.5],
        zoom: initial?.zoom ?? (initial ? RIDE_ZOOM : 4),
        pitch: lookPitch(lookRef.current),
        maxPitch: TERRAIN_MAX_PITCH,
        attributionControl: true,
        interactive,
      });
      made = m;
      // Bottom left: the top right holds the app's own layers button.
      if (compass) m.addControl(new gl.NavigationControl({ visualizePitch: true }), 'bottom-left');
      if (scaleBar) m.addControl(new gl.ScaleControl({ unit: 'imperial' }), 'bottom-right');
      let first = true;
      m.on('style.load', () => {
        addLayers(m, lookRef.current);
        setStyled((n) => n + 1);
        if (first) {
          first = false;
          cb.current.onReady?.();
        }
      });
      type Ev = { lngLat: { lat: number; lng: number } };
      const at = (e: Ev) => ({ lat: e.lngLat.lat, lng: e.lngLat.lng });
      m.on('click', (e: Ev) => (cb.current.onPress ? cb.current.onPress(at(e)) : cb.current.trail.identifyAt(e.lngLat.lat, e.lngLat.lng)));
      m.on('contextmenu', (e: Ev) => (cb.current.onLongPress ? cb.current.onLongPress(at(e)) : cb.current.trail.identifyAt(e.lngLat.lat, e.lngLat.lng)));
      const userMove = (e: { originalEvent?: unknown }) => {
        if (e.originalEvent) cb.current.onUserMove?.();
      };
      m.on('dragstart', userMove);
      m.on('zoomstart', userMove);
      m.on('rotatestart', userMove);
      m.on('pitchstart', userMove);
      // Tell a drag from a zoom once the rider lets go (and any glide after it has rested).
      const camNow = (): GestureCam => {
        const c = m.getCenter();
        return { center: { lat: c.lat, lng: c.lng }, zoom: m.getZoom(), heading: m.getBearing(), pitch: m.getPitch() };
      };
      const touchStart = (e: { originalEvent?: unknown }) => {
        if (!e.originalEvent) return;
        if (gestureEnd.current) clearTimeout(gestureEnd.current);
        gestureEnd.current = null;
        if (!gesture.current) {
          const c = camNow();
          gesture.current = { from: c, to: c };
        }
      };
      const touchEnd = () => {
        if (!gesture.current) return;
        if (gestureEnd.current) clearTimeout(gestureEnd.current);
        gestureEnd.current = setTimeout(() => {
          gestureEnd.current = null;
          const g = gesture.current;
          gesture.current = null;
          if (!g) return;
          const kind = gestureKind(g.from, g.to, metersPerPointAt(g.to.center.lat, g.to.zoom));
          if (kind !== 'none') cb.current.onUserGesture?.(kind);
        }, GESTURE_END_MS);
      };
      for (const ev of ['dragstart', 'zoomstart', 'rotatestart', 'pitchstart']) m.on(ev, touchStart);
      m.on('move', () => {
        if (gesture.current) gesture.current.to = camNow();
      });
      for (const ev of ['dragend', 'zoomend', 'rotateend', 'pitchend', 'moveend']) m.on(ev, touchEnd);
      // Tilting further raises the terrain (only while 3D Terrain is on the map).
      let exaggeration = 0;
      m.on('pitch', () => {
        if (!m.getTerrain()) return;
        const ex = terrainExaggeration(m.getPitch());
        if (ex === exaggeration) return;
        exaggeration = ex;
        m.setTerrain({ source: TERRAIN_IDS.dem, exaggeration: ex });
      });
      let heading = 0;
      m.on('rotate', () => {
        const h = Math.round(((m.getBearing() + 360) % 360) / 5) * 5 % 360;
        if (h !== heading) {
          heading = h;
          own.setHeading(h);
          cb.current.onCamera?.({ heading: h });
        }
      });
      const report = () => {
        const c = m.getCenter();
        const { clientWidth: width, clientHeight: height } = m.getContainer();
        const b = m.getBounds();
        cb.current.trail.onRegion(regionFromCamera({ lat: c.lat, lng: c.lng }, m.getZoom(), { width, height }), trailZoomFromMapbox(m.getZoom()));
        cb.current.onIdle?.({
          center: { lat: c.lat, lng: c.lng },
          zoom: m.getZoom(),
          bounds: { minLat: b.getSouth(), maxLat: b.getNorth(), minLng: b.getWest(), maxLng: b.getEast() },
          metersPerPoint: metersPerPointAt(c.lat, m.getZoom()),
        });
      };
      m.on('moveend', report);
      m.once('load', report);
      // The browser's own location, for Follow Me (the website has no other way to know it).
      if (typeof navigator !== 'undefined' && navigator.geolocation) {
        const watch = navigator.geolocation.watchPosition(
          (p) => {
            const f = { lat: p.coords.latitude, lng: p.coords.longitude, course: p.coords.heading, speed: p.coords.speed };
            own.setFix({ ...f, at: p.timestamp });
            cb.current.onOwnFix?.(f);
          },
          () => {},
          { enableHighAccuracy: true, maximumAge: 5000 },
        );
        m.once('remove', () => navigator.geolocation.clearWatch(watch));
      }
      setMap(m);
    }).catch(() => {});
    return () => {
      gone = true;
      made?.remove();
    };
    // The map is made once; later changes are applied below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // A new look: a new Mapbox style (its 'style.load' adds the app's layers back), tilted or flat.
  useEffect(() => {
    if (!map) return;
    if (lookRef.current !== shown) {
      lookRef.current = shown;
      map.setStyle(mapboxStyleFor(shown));
      map.easeTo({ pitch: lookPitch(shown), duration: 600 });
    }
    if (tilts && interactive) {
      map.setMaxPitch(TERRAIN_MAX_PITCH);
      map.touchPitch.enable();
    } else {
      map.easeTo({ pitch: 0, duration: 300 });
      map.touchPitch.disable();
      map.setMaxPitch(0);
    }
    if (rotate) {
      map.dragRotate.enable();
      map.touchZoomRotate.enableRotation();
    } else {
      map.dragRotate.disable();
      map.touchZoomRotate.disableRotation();
    }
  }, [map, shown, tilts, rotate, interactive]);

  useImperativeHandle(ref, () => ({
    centerOn(p, inset, opts) {
      if (!map || !isLatLng(p)) return;
      const { clientWidth: width, clientHeight: height } = map.getContainer();
      const pad = cameraPadding(inset ?? { top: 0, right: 0, bottom: 0, left: 0 }, { width, height });
      map.easeTo({
        center: [p.lng, p.lat],
        padding: { top: pad.paddingTop, right: pad.paddingRight, bottom: pad.paddingBottom, left: pad.paddingLeft },
        ...(map.getZoom() < FAR_OUT_ZOOM || opts?.zoom != null ? { zoom: opts?.zoom ?? RIDE_ZOOM } : {}),
        duration: opts?.animated === false ? 0 : opts?.duration ?? 450,
      });
    },
    fit(points, inset, animated = true) {
      const c = fitCorners(points.filter(isLatLng));
      if (!c || !map) return;
      map.fitBounds([c[1], c[0]], { padding: inset, duration: animated ? 600 : 0, pitch: map.getPitch() });
    },
    zoomBy(levels) {
      map?.zoomTo(Math.max(1, Math.min(22, map.getZoom() + levels)), { duration: 250 });
    },
    async pointAt(x, y) {
      if (!map) return null;
      const p = map.unproject([x, y]);
      return { lat: p.lat, lng: p.lng };
    },
    isFarOut: () => (map ? map.getZoom() < FAR_OUT_ZOOM : true),
    async project(p) {
      if (!map) return null;
      const pt = map.project([p.lng, p.lat]);
      return { x: pt.x, y: pt.y };
    },
    camera: () => {
      if (!map) return { zoom: 4, heading: 0, width: 390, height: 800 };
      const c = map.getContainer();
      return { zoom: map.getZoom(), heading: map.getBearing(), width: c.clientWidth, height: c.clientHeight };
    },
    zoomTo(z, duration = 700) {
      map?.easeTo({ zoom: z, duration });
    },
    async roadsNear(p, radiusPt) {
      if (!map) return [];
      const pt = map.project([p.lng, p.lat]);
      try {
        const fs = map.queryRenderedFeatures([[pt.x - radiusPt, pt.y - radiusPt], [pt.x + radiusPt, pt.y + radiusPt]], { filter: JUNCTION_QUERY_FILTER as never });
        return junctionLines(fs as never);
      } catch {
        return [];
      }
    },
    gesturing: () => gesture.current != null,
  }), [map]);

  // Trail layers follow the rider's choices, like the flat maps.
  const { trails, offline, osmLines, closedLines, labels, riderTrails, features, agencyLayers, parkTrails, parkLabels, parks } = trail;
  const radar = trail.weather.radar;
  useEffect(() => {
    if (!map || !styled) return;
    syncAgency(map, agencyLayers, offline);
    syncRadar(map, radar);
    for (const id of TRAIL_LAYER_IDS) {
      if (!map.getLayer(id)) continue;
      map.setLayoutProperty(id, 'visibility', trails ? 'visible' : 'none');
    }
    for (const l of OSM_LAYERS) if (map.getLayer(l.id)) map.setLayoutProperty(l.id, 'visibility', !offline && features[l.feature] ? 'visible' : 'none');
    const native = nativeTracks(trails, offline);
    for (const id of OWN_TRACK_IDS) if (map.getLayer(id)) map.setLayerZoomRange(id, 0, native ? NATIVE_TRACKS_MIN_ZOOM : 24);
    const src = (id: string) => map.getSource(id) as { setData?: (d: unknown) => void } | undefined;
    src('oml-tracks')?.setData?.(linesGeoJSON(osmLines.flatMap((t) => t.parts.map((points, i) => ({ key: `${t.key}-${i}`, points, props: { closed: t.closed } })))));
    src('oml-closures')?.setData?.(linesGeoJSON(closedLines.flatMap((l) => l.parts.map((points, i) => ({ key: `c-${l.key}-${i}`, points, props: { closed: true } })))));
    src('oml-trail-names')?.setData?.(pointsGeoJSON(labels.map((l) => ({ key: l.key, at: l.at, props: { name: l.closed ? `${l.name} · Closed` : l.name, closed: l.closed } }))));
    src('oml-rider-trails')?.setData?.(linesGeoJSON(riderTrails.map((t) => ({ key: t.id, points: t.points }))));
    src('oml-park-trails')?.setData?.(linesGeoJSON(parkPieces(parkTrails).map((p) => ({ key: p.key, points: p.points, props: { color: p.color, closed: p.closed, road: p.road } }))));
    src('oml-park-names')?.setData?.(pointsGeoJSON(parkLabels.map((l) => ({ key: `pl-${l.key}`, at: l.at, props: { name: l.closed ? `${l.name} · Closed` : l.name, closed: l.closed } }))));
    src('oml-park-titles')?.setData?.(pointsGeoJSON(parks.map((p) => ({ key: `park-${p.parkOsmId}`, at: p.center, props: { name: p.parkName, sub: parkSummaryLine(p) } }))));
  }, [map, styled, trails, offline, osmLines, closedLines, labels, riderTrails, features, agencyLayers, parkTrails, parkLabels, parks, radar]);

  // The activity's look, and Twisty Roads scored each time the map rests.
  const act = trail.activityMap;
  const actSig = useRef('');
  const [twisty, setTwisty] = useState<GeoJSON.FeatureCollection | null>(null);
  useEffect(() => {
    if (!map || !styled) return;
    const firstAgency = !offline && agencyLayers[0] ? `oml-agency-${agencyLayers[0].key}` : undefined;
    syncActivity(map, act, firstAgency, actSig, act.twisty ? twisty : null);
  }, [map, styled, act, offline, agencyLayers, twisty]);
  useEffect(() => {
    if (!map || !act.twisty) return;
    // 'idle' comes again after the new lines draw: only a different set of pieces is set.
    let last = '';
    const rescore = () => {
      const fc = scoreTwisty(map);
      const key = fc ? fc.features.map((f) => f.properties?.key).join('|') : '';
      if (!fc || key === last) return;
      last = key;
      setTwisty(fc);
    };
    map.on('idle', rescore);
    rescore();
    return () => {
      map.off('idle', rescore);
    };
  }, [map, act.twisty]);

  // The screen's own fills and lines. A line or fill whose look is unchanged only gets new data
  // (setData), so a growing Leader Trackline doesn't tear down and re-add the route on every spot;
  // one whose look changed, or that is gone, is taken off. A style change wiped them all.
  const drawn = useRef<Map<string, string>>(new Map());
  const drawnStyle = useRef(0);
  useEffect(() => {
    if (!map || !styled) return;
    if (drawnStyle.current !== styled) {
      drawn.current = new Map();
      drawnStyle.current = styled;
    }
    const remove = (id: string) => {
      for (const suffix of ['-case', '-ink', '-fill', '-line']) if (map.getLayer(`${id}${suffix}`)) map.removeLayer(`${id}${suffix}`);
      if (map.getSource(id)) map.removeSource(id);
      drawn.current.delete(id);
    };
    const wanted = new Set<string>();
    // Layers stack in the order they were added, so when the wanted order differs from what is on
    // the map (a faded old trackline appearing under the fresh one), everything is drawn again.
    const order = [...(fills ?? []).map((f) => `oml-fill-${f.id}`), ...(lines ?? []).map((l) => `oml-line-${l.id}`)];
    const onMap = [...drawn.current.keys()].filter((id) => order.includes(id));
    // What stays must already be in order, and anything new must come after all of it.
    const lastKept = onMap.length ? order.indexOf(onMap[onMap.length - 1]) : -1;
    const inOrder = onMap.every((id, k) => k === 0 || order.indexOf(id) > order.indexOf(onMap[k - 1]));
    const newOnTop = order.every((id, k) => drawn.current.has(id) || k > lastKept);
    if (!inOrder || !newOnTop) for (const id of [...drawn.current.keys()]) remove(id);
    const place = (id: string, look: string, data: unknown, add: () => void) => {
      wanted.add(id);
      if (drawn.current.get(id) === look && map.getSource(id)) {
        (map.getSource(id) as { setData?: (d: unknown) => void }).setData?.(data);
        return;
      }
      remove(id);
      map.addSource(id, { type: 'geojson', data: data as never });
      add();
      drawn.current.set(id, look);
    };
    for (const f of fills ?? []) {
      const id = `oml-fill-${f.id}`;
      place(id, JSON.stringify([f.color, f.opacity, f.stroke, f.strokeWidth]), f.polygon, () => {
        map.addLayer({ id: `${id}-fill`, type: 'fill', source: id, paint: { 'fill-color': f.color, 'fill-opacity': f.opacity } });
        map.addLayer({ id: `${id}-line`, type: 'line', source: id, paint: { 'line-color': f.stroke, 'line-width': f.strokeWidth } });
      });
    }
    for (const l of lines ?? []) {
      const id = `oml-line-${l.id}`;
      const pieces = Array.isArray(l.points[0]) ? (l.points as LatLng[][]) : [l.points as LatLng[]];
      place(id, JSON.stringify([l.color, l.width, l.casing ?? null, l.casingWidth ?? null, l.dash ?? null]),
        linesGeoJSON(pieces.map((points, i) => ({ key: `${l.id}-${i}`, points }))), () => {
          if (l.casing) {
            map.addLayer({ id: `${id}-case`, type: 'line', source: id, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': l.casing, 'line-width': l.casingWidth ?? l.width + 4 } });
          }
          map.addLayer({
            id: `${id}-ink`, type: 'line', source: id,
            layout: { 'line-cap': l.dash ? 'butt' : 'round', 'line-join': 'round' },
            paint: { 'line-color': l.color, 'line-width': l.width, ...(l.dash ? { 'line-dasharray': l.dash.map((d) => d / l.width) } : {}) },
          });
        });
    }
    for (const id of [...drawn.current.keys()]) if (!wanted.has(id)) remove(id);
  }, [map, styled, lines, fills]);

  return (
    <View style={StyleSheet.absoluteFill}>
      {/* Mapbox's zoom, compass and tilt buttons sit above Full Map's bar in the bottom-left corner. */}
      <style>{'.oml-mapbox .mapboxgl-ctrl-bottom-left .mapboxgl-ctrl-group{margin-bottom:96px}'}</style>
      <div ref={el} className="oml-mapbox" style={{ position: 'absolute', inset: 0, zIndex: 0, background: Colors.background }} />
      <MapCtx.Provider value={map}>
        {children}
        {/* Your own dot, with its arrow built in (own-puck). */}
        <OwnPuck store={own} Marker={MapboxMarker} />
      </MapCtx.Provider>
    </View>
  );
}

/**
 * A pin on the website's map: any view, drawn by React into a Mapbox marker. Clicks on it stay on
 * it (the map doesn't also hear them); a draggable pin reports where it was dropped.
 */
export function MapboxMarker({
  at, anchor = { x: 0.5, y: 0.5 }, draggable, onDragEnd, children,
}: { id?: string; at: LatLng; anchor?: { x: number; y: number }; draggable?: boolean; onDragEnd?: (p: LatLng) => void; children: ReactNode }) {
  const map = useContext(MapCtx);
  const holder = useMemo(() => (typeof document === 'undefined' ? null : document.createElement('div')), []);
  const marker = useRef<MapboxMarker_ | null>(null);
  const drop = useRef(onDragEnd);
  // Made once the pin has a real spot (the map library throws on anything else).
  const real = isLatLng(at);
  // The newest spot, so a pin that moved while the map library was loading is made where it is now.
  const latest = useRef(at);
  useEffect(() => {
    drop.current = onDragEnd;
  }, [onDragEnd]);
  useEffect(() => {
    if (!map || !holder || !real) return;
    let gone = false;
    loadGl().then((gl) => {
      if (gone) return;
      holder.style.transform = '';
      const mk = new gl.Marker({ element: holder, anchor: 'top-left', offset: [0, 0], draggable: !!draggable }).setLngLat([latest.current.lng, latest.current.lat]).addTo(map);
      mk.on('dragend', () => {
        const p = mk.getLngLat();
        latest.current = { lat: p.lat, lng: p.lng };
        drop.current?.({ lat: p.lat, lng: p.lng });
      });
      marker.current = mk;
    });
    return () => {
      gone = true;
      marker.current?.remove();
      marker.current = null;
    };
    // Made once per map; the position is moved below.
  }, [map, holder, draggable, real]);
  useEffect(() => {
    if (!isLatLng(at)) return;
    latest.current = at;
    marker.current?.setLngLat([at.lng, at.lat]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [at.lat, at.lng]);
  if (!holder) return null;
  return createPortal(
    <div
      style={{ transform: `translate(${-anchor.x * 100}%, ${-anchor.y * 100}%)`, cursor: draggable ? 'grab' : undefined }}
      onClick={(e) => e.stopPropagation()}>
      {children}
    </div>,
    holder,
  );
}

export const TerrainMap = MapboxMap;
export const TerrainMarker = MapboxMarker;
