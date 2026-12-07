import { View } from 'react-native';

import { Colors, RideColors, Spacing, themedStyles } from '@/constants/theme';
import { passLeadPrompt } from '@/core/roles';
import { t } from '@/lib/i18n';
import { SheetModal } from './sheet-modal';
import { SheetRoot, SwipeSheet } from './swipe-sheet';
import { ThemedText } from './themed-text';
import { Button } from './ui';

/**
 * What a tap on another rider's dot (the Group Ride map or the rider line) opens.
 *
 * - Pass the lead (5.0, Chris 2026-12-06): for whoever leads, or an organizer, the sheet asks
 *   "Make Cameron the Leader?" with big buttons rather than a small system alert, so it's easy to
 *   hit with gloves on a mount, and the confirm means a stray tap can't hand off the lead.
 * - Navigate to a Rider (5.0, Chris 2026-12-07): for every rider, a button that draws the way to
 *   that rider along the trails (hooks/use-rider-route). For a leader it sits under Make Leader.
 *
 * A bottom sheet on a phone, a centered card on a tablet.
 */
export function PassLeadSheet({
  rider, canLead, toOrganizer, busy, tablet, onConfirm, onNavigate, navigateFree, onClose,
}: {
  /** The rider whose dot was tapped, or null when the sheet is closed. `detail`: "Live · 12 mph". */
  rider: { id: string; name: string; detail?: string } | null;
  /** This rider may hand them the lead (core/roles canPassLead). */
  canLead: boolean;
  /** They organize the ride: the lead goes back to them. */
  toOrganizer: boolean;
  busy: boolean;
  tablet: boolean;
  onConfirm: () => void;
  /** Draw the way to them; missing for your own dot or a rider with no spot to go to. */
  onNavigate?: () => void;
  /** Free here (they asked for help): no Pro tag. */
  navigateFree?: boolean;
  onClose: () => void;
}) {
  const p = rider && canLead ? passLeadPrompt(rider.name, toOrganizer) : null;
  const navTitle = rider ? t('Navigate to {name}', { name: rider.name }) : '';
  return (
    <SheetModal visible={!!rider} animationType="slide" transparent onRequestClose={onClose}>
      <SheetRoot style={[styles.wrap, tablet && styles.wrapTablet]}>
        <SwipeSheet onClose={onClose} enabled={!busy} style={[styles.sheet, tablet && styles.sheetTablet]} accessibilityViewIsModal>
          <View style={styles.titleRow}>
            <View style={[styles.dot, !p && styles.dotRider]} />
            <ThemedText type="subtitle" style={styles.title}>{p?.title ?? rider?.name ?? ''}</ThemedText>
          </View>
          {p ? <ThemedText style={styles.body}>{p.message}</ThemedText> : rider?.detail ? <ThemedText style={styles.body}>{rider.detail}</ThemedText> : null}
          {p ? <Button title={t('Make Leader')} big loading={busy} onPress={onConfirm} /> : null}
          {onNavigate ? (
            <Button title={navTitle} big={!p} kind={p ? 'secondary' : 'primary'} disabled={busy} pro={navigateFree ? undefined : 'directions'} onPress={onNavigate} />
          ) : null}
          <Button title={t('Cancel')} kind="secondary" disabled={busy} onPress={onClose} />
        </SwipeSheet>
      </SheetRoot>
    </SheetModal>
  );
}

const styles = themedStyles(() => ({
  wrap: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.5)' },
  wrapTablet: { justifyContent: 'center', alignItems: 'center', padding: Spacing.four },
  sheet: { flexShrink: 1, backgroundColor: Colors.backgroundElement, padding: Spacing.four, gap: 12, borderTopLeftRadius: 28, borderTopRightRadius: 28 },
  sheetTablet: { width: '100%', maxWidth: 520, borderRadius: 28 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  // The leader's blue, so the sheet says what the rider's dot is about to become.
  dot: { width: 22, height: 22, borderRadius: 11, backgroundColor: RideColors.leader, borderWidth: 2, borderColor: '#fff' },
  // Just looking at a rider: their own dot colour.
  dotRider: { backgroundColor: Colors.background },
  title: { flex: 1, color: Colors.text },
  body: { color: Colors.textSecondary },
}));
