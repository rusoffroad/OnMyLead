import * as Haptics from 'expo-haptics';
import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Platform, Pressable, Text, View } from 'react-native';

import { Colors, font, Radius, Spacing, themedStyles } from '@/constants/theme';
import { inviteKicker, inviteWhen, moreInvitesLine, type RideInvite } from '@/core/ride-invites';
import { joinRide } from '@/lib/api';
import { track } from '@/lib/analytics';
import { showNotice } from '@/lib/confirm';
import { forgetInvite, useRideInvites } from '@/lib/current-ride';
import { declineRideInvite } from '@/lib/groups';
import { currentLocale, t } from '@/lib/i18n';
import { Icon } from './icon';

/**
 * You're Invited (Chris after the Hidden Falls ride, 2026-12-06): an invitation to a ride can't be
 * missed and takes one tap to answer.
 *
 * - Phone: a blue strip on top of the bottom bar on every tab except Home (Home has the full card),
 *   unless the Your Ride bar is already there (your live or about-to-meet ride wins). Join in one
 *   tap; tap the strip for the ride page.
 * - Tablet and website rail: a tile at the bottom of the rail.
 * - Home: a card at the top with Join and No Thanks for each invitation.
 * core/ride-invites.ts picks the invitations; lib/current-ride.ts keeps them fresh.
 */

/** Join from the banner: on the ride at once, then the ride page (meeting spot, chat, Start). */
async function accept(inv: RideInvite, from: string) {
  if (Platform.OS === 'ios') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  try {
    await joinRide({ rideId: inv.rideId });
    track('ride_invite_accepted', { from, platform: Platform.OS });
    forgetInvite(inv.rideId);
    router.push(inv.href as Href);
  } catch (e) {
    showNotice(t('Couldn’t Join the Ride'), e instanceof Error ? e.message : t('Something went wrong.'));
  }
}

async function decline(inv: RideInvite) {
  try {
    await declineRideInvite(inv.rideId);
    forgetInvite(inv.rideId);
  } catch (e) {
    showNotice(t('Couldn’t Decline the Ride'), e instanceof Error ? e.message : t('Something went wrong.'));
  }
}

function open(inv: RideInvite) {
  router.push(inv.href as Href);
}

function JoinChip({ inv, from, big }: { inv: RideInvite; from: string; big?: boolean }) {
  const [busy, setBusy] = useState(false);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('Join {name}', { name: inv.name })}
      disabled={busy}
      hitSlop={6}
      onPress={async () => {
        setBusy(true);
        await accept(inv, from);
        setBusy(false);
      }}
      style={({ pressed }) => [styles.chip, big && styles.chipBig, pressed && { opacity: 0.85 }]}>
      {busy ? <ActivityIndicator color="#fff" /> : <Text style={[styles.chipText, big && styles.chipTextBig]} numberOfLines={1}>{t('Join')}</Text>}
    </Pressable>
  );
}

/** The phone strip. `gap` leaves the middle clear for the Map key, which rises into it. */
export function InviteStrip({ gap }: { gap: boolean }) {
  const { invites, nameOf } = useRideInvites();
  const inv = invites[0];
  if (!inv) return null;
  const more = moreInvitesLine(invites.length);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('{kicker}: {name}, {when}. Opens the ride', { kicker: inviteKicker(nameOf(inv.fromId)), name: inv.name, when: inviteWhen(inv, currentLocale()) })}
      onPress={() => open(inv)}
      style={({ pressed }) => [styles.strip, pressed && { opacity: 0.9 }]}>
      <View style={styles.left}>
        <View style={styles.badge}><Icon name="mail" size={16} color="#fff" strokeWidth={2.4} /></View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.kicker} numberOfLines={1}>{inviteKicker(nameOf(inv.fromId))}</Text>
          <Text style={styles.name} numberOfLines={1}>{inv.name}</Text>
          {more ? <Text style={styles.more} numberOfLines={1}>{more}</Text> : null}
        </View>
      </View>
      {gap ? <View style={{ width: 72 }} /> : null}
      <View style={styles.right}>
        <JoinChip inv={inv} from="strip" />
      </View>
    </Pressable>
  );
}

/** The tablet rail's tile, at the bottom of the rail (above Your Ride when both show). */
export function InviteTile() {
  const { invites, nameOf } = useRideInvites();
  const inv = invites[0];
  if (!inv) return null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('{kicker}: {name}, {when}. Opens the ride', { kicker: inviteKicker(nameOf(inv.fromId)), name: inv.name, when: inviteWhen(inv, currentLocale()) })}
      onPress={() => open(inv)}
      style={({ pressed }) => [styles.tile, pressed && { opacity: 0.85 }]}>
      <View style={styles.badge}><Icon name="mail" size={16} color="#fff" strokeWidth={2.4} /></View>
      <Text style={styles.tileTitle} numberOfLines={2}>{t('You’re Invited')}</Text>
      <Text style={styles.tileName} numberOfLines={2}>{inv.name}</Text>
      {invites.length > 1 ? <Text style={styles.tileMore}>{`+${invites.length - 1}`}</Text> : null}
      <JoinChip inv={inv} from="rail" />
    </Pressable>
  );
}

