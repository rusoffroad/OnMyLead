import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useState, type ComponentProps } from 'react';
import { LayoutAnimation, Platform, Pressable, View } from 'react-native';

import { Icon } from '@/components/icon';
import { ReportSheet } from '@/components/report-sheet';
import { RiderPhoto } from '@/components/rider-photo';
import { SocialPhoto, SocialTag } from '@/components/social-tag';
import { ThemedText } from '@/components/themed-text';
import { Card, ErrorText } from '@/components/ui';
import { Colors, Radius, RideColors, Spacing, themedStyles } from '@/constants/theme';
import { rideActionError } from '@/core/errors';
import { rideLeaderIds } from '@/core/chat';
import { canRemoveRider, friendlyRoleError, handOffPrompt, removePrompt, ROLE_LABEL, rosterActions, tailGunnerId } from '@/core/roles';
import { handOffRide, removeRider, setMemberRole, setTailGunner } from '@/lib/api';
import { confirmAndBlock, unblockRider, useBlocks } from '@/lib/blocks';
import { confirmAsync } from '@/lib/confirm';
import { relationTo, requestResultLine } from '@/core/friends';
import { removeFriend, respondFriendRequest, sendFriendRequest, useFriends } from '@/lib/friends';
import { badgeTitle } from '@/core/badges';
import { useRiderBadges } from '@/lib/badges';
import { BadgePatch } from './badge-patch';
import { useSocialProfiles } from '@/lib/social-profile';
import type { Ride, RideMember } from '@/lib/types';

import { t } from '@/lib/i18n';
import { FounderTag } from './founder-tag';
const ROLE_COLOR: Record<RideMember['role'], string> = {
  get organizer() { return Colors.accent; },
  get co_organizer() { return Colors.accent; },
  get leader() { return RideColors.leader; },
  get sweep() { return RideColors.sweep; },
  get rider() { return RideColors.rider; },
};

/**
 * Who's going, in riding order: the leader up front, the tail gunner at the rear. The leader taps
 * a rider to hand them the ride, make them leader, put them at the back, or take them off the ride
 * (someone who went home without tapping Leave Ride). Anyone can report or block a rider.
 */
