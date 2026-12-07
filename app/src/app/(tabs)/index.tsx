import AsyncStorage from '@react-native-async-storage/async-storage';
import { router, useFocusEffect } from 'expo-router';
import { type ReactElement, type ReactNode, useCallback, useEffect, useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppNotices } from '@/components/app-notices';
import { ActivityChip, ActivitySheet } from '@/components/home/activity-switcher';
import { FeedList, FeedSheet } from '@/components/home/feed';
import { GroupCard, NoGroupCard } from '@/components/home/group-card';
import { CustomizeHomeSheet } from '@/components/home/customize-home';
import { EventsCard } from '@/components/home/events-card';
import { HomeHero, ON_MAP, useHeroMap } from '@/components/home/hero';
import { AvailabilityRow } from '@/components/home/availability';
import { OutRidingNow } from '@/components/home/out-riding-now';
import { HeadLink, Home, homeStyles, Initial, SectionHead } from '@/components/home/parts';
import { RadiusChip, RadiusSheet } from '@/components/home/public-rides';
import { PlacesCard } from '@/components/home/places-card';
import { JoinHero } from '@/components/home/ride-actions';
import { CreateSheet, StartTiles } from '@/components/home/start-tiles';
import { StarlinkHomeCard } from '@/components/home/starlink-card';
import { SnowNearYouCard } from '@/components/home/snow-card';
import { Toolkit } from '@/components/home/toolkit';
import { Icon } from '@/components/icon';
import { InvitedCard } from '@/components/invite-bar';
import { rideInvites } from '@/core/ride-invites';
import { InboxBell } from '@/components/inbox-bell';
import { InvitePromo } from '@/components/invite-promo';
import { WelcomeTour } from '@/components/welcome-tour';
import { LanguageButton } from '@/components/language-button';
import { Logo } from '@/components/logo';
import { ProLock } from '@/components/pro-gate';
import { RideRow, RowGroup } from '@/components/ride-row';
import { RiderPhoto } from '@/components/rider-photo';
import { Showcase } from '@/components/showcase';
import { ROW_ACTION_HINT, SwipeRow } from '@/components/swipe-row';
import { ThemedText } from '@/components/themed-text';
import { Button, ErrorText, Screen } from '@/components/ui';
import { Colors, font, Radius, Spacing, themedStyles } from '@/constants/theme';
import { activityById } from '@/core/activities';
import { flagOn } from '@/core/app-settings';
import { DEFAULT_HOME_LAYOUT, HOME_LAYOUT_KEY, parseHomeLayout, serializeHomeLayout, shownSections, type HomeLayout, type HomeSection } from '@/core/home-layout';
import { READABLE_WIDTH } from '@/core/layout';
import { deletePrompt, leavePrompt, ridersToTell } from '@/core/cancel';
import { DEFAULT_FEED_SETTINGS, FEED_NOT_SWITCHED_ON, type FeedSettings } from '@/core/feed';
import type { SocialItem } from '@/core/social';
import type { GroupChatSummary } from '@/core/group-chat';
import { createQuota, firstName, greeting, homeHeader, parseRadius, RADIUS_STORAGE_KEY, toolkitFor } from '@/core/home';
import { historySplit } from '@/core/pro';
import { rowActionFor } from '@/core/row-swipe';
import { joinCode } from '@/core/share-code';
import { useLayout } from '@/hooks/use-layout';
import { useTheme } from '@/hooks/use-theme';
import { deleteRide, discoverPublicRides, getMembers, leaveRide, myRideName, myRides, publicRidesNear } from '@/lib/api';
import { setActivity, useActivity, wearActivity } from '@/lib/activity';
import { useAppSettings } from '@/lib/app-settings';
import { rememberMyRides } from '@/lib/current-ride';
import { appVersionLabel } from '@/lib/app-update';
import { confirmAsync, showNotice } from '@/lib/confirm';
import { useEntitlements } from '@/lib/entitlements';
import { FeedOffError, homeFeed, myFeedSettings, saveFeedSettings } from '@/lib/feed';
import { myGroupChats } from '@/lib/group-chat';
import { myGroups, type RidingGroup } from '@/lib/groups';
import { positionIfAllowed } from '@/lib/location';
import { currentNotificationSettings } from '@/lib/notification-settings';
import { syncRideReminders } from '@/lib/push';
import { onSyncedChange, setSyncedItem } from '@/lib/settings-sync';
import { useSession } from '@/lib/session';
import { isBackendConfigured } from '@/lib/supabase';
import { askForTracking } from '@/lib/ad-tracking';
import { FoundUsCard } from '@/components/found-us-card';
import { useWelcomeTour } from '@/lib/welcome-tour';
import { useNeedsRiderAgreement } from '@/lib/rider-agreement';
import type { Ride, RideMember } from '@/lib/types';
import { currentLocale, t } from '@/lib/i18n';

