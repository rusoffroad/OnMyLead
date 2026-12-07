import { router, useFocusEffect, type Href } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Linking, Platform, Pressable, Switch, Text, TextInput, View } from 'react-native';

import { BadgeStrip } from '@/components/badge-strip';
import { Icon } from '@/components/icon';
import { MenuGroup, MenuRow, MenuSearch } from '@/components/menu';
import { usePermissions } from '@/hooks/use-permissions';
import { RiderPhoto } from '@/components/rider-photo';
import { ThemedText } from '@/components/themed-text';
import { Button, Choice, ErrorText, Screen } from '@/components/ui';
import { Colors, font, Radius, RideColors, Spacing, themedStyles } from '@/constants/theme';
import { initialOf } from '@/core/profile';
import { type MyBadges } from '@/core/badges';
import { MAPS_APP_LABEL, mapsAppsFor, type MapsPreference } from '@/core/directions';
import { describeAppearance } from '@/core/appearance';
import { describeLanguage, languageByCode } from '@/core/i18n';
import { BATTERY_PLANS } from '@/core/battery';
import { AUTO_VOICE } from '@/core/voice';
import { settingsSummary } from '@/core/notifications';
import { planHeadline } from '@/core/pro';
import { formatBytes } from '@/core/offline-maps';
import { shareEndText } from '@/core/sharing';
import { setAndroidAdMeasurement, useAdMeasurement } from '@/lib/ad-tracking';
import { deleteMyAccount, myActiveShares, myRideName } from '@/lib/api';
import { useAppSettings, useFlag } from '@/lib/app-settings';
import { referralsSwitchedOn } from '@/core/referrals';
import { fetchMyBadges } from '@/lib/badges';
import { useAppearance } from '@/lib/appearance';
import { useBatteryMode } from '@/lib/battery';
import { useVoiceChoice } from '@/lib/voice';
import { useBlocks } from '@/lib/blocks';
import { confirmAsync } from '@/lib/confirm';
import { setMapsPreference, useMapsPreference } from '@/lib/directions';
import { useEntitlements } from '@/lib/entitlements';
import { useNotificationSettings } from '@/lib/notification-settings';
import { useOfflineMaps } from '@/lib/offline-maps';
import { loadTrails, useLocalTrails } from '@/lib/nav-trails';
import { PARK_TRAILS_KEY, RIDER_TRAILS_KEY } from '@/hooks/use-trail-map';
import { useRememberedToggle } from '@/hooks/use-remembered-toggle';
import { useFollowMePref } from '@/hooks/use-follow-me';
import { useEdgeZoomPref } from '@/hooks/use-edge-zoom';
import { useKeepCenteredPref } from '@/hooks/use-keep-centered';
import { DotSizeChoice, DotStyleChoice } from '@/components/trail-map-overlay';
import { useIntersectionZoomPref } from '@/hooks/use-intersection-zoom';
import { RIDER_TRAIL_INK } from '@/core/nav-trails';
import { signOut, useSession } from '@/lib/session';
import { setSocialProfileShown, syncSocialProfile } from '@/lib/social-profile';
import { socialSetting, type SocialProfile } from '@/core/social-profile';
import { useMusicControlsSetting } from '@/hooks/use-music-controls';
import { nearbyAvailable, useBluetoothSharingSetting } from '@/lib/nearby';
import { radioAvailable, useRadio } from '@/lib/radio';
import { HELP_CENTER_DISPLAY, HELP_CENTER_TITLE } from '@/core/help-link';
import { openHelpCenter } from '@/lib/help-center';
import { musicAvailable } from '@/lib/music';
import { syncSettingsNow, useSyncStatus, useSyncSummary } from '@/lib/settings-sync';
import { backupMapWaypointsNow } from '@/lib/map-waypoints';
import { backupTrailsNow } from '@/lib/trail-backup';
import { t, useLanguage } from '@/lib/i18n';
import { requirePro } from '@/lib/pro';
import { ProTag } from '@/components/pro-tag';

/**
 * The You tab: everything that isn't a ride, in one place and in plain groups. Your name up top,
 * then your gear, the tools you reach for on the trail, settings, and the account at the bottom.
 */
