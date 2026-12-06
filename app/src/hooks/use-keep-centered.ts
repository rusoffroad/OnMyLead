import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

import { onSyncedChange, setSyncedItem } from '@/lib/settings-sync';

/** Keep Me Centered (core/follow-camera followFrameStart: while following, your dot stays in the middle of the map), remembered with the account; on by default (5.0). */
export const KEEP_CENTERED_KEY = 'map.keepCentered.v1';

// One value for the whole app, so the You tab switch and every live map agree.
let value: boolean | null = null;
const listeners = new Set<() => void>();
let loading: Promise<void> | null = null;
const emit = () => listeners.forEach((l) => l());

onSyncedChange(KEEP_CENTERED_KEY, (v) => {
  value = v !== '0';
  emit();
});

// Read the saved choice at once: the fallback maps ask keepCenteredOn() before any switch mounts.
const load = () =>
  (loading ??= AsyncStorage.getItem(KEEP_CENTERED_KEY)
    .then((v) => {
      if (value == null) value = v !== '0';
    })
    .catch(() => {
      if (value == null) value = true;
    })
    .finally(emit));
load();

function subscribe(l: () => void) {
  listeners.add(l);
  load();
  return () => {
    listeners.delete(l);
  };
}
const read = () => value ?? true;

function setKeepCentered(next: boolean) {
  value = next;
  emit();
  setSyncedItem(KEEP_CENTERED_KEY, next ? '1' : '0').catch(() => {});
}

/** The Keep Me Centered switch: on unless the rider turned it off. */
export function useKeepCenteredPref(): [boolean, (on: boolean) => void] {
  return [useSyncExternalStore(subscribe, read, read), setKeepCentered];
}

/** The switch's value right now, for map code outside React (the fallback maps' follow step). */
export function keepCenteredOn(): boolean {
  return read();
}
