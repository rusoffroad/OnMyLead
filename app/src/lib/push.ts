/**
 * Push notifications (iOS and Android builds; the web has none, see push.web.ts).
 *
 * Each phone registers its device token with the backend; the notify-ride-message Edge
 * Function sends ride chat, rider status taps, ride changes and new riders, following each
 * rider's notification settings. While the app is open the in-app pop-up shows chat instead,
 * so those banners are suppressed then. Ride reminders are scheduled on the phone itself.
 * Tapping a notification opens the ride (Ride Mode for a live ride or a rider's status).
 *
 * Builds signed with a free Apple ID have no push entitlement: registering fails quietly and
 * riders still get the in-app pop-up.
 */
import * as Notifications from 'expo-notifications';
import { router, useRootNavigationState } from 'expo-router';
import { useEffect, useRef } from 'react';
import { AppState, Linking, Platform } from 'react-native';

import { planReminders } from '@/core/notifications';
import { tapData, tapTarget, type TapData } from '@/core/push-tap';
import { pushCallAt, SIREN_CHANNEL, SIREN_SOUND, unknownRider, type EmergencyCall } from '@/core/siren';
import { ackRideItems, myRides } from './api';
import { openGroupChat } from './group-chat';
import { markReadForPush, refreshInbox } from './inbox';
import { openDmWith } from './out-riding';
import { currentNotificationSettings } from './notification-settings';
import { refreshCurrentRide } from './current-ride';
import { loadSiren, noteRiderTap, tapTakenBack, onSirenSetting, raiseEmergency, setBackgroundSirenNotifier, silenceEmergency, sirenEnabled, sirenSignedOut, sirenSilenced, sirenWillSound, setSirenSilencedHook, type IncomingEmergency } from './siren';
import { supabase } from './supabase';

import { tc } from '@/core/i18n';
// Chat already pops up inside the app, so only the rest gets a banner while the app is open.
Notifications.setNotificationHandler({
  handleNotification: async (n) => {
    const data = tapData(n.request.content.data);
    // The saved silenced list and switch, whatever state the app is in.
    await loadSiren();
    // The siren switch as saved, not the default, before deciding (lib/siren).
    // An EMERGENCY while the app is open: the siren screen takes over (lib/siren), not a banner,
    // but only when the siren will really sound (not for an old or silenced one, or with it off).
    const call = emergencyFromPush(data);
    // On iPhone and iPad it stays in Notification Center without sound, so it's still there if the
    // screen locks before the rider looks. Not in the tray on Android, where the siren channel
    // would play its own siren over the app's.
    if (call && AppState.currentState !== 'background' && (await sirenWillSound(call, pushUser))) return { shouldShowBanner: false, shouldShowList: Platform.OS === 'ios', shouldPlaySound: false, shouldSetBadge: false };
    // On Android a push the server sent on the siren channel (its `siren` flag) plays the alarm if
    // it's posted at all, so the cases below keep it out of the tray there.
    const pushSiren = (data as { siren?: unknown } | undefined)?.siren === true;
    const androidSiren = Platform.OS === 'android' && pushSiren;
    // Already silenced here: in the list, without the siren sound coming back from the push.
    if (call && sirenSilenced(call.id!)) return { shouldShowBanner: false, shouldShowList: !androidSiren, shouldPlaySound: false, shouldSetBadge: false };
    // Open, but the in-app siren won't sound it (too old, an older call, or the switch just went
    // off): a banner without the push's own siren sound, which nothing here could silence.
    // A push with the plain sound (switch off, or the server's late or over call) still plays it.
    // (With the switch off here but the server not told yet, it still shows: an alert beats silence.)
    // Signed out, or the switch off here before the server heard, nothing in the app sounds it, so
    // it shows with its own sound even on the siren channel (an alert beats silence).
    if (call && AppState.currentState !== 'background') {
      // Shown even on Android's siren channel (the app and the server disagreeing, say a clock far
      // off, must never hide an EMERGENCY); silent there unless nothing in the app can sound it.
      return { shouldShowBanner: true, shouldShowList: true, shouldPlaySound: !pushSiren || sirenSignedOut() || !sirenEnabled(), shouldSetBadge: false };
    }
    // A group chat message for the chat that's already open shows there instead.
    const banner = data?.type !== 'message' && !(data?.type === 'group_message' && data.groupId === openGroupChat())
      && !(data?.type === 'direct_message' && data.userId === openDmWith());
    return { shouldShowBanner: banner, shouldShowList: true, shouldPlaySound: banner, shouldSetBadge: false };
  },
});

