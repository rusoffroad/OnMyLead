---
title: Ride Summary and Ride Again
summary: After a ride ends, see your distance and route, who finished, share a ride card, and set up the same ride again in a few taps.
category: rides
order: 70
release: "1.0"
updated: 2026-12-07
sources:
  - app/src/components/ride-summary.tsx
  - app/src/components/ride-card.tsx
  - app/src/core/summary.ts
  - app/src/lib/location.ts
  - supabase/migrations/20261102200000_ride_miles_cleanup.sql
  - app/src/app/r/[code].tsx
  - app/src/app/ride/new.tsx
  - app/src/app/(tabs)/index.tsx
  - app/src/core/pro.ts
  - app/src/core/entitlements.ts
related: [organizer-controls, create-a-ride, location-sharing, free-vs-pro, ride-mode]
keywords: [summary, stats, statistics, distance, track, ride card, share, recap, ride again, repeat ride, copy ride, history, past rides, tablet]
---

When the organizer ends a ride, everyone who was on it gets a summary on the ride page. Organizers can also start the same ride again with one tap.

:::release 4.0
From 4.0, **Ride Again** creates a ride, so it needs Pro, except for accounts made before 4.0, which keep one free ride a month through February 1, 2027.
:::

## See Your Ride Summary

:::until 3.0
1. On the **Rides** tab, find the ride under **Past Rides**.
:::
:::release 3.0
1. On the **Home** tab, find the ride under **Past Rides**.
:::
2. Tap it. The summary is at the top of the ride page.

The summary has three parts.

### Your Ride

Your **Distance** and how long you were **Out For**, plus a map of your route. Only you can see your route.

Your stats come from sharing your location in Group Ride. If you didn't share, there's no track for you on that ride. See [Location Sharing](/help/location-sharing).

:::release 2.0
Your distance counts only the miles you actually rode. OnMyLead leaves out:

- spots where your phone said its location was rough (off by more than about 100 m, or 330 ft), such as indoors or with Approximate Location on;
- GPS jumps, where your dot bounces away and straight back, or moves while your phone says you're standing still;
- time when your location was off for more than five minutes, such as with the app closed. The miles across that gap aren't guessed with a straight line, so turn sharing on before you roll out.

If your distance looks short, check that your phone has a good location (see [Make Your Location Accurate](/help/accurate-location)) and that you shared for the whole ride.
:::

**Moving Time**, **Average Speed**, **Top Speed** and **Climbing** are part of Advanced Ride Statistics. This is a Pro feature. See [Free and Pro](/help/free-vs-pro). Your full stats are saved either way.

### The Group

Who finished the ride: the riders still on it when it ended. With Pro, you also see the group's totals: the **Longest** and **Average** distance and the **Group Top Speed**. These are totals only, and nobody's route is shown.

### Ride Card

A picture of the ride to share with friends or on social media.

1. Pick a layout: **Standard**, **Full Stats** or **Big Number**.
2. Tap **Share Ride Card**.

**Standard** is free. **Full Stats** and **Big Number** are Premium Ride Cards. This is a Pro feature. See [Free and Pro](/help/free-vs-pro). The card never shows the meeting point or anyone's route.

## Ride Again

Organizers can set up the same ride again without filling everything in.

1. Open the ended ride's page.
2. In the **You're Organizing** card, tap **Ride Again**.
3. The Create a Ride form opens with the name, details, meeting point and route already filled in. The day is set to the next one on the same weekday.
4. Check the day and times.
5. Tap **Create Public Ride** or **Create Private Ride**.

On a ride that hasn't ended yet, the same button is called **Copy This Ride**.

:::note
Ride Again creates a new ride, so it counts toward your monthly rides on Free. See [Create a Ride](/help/create-a-ride).
:::

Advanced Ride Statistics, Premium Ride Cards and full ride history work with Pro from either store: the App Store on iPhone and iPad, or Google Play on Android.

## Past Rides

:::until 3.0
Ended and cancelled rides move to **Past Rides** on the **Rides** tab. Free shows your last 5. Full ride history is a Pro feature. Nothing is deleted, so older rides show again with Pro. See [Free and Pro](/help/free-vs-pro).
:::
:::release 3.0
Ended and cancelled rides move to **Past Rides** on the **Home** tab. Free shows your last 5. Full ride history is a Pro feature. Nothing is deleted, so older rides show again with Pro. See [Free and Pro](/help/free-vs-pro).
:::

To remove a ride from your Past Rides, swipe left on it and tap **Leave** (or **Delete** if you organized it). On onmylead.com, click the button at the end of the ride's row instead.
