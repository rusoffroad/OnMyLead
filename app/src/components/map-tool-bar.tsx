import * as Haptics from 'expo-haptics';
import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, Switch, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { BottomSheet } from '@/components/bottom-sheet';
import { Icon, type IconName } from '@/components/icon';
import { ProTag } from '@/components/pro-tag';
import { Colors, font, Radius, themedStyles, TileSurface } from '@/constants/theme';
import { RIDER_TRAIL_INK } from '@/core/nav-trails';
import type { FeatureKey } from '@/core/entitlements';
import { TRACK_DAY_COLORS } from '@/core/track-line';
import { t } from '@/lib/i18n';

export type MapTool = 'trails' | 'draw' | 'offline' | 'record' | 'more';

/** Record's own mark: a ring with a dot, plain, the same size as the other tools (Chris: "most people won't use it"). */
function RecordMark({ color, live }: { color: string; live: boolean }) {
  return (
    <Svg width={24} height={24} viewBox="0 0 24 24">
      <Circle cx={12} cy={12} r={9} stroke={color} strokeWidth={2} fill="none" />
      <Circle cx={12} cy={12} r={4.5} fill={live ? Colors.accent : color} />
    </Svg>
  );
}

/**
 * The solo map's tool bar (5.0 redesign): My Trails, Draw, Offline, Record and More, five equal
 * buttons with a label each. Record is deliberately no bigger or brighter than the rest (Chris
 * 2026-12-06). Draw and Record light up while they're open; Record shows a red dot while recording.
 */