export function RideRoster({
  ride, members, me, waitlisted, onChanged,
}: {
  ride: Pick<Ride, 'id' | 'organizer_id' | 'status'>;
  members: RideMember[];
  me: string | undefined;
  waitlisted: number;
  onChanged: () => Promise<void> | void;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reporting, setReporting] = useState<ComponentProps<typeof ReportSheet>['target']>(null);
  const blocks = useBlocks();
  const friends = useFriends();
  const [friendNote, setFriendNote] = useState<string | null>(null);
  const joined = members.filter((m) => m.status === 'joined');
  const nameOf = (id: string) => members.find((m) => m.user_id === id)?.profiles?.display_name || 'Rider';
  const leaderIds = rideLeaderIds(members, ride.organizer_id);
  const tailId = tailGunnerId(members);
  const rideOver = ride.status === 'ended' || ride.status === 'cancelled';

  // Leader first, tail gunner last, everyone else in between.
  const rank = (m: RideMember) => (leaderIds.includes(m.user_id) ? 0 : m.user_id === tailId ? 2 : 1);
  const ordered = [...joined].sort((a, b) => rank(a) - rank(b));
  // The Apple, Google or Facebook accounts riders chose to show the people they ride with.
  const social = useSocialProfiles(joined.map((m) => m.user_id));
  // Each rider's top badge, small beside their name.
  const badges = useRiderBadges(joined.map((m) => m.user_id));

  // Add Friend from a rider's row: riders on the same ride can always ask each other.
  async function friendPress(m: RideMember) {
    const name = nameOf(m.user_id);
    const rel = relationTo(friends.list, m.user_id, me);
    if (rel === 'friends' && !(await confirmAsync(t('Remove {name}?', { name }), t('You’ll stop being friends. They aren’t told.'), t('Remove')))) return;
    setBusy(`friend-${m.user_id}`);
    setError(null);
    setFriendNote(null);
    try {
      if (rel === 'none') setFriendNote(requestResultLine(await sendFriendRequest(m.user_id), name));
      else if (rel === 'received') {
        await respondFriendRequest(m.user_id, true);
        setFriendNote(t('You and {name} are friends now.', { name }));
      } else await removeFriend(m.user_id);
    } catch (e) {
      setError(e instanceof Error ? rideActionError(e.message) : t('Something went wrong.'));
    } finally {
      setBusy(null);
    }
  }

  function toggle(id: string) {
    if (Platform.OS !== 'web') LayoutAnimation.configureNext(LayoutAnimation.create(180, 'easeInEaseOut', 'opacity'));
    setOpen((o) => (o === id ? null : id));
    setError(null);
    setFriendNote(null);
  }

  async function run(key: string, fn: () => Promise<unknown>) {
    setBusy(key);
    setError(null);
    try {
      await fn();
      if (Platform.OS !== 'web') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setOpen(null);
      await onChanged();
    } catch (e) {
      setError(friendlyRoleError(e instanceof Error ? e.message : t('Something went wrong.')));
    } finally {
      setBusy(null);
    }
  }

  async function toggleBlock(m: RideMember) {
    if (blocks.ids.has(m.user_id)) {
      run(`block-${m.user_id}`, () => unblockRider(m.user_id));
    } else if (await confirmAndBlock(m.user_id, nameOf(m.user_id))) {
      setOpen(null);
    }
  }

  async function handOff(m: RideMember, kind: 'ride' | 'lead') {
    const p = handOffPrompt(kind, nameOf(m.user_id));
    if (await confirmAsync(p.title, p.message, p.confirm)) run(`handoff-${m.user_id}`, () => handOffRide(ride.id, m.user_id));
  }

  async function remove(m: RideMember) {
    const p = removePrompt(nameOf(m.user_id));
    if (await confirmAsync(p.title, p.message, p.confirm)) run(`remove-${m.user_id}`, () => removeRider(ride.id, m.user_id));
  }

  return (
    <Card>
      <ThemedText type="heading">{t('Going ({length})', { length: joined.length })}</ThemedText>
      <RideLine leader={leaderIds.length ? leaderIds.map(nameOf).join(', ') : null} tail={tailId ? nameOf(tailId) : null} middle={Math.max(0, joined.length - leaderIds.length - (tailId ? 1 : 0))} />

      <View>
        {ordered.map((m, i) => {
          const actions = rosterActions(members, ride.organizer_id, me, m.user_id, rideOver);
          const removable = canRemoveRider(members, ride.organizer_id, me, m.user_id, rideOver);
          // Every other rider can be reported; organizers also get the role actions.
          const can = !!actions.handOff || actions.leader || actions.tailGunner || removable || (!!me && m.user_id !== me);
          const isOpen = open === m.user_id && can;
          const leads = leaderIds.includes(m.user_id);
          const roleLine = [
            leads && m.role !== 'leader' ? t('{v} and leader', { v: ROLE_LABEL[m.role] }) : m.role !== 'rider' ? ROLE_LABEL[m.role] : null,
            m.checked_in_at ? t('Here') : null,
          ].filter(Boolean).join(', ');
          return (
            <View key={m.user_id} style={[i > 0 && styles.divider]}>
              <Pressable
                disabled={!can}
                onPress={() => toggle(m.user_id)}
                accessibilityRole={can ? 'button' : undefined}
                accessibilityState={can ? { expanded: isOpen } : undefined}
                accessibilityHint={can ? t('Shows what you can do for this rider') : undefined}
                style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}>
                <RiderPhoto
                  userId={m.user_id}
                  name={nameOf(m.user_id)}
                  size={36}
                  fallback={
                    <SocialPhoto
                      profile={social.get(m.user_id)}
                      size={36}
                      fallback={<Avatar name={nameOf(m.user_id)} color={leads ? RideColors.leader : ROLE_COLOR[m.role]} />}
                    />
                  }
                />
                <View style={{ flex: 1, gap: 2 }}>
                  <View style={styles.nameRow}>
                    <ThemedText style={{ fontWeight: 600, flexShrink: 1 }} numberOfLines={1}>{nameOf(m.user_id)}{m.user_id === me ? ' (you)' : ''}</ThemedText>
                    {badges.get(m.user_id) ? (
                      <View accessible accessibilityLabel={badgeTitle(badges.get(m.user_id)!)}>
                        <BadgePatch badge={badges.get(m.user_id)!.badge} level={badges.get(m.user_id)!.level} size={18} />
                      </View>
                    ) : null}
                    <FounderTag userId={m.user_id} />
                  </View>
                  {roleLine ? <ThemedText type="small" themeColor="textSecondary">{roleLine}</ThemedText> : null}
                  {social.get(m.user_id) ? <SocialTag profile={social.get(m.user_id)!} /> : null}
                </View>
                {can ? (
                  <View style={{ transform: [{ rotate: isOpen ? '90deg' : '0deg' }] }}>
                    <Icon name="chevron" size={20} color={Colors.textSecondary} />
                  </View>
                ) : null}
              </Pressable>

              {isOpen ? (
                <View style={styles.actions}>
                  {actions.handOff ? (
                    <Action
                      color={RideColors.leader}
                      title={actions.handOff === 'ride' ? t('Give Them the Ride') : t('Hand Them the Lead')}
                      caption={actions.handOff === 'ride' ? t('They organize and lead. You ride along.') : t('They lead from here. You ride along.')}
                      busy={busy === `handoff-${m.user_id}`}
                      onPress={() => handOff(m, actions.handOff!)}
                    />
                  ) : null}
                  {actions.leader ? (
                    <Action
                      color={RideColors.leader}
                      on={m.role === 'leader'}
                      title={m.role === 'leader' ? t('Remove as Leader') : t('Make Leader')}
                      caption={m.role === 'leader' ? t('You lead again.') : t('They ride up front. You keep organizing.')}
                      busy={busy === `leader-${m.user_id}`}
                      onPress={() => run(`leader-${m.user_id}`, () => setMemberRole(ride.id, m.user_id, m.role === 'leader' ? 'rider' : 'leader'))}
                    />
                  ) : null}
                  {actions.tailGunner ? (
                    <Action
                      color={RideColors.sweep}
                      on={m.role === 'sweep'}
                      title={m.role === 'sweep' ? t('Remove as Tail Gunner') : t('Make Tail Gunner')}
                      caption={m.role === 'sweep' ? t('Nobody rides at the rear.') : tailId ? t('Rides at the rear instead of {v}.', { v: nameOf(tailId) }) : t('Rides at the rear so nobody gets left behind.')}
                      busy={busy === `tail-${m.user_id}`}
                      onPress={() => run(`tail-${m.user_id}`, () => setTailGunner(ride.id, m.role === 'sweep' ? null : m.user_id))}
                    />
                  ) : null}
                  {removable ? (
                    <Action
                      color={RideColors.red}
                      title={t('Remove From Ride')}
                      caption={t('Takes them off the ride and the map. They can join again.')}
                      busy={busy === `remove-${m.user_id}`}
                      onPress={() => remove(m)}
                    />
                  ) : null}
                  {me && m.user_id !== me && friends.loaded && !friends.off && !blocks.ids.has(m.user_id) ? (() => {
                    const rel = relationTo(friends.list, m.user_id, me);
                    return (
                      <>
                        <Action
                          color={RideColors.green}
                          on={rel === 'friends'}
                          title={{ none: 'Add Friend', sent: 'Cancel Friend Request', received: 'Accept Friend Request', friends: 'Remove Friend', self: '' }[rel]}
                          caption={
                            rel === 'friends' ? t('You see each other in Out Riding and can message any time.')
                            : rel === 'sent' ? t('Waiting for them to accept.')
                            : rel === 'received' ? t('They asked to be your friend.')
                            : t('See each other in Out Riding and message any time.')
                          }
                          busy={busy === `friend-${m.user_id}`}
                          onPress={() => friendPress(m)}
                        />
                        <Action
                          color={Colors.sky}
                          title={t('Message')}
                          caption={t('Only the two of you see it.')}
                          onPress={() => router.push(`/messages/${m.user_id}`)}
                        />
                      </>
                    );
                  })() : null}
                  {friendNote && open === m.user_id ? <ThemedText type="small" themeColor="textSecondary">{friendNote}</ThemedText> : null}
                  {me && m.user_id !== me ? (
                    <Action
                      color={Colors.textSecondary}
                      title={t('Report Rider')}
                      caption={t('Tell the OnMyLead team about a problem. They aren’t told it was you.')}
                      onPress={() => setReporting({ kind: 'rider', userId: m.user_id, rideId: ride.id, name: nameOf(m.user_id), source: 'roster' })}
                    />
                  ) : null}
                  {me && m.user_id !== me && !blocks.off ? (
                    <Action
                      color={Colors.textSecondary}
                      on={blocks.ids.has(m.user_id)}
                      title={blocks.ids.has(m.user_id) ? t('Unblock Rider') : t('Block Rider')}
                      caption={blocks.ids.has(m.user_id) ? t('You don’t see their chat messages. Unblock to see them again.') : t('Hide their chat messages from you. They aren’t told.')}
                      busy={busy === `block-${m.user_id}`}
                      onPress={() => toggleBlock(m)}
                    />
                  ) : null}
                </View>
              ) : null}
            </View>
          );
        })}
      </View>

      <ErrorText error={error} />
      <ReportSheet target={reporting} onClose={() => setReporting(null)} />
      {waitlisted ? <ThemedText type="small" themeColor="textSecondary">{t('{waitlisted} on the waitlist', { waitlisted })}</ThemedText> : null}
    </Card>
  );
}

