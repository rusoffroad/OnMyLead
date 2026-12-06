/**
 * Crash Alert: spots a likely crash from the phone's motion sensors and GPS speed while Ride Mode
 * is open, so the app can start an "I'm OK" countdown before telling the group.
 *
 * A crash here is a hard hit or a rollover while riding, followed by the vehicle stopping quickly
 * and staying stopped. A hard bump that keeps rolling isn't one, and neither is a phone lifted out of
 * its mount while parked: the vehicle has to have been moving in the last few seconds (for a hit, at
 * a real riding speed). A hit has to last more than one sensor reading, so the rattle of a phone in
 * its mount over a rock doesn't count, and with no GPS speed the phone itself has to go still before
 * the vehicle counts as stopped. A dropped phone isn't a crash either: a drop starts with a moment of
 * free fall (the phone feels close to 0 g), so a hit right after a fall is ignored, and a phone left
 * lying at an angle doesn't count as a rollover until it is back in its mount. The countdown is
 * still there for anything that slips through, and a crash alert still waiting for signal is taken
 * back if the rider rides on (rodeOnStep). Pure logic: the screen feeds in samples.
 *
 * Tuned after the Hidden Falls ride (Dec 2026), where four phones on rough trails sent false
 * "Possible Crash" alerts from hard bumps: the old Normal level (4 g from one reading, stopped for
 * 3 s any time within 15 s, no GPS speed counting as stopped, a 30 s countdown) was far too eager.
 */

export type CrashSensitivity = 'low' | 'normal' | 'high';

export type CrashSettings = { enabled: boolean; sensitivity: CrashSensitivity };

export const DEFAULT_CRASH_SETTINGS: CrashSettings = { enabled: true, sensitivity: 'normal' };

export const CRASH_SENSITIVITIES: { value: CrashSensitivity; label: string; detail: string }[] = [
  { value: 'low', label: 'Low', detail: 'Only very hard hits and full rollovers. Fewer false alarms on rough trails.' },
  { value: 'normal', label: 'Normal', detail: 'Hard hits and rollovers. Recommended.' },
  { value: 'high', label: 'High', detail: 'Also smaller hits and steep tips. More false alarms.' },
];

const G = 9.81;

/** Hit size (g, without gravity) and tip angle (degrees) that count as a crash at each sensitivity. */
export const CRASH_THRESHOLDS: Record<CrashSensitivity, { impactG: number; rolloverDeg: number }> = {
  low: { impactG: 8, rolloverDeg: 75 },
  normal: { impactG: 6, rolloverDeg: 60 },
  high: { impactG: 4, rolloverDeg: 50 },
};

/** A hit has to last: the peak plus the reading next to it at least this share of the hit size. */
export const IMPACT_SUSTAIN_SHARE = 0.5;
/** A hit only counts at a real riding speed (a bump at walking pace over rocks isn't a crash)... */
export const IMPACT_MIN_MPS = 4.5; // ~10 mph
/** ...reached this recently. */
export const IMPACT_RECENT_MS = 5_000;

/** Faster than a walk: the vehicle was riding. */
export const RIDING_MPS = 2.2; // ~5 mph
/** The vehicle must have been riding this recently for a hit to count. */
export const RECENT_RIDING_MS = 10_000;
/** A tip past the rollover angle must last this long (a rock crawl lean that snaps back doesn't). */
export const ROLLOVER_HOLD_MS = 1_500;
/** After a hit, the vehicle has this long to come to a stop (a crash stops it fast)... */
export const SETTLE_WINDOW_MS = 8_000;
/** ...and must stay stopped this long (a rider who stops to look and rides on isn't hurt). */
export const SETTLE_HOLD_MS = 10_000;
/** Stopped: slower than this. */
export const STOPPED_MPS = 1.0;
/** Moving on at this speed after a hit means it was a bump, not a crash. */
export const DROVE_ON_MPS = RIDING_MPS;
/** With no GPS speed, the phone counts as stopped only while it feels less than this (g, without gravity). */
export const STILL_G = 0.3;
/** The countdown before the group is told: long enough to notice it over a rough trail. */
export const COUNTDOWN_S = 60;
/** Quiet time after an alarm (cancelled or sent) before another can start. */
export const REARM_MS = 60_000;
/** Free fall: the phone feels less than this (g, with gravity) ... */
export const FREE_FALL_G = 0.35;
/** ...for at least this long (a 30 cm drop falls for about 250 ms). */
export const FREE_FALL_MS = 120;
/** After a fall, hits are the phone landing, not a crash, for this long. */
export const DROP_IGNORE_MS = 3_000;
/** After a fall, a tip only counts as a rollover once the phone has been back near level this long (back in its mount). */
export const REMOUNT_DEG = 20;
export const REMOUNT_MS = 2_000;

export type CrashCause = 'impact' | 'rollover';

export type CrashSample = {
  /** Phone time, ms. */
  t: number;
  /** Acceleration without gravity, m/s², any axes (only its size is used). */
  userAccel: { x: number; y: number; z: number } | null;
  /** Tilt from the rider's Zero, degrees (null when not known). */
  roll: number | null;
  pitch: number | null;
  /** Latest GPS speed, m/s (null when not known). */
  speedMps: number | null;
  /** What the phone feels in g, gravity included (see properG); about 1 at rest, near 0 while falling. Null when not known. */
  feltG?: number | null;
};

