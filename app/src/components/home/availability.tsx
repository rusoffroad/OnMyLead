import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, Switch, Text, View } from 'react-native';

import { BottomSheet } from '@/components/bottom-sheet';
import { DateCalendar } from '@/components/date-calendar';
import { Icon } from '@/components/icon';
import { RiderPhoto } from '@/components/rider-photo';
import { TimePicker } from '@/components/time-picker';
import { Button, Choice, ErrorText } from '@/components/ui';
import { Colors, font, themedStyles, TileSurface } from '@/constants/theme';
import {
  DEFAULT_UNTIL, isAvailable, rowCounts, MAX_DAYS_AHEAD, myStatusLine, pickedProblem, UNTIL_CHOICES, untilFor,
  untilLabel, type AvailableRider, type MyAvailability, type UntilChoice,
} from '@/core/availability';
import { addDays, startOfDay } from '@/core/calendar';
import type { FeedItem } from '@/core/feed';
import { clockText, parseTime } from '@/core/time';
import { availabilityOf, availableRiders, clearAvailability, myAvailability, setAvailability } from '@/lib/availability';
import { t } from '@/lib/i18n';
import { Home, Initial, faceColor } from './parts';

/** Green for "available": the same mint Out Riding uses for "out now". */
const ON = Home.mint;

/**
 * Riding Availability on Home (5.0, Chris 2026-12-07): one slim row under Solo Ride and Create. It
 * says whether I'm Available to Ride (and until when), how many friends are out riding now and how
 * many are available; a tap opens the sheet to switch it on until a time, or Always On, and to see
 * who's out and who's available. Out Riding Now used to be its own Home section; Chris folded it in
 * here (2026-12-07). Status only, never a location. Free on every plan.
 */
