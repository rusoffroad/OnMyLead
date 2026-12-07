import * as Haptics from 'expo-haptics';
import { router, type Href } from 'expo-router';
import { Platform, Pressable, Text, View } from 'react-native';

import { Colors, font, themedStyles } from '@/constants/theme';
import { currentRideAction, currentRideLine, type CurrentRide } from '@/core/current-ride';
import { refreshCurrentRide } from '@/lib/current-ride';
import { t } from '@/lib/i18n';
import { Icon } from './icon';

/**
 * Back to Your Ride (Chris, 2026-12-06): while you're on a live ride, or one that meets soon, a
 * strip sits on top of the bottom bar on every tab: the ride's name and one tap back into Ride
 * Mode (or the ride page before it starts). On a tablet's rail it's a tile at the bottom.
 * core/current-ride.ts picks the ride; lib/current-ride.ts keeps it fresh.
 */
function open(ride: CurrentRide) {
  if (Platform.OS === 'ios') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  router.push(ride.href as Href);
  // Ended or left in the meantime? The next tab switch shows it.
  refreshCurrentRide(true);
}

function label(ride: CurrentRide) {
  return ride.live
    ? t('Back to your ride, {name}. It’s live. Opens Group Ride', { name: ride.name })
    : t('Back to your ride, {name}. {when}. Opens the ride', { name: ride.name, when: currentRideLine(ride) });
}

/** The phone strip. `gap` leaves the middle clear for the Map Mode key, which rises into it. */
export function YourRideStrip({ ride, gap }: { ride: CurrentRide; gap: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label(ride)}
      onPress={() => open(ride)}
      style={({ pressed }) => [styles.strip, !ride.live && { borderTopColor: Colors.sky }, pressed && { opacity: 0.85 }]}>
      <View style={styles.left}>
        <View style={[styles.dot, !ride.live && styles.dotSoon]} />
        <View style={{ flex: 1 }}>
          <Text style={[styles.kicker, !ride.live && { color: Colors.textSecondary }]} numberOfLines={1}>{currentRideLine(ride)}</Text>
          <Text style={styles.name} numberOfLines={1}>{ride.name}</Text>
        </View>
      </View>
      {gap ? <View style={{ width: 72 }} /> : null}
      <View style={styles.right}>
        <View style={[styles.chip, !ride.live && styles.chipSoon]}>
          <Text style={styles.chipText} numberOfLines={1}>{currentRideAction(ride)}</Text>
          <Icon name="chevron" size={16} color="#fff" strokeWidth={2.6} />
        </View>
      </View>
    </Pressable>
  );
}

/** The tablet rail's tile, at the bottom of the rail. */
export function YourRideTile({ ride }: { ride: CurrentRide }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label(ride)}
      onPress={() => open(ride)}
      style={({ pressed }) => [styles.tile, !ride.live && styles.tileSoon, pressed && { opacity: 0.85 }]}>
      <View style={[styles.dot, !ride.live && styles.dotSoon]} />
      <Text style={styles.tileTitle} numberOfLines={1}>{t('Your Ride')}</Text>
      <Text style={styles.tileName} numberOfLines={2}>{ride.name}</Text>
      <Text style={[styles.tileAction, !ride.live && { color: Colors.textSecondary }]} numberOfLines={1}>{currentRideAction(ride)} ›</Text>
    </Pressable>
  );
}

const styles = themedStyles(() => ({
  strip: {
    flexDirection: 'row', alignItems: 'center', minHeight: 54, paddingLeft: 14, paddingRight: 10, paddingVertical: 7,
    backgroundColor: Colors.backgroundElement, borderTopWidth: 2, borderTopColor: Colors.accent,
  },
  left: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minWidth: 0 },
  right: { flex: 1, alignItems: 'flex-end' },
  dot: {
    width: 14, height: 14, borderRadius: 7, backgroundColor: Colors.accent, borderWidth: 3, borderColor: Colors.backgroundSelected,
  },
  dotSoon: { backgroundColor: Colors.sky },
  kicker: { color: Colors.accent, fontFamily: font(800, 'display'), fontSize: 12, lineHeight: 14, letterSpacing: 0.8, textTransform: 'uppercase' },
  name: { color: Colors.text, fontFamily: font(700, 'display'), fontSize: 17, lineHeight: 21 },
  chip: {
    flexDirection: 'row', alignItems: 'center', gap: 2, paddingLeft: 14, paddingRight: 8, height: 38, borderRadius: 19,
    backgroundColor: Colors.accent,
  },
  chipSoon: { backgroundColor: Colors.sky },
  chipText: { color: '#fff', fontFamily: font(800, 'display'), fontSize: 16, letterSpacing: 0.3 },
  tile: {
    marginTop: 'auto', marginHorizontal: 8, marginBottom: 4, paddingVertical: 12, paddingHorizontal: 6, borderRadius: 14,
    alignItems: 'center', gap: 5, backgroundColor: Colors.backgroundElement, borderWidth: 2, borderColor: Colors.accent,
  },
  tileSoon: { borderColor: Colors.sky },
  tileTitle: { color: Colors.textSecondary, fontFamily: font(800, 'display'), fontSize: 11, letterSpacing: 0.6, textTransform: 'uppercase' },
  tileName: { color: Colors.text, fontFamily: font(700, 'display'), fontSize: 14, lineHeight: 16, textAlign: 'center' },
  tileAction: { color: Colors.accent, fontFamily: font(800, 'display'), fontSize: 13 },
}));
