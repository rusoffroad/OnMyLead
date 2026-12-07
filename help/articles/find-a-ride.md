---
title: Find a Ride
summary: Browse public rides near you, near a place you search, or anywhere in a state, on a map or in a list.
category: joining
order: 10
release: "1.0"
updated: 2026-12-07
sources:
  - app/src/components/home/start-tiles.tsx
  - app/src/core/activities.ts
  - app/src/app/(tabs)/find.tsx
  - app/src/components/ride-tile.tsx
  - app/src/app/(tabs)/index.tsx
  - app/src/components/rides-map.tsx
  - app/src/components/rides-mapbox-map.tsx
  - app/src/components/rides-map-chrome.tsx
  - app/src/components/ride-row.tsx
  - app/src/core/discovery.ts
  - app/src/components/events/event-or-ride.tsx
  - app/src/lib/api.ts
related: [join-a-ride, create-a-ride, place-search, approvals-and-waitlist, scout]
keywords: [find, search, discover, browse, near me, nearby, local rides, by state, public rides, map]
screenshots:
  - file: find-5.webp
    shows: app/src/app/(tabs)/find.tsx
  - file: find.webp
    shows: app/src/app/(tabs)/find.tsx
---

:::until 3.0
Looking for people to ride with? The **Find** tab shows public rides near you or anywhere in a state. Private rides never show here. You need an invite link or code for those. See [Join a Ride](/help/join-a-ride).
:::
:::release 3.0
Looking for people to ride with? The **Rides** tab shows public rides near you or anywhere in a state. Private rides never show here. You need an invite link or code for those. See [Join a Ride](/help/join-a-ride).
:::

:::release 3.0
From 3.0 this tab is called **Rides**. It sits next to **Home** in the tab bar, and everything below works the same.

:::release 5.0
From 5.0 the **Rides** tab is where you find somewhere to ride. A switch at the top picks **Group Rides** (everything on this page), **Events** (rallies, poker runs and ride weekends, and **Yours**; see [Events](/help/events)) or **Places to Ride** (on a narrow phone it says **Places**; see [Find Places to Ride With Scout](/help/scout)). **Create**, at the top right, asks **Group Ride** or **Event**. On Home, **Rides Near You** shows the three nearest public rides; **See All** opens this tab.
:::
:::


:::until 5.0
![Find a Ride, near you or by state](/help/img/find.webp)
:::

:::release 5.0
![The 5.0 Rides tab: Group Rides, Events and Places, with Rides Near You on a map](/help/img/find-5.webp)
:::

:::release 2.1
:::until 3.0
Looking for somewhere to ride instead of a group? Tap **Places to Ride** at the top of the **Find** tab to open Scout: off-road parks, OHV areas, trail systems and trailheads near you. See [Find Places to Ride With Scout](/help/scout).
:::
:::release 3.0
Looking for somewhere to ride instead of a group? Tap **Places to Ride** at the top of the **Rides** tab to open Scout: off-road parks, OHV areas, trail systems and trailheads near you. See [Find Places to Ride With Scout](/help/scout).
:::
:::

## Find Rides Near You

:::until 3.0
1. Tap the **Find** tab (or **Find a Ride** on the **Rides** tab).
:::
:::release 3.0
1. Tap the **Rides** tab (or **Find a Ride** on the **Home** tab).
:::
2. Make sure **Near Me** is selected at the top.
3. Allow location if asked. If location is off, tap **Use My Location**, or pick your state instead.
4. Under **How Far Will You Go?**, pick **25 Miles**, **50 Miles**, **100 Miles** or **250 Miles**.

Rides show on the map and in a list under it, nearest first, with how far away each one is.

:::release 3.0
From 3.0 the tab is titled **Rides Near You**, and each ride in the list is a card with a satellite picture of its meeting spot, the day (or a red **Live** tag while it's riding), how far away it is, the time, and tags for difficulty, trail miles and vehicle types. Tap a card to open the ride.
:::

:::release 5.0
A ride drops off the list 6 hours after its meeting time, unless it's live: a live ride stays until it ends, so a ride that runs over several days can still be found.
:::

:::release 2.0
### Public Rides Near You on Home

Home also shows **Public Rides Near You** as cards you swipe sideways, nearest first. Tap the distance chip (**Within 500 mi** at first) to pick **50 mi**, **100 mi**, **250 mi**, **500 mi**, **1,000 mi** or **Anywhere**. Home never asks for your location: if you haven't allowed it, it shows every upcoming public ride. The **Find a Ride** card shows how many there are. See [Your Home Screen](/help/home-screen).
:::

## Find Rides Near a Place

Planning a trip somewhere else? Search a park, trailhead or town.

:::until 3.0
1. On the **Find** tab, tap **Search Near a Place**.
:::
:::release 3.0
1. On the **Rides** tab, tap **Search Near a Place**.
:::
2. Type the place and pick it from the results.

The list shows **Rides Near** that place. Tap **Back to Near Me** to go back to rides around you.

## Find Rides in a State

:::until 3.0
1. On the **Find** tab, tap **By State**.
:::
:::release 3.0
1. On the **Rides** tab, tap **By State**.
:::
2. Pick a state.

Rides in that state show soonest first. To switch states, tap the state's name in the corner of the map.

## Use the Map

- Each dot is a ride. Blue dots are upcoming rides. Red, glowing dots are live now.
- Tap a dot to see the ride's name, time and distance, then tap **Open Ride**.
:::release 2.1
- Tap the map away from a dot to close the ride's card. The map is drawn by Mapbox, the same on the phone and the website.
:::
- Move or zoom the map, then tap **Search This Area** to see rides there. To return, tap the button under the map that starts with **Back to**, such as **Back to Rides Near Me**.
- Use the **+** and **-** buttons to zoom, and the location button to recenter the map.

:::release 2.0
- Tap the **Full Map** button above the zoom buttons to make the map fill the screen (on a tablet or a wide screen, the list tucks away). Tap it again (**Exit Full Map**) to bring the list back. See [Full Map](/help/full-map).
:::
- On a wide screen, such as the website on a computer, the search and the list of rides sit on the left and the map fills the rest of the screen.

:::note
Dots sit on the ride's general meeting area, within about a mile. The exact meeting spot is shown only to riders who join.
:::

## What You'll See

Find shows public rides that are coming up or live right now. Each ride in the list shows its date, time, general area, difficulty, distance and the vehicles welcome. Tap a ride to open its page and join. See [Join a Ride](/help/join-a-ride).

If there are no rides yet, tap **Create a Public Ride** to start one. See [Create a Ride](/help/create-a-ride).

:::release 2.0
Looking for a rally or a ride weekend? Those are events. Tap **Event or Public Ride?** under the search to see the difference and **See Events** to browse them. See [Events](/help/events).
:::

:::tip
:::until 3.0
The **Rides** tab also lists a few upcoming **Public Rides**. Tap **Find Rides on the Map** (or **See All on the Map**, which shows how many there are) to see them all.
:::
:::release 3.0
The **Home** tab also lists a few upcoming **Public Rides**. Tap **Find Rides on the Map** (or **See All on the Map**, which shows how many there are) to see them all.
:::
:::

:::release 4.0
Public rides show the ones for your activity (Offroad, Motorcycle, Road Trip or Snowmobile). Switch activities with the colored button on Home to see the others. See [Switch Activities](/help/activities).
:::
