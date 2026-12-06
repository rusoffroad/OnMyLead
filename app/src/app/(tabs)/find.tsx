import { router, useLocalSearchParams, useNavigation } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FlagGate } from '@/components/app-notices';
import { Scout } from '@/components/scout/scout';
import { EventOrRide } from '@/components/events/event-or-ride';
import { RideTile } from '@/components/ride-tile';
import { PlaceSearch } from '@/components/place-search';
import { RidesMap } from '@/components/rides-map';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, Choice, ErrorText, Screen, Section, Segmented } from '@/components/ui';
import { TwoPane } from '@/components/two-pane';
import { Colors, font, Spacing, themedStyles, TileSurface } from '@/constants/theme';
import EventsScreen from '@/app/events/index';
import { CreateSheet } from '@/components/home/start-tiles';
import { Icon } from '@/components/icon';
import { createQuota } from '@/core/home';
import { useEntitlements } from '@/lib/entitlements';
import { useSession } from '@/lib/session';
import { boundsAround, RADIUS_CHOICES_MI, stateByCode, US_STATES, type Bounds } from '@/core/discovery';
import type { LatLng } from '@/core/geo';
import { sideColumnWidth } from '@/core/layout';
import { useFullMap } from '@/hooks/use-full-map';
import { useLayout } from '@/hooks/use-layout';
import type { Place } from '@/core/places';
import { publicRidesInArea, publicRidesInState, publicRidesNear } from '@/lib/api';
import { track } from '@/lib/analytics';
import { useFlag } from '@/lib/app-settings';
import { requirePro, useCan } from '@/lib/pro';
import { currentPosition, stateAt } from '@/lib/location';
import type { Ride } from '@/lib/types';

import { t } from '@/lib/i18n';
import { useDiscoverActivity } from '@/lib/activity';
type Mode = 'near' | 'state';
type Found = Ride & { distanceMi?: number };

/**
 * Find public rides: within a distance of where the rider is, or anywhere in a state they pick.
 * Both show a map that opens on the rider's state; moving it offers "Search this area".
 * Private rides never show here; they are reached only by their link or invite code.
 */
export default function FindRidesScreen() {
  return (
    <FlagGate flag="find_a_ride">
      <FindTab />
    </FlagGate>
  );
}

type View2 = 'rides' | 'events' | 'places';

/**
 * The Rides tab (redesign, Chris 2026-12-06): one place to find somewhere to ride. Group Rides
 * (public rides near you or in a state, below), Events (the Events and Group Rides screen's events
 * and Yours, components in app/events) and Places to Ride (Scout, components/scout/scout.tsx, Pro),
 * switched at the top. /find?view=events and /find?view=places open on those. Create, top right,
 * asks Group Ride or Event, the same as Home.
 */
function FindTab() {
  const params = useLocalSearchParams<{ view?: string }>();
  const navigation = useNavigation();
  const scoutOn = useFlag('scout');
  const { session } = useSession();
  const { ent, can } = useEntitlements();
  const [creating, setCreating] = useState(false);
  const view: View2 = params.view === 'places' ? 'places' : params.view === 'events' ? 'events' : 'rides';
  // 4.0 plan: Places to Ride is Pro; a Free rider stays where they were and gets the Pro prompt.
  const placesOk = useCan('places');
  const shown: View2 = view === 'places' && !(scoutOn && placesOk) ? 'rides' : view;
  const narrow = useLayout().width < 430;
  useEffect(() => {
    navigation.setOptions({
      title: t('Rides'),
      headerRight: () => (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('Create a group ride or an event')}
          hitSlop={8}
          onPress={() => setCreating(true)}
          style={({ pressed }) => [styles.create, pressed && { opacity: 0.85 }]}>
          <Icon name="plus" size={18} color={Colors.accent} strokeWidth={2.4} />
          <Text style={styles.createText}>{t('Create')}</Text>
        </Pressable>
      ),
    });
  }, [navigation]);
  const pick = (v: View2) => (v !== 'places' || requirePro('places')) && router.setParams({ view: v });
  const top = (
    <Segmented<View2>
      value={shown}
      onChange={pick}
      options={[
        { value: 'rides', label: t('Group Rides') },
        { value: 'events', label: t('Events') },
        ...(scoutOn ? [{ value: 'places' as const, label: narrow ? t('Places') : t('Places to Ride') }] : []),
      ]}
    />
  );
  return (
    <>
      {shown === 'places' ? <Scout top={top} /> : shown === 'events' ? <EventsScreen embedded top={top} /> : <FindRides top={top} />}
      <CreateSheet visible={creating} onClose={() => setCreating(false)} signedIn={!!session} quota={session ? createQuota(ent) : null} canEvents={can('create_events')} />
    </>
  );
}

