/**
 * Settings search on the You tab (redesign stage 4): a row matches when every word the rider typed
 * starts a word in its name, its line, its keywords or its section's name. Case and accents don't
 * matter, so "dark" finds Appearance (keyword "dark mode") and "batt" finds Battery Saver.
 */
export function normalizeSearch(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

const NO_SPACES = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/;

function words(text: string): string[] {
  return normalizeSearch(text).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
}

export function menuRowMatches(query: string, fields: string[]): boolean {
  const wanted = words(query);
  if (!wanted.length) return true;
  const have = words(fields.join(' '));
  // Scripts without spaces between words (Chinese, Japanese): fall back to a plain substring check.
  const flat = normalizeSearch(fields.join(' '));
  return wanted.every((w) => have.some((h) => h.startsWith(w)) || (NO_SPACES.test(w) && flat.includes(w)));
}
