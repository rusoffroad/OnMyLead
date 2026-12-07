/**
 * Customize Home (3.0, Chris 2026-11-10): riders show, hide and reorder the sections under the
 * fixed cards at the top of Home. The choice follows the account (core/synced-settings
 * `home.layout.v1`). Pure, so it is tested without a phone.
 *
 * Redesign (Chris 2026-12-06, "Open the app. Start riding."): Home leads with Join a Ride, Ride Solo
 * and Create, then only Up Next and Rides Near You by default. Everything else Home used to show is
 * still here, off by default: Out Riding Now, Your Group and Feed (also in Social), Places to Ride
 * (also in the Rides tab), Your Toolkit (also in You) and Past Rides. A rider who saved their own
 * layout keeps it; sections new to them are added switched off.
 *
 * Rides Near You on by default (Chris 2026-12-07, 5.0): before 5.0 it was off by default ("Public
 * Rides Near You"), so every layout saved before 5.0 had it hidden whether or not the rider ever
 * chose that. A layout saved before 5.0 (no `v`, or `v` below 2) gets Rides Near You switched on
 * once, just under Up Next; from then on the rider's own switch is kept (5.0 saves `v: 2`). Rides
 * Near You lists public rides only and never asks for location, so it shares nothing about anyone.
 *
 * Out Riding Now folded into Riding Status (Chris 2026-12-07, 5.0): it is no longer a Home section.
 * Friends out riding show on the Riding Status row and in its sheet (components/home/availability),
 * and in Social and Who's Riding. A saved 'out' is dropped like any unknown section.
 */

export type HomeSection = 'next' | 'group' | 'feed' | 'public' | 'places' | 'toolkit' | 'past';

/** Every section, in the default order, with its title and whether it shows by default. */
export const HOME_SECTIONS: { id: HomeSection; title: string; on: boolean }[] = [
  { id: 'next', title: 'Up Next', on: true },
  { id: 'public', title: 'Rides Near You', on: true },
  { id: 'group', title: 'Your Group', on: false },
  { id: 'feed', title: 'Feed', on: false },
  { id: 'places', title: 'Places to Ride', on: false },
  { id: 'toolkit', title: 'Your Toolkit', on: false },
  { id: 'past', title: 'Past Rides', on: false },
];

export const HOME_LAYOUT_KEY = 'home.layout.v1';

/** Layouts saved by 5.0 and later carry this; older ones get Rides Near You switched on once. */
export const HOME_LAYOUT_VERSION = 2;

/** The rider's sections in their order; `hidden` are the ones switched off. */
export type HomeLayout = { order: HomeSection[]; hidden: HomeSection[] };

const IDS = HOME_SECTIONS.map((s) => s.id);
const isSection = (v: unknown): v is HomeSection => typeof v === 'string' && (IDS as string[]).includes(v);

export const DEFAULT_HOME_LAYOUT: HomeLayout = {
  order: [...IDS],
  hidden: HOME_SECTIONS.filter((s) => !s.on).map((s) => s.id),
};

/**
 * Read a saved layout. Junk gives the default; unknown sections are dropped; a section added in a
 * later version (missing from the saved order) goes in at its default place with its default switch.
 */
export function parseHomeLayout(raw: unknown): HomeLayout {
  let v: unknown = raw;
  if (typeof v === 'string') {
    try {
      v = JSON.parse(v);
    } catch {
      return DEFAULT_HOME_LAYOUT;
    }
  }
  if (!v || typeof v !== 'object') return DEFAULT_HOME_LAYOUT;
  const o = v as { order?: unknown; hidden?: unknown; v?: unknown };
  if (!Array.isArray(o.order)) return DEFAULT_HOME_LAYOUT;
  const order: HomeSection[] = [];
  for (const id of o.order) if (isSection(id) && !order.includes(id)) order.push(id);
  const saved = new Set(order);
  const hidden = new Set(Array.isArray(o.hidden) ? o.hidden.filter(isSection) : []);
  // Saved before 5.0: Rides Near You was off by default then, so switch it on once, under Up Next.
  if ((typeof o.v === 'number' ? o.v : 1) < HOME_LAYOUT_VERSION && hidden.has('public')) {
    hidden.delete('public');
    const at = order.indexOf('public');
    if (at >= 0 && order.includes('next')) {
      order.splice(at, 1);
      order.splice(order.indexOf('next') + 1, 0, 'public');
    }
  }
  IDS.forEach((id, i) => {
    if (saved.has(id)) return;
    // Put it after the section that comes before it by default (or first).
    const before = IDS.slice(0, i).reverse().find((b) => order.includes(b));
    order.splice(before ? order.indexOf(before) + 1 : 0, 0, id);
    if (!HOME_SECTIONS[i].on) hidden.add(id);
  });
  return { order, hidden: order.filter((id) => hidden.has(id)) };
}

export const serializeHomeLayout = (l: HomeLayout) => JSON.stringify({ order: l.order, hidden: l.hidden, v: HOME_LAYOUT_VERSION });

/** The sections that show, in order. */
export const shownSections = (l: HomeLayout) => l.order.filter((id) => !l.hidden.includes(id));

export function toggleSection(l: HomeLayout, id: HomeSection, on: boolean): HomeLayout {
  const hidden = on ? l.hidden.filter((h) => h !== id) : l.hidden.includes(id) ? l.hidden : [...l.hidden, id];
  return { order: l.order, hidden: l.order.filter((x) => hidden.includes(x)) };
}

/** Move a section up (-1) or down (+1) one place; at either end it stays put. */
export function moveSection(l: HomeLayout, id: HomeSection, by: -1 | 1): HomeLayout {
  const i = l.order.indexOf(id);
  const j = i + by;
  if (i < 0 || j < 0 || j >= l.order.length) return l;
  const order = [...l.order];
  [order[i], order[j]] = [order[j], order[i]];
  return { order, hidden: order.filter((x) => l.hidden.includes(x)) };
}

/** Move a section to a new index (drag and drop). */
export function placeSection(l: HomeLayout, id: HomeSection, to: number): HomeLayout {
  const order = l.order.filter((x) => x !== id);
  order.splice(Math.max(0, Math.min(to, order.length)), 0, id);
  return { order, hidden: order.filter((x) => l.hidden.includes(x)) };
}

export const isDefaultLayout = (l: HomeLayout) => serializeHomeLayout(l) === serializeHomeLayout(DEFAULT_HOME_LAYOUT);
