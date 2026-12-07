---
title: Follow Me on the Map
summary: Keep the map moving with your dot as you ride, see which way you're heading, and turn Follow Me on or off.
category: ride-mode
order: 13
release: "2.0"
updated: 2026-12-07
sources:
  - app/src/core/follow-camera.ts
  - app/src/core/heading.ts
  - app/src/hooks/use-own-moving.ts
  - app/src/hooks/use-follow-me.ts
  - app/src/components/follow-me-button.tsx
  - app/src/components/own-heading.tsx
  - app/src/components/group-map.tsx
  - app/src/components/nav-map.tsx
  - app/src/components/nav-map.web.tsx
  - app/src/app/ride/[id]/live.tsx
  - app/src/app/nav/index.tsx
  - app/src/app/(tabs)/profile.tsx
  - app/src/core/intersections.ts
  - app/src/hooks/use-intersection-zoom.ts
  - app/src/components/use-follow-camera.ts
  - app/src/components/fallback-follow.ts
  - app/src/hooks/use-keep-centered.ts
  - app/src/components/mapbox-map.tsx
  - app/src/components/mapbox-map.web.tsx
  - app/src/components/group-mapbox-map.tsx
  - app/src/components/nav-mapbox-map.tsx
  - app/src/components/trail-map-overlay.tsx
  - app/src/components/own-puck.tsx
  - app/src/components/rider-puck.tsx
  - app/src/lib/compass.ts
related: [ride-mode, navigation-mode, full-map, use-onmylead-on-a-tablet]
keywords: [map not following, map stops following, pinch zoom, dot in the middle, zoom in at intersections, intersection zoom, junction, auto zoom, zoom out, keep dot on screen, compass, follow me, follow, map follows me, keep me centered, auto center, recenter, map moves with me, tracking mode, my arrow, heading, direction arrow, which way am i going, my dot, blue dot]
---

With **Follow Me** on, the map in [Group Ride](/help/ride-mode) and [Navigate](/help/navigation-mode) moves with you as you ride, so your dot stays in view and you never have to drag the map to find yourself.

:::until 2.1
The map keeps your zoom and doesn't turn; it slides so you stay in the open part of the map, clear of the panels.

## Your Own Arrow

While you're moving faster than a walk (about 4 mph), a small white arrow on the edge of your own blue dot points the way you're heading, the same arrow every other rider's dot gets. It stays true when you turn the map. When you stop, the arrow goes away, because a phone can only tell direction while it moves.
:::

:::release 2.1
## How the Map Keeps Up With You

:::until 5.0
Your dot moves freely through the middle of the map. The first time it gets within about a tenth of the screen of an edge of the open part of the map (clear of the panels), the map zooms out one step. The next time your dot reaches an edge, the map centers on your dot and from then on moves with you, keeping your dot in the middle so it's always on screen. The map never turns.

Tapping **Center on Me**, or picking Follow Me back up after a pause, starts fresh: the map may zoom out one step again the next time you near an edge.
:::
:::release 5.0
With **Keep Me Centered** on (it's on unless you turn it off), the map keeps your dot in the middle of the open part of the map (clear of the panels) from your first move, and moves with you as you ride. The map never turns by itself.

**Zoom whenever you like.** Pinch, double-tap or turn the map with two fingers and Follow Me keeps going: once you let go, your dot slides back to the middle at your new zoom.

**Dragging the map** with one finger pauses Follow Me so you can look around. It picks back up by itself once you've left the map alone for about 15 seconds and ridden on about 50 m (160 ft), so a bump on the mount never leaves the map behind. If you're stopped, the map stays where you put it until you ride on or tap **Center on Me**. Searching for a place or showing imported waypoints in Solo Ride holds the map there until you tap **Center on Me** or the **Follow Me** button.

Turn **Keep Me Centered** off and your dot moves freely through the middle of the map instead: the first time it gets within about a tenth of the screen of an edge, the map zooms out one step (with **Zoom Out at the Edge** on), and the next time it centers on your dot and moves with you.

On onmylead.com's Solo Ride, scrolling to zoom also keeps following, and only dragging pauses it. Without the Mapbox map (rare: the basic map shows only if Mapbox can't load), pinching still pauses Follow Me until it picks back up by itself or you tap **Center on Me**.
:::

## Zoom In at Intersections

While the map is following you and you're moving, it zooms in as you come up on a junction of roads or trails, about 9 seconds before you reach it, so you can see the turn up close. Once you're through, it zooms back out to where it was. It works with any road, track or trail drawn on the map, including on a downloaded map with no signal.

:::release 3.0
If another junction is coming up within about a quarter mile once you're through one, the map stays zoomed in for that one too instead of zooming out and straight back in. It zooms back out once after the last junction in the run, so riding through town or a web of trails no longer pumps the zoom in and out.
:::

