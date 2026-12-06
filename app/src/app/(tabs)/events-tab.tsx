import { Redirect, useLocalSearchParams } from 'expo-router';

import EventsScreen from '@/app/events/index';
import { useFlag } from '@/lib/app-settings';

/**
 * The Events tab (3.0; "Events and Group Rides" since 3.1). Since the redesign (Chris 2026-12-06)
 * events live in the Rides tab, so an old link here opens Rides on Events (or Group Rides for
 * `?show=rides`). Only while Find a Ride is switched off is this a tab of its own again.
 */
export default function EventsTab() {
  const findOn = useFlag('find_a_ride');
  const { show } = useLocalSearchParams<{ show?: string }>();
  if (findOn) return <Redirect href={show === 'rides' ? '/find' : '/find?view=events'} />;
  return <EventsScreen inTab />;
}
