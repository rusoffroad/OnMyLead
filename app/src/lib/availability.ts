/**
 * Riding Availability (5.0): set, clear and read "Available to Ride" (core/availability and
 * migration 20261207520000_riding_availability.sql). Status only, never a location. Every call
 * fails soft before the server update: reads give nothing, and the Home row stays quiet.
 */
import {
  availabilityNotSwitchedOn, parseAvailableRiders, parseMine, type AvailableRider, type MyAvailability,
} from '@/core/availability';
import { track } from './analytics';
import { supabase } from './supabase';

type Err = { message: string; code?: string } | null;

function check(error: Err) {
  if (!error) return;
  throw new Error(error.message);
}

/** My own status, or null when it's off (or before the server update). */
export async function myAvailability(userId: string): Promise<MyAvailability | null> {
  const { data, error } = await supabase.from('rider_availability').select('available_until, set_at').eq('user_id', userId).maybeSingle();
  if (error) {
    if (availabilityNotSwitchedOn(error.message, error.code)) return null;
    throw new Error(error.message);
  }
  return parseMine(data);
}

/** Switch on until `until` (null = Always On). */
export async function setAvailability(until: Date | null): Promise<MyAvailability | null> {
  const { data, error } = await supabase.rpc('set_my_availability', { p_until: until ? until.toISOString() : null });
  check(error);
  track('availability_on', { always: until == null });
  return parseMine(data);
}

/** Turn it off. */
export async function clearAvailability() {
  const { error } = await supabase.rpc('clear_my_availability');
  check(error);
  track('availability_off');
}

/** Friends and riders I know who are Available to Ride now. */
export async function availableRiders(): Promise<AvailableRider[]> {
  const { data, error } = await supabase.rpc('available_riders');
  if (error) {
    if (availabilityNotSwitchedOn(error.message, error.code)) return [];
    throw new Error(error.message);
  }
  return parseAvailableRiders(data);
}

/** One rider's status for their profile (null when off or not visible to me). */
export async function availabilityOf(userId: string): Promise<{ until: string | null } | null> {
  const { data, error } = await supabase.rpc('rider_availability_of', { p_user: userId });
  if (error) return null;
  const row = Array.isArray(data) ? data[0] : null;
  return row?.available ? { until: row.available_until ?? null } : null;
}
