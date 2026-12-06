# Anti-Patterns To Reject

Use these as review prompts. Each is a tell that a screen was generated, not designed, or that the
app is growing by accretion. A brand decision recorded in `SKILL.md` or `foundations.md` (Barlow,
the tile edge, the custom tab bar, Title Case) is not an anti-pattern.

## Feature Clutter

- **The Feature Billboard.** Every new feature gets a Home card or banner. Features live in their
  parent (placement ladder); Home is for the three jobs and the rider's own next thing.
- **The Button Swarm.** Floating controls added to a map one at a time until the map is a toolbar.
  Group map controls into a few corner clusters; rare tools go in Map Settings or a sheet.
- **The Settings Spill.** Options shown inline on a primary screen that most riders never change.
  Defaults on, controls in settings or behind "More".
- **Two Doors, Two Names.** The same feature reachable from several places under different labels.
  One name, one icon; secondary entry points say the same thing.
- **The Promo Stack.** One-time pop-ups, cards and banners piling up on open. At most one
  promotional surface at a time, never over a primary action, never during a ride.
- **The Mystery Meat.** Icon-only controls with no label in places riders don't visit daily.
- **Hidden-only-by-gesture.** A feature reachable only by long-press, swipe or a notification.

## Generic AI Design Tells

- Emoji as icons, mixed icon libraries, filled and outline icons at the same level.
- Everything in identical rounded cards; cards inside cards; the same soft grey shadow everywhere.
- One spacing value at every level, so nothing groups.
- Decorative gradients, glows and "glassmorphism" off the map. Glass is for controls over a map.
- Tracked-out ALL CAPS eyebrow labels over every heading; numbered markers (01 / 02 / 03) on things
  that aren't steps; "→" appended to every link; meta strings joined with middle dots.
- Staggered fade-in on every list and screen, replaying on each visit.
- Stock marketing copy ("Unleash", "Seamless", "Elevate your ride"), vague errors, apologising
  errors. Use short rider language that says what happens.
- Placeholder-only labels in forms; centred custom modals for choices that should be a sheet;
  alerts for routine, undoable actions.
- A spinner filling the screen between every state, or "Nothing here yet" flashing before data
  loads.
- Hand-patched safe areas (`marginTop: 50`); content under the notch, home indicator or keyboard.

## OnMyLead-Specific Mistakes

- Saying "layers" (use Map Features), "Event" when it's a ride, or code names riders never see.
- Teal, new accent colours, or red used for ordinary actions (red is primary, live and emergency).
- Implying live tracking works with no service (Bluetooth Sharing passes spots nearby; say that).
- Copying onX's screens, icons or layout. Learn from its clarity, not its look.
- A Pro feature hidden from Free riders instead of shown with its Pro badge.
- A change that quietly drops a setting, a route, a deep link or a Help Center step.
- Touching CarPlay while working on the phone screens.