/** Feed posts shown before Show More: enough to feel alive, not enough to scroll past everything else. */
const FEED_SHOWN = 4;


type Mine = RideMember & { rides: Ride };
type Near = Ride & { distanceMi?: number };

// How tall the map header is and how far the Map Mode banner reaches up over it: homeHeader in
// core/home.ts (shorter on phones since 4.0, so every card fits on one screen).

/** Rides Near You on Home: a short list; the Rides tab has every one of them. */
const NEAR_SHOWN = 3;

export default function HomeScreen() {
  const theme = useTheme();
  const layout = useLayout();
  const { session, loading } = useSession();
  const { ent, can } = useEntitlements();
  const { settings } = useAppSettings();
  const findOn = flagOn(settings, 'find_a_ride');
  const navOn = flagOn(settings, 'nav_mode');
  const feedOn = flagOn(settings, 'home_feed');
  const placesOn = flagOn(settings, 'scout');
  // Activities (4.0): the rider's activity while the flag is on, else Offroad (today's app).
  const { activity, on: activitiesOn } = useActivity();
  const act = activityById(activitiesOn ? activity : 'offroad');
  /** What discovery filters by: nothing while Activities is off, so every ride shows as before. */
  const discoverFor = activitiesOn ? activity : undefined;
  const [activityOpen, setActivityOpen] = useState(false);
  // Only while Home is on screen, so a flag change never redraws the app under a rider in Ride Mode.
  useFocusEffect(useCallback(() => wearActivity(activitiesOn), [activitiesOn]));
  const head = homeHeader(layout.height, !layout.expanded);
  const compact = !layout.expanded;
  const tools = toolkitFor({ trip_planner: flagOn(settings, 'trip_planner'), starlink: flagOn(settings, 'starlink') });

  const [mine, setMine] = useState<Mine[]>([]);
  const [nearby, setNearby] = useState<Near[]>([]);
  const [located, setLocated] = useState(false);
  const [radius, setRadius] = useState<number | null>(null);
  const [radiusOpen, setRadiusOpen] = useState(false);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  /** The rider's ride name; null until loaded (or if it couldn't load), '' when they haven't picked one. */
  const [rideName, setRideName] = useState<string | null>(null);
  const [groups, setGroups] = useState<RidingGroup[] | null>(null);
  const [chats, setChats] = useState<GroupChatSummary[]>([]);
  const [feed, setFeed] = useState<SocialItem[] | null>(null);
  const [feedOff, setFeedOff] = useState(false);
  const [feedSettings, setFeedSettings] = useState<FeedSettings>(DEFAULT_FEED_SETTINGS);
  const [feedOpen, setFeedOpen] = useState(false);
  const [feedAll, setFeedAll] = useState(false);
  const [moreRides, setMoreRides] = useState(false);
  const [homeLayout, setHomeLayout] = useState<HomeLayout>(DEFAULT_HOME_LAYOUT);
  const [customizing, setCustomizing] = useState(false);
  const [creating, setCreating] = useState(false);
  const insets = useSafeAreaInsets();
  // The one-time Invite Friends pop-up only ever opens while Home is on screen.
  const [focused, setFocused] = useState(false);
  useFocusEffect(useCallback(() => {
    setFocused(true);
    return () => setFocused(false);
  }, []));
  // The Welcome Tour (4.0) shows once, first; the Invite Friends pop-up waits until it's settled.
  const tour = useWelcomeTour(focused && !!session);
  // One satellite picture for the map header and the Map Mode tile (cached on the phone).
  const heroUrl = useHeroMap(Math.min(layout.width, 1200), head.hero + insets.top);

  // Signing out (or into another account) must not leave the last rider's things on screen.
  const uid = session?.user.id;
  const [shownFor, setShownFor] = useState(uid);
  if (shownFor !== uid) {
    setShownFor(uid);
    setMine([]);
    setRideName(null);
    setGroups(null);
    setChats([]);
    setFeed(null);
    setFeedSettings(DEFAULT_FEED_SETTINGS);
    setError(null);
  }

  // Apple's App Tracking Transparency prompt, once, on Home after sign-in and the rider agreement,
  // never on a map or mid-ride (iPhone and iPad only; lib/ad-tracking.ts).
  const needsAgreement = useNeedsRiderAgreement();
  useEffect(() => {
    if (!session || needsAgreement) return;
    const timer = setTimeout(() => askForTracking(), 2000);
    return () => clearTimeout(timer);
  }, [session, needsAgreement]);

  // Customize Home: the rider's sections and their order, from the account (and live from other devices).
  useEffect(() => {
    AsyncStorage.getItem(HOME_LAYOUT_KEY).then((v) => setHomeLayout(parseHomeLayout(v))).catch(() => {});
    return onSyncedChange(HOME_LAYOUT_KEY, (v) => setHomeLayout(parseHomeLayout(v)));
  }, []);
  const saveLayout = (l: HomeLayout) => {
    setHomeLayout(l);
    setSyncedItem(HOME_LAYOUT_KEY, serializeHomeLayout(l)).catch(() => {});
  };

  // How far Public Rides Near You looks, remembered on this phone.
  useEffect(() => {
    AsyncStorage.getItem(RADIUS_STORAGE_KEY)
      .then((v) => setRadius(parseRadius(v)))
      .catch(() => setRadius(parseRadius(null)));
  }, []);

  const loadNearby = useCallback(async (mi: number) => {
    // Never asks for location here: with it, rides sort by distance; without it, every public ride.
    const at = await positionIfAllowed();
    setLocated(!!at);
    if (at && mi > 0) return publicRidesNear(at, mi, discoverFor);
    return discoverPublicRides(undefined, 100, discoverFor);
  }, [discoverFor]);

  useFocusEffect(
    useCallback(() => {
      if (!isBackendConfigured) return;
      if (findOn && radius != null) loadNearby(radius).then(setNearby).catch((e) => setError(e.message));
      if (!session) return;
      myRides()
        .then((rows) => {
          setMine(rows);
          rememberMyRides(rows);
        })
        .catch((e) => setError(e.message));
      myRideName().then(setRideName).catch(() => setRideName(null));
      myGroups().then(setGroups).catch(() => setGroups([]));
      myGroupChats().then(setChats).catch(() => setChats([]));
      if (feedOn) {
        homeFeed(20)
          .then((f) => {
            setFeed(f);
            setFeedOff(false);
          })
          .catch((e) => {
            setFeed([]);
            setFeedOff(e instanceof FeedOffError);
          });
        myFeedSettings().then(setFeedSettings).catch(() => {});
      }
    }, [session, findOn, feedOn, radius, loadNearby]),
  );

  // On onmylead.com, signed-out visitors get the showcase; signed-in riders get the app.
  if (Platform.OS === 'web' && !session) {
    return loading ? <View style={{ flex: 1, backgroundColor: theme.background }} /> : <Showcase />;
  }

  if (!isBackendConfigured) {
    return (
      <Screen top>
        <Logo />
        <ThemedText type="subtitle">{t('Almost Ready')}</ThemedText>
        <ThemedText>{t('Add the backend keys to app/.env (see .env.example), then restart the app.')}</ThemedText>
      </Screen>
    );
  }

  /** Swipe left on one of your rides: the organizer deletes it, anyone else leaves (or declines the invite). */
  const swipeAway = async (m: Mine): Promise<boolean> => {
    const ride = m.rides;
    const action = rowActionFor(m, ride.organizer_id, uid);
    let p;
    if (action === 'delete') {
      const members = await getMembers(ride.id).catch(() => []);
      p = deletePrompt(ride.name, ridersToTell(members, uid), ride.status === 'ended' || ride.status === 'cancelled');
    } else {
      p = leavePrompt(ride.name, ride.status, action === 'decline');
    }
    if (!(await confirmAsync(p.title, p.message, p.confirm, t('Keep Ride')))) return false;
    try {
      await (action === 'delete' ? deleteRide(ride.id) : leaveRide(ride.id));
    } catch (e) {
      const what = action === 'delete' ? t('Couldn’t Delete the Ride') : action === 'decline' ? t('Couldn’t Decline the Ride') : t('Couldn’t Leave the Ride');
      showNotice(what, e instanceof Error ? e.message : t('Something went wrong.'));
      return false;
    }
    setMine((all) => all.filter((x) => x.ride_id !== m.ride_id));
    syncRideReminders(currentNotificationSettings().reminder_minutes);
    myRides()
      .then((rows) => {
        setMine(rows);
        rememberMyRides(rows);
      })
      .catch(() => {});
    return true;
  };
  const swipeRow = (m: Mine, row: ReactElement) => (
    <SwipeRow key={m.ride_id} action={rowActionFor(m, m.rides.organizer_id, uid)} onAction={() => swipeAway(m)}>
      {row}
    </SwipeRow>
  );

  const live = mine.find((m) => m.rides?.status === 'live' && m.status === 'joined');
  // Invitations (from a riding group) get their own list; the rest are rides you're on.
  const invites = mine.filter((m) => m.status === 'invited' && (m.rides?.status === 'scheduled' || m.rides?.status === 'live'));
  const yours = mine.filter((m) => m.status !== 'invited');
  const isPast = (m: Mine) => m.rides?.status === 'ended' || m.rides?.status === 'cancelled';
  const going = yours.filter((m) => !isPast(m)).sort((a, b) => Date.parse(a.rides.meet_at) - Date.parse(b.rides.meet_at));
  // Past rides, newest first. Free shows the last few; nothing is deleted, and live or upcoming rides are never hidden.
  const past = historySplit(
    yours.filter(isPast).sort((a, b) => Date.parse(b.rides.meet_at) - Date.parse(a.rides.meet_at)),
    ent.historyLimit,
  );
  const mineIds = new Set(mine.map((m) => m.ride_id));
  const others = nearby.filter((r) => !mineIds.has(r.id));
  const openCode = () => {
    if (code.trim().length < 4) return;
    // Forgiving: "red fox trail" opens RED-FOX-TRAIL (core/share-code.ts joinCode).
    router.push(`/r/${encodeURIComponent(joinCode(code))}`);
  };

  // The group card shows the group with the newest chat, else the first one (yours first).
  const chatFor = (id: string) => chats.find((c) => c.group_id === id) ?? null;
  const group = groups?.length
    ? [...groups].sort((a, b) => Date.parse(chatFor(b.id)?.last_at ?? '0') - Date.parse(chatFor(a.id)?.last_at ?? '0'))[0]
    : null;
  const outIds = new Set((feed ?? []).filter((f) => f.kind === 'out').map((f) => f.actorId));
  const groupOut = group ? group.riders.filter((r) => r.id !== uid && outIds.has(r.id)).length : 0;

  const name = firstName(rideName);
  const versionLine = appVersionLabel();

  const pickRadius = (mi: number) => {
    setRadius(mi);
    setSyncedItem(RADIUS_STORAGE_KEY, String(mi)).catch(() => {});
  };

  // The header and greeting sit over the map picture (light text in every theme).
  const header = (
    <View style={styles.top}>
      <View style={styles.logo}>
        <Logo height={44} onDark />
      </View>
      <View style={styles.topRight}>
        {/* Signed-out riders can switch language before they have an account; signed in, it's in You. */}
        {session ? null : <LanguageButton />}
        {activitiesOn ? <ActivityChip activity={activity} name={t(act.name)} onPress={() => setActivityOpen(true)} /> : null}
        {session ? (
          <>
            <InboxBell compact onMap />
            <Pressable accessibilityRole="button" accessibilityLabel={t('You: profile and settings')} hitSlop={4} onPress={() => router.push('/profile')}>
              <View style={styles.avatar}>
                <RiderPhoto userId={uid} size={40} zoom={false} fallback={<Initial name={name || 'R'} size={40} />} ring={0} />
              </View>
            </Pressable>
          </>
        ) : null}
      </View>
    </View>
  );

  const hello = (
    <Text style={styles.hello} accessibilityRole="header" numberOfLines={2}>
      {t(greeting())}{name ? `, ${name}` : ''}
    </Text>
  );

  const hero = (
    <HomeHero url={heroUrl} height={head.hero}>
      <View style={[styles.heroInner, { maxWidth: layout.expanded ? 1200 : READABLE_WIDTH, paddingBottom: head.overlap + (compact ? 4 : 18) }]}>
        {header}
        <View style={{ flex: 1 }} />
        {head.greeting ? hello : null}
      </View>
    </HomeHero>
  );

  const nudgeAndLive = (
    <>
      <AppNotices />
      {session && rideName === '' ? (
        <Pressable accessibilityRole="button" onPress={() => router.push('/ride-name')} style={styles.nudge}>
          <View style={{ flex: 1 }}>
            <ThemedText type="heading">{t('Pick Your Ride Name')}</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">{t('Other riders see you as Rider until you do. A nickname works.')}</ThemedText>
          </View>
          <Icon name="chevron" color={theme.textSecondary} />
        </Pressable>
      ) : null}
      {/* Only there while the phone can see a Starlink dish (components/home/starlink-card). */}
      <StarlinkHomeCard />
      {/* Activities (4.0): snow and avalanche danger where you are, in Snowmobile. */}
      {activitiesOn && activity === 'snowmobile' ? <SnowNearYouCard /> : null}
    </>
  );

  // While your ride is live it leads Home: one big way back in (redesign, Chris 2026-12-06).
  const liveHero = live ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('{name} is live. Back to Your Ride', { name: live.rides.name })}
      onPress={() => router.push(`/ride/${live.ride_id}/live`)}
      style={({ pressed }) => [styles.live, pressed && { opacity: 0.9 }]}>
      <View style={styles.liveTop}>
        <View style={styles.liveDot} />
        <Text style={styles.liveKicker}>{t('Live Now')}</Text>
      </View>
      <Text style={styles.liveName} numberOfLines={1}>{live.rides.name}</Text>
      <View style={styles.liveButton}>
        <Icon name="go" size={20} color="#fff" strokeWidth={2.3} />
        <Text style={styles.liveButtonText}>{t('Back to Your Ride')}</Text>
      </View>
    </Pressable>
  ) : null;

  // Redesign (Chris 2026-12-06, "Open the app. Start riding."): the three jobs lead. Join a Ride
  // (red, with the code box), then Ride Solo (the map) and Create (group ride or event). Places to
  // Ride, Events and the rest moved to the Rides tab, Social and You (and Customize Home).
  const actions = (
    <View style={{ gap: head.tight ? 8 : compact ? 10 : 12, marginTop: -head.overlap }}>
      {liveHero}
      {/* You're Invited (2026-12-06): invitations lead Home, one tap to Join or No Thanks. */}
      {session ? <InvitedCard /> : null}
      <JoinHero code={code} onCode={setCode} onOpen={openCode} compact={compact} tight={head.tight} activity={activitiesOn ? activity : undefined} />
      <StartTiles
        image={heroUrl}
        mapOn={navOn}
        quota={session ? createQuota(ent) : null}
        onCreate={() => setCreating(true)}
        compact={compact}
        activity={activitiesOn ? activity : undefined}
      />
      {/* Riding Availability (5.0, Chris 2026-12-07): one slim row, set Available to Ride and see who else is. */}
      {session && uid ? <AvailabilityRow userId={uid} /> : null}
      {nudgeAndLive}
      {!loading && !session ? (
        <Button title={t('Sign In or Create a Free Account')} kind="ghost" onPress={() => router.push('/sign-in?mode=create')} />
      ) : null}
    </View>
  );

  // Up Next: ride invites, your next ride (or all of them), and your next event.
  const nextBlock = (
    <Block
      title={t('Up Next')}
      right={going.length > 1 ? (
        <HeadLink title={moreRides ? t('Show Less') : t('All {n}', { n: going.length })} onPress={() => setMoreRides(!moreRides)} label={moreRides ? t('Show only your next ride') : t('Show all {n} of your rides', { n: going.length })} />
      ) : undefined}>
      {/* The You're Invited card at the top has every invitation; stale ones past it still list here. */}
      {invites.some((m) => !rideInvites(mine).some((i) => i.rideId === m.ride_id)) ? (
        <RowGroup>{invites.filter((m) => !rideInvites(mine).some((i) => i.rideId === m.ride_id)).map((m) => swipeRow(m, <RideRow ride={m.rides} note={t('You’re invited. Tap to join')} />))}</RowGroup>
      ) : null}
      {going.length ? (
        <RowGroup>
          {(moreRides ? going : going.slice(0, 1)).map((m) =>
            swipeRow(m, <RideRow ride={m.rides} note={m.status === 'joined' ? t(roleLabel(m.role)) : m.status.replace('_', ' ')} />))}
        </RowGroup>
      ) : null}
      <EventsCard signedIn={!!session} radius={radius} activity={discoverFor} />
      {going.length && ROW_ACTION_HINT ? <Text style={[homeStyles.muted, { fontSize: 12 }]}>{ROW_ACTION_HINT}</Text> : null}
    </Block>
  );

  const outItems = (feed ?? []).filter((f) => f.kind === 'out');
  const outBlock = session && feedOn && feed != null && !feedOff ? (
    <Block title={t('Out Riding Now')} right={<HeadLink title={t('See All')} onPress={() => router.push('/out-riding')} label={t('Open Out Riding')} />}>
      <OutRidingNow out={outItems} />
    </Block>
  ) : null;

  const groupBlock = session && groups ? (
    <Block title={t('Your Group')} right={groups.length > 1 ? <HeadLink title={t('All {n}', { n: groups.length })} onPress={() => router.push('/groups')} /> : undefined}>
      {group ? <GroupCard group={group} chat={chatFor(group.id)} outNow={groupOut} uid={uid} /> : <NoGroupCard />}
    </Block>
  ) : null;

  const publicBlock = findOn ? (
    <Block
      title={t('Rides Near You')}
      right={(
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          {radius != null ? <RadiusChip radius={located ? radius : 0} onPress={() => setRadiusOpen(true)} /> : null}
          <HeadLink title={t('See All')} onPress={() => router.push('/find')} label={t('Open the Rides tab: every ride, event and place near you')} />
        </View>
      )}>
      {others.length ? (
        <RowGroup>
          {others.slice(0, NEAR_SHOWN).map((r) => (
            <RideRow key={r.id} ride={r} note={r.distanceMi != null ? t('{n} mi away', { n: Math.round(r.distanceMi).toLocaleString(currentLocale()) }) : undefined} />
          ))}
        </RowGroup>
      ) : (
        <Text style={homeStyles.muted}>
          {radius != null && located && radius > 0
            ? t('No public rides coming up within {n} miles. Widen the distance, or create one and it shows here for everyone.', { n: radius.toLocaleString(currentLocale()) })
            : t('No public rides coming up. Create one and it shows here for everyone.')}
        </Text>
      )}
    </Block>
  ) : null;

  // Places to Ride (4.0) as a Home section for riders who want it (off by default since the redesign;
  // it lives in the Rides tab).
  const placesBlock = placesOn ? (
    <PlacesCard compact={compact} tight={head.tight} line={t(act.placesLine)} activity={activitiesOn ? activity : undefined} />
  ) : null;

  // Out Riding Now has the friends who are out, so the feed under it doesn't repeat them.
  const outShown = !!outBlock && shownSections(homeLayout).includes('out');
  const feedShown = (feed ?? []).filter((f) => !(outShown && f.kind === 'out'));
  const feedBlock = session && feedOn ? (
    <Block
      title={t('Feed')}
      right={feedOff ? undefined : (
        <View style={{ flexDirection: 'row', gap: 18 }}>
          <HeadLink title={t('Customize')} onPress={() => setFeedOpen(true)} label={t('Customize your feed')} />
          <HeadLink title={t('Open Social')} onPress={() => router.push('/social')} label={t('Open Social: all your friends, activity and comments')} />
        </View>
      )}>
      {feed == null ? null : feedOff ? (
        <Text style={homeStyles.muted}>{t(FEED_NOT_SWITCHED_ON)}</Text>
      ) : (
        <>
          <FeedList
            items={feedAll ? feedShown : feedShown.slice(0, FEED_SHOWN)}
            onChange={(i, next) => {
              const was = feedShown[i];
              setFeed((list) => (list ? list.map((x) => (x === was ? next : x)) : list));
            }}
            emptyText={feedSettings.kinds.length
              ? t('Nothing new yet. When friends post photos, ride, earn badges or share trails, it shows here.')
              : t('Everything is switched off in Customize.')}
          />
          {feedShown.length > FEED_SHOWN ? (
            <HeadLink title={feedAll ? t('Show Less') : t('Show {n} More', { n: feedShown.length - FEED_SHOWN })} onPress={() => setFeedAll(!feedAll)} />
          ) : null}
        </>
      )}
    </Block>
  ) : null;

  const pastBlock = past.shown.length ? (
    <Block title={t('Past Rides')}>
      <RowGroup>
        {past.shown.map((m) => swipeRow(m, <RideRow ride={m.rides} note={t(m.rides.status === 'cancelled' ? 'Cancelled' : 'Ended')} />))}
      </RowGroup>
      {past.hidden ? (
        <ProLock
          feature="ride_history"
          title={past.hidden === 1 ? t('See 1 Older Ride') : t('See {n} Older Rides', { n: past.hidden })}
          detail={t('Free shows your last {n}. They’re all saved.', { n: past.shown.length })}
        />
      ) : null}
    </Block>
  ) : null;

  const toolkitBlock = session ? (
    <Block title={t('Your Toolkit')}>
      <Toolkit tools={tools} columns={4} />
    </Block>
  ) : null;

  const sheets = (
    <>
      <CreateSheet visible={creating} onClose={() => setCreating(false)} signedIn={!!session} quota={session ? createQuota(ent) : null} canEvents={can('create_events')} />
      <CustomizeHomeSheet visible={customizing} layout={homeLayout} onClose={() => setCustomizing(false)} onSave={saveLayout} />
      <RadiusSheet visible={radiusOpen} radius={radius ?? 0} located={located} onPick={pickRadius} onClose={() => setRadiusOpen(false)} />
      {activitiesOn ? (
        <ActivitySheet
          visible={activityOpen}
          activity={activity}
          onPick={(id) => {
            setActivityOpen(false);
            setActivity(id);
          }}
          onClose={() => setActivityOpen(false)}
        />
      ) : null}
      {session && feedOn ? (
        <FeedSheet
          visible={feedOpen}
          settings={feedSettings}
          onClose={() => setFeedOpen(false)}
          onSave={async (s) => {
            await saveFeedSettings(s);
            setFeedSettings(s);
            homeFeed(20).then(setFeed).catch(() => {});
          }}
        />
      ) : null}
      {session ? <InvitePromo active={focused && tour.checked && !tour.mode} /> : null}
      <WelcomeTour mode={tour.mode} onClose={tour.hide} />
    </>
  );

  const blocks: Record<HomeSection, ReactNode> = {
    out: outBlock,
    next: session ? nextBlock : null,
    group: groupBlock,
    feed: feedBlock,
    public: publicBlock,
    places: placesBlock,
    toolkit: toolkitBlock,
    past: pastBlock,
  };
  // Signed out, Public Rides Near You is what there is to see, whatever the layout says.
  const sections = session ? shownSections(homeLayout) : (['public'] as HomeSection[]);
  const sectionList = sections.map((id) => (blocks[id] ? <View key={id}>{blocks[id]}</View> : null));
  const customize = session ? (
    <Pressable accessibilityRole="button" onPress={() => setCustomizing(true)} style={({ pressed }) => [styles.customize, pressed && { opacity: 0.8 }]}>
      <Icon name="sliders" size={18} color={Colors.text} />
      <Text style={styles.customizeText}>{t('Customize Home')}</Text>
    </Pressable>
  ) : null;

  // On a tablet in landscape (or a wide window) Solo Ride, Join, Start and Events stay on the left
  // and the rider's sections sit beside them, instead of one long column.
  return (
    <>
      <Screen top hero={hero} width={layout.expanded ? 'wide' : 'readable'}>
        <View style={{ gap: 28 }}>
          {layout.expanded ? (
            <View style={styles.columns}>
              <View style={styles.column}>
                {actions}
                {customize}
              </View>
              <View style={[styles.column, { paddingTop: Spacing.two }]}>
                {sectionList}
                {session ? <FoundUsCard /> : null}
              </View>
            </View>
          ) : (
            <>
              {actions}
              {sectionList}
              {/* One-time "How did you find us?" sits under the rider's own sections, never over the main actions. */}
              {session ? <FoundUsCard /> : null}
              {customize}
            </>
          )}
          <ErrorText error={error} />
          {/* The app's version and build number, small at the very bottom (phone apps only). */}
          {versionLine ? <Text style={styles.version} accessibilityLabel={t('Version {v}', { v: versionLine })}>{t('Version {v}', { v: versionLine })}</Text> : null}
        </View>
      </Screen>
      {sheets}
    </>
  );
}

