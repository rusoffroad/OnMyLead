# OnMyLead 5.0: release test plan

Run this on the exact commit that gets uploaded. A **pass** means every item below is green on that
commit. Two consecutive clean passes are needed before the build is installed or uploaded. Any
failure: stop, report it, get the fix merged, then start the count again from zero on the new commit.

Devices: iPhone 17 simulator, an iPad simulator (portrait and landscape), an Android phone emulator,
and an Android tablet emulator if one is set up. Sign in with the test account. Use a simulated GPX
route for anything that needs movement.

## 1. Automated (every pass)

1. `cd app && npm install`, `npx tsc --noEmit`, `npx eslint src`, `npx vitest run`: all clean.
2. `node scripts/help/check.mjs` and `node scripts/parity/check.mjs`: clean.
3. `npx expo prebuild --clean`, then a Release iOS build (with `ONMYLEAD_CARPLAY=1`) and a release
   Android bundle both compile with no errors.
4. The app cold-starts on the iPhone simulator and the Android emulator with no red screen, and the
   bottom of Home reads Version 5.0 with the new build number.

## 2. New in 5.0 (walk each one on iPhone; spot check iPad and Android)

1. **Tabs and Home:** the tabs are Home, Rides, Solo Ride, Social and You. Home shows Join a Ride,
   Solo Ride and Create Group Ride at the top, and the Create Group Ride tile matches the Solo Ride tile. Create opens one sheet for a
   Group Ride or an Event.
2. **Rides tab:** All, Group Rides and Events filters, plus Places to Ride and your own rides.
3. **Names:** no rider-facing "Map Mode" or "Ride Mode" is left. It says Solo Ride and Group Ride
   everywhere, including Help links. CarPlay wording is unchanged.
4. **Map look:** public trails are solid amber with a dark edge, rider trails are blue dashes with a
   white edge, and roads are thin and pale. Map Settings shows the new legend.
5. **Solo Ride screen:** search at the top, and the bottom row has My Trails, Draw, Offline, Record
   and More (Record is not bold). More holds Full Map, Import Waypoints, Track Line, Places to Ride,
   Starlink and Music.
6. **Full Map (Solo and Group):** hides every map button. Solo keeps a slim speed and progress bar
   with Exit Full Map. Group keeps the rider line, EMERGENCY and Exit Full Map.
7. **Map follows the rider:** the dot stays centered while zooming in and out, and Keep Me Centered
   works. Panning away and then tapping center brings follow back.
8. **Three-word join codes:** a new ride gets a code like RED-FOX-TRAIL. Joining by typing it works
   in any case, with or without dashes. An old short code still joins.
9. **Private ride invites:** Invite Riders shows riders you know first, and search by name works. The
   invited rider sees the You're Invited banner and can join from it.
10. **Your Ride bar:** after joining a live ride, every tab shows the bar, and one tap goes back to
    the Group Ride map.
11. **Pass the lead:** the leader taps a rider's dot (on the map or the rider bar) and passes the
    lead. Both accounts see the new leader.
12. **Remove a rider:** the leader taps ✕ in the Riders list. The removed rider leaves the ride, and
    their ride page says so.
13. **End Ride for Everyone:** from Tools on the Group Ride map. Every rider's Group Ride closes.
14. **Leader trackline:** the part every rider has passed turns faded and dashed, and Permanent in Map
    Settings keeps it all ride.
15. **Bigger rider dots** on the live map and the leader line.
16. **Battery:** Max Battery Saver and Balanced still record a track. The track uploads in pieces
    (no stuck upload after a network drop).
17. **Crash Alert:** shaking or bumping the simulator doesn't fire it (`src/core` tests cover the
    thresholds). A real crash pattern in the unit tests still fires.
18. **Stay signed in:** go offline (airplane mode or Network Link Conditioner at 100% loss) for a few
    minutes, then come back. The rider is still signed in, and no sign-in screen appears.
19. **Ride page:** riders show (not "0 going"). A ride page that can't load shows an error with Try
    Again, and your rides stay on Home while offline.
20. **You tab:** Search Settings finds settings, and the groups are Your Gear, Maps, Your Dot on the
    Map, Riding, App, and Plan and Privacy.
21. **Welcome Tour and What's New:** a fresh install shows the tour with the new pictures. Updating
    from 4.1 shows the What's New in 5.0 card once.
22. **Riding Status and Rides Near You:** on Home, switch on Available to Ride until tonight, the
    weekend, a picked day and time, or Always On. A second account (a friend) sees it, and it clears
    at the end time. Friends out riding now show in the same row (the old Out Riding Now section is
    gone). Rides Near You is on by default, also for a Home customized before.
23. **Navigate to a Rider:** in Group Ride, tap another rider's dot, then Navigate. A route along the
    trails is drawn with miles and minutes left, it takes the easier way by default, and the rider can
    switch between easier and faster. It updates as the other rider moves.
24. **Sign in:** email, Apple (iPhone and iPad only), Google and Facebook all reach Home. No duplicate
    account is made.

## 3. Existing features (every pass)

1. Sign up, sign in and sign out, Rider Agreement, and Permissions screens (deny, then allow).
2. Create a ride (Pro), edit its details, share the link, and open it by deep link (`onmylead://`
   and `onmylead.com/r/...`).
3. Join, then leave, a ride with a second account. Leave hands off the lead.
4. Group Ride live: positions move on both accounts, status taps, typed messages, polls, waypoints,
   directions to the meeting point, and the leader and tail gunner colours.
5. EMERGENCY: the siren and banner show on the second account, and I'm OK clears it.
6. Offline: airplane mode in Group Ride shows the no-service banner and the Bluetooth chip, and
   status taps queue and send when back online.
7. Offline maps download, Record a track, My Trails, Draw a route with ETA, Import Waypoints.
8. Weather and radar, 3D terrain, Places to Ride, events, groups, friends, Social feed, Leaderboard
   filters, Garage.
9. Pro gating: a free account sees Pro badges, and the paywall opens (don't buy). Free Solo Ride time
   counts.
10. Español: Home, Group Ride and You read correctly.
11. iPad: two columns in landscape, a sidebar over the map, and Split View resize.
12. CarPlay: the build compiles with CarPlay on, and the app launches with the entitlement. The car
    screen itself is not changed in 5.0 (CarPlay is frozen).

## 4. What can't be checked here

Real GPS on a trail, background location over hours, the battery drain, Bluetooth between two
phones, a real crash, CarPlay in the truck, and purchases. These go on Chris's device check list.