export function AvailabilityRow({ userId, out }: { userId: string; out: FeedItem[] }) {
  const [mine, setMine] = useState<MyAvailability | null>(null);
  const [friends, setFriends] = useState<AvailableRider[]>([]);
  const [open, setOpen] = useState(false);

  const load = useCallback(() => {
    myAvailability(userId).then(setMine).catch(() => {});
    availableRiders().then(setFriends).catch(() => {});
  }, [userId]);
  useFocusEffect(load);

  const on = isAvailable(mine);
  const counts = rowCounts(friends.length, out.length);
  const count = counts.map((c) => c.text).join(', ');
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${on ? t('Available to Ride') : t('Riding Status')}. ${myStatusLine(mine)}${count ? `. ${count}` : ''}`}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [styles.row, on && styles.rowOn, pressed && { opacity: 0.88 }]}>
        <View style={[styles.dot, { backgroundColor: on ? ON : 'transparent', borderColor: on ? ON : Colors.textSecondary }]} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.title} numberOfLines={1}>{on ? t('Available to Ride') : t('Riding Status')}</Text>
          <Text style={styles.line} numberOfLines={2}>{myStatusLine(mine)}</Text>
        </View>
        {counts.length ? (
          <View style={{ gap: 4, alignItems: 'flex-end', flexShrink: 1 }}>
            {counts.map((c) => (
              <View key={c.tone} style={[styles.count, c.tone === 'out' && styles.countOut]}>
                {c.tone === 'out' ? <View style={styles.liveDot} /> : null}
                <Text style={styles.countText} numberOfLines={1}>{c.text}</Text>
              </View>
            ))}
          </View>
        ) : null}
        <Icon name="chevron" size={18} color={Colors.textSecondary} />
      </Pressable>
      <AvailabilitySheet
        visible={open}
        mine={mine}
        friends={friends}
        out={out}
        onClose={() => setOpen(false)}
        onSaved={(m) => {
          setMine(m);
          setOpen(false);
        }}
      />
    </>
  );
}

/** Set Available to Ride: on or off, until when, and who's out riding now or available. */
export function AvailabilitySheet({
  visible, mine, friends, out, onClose, onSaved,
}: {
  visible: boolean;
  mine: MyAvailability | null;
  friends: AvailableRider[];
  out: FeedItem[];
  onClose: () => void;
  onSaved: (m: MyAvailability | null) => void;
}) {
  const [on, setOn] = useState(true);
  const [choice, setChoice] = useState<UntilChoice>(DEFAULT_UNTIL);
  const [day, setDay] = useState<Date | null>(null);
  const [time, setTime] = useState('6:00 pm');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Each time it opens, start from what's saved: Always On, or the saved day and time.
  const [openedWith, setOpenedWith] = useState<MyAvailability | null | undefined>(undefined);
  if (visible && openedWith !== mine) {
    setOpenedWith(mine);
    setError(null);
    setOn(true);
    if (isAvailable(mine) && mine!.until == null) setChoice('always');
    else if (isAvailable(mine) && mine!.until) {
      const end = new Date(mine!.until);
      // A saved Tonight, Tomorrow or Weekend opens on that chip, anything else on the calendar.
      const preset = (['tonight', 'tomorrow', 'weekend'] as const).find((c) => untilFor(c, new Date())?.getTime() === end.getTime());
      setChoice(preset ?? 'pick');
      setDay(startOfDay(end));
      setTime(clockText(end));
    } else {
      setChoice(DEFAULT_UNTIL);
      setDay(null);
    }
  } else if (!visible && openedWith !== undefined) setOpenedWith(undefined);

  const live = isAvailable(mine);
  const today = startOfDay(new Date());
  const picked = (() => {
    const mins = parseTime(time);
    if (!day || mins == null) return null;
    return new Date(day.getFullYear(), day.getMonth(), day.getDate(), Math.floor(mins / 60), mins % 60);
  })();

  async function save() {
    setError(null);
    const now = new Date();
    if (!on) {
      setBusy(true);
      try {
        await clearAvailability();
        onSaved(null);
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      } finally {
        setBusy(false);
      }
      return;
    }
    if (choice === 'pick') {
      const problem = pickedProblem(picked, now);
      if (problem) return setError(problem);
    }
    setBusy(true);
    try {
      onSaved(await setAvailability(untilFor(choice, now, picked)));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title={t('Riding Status')}
      footer={<Button title={on ? t('Save') : live ? t('Turn Off') : t('Done')} loading={busy} onPress={on || live ? save : onClose} />}>
      <View style={styles.switchRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.switchTitle}>{t('Available to Ride')}</Text>
          <Text style={styles.note}>{t('Friends and riders you know see that you’re free to ride. Never where you are.')}</Text>
        </View>
        <Switch
          value={on}
          onValueChange={setOn}
          accessibilityLabel={t('Available to Ride')}
          trackColor={{ true: ON, false: Colors.backgroundSelected }}
        />
      </View>
      {live ? <Text style={styles.now}>{t('Now: {v}', { v: untilLabel(mine!.until) })}</Text> : null}
      {on ? (
        <>
          <Choice label={t('How Long')} options={UNTIL_CHOICES.map((c) => ({ value: c.value, label: c.title }))} value={choice} onChange={setChoice} />
          {choice === 'pick' ? (
            <View style={{ gap: 12 }}>
              <DateCalendar value={day} onChange={setDay} range={{ first: today, last: addDays(today, MAX_DAYS_AHEAD) }} />
              <TimePicker label={t('Time')} value={time} onChange={setTime} suggest={18 * 60} />
            </View>
          ) : choice === 'always' ? (
            <Text style={styles.note}>{t('Stays on until you turn it off.')}</Text>
          ) : (
            <Text style={styles.note}>{t('Turns off by itself: {v}.', { v: untilLabel(untilFor(choice, new Date())?.toISOString() ?? null) })}</Text>
          )}
        </>
      ) : null}
      <ErrorText error={error} />
      {/* Out Riding Now (folded in from Home, Chris 2026-12-07): friends out riding, with the spot they named. */}
      <View style={{ gap: 10 }}>
        <View style={styles.sectionRow}>
          <Text style={styles.section} accessibilityRole="header">{t('Out Riding Now')}</Text>
          <Pressable
            accessibilityRole="link"
            accessibilityLabel={t('Open Out Riding')}
            hitSlop={8}
            onPress={() => {
              onClose();
              router.push('/out-riding');
            }}>
            <Text style={styles.link}>{t('See All')}</Text>
          </Pressable>
        </View>
        {out.length ? (
          out.map((f) => (
            <Pressable
              key={f.actorId}
              accessibilityRole="button"
              accessibilityLabel={`${f.actorName}, ${f.title ? t('out riding at {spot}', { spot: f.title }) : t('Riding now')}`}
              onPress={() => {
                onClose();
                router.push('/out-riding');
              }}
              style={({ pressed }) => [styles.friend, pressed && { opacity: 0.88 }]}>
              <View>
                <RiderPhoto userId={f.actorId} size={40} zoom={false} fallback={<Initial name={f.actorName} size={40} color={faceColor(f.actorId)} />} />
                <View style={styles.photoDot} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.title} numberOfLines={1}>{f.actorName}</Text>
                <Text style={styles.line} numberOfLines={1}>{f.title ?? t('Riding now')}</Text>
              </View>
              <Icon name="chevron" size={18} color={Colors.textSecondary} />
            </Pressable>
          ))
        ) : (
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              onClose();
              router.push('/out-riding');
            }}
            style={({ pressed }) => [styles.friend, pressed && { opacity: 0.88 }]}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.title}>{t('Nobody’s Out Right Now')}</Text>
              <Text style={styles.line} numberOfLines={2}>{t('Heading out? Let your friends know you’re riding.')}</Text>
            </View>
            <Icon name="chevron" size={18} color={Colors.textSecondary} />
          </Pressable>
        )}
      </View>
      <View style={{ gap: 10 }}>
        <Text style={styles.section} accessibilityRole="header">{t('Friends Available')}</Text>
        {friends.length ? (
          friends.map((f) => (
            <Pressable
              key={f.userId}
              accessibilityRole="button"
              accessibilityLabel={`${f.name}, ${untilLabel(f.until)}`}
              onPress={() => {
                onClose();
                router.push(`/social/rider/${f.userId}` as never);
              }}
              style={({ pressed }) => [styles.friend, pressed && { opacity: 0.88 }]}>
              <RiderPhoto userId={f.userId} size={40} zoom={false} fallback={<Initial name={f.name} size={40} color={faceColor(f.userId)} />} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.title} numberOfLines={1}>{f.name}</Text>
                <Text style={styles.line} numberOfLines={1}>{untilLabel(f.until)}</Text>
              </View>
              <Icon name="chevron" size={18} color={Colors.textSecondary} />
            </Pressable>
          ))
        ) : (
          <Text style={styles.note}>{t('No friends are available right now.')}</Text>
        )}
      </View>
    </BottomSheet>
  );
}

/** "Available to Ride · Through Sun" on a rider's profile, for riders who can see it. */
export function AvailableTag({ userId }: { userId: string }) {
  const [until, setUntil] = useState<{ until: string | null } | null>(null);
  useEffect(() => {
    let live = true;
    availabilityOf(userId).then((v) => live && setUntil(v)).catch(() => {});
    return () => {
      live = false;
    };
  }, [userId]);
  if (!until) return null;
  return (
    <View style={styles.tag} accessibilityLabel={`${t('Available to Ride')}, ${untilLabel(until.until)}`}>
      <View style={[styles.tagDot]} />
      <Text style={styles.tagText}>{t('Available to Ride')} · {untilLabel(until.until)}</Text>
    </View>
  );
}

const styles = themedStyles(() => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10, ...TileSurface },
  rowOn: { borderColor: 'rgba(87,227,195,0.55)' },
  dot: { width: 14, height: 14, borderRadius: 7, borderWidth: 2 },
  title: { color: Colors.text, fontFamily: font(700), fontSize: 15.5, lineHeight: 20 },
  line: { color: Colors.textSecondary, fontFamily: font(500), fontSize: 13, lineHeight: 17 },
  count: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, backgroundColor: 'rgba(87,227,195,0.14)', flexShrink: 1 },
  countOut: { backgroundColor: 'rgba(87,227,195,0.24)' },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: ON },
  photoDot: { position: 'absolute', right: -1, bottom: -1, width: 12, height: 12, borderRadius: 6, backgroundColor: ON, borderWidth: 2, borderColor: Colors.backgroundElement },
  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 6 },
  link: { color: Colors.sky, fontFamily: font(700), fontSize: 15 },
  countText: { color: ON, fontFamily: font(700), fontSize: 12.5 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  switchTitle: { color: Colors.text, fontFamily: font(700), fontSize: 17 },
  note: { color: Colors.textSecondary, fontFamily: font(500), fontSize: 13.5, lineHeight: 18 },
  now: { color: ON, fontFamily: font(700), fontSize: 14 },
  section: { color: Colors.text, fontFamily: font(700, 'display'), fontSize: 20, marginTop: 6 },
  friend: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 14, padding: 10, ...TileSurface },
  tag: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'center', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6, backgroundColor: 'rgba(87,227,195,0.14)' },
  tagDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: ON },
  tagText: { color: ON, fontFamily: font(700), fontSize: 13.5 },
}));
