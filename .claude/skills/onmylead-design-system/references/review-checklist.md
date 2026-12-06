# Visual Quality Review

Run this before calling any UI change done, and for every design review. Look at rendered
screenshots, not just code: a picture shows hierarchy, spacing and contrast problems code hides.
Fix, re-shoot, and look again. Report findings as Blocker / Should Fix / Polish.

## Screenshots Required

- Web export via Playwright at 393×852 (iPhone), 412×915 (Android phone), 820×1180 and 1180×820
  (iPad), 1280×800 (Android tablet). CI makes these for the signed-out site
  (`scripts/ci/screenshots.mjs`); for signed-in screens use a mocked session and fixtures (see
  project memory: onmylead-design-system notes and `/mnt/project-files/onmylead/` shoot scripts).
- Dark (Night Navy) and Light at minimum; Color Blind Mode for anything with status colour.
- One shot at the largest text size for screens with forms or dense lists.
- Before and after, side by side, for any change to an existing screen. Attach them to the PR.
- Native-only things (maps on device, sheets, haptics, CarPlay, GPS) go on the device check list
  in the parity tracker; a web screenshot doesn't prove them.

## The Five Tests

1. **Five-second test (Home and entry screens).** A new rider can say where to tap to navigate,
   join a ride and create a ride. Anything competing with those three is a finding.
2. **One-glance test (map and ride screens).** At arm's length, the rider's position, the route or
   leader line, and the one number they need are readable in one second. Nothing covers the dot or
   the line ahead.
3. **Sun test.** Shoot or view at reduced brightness and in Light theme: text, icons and control
   edges still separate from the background (4.5:1 text, 3:1 icons and edges; aim 7:1 on maps).
4. **Glove test.** Every control is at least 48 (56 on map and ride screens) with 8 between; no
   tiny close buttons; no precision drags required while moving.
5. **Squint test.** Blur your eyes: there is one clear primary, a clear secondary level, and
   everything else recedes. If three things shout, two are wrong.

## Checklist

**Hierarchy and clutter**
- One primary action per screen, in red (or the activity accent), in the thumb zone.
- No more than about five distinct things on a phone screen before scrolling on a primary screen.
- Secondary features grouped behind a labelled entry rather than spread as cards.
- Empty, loading, error and offline states designed, each with a next step.

**Consistency**
- Colours, type, spacing and radius from tokens; no stray hex values or font sizes.
- Icons from `components/icon.tsx`, one style per level, labelled.
- Same action, same name, same icon everywhere. Title Case.
- Matches neighbouring screens: a rider shouldn't feel they changed apps.

**Platform**
- iOS: edge-swipe back works; sheets swipe down; safe areas respected; status bar readable in both
  schemes.
- Android: hardware/predictive back closes the top sheet or goes back, never exits a live ride
  silently; nav bar insets respected; no iOS-only idioms forced where they read wrong.
- Tablet: map screens use side panels, lists use list + detail, forms cap at 640, both
  orientations, keyboard (Return submits, Escape closes, Tab order follows the screen).
- Web: mouse hover and focus states, keyboard navigation, readable at 1280.

**Accessibility**
- `accessibilityRole`, `accessibilityLabel` and `accessibilityState` on every control; icon-only
  controls always labelled; decorative images hidden.
- Screen reader order matches visual order; live updates (new message, rider status) announced
  where they matter.
- Text scales with the phone's setting without clipping primary actions.
- Reduce Motion honoured; colour never the only signal (Color Blind Mode symbols).

**Preservation**
- Every feature and entry point that existed before still exists or has a working route to its new
  place. Deep links tested. Pro gates unchanged. CarPlay untouched unless required.
- Help Center, showcase, parity row and release notes updated per `CLAUDE.md`.

## Writing The Review

Lead with the verdict (ship / fix first), then Blockers, Should Fix, Polish, each with the
screenshot, what's wrong for the rider, and the concrete fix. Keep it short; Chris reads summaries.