export default function You() {
  // Settings search (redesign stage 4): type to narrow every section to the rows that match.
  const [query, setQuery] = useState('');
  const searching = query.trim().length > 0;
  const { session, loading } = useSession();
  const ads = useAdMeasurement();
  const permissions = usePermissions();
  const [rideName, setRideName] = useState<string | null>(null);
  /** When the rider's personal share ends (epoch ms; far off for "until I turn it off"), or null when not sharing. */
  const [sharingUntil, setSharingUntil] = useState<number | null>(null);
  const [sharingCheckedAt, setSharingCheckedAt] = useState(0);
  const [directionsOpen, setDirectionsOpen] = useState(false);
  const notifications = useNotificationSettings();
  const mapsPref = useMapsPreference();
  const batteryMode = useBatteryMode();
  const syncLine = useSyncSummary();
  const syncAvailable = useSyncStatus().available;
  const { appearance } = useAppearance();
  const language = useLanguage();
  const voiceChoice = useVoiceChoice();
  const { ent, can } = useEntitlements();
  const tripsOn = useFlag('trip_planner');
  const referralsOn = referralsSwitchedOn(useAppSettings().settings.flags);
  const starlinkOn = useFlag('starlink');
  const offlineMaps = useOfflineMaps();
  const navOn = useFlag('nav_mode');
  const musicFlag = useFlag('music_controls');
  const [musicMine, setMusicMine] = useMusicControlsSetting();
  const bluetoothFlag = useFlag('bluetooth_sharing');
  const [bluetoothMine, setBluetoothMine] = useBluetoothSharingSetting();
  // Bluetooth Sharing is Pro (2.1). On Free the switch still runs the relay and the safety alerts.
  const bluetoothPro = can('bluetooth_sharing');
  // Radio Sharing (a Meshtastic radio): only when the Admin switch is on (it starts off).
  const radioFlag = useFlag('radio_sharing');
  const radio = useRadio();
  const { trails: myTrails } = useLocalTrails();
  const [riderTrails, , setRiderTrails] = useRememberedToggle(RIDER_TRAILS_KEY, true);
  const [parkTrails, , setParkTrails] = useRememberedToggle(PARK_TRAILS_KEY, true);
  const [followMe, setFollowMe] = useFollowMePref();
  const [intersectionZoom, setIntersectionZoom] = useIntersectionZoomPref();
  const [edgeZoom, setEdgeZoom] = useEdgeZoomPref();
  const [keepCentered, setKeepCentered] = useKeepCenteredPref();
  useEffect(() => {
    loadTrails();
  }, []);
  const blocks = useBlocks();
  const [social, setSocial] = useState<SocialProfile | null>(null);
  const [socialBusy, setSocialBusy] = useState(false);
  const [socialError, setSocialError] = useState<string | null>(null);
  const [badges, setBadges] = useState<MyBadges | null>(null);
  // A different account (or none) must not see the last rider's name.
  const uid = session?.user.id;
  const [shownFor, setShownFor] = useState(uid);
  if (shownFor !== uid) {
    setShownFor(uid);
    setRideName(null);
    setSocial(null);
    setSharingUntil(null);
    setBadges(null);
  }

  useFocusEffect(
    useCallback(() => {
      if (!session) return;
      myRideName().then(setRideName).catch(() => setRideName(null));
      // A personal share can run for days, so the row below says so every time the tab shows.
      myActiveShares()
        .then((all) => {
          const ends = all.filter((x) => x.scope === 'personal').map((x) => Date.parse(x.expires_at!));
          setSharingUntil(ends.length ? Math.max(...ends) : null);
          setSharingCheckedAt(Date.now());
        })
        .catch(() => setSharingUntil(null));
      // Keeps the name and photo from their Apple, Google or Facebook sign-in up to date.
      syncSocialProfile().then(setSocial).catch(() => {});
      // Your rank and badges, brought up to date by the server each time the tab shows.
      fetchMyBadges().then(setBadges).catch(() => {});
    }, [session]),
  );

  async function toggleSocial(on: boolean) {
    setSocialBusy(true);
    setSocialError(null);
    try {
      setSocial(await setSocialProfileShown(on));
    } catch {
      setSocialError(t('That didn’t save. Check your connection and try again.'));
    } finally {
      setSocialBusy(false);
    }
  }

  if (loading) return <Screen><View /></Screen>;

  const offlineSummary = offlineMaps.length
    ? `${offlineMaps.length === 1 ? t('1 map') : t('{n} maps', { n: offlineMaps.length })}, ${formatBytes(offlineMaps.reduce((n, m) => n + m.bytes, 0))}`
    : t('For riding with no signal');
  const subscriptionSummary = ent.switchedOn ? planHeadline(ent) : t('Pro, Restore Purchases and Promo Codes');
  const blockedSummary = blocks.list.length
    ? `${blocks.list.length === 1 ? t('1 rider') : t('{n} riders', { n: blocks.list.length })}. ${t('They aren’t told.')}`
    : t('Riders whose messages you don’t see');
  const directionsSummary = mapsPref === 'ask' ? t('Ask each time') : MAPS_APP_LABEL[mapsPref];
  const needsAccount = (href: Parameters<typeof router.push>[0]) => () => router.push(session ? href : '/sign-in');

  return (
    <Screen>
      {session ? (
        <>
          <Identity userId={uid} name={rideName} plan={ent.switchedOn ? planHeadline(ent) : null} />
          {badges ? <BadgeStrip mine={badges} /> : null}
        </>
      ) : (
        <View style={styles.signedOut}>
          <ThemedText type="subtitle">{t('Ride with Your Crew')}</ThemedText>
          <ThemedText themeColor="textSecondary">{t('Sign in to create rides, save your Garage and keep your riding groups.')}</ThemedText>
          <Button title={t('Sign In or Create a Free Account')} onPress={() => router.push('/sign-in?mode=create')} />
        </View>
      )}

      <View style={styles.search}>
        <Icon name="search" size={18} color={Colors.textSecondary} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder={t('Search Settings')}
          placeholderTextColor={Colors.textSecondary}
          accessibilityLabel={t('Search Settings')}
          autoCorrect={false}
          autoCapitalize="none"
          returnKeyType="search"
          style={styles.searchInput}
        />
        {searching ? (
          <Pressable accessibilityRole="button" accessibilityLabel={t('Clear Search')} hitSlop={10} onPress={() => setQuery('')}>
            <Icon name="close" size={18} color={Colors.textSecondary} />
          </Pressable>
        ) : null}
      </View>

      <MenuSearch.Provider value={query}>
      {session && ent.accountType === 'admin' ? (
        // Admin only: first in the list so Chris doesn't scroll past every setting to reach it.
        <MenuGroup>
          <MenuRow
            icon="lock"
            color={Colors.accent}
            title={t('Admin Dashboard')}
            detail={Platform.OS === 'web' ? t('Users, rides, reports and settings') : t('Opens onmylead.com/admin')}
            onPress={() => (Platform.OS === 'web' ? router.push('/admin') : Linking.openURL('https://onmylead.com/admin'))}
          />
        </MenuGroup>
      ) : null}

      <MenuGroup title={t('Your Gear')}>
        <MenuRow icon="machine" color={Colors.accent} title={t('Garage')} keywords="machines vehicles fuel" detail={t('Your machines, mods and fuel range')} onPress={needsAccount('/garage')} />
        {tripsOn ? (
          <MenuRow icon="checklist" color={RideColors.green} title={t('Trip Planner')} detail={t('Packing lists you tick off and reuse')} onPress={needsAccount('/trips')} right={can('trip_planner') ? undefined : <ProTag feature="trip_planner" />} />
        ) : null}
        {starlinkOn ? (
          <MenuRow icon="dish" color={RideColors.yellow} title="Starlink" detail={t('Your dish, your plan and battery run time')} onPress={() => router.push('/starlink')} right={can('starlink') ? undefined : <ProTag feature="starlink" />} />
        ) : null}
      </MenuGroup>

      <MenuGroup title={t('Maps')}>
        {navOn ? (
          <MenuRow icon="map" color={RIDER_TRAIL_INK} title={t('Solo Ride')} detail={myTrails.length ? `${t('Your offroad map')}. ${myTrails.length === 1 ? t('1 trail') : t('{n} trails', { n: myTrails.length })}` : t('Your offroad map: trails, record, draw')} onPress={() => router.push('/nav')} />
        ) : null}
        <MenuRow icon="map" color={Colors.sky} title={t('Offline Maps')} keywords="download no signal no service" detail={offlineSummary} onPress={() => router.push('/maps')} />
        <MenuRow
          icon="map"
          color={RIDER_TRAIL_INK}
          title={t('Rider Trails on Maps')}
          detail={riderTrails ? t('Showing trails riders mapped and shared, as blue dashed lines') : t('Hidden. Only agency and OpenStreetMap trails show')}
          right={
            <Switch
              value={riderTrails}
              onValueChange={setRiderTrails}
              trackColor={{ true: Colors.sky, false: Colors.backgroundSelected }}
              thumbColor="#FFFFFF"
              {...({ activeThumbColor: '#FFFFFF' } as object)}
              accessibilityLabel={t('Rider Trails on Maps')}
            />
          }
        />
        <MenuRow
          icon="map"
          color={Colors.sky}
          title={t('Park Trails on Maps')}
          detail={parkTrails ? t('Showing the trails of offroad parks, colored by the park’s level') : t('Hidden. Offroad park trails stay off every map')}
          right={
            <Switch
              value={parkTrails}
              onValueChange={setParkTrails}
              trackColor={{ true: Colors.sky, false: Colors.backgroundSelected }}
              thumbColor="#FFFFFF"
              {...({ activeThumbColor: '#FFFFFF' } as object)}
              accessibilityLabel={t('Park Trails on Maps')}
            />
          }
        />
      </MenuGroup>

      <MenuGroup title={t('Your Dot on the Map')}>
        <MenuRow
          icon="follow"
          color={Colors.sky}
          title={t('Follow Me on Maps')}
          detail={followMe ? t('The map keeps your dot in view in Group Ride and Solo Ride') : t('Off. The map stays where you put it')}
          right={
            <Switch
              value={followMe}
              onValueChange={setFollowMe}
              trackColor={{ true: Colors.sky, false: Colors.backgroundSelected }}
              thumbColor="#FFFFFF"
              {...({ activeThumbColor: '#FFFFFF' } as object)}
              accessibilityLabel={t('Follow Me on Maps')}
            />
          }
        />
        <MenuRow icon="locate" color={Colors.sky} title={t('Dot Style')} keywords="my dot icon" detail={t('How your own dot looks on the map.')}>
          <DotStyleChoice />
        </MenuRow>
        <MenuRow icon="locate" color={Colors.sky} title={t('Dot Size')} detail={t('How big your own dot is on the map.')} right={<DotSizeChoice />} />
        <MenuRow
          icon="locate"
          color={Colors.sky}
          title={t('Keep Me Centered')}
          detail={keepCentered ? t('Your dot stays in the middle of the map, even as you zoom') : t('Off. Your dot moves freely until it nears the edge')}
          right={
            <Switch
              value={keepCentered}
              onValueChange={setKeepCentered}
              trackColor={{ true: Colors.sky, false: Colors.backgroundSelected }}
              thumbColor="#FFFFFF"
              {...({ activeThumbColor: '#FFFFFF' } as object)}
              accessibilityLabel={t('Keep Me Centered')}
            />
          }
        />
        <MenuRow
          icon="locate"
          color={Colors.sky}
          title={t('Zoom Out at the Edge')}
          detail={keepCentered ? t('Works when Keep Me Centered is off') : edgeZoom ? t('While following you, the map zooms out once as your dot nears the edge, then slides along') : t('Off. The map slides along without zooming out')}
          right={
            <Switch
              value={edgeZoom}
              disabled={keepCentered}
              onValueChange={setEdgeZoom}
              trackColor={{ true: Colors.sky, false: Colors.backgroundSelected }}
              thumbColor="#FFFFFF"
              {...({ activeThumbColor: '#FFFFFF' } as object)}
              accessibilityLabel={t('Zoom Out at the Edge')}
            />
          }
        />
        <MenuRow
          icon="turn"
          color={Colors.sky}
          title={t('Zoom In at Intersections')}
          detail={intersectionZoom ? t('While following you, the map zooms in as you reach a junction, then back out') : t('Off. The map keeps its zoom at junctions')}
          right={
            <Switch
              value={intersectionZoom}
              onValueChange={setIntersectionZoom}
              trackColor={{ true: Colors.sky, false: Colors.backgroundSelected }}
              thumbColor="#FFFFFF"
              {...({ activeThumbColor: '#FFFFFF' } as object)}
              accessibilityLabel={t('Zoom In at Intersections')}
            />
          }
        />
      </MenuGroup>

      <MenuGroup title={t('Riding')}>
        <MenuRow icon="pin" color={Colors.sky} title={t('Share My Location')} keywords="family live location" detail={sharingUntil != null ? t('Sharing now, {until}. Tap to stop', { until: shareEndText(sharingUntil, sharingCheckedAt) }) : t('With chosen riders or family, for as long as you pick')} onPress={needsAccount('/share')} />
        <MenuRow
          icon="battery"
          color={batteryMode === 'best' ? RideColors.green : RideColors.yellow}
          title={t('Battery Saver')} keywords="power battery life"
          detail={`${t(BATTERY_PLANS[batteryMode].label)}. ${t(BATTERY_PLANS[batteryMode].short)}`}
          onPress={() => router.push('/battery')}
        />
        {Platform.OS !== 'web' ? (
          <MenuRow
            icon="tilt"
            color={RideColors.green}
            title={t('Tilt and Crash Alert')} keywords="crash rollover angle"
            detail={t('Roll and pitch meter, tilt warnings, and an alert to your group after a crash')}
            onPress={() => router.push('/tilt')}
          />
        ) : null}
        <MenuRow
          icon="voice"
          color={Colors.sky}
          title={t('Voice')} keywords="speak read aloud spoken alerts"
          detail={voiceChoice === AUTO_VOICE ? t('Automatic. The most natural voice on this device reads Group Ride alerts') : t('Your pick reads Group Ride alerts')}
          onPress={() => router.push('/voice')}
        />
        {musicAvailable && musicFlag ? (
          <MenuRow
            icon="music"
            color={Colors.sky}
            title={t('Music Controls')}
            detail={musicMine ? t('A Music button in Group Ride and Solo Ride: play, pause, skip and volume') : t('Hidden. Turn it on for a Music button in Group Ride and Solo Ride')}
            right={
              <Switch
                value={musicMine}
                onValueChange={setMusicMine}
                trackColor={{ true: Colors.sky, false: Colors.backgroundSelected }}
                thumbColor="#FFFFFF"
                {...({ activeThumbColor: '#FFFFFF' } as object)}
                accessibilityLabel={t('Music Controls')}
              />
            }
          />
        ) : null}
        {nearbyAvailable && bluetoothFlag ? (
          <MenuRow
            icon="bluetooth"
            color={Colors.sky}
            title={t('Bluetooth Sharing')}
            onPress={bluetoothPro ? undefined : () => requirePro('bluetooth_sharing')}
            detail={!bluetoothMine
              ? t('Off. Turn it on to keep sharing with nearby riders when there is no service')
              : bluetoothPro
                ? t('With no service, Group Ride passes spots and alerts to nearby riders on your ride')
                : t('With no service, your phone passes alerts along for your group and sends EMERGENCY. Spots and messages over Bluetooth are Pro.')}
            right={
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <ProTag feature="bluetooth_sharing" />
                <Switch
                  value={bluetoothMine}
                  onValueChange={setBluetoothMine}
                  trackColor={{ true: Colors.sky, false: Colors.backgroundSelected }}
                  thumbColor="#FFFFFF"
                  {...({ activeThumbColor: '#FFFFFF' } as object)}
                  accessibilityLabel={t('Bluetooth Sharing')}
                />
              </View>
            }
          />
        ) : null}
        {nearbyAvailable && radioAvailable && bluetoothFlag && radioFlag ? (
          <MenuRow
            icon="signal"
            color={Colors.sky}
            title={t('Radio Sharing')}
            detail={radio.saved
              ? t('Paired with {name}', { name: radio.name || radio.saved.name })
              : t('Pair your Meshtastic radio for miles of range with no service')}
            onPress={() => router.push('/radio' as Href)}
          />
        ) : null}
      </MenuGroup>

      <MenuGroup title={t('App')}>
        <MenuRow icon="theme" color={Colors.sky} title={t('Appearance')} keywords="dark mode light theme colors color blind" detail={describeAppearance(appearance, t)} onPress={() => router.push('/appearance')} />
        <MenuRow
          icon="globe"
          color={Colors.sky}
          title={t('Language')} keywords="translate"
          detail={`${languageByCode(language.language).flag} ${describeLanguage(language.choice, language.language, t('Match Phone'))}`}
          onPress={() => router.push('/language' as Href)}
        />
        {session ? (
          <MenuRow icon="bell" color={RideColors.sweep} title={t('Notifications')} keywords="alerts push sounds quiet hours" detail={settingsSummary(notifications)} onPress={() => router.push('/notifications')} />
        ) : null}
        {session ? (
          <MenuRow
            icon="lock"
            color={permissions.attention.length ? RideColors.yellow : RideColors.green}
            title={t('Permissions')}
            keywords="location bluetooth camera photos motion"
            detail={!permissions.rows
              ? t('Location, Bluetooth, notifications and more')
              : permissions.attention.length === 0
                ? t('Everything a group ride needs is allowed')
                : permissions.attention.length === 1
                  ? t('1 permission needs your OK. Tap to fix it')
                  : t('{n} permissions need your OK. Tap to fix them', { n: permissions.attention.length })}
            onPress={() => router.push('/permissions' as Href)}
          />
        ) : null}
        {session ? (
          <MenuRow
            icon="turn"
            color={RideColors.green}
            title={t('Directions')}
            keywords="apple maps google maps waze navigate"
            detail={t('Navigate opens: {app}', { app: directionsSummary })}
            onPress={() => setDirectionsOpen(!directionsOpen)}
            right={<ThemedText type="small" style={{ color: Colors.sky, fontWeight: 600 }}>{directionsOpen ? t('Done') : t('Change')}</ThemedText>}>
            {directionsOpen ? (
              <Choice
                value={mapsPref}
                onChange={setMapsPreference}
                options={[
                  { value: 'ask' as MapsPreference, label: t('Ask Each Time') },
                  ...mapsAppsFor(Platform.OS).map((a) => ({ value: a as MapsPreference, label: MAPS_APP_LABEL[a] })),
                ]}
              />
            ) : null}
          </MenuRow>
        ) : null}
          {session && syncAvailable ? (
            <MenuRow
              icon="sync"
              color={Colors.sky}
              title={t('Sync Across Devices')} keywords="backup tablet website"
              detail={syncLine}
              onPress={() => {
                if (!requirePro('sync')) return;
                syncSettingsNow();
                backupTrailsNow();
                backupMapWaypointsNow();
              }}
              right={can('sync') ? <ThemedText type="small" style={{ color: Colors.sky, fontWeight: 600 }}>{t('Sync Now')}</ThemedText> : <ProTag feature="sync" />}
            />
          ) : null}
      </MenuGroup>

      {session ? (
        <MenuGroup title={t('Plan and Privacy')}>
          <MenuRow icon="star" color={RideColors.yellow} title={t('Subscription')} keywords="pro billing restore purchases promo code cancel plan" detail={subscriptionSummary} onPress={() => router.push('/subscription')} />
          {referralsOn ? (
            <MenuRow icon="addFriend" color={Colors.accent} title={t('Invite Friends')} detail={t('You both get 50% off Pro Annual when they finish a ride')} onPress={() => router.push('/invite-friends')} />
          ) : null}
          <MenuRow icon="block" color={Colors.danger} title={t('Blocked Riders')} keywords="block unblock" detail={blockedSummary} onPress={() => router.push('/blocked')} />
          {/* Ad measurement for OnMyLead's own ads (lib/ad-tracking.ts). iPhone and iPad: Apple's
              Allow Apps to Request to Track decides, so this opens Settings. Android: this switch. */}
          {Platform.OS === 'ios' ? (
            <MenuRow
              icon="lock"
              color={Colors.textSecondary}
              title={t('Ad Measurement')}
              detail={ads.consent === 'granted' ? t('On. Meta and TikTok learn when an ad brought you here. Tap to change in Settings') : t('Off. Tap to change in Settings')}
              onPress={() => Linking.openSettings()}
            />
          ) : Platform.OS === 'android' ? (
            <MenuRow
              icon="lock"
              color={Colors.textSecondary}
              title={t('Ad Measurement')}
              detail={ads.androidOn ? t('On. Meta and TikTok learn when an ad brought you here. Never your location, rides or messages') : t('Off. Nothing is sent to ad networks')}
              right={
                <Switch
                  value={ads.androidOn}
                  onValueChange={setAndroidAdMeasurement}
                  trackColor={{ true: Colors.sky, false: Colors.backgroundSelected }}
                  thumbColor="#FFFFFF"
                  accessibilityLabel={t('Ad Measurement')}
                />
              }
            />
          ) : null}
        </MenuGroup>
      ) : null}

      {session ? (
        <>
          <MenuGroup title={t('Account')}>
            <MenuRow icon="person" title={t('Email')} detail={`${session.user.email ?? t('No email on this account')}. ${t('Only you see this.')}`} />
            {social ? (
              <MenuRow
                icon="people"
                color={Colors.sky}
                title={socialSetting(social).title}
                detail={t(socialSetting(social).detail)}
                right={
                  <Switch
                    value={social.shown}
                    disabled={socialBusy}
                    onValueChange={toggleSocial}
                    trackColor={{ true: Colors.sky, false: Colors.backgroundSelected }}
                    thumbColor="#FFFFFF"
                    {...({ activeThumbColor: '#FFFFFF' } as object)}
                    accessibilityLabel={socialSetting(social).title}
                  />
                }
              />
            ) : null}
          </MenuGroup>
          <ErrorText error={socialError} />
        </>
      ) : null}

      <MenuGroup title={t('Help')}>
        <MenuRow
          icon="book"
          color={Colors.sky}
          title={HELP_CENTER_TITLE}
          detail={t('Step-by-step instructions for every feature, at {site}', { site: HELP_CENTER_DISPLAY })}
          onPress={() => openHelpCenter()}
          right={<Icon name="external" size={18} color={Colors.sky} />}
        />
        <MenuRow icon="map" color={Colors.accent} title={t('Take the Tour')} detail={t('A quick look at what OnMyLead can do')} onPress={() => router.push('/tour')} />
        {session ? (
          <MenuRow icon="flagged" color={Colors.danger} title={t('Report a Rider')} detail={t('Harassment, threats or abuse. Goes to the OnMyLead team')} onPress={() => router.push('/report-rider')} />
        ) : null}
        <MenuRow icon="wrench" color={Colors.accent} title={t('Report a Bug')} detail={t('Something not working? Send it with a screenshot')} onPress={() => router.push('/contact?topic=problem')} />
        <MenuRow icon="mail" color={Colors.sky} title={t('Contact Us')} detail={t('An idea, a billing question or anything else')} onPress={() => router.push('/contact')} />
        <MenuRow icon="checklist" color={Colors.textSecondary} title={t('Help and Support')} detail={t('Quick answers to common questions')} onPress={() => router.push('/support')} />
      </MenuGroup>

      </MenuSearch.Provider>

      {searching ? (
        <MenuGroup>
          <MenuRow
            icon="book"
            color={Colors.sky}
            title={t('Not Here? Search the Help Center')}
            detail={t('Step-by-step instructions for every feature, at {site}', { site: HELP_CENTER_DISPLAY })}
            onPress={() => openHelpCenter()}
            right={<Icon name="external" size={18} color={Colors.sky} />}
          />
        </MenuGroup>
      ) : null}

      {session && !searching ? (
        <>
          <Button
            title={t('Sign Out')}
            kind="ghost"
            onPress={async () => {
              await signOut();
              router.replace('/');
            }}
          />
          <DeleteAccount />
        </>
      ) : null}

      <View style={styles.legal}>
        <Pressable accessibilityRole="link" hitSlop={8} onPress={() => router.push('/terms')}>
          <ThemedText type="small" themeColor="textSecondary" style={styles.legalLink}>{t('Terms')}</ThemedText>
        </Pressable>
        <Pressable accessibilityRole="link" hitSlop={8} onPress={() => router.push('/rider-agreement')}>
          <ThemedText type="small" themeColor="textSecondary" style={styles.legalLink}>{t('Safety Agreement')}</ThemedText>
        </Pressable>
        <Pressable accessibilityRole="link" hitSlop={8} onPress={() => router.push('/privacy')}>
          <ThemedText type="small" themeColor="textSecondary" style={styles.legalLink}>{t('Privacy')}</ThemedText>
        </Pressable>
        <Pressable accessibilityRole="link" hitSlop={8} onPress={() => router.push('/support')}>
          <ThemedText type="small" themeColor="textSecondary" style={styles.legalLink}>{t('Help')}</ThemedText>
        </Pressable>
      </View>
    </Screen>
  );
}