let registeredFor: string | null = null;
/** The signed-in rider, for the push handler (their own EMERGENCY never sounds here). Unlike
 * registeredFor it stays set while a failed registration waits to be tried again. */
let pushUser: string | null = null;
/** This phone's push token, once registered, so the siren switch can be sent with it. */
let myToken: string | null = null;

const isEmergency = (d: TapData | undefined) => d?.type === 'status' && (d as { status?: unknown }).status === 'emergency';

/**
 * Tells the server whether this phone wants the Emergency Siren as the sound of EMERGENCY pushes
 * (push_tokens.siren). Fails quietly until the server has the siren update; then pushes keep their
 * plain sound.
 */
let sirenSent = true;
/** What the server was last told (null: not yet), so a change made in the phone's settings goes too. */
let sirenToldOn: boolean | null = null;
let sirenChain: Promise<void> = Promise.resolve();

/**
 * On Android the rider can turn the Emergency Siren channel off in the phone's settings. A push on
 * a channel that's off never shows, so then the server sends EMERGENCY on the usual ride alerts
 * channel instead, the same as with the app's switch off.
 */
async function sirenWanted(): Promise<boolean> {
  if (!sirenEnabled()) return false;
  if (Platform.OS !== 'android') return true;
  try {
    const ch = await Notifications.getNotificationChannelAsync(SIREN_CHANNEL);
    return !ch || ch.importance !== Notifications.AndroidImportance.NONE;
  } catch {
    return true;
  }
}
/** One at a time, each sending the switch as it is then, so quick toggles end on the last one. */
function sendSirenSetting(): Promise<void> {
  sirenChain = sirenChain.then(async () => {
    if (!myToken) return;
    sirenSent = false;
    try {
      // The saved switch, not the default true before it has loaded.
      await loadSiren();
      const on = await sirenWanted();
      const { data, error } = await supabase.rpc('set_push_siren', { p_token: myToken, p_on: on });
      sirenSent = !error;
      if (!error) sirenToldOn = data === false ? null : on;
      // No row for this token (say the server dropped it): register it again on the next sync,
      // which sends the switch after.
      if (!error && data === false) registeredFor = null;
    } catch {}
  });
  return sirenChain;
}
onSirenSetting(() => void sendSirenSetting());
// Not through yet (no signal when the switch moved): try again each time the app comes back.
// Also when the Emergency Siren channel was turned off or on in the phone's settings meanwhile.
AppState.addEventListener('change', (st) => {
  if (st !== 'active') return;
  if (!sirenSent) void sendSirenSetting();
  else if (Platform.OS === 'android' && myToken && sirenToldOn !== null) {
    void sirenWanted().then((on) => {
      if (on !== sirenToldOn) void sendSirenSetting();
    });
  }
});

// Silenced or ended calls: take their notifications down too, so a siren-channel alarm still
// playing from the tray (Android) stops with the in-app siren.
setSirenSilencedHook((ids) => {
  Notifications.getPresentedNotificationsAsync()
    .then((shown) => {
      for (const n of shown) {
        const d = tapData(n.request.content.data);
        // The rider's "cancelled" notice says why the siren stopped: it stays.
        if (d?.type === 'cancelled') continue;
        if (typeof d?.itemId === 'string' && ids.includes(d.itemId)) Notifications.dismissNotificationAsync(n.request.identifier).catch(() => {});
      }
    })
    .catch(() => {});
});

// A call that came over Bluetooth while the app was in the background: the siren as a notification
// (no service means no push). Tapping it opens Ride Mode and silences it.
const WAITING_CHANNEL = 'emergency-waiting';

