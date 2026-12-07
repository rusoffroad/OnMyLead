---
title: Navigate to a Rider
summary: Tap another rider's dot in Group Ride to get a way to them along the trails, with an easier and a faster choice where a trail is rated Hard.
category: routes-maps
order: 72
release: "5.0"
updated: 2026-12-07
sources:
  - app/src/core/rider-route.ts
  - app/src/hooks/use-rider-route.ts
  - app/src/components/rider-route-card.tsx
  - app/src/components/pass-lead-sheet.tsx
  - app/src/components/guide-line.ts
  - app/src/app/ride/[id]/live.tsx
related: [ride-mode, directions, park-trails, navigation-mode, leader-sweep-and-tail-gunner]
keywords: [navigate to rider, find a rider, go to rider, route to rider, catch up, go back for a rider, easier route, faster route, hard trail]
---

In Group Ride you can get a way to any other rider on the ride, along the trails and roads, drawn right on the OnMyLead map. It's handy for going back for a rider who stopped, catching up with the group, or meeting someone who took another trail.

## Start Navigating to a Rider

1. In **Group Ride**, tap the rider's dot on the map or on the rider line.
2. Tap **Navigate to {Name}**.

If you're leading (or you organize the ride), the same sheet also has **Make Leader**. See [Pass the Lead](/help/leader-sweep-and-tail-gunner#pass-the-lead-in-ride-mode).

A blue line shows the way from you to them, and a card at the top of the map shows **To {Name}** with the miles and minutes left. The part you've already ridden drops off the line as you go. Tap **Stop** to clear it.

When you get within about 130 feet of them, the card says **You're With {Name}**. Tap **Done**.

## Easier Route or Faster Route

OnMyLead won't send you down a trail rated Hard just because it's shorter.

- When the quickest way uses a trail rated **Hard** or **Extreme** and it saves real time (at least 3 minutes and 15%), the card shows both: **Easier Route** and **Faster Route**, each with its time and miles, and how much Hard trail the faster one uses. The Easier Route is picked first. Tap the other to switch.
- When the Hard trail barely saves anything, you just get the easier way.
- When the only way there is a Hard trail, the card says how much of it you'll ride.

Times are an estimate of moving time: about 12 mph on trails (30 mph for Motorcycle and Road Trip rides), slower on trails rated Moderate, Hard or Extreme. They don't count stops.

### Where the Ratings Come From

Ratings come from [Park Trails](/help/park-trails) (a park's own trail levels) and from trails other riders mapped and rated. Most trails on public land don't have a rating. Where nothing nearby is rated, the card says **No Trail Difficulty Ratings Here**: the way is the shortest one along the trails, so check the trail before you ride it.

## When the Rider Moves

- The way updates by itself as the other rider moves (about every 30 seconds once they've moved, every minute with Battery Saver on), and right away if you leave the line.
- If their spot is more than a minute old, the card says when they were last seen, and the way goes to that spot.
- If they stop sharing, the way goes to their last spot.

## With No Service

The way is worked out on your phone from the trail map squares you've already loaded or downloaded in [Offline Maps](/help/offline-maps), so it can still draw with no service. The other rider's dot only moves while their spot reaches you, over service or [Bluetooth Sharing](/help/bluetooth-sharing); with neither, you're routed to where they were last seen.

If no trail or road connects you, the card says so and shows a dashed straight line instead.

## Plans

Navigate to a Rider is part of Pro, like [Directions](/help/directions). It's free on every plan when the rider has asked for help (Need Help, EMERGENCY, a crash alert or a breakdown) or shows as separated in the [Ride Bubble](/help/ride-bubble).

## Devices

It works the same on iPhone, iPad, Android phones and tablets. On the website it works on the live map; the simple sketch map has no dots to tap. It isn't on CarPlay.

## Privacy

You can only navigate to riders on the same live ride, whose dots you can already see. Nothing new about anyone is shared, and the way is worked out on your phone.