/** Who you are to the group: your pin as it shows on the map, your ride name and your plan. Tap to change the name. */
function Identity({ userId, name, plan }: { userId: string | undefined; name: string | null; plan: string | null }) {
  const picked = !!name;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={picked ? t('Your ride name is {name}. Change it or your profile picture', { name: name! }) : t('Pick your ride name and profile picture')}
      onPress={() => router.push('/ride-name')}
      style={({ pressed }) => [styles.identity, pressed && { backgroundColor: Colors.backgroundSelected }]}>
      <View style={styles.ring}>
        <RiderPhoto
          userId={userId}
          size={44}
          fallback={
            <View style={styles.dot}>
              <Text style={styles.initial}>{name ? initialOf(name) : '?'}</Text>
            </View>
          }
        />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={styles.name} numberOfLines={1}>{picked ? name : name === '' ? t('Pick Your Ride Name') : ' '}</Text>
        <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
          {picked ? t('Your name and picture. Tap to change') : t('Other riders see you as Rider until you do')}
        </ThemedText>
        {plan ? <ThemedText type="small" style={{ color: Colors.sky, fontWeight: 700 }}>{plan}</ThemedText> : null}
      </View>
    </Pressable>
  );
}

/**
 * Apple requires an in-app way to delete an account. It is deleted on the spot and the rider is
 * signed out; a Pro subscription is billed by Apple and is cancelled there.
 */