:::until 3.0
**Zoom In at Intersections** is on until you turn it off, either in [Map Settings](/help/map-layers) under **Following** or in the **You** tab under **On the Trail** (**Your Dot on the Map** from 5.0). Your choice follows your account to your other devices.
:::
:::release 3.0
:::until 3.1
**Zoom In at Intersections** is on until you turn it off, either in [Map Settings](/help/map-layers) under **Following** or in **You** (your picture at the top of Home) under **On the Trail** (**Your Dot on the Map** from 5.0). Your choice follows your account to your other devices.
:::
:::
:::release 3.1
**Zoom In at Intersections** is off until you turn it on, either in [Map Settings](/help/map-layers) under **Following** or in **You** (your picture at the top of Home) under **On the Trail** (**Your Dot on the Map** from 5.0). From 3.1 it starts off for everyone who hadn't turned it on themselves, so the map keeps its zoom at junctions unless you want it to zoom in. Your choice follows your account to your other devices.
:::

## Your Dot

Your own dot has an arrow built into it and a soft beam ahead of it (Red, White and Blue unless you pick another **Dot Style** in [Map Settings](/help/map-layers), a Pro feature). The arrow always shows which way you're facing: the direction you're riding while you move, and your phone's compass when you're stopped, so it turns as you turn. The beam is long while you ride and shorter when you stop. The dot takes its stopped look as soon as your phone reports you've stopped, or after a short while with no new location (about 8 seconds; in Group Ride on Android phones and tablets using the basic map instead of Mapbox, about 25 seconds with Balanced and about 37 seconds with Max Battery Saver, which update less often). It stays true when you turn the map. On the Mapbox map in the iPhone, iPad and Android apps, if your device has no compass reading while you're stopped, the dot shows a round centre with no arrow instead of guessing a direction; the basic map and the website keep pointing the last way you were heading.
:::

## The Follow Me Button

**Follow Me** sits on the map just left of the round **Center on Me** button.

| What you see | What it means |
|---|---|
| Blue **Following** | The map is moving with you. Tap it to turn Follow Me off. |
| Blue outline, **Paused** | You moved the map by hand, so it stopped following to let you look around. Tap it, or **Center on Me**, to follow you again. |
| Plain **Follow Me** | Follow Me is off. The map stays where you put it. Tap it to turn Follow Me on. |

:::until 3.0
Follow Me is on until you turn it off. Your phone remembers the choice for Ride Mode and Navigate alike, and you can also switch it in the **You** tab under **On the Trail** (**Your Dot on the Map** from 5.0): **Follow Me on Maps**.
:::
:::release 3.0
Follow Me is on until you turn it off. Your phone remembers the choice for Group Ride and Navigate alike, and you can also switch it in **You** (your picture at the top of Home) under **On the Trail** (**Your Dot on the Map** from 5.0): **Follow Me on Maps**.
:::

:::release 2.1
:::until 3.0
From 2.1 these switches are also under **Following** in **Map Settings** (the round **Map Settings** button on Ride Mode's and Map Mode's map): **Follow Me**, **Zoom Out at the Edge** and **Zoom In at Intersections**. Turn **Zoom Out at the Edge** off and the map centers on your dot and moves with you the first time you near an edge, without zooming out first; it's also on the **You** tab under **On the Trail** (**Your Dot on the Map** from 5.0). The zoom switches work while Follow Me is on.
:::
:::release 3.0
From 2.1 these switches are also under **Following** in **Map Settings** (the round **Map Settings** button on Group Ride's and Solo Ride's map): **Follow Me**, **Zoom Out at the Edge** and **Zoom In at Intersections**. Turn **Zoom Out at the Edge** off and the map centers on your dot and moves with you the first time you near an edge, without zooming out first; it's also on **You** (your picture at the top of Home) under **On the Trail** (**Your Dot on the Map** from 5.0). The zoom switches work while Follow Me is on.
:::
:::

:::release 5.0
From 5.0, **Keep Me Centered** sits under **Following** in **Map Settings** too, just above **Zoom Out at the Edge**, and on **You** under **Your Dot on the Map**. **Zoom Out at the Edge** only applies while **Keep Me Centered** is off, so it shows dimmed while Keep Me Centered is on. Your choice follows your account to your other devices.
:::

With Follow Me off, **Center on Me** still centers the map on you once, and Navigate doesn't move the map by itself, even while you record or follow a trail.

In Navigate the map holds still while the **Measure** tab is open, and when you jump to a place with search.

## In Full Map

In [Full Map](/help/full-map), **Follow Me** stays on the map as a round arrow button next to **Center on Me**, so the map stays as big as it can be.

## On Each Device

- **iPhone and Android phones:** **Follow Me** and **Center on Me** sit on the right, just above the bottom panel. If the panel fills the screen, fold it to see them.

:::release 3.1
- On a very narrow phone with the Tilt tile on, **Follow Me** shows just its arrow, so it fits beside the Tilt tile. It still turns blue while it's following and gets a blue outline when it's paused.
:::
- **iPad and Android tablets:** both sit at the bottom of the map, just left of the buttons panel in Group Ride, and in the bottom corner in Navigate.
- **Website:** Navigate has **Follow Me** too, and shows your arrow when your browser reports your direction (most phones do while you move; computers usually don't). Group Ride on the website shows the route instead of a live map, so it has no Follow Me button.

:::release 2.1
The website has no compass, so on onmylead.com your dot keeps pointing the last way you were heading when you stop.
:::