/** A home screen section: title (and a link or chip), then its content. */
function Block({ title, right, children }: { title: string; right?: ReactNode; children: ReactNode }) {
  return (
    <View style={{ gap: 12 }}>
      <SectionHead title={title} right={right} />
      {children}
    </View>
  );
}

const roleLabel = (role: RideMember['role']) =>
  ({ organizer: 'You Organize', co_organizer: 'Co-Organizer', leader: 'You Lead', sweep: 'Tail Gunner', rider: 'Going' })[role];

const styles = themedStyles(() => ({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: Spacing.one },
  logo: { width: 150, height: 52 },
  topRight: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  avatar: { width: 42, height: 42, borderRadius: 21, borderWidth: 1, borderColor: 'rgba(230,194,122,0.5)', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  heroInner: { flex: 1, width: '100%', alignSelf: 'center', paddingHorizontal: Spacing.three },
  hello: { color: ON_MAP, fontFamily: font(700), fontSize: 26, lineHeight: 31, textShadowColor: 'rgba(0,0,0,0.6)', textShadowRadius: 8 },
  customize: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 50, borderRadius: 14,
    borderWidth: 1.5, borderColor: Colors.tileEdge, backgroundColor: Colors.backgroundElement,
  },
  customizeText: { color: Colors.text, fontFamily: font(700), fontSize: 15.5 },
  columns: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.five },
  column: { flex: 1, minWidth: 0, gap: 28 },
  live: {
    gap: 6, borderRadius: 22, borderWidth: 2, borderColor: Colors.accent, padding: 16, backgroundColor: Home.panel,
    boxShadow: '0px 14px 30px -14px rgba(229, 38, 46, 0.6)',
  },
  liveTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  liveDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: Colors.accent },
  liveKicker: { color: Colors.accent, fontFamily: font(700), fontSize: 14 },
  liveName: { color: Colors.text, fontFamily: font(800, 'display'), fontSize: 30, lineHeight: 33 },
  liveButton: {
    marginTop: 6, minHeight: 56, borderRadius: 14, backgroundColor: Colors.accent, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9,
  },
  liveButtonText: { color: '#fff', fontFamily: font(700, 'display'), fontSize: 20 },
  version: { color: Home.muted, fontFamily: font(500), fontSize: 12, lineHeight: 16, textAlign: 'center', opacity: 0.7, marginTop: -12 },
  nudge: {
    flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: Radius.card, padding: 14, borderLeftWidth: 4, borderLeftColor: Colors.sky,
    backgroundColor: Home.panel,
  },
}));
