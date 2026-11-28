import { Image } from 'expo-image';
import { Redirect, router, Stack } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { DateCalendar } from '@/components/date-calendar';
import { MeetPointMap } from '@/components/meet-point-map';
import { PlaceSearch } from '@/components/place-search';
import { ThemedText } from '@/components/themed-text';
import { TimePicker } from '@/components/time-picker';
import { Button, Card, Choice, ErrorText, Field, Screen } from '@/components/ui';
import { Spacing, themedStyles } from '@/constants/theme';
import { addDays, rideDayRange, startOfDay } from '@/core/calendar';
import { eventPayload, minutesOf } from '@/core/events';
import type { Place } from '@/core/places';
import { minutesText, parseTime } from '@/core/time';
import { cleanEventLink, foundNote } from '@/core/web-events';
import { useDiscoverActivity } from '@/lib/activity';
import { importEventLink, previewEventLink, type LinkPreview } from '@/lib/events';
import { t } from '@/lib/i18n';
import { stateAt } from '@/lib/location';
import { handleProError } from '@/lib/pro';
import { useSession } from '@/lib/session';

/**
 * Paste an Event Link (4.1, Pro like creating an event): a Facebook event or any event page. The
 * server reads what the page shows (its name and photo, and the date and place when the page has
 * them); the rider checks it, fills in what's missing, and it shows in Events for every rider,
 * tagged Found on the Web, with a link back to the page. OnMyLead never reads Facebook by itself.
 */