const styles = themedStyles(() => ({
  create: { marginRight: Spacing.three, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, height: 42, borderRadius: 12, ...TileSurface },
  createText: { color: Colors.text, fontFamily: font(700, 'display'), fontSize: 18 },
}));

function FindRides({ top }: { top: React.ReactNode }) {
  // Activities (4.0): only the rider's activity while the switcher is on.
  const activity = useDiscoverActivity();
  const layout = useLayout();
  const insets = useSafeAreaInsets();
  // Full Map: the map fills the screen (on a tablet, the list beside it tucks away). Starts off
  // each visit, since Find is mostly a list.
  const fullMap = useFullMap(null);
  const [mode, setMode] = useState<Mode>('near');
  const [radius, setRadius] = useState<number>(50);
  const [here, setHere] = useState<LatLng | null>(null);
  // A park, trailhead or town the rider searched for: "near me" then means near there.
  const [place, setPlace] = useState<Place | null>(null);
  const [locating, setLocating] = useState(true);
  const [stateCode, setStateCode] = useState<string | null>(null);
  const [pickingState, setPickingState] = useState(false);
  // Set by "Search this area" or by picking a state on the near-me map; replaces the radius search.
  const [area, setArea] = useState<Bounds | null>(null);
  const [rides, setRides] = useState<Found[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [locError, setLocError] = useState<string | null>(null);

  const findHere = () =>
    currentPosition()
      .then(async (p) => {
        setHere(p);
        const code = await stateAt(p);
        setStateCode((s) => s ?? code);
      })
      .catch((e) => setLocError(e instanceof Error ? e.message : t('Could not get your location.')))
      .finally(() => setLocating(false));

  const locate = () => {
    setLocating(true);
    setLocError(null);
    findHere();
  };

  // Ask for the rider's location as soon as the screen opens (locating starts true).
  useEffect(() => void findHere(), []);

  const origin: LatLng | null = place ?? here;

  useEffect(() => {
    let live = true;
    const run = async () => {
      const search: (() => Promise<Found[]>) | null = area
        ? () => publicRidesInArea(area, here, activity)
        : mode === 'near' && origin
          ? () => publicRidesNear(origin, radius, activity)
          : stateCode
            ? () => publicRidesInState(stateCode, activity)
            : null;
      if (!search) return setRides(null);
      setLoading(true);
      setError(null);
      try {
        const found = await search();
        if (live) setRides(found);
        track('rides_searched', {
          mode: area ? 'area' : place && mode === 'near' ? 'place' : mode,
          radius: mode === 'near' && !area ? radius : null,
          state: stateCode,
          results: found.length,
        });
      } catch (e) {
        if (live) setError(e instanceof Error ? e.message : t('Could not load rides.'));
      } finally {
        if (live) setLoading(false);
      }
    };
    run();
    return () => {
      live = false;
    };
  }, [mode, origin, radius, stateCode, area, activity]);

  const state = stateByCode(stateCode);
  // The map opens on the rider's state (or around a searched place); outside the US it falls back to the search radius.
  const frame = useMemo(
    () => (place ? boundsAround(place, radius) : state ?? (here ? boundsAround(here, radius) : null)),
    [place, state, here, radius],
  );
  const ring = useMemo(() => (mode === 'near' && origin && !area ? { center: origin, miles: radius } : null), [mode, origin, radius, area]);
  const open = (r: Ride) => router.push(`/r/${r.invite_code}`);

  const goToPlace = (p: Place) => {
    setPlace(p);
    setMode('near');
    setArea(null);
    setPickingState(false);
    if (p.state) setStateCode(p.state);
  };
  const clearPlace = () => {
    setPlace(null);
    setArea(null);
  };

  const switchMode = (m: Mode) => {
    setMode(m);
    if (m === 'state') setPlace(null);
    setArea(null);
    setPickingState(false);
  };
  const pickState = (code: string | null) => {
    setStateCode(code);
    setPickingState(false);
    // On the near-me map a picked state means "show me rides there", not near me.
    setArea(mode === 'near' && origin ? stateByCode(code) ?? null : null);
  };

  const statePicker = (
    <Choice value={stateCode} onChange={pickState} options={US_STATES.map((s) => ({ value: s.code, label: s.name }))} />
  );

  const empty =
    area ? t('No public rides in this map area yet.')
    : mode === 'near' && origin ? t('No public rides within {radius} miles{v} yet.', { radius, v: place ? ` of ${place.name}` : '' })
    : t('No public rides in {v} yet.', { v: state?.name ?? 'this state' });

  const map = frame ? (
        <RidesMap
          rides={rides ?? []}
          frame={frame}
          frameKey={place ? `${place.id}:${radius}` : state?.code ?? 'here'}
          circle={ring}
          title={place?.name ?? state?.name ?? null}
          onPressTitle={() => {
            // The state list is beside or under the map, so picking a state leaves Full Map.
            if (fullMap.full) {
              fullMap.exit();
              setPickingState(true);
            } else setPickingState((p) => !p);
          }}
          onOpen={open}
          onSearchArea={setArea}
          height={layout.wide || fullMap.full ? '100%' : undefined}
          full={fullMap.full}
          onToggleFull={fullMap.full ? fullMap.exit : fullMap.enter}
        />
  ) : null;
  const search = (
    <>
      {top}
      <Segmented<Mode>
        value={mode}
        onChange={switchMode}
        options={[
          { value: 'near', label: t('Near Me') },
          { value: 'state', label: t('By State') },
        ]}
      />

      <PlaceSearch label={t('Search Near a Place')} near={here} onPick={goToPlace} />
      {place ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.two }}>
          <ThemedText style={{ flex: 1, fontWeight: 600 }}>{t('Rides Near {name}', { name: place.name })}</ThemedText>
          <Button title={here ? t('Back to Near Me') : t('Clear')} kind="ghost" onPress={clearPlace} />
        </View>
      ) : null}

      {mode === 'near' && !origin ? (
        <Card>
          <ThemedText>{locating ? t('Finding where you are…') : t('Turn on location to see rides near you, or pick your state below.')}</ThemedText>
          {!locating && locError ? <ThemedText type="small" themeColor="textSecondary">{locError}</ThemedText> : null}
          {!locating ? <Button title={t('Use My Location')} onPress={locate} /> : null}
        </Card>
      ) : null}

      {mode === 'state' && !state ? <ThemedText type="heading">{t('Pick a State')}</ThemedText> : null}
      {(!state && !locating) || pickingState ? statePicker : null}

      <ErrorText error={error} />
      <EventOrRide from="find" />

    </>
  );
  const results = (
    <>

      {mode === 'near' && origin && !area ? (
        <Choice
          label={t('How Far Will You Go?')}
          value={radius}
          onChange={setRadius}
          options={RADIUS_CHOICES_MI.map((mi) => ({ value: mi, label: `${mi} Miles` }))}
        />
      ) : null}
      {area ? <Button title={mode === 'near' && origin ? (place ? t('Back to Rides Near {name}', { name: place.name }) : t('Back to Rides Near Me')) : t('Back to All of {v}', { v: state?.name ?? 'the State' })} kind="ghost" onPress={() => setArea(null)} /> : null}

      {loading ? <ThemedText themeColor="textSecondary">{t('Looking for rides…')}</ThemedText> : null}
      {rides && !loading ? (
        rides.length === 0 ? (
          <Card>
            <ThemedText>{empty}</ThemedText>
            <Button title={t('Create a Public Ride')} onPress={() => router.push('/ride/new?type=public')} />
          </Card>
        ) : (
          <Section title={`${rides.length} ${rides.length === 1 ? t('Ride') : t('Rides')}${area ? t(' in This Map Area') : ''}`} />
        )
      ) : null}
      {rides?.length ? (
        // 3.0 (approved mock): each ride is a card with a picture of its meeting area.
        <View style={{ gap: 12 }}>
          {rides.map((r) => <RideTile key={r.id} ride={r} distanceMi={r.distanceMi} />)}
        </View>
      ) : null}
      <View style={{ height: Spacing.two }} />
    </>
  );

  if (fullMap.full && map) {
    return <View style={{ flex: 1, paddingTop: insets.top, backgroundColor: Colors.background }}>{map}</View>;
  }

  // On a tablet (or a wide window) the search and the list sit beside a map as tall as the screen.
  if (layout.wide) {
    return (
      <TwoPane
        sideWidth={sideColumnWidth(layout.width)}
        side={<>{search}{results}</>}
        mainScroll={false}
        main={map ?? (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
            <ThemedText themeColor="textSecondary">{t('The map opens on your location or the state you pick.')}</ThemedText>
          </View>
        )}
      />
    );
  }

  return (
    <Screen>
      {search}
      {map}
      {results}
    </Screen>
  );
}