function DeleteAccount() {
  const [state, setState] = useState<'idle' | 'busy' | 'sent' | 'off'>('idle');
  const [error, setError] = useState<string | null>(null);

  const ask = async () => {
    const ok = await confirmAsync(
      t('Delete Your Account?'),
      t('Your account, rides you organize, Garage, trips and groups will be permanently deleted. Rides you organize are removed for everyone on them. This can’t be undone. If you pay for Pro, cancel it in your Apple subscriptions too.'),
      t('Delete Account'),
    );
    if (!ok) return;
    setState('busy');
    setError(null);
    try {
      if ((await deleteMyAccount()) === 'deleted') {
        await signOut().catch(() => {});
        router.replace('/');
        return;
      }
      setState('sent');
    } catch (e) {
      const message = (e as Error).message;
      if (/request_account_deletion|schema cache|does not exist/i.test(message)) setState('off');
      else {
        setState('idle');
        setError(`${t('Couldn’t send that.')} ${message}`);
      }
    }
  };

  if (state === 'sent' || state === 'off') {
    return (
      <View style={styles.deleteNote} accessibilityLiveRegion="polite">
        <ThemedText style={{ fontWeight: 600 }}>{state === 'sent' ? t('Deletion Requested') : t('Not Switched On Yet')}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {state === 'sent'
            ? t('Your account and its data will be deleted within 7 days. If you pay for OnMyLead Pro, cancel it in your Apple subscriptions so you aren’t billed again.')
            : t('Account deletion starts working with the next server update.')}
        </ThemedText>
      </View>
    );
  }
  return (
    <View style={{ gap: Spacing.two }}>
      <ErrorText error={error} />
      <Button title={t('Delete Account')} kind="ghost" loading={state === 'busy'} onPress={ask} style={styles.deleteButton} />
    </View>
  );
}

