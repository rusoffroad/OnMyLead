---
title: Organizer Controls
summary: Everything you can do as a ride's organizer, from starting Group Ride and approving riders to ending the ride for everyone.
category: rides
order: 40
release: "1.0"
updated: 2026-12-07
sources:
  - app/src/components/rider-list.tsx
  - app/src/components/map-tool-bar.tsx
  - app/src/components/exit-mode.tsx
  - supabase/migrations/20261206700000_remove_ride_member.sql
  - supabase/migrations/20261204100000_auto_close_idle_rides.sql
  - app/src/app/ride/[id]/edit.tsx
  - app/src/app/e/[code].tsx
  - app/src/app/r/[code].tsx
  - app/src/components/ride-roster.tsx
  - app/src/components/invite-card.tsx
  - app/src/components/group-invite.tsx
  - app/src/core/roles.ts
  - app/src/core/cancel.ts
  - app/src/lib/api.ts
  - app/src/core/mode-exit.ts
  - supabase/migrations/20261007000000_init.sql
  - supabase/migrations/20261015000000_notification_settings.sql
related: [leader-sweep-and-tail-gunner, approvals-and-waitlist, edit-cancel-or-delete-a-ride, ride-mode, invite-riders, ride-chat]
keywords: [organizer, host, run a ride, start ride, end ride, manage riders, remove rider, kick, kick out, approve, announcement, admin of ride, tablet]
---

When you create a ride, you're its organizer. You're also its leader until you hand that job to someone else. Here's what you can do from your ride page.

## Before the Ride

- **Invite riders.** Share the link, code or QR code, or invite a whole riding group. See [Invite Riders](/help/invite-riders).
- **Approve requests.** If riders asked to join, the **Riders** section shows a red count and a **Waiting for You** list with **Approve** and **Decline**. See [Approvals and the Waitlist](/help/approvals-and-waitlist).
- **Build or edit the route** and add planned stops in the **Map** section. See [Build a Route](/help/route-builder).
- **Pick a leader and a tail gunner** from the roster in **Riders**. See [Leader, Sweep and Tail Gunner](/help/leader-sweep-and-tail-gunner).
- **Post announcements** in the ride chat. Your latest announcement is pinned near the top of the ride page for everyone on the ride. See [Ride Chat](/help/ride-chat).

You get a notification when someone joins or asks to join a ride you organize. You can turn these off in [Notification Settings](/help/notification-settings).

## Start the Ride

1. Open the ride page.
2. Tap **Start Group Ride**.

:::until 3.0
The ride goes live, riders on it get a notification that it started, and Ride Mode opens for you. Everyone else on the ride sees **Enter Ride Mode** on the ride page, and a banner on their **Rides** tab. See [Ride Mode](/help/ride-mode).
:::
:::release 3.0
The ride goes live, riders on it get a notification that it started, and Group Ride opens for you. Everyone else on the ride sees **Enter Group Ride** on the ride page, and a banner on their **Home** tab. See [Group Ride](/help/ride-mode).
:::

## End the Ride

When everyone is off the trail:

1. Open the ride page.
2. In the **You're Organizing** card on **Details**, tap **End Ride for Everyone**.

:::release 3.2
You can also end it from [Group Ride](/help/ride-mode): tap **‹ Exit** at the top left, then **End Ride for Everyone** under **Ride over?**, and confirm with **End Ride**. Group Ride closes. This needs service.
:::

:::release 5.0
Or, right from the Group Ride map: tap **Tools** on the panel, then **End Ride for Everyone** (in red at the bottom), and confirm with **End Ride**. Co-organizers see it too; riders don't.
:::

Ending the ride stops everyone's location sharing for this ride. Riders then see their ride summary on the ride page. See [Ride Summary and Ride Again](/help/ride-summary-and-ride-again).

:::warning
Remember to tap **End Ride for Everyone** when you're done, so location sharing for the ride stops. If a live ride is left open, OnMyLead ends it by itself once it has had no activity (no tracks, chat, status taps or regroup points) for 3 days after its date. Its ride summary uses the time of its last activity.
:::

:::release 5.0
## Remove a Rider

Someone joined and then went home without tapping **Leave Ride**? They still show on the roster and on the map at their last spot until you take them off.

- **On the ride page:** open **Riders**, tap their name and tap **Remove From Ride**, then **Remove**.
- **In Group Ride:** open the **Riders** list (tap **Together** or **Separated** at the top; on a tablet it's the sidebar on the left) and tap the red **✕** beside their name, then **Remove**.

They come off the ride and the map right away, their location stops sharing with the group, and if the ride was full the next rider on the waitlist gets the spot. They get a notification that they're off the ride and can join again from the ride page. Removing a rider needs service.

As organizer you can remove anyone but yourself. A co-organizer or a rider you made leader can remove riders and the tail gunner. Nobody can remove the organizer.
:::

## Hand Off the Whole Ride

If you can't make it, give the ride to another rider who has joined. Open **Riders**, tap their name and tap **Give Them the Ride**. They become the organizer and leader, and you stay on the ride as a rider. You can't undo this yourself. See [Leader, Sweep and Tail Gunner](/help/leader-sweep-and-tail-gunner).

:::release 2.0
Or tap **Leave Ride** on the ride page: pick who takes over under **Who Takes Over?** and tap **Give Ride and Leave**. They run the ride and you're off it.
:::

:::release 2.1
## Change the Details

Tap **Edit Ride Details** in the **You're Organizing** card to change the name, day, time, meeting point and the rest. Riders hear about a new time or meeting point. See [Edit, Cancel or Delete a Ride](/help/edit-cancel-or-delete-a-ride).
:::

## Call It Off

Use **Cancel Ride** or **Delete Ride** in the **You're Organizing** card. See [Edit, Cancel or Delete a Ride](/help/edit-cancel-or-delete-a-ride).

## Run It Again

Tap **Copy This Ride** (or **Ride Again** after it ends) to start a new ride with the same details and route. See [Ride Summary and Ride Again](/help/ride-summary-and-ride-again).

:::note
As the organizer, **Leave Ride** hands the ride to another rider first (or cancels it if nobody else has joined), so the group is never left without an organizer.
:::

:::release 2.0
## Ride Managers for Event Rides

When a ride is one of an event's group rides, an event host who organizes the ride can pick a **Ride Manager** on the event's page. The Ride Manager becomes a **Co-Organizer** of the ride (after joining it, if they weren't on it). See [Events](/help/events).
:::
