import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { BottomSheet } from '@/components/bottom-sheet';
import { Icon, type IconName } from '@/components/icon';
import { ProChip } from '@/components/pro-tag';
import { Colors, currentScheme, font, Radius, Spacing, themedStyles, TileSurface } from '@/constants/theme';
import { activityInk, type ActivityId } from '@/core/activities';
import { withAlpha } from '@/core/color';
import { startRideDetail, type Quota } from '@/core/home';
import { requirePro } from '@/lib/pro';
import { t } from '@/lib/i18n';
import { MAP_BLUE } from './map-mode-card';
import { Gradient } from './parts';

const SHADE = 'rgba(8,14,24,';

/**
 * Ride Solo and Create, side by side under Join a Ride (redesign, Chris 2026-12-06: "Open the app.
 * Start riding."). They replace the Map Mode banner and the Create a Ride + Events and Group Rides
 * tiles: Ride Solo opens the map, and one Create asks Group Ride or Event (CreateSheet).
 */
export function StartTiles({
  image, mapOn, quota, onCreate, compact, activity,
}: { image: string | null; mapOn: boolean; quota: Quota | null; onCreate: () => void; compact?: boolean; activity?: ActivityId }) {
  const ink = activity ? activityInk(activity, currentScheme(), '#FF5A60') : '#FF5A60';
  const createDetail = quota && quota.tone !== 'pro' && !quota.proOnly ? quota.text : t('Group ride or event');
  return (
    <View style={styles.pair}>
      {mapOn ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${t('Ride Solo')}. ${t('Open Map Mode')}`}
          onPress={() => router.push('/nav')}
          style={({ pressed }) => [styles.tile, styles.solo, compact && styles.tileCompact, { transform: [{ scale: pressed ? 0.98 : 1 }] }]}>
          {image ? (
            <Image source={{ uri: image }} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition="bottom" cachePolicy="disk" accessible={false} />
          ) : (
            <Gradient colors={['#14243D', '#0B1626']} angle="diagonal" />
          )}
          <Gradient colors={[`${SHADE}0.15)`, `${SHADE}0.35)`, `${SHADE}0.9)`]} overlay />
          <View style={[styles.badge, { backgroundColor: MAP_BLUE }]}>
            <Icon name="go" size={19} color="#fff" strokeWidth={2.3} />
          </View>
          <View>
            <Text style={[styles.title, styles.onMap]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{t('Ride Solo')}</Text>
            <Text style={[styles.detail, styles.onMapDetail]} numberOfLines={1}>{t('Map, record, go offline')}</Text>
          </View>
        </Pressable>
      ) : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${t('Create')}. ${t('Create a group ride or an event')}`}
        onPress={onCreate}
        style={({ pressed }) => [styles.tile, compact && styles.tileCompact, { borderTopColor: ink, borderTopWidth: 3, transform: [{ scale: pressed ? 0.98 : 1 }] }]}>
        <View style={[styles.badge, { backgroundColor: withAlpha(ink, 0.16) }]}>
          <Icon name="plus" size={20} color={ink} strokeWidth={2.4} />
        </View>
        <View>
          <View style={styles.titleRow}>
            <Text style={styles.title} numberOfLines={1}>{t('Create')}</Text>
            {quota?.proOnly ? <ProChip style={{ height: 18, alignSelf: 'center' }} /> : null}
          </View>
          <Text style={styles.detail} numberOfLines={1}>{createDetail}</Text>
        </View>
      </Pressable>
    </View>
  );
}

/**
 * Create: Group Ride or Event (redesign, Chris 2026-12-06). Each opens the same screen as before
 * (the quick create screen, the event form) with the same Pro rules: a Free rider out of rides, or
 * on the 4.0 plan, gets the Pro screen; events need Pro.
 */
export function CreateSheet({
  visible, onClose, signedIn, quota, canEvents,
}: { visible: boolean; onClose: () => void; signedIn: boolean; quota: Quota | null; canEvents: boolean }) {
  const go = (fn: () => void) => {
    onClose();
    // Let the sheet start closing before the next screen slides in.
    setTimeout(fn, 150);
  };
  const ride = () => go(() => {
    if (!signedIn) return router.push('/sign-in?mode=create');
    if (quota?.tone === 'out') return router.push('/pro');
    if (requirePro('create_ride')) router.push('/ride/new');
  });
  const event = () => go(() => {
    if (!signedIn) return router.push('/sign-in?mode=create');
    if (requirePro('create_events')) router.push('/events/new');
  });
  const rideDetail = quota && quota.tone !== 'pro' && !quota.proOnly ? `${startRideDetail(quota)}. ` : '';
  return (
    <BottomSheet visible={visible} onClose={onClose} title={t('Create')}>
      <View style={{ gap: Spacing.three }}>
        <Choice
          icon="flag"
          tone={Colors.accent}
          title={t('Group Ride')}
          detail={`${rideDetail}${t('Pick a day and a meeting point, then share a code. Lead on a route or Follow the Leader.')}`}
          pro={!!quota?.proOnly}
          onPress={ride}
        />
        <Choice
          icon="calendar"
          tone={Colors.sky}
          title={t('Event')}
          detail={t('A rally, poker run or show. Add an agenda and group rides to it.')}
          pro={signedIn && !canEvents}
          onPress={event}
        />
      </View>
    </BottomSheet>
  );
}

function Choice({ icon, tone, title, detail, pro, onPress }: { icon: IconName; tone: string; title: string; detail: string; pro?: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${detail}`}
      onPress={onPress}
      style={({ pressed }) => [styles.choice, pressed && { opacity: 0.85 }]}>
      <View style={[styles.choiceIcon, { backgroundColor: withAlpha(tone, 0.18) }]}>
        <Icon name={icon} size={26} color={tone} strokeWidth={2.3} />
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <View style={styles.titleRow}>
          <Text style={styles.choiceTitle}>{title}</Text>
          {pro ? <ProChip style={{ height: 18, alignSelf: 'center' }} /> : null}
        </View>
        <Text style={styles.choiceDetail}>{detail}</Text>
      </View>
      <Icon name="chevron" size={20} color={Colors.textSecondary} />
    </Pressable>
  );
}

const styles = themedStyles(() => ({
  pair: { flexDirection: 'row', alignItems: 'stretch', gap: 12 },
  tile: { flex: 1, minHeight: 132, borderRadius: Radius.card, padding: 14, overflow: 'hidden', justifyContent: 'space-between', ...TileSurface },
  tileCompact: { minHeight: 120, padding: 12 },
  solo: { borderColor: withAlpha(MAP_BLUE, 0.85), backgroundColor: '#0B1626' },
  badge: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { color: Colors.text, fontFamily: font(700, 'display'), fontSize: 26, lineHeight: 28 },
  onMap: { color: '#fff', textShadowColor: 'rgba(0,0,0,0.7)', textShadowRadius: 6 },
  detail: { color: Colors.textSecondary, fontFamily: font(600), fontSize: 14, lineHeight: 19, marginTop: 2 },
  onMapDetail: { color: '#E6EBF1', textShadowColor: 'rgba(0,0,0,0.9)', textShadowRadius: 6 },
  choice: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderRadius: Radius.card, minHeight: 88, ...TileSurface },
  choiceIcon: { width: 52, height: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  choiceTitle: { color: Colors.text, fontFamily: font(700, 'display'), fontSize: 25, lineHeight: 27 },
  choiceDetail: { color: Colors.textSecondary, fontFamily: font(500), fontSize: 15, lineHeight: 21 },
}));
