import { useEffect, useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { TextBox } from '@/components/keyboard';

import { Colors, font, Radius, themedStyles } from '@/constants/theme';
import { inviteCandidates, matchesSearch, ridersInvitedLine, sendInvitesLabel } from '@/core/ride-invites';
import { useFriends } from '@/lib/friends';
import { inviteRidersToRide, rideMates } from '@/lib/groups';
import { t } from '@/lib/i18n';
import { useSession } from '@/lib/session';
import type { RideMate } from '@/core/groups';
import { RiderDot } from './convoy';
import { Icon } from './icon';
import { ThemedText } from './themed-text';
import { Button } from './ui';

const FIRST = 6;

/**
 * Invite Riders You Know (2026-12-06): tick friends and riders you've ridden with, then Send. Each
 * gets a notification and the You're Invited banner in the app, so nobody has to dig for a link
 * or a code. Shown to a ride's organizers in the invite card, beside Invite a Group.
 */
export function RiderInvite({ rideId, onRide }: { rideId: string; onRide: string[] }) {
  const { session } = useSession();
  const friends = useFriends();
  const [mates, setMates] = useState<RideMate[] | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [all, setAll] = useState(false);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<string[]>([]);
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    rideMates().then(setMates, () => setMates([]));
  }, []);

  const list = useMemo(
    () => inviteCandidates(
      friends.list.filter((f) => f.status === 'friends').map((f) => ({ id: f.user_id, name: f.display_name })),
      mates ?? [],
      new Set([...onRide, ...sent]),
      session?.user.id,
    ),
    [friends.list, mates, onRide, sent, session?.user.id],
  );
  if (mates === null && !friends.loaded) return null;

  // A long list (a founder is friends with everyone) gets a search box; typing searches all of it.
  const found = q.trim() ? list.filter((c) => matchesSearch(c.name, q)) : list;
  const shown = all || q.trim() ? found : found.slice(0, FIRST);
  const send = async () => {
    setBusy(true);
    setError(null);
    try {
      const n = await inviteRidersToRide(rideId, picked);
      setSent((s) => [...s, ...picked]);
      setPicked([]);
      setDone(ridersInvitedLine(n));
    } catch (e) {
      setError(e instanceof Error ? e.message : t('Something went wrong.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ gap: 10 }}>
      <ThemedText type="heading" style={{ fontSize: 20 }}>{t('Invite Riders You Know')}</ThemedText>
      {list.length === 0 ? (
        <ThemedText type="small" themeColor="textSecondary">
          {sent.length ? done : t('Your friends and the riders you’ve ridden with show here. Until then, send the link or the code.')}
        </ThemedText>
      ) : (
        <>
          {list.length > FIRST ? (
            <View style={styles.search}>
              <Icon name="search" size={18} color={Colors.textSecondary} />
              <TextBox value={q} onChangeText={setQ} placeholder={t('Search by name')} placeholderTextColor={Colors.textSecondary} style={styles.searchInput} autoCorrect={false} />
            </View>
          ) : null}
          <View style={styles.list}>
            {shown.map((m, i) => {
              const on = picked.includes(m.id);
              return (
                <Pressable
                  key={m.id}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                  accessibilityLabel={`${m.name}, ${m.note}`}
                  onPress={() => setPicked(on ? picked.filter((id) => id !== m.id) : [...picked, m.id])}
                  style={({ pressed }) => [styles.row, i > 0 && styles.rule, pressed && { backgroundColor: Colors.backgroundSelected }]}>
                  <RiderDot userId={m.id} name={m.name} size={36} />
                  <View style={{ flex: 1 }}>
                    <ThemedText style={{ fontWeight: 700 }} numberOfLines={1}>{m.name}</ThemedText>
                    <ThemedText type="small" themeColor="textSecondary">{m.note}</ThemedText>
                  </View>
                  <View style={[styles.box, on && styles.boxOn]}>
                    {on ? <Icon name="check" color="#fff" size={18} strokeWidth={2.8} /> : null}
                  </View>
                </Pressable>
              );
            })}
          </View>
          {list.length > FIRST && !q.trim() ? (
            <Button title={all ? t('Show Less') : t('Show All {n}', { n: list.length })} kind="ghost" style={{ minHeight: 44 }} onPress={() => setAll(!all)} />
          ) : null}
          <Button title={sendInvitesLabel(picked.length)} disabled={!picked.length} loading={busy} onPress={send} />
          {done ? <ThemedText type="small" style={{ color: Colors.text, fontWeight: 600 }}>{done}</ThemedText> : null}
        </>
      )}
      {error ? <ThemedText type="small" style={{ color: Colors.danger, fontWeight: 600 }}>{error}</ThemedText> : null}
    </View>
  );
}

const styles = themedStyles(() => ({
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: Colors.backgroundSelected, borderRadius: Radius.control, paddingHorizontal: 12 },
  searchInput: { flex: 1, color: Colors.text, fontFamily: font(500), fontSize: 16, paddingVertical: 10 },
  list: { backgroundColor: Colors.backgroundSelected, borderRadius: Radius.control, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 8, minHeight: 56 },
  rule: { borderTopWidth: 1, borderTopColor: Colors.border },
  box: { width: 28, height: 28, borderRadius: 14, borderWidth: 2, borderColor: Colors.border, alignItems: 'center', justifyContent: 'center' },
  boxOn: { backgroundColor: Colors.accent, borderColor: Colors.accent },
}));