/** Home's card: the next invitation with Join and No Thanks; "+N More Invites" opens the rest. */
export function InvitedCard() {
  const { invites, nameOf } = useRideInvites();
  const [busy, setBusy] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  if (!invites.length) return null;
  const shown = all ? invites : invites.slice(0, 1);
  return (
    <View style={styles.card} accessibilityRole="summary">
      {shown.map((inv, i) => (
        <View key={inv.rideId} style={[{ gap: 10 }, i > 0 && styles.rule]}>
          <Pressable accessibilityRole="button" accessibilityLabel={t('{kicker}: {name}, {when}. Opens the ride', { kicker: inviteKicker(nameOf(inv.fromId)), name: inv.name, when: inviteWhen(inv, currentLocale()) })} onPress={() => open(inv)} style={styles.cardTop}>
            <View style={styles.badgeBig}><Icon name="mail" size={20} color="#fff" strokeWidth={2.4} /></View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.kicker} numberOfLines={1}>{inviteKicker(nameOf(inv.fromId))}</Text>
              <Text style={styles.cardName} numberOfLines={2}>{inv.name}</Text>
              <Text style={[styles.when, inv.live && { color: Colors.accent }]} numberOfLines={1}>{inviteWhen(inv, currentLocale())}</Text>
            </View>
            <Icon name="chevron" color={Colors.textSecondary} />
          </Pressable>
          <View style={{ flexDirection: 'row', gap: Spacing.two }}>
            <View style={{ flex: 1 }}><JoinChip inv={inv} from="home" big /></View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('No thanks to {name}', { name: inv.name })}
              disabled={busy === inv.rideId}
              onPress={async () => {
                setBusy(inv.rideId);
                await decline(inv);
                setBusy(null);
              }}
              style={({ pressed }) => [styles.no, pressed && { opacity: 0.8 }]}>
              {busy === inv.rideId ? <ActivityIndicator color={Colors.text} /> : <Text style={styles.noText}>{t('No Thanks')}</Text>}
            </Pressable>
          </View>
        </View>
      ))}
      {invites.length > shown.length ? (
        <Pressable accessibilityRole="button" onPress={() => setAll(true)} hitSlop={8} style={styles.moreRow}>
          <Text style={styles.moreLink}>{moreInvitesLine(invites.length)}</Text>
          <Icon name="chevron" size={16} color={Colors.sky} strokeWidth={2.4} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = themedStyles(() => ({
  strip: {
    flexDirection: 'row', alignItems: 'center', minHeight: 54, paddingLeft: 14, paddingRight: 10, paddingVertical: 7,
    backgroundColor: Colors.backgroundElement, borderTopWidth: 2, borderTopColor: Colors.sky,
  },
  left: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minWidth: 0 },
  right: { flex: 1, alignItems: 'flex-end' },
  badge: { width: 28, height: 28, borderRadius: 14, backgroundColor: Colors.sky, alignItems: 'center', justifyContent: 'center' },
  badgeBig: { width: 40, height: 40, borderRadius: 20, backgroundColor: Colors.sky, alignItems: 'center', justifyContent: 'center' },
  kicker: { color: Colors.sky, fontFamily: font(800, 'display'), fontSize: 12, lineHeight: 14, letterSpacing: 0.8, textTransform: 'uppercase' },
  name: { color: Colors.text, fontFamily: font(700, 'display'), fontSize: 17, lineHeight: 21 },
  more: { color: Colors.textSecondary, fontFamily: font(700, 'display'), fontSize: 12, lineHeight: 14 },
  chip: {
    minWidth: 76, height: 40, borderRadius: 20, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center',
    backgroundColor: Colors.accent,
  },
  chipBig: { height: 46, borderRadius: Radius.control },
  chipText: { color: '#fff', fontFamily: font(800, 'display'), fontSize: 17, letterSpacing: 0.3 },
  chipTextBig: { fontSize: 19 },
  tile: {
    marginTop: 'auto', marginHorizontal: 8, marginBottom: 4, paddingVertical: 12, paddingHorizontal: 6, borderRadius: 14,
    alignItems: 'center', gap: 6, backgroundColor: Colors.backgroundElement, borderWidth: 2, borderColor: Colors.sky,
  },
  tileTitle: { color: Colors.sky, fontFamily: font(800, 'display'), fontSize: 11, letterSpacing: 0.6, textTransform: 'uppercase', textAlign: 'center' },
  tileName: { color: Colors.text, fontFamily: font(700, 'display'), fontSize: 14, lineHeight: 16, textAlign: 'center' },
  tileMore: { color: Colors.textSecondary, fontFamily: font(700, 'display'), fontSize: 12 },
  card: {
    backgroundColor: Colors.backgroundElement, borderRadius: Radius.card, borderWidth: 2, borderColor: Colors.sky,
    padding: 14, gap: 10,
  },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  cardName: { color: Colors.text, fontFamily: font(800, 'display'), fontSize: 22, lineHeight: 25 },
  moreRow: { flexDirection: 'row', alignItems: 'center', gap: 2, alignSelf: 'flex-start', minHeight: 32 },
  moreLink: { color: Colors.sky, fontFamily: font(700, 'display'), fontSize: 16 },
  when: { color: Colors.textSecondary, fontFamily: font(700, 'display'), fontSize: 15, lineHeight: 18 },
  rule: { borderTopWidth: 1, borderTopColor: Colors.border, paddingTop: 12 },
  no: {
    flex: 1, height: 46, borderRadius: Radius.control, alignItems: 'center', justifyContent: 'center',
    borderWidth: 1.5, borderColor: Colors.border, backgroundColor: Colors.backgroundSelected,
  },
  noText: { color: Colors.text, fontFamily: font(700, 'display'), fontSize: 18 },
}));
