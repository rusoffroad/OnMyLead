import AsyncStorage from '@react-native-async-storage/async-storage';
import { router, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import { Icon } from '@/components/icon';
import { Colors, font, Radius, RideColors, themedStyles } from '@/constants/theme';
import {
  missedPermissions,
  parseBannerSnooze,
  permissionAction,
  permissionBannerShown,
  serializeBannerSnooze,
  type PermissionBannerSnooze,
} from '@/core/permissions';
import { usePermissions } from '@/hooks/use-permissions';
import { t } from '@/lib/i18n';
import { PERMISSION_ICONS, permissionCopy } from '@/lib/permission-copy';
import { fixPermission, PERMISSION_PLATFORM } from '@/lib/permissions';

const SNOOZE_KEY = 'onmylead.permissions.bannerSnooze';

/**
 * Home's "something is turned off" banner (Chris 2026-12-15): when a rider turned down one of the
 * permission questions a group ride needs (Location, Location While Locked, Precise Location,
 * Google Location Accuracy, Notifications, Bluetooth), it says so in amber near the top of Home.
 *
 * One missed: the banner names it, and a tap asks again (or opens OnMyLead in Settings on iPhone
 * and iPad, which ask only once). More than one: a tap opens You > Permissions, where each has its
 * own button. Not Now hides it for three days, unless something else gets turned down. The list
 * reads itself again when Home comes into view and when the rider comes back from Settings, so the
 * banner goes away by itself once everything is on. Rules: core/permissions.ts.
 */
export function PermissionBanner({ userId }: { userId: string | null }) {
  const { rows, refresh } = usePermissions();
  const [snooze, setSnooze] = useState<PermissionBannerSnooze | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  /** When Home read the snooze; a snooze running out while Home stays open waits for the next visit. */
  const [checkedAt, setCheckedAt] = useState(0);

  useEffect(() => {
    let alive = true;
    AsyncStorage.getItem(SNOOZE_KEY)
      .then((raw) => parseBannerSnooze(raw))
      .catch(() => null)
      .then((s) => {
        if (!alive) return;
        setCheckedAt(Date.now());
        setSnooze(s);
      });
    return () => {
      alive = false;
    };
  }, []);

  if (!rows || snooze === undefined) return null;
  const missed = missedPermissions(rows);
  if (!permissionBannerShown(missed, snooze, checkedAt)) return null;

  const platform = PERMISSION_PLATFORM;
  const one = missed.length === 1 ? rows.find((r) => r.def.id === missed[0]) ?? null : null;
  const action = one ? permissionAction(one.def.id, one.status, platform) : 'none';
  const copy = one ? permissionCopy(one.def.id, platform) : null;
  // "Notifications" is plural, so it gets its own (already translated) title.
  const title = one && copy
    ? one.def.id === 'notifications' ? t('Notifications Are Off for OnMyLead') : t('{name} Is Off', { name: copy.title })
    : t('{n} Permissions Are Off', { n: missed.length });
  const body = one && copy
    ? copy.why
    : t('Your group may not see you on the map or get your alerts. Tap to turn them on.');
  const button = one && action === 'ask' ? t('Allow') : one && action === 'settings' ? t('Open Settings') : t('Fix Now');

  async function tap() {
    if (busy) return;
    if (!one || action === 'none') {
      router.push('/permissions' as Href);
      return;
    }
    setBusy(true);
    try {
      await fixPermission(one.def.id, one.status, userId);
    } finally {
      await refresh();
      setBusy(false);
    }
  }

  function notNow() {
    const s = { ids: missed, at: Date.now() };
    // Read the snooze against the same moment, or a later "at" than Home's first read looks like a
    // clock that went backwards and the card stays up until the next visit.
    setCheckedAt(s.at);
    setSnooze(s);
    AsyncStorage.setItem(SNOOZE_KEY, serializeBannerSnooze(s.ids, s.at)).catch(() => {});
  }

  return (
    <View style={styles.card} accessibilityLiveRegion="polite">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${title}. ${body}`}
        accessibilityHint={button}
        accessibilityState={{ busy }}
        onPress={tap}
        style={({ pressed }) => [styles.main, pressed && { opacity: 0.85 }]}>
        <View style={styles.tile}>
          <Icon name={one ? PERMISSION_ICONS[one.def.id] : 'warning'} size={20} color={RideColors.yellow} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.body}>{body}</Text>
          <View style={styles.buttonRow}>
            {busy ? <ActivityIndicator color={RideColors.yellow} /> : <Text style={styles.button}>{button}</Text>}
          </View>
        </View>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('Not Now')}
        hitSlop={10}
        onPress={notNow}
        style={({ pressed }) => [styles.close, pressed && { opacity: 0.6 }]}>
        <Icon name="close" size={16} color={Colors.textSecondary} />
      </Pressable>
    </View>
  );
}

const styles = themedStyles(() => ({
  card: {
    flexDirection: 'row', alignItems: 'flex-start', borderRadius: Radius.card, borderLeftWidth: 4, borderLeftColor: RideColors.yellow,
    backgroundColor: Colors.backgroundElement, borderWidth: 1, borderColor: `${RideColors.yellow}55`,
  },
  main: { flex: 1, flexDirection: 'row', alignItems: 'flex-start', gap: 12, padding: 14, paddingRight: 4 },
  tile: { width: 38, height: 38, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: `${RideColors.yellow}1F` },
  title: { color: Colors.text, fontFamily: font(700), fontSize: 17, lineHeight: 22 },
  body: { color: Colors.textSecondary, fontFamily: font(500), fontSize: 14, lineHeight: 19 },
  buttonRow: { flexDirection: 'row', marginTop: 8, minHeight: 32, alignItems: 'center' },
  button: {
    color: '#1A1300', backgroundColor: RideColors.yellow, fontFamily: font(700), fontSize: 15, borderRadius: 999, overflow: 'hidden',
    paddingHorizontal: 16, paddingVertical: 6,
  },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
}));
