import * as Haptics from 'expo-haptics';
import { router, type Href } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/tabs';
import { Platform, Pressable, Text, View } from 'react-native';

import { MAP_BLUE } from '@/components/home/map-mode-card';
import { Colors, font, themedStyles } from '@/constants/theme';
import { Icon, type IconName } from './icon';
import { InviteStrip, InviteTile } from './invite-bar';
import { YourRideStrip, YourRideTile } from './your-ride-bar';
import { refreshCurrentRide, useCurrentRide } from '@/lib/current-ride';
import { t as tr } from '@/lib/i18n';

export type TabSpec = { name: string; title: string; a11y?: string; icon: IconName; needsAccount?: boolean; railOnly?: boolean; hidden?: boolean };

/**
 * The places in the app (redesign, Chris 2026-12-06): Home, Rides, the Map Mode key, Social and You.
 * Rides holds group rides, events and Places to Ride, so Events is no longer a tab of its own (it
 * comes back only when Find a Ride is switched off; its old links open Rides on Events). You is a
 * tab on the phone too; your photo at the top of Home still opens it. Riding Groups open from Social.
 */
export const TABS: TabSpec[] = [
  { name: 'index', title: 'Home', icon: 'home' },
  { name: 'find', title: 'Rides', a11y: 'Rides: group rides, events and places to ride', icon: 'flag' },
  // 3.1: the area is "Events and Group Rides"; the bar keeps the short name. Shown only with Find a Ride off.
  { name: 'events-tab', title: 'Events', a11y: 'Events and Group Rides', icon: 'calendar' },
  { name: 'social-tab', title: 'Social', icon: 'people', needsAccount: true },
  { name: 'groups', title: 'Groups', icon: 'people', needsAccount: true, hidden: true },
  { name: 'profile', title: 'You', icon: 'person' },
];

/** Map Mode's key sits right after this tab: the middle of the bar, under the thumb. */
export const MAP_KEY_AFTER = 'find';

/**
 * Map Mode's key in the bar: not a tab but a way out to the full-screen map, so it looks like a
 * key: a raised logo-blue disc in the middle of the bar (the same blue as the Map Mode banner on
 * Home), a tile on the tablet rail. Signed-out riders can use it too; Map Mode needs no account.
 */
function MapKey({ rail }: { rail: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={tr('Solo Ride. Open your offroad map')}
      onPress={() => {
        if (Platform.OS === 'ios') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
        router.push('/nav' as Href);
      }}
      style={({ pressed }) => [rail ? styles.railItem : styles.item, pressed && { opacity: 0.8 }]}>
      {rail ? (
        <View style={styles.mapTile}>
          <Icon name="map" size={22} color="#fff" strokeWidth={2.4} />
        </View>
      ) : (
        <View style={styles.mapDisc}>
          <Icon name="map" size={26} color="#fff" strokeWidth={2.3} />
        </View>
      )}
      <Text style={[styles.label, styles.mapLabel]} numberOfLines={1}>{tr('Solo Ride')}</Text>
    </Pressable>
  );
}

/**
 * The bottom bar on a phone, and a rail down the left edge on a tablet (`rail`). The tab you're on
 * gets the red lead line (above it on the bar, beside it on the rail), the way the leader's line
 * runs ahead of the group on the map; the rest stay quiet. Tabs that need an account send a
 * signed-out rider to sign in instead. With `map` on, the Map Mode key sits after Find.
 */
