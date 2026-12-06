/**
 * Bluetooth Sharing: Ride Mode passes locations, status taps and messages phone to phone over
 * Bluetooth when there is no cell service (lib/nearby.ts drives it, modules/onmylead-nearby is the
 * radio). This file is the part that has to be right on every device: the packet format, the
 * encryption, and which packets a phone keeps and passes on (the mesh).
 *
 * The mesh, in one paragraph: every phone keeps the newest spot it knows for each rider and every
 * recent tap, message and receipt, and sends all of it to every phone in range, every few seconds.
 * Whatever a phone hears that is new, it keeps and sends on too, up to MAX_HOPS phones down the
 * line, so a strung-out group stays in touch through the riders in between. A phone that has
 * service is also a gateway: it puts what the server knows about the ride (other riders' spots,
 * taps and messages) onto the air for the riders near it with no service, and uploads what it
 * hears from them. EMERGENCY always goes first.
 *
 * Privacy, the same promise as sharing over the internet:
 * - Every packet is encrypted with the ride's key (AES-256-GCM), which only joined riders get
 *   from the server, while they have service. A phone that is not on the ride sees an OnMyLead
 *   phone nearby and random bytes, never a name, a rider or a spot.
 * - The 4-byte ride tag that lets phones skip other rides' packets changes every 15 minutes, so it
 *   can't be used to follow a ride around.
 * - Each packet also carries a code made with the sending rider's own key (HMAC-SHA256), which
 *   only that rider and the server know. Other phones pass it on untouched; when any phone gets
 *   service and uploads what it heard, the server checks the code (supabase migrations
 *   20261104060000_bluetooth_sharing.sql and 20261104100000_bluetooth_mesh.sql), so nobody can
 *   place another rider somewhere they are not or put words in their mouth on the server.
 *   Gateway packets (FLAG_FROM_SERVER) carry no code: they came from the server, so they are never
 *   uploaded back, and phones show them the way they show anything else sealed with the ride key.
 * - Only riders sharing their location send it; a phone relays others for a limited time and
 *   number of hops, and forgets them when the ride ends.
 */
import { gcm } from '@noble/ciphers/aes';
import { hmac } from '@noble/hashes/hmac';
import { sha256 } from '@noble/hashes/sha2';

/** Same values as lib/types RiderStatusKind (core stays free of app imports). */
export type RiderStatusKind =
  | 'ok' | 'stopped' | 'need_fuel' | 'mechanical' | 'flat_tire' | 'stuck' | 'lost' | 'need_help' | 'emergency';

/** Bluetooth service and characteristic every OnMyLead phone uses (the same on iOS and Android). */
export const NEARBY_SERVICE_UUID = 'E3B1C7A0-5D4F-4E2A-9F61-0A6D1E7C4B21';
/** Other phones write packets here. */
export const NEARBY_INBOX_UUID = 'E3B1C7A1-5D4F-4E2A-9F61-0A6D1E7C4B21';
/** Phones that connected to this one get packets from here as notifications. */
export const NEARBY_OUTBOX_UUID = 'E3B1C7A2-5D4F-4E2A-9F61-0A6D1E7C4B21';

/** Packets stay under what one Bluetooth write can carry between any iPhone and Android phone. */
export const MAX_FRAME_BYTES = 180;
/** Text that fits in one message packet, in UTF-8 bytes. */
export const REPLY_PART_BYTES = 88;
/**
 * A message goes out in up to this many packets (one per REPLY_PART_BYTES). Any Ride Mode message
 * (RIDE_MESSAGE_MAX UTF-16 units, at most 3 UTF-8 bytes each, so 360 bytes) needs at most 5; the
 * sixth is headroom.
 */
export const MAX_REPLY_PARTS = 6;
/** A packet is passed on at most this many times after the phone that made it. */
export const MAX_HOPS = 6;
/** A rider's spot is passed on for this long after it was taken. */
export const POSITION_RELAY_SEC = 10 * 60;
/** A status tap or message is passed on for this long. Emergencies for longer. */
export const EVENT_RELAY_SEC = 30 * 60;
export const EMERGENCY_RELAY_SEC = 2 * 3600;
/** A receipt (delivered, seen) is passed on for this long. */
export const ACK_RELAY_SEC = 10 * 60;
/** How far ahead of this phone's clock a packet may claim to be (clocks drift). */
export const MAX_CLOCK_SKEW_SEC = 5 * 60;
/** The ride tag changes this often. */
export const TAG_WINDOW_SEC = 15 * 60;
/** Most packets one broadcast round sends, so a big group can't flood the link. */
export const MAX_FRAMES_PER_ROUND = 24;
/** How often a full round moves on in line: longer than the slowest radio round (10 s on Max Battery Saver), so every turn's pick goes out at least once. */
export const ROTATE_MS = 12_000;
/** How long an item must stay in the pick to count as sent: a margin over the slowest radio round (10 s on Max Battery Saver: LOW_ROUND_MS on Android, lowRoundSeconds on iPhone, ROUND_MS.low in lib/nearby.ts; keep them in step), so a round surely went out while it was picked. Erring long only slows the line; erring short would skip items. */
export const HELD_MS = 10_500;
/** Other riders' spots, and receipts, a full round always makes room for. */
export const SPOT_SHARE = 6;
export const ACK_SHARE = 2;

const MAGIC = 0x4f; // "O"
const VERSION = 1;
const HEADER = 1 + 1 + 4 + 12; // magic, version, ride tag, nonce
const MAC_BYTES = 16;
/** The code on a packet that came from the server through a gateway phone: none. */
export const NO_MAC = '00'.repeat(MAC_BYTES);

/** The order is part of the packet format: add new kinds at the end only. */
export const STATUS_KINDS: readonly RiderStatusKind[] = [
  'ok', 'stopped', 'need_fuel', 'mechanical', 'flat_tire', 'stuck', 'lost', 'need_help', 'emergency',
];

