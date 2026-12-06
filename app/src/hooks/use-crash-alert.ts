import * as Location from 'expo-location';
import { useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';

import { crashStep, INITIAL_CRASH, properG, quietAfterAlarm, rodeOnStep, type CrashCause, type CrashSettings, type CrashState, type RodeOnState } from '@/core/crash-detect';
import { subscribeTiltSamples } from '@/hooks/use-tilt';

/** A GPS speed older than this counts as unknown (phones go quiet when parked). */
const SPEED_STALE_MS = 3_000;

export type CrashAlarm = { cause: CrashCause; startedAt: number };

/**
 * Crash Alert while Ride Mode is open: watches the shared motion feed and this phone's GPS speed,
 * and raises an alarm when core/crash-detect sees a crash. The screen shows the countdown; `dismiss`
 * is the rider's I'm OK (or the alert having gone out).
 *
 * After an alert has gone out, `sent(ids)` watches the rider's speed: riding on for a while
 * (core/crash-detect rodeOnStep) calls `onRodeOn` with those ids once, so the screen can take back
 * an alert that is still waiting for signal instead of letting it reach the group much later.
 */
export function useCrashAlert(
  settings: CrashSettings,
  active: boolean,
  onRodeOn?: (ids: string[]) => void,
): { alarm: CrashAlarm | null; dismiss: () => void; sent: (ids: string[]) => void } {
  const [alarm, setAlarm] = useState<CrashAlarm | null>(null);
  const state = useRef<CrashState>(INITIAL_CRASH);
  const speed = useRef<{ mps: number | null; at: number }>({ mps: null, at: 0 });
  const afterSend = useRef<{ ids: string[]; rode: RodeOnState } | null>(null);
  const rodeOnNow = useRef(onRodeOn);
  useEffect(() => {
    rodeOnNow.current = onRodeOn;
  });
  const on = active && settings.enabled && Platform.OS !== 'web';
  const sensitivity = settings.sensitivity;

  // Own GPS speed, about once a second, kept off React state (no re-renders).
  useEffect(() => {
    if (!on) return;
    let sub: Location.LocationSubscription | null = null;
    let gone = false;
    Location.getForegroundPermissionsAsync()
      .then(async (p) => {
        if (p.status !== 'granted' || gone) return;
        sub = await Location.watchPositionAsync({ accuracy: Location.Accuracy.High, timeInterval: 1000, distanceInterval: 0 }, (l) => {
          const v = l.coords.speed;
          const mps = v != null && v >= 0 ? v : null;
          speed.current = { mps, at: Date.now() };
          const watch = afterSend.current;
          if (watch) {
            const r = rodeOnStep(watch.rode, mps, Date.now());
            watch.rode = r.state;
            if (r.rodeOn) {
              afterSend.current = null;
              rodeOnNow.current?.(watch.ids);
            }
          }
        });
        if (gone) sub.remove();
      })
      .catch(() => {});
    return () => {
      gone = true;
      sub?.remove();
    };
  }, [on]);

  useEffect(() => {
    if (!on) return;
    return subscribeTiltSamples((s, tilt, zeroed) => {
      // The rollover check needs the rider's Zero: without it a phone standing in a mount could
      // look tipped. Hard hits still count.
      const fresh = s.t - speed.current.at <= SPEED_STALE_MS;
      const step = crashStep(
        state.current,
        { t: s.t, userAccel: s.userAccel, roll: zeroed ? (tilt?.roll ?? null) : null, pitch: zeroed ? (tilt?.pitch ?? null) : null, speedMps: fresh ? speed.current.mps : null, feltG: properG(s.gravity, s.userAccel) },
        sensitivity,
      );
      state.current = step.state;
      if (step.alarm) setAlarm((a) => a ?? { cause: step.alarm!, startedAt: Date.now() });
    });
  }, [on, sensitivity]);

  return {
    alarm,
    dismiss: () => {
      state.current = quietAfterAlarm(state.current, Date.now());
      setAlarm(null);
    },
    sent: (ids: string[]) => {
      afterSend.current = { ids, rode: { since: null } };
    },
  };
}