setBackgroundSirenNotifier((c: EmergencyCall, plain?: boolean, quiet?: boolean) => {
  // The quiet reminder only when nothing for this call is on the lock screen yet (on iPhone the
  // EMERGENCY push itself stays in Notification Center), so one call never shows twice.
  if (quiet) {
    Notifications.getPresentedNotificationsAsync()
      .then((shown) => {
        const there = shown.some((n) => {
          const d = tapData(n.request.content.data);
          return n.request.identifier === c.id || (d?.type !== 'cancelled' && d?.itemId === c.id);
        });
        if (!there) void postSirenNotification(c, plain, quiet);
      })
      .catch(() => void postSirenNotification(c, plain, quiet));
    return;
  }
  void postSirenNotification(c, plain, quiet);
});

async function postSirenNotification(c: EmergencyCall, plainAsked?: boolean, quiet?: boolean) {
  // The Emergency Siren channel turned off in Android's settings: the usual ride alerts sound.
  const plain = plainAsked || (!quiet && !(await sirenWanted()));
  const name = c.name?.trim() || tc('A rider');
  Notifications.scheduleNotificationAsync({
    // The tap's id, the same tag the server's push uses, so the two make one entry (the push can
    // still alert again when service comes back and the rider hasn't silenced it).
    identifier: c.id,
    content: {
      title: c.possibleCrash ? tc('Possible Crash: {name}', { name }) : tc('EMERGENCY: {name} needs help now', { name }),
      body: quiet ? tc('Not silenced yet. Tap to see where they are.') : tc('Sent over Bluetooth. Tap to see where they are.'),
      // With the siren switched off: the normal sound, on the usual ride alerts channel. Quiet: none.
      ...(quiet ? {} : { sound: plain ? 'default' : SIREN_SOUND }),
      // The quiet reminder doesn't break through Focus or drop a banner over a call to 911.
      interruptionLevel: quiet ? 'passive' : 'timeSensitive',
      data: { type: 'status', status: 'emergency', rideId: c.rideId, itemId: c.id },
    },
    trigger: Platform.OS === 'android' ? { channelId: quiet ? WAITING_CHANNEL : plain ? 'ride-alerts' : SIREN_CHANNEL } : null,
  }).catch(() => {});
}

/**
 * Ask once for permission and register this phone for the signed-in rider. Safe to call
 * often: it does the work once per account per app launch, and never throws.
 */
