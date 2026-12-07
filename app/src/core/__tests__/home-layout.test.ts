import { describe, expect, it } from 'vitest';

import {
  DEFAULT_HOME_LAYOUT, HOME_LAYOUT_KEY, HOME_SECTIONS, isDefaultLayout, moveSection, parseHomeLayout, placeSection,
  serializeHomeLayout, shownSections, toggleSection,
} from '../home-layout';
import { SYNCED_SETTINGS } from '../synced-settings';

describe('Customize Home', () => {
  it('shows only Up Next and Rides Near You by default (redesign, Chris 2026-12-06)', () => {
    expect(shownSections(DEFAULT_HOME_LAYOUT)).toEqual(['next', 'public']);
    expect(DEFAULT_HOME_LAYOUT.order).toHaveLength(HOME_SECTIONS.length);
  });

  it('reads back what was saved, and junk as the default', () => {
    const l = toggleSection(moveSection(DEFAULT_HOME_LAYOUT, 'feed', -1), 'past', true);
    expect(parseHomeLayout(serializeHomeLayout(l))).toEqual(l);
    expect(parseHomeLayout(null)).toEqual(DEFAULT_HOME_LAYOUT);
    expect(parseHomeLayout('{oops')).toEqual(DEFAULT_HOME_LAYOUT);
    expect(parseHomeLayout({ order: 'feed' })).toEqual(DEFAULT_HOME_LAYOUT);
  });

  it('drops unknown sections and adds new ones at their default place', () => {
    const l = parseHomeLayout({ order: ['feed', 'weather', 'past', 'feed'], hidden: ['past', 'bogus'] });
    expect(l.order.indexOf('feed')).toBeLessThan(l.order.indexOf('past'));
    expect(l.order).toHaveLength(HOME_SECTIONS.length);
    expect(new Set(l.order).size).toBe(l.order.length);
    expect(l.hidden).toContain('past');
    expect(l.hidden).toContain('past');
    expect(l.hidden).toContain('places');
    expect(l.hidden).not.toContain('next');
  });

  it('moves, places and switches sections', () => {
    expect(moveSection(DEFAULT_HOME_LAYOUT, 'next', -1)).toBe(DEFAULT_HOME_LAYOUT);
    expect(moveSection(DEFAULT_HOME_LAYOUT, 'next', 1).order.slice(0, 2)).toEqual(['public', 'next']);
    expect(placeSection(DEFAULT_HOME_LAYOUT, 'past', 0).order[0]).toBe('past');
    expect(shownSections(toggleSection(DEFAULT_HOME_LAYOUT, 'group', true))).toEqual(['next', 'public', 'group']);
    expect(shownSections(toggleSection(DEFAULT_HOME_LAYOUT, 'public', false))).toEqual(['next']);
    expect(isDefaultLayout(DEFAULT_HOME_LAYOUT)).toBe(true);
    expect(isDefaultLayout(toggleSection(DEFAULT_HOME_LAYOUT, 'past', true))).toBe(false);
  });

  it('keeps Badges out of the sections, even from an old saved layout', () => {
    expect(HOME_SECTIONS.map((s) => s.id)).not.toContain('badges');
    const l = parseHomeLayout({ order: ['badges', 'feed', 'past'], hidden: [] });
    expect(l.order).not.toContain('badges');
    expect(l.order.indexOf('feed')).toBeLessThan(l.order.indexOf('past'));
  });

  it('keeps a rider’s own saved layout, adding the new sections switched off', () => {
    // A 3.0-era layout: Out Riding Now, Up Next, Your Group and Feed shown, the rest hidden.
    const l = parseHomeLayout({ order: ['out', 'next', 'group', 'feed', 'public', 'past'], hidden: ['public', 'past'], v: 2 });
    expect(shownSections(l)).toEqual(['next', 'group', 'feed']);
    expect(l.hidden).toEqual(expect.arrayContaining(['places', 'toolkit']));
  });

  it('switches Rides Near You on once for a layout saved before 5.0 (Chris 2026-12-07)', () => {
    // Saved before 5.0, when Rides Near You was off by default: it comes on, just under Up Next.
    const old = parseHomeLayout({ order: ['out', 'next', 'group', 'feed', 'public', 'past'], hidden: ['public', 'past'] });
    // Out Riding Now is no longer a Home section (folded into Riding Status, Chris 2026-12-07).
    expect(shownSections(old)).toEqual(['next', 'public', 'group', 'feed']);
    expect(old.order).not.toContain('out');
    expect(old.hidden).toEqual(expect.arrayContaining(['past', 'places', 'toolkit']));
    // Saved by 5.0 with it switched off: the rider's choice stays.
    const off = toggleSection(DEFAULT_HOME_LAYOUT, 'public', false);
    expect(shownSections(parseHomeLayout(serializeHomeLayout(off)))).toEqual(['next']);
    // A rider who moved it somewhere else and kept it on keeps their order.
    const moved = parseHomeLayout({ order: ['feed', 'public', 'next'], hidden: [] });
    expect(moved.order.filter((id) => ['feed', 'public', 'next'].includes(id))).toEqual(['feed', 'public', 'next']);
  });

  it('follows the account across devices', () => {
    expect(SYNCED_SETTINGS[HOME_LAYOUT_KEY]).toBeTruthy();
  });
});
