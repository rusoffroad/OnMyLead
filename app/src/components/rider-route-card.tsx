import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import { Colors, font, Glass, themedStyles } from '@/constants/theme';
import { formatDuration } from '@/core/summary';
import { hardNote, remaining, routeTitle, type RouteChoice, type RouteKind } from '@/core/rider-route';
import type { RiderFreshness } from '@/core/freshness';
import type { LatLng } from '@/core/geo';
import { t } from '@/lib/i18n';
import { Icon } from './icon';

const mi = (m: number) => `${(m / 1609.344).toFixed(m < 1609.344 * 10 ? 1 : 0)} mi`;

/**
 * Navigate to a Rider's card, with Group Ride's other banners at the top of the map (5.0): who the
 * way leads to, how far and how long, how fresh their spot is, and, when the quicker way uses a
 * trail rated Hard, both ways with their times so the rider picks. It never calls a way easy when
 * nothing nearby is rated; it says there are no ratings here instead.
 */
export function RiderRouteCard({
  name, busy, choice, picked, freshness, me, arrived, onPick, onStop,
}: {
  name: string;
  busy: boolean;
  choice: RouteChoice | null;
  picked: RouteKind | null;
  /** How fresh the other rider's spot is; null when they stopped sharing (the way goes to their last spot). */
  freshness: RiderFreshness | null;
  me: LatLng | null;
  arrived: boolean;
  onPick: (k: RouteKind) => void;
  onStop: () => void;
}) {
  const way = choice?.options.find((o) => o.kind === picked) ?? choice?.options[0] ?? null;
  const left = way ? remaining(way, me) : null;
  const two = (choice?.options.length ?? 0) > 1;

  let note: string | null = null;
  if (arrived) note = null;
  else if (!choice) note = t('Finding a Way Along the Trails…');
  else if (way?.kind === 'straight') note = t('No Trail or Road Found Between You. Straight Line Shown.');
  else if (choice.noRatings) note = t('No Trail Difficulty Ratings Here. Check the Trail Before You Ride It.');
  else if (way && !two) note = hardNote(way) ?? t('Avoids Trails Rated Hard');
  const stale =
    !freshness ? t('{name} Stopped Sharing. Heading to Their Last Spot.', { name })
      : freshness.state !== 'live' ? t('{name} Last Seen {ago}. Heading to That Spot.', { name, ago: freshness.ago })
        : null;

  return (
    <View style={styles.card} accessibilityLiveRegion="polite">
      <View style={styles.row}>
        <Icon name="turn" size={20} color={Colors.sky} strokeWidth={2.2} />
        <View style={{ flex: 1 }}>
          <Text style={styles.title} numberOfLines={1}>
            {arrived ? t('You’re With {name}', { name }) : t('To {name}', { name })}
          </Text>
          {!arrived && left ? (
            <Text style={styles.sub} numberOfLines={1}>
              {mi(left.m)} · {formatDuration(Math.max(60, left.sec))}
              {busy ? `  ${t('Updating…')}` : ''}
            </Text>
          ) : null}
        </View>
        {busy && !choice ? <ActivityIndicator color={Colors.text} /> : null}
        <Pressable onPress={onStop} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('Stop Navigating to {name}', { name })} style={styles.stop}>
          <Text style={styles.stopText}>{arrived ? t('Done') : t('Stop')}</Text>
        </Pressable>
      </View>
      {!arrived && two && choice ? (
        <View style={styles.options} accessibilityRole="radiogroup">
          {choice.options.map((o) => {
            const on = o.kind === picked;
            const hard = hardNote(o);
            return (
              <Pressable
                key={o.kind}
                onPress={() => onPick(o.kind)}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                accessibilityLabel={`${routeTitle(o.kind)}, ${mi(o.lengthM)}, ${formatDuration(o.seconds)}${hard ? `. ${hard}` : ''}`}
                style={[styles.option, on && styles.optionOn]}>
                <Text style={styles.optionTitle} numberOfLines={1}>{routeTitle(o.kind)}</Text>
                <Text style={styles.optionTime} numberOfLines={1}>{formatDuration(Math.max(60, o.seconds))} · {mi(o.lengthM)}</Text>
                <Text style={[styles.optionNote, hard ? { color: Glass.amber } : null]} numberOfLines={2}>
                  {hard ?? t('Avoids Trails Rated Hard')}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}
      {stale && !arrived ? <Text style={[styles.note, { color: Glass.amber }]}>{stale}</Text> : null}
      {note ? <Text style={styles.note}>{note}</Text> : null}
    </View>
  );
}

const styles = themedStyles(() => ({
  card: {
    gap: 8, borderRadius: 16, paddingLeft: 12, paddingRight: 6, paddingVertical: 8,
    backgroundColor: Glass.panel, borderWidth: 1, borderColor: 'rgba(59,134,247,0.45)',
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { color: Colors.text, fontFamily: font(700), fontSize: 15, lineHeight: 19 },
  sub: { color: Colors.textSecondary, fontFamily: font(600), fontSize: 13, lineHeight: 17 },
  stop: { minHeight: 36, paddingHorizontal: 14, borderRadius: 12, justifyContent: 'center', backgroundColor: Glass.tile },
  stopText: { color: Colors.text, fontFamily: font(700), fontSize: 14 },
  options: { flexDirection: 'row', gap: 8, paddingRight: 6 },
  option: { flex: 1, minHeight: 64, borderRadius: 12, padding: 8, gap: 1, backgroundColor: Glass.tile, borderWidth: 2, borderColor: 'transparent' },
  optionOn: { borderColor: Colors.sky },
  optionTitle: { color: Colors.text, fontFamily: font(700), fontSize: 14 },
  optionTime: { color: Colors.text, fontFamily: font(600), fontSize: 13 },
  optionNote: { color: Colors.textSecondary, fontFamily: font(600), fontSize: 12, lineHeight: 15 },
  note: { color: Colors.textSecondary, fontFamily: font(600), fontSize: 12, lineHeight: 16, paddingRight: 6 },
}));