export function TabBar({
  state, navigation, insets, hidden, signedIn, rail = false, map = false,
}: BottomTabBarProps & { hidden: string[]; signedIn: boolean; rail?: boolean; map?: boolean }) {
  const shown = state.routes.filter((r) => {
    const spec = TABS.find((t) => t.name === r.name);
    return spec && !spec.hidden && (rail || !spec.railOnly) && !hidden.includes(r.name);
  });
  // After Rides, or after Home when Rides is switched off: the middle of the bar.
  const mapAfter = shown.some((r) => r.name === MAP_KEY_AFTER) ? MAP_KEY_AFTER : shown[0]?.name;
  // Back to Your Ride (2026-12-06): your live (or about-to-meet) ride, one tap away on every tab.
  const ride = useCurrentRide();
  const bar = (
    <View
      style={rail
        ? [styles.rail, { paddingTop: Math.max(insets.top, 12) + 8, paddingBottom: Math.max(insets.bottom, 12), paddingLeft: insets.left }]
        : [styles.bar, { paddingBottom: Math.max(insets.bottom, 8) }]}
      accessibilityRole="tablist">
      {shown.map((route) => {
        const spec = TABS.find((t) => t.name === route.name);
        if (!spec) return null;
        const focused = state.routes[state.index]?.key === route.key;
        const color = focused ? Colors.text : Colors.textSecondary;
        const onPress = () => {
          if (Platform.OS === 'ios') Haptics.selectionAsync().catch(() => {});
          if (spec.needsAccount && !signedIn) return router.push('/sign-in' as Href);
          const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
          if (!focused && !event.defaultPrevented) navigation.navigate(route.name, route.params);
          if (signedIn) refreshCurrentRide();
        };
        const tab = (
          <Pressable
            key={route.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: focused }}
            accessibilityLabel={tr(spec.a11y ?? spec.title)}
            onPress={onPress}
            onLongPress={() => navigation.emit({ type: 'tabLongPress', target: route.key })}
            style={rail ? styles.railItem : styles.item}>
            <View style={[rail ? styles.railLead : styles.lead, focused && styles.leadOn]} />
            <Icon name={spec.icon} size={25} color={color} strokeWidth={focused ? 2.4 : 2} />
            <Text style={[styles.label, { color }]} numberOfLines={1}>{tr(spec.title)}</Text>
          </Pressable>
        );
        return map && route.name === mapAfter ? [tab, <MapKey key="map-mode" rail={rail} />] : tab;
      })}
      {rail && ride ? <YourRideTile ride={ride} /> : null}
      {/* You're Invited (2026-12-06): an invitation to answer, when there's no ride to get back to. */}
      {rail && !ride && signedIn ? <InviteTile /> : null}
    </View>
  );
  if (rail) return bar;
  // Home has the full You're Invited card, so the strip shows on the other tabs.
  const onHome = state.routes[state.index]?.name === 'index';
  if (!ride) {
    if (!signedIn || onHome) return bar;
    return (
      <View>
        <InviteStrip gap={map && !!mapAfter} />
        {bar}
      </View>
    );
  }
  return (
    <View>
      <YourRideStrip ride={ride} gap={map && !!mapAfter} />
      {bar}
    </View>
  );
}

const styles = themedStyles(() => ({
  bar: {
    flexDirection: 'row', backgroundColor: Colors.background, borderTopWidth: 1, borderTopColor: Colors.backgroundElement,
    paddingHorizontal: 8,
  },
  item: { flex: 1, alignItems: 'center', gap: 3, paddingTop: 0, paddingBottom: 2, minHeight: 56 },
  lead: { width: 30, height: 3, borderBottomLeftRadius: 3, borderBottomRightRadius: 3, marginBottom: 7, backgroundColor: 'transparent' },
  leadOn: { backgroundColor: Colors.accent },
  // A tablet's rail: the same four places, stacked at the top of the left edge, glove-sized.
  rail: {
    width: 92, backgroundColor: Colors.background, borderRightWidth: 1, borderRightColor: Colors.backgroundElement,
    alignItems: 'stretch', gap: 6,
  },
  railItem: { alignItems: 'center', justifyContent: 'center', gap: 4, minHeight: 76 },
  railLead: {
    position: 'absolute', left: 0, top: 14, bottom: 14, width: 4,
    borderTopRightRadius: 4, borderBottomRightRadius: 4, backgroundColor: 'transparent',
  },
  // Icon-height plus a little, so the key's label lines up with the tabs' labels.
  mapTile: {
    width: 46, height: 30, borderRadius: 10, backgroundColor: MAP_BLUE, alignItems: 'center', justifyContent: 'center',
    marginTop: -3, marginBottom: -2,
  },
  // The phone bar's Map Mode key: a blue disc raised above the bar, ringed in the page colour.
  mapDisc: {
    width: 58, height: 58, borderRadius: 29, marginTop: -22, marginBottom: 2, backgroundColor: MAP_BLUE, alignItems: 'center', justifyContent: 'center',
    borderWidth: 3, borderColor: Colors.background, boxShadow: '0px 8px 20px -6px rgba(47, 116, 234, 0.6)',
  },
  mapLabel: { color: Colors.text },
  label: { fontFamily: font(700, 'display'), fontSize: 14, lineHeight: 16, letterSpacing: 0.3 },
}));