/** Status flag, bit 0: sent by Crash Alert ("Possible Crash"). Checked by the server's code. */
export const FLAG_POSSIBLE_CRASH = 1;
/**
 * Any packet, bit 1: put on the air by a phone with service, from what the server knows. It has
 * no rider code and is never uploaded. Not part of the server's code.
 */
export const FLAG_FROM_SERVER = 2;
/** The flag bits that are the rider's own (the rest describe the relay). */
const RIDER_FLAGS = FLAG_POSSIBLE_CRASH;

/** Receipt states, in order: a phone got it; a rider saw it on screen. */
export const ACK_DELIVERED = 1;
export const ACK_SEEN = 2;

type Common = {
  /** The rider who made the packet (for a receipt: the rider whose phone got the item). */
  userId: string;
  /** Epoch seconds when it was made (a fix: when it was taken; a tap: when it was tapped). */
  at: number;
  /** How many phones passed it on after the first one. */
  hops: number;
  /** FLAG_* bits. */
  flags: number;
  /** The sending rider's own code (hex), checked by the server on upload; NO_MAC from a gateway. */
  mac: string;
};

export type NearbyPosition = Common & {
  kind: 'position';
  latE7: number;
  lngE7: number;
  /** Metres, or null when unknown. */
  accuracyM: number | null;
  /** Centimetres per second, or null. */
  speedCms: number | null;
  /** Tenths of a degree, 0 to 3599, or null. */
  headingDd: number | null;
};

export type NearbyStatus = Common & {
  kind: 'status';
  id: string;
  status: RiderStatusKind;
  latE7: number | null;
  lngE7: number | null;
};

/** A quick reply or typed message (a ride_messages row of kind 'status'). */
export type NearbyReply = Common & {
  kind: 'reply';
  id: string;
  /** The whole message once every part is in; one part's text on the air. */
  body: string;
  /** Which part this packet is (0-based) and how many there are. */
  part: number;
  parts: number;
};

/** A receipt: this rider's phone got a tap or message (and they saw it, at ACK_SEEN). */
export type NearbyAck = Common & {
  kind: 'ack';
  /** The tap or message it is about. */
  id: string;
  state: number;
};

/**
 * A rider took back one of their own taps or messages (Cancel on the Ride Mode card). Phones that
 * hear it drop the item and won't take it again, and a gateway uploads it so the server cancels it
 * too. Phones on builds before 3.1 don't know this packet and skip it.
 */
export type NearbyCancel = Common & {
  kind: 'cancel';
  /** The tap or message taken back. */
  id: string;
};

export type NearbyItem = NearbyPosition | NearbyStatus | NearbyReply | NearbyAck | NearbyCancel;

/** An item before the hop count and the rider's code are added. */
export type UnsignedItem =
  | Omit<NearbyPosition, 'mac' | 'hops'>
  | Omit<NearbyStatus, 'mac' | 'hops'>
  | Omit<NearbyReply, 'mac' | 'hops'>
  | Omit<NearbyAck, 'mac' | 'hops'>
  | Omit<NearbyCancel, 'mac' | 'hops'>;

export type RideKeys = {
  rideId: string;
  /** 32 bytes, the same for every joined rider. */
  rideKey: Uint8Array;
  /** 32 bytes, this rider's own; only this rider and the server have it. */
  riderKey: Uint8Array;
};

// ---------------------------------------------------------------------------
// Bytes
// ---------------------------------------------------------------------------

// UTF-8 by hand: not every JavaScript engine the app runs on has TextDecoder.
const enc = {
  encode(s: string): Uint8Array {
    const out: number[] = [];
    for (const ch of s) {
      const c = ch.codePointAt(0)!;
      if (c < 0x80) out.push(c);
      else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
      else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
      else out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    }
    return Uint8Array.from(out);
  },
};
const dec = {
  decode(b: Uint8Array): string {
    let s = '';
    for (let i = 0; i < b.length;) {
      const x = b[i];
      const n = x < 0x80 ? 1 : x >= 0xf0 ? 4 : x >= 0xe0 ? 3 : x >= 0xc0 ? 2 : 0;
      if (!n || i + n > b.length) throw new Error('bad utf-8');
      let c = n === 1 ? x : x & (0xff >> (n + 1));
      for (let k = 1; k < n; k++) {
        if ((b[i + k] & 0xc0) !== 0x80) throw new Error('bad utf-8');
        c = (c << 6) | (b[i + k] & 63);
      }
      s += String.fromCodePoint(c);
      i += n;
    }
    return s;
  },
};

export function toHex(b: Uint8Array): string {
  let s = '';
  for (const x of b) s += x.toString(16).padStart(2, '0');
  return s;
}