/** The group as a line of machines: leader at the front, tail gunner at the rear. */
function RideLine({ leader, tail, middle }: { leader: string | null; tail: string | null; middle: number }) {
  const dots = Math.min(middle, 7);
  return (
    <View
      accessible
      accessibilityLabel={t('Leader {v}. Tail gunner {v2}.', { v: leader ?? 'not set', v2: tail ?? 'not picked yet' })}
      style={styles.line}>
      <View style={styles.lineTrack}>
        <View style={[styles.endDot, { backgroundColor: RideColors.leader }]} />
        <View style={styles.rule} />
        {Array.from({ length: dots }, (_, i) => (
          <View key={i} style={styles.lineGroup}>
            <View style={[styles.midDot]} />
            <View style={styles.rule} />
          </View>
        ))}
        <View style={[styles.endDot, tail ? { backgroundColor: RideColors.sweep } : styles.emptyDot]} />
      </View>
      <View style={styles.lineLabels}>
        <View style={{ flex: 1 }}>
          <ThemedText type="small" themeColor="textSecondary">{t('Leader')}</ThemedText>
          <ThemedText numberOfLines={1} style={[styles.lineName, { color: RideColors.leader }]}>{leader ?? 'Not set'}</ThemedText>
        </View>
        <View style={{ flex: 1, alignItems: 'flex-end' }}>
          <ThemedText type="small" themeColor="textSecondary">{t('Tail Gunner')}</ThemedText>
          <ThemedText numberOfLines={1} style={[styles.lineName, { color: tail ? RideColors.sweep : Colors.textSecondary }]}>{tail ?? 'Not picked yet'}</ThemedText>
        </View>
      </View>
    </View>
  );
}

