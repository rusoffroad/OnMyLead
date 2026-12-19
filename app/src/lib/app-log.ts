import { AppState, Platform } from 'react-native';

import { addEntry, formatLog, requestLine, type LogEntry, type LogKind } from '@/core/app-log';
import { rememberScreen } from '@/core/contact';
import { isNoAnswer, nextRoute, START_ROUTE, type FetchRoute } from '@/core/stuck-connection';
import { freshAnswerHeader } from '@/core/request-cache';
import { requestTimeoutMs } from '@/core/request-timeout';
import { guardRefreshAnswer, isRefreshRequest } from '@/core/session-refresh';

/**
 * The in-memory activity log a bug report carries (see core/app-log.ts for what it keeps and what
 * it never keeps). startAppLog() runs once at launch; Contact Us reads it with appLogText().
 */
let log: LogEntry[] = [];
let trail: string[] = [];
let started = false;

export function logEvent(kind: LogKind, text: string) {
  try {
    log = addEntry(log, { at: Date.now(), kind, text });
  } catch {
    // The log must never break the app.
  }
}

/** Called on every screen change (route pattern only). */
export function logScreen(screen: string) {
  trail = rememberScreen(trail, screen);
  logEvent('screen', screen);
}

export const screenTrail = (): readonly string[] => trail;
export const appLogText = () => formatLog(log);

const describe = (args: unknown[]) =>
  args.map((a) => (a instanceof Error ? `${a.name}: ${a.message}` : typeof a === 'string' ? a : safeJson(a))).join(' ');

function safeJson(a: unknown): string {
  try {
    return JSON.stringify(a)?.slice(0, 200) ?? String(a);
  } catch {
    return String(a);
  }
}

/** Starts recording errors, warnings and the app going to the background and back. */
export function startAppLog() {
  if (started) return;
  started = true;
  logEvent('app', Platform.OS === 'web' ? 'Opened the website' : `Started on ${Platform.OS} ${String(Platform.Version ?? '')}`.trim());

  for (const level of ['error', 'warn'] as const) {
    const original = console[level];
    console[level] = (...args: unknown[]) => {
      logEvent(level, describe(args));
      original.apply(console, args);
    };
  }

  // Errors nothing caught: React Native's global handler (Sentry's runs after ours), or the browser's.
  const g = globalThis as unknown as {
    ErrorUtils?: { getGlobalHandler: () => (e: unknown, fatal?: boolean) => void; setGlobalHandler: (h: (e: unknown, fatal?: boolean) => void) => void };
    addEventListener?: (type: string, fn: (e: { error?: unknown; message?: string; reason?: unknown }) => void) => void;
  };
  if (g.ErrorUtils) {
    const previous = g.ErrorUtils.getGlobalHandler();
    g.ErrorUtils.setGlobalHandler((e, fatal) => {
      logEvent('error', `${fatal ? 'Crash' : 'Uncaught'}: ${describe([e])}`);
      previous?.(e, fatal);
    });
  } else if (Platform.OS === 'web' && g.addEventListener) {
    g.addEventListener('error', (e) => logEvent('error', `Uncaught: ${describe([e.error ?? e.message])}`));
    g.addEventListener('unhandledrejection', (e) => logEvent('error', `Unhandled promise: ${describe([e.reason])}`));
  }

  AppState.addEventListener('change', (s) => {
    if (s === 'active') logEvent('app', 'Came back to the app');
    else if (s === 'background') logEvent('app', 'Went to the background');
  });
}

/**
 * fetch for the Supabase client: the same, plus a log line when a request fails, plus a time cap
 * on sign-in and database calls (core/request-timeout.ts) so one hung request can't hold the
 * supabase-js session lock and stall every later request. On phones, reads also carry a header
 * that keeps the phone's HTTP cache out of it (core/request-cache.ts).
 */
export const loggedFetch: typeof fetch = async (input, init) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : (input as Request).url;
  const method = init?.method ?? (typeof input === 'object' && 'method' in input ? (input as Request).method : 'GET');
  const cap = requestTimeoutMs(url, !!init?.signal);
  const controller = cap != null ? new AbortController() : null;
  const timer = controller && cap != null ? setTimeout(() => controller.abort(), cap) : null;
  const viaAlternate = route.useAlternate && alternateFetch != null;
  // Phones never answer a Supabase read from their own HTTP cache (core/request-cache.ts).
  const fresh = freshAnswerHeader(url, method, Platform.OS);
  if (fresh) {
    const headers = new Headers(init?.headers ?? (typeof input === 'object' && 'headers' in input ? (input as Request).headers : undefined));
    headers.set('Cache-Control', fresh);
    init = { ...init, headers };
  }
  let res: Response;
  try {
    res = viaAlternate
      ? ((await alternateFetch!(url, { ...(init as object), signal: controller?.signal ?? init?.signal ?? undefined } as never)) as unknown as Response)
      : await fetch(input, controller ? { ...init, signal: controller.signal } : init);
    if (!res.ok) logEvent('request', requestLine(method, url, res.status));
    noteOutcome('answer');
  } catch (e) {
    // An abort from our own cap reads as a timeout, which the outbox treats as no answer.
    const err = controller?.signal.aborted ? new Error('Network request timed out') : e;
    logEvent('request', requestLine(method, url, (err as Error)?.message ?? 'no response'));
    noteOutcome(isNoAnswer((err as Error)?.message) ? 'no-answer' : 'other-error');
    throw err;
  } finally {
    if (timer) clearTimeout(timer);
  }
  // A failed token refresh signs the rider out only when the server says the session is gone
  // (core/session-refresh.ts); any other failure is thrown as no answer and retried.
  if (!res.ok && isRefreshRequest(url)) {
    try {
      const final = await guardRefreshAnswer(url, res);
      logEvent('app', 'Sign-in ended by the server');
      return final;
    } catch (e) {
      logEvent('request', `Sign-in refresh: ${(e as Error).message}`);
      throw e;
    }
  }
  return res;
};

/**
 * Expo's own fetch, a second way to reach the server with its own connections. After a run of
 * requests that got no answer at all, requests switch to the other one (core/stuck-connection.ts).
 * Phones only; the website keeps the browser's fetch.
 */
const alternateFetch: ((url: string, init?: object) => Promise<unknown>) | null = (() => {
  if (Platform.OS === 'web') return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return (require('expo/fetch') as { fetch: (url: string, init?: object) => Promise<unknown> }).fetch;
  } catch {
    return null;
  }
})();

let route: FetchRoute = START_ROUTE;
function noteOutcome(outcome: 'answer' | 'no-answer' | 'other-error') {
  const next = nextRoute(route, outcome);
  if (next.useAlternate !== route.useAlternate && alternateFetch) {
    logEvent('request', `Requests kept getting no answer: switching to ${next.useAlternate ? 'Expo' : 'the standard'} connection`);
  }
  route = next;
}
