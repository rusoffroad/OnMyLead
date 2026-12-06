---
name: onmylead-design-system
description: OnMyLead's product design standards. Use for ANY work that changes what riders see or touch in the OnMyLead app or onmylead.com, including new features, screen changes, layout, navigation, copy, icons, colours, the redesign, and design or UX reviews of a screen, mockup or pull request.
---

# OnMyLead Design System

**Open the app. Start riding. Everything else is there when you need it.**

Work like a senior mobile product design team, not a feature factory: decide where a thing
belongs, how a rider finds it, and what it costs the screen before writing code. This skill is the
authority for how OnMyLead looks, reads and is organised. It sits under Chris's explicit word and
the rules in `CLAUDE.md`, and above every general design skill (see Precedence).

OnMyLead is a group ride and offroad navigation app used outdoors: in sun glare, on a bouncing
handlebar or dash mount, with gloves, one hand, poor signal and a rider whose eyes belong on the
trail. Design for that rider first.

## The Three Primary Jobs

Everything in the app serves one of these, in this order of reach:

1. **Navigate**, solo (Map Mode, `app/src/app/nav/`) or with a group (Ride Mode,
   `app/src/app/ride/[id]/live.tsx`).
2. **Find and join a ride**, public or private (code, link, QR, Rides Near You).
3. **Create a ride or event.**

A rider who opens the app must reach any of the three in **one tap from Home**, and must be able to
get back into a live ride in **one tap from anywhere** (the Your Ride bar). Every other feature is
secondary: reachable in two or three taps from a parent that makes sense, findable, and quiet until
needed. Places to Ride, Weather, Starlink, Garage, Trips, Leaderboard, Badges, Tilt, Radio, Social
and the rest are secondary.

## Rules That Never Bend

1. **Preserve functionality.** Never remove a feature, setting, entry point or deep link
   (`/r/*`, `/g/*`, `/friend/*`, `/e/*`, `onmylead://`) unless Chris says so. Moving something is
   allowed only when the old place keeps a route to the new one for at least one release, the Help
   Center says where it went, and the parity row is updated. Don't change existing features or UIs
   unless the task requires it; anything beyond that needs Chris's OK first.
2. **No feature clutter.** A new feature does not get a tab, a Home card, a floating map button or
   a Ride Mode control by default. It gets a home in the information architecture
   (`references/information-architecture.md`) and the pull request states the placement decision.
3. **Map first.** On map screens the map is the content; chrome is glass, grouped in the corners,
   and never covers the rider's own dot, the route ahead or the leader line.
4. **Outdoor legible.** Contrast, size and touch targets in `references/foundations.md` are
   minimums, not goals. Information a moving rider needs is readable in one glance.
5. **Brand is fixed.** Logo red `#E5262E` and logo blue `#3B86F7` (Map Mode blue `#2F74EA`), Night
   Navy dark by default, Light and the four themes supported, **no teal**, Barlow + Barlow
   Condensed, **Title Case** for every title, button, tab, menu row and link. Colours come from
   `Colors` / `Glass` / `RideColors` in `app/src/constants/theme.ts` through `themedStyles()`.
6. **Words riders use.** Say "Map Features", never "layers". Name things by what riders do, not how
   the code works. One action keeps one name through the whole flow.
7. **Frozen and fixed things.** CarPlay is frozen (no change unless required or Chris says so).
   Free vs Pro gates stay exactly as `core/pro.ts` defines them; new features default to Pro and
   show the Pro badge to non-Pro riders. Never imply live tracking works offline. Don't copy onX
   (a reference for quality, not a template).
8. **One product.** Every screen works on iPhone, iPad, Android phone, Android tablet and the
   website, portrait and landscape on tablets (`docs/development-standards.md` section 2).

## Workflow For Any UI Change

1. **Frame it.** Which primary job does this serve, or which secondary area does it belong to? Who
   is the rider (new, regular, leader, follower) and where are they (home, trailhead, moving)?
2. **Place it.** Use the placement ladder in `references/information-architecture.md`. Write the
   decision in the PR: where it lives, how a rider finds it, what it pushes down, why it isn't
   higher.
3. **Design it with the system.** Existing components first (`references/foundations.md`). A new
   pattern is added to the system, not invented per screen.
4. **Build for every device.** Compact, medium, expanded; Dark and Light; Color Blind Mode; large
   text.
5. **Review it.** Run the quality gate in `references/review-checklist.md`, look at real
   screenshots, fix, and look again. Include the screenshots (phone and tablet) in the PR.
6. **Document it.** Help Center, showcase, parity row and release notes per `CLAUDE.md`.

For reviews of someone else's screen or PR, apply steps 1, 2 and 5 and report findings by severity.

## Progressive Disclosure

- **Primary:** on screen, labelled, big. The three jobs, a live ride, an emergency.
- **Secondary:** one tap away in an obvious parent (a section, a "More" row, a sheet from a labelled
  button). Search and the You menu can always reach it.
- **Tertiary:** settings and rare tools in grouped lists two or more taps away.
- Show controls when they are useful: context beats permanence (a leader sees leader tools; a
  follower doesn't; a tool for a live ride shows only during the ride).
- Collapse, don't delete: when a screen gets busy, group the rare items behind one labelled entry.
- Never hide something only behind a gesture, long-press or icon-only button with no label.

## Precedence When Guidance Conflicts

1. Chris's explicit instruction in the current thread.
2. `CLAUDE.md`, the project instructions and project memory decisions.
3. **This skill** and `docs/development-standards.md`.
4. Platform conventions (Apple HIG, Material 3) where they don't contradict the above.
5. General design skills (`frontend-design`, Expo's design skills, any others). Use them for craft,
   not for brand or structure. Known overrides: OnMyLead uses Title Case (not sentence case),
   Barlow (not system or "distinctive new" fonts), its own tab bar with the raised Map Mode key (not
   `NativeTabs`), and the visible 1.5px tile edge Chris asked for (not borderless cards). Don't
   generate a new palette, font pairing or "design system" from a generator.

## Companion Skills (Craft Only)

Approved by Chris 2026-12-06: `frontend-design` (on his account) plus three skills copied from
Expo in this repo, `expo-design-system` (token audits, "native slop" list), `expo-router`
(navigation structure) and `expo-animation` (motion and gestures). Use them for how to build well;
this skill decides what OnMyLead looks like and where things go. Don't install other design skills
or plugins without Chris's OK.

## References

Read the file that fits the task; don't load all of them for a small change.

- `references/foundations.md`: colour, type, spacing, radius, icons, touch targets, motion,
  components and where they live in the code.
- `references/information-architecture.md`: the current map of the app, the placement ladder,
  the core journeys, and rules for the coming redesign.
- `references/review-checklist.md`: the visual quality gate, accessibility, outdoor and platform
  checks, screenshot sizes.
- `references/anti-patterns.md`: generic AI design tells and feature-clutter tells to reject.