function Action({ title, caption, color, on, busy, onPress }: { title: string; caption: string; color: string; on?: boolean; busy?: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint={caption}
      disabled={busy}
      onPress={onPress}
      style={({ pressed }) => [styles.action, { borderLeftColor: color, opacity: busy ? 0.5 : pressed ? 0.75 : 1 }]}>
      <View style={{ flex: 1, gap: 1 }}>
        <ThemedText style={{ fontWeight: 700, color: on ? Colors.text : color }}>{busy ? t('Saving…') : title}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">{caption}</ThemedText>
      </View>
    </Pressable>
  );
}

function Avatar({ name, color }: { name: string; color: string }) {
  return (
    <View style={[styles.avatar, { backgroundColor: color }]}>
      <ThemedText style={{ color: '#fff', fontWeight: 700 }}>{name.trim().charAt(0).toUpperCase()}</ThemedText>
    </View>
  );
}

const styles = themedStyles(() => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, minHeight: 56, paddingVertical: Spacing.two },
  divider: { borderTopWidth: 1, borderTopColor: Colors.backgroundSelected },
  avatar: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  actions: { gap: Spacing.two, paddingBottom: Spacing.three, paddingLeft: 36 + Spacing.three },
  action: {
    flexDirection: 'row', alignItems: 'center', minHeight: 56, paddingVertical: 10, paddingHorizontal: Spacing.three,
    backgroundColor: Colors.backgroundSelected, borderRadius: Radius.control, borderLeftWidth: 4,
  },
  line: { gap: Spacing.two, paddingVertical: Spacing.one },
  lineTrack: { flexDirection: 'row', alignItems: 'center', height: 18 },
  lineGroup: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  rule: { flex: 1, height: 2, backgroundColor: Colors.border },
  endDot: { width: 16, height: 16, borderRadius: 8 },
  emptyDot: { borderWidth: 2, borderColor: Colors.border, borderStyle: 'dashed' },
  midDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: RideColors.rider },
  lineLabels: { flexDirection: 'row', gap: Spacing.three },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  lineName: { fontWeight: 700, fontSize: 17 },
}));