export default function PasteEventLink() {
  const activity = useDiscoverActivity() ?? 'offroad';
  const { session, loading } = useSession();
  const today = startOfDay(new Date());
  const range = { first: today, last: rideDayRange(today).last };

  const [link, setLink] = useState('');
  const [preview, setPreview] = useState<LinkPreview | null>(null);
  const [title, setTitle] = useState('');
  const [details, setDetails] = useState('');
  const [startDay, setStartDay] = useState<Date | null>(null);
  const [startTime, setStartTime] = useState('9:00 am');
  const [multiDay, setMultiDay] = useState(false);
  const [endDay, setEndDay] = useState<Date | null>(null);
  const [endTime, setEndTime] = useState('5:00 pm');
  const [locationName, setLocationName] = useState('');
  const [address, setAddress] = useState('');
  const [spot, setSpot] = useState<{ lat: number; lng: number } | null>(null);
  const [state, setState] = useState<string | null>(null);
  const [busy, setBusy] = useState<'look' | 'save' | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!loading && !session) return <Redirect href="/sign-in" />;

  async function lookUp() {
    setError(null);
    const url = cleanEventLink(link);
    if (!url) return setError(t('Paste the whole link, starting with https://'));
    setBusy('look');
    try {
      const p = await previewEventLink(url, activity);
      setPreview(p);
      setTitle(p.title);
      setDetails(p.details);
      if (p.starts_at) {
        const s = new Date(p.starts_at);
        setStartDay(startOfDay(s));
        setStartTime(minutesText(minutesOf(p.starts_at)));
        if (p.ends_at) {
          const en = new Date(p.ends_at);
          setMultiDay(s.toDateString() !== en.toDateString());
          setEndDay(startOfDay(en));
          setEndTime(minutesText(minutesOf(p.ends_at)));
        }
      }
      setLocationName(p.location_name);
      setAddress(p.location_address);
      setSpot(p.lat != null && p.lng != null ? { lat: p.lat, lng: p.lng } : null);
      setState(p.state);
    } catch (e) {
      if (!handleProError(e)) setError(e instanceof Error ? e.message : t('Couldn’t read that link.'));
    } finally {
      setBusy(null);
    }
  }

  async function pickPlace(p: Place) {
    setSpot({ lat: p.lat, lng: p.lng });
    if (p.kind !== 'Coordinates') {
      setLocationName((n) => n || p.name);
      setAddress([p.address, p.where].filter(Boolean).join(', '));
    }
    setState(p.state ?? (await stateAt(p).catch(() => null)));
  }

  async function pickOnMap(p: { lat: number; lng: number }) {
    setSpot(p);
    setState(await stateAt(p).catch(() => null));
  }

  async function save() {
    if (!preview) return;
    setError(null);
    const r = eventPayload({
      title, details, startDay, startMinutes: parseTime(startTime), endDay: multiDay ? endDay : startDay,
      endMinutes: parseTime(endTime), locationName, locationAddress: address, lat: spot?.lat ?? null, lng: spot?.lng ?? null,
      state, websiteUrl: '', visibility: 'public',
    });
    if (!r.ok) return setError(r.error);
    if (!spot) return setError(t('Pick where the event is on the map.'));
    setBusy('save');
    try {
      const saved = await importEventLink(preview.url, activity, { ...r.payload, image_url: preview.image_url });
      router.replace(saved.share_code ? `/e/${saved.share_code}` : '/events');
    } catch (e) {
      if (!handleProError(e)) setError(e instanceof Error ? e.message : t('Couldn’t add the event.'));
    } finally {
      setBusy(null);
    }
  }

  return (
    <Screen width="readable">
      <Stack.Screen options={{ title: t('Paste an Event Link') }} />
      <View style={{ gap: Spacing.three }}>
        <Card>
          <Field
            label={t('Event Link')}
            value={link}
            onChangeText={setLink}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            placeholder="https://www.facebook.com/events/..."
            onSubmitEditing={lookUp}
          />
          <Button title={t('Look Up')} loading={busy === 'look'} onPress={lookUp} />
          <ThemedText type="small" themeColor="textSecondary">
            {t('A Facebook event, a club website or any event page. Check what it shows and fill in what’s missing, then it shows in Events for every rider with a link back to the page.')}
          </ThemedText>
        </Card>

        {preview ? (
          <>
            {preview.image_url ? <Image source={{ uri: preview.image_url }} style={styles.image} contentFit="cover" /> : null}
            <ThemedText type="small" themeColor="textSecondary">
              {preview.facebook && (!preview.starts_at || !preview.lat)
                ? t('Facebook only shows part of an event to apps. Fill in the date and the place.')
                : foundNote()}
            </ThemedText>
            <Card>
              <Field label={t('Event Name')} value={title} onChangeText={setTitle} maxLength={100} />
              <Field label={t('Details')} value={details} onChangeText={setDetails} multiline maxLength={5000} />
            </Card>
            <Card>
              <ThemedText type="heading">{t('When')}</ThemedText>
              <DateCalendar value={startDay} onChange={(d) => {
                setStartDay(d);
                if (endDay && endDay < d) setEndDay(d);
              }} range={range} note={multiDay ? t('The first day.') : undefined} />
              <TimePicker label={t('Starts At')} value={startTime} onChange={setStartTime} suggest={9 * 60} />
              <Choice<'one' | 'many'>
                options={[{ value: 'one', label: t('One Day') }, { value: 'many', label: t('Several Days') }]}
                value={multiDay ? 'many' : 'one'}
                onChange={(v) => setMultiDay(v === 'many')}
              />
              {multiDay ? (
                <DateCalendar value={endDay} onChange={setEndDay} range={{ first: startDay ?? range.first, last: addDays(startDay ?? today, 31) }} note={t('The last day. Up to 31 days.')} />
              ) : null}
              <TimePicker label={multiDay ? t('Ends At (Last Day)') : t('Ends At')} value={endTime} onChange={setEndTime} suggest={17 * 60} />
            </Card>
            <Card>
              <ThemedText type="heading">{t('Where')}</ThemedText>
              <PlaceSearch label={t('Search a Place or Address')} onPick={pickPlace} />
              <MeetPointMap value={spot} onPick={pickOnMap} />
              <Field label={t('Place Name')} value={locationName} onChangeText={setLocationName} maxLength={120} />
              <Field label={t('Address (Optional)')} value={address} onChangeText={setAddress} maxLength={200} />
            </Card>
            <ErrorText error={error} />
            <Button title={t('Add the Event')} big loading={busy === 'save'} onPress={save} />
            <ThemedText type="small" themeColor="textSecondary" style={{ textAlign: 'center' }}>
              {t('It shows as Found on the Web. The organizer can claim it or ask to remove it.')}
            </ThemedText>
          </>
        ) : (
          <ErrorText error={error} />
        )}
      </View>
    </Screen>
  );
}

const styles = themedStyles(() => ({
  image: { width: '100%', aspectRatio: 1.9, borderRadius: 18 },
}));