export function MapToolBar({
  active, recording, myTrails, onPress,
}: { active: MapTool | null; recording: boolean; myTrails: number; onPress: (tool: MapTool) => void }) {
  const items: { id: MapTool; label: string; icon?: IconName; pro?: FeatureKey; badge?: string }[] = [
    { id: 'trails', label: t('My Trails'), icon: 'trackLine', badge: myTrails ? String(myTrails) : undefined },
    { id: 'draw', label: t('Draw'), icon: 'draw', pro: 'custom_trails' },
    { id: 'offline', label: t('Offline'), icon: 'download' },
    { id: 'record', label: t('Record'), pro: 'record_trails' },
    { id: 'more', label: t('More'), icon: 'more' },
  ];
  return (
    <View style={styles.bar} accessibilityRole="toolbar">
      {items.map((it) => {
        const on = active === it.id;
        const color = on ? Colors.text : Colors.textSecondary;
        return (
          <Pressable
            key={it.id}
            accessibilityRole="button"
            accessibilityLabel={it.id === 'record' && recording ? t('Record. Recording now') : it.label}
            accessibilityState={{ selected: on }}
            onPress={() => {
              Haptics.selectionAsync();
              onPress(it.id);
            }}
            style={({ pressed }) => [styles.item, on && styles.itemOn, pressed && { opacity: 0.75 }]}>
            <View>
              {it.id === 'record' ? <RecordMark color={color} live={recording} /> : <Icon name={it.icon!} size={24} color={color} strokeWidth={2.1} />}
              {it.badge ? <Text style={styles.count}>{it.badge}</Text> : null}
            </View>
            <Text style={[styles.label, on && { color: Colors.text }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{it.label}</Text>
            {it.pro ? <ProTag feature={it.pro} style={styles.pro} /> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

/** A tool panel's title row: the tool's name and Done, which goes back to the map. */
export function ToolHead({ title, onDone, children }: { title: string; onDone: () => void; children?: ReactNode }) {
  return (
    <View style={styles.head}>
      <Text style={styles.headTitle} accessibilityRole="header">{title}</Text>
      {children}
      <Pressable accessibilityRole="button" accessibilityLabel={t('Done with {title}', { title })} hitSlop={8} onPress={onDone} style={({ pressed }) => [styles.done, pressed && { opacity: 0.8 }]}>
        <Text style={styles.doneText}>{t('Done')}</Text>
      </Pressable>
    </View>
  );
}

/**
 * More, on the solo map: the tools that used to fill the panel (Import Waypoints, Track Line) and
 * the ones the redesign tucked away (Places to Ride, Starlink, Music, Full Map). Nothing is gone.
 */
export function MapMoreSheet({
  visible, onClose, onImportWaypoints, importing, trackOn, onTrack, onClearTrack, hasTrack, onPlaces, onStarlink, onMusic, onFullMap,
}: {
  visible: boolean;
  onClose: () => void;
  onImportWaypoints?: () => void;
  importing?: boolean;
  trackOn: boolean;
  onTrack: (on: boolean) => void;
  onClearTrack: () => void;
  hasTrack: boolean;
  onPlaces: () => void;
  onStarlink: () => void;
  onMusic?: () => void;
  onFullMap: () => void;
}) {
  const hint = t('{mint} are trails other riders mapped and shared.', { mint: '\u0000' }).split('\u0000');
  const then = (fn: () => void) => () => {
    onClose();
    setTimeout(fn, 150);
  };
  return (
    <BottomSheet visible={visible} onClose={onClose} title={t('More')}>
      <View style={{ gap: 10 }}>
        <Text style={styles.hint}>
          {t('Tap any line to see what it is.')}{' '}
          {hint[0]}<Text style={{ color: RIDER_TRAIL_INK }}>{t('Blue dashed lines')}</Text>{hint[1]}
        </Text>
        <Row icon="expand" title={t('Full Map')} detail={t('Hide the buttons. Tap Exit Full Map at the bottom to bring them back')} onPress={then(onFullMap)} />
        {onImportWaypoints ? (
          <Row icon="download" title={t('Import Waypoints')} detail={t('Bring in waypoints from a GPX, KML or KMZ file')} pro="waypoints" busy={importing} onPress={then(onImportWaypoints)} />
        ) : null}
        <View style={styles.row}>
          <Icon name="trackLine" size={22} color={trackOn ? TRACK_DAY_COLORS[0] : Colors.textSecondary} />
          <View style={{ flex: 1, gap: 3 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text style={styles.rowTitle}>{t('Track Line')}</Text>
              <ProTag feature="track_line" style={{ alignSelf: 'auto' }} />
            </View>
            <View style={styles.days}>
              {(['Today', 'Yesterday', 'Older'] as const).map((label, i) => (
                <View key={label} style={styles.day}>
                  <View style={[styles.dayLine, { backgroundColor: TRACK_DAY_COLORS[i] }]} />
                  <Text style={styles.dayText}>{t(label)}</Text>
                </View>
              ))}
              {hasTrack ? (
                <Pressable accessibilityRole="button" accessibilityLabel={t('Clear Track Line')} hitSlop={8} onPress={onClearTrack}>
                  <Text style={[styles.dayText, { color: Colors.sky }]}>{t('Clear')}</Text>
                </Pressable>
              ) : null}
            </View>
          </View>
          <Switch
            value={trackOn}
            onValueChange={onTrack}
            accessibilityLabel={t('Track Line. Draws where you\'ve been, a new colour each day. Kept on this phone only')}
            trackColor={{ true: Colors.sky, false: Colors.backgroundSelected }}
            thumbColor="#fff"
          />
        </View>
        <Row icon="pin" title={t('Places to Ride')} detail={t('Parks, trail systems and riding areas near you')} onPress={then(onPlaces)} />
        <Row icon="signal" title={t('Starlink')} detail={t('Dish status and power planner')} onPress={then(onStarlink)} />
        {onMusic ? <Row icon="music" title={t('Music')} detail={t('Play, pause and skip without leaving the map')} onPress={then(onMusic)} /> : null}
      </View>
    </BottomSheet>
  );
}

/**
 * Tools, in Ride Mode (redesign stage 3): Full Map, Directions and Add Waypoint, which used to float
 * over the map, plus Music. Pressing and holding the map still drops a waypoint. The organizer and
 * co-organizers also get End Ride for Everyone at the bottom while the ride is live (Chris
 * 2026-12-07: end the ride from the map), the same action as in the Exit sheet; it asks first.
 */
export function RideToolsSheet({
  visible, onClose, onFullMap, onDirections, onAddWaypoint, onMusic, onEndRide,
}: {
  visible: boolean;
  onClose: () => void;
  onFullMap: () => void;
  /** Shown when there's somewhere to go (the meeting point, a regroup point, the route). */
  onDirections?: () => void;
  /** Shown to riders who can add waypoints to this ride. */
  onAddWaypoint?: () => void;
  onMusic?: () => void;
  /** Organizer and co-organizers of a live ride: End Ride for Everyone (asks first). */
  onEndRide?: () => void;
}) {
  const then = (fn: () => void) => () => {
    onClose();
    setTimeout(fn, 150);
  };
  return (
    <BottomSheet visible={visible} onClose={onClose} title={t('Tools')}>
      <View style={{ gap: 10 }}>
        <Row icon="expand" title={t('Full Map')} detail={t('Hide the buttons. EMERGENCY and the rider line stay. Tap Exit Full Map to bring them back')} onPress={then(onFullMap)} />
        {onDirections ? (
          <Row icon="turn" title={t('Directions')} detail={t('Directions in Apple Maps or Google Maps')} pro="directions" onPress={then(onDirections)} />
        ) : null}
        {onAddWaypoint ? (
          <Row icon="pin" title={t('Add Waypoint')} detail={t('Drop one at your location. You can also press and hold the map')} pro="waypoints" onPress={then(onAddWaypoint)} />
        ) : null}
        {onMusic ? <Row icon="music" title={t('Music')} detail={t('Play, pause and skip without leaving the map')} onPress={then(onMusic)} /> : null}
        {onEndRide ? (
          <Row
            icon="flag"
            title={t('End Ride for Everyone')}
            detail={t('Ride over? Ends it for the whole group and closes Group Ride. Asks first')}
            danger
            onPress={then(onEndRide)}
          />
        ) : null}
      </View>
    </BottomSheet>
  );
}

function Row({ icon, title, detail, pro, busy, danger, onPress }: { icon: IconName; title: string; detail: string; pro?: FeatureKey; busy?: boolean; danger?: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${detail}`}
      disabled={busy}
      onPress={onPress}
      style={({ pressed }) => [styles.row, danger && styles.rowDanger, (pressed || busy) && { opacity: 0.85 }]}>
      <Icon name={icon} size={22} color={danger ? Colors.danger : Colors.textSecondary} />
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text style={[styles.rowTitle, danger && { color: Colors.danger }]} numberOfLines={1}>{title}</Text>
          {pro ? <ProTag feature={pro} style={{ alignSelf: 'auto' }} /> : null}
        </View>
        <Text style={styles.rowDetail} numberOfLines={2}>{detail}</Text>
      </View>
      {busy ? <ActivityIndicator color={Colors.textSecondary} /> : <Icon name="chevron" size={18} color={Colors.textSecondary} />}
    </Pressable>
  );
}

const styles = themedStyles(() => ({
  bar: { flexDirection: 'row', alignItems: 'stretch', gap: 4 },
  item: { flex: 1, minHeight: 60, alignItems: 'center', justifyContent: 'center', gap: 4, borderRadius: Radius.control, paddingVertical: 6 },
  itemOn: { backgroundColor: Colors.backgroundSelected },
  label: { color: Colors.textSecondary, fontFamily: font(700, 'display'), fontSize: 15 },
  pro: { position: 'absolute', top: 2, right: 2, height: 16 },
  count: {
    position: 'absolute', top: -6, right: -14, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, overflow: 'hidden',
    textAlign: 'center', lineHeight: 18, fontSize: 11, fontFamily: font(800), color: Colors.text, backgroundColor: Colors.backgroundSelected,
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  headTitle: { flex: 1, color: Colors.text, fontFamily: font(700, 'display'), fontSize: 22 },
  done: { minHeight: 36, paddingHorizontal: 14, borderRadius: Radius.pill, justifyContent: 'center', backgroundColor: Colors.backgroundSelected },
  doneText: { color: Colors.text, fontFamily: font(700), fontSize: 15 },
  hint: { color: Colors.textSecondary, fontFamily: font(500), fontSize: 15, lineHeight: 21 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, paddingHorizontal: 14, paddingVertical: 10, borderRadius: Radius.card, ...TileSurface },
  rowDanger: { borderColor: Colors.danger },
  rowTitle: { color: Colors.text, fontFamily: font(700, 'display'), fontSize: 19 },
  rowDetail: { color: Colors.textSecondary, fontFamily: font(500), fontSize: 14, lineHeight: 19 },
  days: { flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap' },
  day: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  dayLine: { width: 14, height: 3, borderRadius: 2 },
  dayText: { color: Colors.textSecondary, fontFamily: font(600), fontSize: 13 },
}));
