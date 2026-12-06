import { View } from 'react-native';

import { Colors, RideColors, Spacing, themedStyles } from '@/constants/theme';
import { passLeadPrompt } from '@/core/roles';
import { t } from '@/lib/i18n';
import { SheetModal } from './sheet-modal';
import { SheetRoot, SwipeSheet } from './swipe-sheet';
import { ThemedText } from './themed-text';
import { Button } from './ui';

/**
 * Pass the lead (5.0, Chris 2026-12-06): what the leader sees after tapping another rider's dot on
 * the Ride Mode map or the rider line. A sheet with big buttons rather than a small system alert,
 * so it's easy to hit with gloves on a mount, and the confirm means a stray tap while riding
 * can't hand off the lead. A bottom sheet on a phone, a centered card on a tablet.
 */
export function PassLeadSheet({
  rider, toOrganizer, busy, tablet, onConfirm, onClose,
}: {
  /** The rider whose dot was tapped, or null when the sheet is closed. */
  rider: { id: string; name: string } | null;
  /** They organize the ride: the lead goes back to them. */
  toOrganizer: boolean;
  busy: boolean;
  tablet: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const p = rider ? passLeadPrompt(rider.name, toOrganizer) : null;
  return (
    <SheetModal visible={!!rider} animationType="slide" transparent onRequestClose={onClose}>
      <SheetRoot style={[styles.wrap, tablet && styles.wrapTablet]}>
        <SwipeSheet onClose={onClose} enabled={!busy} style={[styles.sheet, tablet && styles.sheetTablet]} accessibilityViewIsModal>
          <View style={styles.titleRow}>
            <View style={styles.dot} />
            <ThemedText type="subtitle" style={styles.title}>{p?.title ?? ''}</ThemedText>
          </View>
          <ThemedText style={styles.body}>{p?.message ?? ''}</ThemedText>
          <Button title={t('Make Leader')} big loading={busy} onPress={onConfirm} />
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
  title: { flex: 1, color: Colors.text },
  body: { color: Colors.textSecondary },
}));
