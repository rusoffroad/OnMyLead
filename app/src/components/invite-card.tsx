import * as Clipboard from 'expo-clipboard';
import { useState } from 'react';
import { Linking, Platform, Pressable, Share, StyleSheet, View } from 'react-native';

import { Colors, font, Radius, Spacing, themedStyles } from '@/constants/theme';
import { inviteMessage, mailUrl, smsUrl } from '@/core/discovery';
import { rideLink } from '@/core/ride-link';
import { codeTextSize } from '@/core/share-code';
import { track } from '@/lib/analytics';
import { setRideCode } from '@/lib/share-codes';
import type { Ride } from '@/lib/types';
import { GroupInvite } from './group-invite';
import { RiderInvite } from './rider-invite';
import { ShareCodeEditor } from './share-code-editor';
import { QrCode } from './ride-qr';
import { RideQrSheet } from './ride-qr-sheet';
import { ThemedText } from './themed-text';
import { Button, Card } from './ui';

import { t } from '@/lib/i18n';
const WEB_URL = process.env.EXPO_PUBLIC_WEB_URL ?? '';

/**
 * Send a ride to friends: a QR code to scan off your screen (or share as a picture), the phone's
 * share sheet (any app), or straight into a text or an email, with the link and the invite code.
 * Every rider who can see the card can share it, whatever their role. `fresh` is the version
 * shown right after creating. The ride's organizers (`manager`) can also invite riders they know or a
 * whole riding group in the app (they get a notification and the You're Invited banner), and change the invite code to one they type (`onCodeChanged` gets the new code).
 */
export function InviteCard({ ride, fresh, manager, onCodeChanged, bare, onRide }: {
  ride: Ride;
  fresh?: boolean;
  manager?: boolean;
  onCodeChanged?: (code: string) => void;
  /** Inside the Invite Riders sheet: no card or heading of its own. */
  bare?: boolean;
  /** Riders already on the ride or invited, left out of Invite Riders You Know. */
  onRide?: string[];
}) {
  const [copied, setCopied] = useState(false);
  const [showQr, setShowQr] = useState(false);
  const canChange = !!manager && !!onCodeChanged && (ride.status === 'scheduled' || ride.status === 'live');
  const link = rideLink(ride.invite_code, WEB_URL);
  const message = inviteMessage(ride, link);
  const isPrivate = ride.visibility === 'private';

  const send = async (how: 'sheet' | 'text' | 'email') => {
    track('invite_shared', { platform: Platform.OS, how, visibility: ride.visibility });
    if (how === 'sheet') return Share.share({ message });
    const url = how === 'text' ? smsUrl(message, Platform.OS) : mailUrl(t('Join "{name}" on OnMyLead', { name: ride.name }), message);
    try {
      await Linking.openURL(url);
    } catch {
      await Share.share({ message });
    }
  };

  const body = (
    <>
      {/* One obvious action first: the phone's share sheet sends the link and the code together. */}
      <Button title={t('Share Invite')} big onPress={() => send('sheet')} />
      <View style={{ flexDirection: 'row', gap: Spacing.two }}>
        <Button title={t('Text')} kind="secondary" style={{ flex: 1 }} onPress={() => send('text')} />
        <Button title={t('Email')} kind="secondary" style={{ flex: 1 }} onPress={() => send('email')} />
        <Button
          title={copied ? t('Copied') : t('Copy Link')}
          kind="secondary"
          style={{ flex: 1 }}
          onPress={async () => {
            await Clipboard.setStringAsync(link);
            setCopied(true);
            track('invite_copied', { platform: Platform.OS });
          }}
        />
      </View>
      {/* Standing next to them: scan the QR code, or type the code under Join a Ride. */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.three }}>
        <Pressable
          onPress={() => setShowQr(true)}
          accessibilityRole="button"
          accessibilityLabel={t('Show the ride\'s QR code full screen')}
          style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}>
          <QrCode value={link} size={116} />
        </Pressable>
        <View style={{ flex: 1, gap: Spacing.one }}>
          <View style={{ borderRadius: Radius.control, borderWidth: 1.5, borderStyle: 'dashed', borderColor: Colors.border, paddingVertical: 8, alignItems: 'center' }}>
            <ThemedText type="small" themeColor="textSecondary">{t('Invite Code')}</ThemedText>
            <ThemedText selectable numberOfLines={1} style={{ ...codeTextSize(ride.invite_code, 28), fontFamily: font(800, 'display') }}>{ride.invite_code}</ThemedText>
          </View>
          <Button title={t('Show QR Code')} kind="secondary" style={{ minHeight: 44 }} onPress={() => { setShowQr(true); track('invite_qr_shown', { platform: Platform.OS }); }} />
        </View>
      </View>
      <ThemedText type="small" themeColor="textSecondary">{t('They scan the QR code with their camera, or open OnMyLead, tap Join a Ride and type the code.')}</ThemedText>
      {canChange ? (
        <ShareCodeEditor
          kind="ride"
          id={ride.id}
          current={ride.invite_code}
          note={t('The old link, QR code and code stop working. Riders already on the ride stay on it.{v}', { v: isPrivate ? ' Anyone with the code can join, so pick one that’s hard to guess.' : '' })}
          save={(c) => setRideCode(ride.id, c)}
          onSaved={(c) => onCodeChanged?.(c)}
        />
      ) : null}
      <RideQrSheet
        visible={showQr}
        onClose={() => setShowQr(false)}
        rideName={ride.name}
        inviteCode={ride.invite_code}
        link={link}
        message={message}
      />
      {/* In the app: riders you know get a notification and the You're Invited banner (2026-12-06). */}
      {manager && (ride.status === 'scheduled' || ride.status === 'live') ? (
        <View style={styles.inApp}>
          <RiderInvite rideId={ride.id} onRide={onRide ?? []} />
          <GroupInvite rideId={ride.id} />
        </View>
      ) : null}
    </>
  );

  if (bare) return <View style={{ gap: Spacing.three }}>{body}</View>;
  return (
    <Card style={fresh ? { borderWidth: 2, borderColor: Colors.accent } : undefined}>
      <ThemedText type={fresh ? 'subtitle' : 'heading'}>
        {fresh ? (isPrivate ? t('Your Private Ride Is Ready') : t('Your Ride Is Live in Search')) : t('Invite Riders')}
      </ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {isPrivate
          ? t('Only people you invite can find it. Share the invite, or pick riders you know below.')
          : t('Anyone can find it near them or in your state. Send it to friends too.')}
      </ThemedText>
      {body}
    </Card>
  );
}

const styles = themedStyles(() => ({
  inApp: { gap: Spacing.three, paddingTop: Spacing.three, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: Colors.border },
}));
