# Information Architecture

## The App Today (December 2026)

This is the starting point for the redesign. Verify against `app/src/app/` and
`app/src/components/tab-bar.tsx` before relying on it; update it when the structure changes.

**Tabs** (`app/src/app/(tabs)/`, bar on phones, rail on tablets): Home (`index.tsx`), Rides
(`find.tsx`, "Rides Near You"), the raised blue **Map Mode** key (opens `/nav`), Events
(`events-tab.tsx`, "Events and Group Rides"), Social (`social-tab.tsx`). Riding Groups
(`groups.tsx`) open from Social and Home; You (`profile.tsx`) opens from the photo at the top of
Home and from the end of the tablet rail. The **Your Ride bar** sits above the tab bar whenever the
rider has a live or about-to-meet ride.

**Home** (`(tabs)/index.tsx`), top to bottom: map hero with badges, notices, Found Us card,
Starlink card, Snow Near You (Snowmobile), Map Mode banner, Join a Ride (red hero with code box and
QR), Start a Ride + Events tiles, Places to Ride card, then the rider's customisable sections
(`core/home-layout.ts`: Out Riding Now, Up Next, Your Group, Feed, Public Rides Near You, Past
Rides) with the Customize Home sheet. After the December 2026 group ride Chris said Home is too busy
and riders get lost: the redesign must cut what Home shows by default without removing anything.

**Map Mode** (`app/nav/`): solo map with Explore, Record and Draw (measure), waypoints, Map
Settings (looks, Map Features, 3D Terrain, weather), offline maps, Make It a Group Ride (Pro).
**Ride Mode** (`app/ride/[id]/live.tsx`): the live group ride with the leader line, riders, Tell the
Group buttons, messages, polls, Emergency, Bluetooth Sharing, Exit / End Ride. Chris has floated
merging Map Mode into Ride Mode, perhaps under new names: treat that as an open redesign question,
not a decision.

**The ride page** (`app/r/[code].tsx`): the next action under the title, then Details | Map |
Riders | Chat for joined riders.

**You menu** (`(tabs)/profile.tsx`): Your Gear (Garage, Trip Planner, Offline Maps); On the Trail,
a long list of 17 rows (Map Mode, Rider and Park Trails, Follow Me, Dot Style and Size, Zoom Out at
the Edge, Zoom In at Intersections, Share My Location, Battery Saver, Appearance, Language, Tilt and
Crash Alert, Voice, Music Controls, Bluetooth Sharing, Radio Sharing); Settings (Notifications,
Permissions, Directions, Sync Across Devices, Subscription, Invite Friends, Blocked Riders, Ad
Measurement); Account; Help (Take the Tour, Report a Rider, Report a Bug, Contact Us, Help and
Support). Riding preferences and app settings are mixed in On the Trail: a redesign candidate.

**Other full-screen areas:** Places to Ride (`places.tsx`, `spot/`), Garage, Trips, Leaderboard,
Badges, Friends, Messages, Notifications inbox, Out Riding, Tilt, Radio, Voice, Battery,
Appearance, Permissions, Pro / Subscription, Admin (`admin/`, Chris only).

## The Placement Ladder

Decide from the top; stop at the first rung that fits, and justify skipping the rungs above.

1. **Inside an existing flow** at the moment it's needed (a toggle in the step that uses it, a row
   in the ride page section it belongs to, a control in Map Settings). Best for most features.
2. **A secondary area** that already exists (You menu group, Social, Events, Places, a ride page
   section, Map Settings > Map Features).
3. **A contextual surface** that appears only when relevant (a banner during a live ride, a card
   when an invite is waiting) and goes away when it isn't.
4. **A Home section**, off by default in Customize Home unless it serves a primary job.
5. **A tab, a fixed Home card, a floating map control or a Ride Mode button.** Only with Chris's OK
   and only for a primary job. Adding one means removing or merging another; the tab bar stays at
   five places including the Map Mode key.

Every placement keeps a second way in: search (where it exists), the You menu, or a "More" row.
Nothing is reachable only from a notification, a gesture or a long-press.

## Core Journeys (Must Stay Short)

Count taps from a cold open on Home, signed in. Any change that adds a tap to these needs a reason
in the PR.

| Journey | Target |
|---|---|
| Open the map and see myself on it | 1 tap |
| Get back into my live ride | 1 tap (Your Ride bar) from any tab |
| Join a private ride by code, link or QR | 1 tap to start, code entry inline |
| Find a public ride near me and join it | 3 taps or fewer |
| Create a ride and share it | Start in 1 tap; quick path in under a minute |
| Create an event | Start in 1 tap from Events or Home |
| Send "Stopping" / "Need help" to the group while riding | 1 tap in Ride Mode |
| Emergency | 1 press-and-hold, always visible in Ride Mode |
| Find any secondary feature by name | Search or the You menu, 3 taps or fewer |

## Rules For The Redesign

- Start from the three primary jobs; let everything else find a parent. Don't decide tabs before
  the journeys.
- Inventory before moving: list every feature and entry point (`docs/feature-inventory.md`,
  `docs/feature-parity.md`), give each a destination, and show Chris the before/after map. Nothing
  lands nowhere.
- Old routes keep working (redirect file routes, keep deep links); renamed things keep the old
  name as a search alias for at least one release and the Help Center says "now called".
- Names: short, concrete, Title Case, rider vocabulary ("Map Features", "Tell the Group", "Rides
  Near You"). If Map Mode and Ride Mode merge or get new names, rename everywhere at once: tabs,
  buttons, Help Center, showcase, store text, CarPlay text only with Chris's OK.
- Context switches by state: idle (plan and discover), at the meet point (check in, wait),
  riding (navigate, communicate, stay safe), after (summary, photos, rate trail). Each state shows
  its own primary action and hides the others.
- Leaders and followers see different tools; a follower never sees a control they can't use
  (show the reason, e.g. "Only the leader can end the ride", where it helps).
- Pro gating stays as is: a Pro feature shows its Pro badge and opens the Pro sheet; it isn't
  hidden from Free riders, and gating never blocks a primary job a Free rider is allowed.