export function fromHex(s: string): Uint8Array {
  if (!/^(?:[0-9a-f]{2})*$/i.test(s)) throw new Error('bad hex');
  const out = new Uint8Array(s.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(s.slice(i * 2, i * 2 + 2), 16);
  return out;
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

export function toBase64(b: Uint8Array): string {
  let s = '';
  for (let i = 0; i < b.length; i += 3) {
    const n = (b[i] << 16) | ((b[i + 1] ?? 0) << 8) | (b[i + 2] ?? 0);
    s += B64[(n >> 18) & 63] + B64[(n >> 12) & 63];
    s += i + 1 < b.length ? B64[(n >> 6) & 63] : '=';
    s += i + 2 < b.length ? B64[n & 63] : '=';
  }
  return s;
}

export function fromBase64(s: string): Uint8Array {
  const clean = s.replace(/[^A-Za-z0-9+/]/g, '');
  const out: number[] = [];
  for (let i = 0; i < clean.length; i += 4) {
    const n = (B64.indexOf(clean[i]) << 18) | (B64.indexOf(clean[i + 1]) << 12)
      | ((B64.indexOf(clean[i + 2] ?? 'A') & 63) << 6) | (B64.indexOf(clean[i + 3] ?? 'A') & 63);
    out.push((n >> 16) & 255);
    if (i + 2 < clean.length) out.push((n >> 8) & 255);
    if (i + 3 < clean.length) out.push(n & 255);
  }
  return Uint8Array.from(out);
}

function uuidBytes(id: string): Uint8Array {
  const hex = id.replace(/-/g, '').toLowerCase();
  if (hex.length !== 32) throw new Error('bad id');
  return fromHex(hex);
}

function bytesUuid(b: Uint8Array): string {
  const h = toHex(b);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

const NONE_I32 = 0x7fffffff;
const NONE_U16 = 0xffff;

class Writer {
  private buf: number[] = [];
  u8(v: number) { this.buf.push(v & 255); }
  u16(v: number) { this.buf.push((v >> 8) & 255, v & 255); }
  u32(v: number) { this.buf.push((v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255); }
  i32(v: number) { this.u32(v >>> 0); }
  bytes(b: Uint8Array) { for (const x of b) this.buf.push(x); }
  done() { return Uint8Array.from(this.buf); }
}

class Reader {
  private i = 0;
  constructor(private b: Uint8Array) {}
  private need(n: number) { if (this.i + n > this.b.length) throw new Error('short'); }
  u8() { this.need(1); return this.b[this.i++]; }
  u16() { this.need(2); const v = (this.b[this.i] << 8) | this.b[this.i + 1]; this.i += 2; return v; }
  u32() { this.need(4); const v = ((this.b[this.i] << 24) | (this.b[this.i + 1] << 16) | (this.b[this.i + 2] << 8) | this.b[this.i + 3]) >>> 0; this.i += 4; return v; }
  i32() { return this.u32() | 0; }
  bytes(n: number) { this.need(n); const v = this.b.slice(this.i, this.i + n); this.i += n; return v; }
  get left() { return this.b.length - this.i; }
}

// ---------------------------------------------------------------------------
// Keys, tags and the rider's own code
// ---------------------------------------------------------------------------

/** The ride tag for the 15-minute window holding `atSec`. */
export function rideTag(rideKey: Uint8Array, atSec: number): Uint8Array {
  const w = new Writer();
  w.u32(Math.floor(atSec / TAG_WINDOW_SEC));
  return hmac(sha256, rideKey, Uint8Array.from([...enc.encode('onmylead-nearby-tag'), ...w.done()])).slice(0, 4);
}

const opt = (v: number | null) => (v == null ? '' : String(v));

/**
 * The exact text the rider's code covers. The server builds the same text from the uploaded
 * numbers (whole numbers only, so nothing depends on how a decimal is printed). A message's code
 * covers the whole text, the same in every part.
 */
export function canonical(rideId: string, item: UnsignedItem): string {
  const base = `${rideId}|${item.userId}`;
  switch (item.kind) {
    case 'position':
      return `p|${base}|${item.latE7}|${item.lngE7}|${opt(item.accuracyM)}|${opt(item.speedCms)}|${opt(item.headingDd)}|${item.at}`;
    case 'status':
      return `s|${base}|${item.id}|${item.status}|${item.flags & RIDER_FLAGS}|${opt(item.latE7)}|${opt(item.lngE7)}|${item.at}`;
    case 'reply':
      return `r|${base}|${item.id}|${item.body}|${item.at}`;
    case 'ack':
      return `a|${base}|${item.id}|${item.state}|${item.at}`;
    case 'cancel':
      return `c|${base}|${item.id}|${item.at}`;
  }
}

export function riderMac(riderKey: Uint8Array, rideId: string, item: UnsignedItem): string {
  return toHex(hmac(sha256, riderKey, enc.encode(canonical(rideId, item))).slice(0, MAC_BYTES));
}

// ---------------------------------------------------------------------------
// Packets
// ---------------------------------------------------------------------------

const TYPE = { position: 1, status: 2, reply: 3, ack: 4, cancel: 5 } as const;

function encodeBody(item: NearbyItem): Uint8Array {
  const w = new Writer();
  w.u8(TYPE[item.kind]);
  w.u8(item.flags);
  w.u8(item.hops);
  w.bytes(uuidBytes(item.userId));
  w.u32(item.at);
  w.bytes(fromHex(item.mac));
  if (item.kind === 'position') {
    w.i32(item.latE7);
    w.i32(item.lngE7);
    w.u16(item.accuracyM == null ? NONE_U16 : Math.min(NONE_U16 - 1, item.accuracyM));
    w.u16(item.speedCms == null ? NONE_U16 : Math.min(NONE_U16 - 1, item.speedCms));
    w.u16(item.headingDd == null ? NONE_U16 : item.headingDd);
  } else if (item.kind === 'status') {
    w.bytes(uuidBytes(item.id));
    w.u8(STATUS_KINDS.indexOf(item.status));
    w.i32(item.latE7 ?? NONE_I32);
    w.i32(item.lngE7 ?? NONE_I32);
  } else if (item.kind === 'reply') {
    w.bytes(uuidBytes(item.id));
    w.u8((item.part << 4) | item.parts);
    const text = enc.encode(item.body);
    if (text.length > REPLY_PART_BYTES) throw new Error('part too long');
    w.u8(text.length);
    w.bytes(text);
  } else if (item.kind === 'ack') {
    w.bytes(uuidBytes(item.id));
    w.u8(item.state);
  } else {
    w.bytes(uuidBytes(item.id));
  }
  return w.done();
}

function decodeBody(b: Uint8Array): NearbyItem | null {
  const r = new Reader(b);
  const type = r.u8();
  const flags = r.u8();
  const hops = r.u8();
  const userId = bytesUuid(r.bytes(16));
  const at = r.u32();
  const mac = toHex(r.bytes(MAC_BYTES));
  const common = { userId, at, hops, flags, mac };
  if (type === TYPE.position) {
    const latE7 = r.i32();
    const lngE7 = r.i32();
    const acc = r.u16();
    const speed = r.u16();
    const heading = r.u16();
    if (Math.abs(latE7) > 900_000_000 || Math.abs(lngE7) > 1_800_000_000) return null;
    return {
      kind: 'position', ...common, latE7, lngE7,
      accuracyM: acc === NONE_U16 ? null : acc,
      speedCms: speed === NONE_U16 ? null : speed,
      headingDd: heading === NONE_U16 || heading > 3599 ? null : heading,
    };
  }
  if (type === TYPE.status) {
    const id = bytesUuid(r.bytes(16));
    // A kind added by a newer app version: this phone can't show it, so it drops it.
    const status = STATUS_KINDS[r.u8()];
    const lat = r.i32();
    const lng = r.i32();
    if (!status) return null;
    const hasSpot = lat !== NONE_I32 && lng !== NONE_I32;
    return { kind: 'status', ...common, id, status, latE7: hasSpot ? lat : null, lngE7: hasSpot ? lng : null };
  }
  if (type === TYPE.reply) {
    const id = bytesUuid(r.bytes(16));
    const pp = r.u8();
    const part = pp >> 4;
    const parts = pp & 15;
    const len = r.u8();
    if (len > REPLY_PART_BYTES || parts < 1 || parts > MAX_REPLY_PARTS || part >= parts) return null;
    return { kind: 'reply', ...common, id, body: dec.decode(r.bytes(len)), part, parts };
  }
  if (type === TYPE.ack) {
    const id = bytesUuid(r.bytes(16));
    const state = r.u8();
    if (state !== ACK_DELIVERED && state !== ACK_SEEN) return null;
    return { kind: 'ack', ...common, id, state };
  }
  if (type === TYPE.cancel) {
    return { kind: 'cancel', ...common, id: bytesUuid(r.bytes(16)) };
  }
  return null;
}

/** Encrypts one item for the air. `nonce` must be 12 fresh random bytes. */
export function sealFrame(rideKey: Uint8Array, item: NearbyItem, nonce: Uint8Array, nowSec: number): Uint8Array {
  if (nonce.length !== 12) throw new Error('nonce must be 12 bytes');
  const header = new Writer();
  header.u8(MAGIC);
  header.u8(VERSION);
  header.bytes(rideTag(rideKey, nowSec));
  header.bytes(nonce);
  const h = header.done();
  const sealed = gcm(rideKey, nonce, h).encrypt(encodeBody(item));
  const out = new Uint8Array(h.length + sealed.length);
  out.set(h);
  out.set(sealed, h.length);
  return out;
}

/** Opens a packet from the air, or null if it isn't for this ride, was changed, or is malformed. */
export function openFrame(rideKey: Uint8Array, frame: Uint8Array, nowSec: number): NearbyItem | null {
  if (frame.length < HEADER + 16 || frame[0] !== MAGIC || frame[1] !== VERSION) return null;
  const tag = frame.slice(2, 6);
  // This window or the one before, so a packet sealed just before the change still opens.
  const ok = [nowSec, nowSec - TAG_WINDOW_SEC, nowSec + TAG_WINDOW_SEC].some((t) => sameBytes(rideTag(rideKey, t), tag));
  if (!ok) return null;
  try {
    const body = gcm(rideKey, frame.slice(6, HEADER), frame.slice(0, HEADER)).decrypt(frame.slice(HEADER));
    return decodeBody(body);
  } catch {
    return null;
  }
}

function sameBytes(a: Uint8Array, b: Uint8Array) {
  return a.length === b.length && a.every((x, i) => x === b[i]);
}

/** Fits a message into MAX_REPLY_PARTS packets, cutting at a whole character. */
export function fitReply(body: string): string {
  // No trailing space at a cut: the parts are split again from this text and must join back to it.
  return splitReply(body).join('').trimEnd();
}

/**
 * Splits a message's text into the pieces that each fit one packet, at whole characters, keeping
 * at most MAX_REPLY_PARTS pieces (the rest is cut).
 */
export function splitReply(body: string): string[] {
  const out: string[] = [];
  let cur = '';
  for (const ch of body.trim()) {
    if (enc.encode(cur + ch).length > REPLY_PART_BYTES) {
      out.push(cur);
      cur = '';
      if (out.length === MAX_REPLY_PARTS) return out;
    }
    cur += ch;
  }
  if (cur || !out.length) out.push(cur);
  return out;
}

export const toE7 = (deg: number) => Math.round(deg * 1e7);
export const fromE7 = (v: number) => v / 1e7;

// ---------------------------------------------------------------------------
// What a phone keeps and passes on
// ---------------------------------------------------------------------------

const relaySec = (item: NearbyItem) =>
  item.kind === 'position' ? POSITION_RELAY_SEC
    : item.kind === 'ack' ? ACK_RELAY_SEC
      // A cancel lives as long as the longest tap it can take back (an EMERGENCY), so a late copy
      // of the tap still meets it.
      : (item.kind === 'status' && item.status === 'emergency') || item.kind === 'cancel' ? EMERGENCY_RELAY_SEC
        : EVENT_RELAY_SEC;

/** Sending order: emergencies first, then other taps and cancels, then messages, then spots (own first), then receipts. */
function rank(item: NearbyItem, myId: string): number {
  if (item.kind === 'status') return item.status === 'emergency' ? 0 : 1;
  if (item.kind === 'cancel') return 1;
  if (item.kind === 'reply') return 2;
  if (item.kind === 'position') return item.userId === myId ? 3 : 4;
  return 5;
}

/**
 * At most MAX_FRAMES_PER_ROUND items, in sending order: the rider's own spot is always kept, and a
 * message's parts go together or not at all, so a full round never ends partway through a message.
 * When taps or messages don't all fit, the ones that went out longest ago (`lastSent`, by id; never
 * sent counts as longest ago) go first, so every one gets its turn however many arrive.
 */
export function pickFrames<T extends NearbyItem>(items: T[], myId: string, lastSent: (key: string) => number = () => -1): T[] {
  const own = items.find((i) => i.kind === 'position' && i.userId === myId);
  const sos = items.filter((i) => i.kind === 'status' && i.status === 'emergency');
  // Emergencies, then the rider's own spot, go out first: a slow link that can't finish the round
  // still carries them.
  if (items.length <= MAX_FRAMES_PER_ROUND) {
    const lead = own ? [...sos, own] : sos;
    return [...lead, ...items.filter((i) => !lead.includes(i))];
  }
  // Picked in priority order, and sent in that order too, so a link that can't finish the round
  // loses only the least important frames.
  const out: T[] = [];
  const picked = new Set<T>();
  let left = MAX_FRAMES_PER_ROUND;
  const take = (g: T[]) => { for (const i of g) { out.push(i); picked.add(i); } left -= g.length; };
  // Everything else waits in line: what went out longest ago first, ties in a fixed order by key
  // (not by time, so a rider's new fix or a new tap doesn't reshuffle the pick before it goes out),
  // so every spot, tap, message and receipt gets its turn however many are live.
  const inLine = <G,>(list: G[], keyOf: (g: G) => string) =>
    list.map((g) => ({ g, k: keyOf(g), sent: lastSent(keyOf(g)) }))
      .sort((a, b) => a.sent - b.sent || (a.k < b.k ? -1 : a.k > b.k ? 1 : 0))
      .map((x) => x.g);
  // Each kind is put in line once; what's already picked is skipped when a line is used.
  const lines = new Map<NearbyItem['kind'], T[]>();
  for (const kind of ['position', 'ack', 'status', 'cancel'] as const) lines.set(kind, inLine(items.filter((i) => i.kind === kind), roundKey));
  const waiting = (kind: NearbyItem['kind']) => (lines.get(kind) ?? []).filter((i) => !picked.has(i));
  // Emergencies (leaving room for the own spot), the own spot, then the rider's own taps.
  for (const i of sos) if (left > (own ? 1 : 0)) take([i]);
  if (own) take([own]);
  for (const i of items) if ((i.kind === 'status' || i.kind === 'cancel') && i.userId === myId && !picked.has(i) && left > 0) take([i]);
  // Then a share of other riders' spots and of receipts, so locations and "Seen by" keep moving
  // through the mesh however many taps and messages are live.
  let n = 0;
  for (const i of waiting('position')) if (n < SPOT_SHARE && left > 0) { take([i]); n++; }
  n = 0;
  for (const i of waiting('ack')) if (n < ACK_SHARE && left > 0) { take([i]); n++; }
  const messages = new Map<string, T[]>();
  for (const i of items) {
    if (i.kind !== 'reply') continue;
    const g = messages.get(i.id);
    if (g) g.push(i); else messages.set(i.id, [i]);
  }
  const groups = [...messages.values()];
  // The newest by time; for two in the same second, the one stored last.
  let newestOwn: T[] | undefined;
  for (const g of groups) if (g[0].userId === myId && (!newestOwn || g[0].at >= newestOwn[0].at)) newestOwn = g;
  // Then the rider's newest own message, whole.
  const ownFits = !!newestOwn && newestOwn.length <= left;
  if (ownFits && newestOwn) take(newestOwn);
  // (When it doesn't fit now, it waits in line with the rest.)
  const ring = inLine(groups.filter((g) => !(ownFits && g === newestOwn)), (g) => roundKey(g[0]));
  // Then other riders' taps, leaving room for the first message in line that could fit,
  // so a crowd of taps can't keep every message off the air.
  const next = ring.find((g) => g.length <= left);
  const hold = next ? next.length : 0;
  for (const i of [...waiting('cancel'), ...waiting('status')]) if (left > hold) take([i]);
  // Then the other messages, whole, then the rest of the spots and receipts.
  for (const g of ring) if (g.length <= left) take(g);
  for (const i of [...waiting('position'), ...waiting('ack')]) if (left > 0) take([i]);
  return out;
}

/** Milliseconds from a monotonic clock when there is one (performance.now), else the given wall time. */
function monotonicMs(fallback: number): number {
  const p = (globalThis as { performance?: { now?: () => number } }).performance;
  return typeof p?.now === 'function' ? p.now() : fallback;
}

/** What the rotation tracks an item by: a rider's spot, a tap, a whole message, or a receipt. */
export function roundKey(i: NearbyItem): string {
  if (i.kind === 'position') return `p:${i.userId}`;
  if (i.kind === 'ack') return `a:${i.id}@${i.userId}`;
  if (i.kind === 'cancel') return `x:${i.id}`;
  return `${i.kind === 'reply' ? 'r' : 's'}:${i.id}`;
}

/** The key an event is kept under: taps and whole messages by id, message parts and receipts by more. */
const eventKey = (i: NearbyStatus | NearbyReply | NearbyAck | NearbyCancel) =>
  i.kind === 'reply' ? `${i.id}#${i.part}` : i.kind === 'ack' ? `${i.id}@${i.userId}` : i.kind === 'cancel' ? cancelKey(i.id) : i.id;

/** Where a cancel is kept: it also marks the item as taken back, so a late copy is turned away. */
const cancelKey = (id: string) => `x:${id.toLowerCase()}`;

export type Heard = {
  item: NearbyItem;
  heardAt: number;
  /** Already on the server, or going there from this phone itself (own items, gateway items). */
  uploaded: boolean;
  /** Made or bridged by this phone: goes out as is, without a hop added. */
  mine: boolean;
};

export type OwnReplyInput = { id: string; body: string; at: number };

/**
 * One phone's view of the ride over Bluetooth: its own latest spot, taps and messages, what the
 * server told it (when it has service), and what it heard from other phones. Keeps the newest
 * spot per rider, each tap, message part and receipt once, and decides what goes out each round.
 */
export class NearbyMesh {
  private positions = new Map<string, Heard>();
  private events = new Map<string, Heard>();
  /** Turns of ROTATE_MS: the turn each item last went out in a full round, by roundKey. */
  private turn = 0;
  private turnStarted = -Infinity;
  private sentTurn = new Map<string, number>();
  /**
   * The current pick (what the radio is sending), each with when it joined the pick. Counted as
   * sent when the turn ends, if it stayed in the pick for a whole radio round (HELD_MS).
   */
  private pickedNow = new Map<string, number>();

  /** Moves to the next turn every ROTATE_MS (by one even when rounds run late or the clock is set back). */
  private advanceTurn(now: number, live: Set<string>) {
    if (now - this.turnStarted < ROTATE_MS && now >= this.turnStarted) return;
    if (this.turnStarted !== -Infinity) {
      for (const [k, since] of this.pickedNow) if (now - since >= HELD_MS) this.sentTurn.set(k, this.turn);
      this.turn++;
    }
    this.pickedNow.clear();
    this.turnStarted = now;
    for (const id of this.sentTurn.keys()) if (!live.has(id)) this.sentTurn.delete(id);
  }

  readonly myId: string;

  constructor(readonly keys: RideKeys, myId: string) {
    // Ids go on the air as bytes and come back lower case; the codes must match either way.
    this.myId = myId.toLowerCase();
  }

  private sign(base: UnsignedItem): string {
    return riderMac(this.keys.riderKey, this.keys.rideId, base);
  }

  /** This rider's new fix. Returns the item, or null if it is not newer than the last one. */
  ownPosition(fix: { lat: number; lng: number; accuracyM: number | null; speedMps: number | null; headingDeg: number | null; at: number }): NearbyPosition | null {
    const base = { ...positionBase(this.myId, fix), flags: 0 };
    const prev = this.positions.get(this.myId);
    if (prev && prev.item.at >= base.at) return null;
    const item: NearbyPosition = { ...base, hops: 0, mac: this.sign(base) };
    // Our own spot never needs uploading from here: the phone sends it itself with service.
    this.positions.set(this.myId, { item, heardAt: fix.at, uploaded: true, mine: true });
    return item;
  }

  /** Stops sending this rider's own spot (their share ended). */
  clearOwnPosition() {
    this.positions.delete(this.myId);
  }

  ownStatus(s: { id: string; status: RiderStatusKind; flags?: number; lat: number | null; lng: number | null; at: number }): NearbyStatus {
    const base = {
      kind: 'status' as const, userId: this.myId, id: s.id.toLowerCase(), status: s.status, flags: (s.flags ?? 0) & RIDER_FLAGS,
      latE7: s.lat == null ? null : toE7(s.lat), lngE7: s.lng == null ? null : toE7(s.lng), at: Math.floor(s.at / 1000),
    };
    const item: NearbyStatus = { ...base, hops: 0, mac: this.sign(base) };
    this.events.set(item.id, { item, heardAt: s.at, uploaded: true, mine: true });
    return item;
  }

  /** This rider's quick reply or typed message, as the packets it goes out in. */
  ownReply(r: OwnReplyInput): NearbyReply[] {
    const body = fitReply(r.body);
    const at = Math.floor(r.at / 1000);
    const id = r.id.toLowerCase();
    const mac = this.sign({ kind: 'reply', userId: this.myId, id, body, at, part: 0, parts: 1, flags: 0 });
    return this.storeReplyParts({ userId: this.myId, id, body, at, flags: 0, mac }, r.at, true);
  }

  private storeReplyParts(r: { userId: string; id: string; body: string; at: number; flags: number; mac: string }, heardAt: number, mine: boolean): NearbyReply[] {
    const pieces = splitReply(r.body);
    const items = pieces.map((body, part): NearbyReply => ({
      kind: 'reply', userId: r.userId, id: r.id, body, at: r.at, part, parts: pieces.length, flags: r.flags, hops: 0, mac: r.mac,
    }));
    for (const item of items) this.events.set(eventKey(item), { item, heardAt, uploaded: true, mine });
    return items;
  }

  /**
   * This phone got (ACK_DELIVERED) or this rider saw (ACK_SEEN) another rider's tap or message.
   * Returns the receipt to send, or null when one at least as far along already went out.
   */
  ownAck(id: string, state: number, at: number): NearbyAck | null {
    const base = { kind: 'ack' as const, userId: this.myId, id: id.toLowerCase(), state, at: Math.floor(at / 1000), flags: 0 };
    const prev = this.events.get(eventKey(base as NearbyAck));
    if (prev && prev.item.kind === 'ack' && prev.item.state >= state) return null;
    const item: NearbyAck = { ...base, hops: 0, mac: this.sign(base) };
    this.events.set(eventKey(item), { item, heardAt: at, uploaded: true, mine: true });
    return item;
  }

  /** Drops a tap or message the rider cancelled, so it stops going out. */
  forget(id: string) {
    const key = id.toLowerCase();
    for (const k of [...this.events.keys()]) if (k === key || k.startsWith(`${key}#`)) this.events.delete(k);
  }

  /**
   * This rider took back one of their own taps or messages: it stops going out here, and the
   * returned cancel tells the phones that already have it to drop it too.
   */
  ownCancel(id: string, at: number): NearbyCancel {
    this.forget(id);
    const base = { kind: 'cancel' as const, userId: this.myId, id: id.toLowerCase(), at: Math.floor(at / 1000), flags: 0 };
    const item: NearbyCancel = { ...base, hops: 0, mac: this.sign(base) };
    this.events.set(cancelKey(item.id), { item, heardAt: at, uploaded: true, mine: true });
    return item;
  }

  /** True once this tap or message has been taken back (heard here, or this rider's own). */
  isCancelled(id: string): boolean {
    return this.events.has(cancelKey(id));
  }

  /** Drops what this phone holds of an item its rider took back (only that rider's own). */
  private dropCancelled(c: NearbyCancel) {
    const key = c.id;
    for (const [k, h] of [...this.events]) {
      if ((k === key || k.startsWith(`${key}#`)) && h.item.userId === c.userId) this.events.delete(k);
    }
  }

  // --- Gateway: what the server knows, put on the air for riders near this phone with no service.

  /** Another rider's spot from the server. Returns it when it is newer than what this phone has. */
  bridgePosition(userId: string, fix: { lat: number; lng: number; accuracyM: number | null; speedMps: number | null; headingDeg: number | null; at: number }): NearbyPosition | null {
    const id = userId.toLowerCase();
    if (id === this.myId) return null;
    const base = { ...positionBase(id, fix), flags: FLAG_FROM_SERVER };
    const prev = this.positions.get(id);
    if (prev && prev.item.at >= base.at) return null;
    const item: NearbyPosition = { ...base, hops: 0, mac: NO_MAC };
    this.positions.set(id, { item, heardAt: fix.at, uploaded: true, mine: true });
    return item;
  }

  /** Another rider's status tap from the server. Returns it when this phone didn't have it. */
  bridgeStatus(s: { id: string; userId: string; status: RiderStatusKind; possibleCrash?: boolean; lat: number | null; lng: number | null; at: number }): NearbyStatus | null {
    const userId = s.userId.toLowerCase();
    const id = s.id.toLowerCase();
    if (userId === this.myId || this.events.has(id) || this.isCancelled(id) || !STATUS_KINDS.includes(s.status)) return null;
    const item: NearbyStatus = {
      kind: 'status', userId, id, status: s.status, flags: (s.possibleCrash ? FLAG_POSSIBLE_CRASH : 0) | FLAG_FROM_SERVER,
      latE7: s.lat == null ? null : toE7(s.lat), lngE7: s.lng == null ? null : toE7(s.lng), at: Math.floor(s.at / 1000), hops: 0, mac: NO_MAC,
    };
    this.events.set(id, { item, heardAt: s.at, uploaded: true, mine: true });
    return item;
  }

  /** Another rider's quick reply or message from the server. Returns its packets when new here. */
  bridgeReply(r: { id: string; userId: string; body: string; at: number }): NearbyReply[] {
    const userId = r.userId.toLowerCase();
    const id = r.id.toLowerCase();
    if (userId === this.myId || this.events.has(`${id}#0`) || this.isCancelled(id)) return [];
    return this.storeReplyParts({ userId, id, body: fitReply(r.body), at: Math.floor(r.at / 1000), flags: FLAG_FROM_SERVER, mac: NO_MAC }, r.at, true);
  }

  /** A receipt from the server (that rider's app saw the item). Returns it when new here. */
  bridgeAck(a: { id: string; userId: string; state: number; at: number }): NearbyAck | null {
    const userId = a.userId.toLowerCase();
    if (userId === this.myId) return null;
    const item: NearbyAck = { kind: 'ack', userId, id: a.id.toLowerCase(), state: a.state, at: Math.floor(a.at / 1000), flags: FLAG_FROM_SERVER, hops: 0, mac: NO_MAC };
    const prev = this.events.get(eventKey(item));
    if (prev && prev.item.kind === 'ack' && prev.item.state >= a.state) return null;
    this.events.set(eventKey(item), { item, heardAt: a.at, uploaded: true, mine: true });
    return item;
  }

  /**
   * A packet from the air. Returns the item when it is new to this phone (show it), or null when
   * it is for another ride, too old, from the future, a repeat, one of our own, or a part of a
   * message that isn't whole yet. A whole message comes back with its full text.
   */
  receive(frame: Uint8Array, now: number): NearbyItem | null {
    const nowSec = Math.floor(now / 1000);
    const item = openFrame(this.keys.rideKey, frame, nowSec);
    if (!item || item.userId === this.myId) return null;
    if (item.at > nowSec + MAX_CLOCK_SKEW_SEC || nowSec - item.at > relaySec(item)) return null;
    // From a gateway: the server has it, so it never needs uploading from here.
    const fromServer = (item.flags & FLAG_FROM_SERVER) !== 0;
    if (item.kind === 'position') {
      const prev = this.positions.get(item.userId);
      if (prev && prev.item.at >= item.at) return null;
      this.positions.set(item.userId, { item, heardAt: now, uploaded: fromServer, mine: false });
      return item;
    }
    const key = eventKey(item);
    const prev = this.events.get(key);
    if (prev && !(item.kind === 'ack' && prev.item.kind === 'ack' && item.state > prev.item.state)) return null;
    // A tap or message its rider already took back: a late copy is turned away.
    if ((item.kind === 'status' || item.kind === 'reply') && this.isCancelled(item.id)) return null;
    this.events.set(key, { item, heardAt: now, uploaded: fromServer, mine: false });
    if (item.kind === 'cancel') this.dropCancelled(item);
    if (item.kind === 'reply') return this.wholeReply(item.id);
    return item;
  }

  /** The whole message once every part is in, else null. */
  private wholeReply(id: string): NearbyReply | null {
    const first = this.events.get(`${id}#0`)?.item;
    if (!first || first.kind !== 'reply') return null;
    let body = '';
    for (let p = 0; p < first.parts; p++) {
      const part = this.events.get(`${id}#${p}`)?.item;
      if (!part || part.kind !== 'reply' || part.parts !== first.parts) return null;
      body += part.body;
    }
    return { ...first, body };
  }

  /** Everything still worth passing on, best first, aged out items dropped. */
  live(now: number): NearbyItem[] {
    const nowSec = Math.floor(now / 1000);
    for (const [k, h] of this.positions) if (nowSec - h.item.at > relaySec(h.item)) this.positions.delete(k);
    for (const [k, h] of this.events) if (nowSec - h.item.at > relaySec(h.item)) this.events.delete(k);
    return [...this.positions.values(), ...this.events.values()]
      .map((h) => h.item)
      .sort((a, b) => rank(a, this.myId) - rank(b, this.myId) || b.at - a.at);
  }

  /**
   * The packets for one broadcast round. Items heard from other phones go out with one more hop;
   * ones that already made MAX_HOPS stay here. When there are too many, this phone's own spot
   * always goes, a message goes whole or waits for a later round (never cut in the same place each
   * round), and the rest follow sending order.
   */
  outgoing(now: number, nonce: () => Uint8Array): Uint8Array[] {
    const nowSec = Math.floor(now / 1000);
    const heard = (i: NearbyItem) => (i.kind === 'position' ? this.positions.get(i.userId) : this.events.get(eventKey(i)));
    const items = this.live(now)
      .map((i) => (heard(i)?.mine ? i : { ...i, hops: i.hops + 1 }))
      .filter((i) => i.hops <= MAX_HOPS);
    const ids = new Set(items.map(roundKey));
    // Turn timing runs on a monotonic clock, so a phone clock corrected after a dead zone can't
    // credit items early (`now` stays the wall clock for frame times).
    const mono = monotonicMs(now);
    this.advanceTurn(mono, ids);
    const picked = pickFrames(items, this.myId, (id) => this.sentTurn.get(id) ?? -1);
    // Only what is still in the pick counts: anything dropped from it was replaced before it went out.
    const keys = new Set(picked.map(roundKey));
    for (const k of this.pickedNow.keys()) if (!keys.has(k)) this.pickedNow.delete(k);
    for (const k of keys) if (!this.pickedNow.has(k)) this.pickedNow.set(k, mono);
    return picked.map((i) => sealFrame(this.keys.rideKey, i, nonce(), nowSec));
  }

  /** Newest spot heard for each other rider. */
  heardPositions(): NearbyPosition[] {
    return [...this.positions.values()].map((h) => h.item as NearbyPosition).filter((p) => p.userId !== this.myId);
  }

  /** Others' spots, taps, whole messages and receipts not yet given to the server. */
  pendingUploads(): NearbyItem[] {
    const out: NearbyItem[] = [];
    for (const h of this.positions.values()) if (!h.uploaded) out.push(h.item);
    for (const h of this.events.values()) {
      if (h.uploaded) continue;
      if (h.item.kind === 'reply') {
        if (h.item.part !== 0) continue;
        const whole = this.wholeReply(h.item.id);
        if (whole) out.push(whole);
      } else out.push(h.item);
    }
    return out;
  }

  markUploaded(items: NearbyItem[]) {
    for (const i of items) {
      if (i.kind === 'reply') {
        for (let p = 0; p < i.parts; p++) {
          const h = this.events.get(`${i.id}#${p}`);
          if (h) h.uploaded = true;
        }
        continue;
      }
      const h = i.kind === 'position' ? this.positions.get(i.userId) : this.events.get(eventKey(i));
      // Only if it is still the same item (a newer spot may have arrived during the upload).
      if (h && h.item.at === i.at) h.uploaded = true;
    }
  }

  /** Receipts heard for one of this rider's taps or messages: who got it, and who saw it. */
  acksFor(id: string): { userId: string; state: number; at: number }[] {
    const key = id.toLowerCase();
    const out: { userId: string; state: number; at: number }[] = [];
    for (const h of this.events.values()) {
      if (h.item.kind === 'ack' && h.item.id === key && h.item.userId !== this.myId) out.push({ userId: h.item.userId, state: h.item.state, at: h.item.at });
    }
    return out;
  }
}

function positionBase(userId: string, fix: { lat: number; lng: number; accuracyM: number | null; speedMps: number | null; headingDeg: number | null; at: number }) {
  return {
    kind: 'position' as const,
    userId,
    at: Math.floor(fix.at / 1000),
    latE7: toE7(fix.lat),
    lngE7: toE7(fix.lng),
    accuracyM: fix.accuracyM == null ? null : Math.round(fix.accuracyM),
    speedCms: fix.speedMps == null || fix.speedMps < 0 ? null : Math.round(fix.speedMps * 100),
    headingDd: fix.headingDeg == null || fix.headingDeg < 0 ? null : Math.round(fix.headingDeg * 10) % 3600,
  };
}

/** The JSON one item is uploaded as (supabase function bluetooth_relay_upload). */
export function uploadRow(i: NearbyItem) {
  switch (i.kind) {
    case 'position':
      return { k: 'p', user_id: i.userId, lat_e7: i.latE7, lng_e7: i.lngE7, accuracy_m: i.accuracyM, speed_cms: i.speedCms, heading_dd: i.headingDd, at: i.at, mac: i.mac };
    case 'status':
      return { k: 's', user_id: i.userId, id: i.id, status: i.status, flags: i.flags & RIDER_FLAGS, lat_e7: i.latE7, lng_e7: i.lngE7, at: i.at, mac: i.mac };
    case 'reply':
      return { k: 'r', user_id: i.userId, id: i.id, body: i.body, at: i.at, mac: i.mac };
    case 'ack':
      return { k: 'a', user_id: i.userId, id: i.id, state: i.state, at: i.at, mac: i.mac };
    case 'cancel':
      return { k: 'c', user_id: i.userId, id: i.id, at: i.at, mac: i.mac };
  }
}

// ---------------------------------------------------------------------------
// Battery: how hard the radio works
// ---------------------------------------------------------------------------

/** 'normal': find and talk to phones quickly. 'low': the same, slower, for a long day. */
export type NearbyPower = 'normal' | 'low';

/**
 * How hard the radio should work right now. With service the server already keeps the group
 * together, so Bluetooth only backs it up: slow (riders in range or not; Dec 2026 battery pass,
 * when a whole group in range kept every phone's radio at full speed for two days). EMERGENCY and
 * other taps still go out at once on any power. With no service Bluetooth is what keeps the group
 * together, so it works quickly, unless the rider chose Max Battery Saver.
 */
export function nearbyPower(s: { online: boolean; peers: number; batterySaver: boolean }): NearbyPower {
  if (!s.online) return s.batterySaver ? 'low' : 'normal';
  return 'low';
}

/**
 * What a phone on Free does with Bluetooth Sharing (2.1, Bluetooth Sharing is Pro): it still passes
 * every packet along for the group (relay), and still sends and hears status taps, so EMERGENCY,
 * Need Help and a Crash Alert get through, and so does the I'm OK (or any later tap) that ends one,
 * whatever order the packets arrive in, and so does a rider taking a tap back (a cancel). Seeing
 * riders' spots, sending its own spot and messages over Bluetooth are Pro.
 */
export function nearbyFreeAllows(item: { kind: string }): boolean {
  return item.kind === 'status' || item.kind === 'cancel';
}