const styles = themedStyles(() => ({
  search: {
    flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingHorizontal: 14,
    borderRadius: Radius.card, backgroundColor: Colors.backgroundElement,
  },
  searchInput: { flex: 1, minHeight: 44, color: Colors.text, fontFamily: font(500), fontSize: 17, outlineStyle: 'none' } as object,
  identity: {
    flexDirection: 'row', alignItems: 'center', gap: Spacing.three, borderRadius: Radius.card, padding: Spacing.three,
    backgroundColor: Colors.backgroundElement,
  },
  ring: { width: 64, height: 64, borderRadius: 32, borderWidth: 5, borderColor: RideColors.green, alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.background },
  dot: { width: 44, height: 44, borderRadius: 22, backgroundColor: RideColors.rider, alignItems: 'center', justifyContent: 'center' },
  initial: { color: '#fff', fontFamily: font(800), fontSize: 20 },
  name: { color: Colors.text, fontFamily: font(800, 'display'), fontSize: 32, lineHeight: 36 },
  signedOut: { gap: Spacing.two, padding: Spacing.three, borderRadius: Radius.card, backgroundColor: Colors.backgroundElement },
  legal: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: Spacing.four, rowGap: Spacing.two },
  legalLink: { fontSize: 13, textDecorationLine: 'underline' },
  deleteButton: { borderColor: Colors.danger },
  deleteNote: { gap: 4, padding: Spacing.three, borderRadius: Radius.card, backgroundColor: Colors.backgroundElement },
}));