export async function registerForPush(userId: string): Promise<void> {
  pushUser = userId;
  if (registeredFor === userId) return;
  registeredFor = userId;
  try {
    let { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted') ({ status } = await Notifications.requestPermissionsAsync());
    if (status !== 'granted') return;
    if (Platform.OS === 'android') await createAndroidChannels();
    const { data: token } = await Notifications.getDevicePushTokenAsync();
    if (typeof token !== 'string' || !token) return;
    // Fails harmlessly until the database has the push update.
    const { error } = await supabase.rpc('register_push_token', { p_token: token, p_platform: Platform.OS });
    if (error) {
      // Not registered: try again on the next sync, and don't send the switch for a token the
      // server doesn't have (that would count as sent and never go again).
      registeredFor = null;
      return;
    }
    myToken = token;
    await sendSirenSetting();
  } catch {
    // No push entitlement (free Apple ID build), no network, or no backend support yet.
  }
}

/**
 * Android groups notifications into channels the rider can tune in the phone's settings. The
 * server picks one per push (supabase/functions/_shared/fcm.ts channelFor); keep the ids in step.
 */
async function createAndroidChannels() {
  const high = Notifications.AndroidImportance.HIGH;
  await Promise.all([
    Notifications.setNotificationChannelAsync('ride-alerts', {
      name: tc('Rider Alerts'),
      description: tc('Need Help, EMERGENCY and other status taps from your group.'),
      importance: Notifications.AndroidImportance.MAX,
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
    }),
    // EMERGENCY with the Emergency Siren on (core/siren.ts). A channel's sound can't change once
    // it is made, so the siren has its own channel; it plays as an alarm, so it is heard with
    // the ringer on silent.
    Notifications.setNotificationChannelAsync(SIREN_CHANNEL, {
      name: tc('Emergency Siren'),
      description: tc('A siren when someone in your group sends EMERGENCY or a crash alert.'),
      importance: Notifications.AndroidImportance.MAX,
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
      sound: SIREN_SOUND,
      bypassDnd: true,
      enableVibrate: true,
      vibrationPattern: [0, 800, 400, 800, 400, 800],
      audioAttributes: {
        usage: Notifications.AndroidAudioUsage.ALARM,
        contentType: Notifications.AndroidAudioContentType.SONIFICATION,
      },
    }),
    // The quiet reminder left on the lock screen when the app goes away with an EMERGENCY still
    // unsilenced (lib/siren): no sound, so it never plays over a call to 911.
    Notifications.setNotificationChannelAsync(WAITING_CHANNEL, {
      name: tc('Emergency Waiting'),
      description: tc('A quiet reminder of an EMERGENCY you haven’t silenced yet.'),
      // Default importance: on the lock screen and in the tray, but no banner over the dialer.
      importance: Notifications.AndroidImportance.DEFAULT,
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
      sound: null,
      enableVibrate: false,
    }),
    Notifications.setNotificationChannelAsync('ride-chat', { name: tc('Ride Chat'), description: tc('Messages in ride and group chats.'), importance: high }),
    Notifications.setNotificationChannelAsync('ride-updates', {
      name: tc('Ride Updates'),
      description: tc('Ride changes, new riders, invites, reminders and account notices.'),
      importance: Notifications.AndroidImportance.DEFAULT,
    }),
  ]);
}

/** Forget the registration so the next sign-in registers again. */
export function resetPushRegistration() {
  registeredFor = null;
  pushUser = null;
  // Signed out: the token belongs to no account until it registers again, so the switch isn't sent.
  myToken = null;
}

/** A rider's status tap or quick reply reached this phone by push: the sender's card says so. */
function acknowledge(data: TapData | undefined) {
  if (data?.type === 'cancelled') return;
  if (typeof data?.rideId === 'string' && typeof data.itemId === 'string') ackRideItems(data.rideId, [data.itemId]).catch(() => {});
}

/**
 * Open the ride when a notification is tapped: with the app open, in the background, or after
 * the tap launched it. On a cold start the tap is known before the screens have mounted, and a
 * navigation then would be dropped (the app stayed on Home), so it waits for the navigator.
 * Each tap is handled once, then cleared so a remount doesn't open it again.
 */
export function useNotificationTaps() {
  const last = Notifications.useLastNotificationResponse();
  const navReady = !!useRootNavigationState()?.key;
  const handled = useRef<string | null>(null);
  useEffect(() => {
    if (!last || !navReady) return;
    const key = `${last.notification.request.identifier}:${last.actionIdentifier}:${last.notification.date}`;
    if (handled.current === key) return;
    handled.current = key;
    const data = tapData(last.notification.request.content.data);
    acknowledge(data);
    // The rider heard the siren and opened it: it doesn't sound again in the app.
    if (isEmergency(data) && typeof data?.itemId === 'string') silenceEmergency(data.itemId);
    // Its row in the Notifications inbox counts as read.
    markReadForPush(last.notification.request.content.data);
    const target = tapTarget(data);
    try {
      Notifications.clearLastNotificationResponse();
    } catch {
      // Older native builds: the key check above still keeps it to one navigation.
    }
    if (target) router.push(target as never);
  }, [last, navReady]);
}

/** An EMERGENCY push while the app is open sounds the siren; a cancelled one stops it. */
function sirenFromPush(data: TapData | undefined) {
  if (typeof data?.itemId === 'string' && data.type === 'cancelled') return tapTakenBack(data.itemId);
  // A rider's later tap (I'm OK...), named by newer servers: ends their call on any screen.
  const d = data as (TapData & { status?: unknown; userId?: unknown; tappedAt?: unknown }) | undefined;
  if (d?.type === 'status' && d.status !== 'emergency' && typeof d.itemId === 'string' && typeof d.rideId === 'string'
    && typeof d.userId === 'string' && typeof d.tappedAt === 'string' && typeof d.status === 'string')
    return noteRiderTap(d.rideId, d.userId, { id: d.itemId, status: d.status, tapped_at: d.tappedAt });
  const e = emergencyFromPush(data);
  if (e) void raiseEmergency(e, pushUser);
}

/** The EMERGENCY call a push carries, or null. */
function emergencyFromPush(data: TapData | undefined): IncomingEmergency | null {
  if (typeof data?.itemId !== 'string') return null;
  if (!isEmergency(data) || typeof data.rideId !== 'string') return null;
  const d = data as TapData & { name?: unknown; userId?: unknown; tappedAt?: unknown; over?: unknown };
  // The server already knows it's over (a newer tap is in, or it's over an hour late).
  if (d.over === true) return null;
  const tappedAt = typeof d.tappedAt === 'string' ? Date.parse(d.tappedAt) : NaN;
  return {
      id: data.itemId,
      rideId: data.rideId,
      // The rider, when the server says (notify-ride-message); else the call stands on its own.
      userId: typeof d.userId === 'string' ? d.userId : unknownRider(data.itemId),
      name: typeof d.name === 'string' ? d.name : null,
      status: 'emergency',
      // A push is news (a tap uploaded late, say after a crash with no service, still sounds),
      // unless it was tapped over an hour ago (core/siren pushCallAt). When the rider tapped it
      // (newer servers say) decides what ends it.
      at: pushCallAt(Number.isFinite(tappedAt) ? tappedAt : undefined, Date.now()),
      tappedAt: Number.isFinite(tappedAt) ? tappedAt : undefined,
      source: 'push',
  };
}

/**
 * A ride you're on was cancelled, removed or moved while the app is running: reschedule the
 * reminders so the old one doesn't go off.
 */
export function useRideChangeReminders() {
  useEffect(() => {
    const sub = Notifications.addNotificationReceivedListener((n) => {
      const data = tapData(n.request.content.data);
      acknowledge(data);
      sirenFromPush(data);
      // The bell on the Rides tab picks it up straight away.
      refreshInbox();
      if (data?.type === 'ride' && data.change !== 'live') syncRideReminders(currentNotificationSettings().reminder_minutes);
      // "Is starting": the Your Ride bar turns live now, and location sharing starts (lib/auto-ride-share).
      if (data?.type === 'ride' && data.change === 'live') refreshCurrentRide(true);
    });
    return () => sub.remove();
  }, []);
}

export type PushPermission = 'granted' | 'denied' | 'undetermined' | 'unsupported';

/** Whether the phone lets OnMyLead show notifications at all. */
export async function pushPermission(): Promise<PushPermission> {
  try {
    const p = await Notifications.getPermissionsAsync();
    if (p.status === 'granted') return 'granted';
    return p.canAskAgain === false || p.status === 'denied' ? 'denied' : 'undetermined';
  } catch {
    return 'undetermined';
  }
}

/** Ask the phone for permission, then register it. */
export async function askPushPermission(userId: string): Promise<PushPermission> {
  try {
    await Notifications.requestPermissionsAsync();
  } catch {
    // Handled by reading the result below.
  }
  registeredFor = null;
  await registerForPush(userId);
  return pushPermission();
}

/** The phone's settings page for OnMyLead, where notifications are switched back on. */
export function openPhoneSettings() {
  Linking.openSettings().catch(() => {});
}

const REMINDER_PREFIX = 'ride-reminder:';

/**
 * Schedule a reminder on this phone before each upcoming ride the rider has joined, replacing
 * the previous set. Called after sign-in and whenever the reminder setting changes. Never throws.
 */
export async function syncRideReminders(minutesBefore: number | null): Promise<void> {
  try {
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    await Promise.all(
      scheduled.filter((n) => n.identifier.startsWith(REMINDER_PREFIX)).map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)),
    );
    if (!minutesBefore || (await pushPermission()) !== 'granted') return;
    const mine = (await myRides()).filter((m) => m.status === 'joined' && m.rides);
    const byId = new Map(mine.map((m) => [m.ride_id, m.rides]));
    for (const r of planReminders(mine.map((m) => m.rides), minutesBefore)) {
      await Notifications.scheduleNotificationAsync({
        identifier: REMINDER_PREFIX + r.rideId,
        content: { title: r.title, body: r.body, sound: 'default', data: { type: 'reminder', rideId: r.rideId, inviteCode: byId.get(r.rideId)?.invite_code ?? null } },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: r.at, channelId: 'ride-updates' },
      });
    }
  } catch {
    // No permission or offline: the next sync tries again.
  }
}