export type CrashState = {
  lastRidingAt: number | null;
  tippedSince: number | null;
  suspect: null | { cause: CrashCause; at: number; stoppedSince: number | null };
  quietUntil: number;
  /** When the current free fall started, while the phone is falling. */
  fallingSince?: number | null;
  /** When the phone last fell (a drop). */
  droppedAt?: number | null;
  /** Dropped and not yet back near level: the tilt says nothing about the vehicle. */
  displaced?: boolean;
  /** Since when a displaced phone has been back near level. */
  levelSince?: number | null;
  /** Readings in a row strong enough to be part of a hit, and whether one of them reached the hit size. */
  strongRun?: number;
  strongPeak?: boolean;
  /** Last time the vehicle went at a real riding speed (IMPACT_MIN_MPS). */
  lastFastAt?: number | null;
};

export const INITIAL_CRASH: CrashState = {
  lastRidingAt: null, tippedSince: null, suspect: null, quietUntil: 0, fallingSince: null, droppedAt: null, displaced: false, levelSince: null,
  strongRun: 0, strongPeak: false, lastFastAt: null,
};

export type CrashStep = { state: CrashState; alarm: CrashCause | null };

type V = { x: number; y: number; z: number };
const mag = (v: V) => Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z);

/**
 * What the phone feels, in g with gravity included: about 1 sitting still, near 0 in free fall.
 * From the motion feed's gravity (m/s², pointing down) and acceleration without gravity. The two
 * platforms sign the acceleration differently against gravity, so this takes the smaller of the two
 * ways to add them: in free fall one of them is near 0 on either platform, at rest both are 1 g.
 */
export function properG(gravity: V | null, userAccel: V | null): number | null {
  if (!gravity) return null;
  const u = userAccel ?? { x: 0, y: 0, z: 0 };
  const a = mag({ x: gravity.x + u.x, y: gravity.y + u.y, z: gravity.z + u.z });
  const b = mag({ x: u.x - gravity.x, y: u.y - gravity.y, z: u.z - gravity.z });
  const v = Math.min(a, b) / G;
  return Number.isFinite(v) ? v : null;
}

export function crashStep(state: CrashState, s: CrashSample, sensitivity: CrashSensitivity): CrashStep {
  const th = CRASH_THRESHOLDS[sensitivity];
  const speed = s.speedMps != null && Number.isFinite(s.speedMps) && s.speedMps >= 0 ? s.speedMps : null;
  const lastRidingAt = speed != null && speed >= RIDING_MPS ? s.t : state.lastRidingAt;
  const ridingRecently = lastRidingAt != null && s.t - lastRidingAt <= RECENT_RIDING_MS;
  const lastFastAt = speed != null && speed >= IMPACT_MIN_MPS ? s.t : (state.lastFastAt ?? null);
  const fastRecently = lastFastAt != null && s.t - lastFastAt <= IMPACT_RECENT_MS;

  // A drop: the phone fell freely for a moment.
  const falling = s.feltG != null && Number.isFinite(s.feltG) && s.feltG < FREE_FALL_G;
  const fallingSince = falling ? (state.fallingSince ?? s.t) : null;
  const fell = fallingSince != null && s.t - fallingSince >= FREE_FALL_MS;
  const droppedAt = fell ? s.t : (state.droppedAt ?? null);
  const justDropped = droppedAt != null && s.t - droppedAt <= DROP_IGNORE_MS;
  // After a drop the tilt is the phone's, not the vehicle's, until it's back near level for a while.
  let displaced = fell || !!state.displaced;
  let levelSince = state.levelSince ?? null;
  if (displaced && !fell) {
    const level = s.roll != null && s.pitch != null && Math.abs(s.roll) < REMOUNT_DEG && Math.abs(s.pitch) < REMOUNT_DEG;
    levelSince = level ? (levelSince ?? s.t) : null;
    if (levelSince != null && s.t - levelSince >= REMOUNT_MS) {
      displaced = false;
      levelSince = null;
    }
  } else if (fell) levelSince = null;
  // A hit: readings in a row at least half the hit size, one of them the full size. A single spike
  // (the phone rattling in its mount) never counts.
  const g = s.userAccel ? mag(s.userAccel) / G : 0;
  const strong = Number.isFinite(g) && g >= th.impactG * IMPACT_SUSTAIN_SHARE;
  const strongRun = strong ? (state.strongRun ?? 0) + 1 : 0;
  const strongPeak = strong && (!!state.strongPeak || g >= th.impactG);
  const hit = strongRun >= 2 && strongPeak;
  const drop = { fallingSince, droppedAt, displaced, levelSince, strongRun, strongPeak, lastFastAt };

  const tipped =
    !displaced &&
    ((s.roll != null && Math.abs(s.roll) >= th.rolloverDeg) || (s.pitch != null && Math.abs(s.pitch) >= th.rolloverDeg));
  const tippedSince = tipped ? (state.tippedSince ?? s.t) : null;

  let suspect = state.suspect;
  const quiet = s.t < state.quietUntil;

  if (!suspect && !quiet && ridingRecently && !falling && !justDropped) {
    if (hit && fastRecently) suspect = { cause: 'impact', at: s.t, stoppedSince: null };
    else if (tippedSince != null && s.t - tippedSince >= ROLLOVER_HOLD_MS) suspect = { cause: 'rollover', at: s.t, stoppedSince: null };
  }

  if (suspect) {
    // Rode on: it was a bump.
    if (speed != null && speed >= DROVE_ON_MPS && s.t - suspect.at > 2_000) {
      return { state: { lastRidingAt, tippedSince, suspect: null, quietUntil: state.quietUntil, ...drop }, alarm: null };
    }
    // Stopped: GPS says so, or with no GPS speed (a phone wedged under a seat) the phone is still.
    const still = Number.isFinite(g) && g < STILL_G;
    const stopped = speed != null ? speed < STOPPED_MPS : still;
    const stoppedSince = stopped ? (suspect.stoppedSince ?? s.t) : null;
    if (stoppedSince != null && s.t - stoppedSince >= SETTLE_HOLD_MS) {
      return {
        state: { lastRidingAt, tippedSince, suspect: null, quietUntil: s.t + REARM_MS, ...drop },
        alarm: suspect.cause,
      };
    }
    // It has to stop soon after the hit, then stay stopped.
    if (stoppedSince == null && s.t - suspect.at > SETTLE_WINDOW_MS) {
      return { state: { lastRidingAt, tippedSince, suspect: null, quietUntil: state.quietUntil, ...drop }, alarm: null };
    }
    suspect = { ...suspect, stoppedSince };
  }

  return { state: { lastRidingAt, tippedSince, suspect, quietUntil: state.quietUntil, ...drop }, alarm: null };
}

