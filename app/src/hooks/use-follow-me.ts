import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useReducer, useRef, useSyncExternalStore } from 'react';

import { FOLLOW_CAM_START, followAutoResume, followCamReducer, type FollowCamEvent } from '@/core/follow-camera';
import { distanceM, type LatLng } from '@/core/geo';
import { onSyncedChange, setSyncedItem } from '@/lib/settings-sync';

/** Follow Me, remembered with the account and shared by every live map (Ride Mode, Navigate). */
export const FOLLOW_ME_KEY = 'map.followMe.v1';

// One value for the whole app, so the You tab switch and a map's button never disagree.
let value: boolean | null = null;
const listeners = new Set<() => void>();
let loading: Promise<void> | null = null;
const emit = () => listeners.forEach((l) => l());

// Changed on another device (lib/settings-sync).
onSyncedChange(FOLLOW_ME_KEY, (v) => {
  value = v !== '0';
  emit();
});

function subscribe(l: () => void) {
  listeners.add(l);
  loading ??= AsyncStorage.getItem(FOLLOW_ME_KEY)
    .then((v) => {
      if (value == null) value = v !== '0';
    })
    .catch(() => {
      if (value == null) value = true;
    })
    .finally(emit);
  return () => {
    listeners.delete(l);
  };
}
// Off only when the rider turned it off; until the phone's choice loads, on.
const read = () => value ?? true;

function setFollowMe(next: boolean) {
  value = next;
  emit();
  setSyncedItem(FOLLOW_ME_KEY, next ? '1' : '0').catch(() => {});
}

/** The Follow Me switch: on by default, the same everywhere, remembered between visits. */
export function useFollowMePref(): [boolean, (on: boolean) => void] {
  return [useSyncExternalStore(subscribe, read, read), setFollowMe];
}

/**
 * Follow Me on a live map: the remembered switch plus this visit's pause (see core/follow-camera).
 * Send 'pan' when the rider drags the map by hand, 'look' when the app moves it to show something,
 * 'center' for Center on Me, and call `touched` when the rider pinches or turns it. With the rider's
 * position `me`, a pause from a drag picks back up by itself once the map is left alone and the
 * rider rides on (core/follow-camera followAutoResume, 5.0).
 */
export function useFollowMe(me?: LatLng | null) {
  const [on, setOn] = useFollowMePref();
  const [cam, dispatch] = useReducer(followCamReducer, FOLLOW_CAM_START);
  // When the rider last touched the map, and where they were then.
  const touch = useRef<{ at: number; from: LatLng | null }>({ at: 0, from: null });
  const meRef = useRef(me);
  useEffect(() => {
    meRef.current = me;
  }, [me]);
  const camEvent = useCallback((e: FollowCamEvent) => {
    if (e === 'pan') touch.current = { at: Date.now(), from: meRef.current ?? null };
    dispatch(e);
  }, []);
  const touched = useCallback(() => {
    touch.current = { at: Date.now(), from: touch.current.from ?? meRef.current ?? null };
  }, []);
  const lat = me?.lat;
  const lng = me?.lng;
  useEffect(() => {
    if (lat == null || lng == null || !cam.paused || !cam.byHand) return;
    const here = { lat, lng };
    if (!touch.current.from) {
      touch.current = { ...touch.current, from: here };
      return;
    }
    if (followAutoResume(cam, { followMe: on, untouchedMs: Date.now() - touch.current.at, movedM: distanceM(touch.current.from, here) })) dispatch('resume');
  }, [lat, lng, cam, on]);
  return { on, setOn, cam, camEvent, touched };
}
