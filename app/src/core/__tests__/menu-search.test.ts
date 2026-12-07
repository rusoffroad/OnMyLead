import { describe, expect, it } from 'vitest';

import { menuRowMatches } from '../menu-search';

describe('You tab settings search', () => {
  it('matches the start of any word, ignoring case and accents', () => {
    expect(menuRowMatches('batt', ['Battery Saver', 'Balanced'])).toBe(true);
    expect(menuRowMatches('DARK', ['Appearance', 'Dark', 'theme dark mode light'])).toBe(true);
    expect(menuRowMatches('musica', ['Música', ''])).toBe(true);
  });

  it('needs every word to match', () => {
    expect(menuRowMatches('dot size', ['Dot Size', 'How big your own dot is on the map.'])).toBe(true);
    expect(menuRowMatches('dot radio', ['Dot Size', 'How big your own dot is on the map.'])).toBe(false);
  });

  it('does not match the middle of a word in spaced scripts', () => {
    expect(menuRowMatches('aver', ['Battery Saver'])).toBe(false);
  });

  it('finds words in scripts without spaces', () => {
    expect(menuRowMatches('音乐', ['音乐控制'])).toBe(true);
  });

  it('an empty search matches everything', () => {
    expect(menuRowMatches('  ', ['Anything'])).toBe(true);
  });
});