/** Riding on this long after a crash alert means the rider is fine. */
export const RODE_ON_MS = 30_000;

export type RodeOnState = { since: number | null };

/**
 * After a crash alert has gone out (or is waiting for signal): the rider riding on at DROVE_ON_MPS
 * or faster for RODE_ON_MS means they are fine, so an alert still waiting for signal can be taken
 * back instead of reaching the group much later (Hidden Falls: one arrived 42 minutes late). A
 * reading under walking pace starts the clock again; a missing one changes nothing.
 */
export function rodeOnStep(state: RodeOnState, speedMps: number | null, t: number): { state: RodeOnState; rodeOn: boolean } {
  if (speedMps == null || !Number.isFinite(speedMps)) return { state, rodeOn: false };
  if (speedMps < DROVE_ON_MPS) return { state: { since: null }, rodeOn: false };
  const since = state.since ?? t;
  return { state: { since }, rodeOn: t - since >= RODE_ON_MS };
}

/** Starts the quiet time when the rider taps I'm OK, so one crash doesn't alarm twice. */
export function quietAfterAlarm(state: CrashState, now: number): CrashState {
  return { ...state, suspect: null, quietUntil: Math.max(state.quietUntil, now + REARM_MS) };
}

/** Seconds left on the countdown, never below zero. */
export function secondsLeft(startedAt: number, now: number, total = COUNTDOWN_S): number {
  return Math.max(0, Math.ceil(total - (now - startedAt) / 1000));
}

/** Longest the countdown waits off screen (for an open sheet to step aside) without counting down. */
export const COUNTDOWN_HIDDEN_MAX_MS = 2000;

/**
 * When the countdown's clock starts: the alarm time, moved later by however long the countdown sat
 * hidden after it mounted (an open sheet stepping aside on iPhone and iPad), so the rider sees the
 * whole window to tap I'm OK. Never moved more than COUNTDOWN_HIDDEN_MAX_MS, so the alert still sends.
 */
export function countdownStart(startedAt: number, mountedAt: number, shownAt: number | null, now: number): number {
  return startedAt + Math.min(COUNTDOWN_HIDDEN_MAX_MS, Math.max(0, (shownAt ?? now) - mountedAt));
}

/** The chat message the group gets with the EMERGENCY alert. */
export function crashMessage(cause: CrashCause): string {
  return cause === 'rollover'
    ? 'Possible Crash: my phone detected a rollover and I didn’t answer the I’m OK check. Check on me.'
    : 'Possible Crash: my phone detected a hard hit and I didn’t answer the I’m OK check. Check on me.';
}

export function parseCrashSettings(raw: string | null): CrashSettings {
  if (!raw) return DEFAULT_CRASH_SETTINGS;
  try {
    const v = JSON.parse(raw) as Partial<CrashSettings>;
    return {
      enabled: typeof v.enabled === 'boolean' ? v.enabled : DEFAULT_CRASH_SETTINGS.enabled,
      sensitivity: v.sensitivity === 'low' || v.sensitivity === 'high' || v.sensitivity === 'normal' ? v.sensitivity : 'normal',
    };
  } catch {
    return DEFAULT_CRASH_SETTINGS;
  }
}
