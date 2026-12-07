---
title: Full Map
summary: Hide the bars and panels on any map so the map fills your screen, and bring them back with one tap.
category: routes-maps
order: 12
release: "2.0"
updated: 2026-12-07
sources:
  - app/src/components/exit-mode.tsx
  - app/src/hooks/use-panel-fold.ts
  - app/src/core/panel-swipe.ts
  - app/src/core/freeride.ts
  - app/src/components/full-map.tsx
  - app/src/hooks/use-full-map.ts
  - app/src/core/full-map.ts
  - app/src/components/panel-handle.tsx
  - app/src/components/trail-map-overlay.tsx
  - app/src/components/rides-map-chrome.tsx
  - app/src/app/ride/[id]/live.tsx
  - app/src/app/ride/[id]/route.tsx
  - app/src/app/ride/[id]/waypoints.tsx
  - app/src/app/nav/index.tsx
  - app/src/app/(tabs)/find.tsx
  - app/src/components/follow-me-button.tsx
related: [follow-me, ride-mode, navigation-mode, route-builder, waypoints-and-planned-stops, find-a-ride, map-layers]
keywords: [full map, full screen, bigger map, more map, hide buttons, hide controls, show controls, map only]
---

:::until 2.1
Every map in OnMyLead can fill your whole screen. **Full Map** tucks the top bar, the layers button and the panel away, and leaves one slim bar at the bottom so you can bring everything back with one tap.
:::

:::release 2.1
Every map in OnMyLead can fill your whole screen. **Full Map** tucks the top bar and the panel away, and leaves one slim bar at the bottom so you can bring everything back with one tap. The round **Map Settings** button stays in the top-left corner and the compass in the top-right, so you can change the map without leaving Full Map.
:::

## Turn On Full Map

Tap **Full Map** at the right end of the panel's grab bar, at the top of the panel over the map (from 5.0, in Group Ride it's under **Tools** in the same spot). It's in the same place in:

- [Group Ride](/help/ride-mode)
- [Navigate](/help/navigation-mode)
- [Draw a Route](/help/route-builder)
- [Waypoints and Planned Stops](/help/waypoints-and-planned-stops)

:::release 2.1
Or swipe the panel down: a long swipe (or a quick flick) goes straight to Full Map. A short swipe folds the panel down to its grab bar as before, and swiping down again on the folded panel goes to Full Map. On a tablet, where the panel hangs from the top beside the map, swipe it up instead.
:::

In [Find a Ride](/help/find-a-ride), tap the **Full Map** button at the top of the buttons on the map's right edge.

:::release 2.1
[Scout](/help/scout) (**Places to Ride** on the Find tab) has the same **Full Map** button.
:::

## Bring the Buttons Back

Tap **Controls** in the bar at the bottom, or swipe the bar up.

:::release 5.0
In Solo Ride and Group Ride the button says **Exit Full Map** instead of **Controls**. It's the big button at the left of the bar.
:::

:::release 2.1
The bar has a small grab handle on top as a reminder that it swipes up.
:::
 Everything comes back the way you left it. In Find a Ride, tap the same corner button again (**Exit Full Map**).

Your phone remembers Full Map for each map, so it opens the same way next time. Find a Ride always opens with its list.

## What Stays on Screen

The bar keeps only what you shouldn't have to dig for:

| Map | In the bar or on the map |
| --- | --- |
| Group Ride (5.0 and later) | The rider line with every rider, **EMERGENCY**, calls for help from other riders, **Exit Full Map**, and **Music** if you use [Music Controls](/help/music-controls). Map Settings, Center on Me, Follow Me and Tilt tuck away; the map keeps following you |
| Group Ride (before 5.0) | The rider line with every rider (on a Freeride, the group behind the leader), **EMERGENCY**, calls for help from other riders, **Center on Me**, **Follow Me**, and **Music** if you use [Music Controls](/help/music-controls) |
| Navigate (before 5.0) | Your speed, the miles left on a trail you're following, or the length you're measuring, a red **Rec** while recording, **Undo** while measuring, **Center on Me** and **Follow Me** (not while measuring) |
| Solo Ride (5.0 and later) | Only the bar: **Exit Full Map**, your speed (or the miles left on a trail you're following, or the length you're measuring), a red **Rec** while recording, **Undo** while measuring, and a thin line showing how far along the trail you are. Map Settings, the weather, the search box, Center on Me and Follow Me are all tucked away, and the map keeps following you |
| Draw a Route | The route's miles and **Undo**. Tapping the map still adds points |
| Waypoints | Just the map and its pins. Press and hold the map to drop a waypoint |

On every map, the **No Signal** tag stays when you have no service, and tapping a trail line still shows its card.

:::release 3.1
:::until 5.0
In Ride Mode and Map Mode, a round **‹** button stays in the top-left corner of the map, with **Map Settings** just right of it. It exits the screen the same as **‹ Exit** at the top. See [Leave Ride Mode](/help/ride-mode#leave-ride-mode) and [Leave Map Mode](/help/navigation-mode#leave-map-mode).
:::
:::

:::release 5.0
In Group Ride and Solo Ride, Full Map tucks away every button on the map, including Map Settings and the round **‹**. Tap **Exit Full Map** first, then **‹ Exit**. See [Leave Group Ride](/help/ride-mode#leave-ride-mode) and [Leave Solo Ride](/help/navigation-mode#leave-map-mode). In Group Ride, **EMERGENCY** and the rider line always stay.
:::

## Phones, Tablets and the Website

Full Map works the same on iPhone, iPad, Android phones and Android tablets. On a tablet the bar sits in the bottom-left corner. On onmylead.com, press **F** to turn on Full Map and **Esc** to bring the controls back (not while you're typing in a box).
