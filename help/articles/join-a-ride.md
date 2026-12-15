---
title: Join a Ride
summary: Join with an invite link, a QR code or a code, or from Find. Learn what public and private rides show before and after you join.
category: joining
order: 20
release: "1.0"
updated: 2026-12-15
sources:
  - app/src/lib/current-ride.ts
  - app/src/core/ride-invites.ts
  - app/src/components/invite-bar.tsx
  - app/src/core/share-code.ts
  - app/src/components/home/ride-actions.tsx
  - supabase/migrations/20261206970000_easy_ride_codes.sql
  - app/src/core/offline-ride.ts
  - app/src/lib/outbox.ts
  - app/src/components/events/part-of-event.tsx
  - app/src/core/leaving.ts
  - app/src/components/leave-ride.tsx
  - app/src/app/r/[code].tsx
  - app/src/app/(tabs)/index.tsx
  - app/src/components/get-the-app.web.tsx
  - app/src/core/ride-link.ts
  - app/src/core/joining.ts
  - app/src/core/cancel.ts
  - app/src/lib/api.ts
  - supabase/migrations/20261016000000_join_ride_approval_fix.sql
  - supabase/migrations/20261025000000_rider_approval_fix.sql
  - supabase/migrations/20261011000000_ride_discovery.sql
  - supabase/migrations/20261017430000_riding_groups.sql
related: [find-a-ride, qr-codes, approvals-and-waitlist, check-in, invite-riders, sign-in]
keywords: [join, invite code, ride code, link, accept invite, sign up for ride, rsvp, leave ride, private ride, public ride, tablet]
---

Joining a ride is free, with no limit on how many rides you join. You need a free OnMyLead account.

## Join With a Link

1. Tap the ride link someone sent you.
2. If you have OnMyLead on your phone or tablet, the ride opens in the app. If not, it opens the ride's page on onmylead.com, with a button to get the app from the App Store or Google Play.
3. Tap **Join Ride**.

If you aren't signed in, the button says **Sign In to Join**. See [Sign In](/help/sign-in).

## Join With a Code

:::until 2.0
:::until 3.0
1. On the **Rides** tab, tap **Join a Ride**.
:::
:::release 3.0
1. On the **Home** tab, tap **Join a Ride**.
:::
2. Type the invite code, for example RED-FOX-TRAIL.
3. Tap **Open**.
4. On the ride page, tap **Join Ride**.
:::

:::release 2.0
:::until 3.0
1. On the **Rides** tab, type the invite code in the **Join a Ride** card at the top, for example RED-FOX-TRAIL.
:::
:::release 3.0
1. On the **Home** tab, type the invite code in the **Join a Ride** card at the top, for example RED-FOX-TRAIL.
:::
2. Tap **Join**.
3. On the ride page, tap **Join Ride**.
:::

A new ride's code is three words, like RED-FOX-TRAIL. Type it any way you like: capital or small letters, and spaces, dashes or nothing between the words (red fox trail and redfoxtrail open the same ride). Older rides keep their letters-and-numbers code, like 7F3A9C21, and it still works; an O typed for a 0 or an I or L typed for a 1 is fine.

:::release 1.0.3
Some organizers pick their own code, like MOAB-2026. Spaces or dashes between its words both work.
:::

## Join With a QR Code

Point your phone's camera at the ride's QR code and tap the link that appears. See [QR Codes](/help/qr-codes).

## Join From Find

:::until 3.0
Public rides are listed on the **Find** tab. Open one and tap **Join Ride**. See [Find a Ride](/help/find-a-ride).
:::
:::release 3.0
Public rides are listed on the **Rides** tab. Open one and tap **Join Ride**. See [Find a Ride](/help/find-a-ride).
:::

## Join From a Group Invite

:::release 5.0
When an organizer invites you (one by one or with your riding group), you get a notification, and the invitation is hard to miss in the app:

- **Home**: a **You're Invited** card at the top says who invited you, the ride and when it meets. Tap **Join** to join right away, or **No Thanks** to turn it down. With more than one invitation, tap **+1 More Invite** to see the rest.
- **Every other tab (iPhone and Android phones)**: a blue **You're Invited** bar sits on top of the tab bar, with a red **Join** button. Tap the bar to open the ride first. If you're on a live ride, or one that meets soon, the **Your Ride** bar shows there instead.
- **iPad, Android tablets and onmylead.com**: with the rail down the left edge, a **You're Invited** tile sits at the bottom of the rail, with **Join**.

Once you join, the ride page opens with the meeting spot and the group.
:::

:::until 3.0
When someone invites your riding group, you get a notification and the ride shows under **Ride Invites** on the **Rides** tab.
:::
:::release 3.0
When someone invites your riding group, you get a notification and the ride shows on the **Home** tab.
:::

1. Tap the ride.
2. In the **You're Invited** card, tap **Join Ride**, or **No Thanks** to turn it down.

You don't wait for approval when you're invited. If you say no thanks, you can still join later with the ride's link or code. On a ride where the organizer approves riders, you then ask to join like anyone else.

## Public and Private Rides

**Public** rides can be found on the Find tab, and anyone can open their page.

**Private** rides (marked **Private, Invite Only**) never show in Find. You need the link, QR code or invite code to see one.

Before you join either kind, the ride page shows the name, time, general area and details. After you join, you also see:

- The exact meeting point, and directions to it
- The organizer's instructions for joined riders
- The route and planned stops
- Who's going
- The ride chat

## After You Join

:::until 3.0
The ride shows under **Your Rides** on the **Rides** tab. On the ride page you'll find **Details**, **Map**, **Riders** and **Chat** sections. When you get to the meeting spot, tap **I'm Here and Ready** to check in. See [Check In](/help/check-in).
:::
:::release 3.0
The ride shows under **Your Rides** on the **Home** tab. On the ride page you'll find **Details**, **Map**, **Riders** and **Chat** sections. When you get to the meeting spot, tap **I'm Here and Ready** to check in. See [Check In](/help/check-in).
:::

When the organizer starts the ride, tap **Enter Group Ride**. See [Group Ride](/help/ride-mode).

If the ride is full, you go on the waitlist. If the organizer approves riders, you wait for them to say yes. See [Approvals and the Waitlist](/help/approvals-and-waitlist).

## Leave a Ride

:::until 3.1
1. Open the ride page. **Leave Ride** is the red-outlined button at the bottom, whichever section you're on (on a tablet, it's at the bottom of the left column).
2. Tap **Leave Ride**. A box tells you what happens; tap **Leave Ride** again to confirm, or **Stay**.

In Ride Mode, tap **Together** (or **Separated**) at the top to open **Riders**, and **Leave Ride** is under the list. On a tablet it's at the bottom of the **Riders** sidebar. You go back to the **Home** tab when you've left.
:::

:::release 3.1
1. Open the ride page. Right under the ride's name it says **You're Going** (**You're Riding** once the ride is live), with **Leave Ride** beside it. On a tablet it's in the left column.
2. Tap **Leave Ride**. A box tells you what happens; tap **Leave Ride** again to confirm, or **Stay**.

Still waiting to get in? The same spot says **Request Sent** with **Withdraw**, or **You're on the Waitlist** with **Leave Waitlist**.

In Group Ride, tap **‹ Exit** at the top left: **Leave Ride** is at the bottom of the box, under **Done with this ride?**. It's also under the list in **Riders** (tap **Together** or **Separated** at the top), and at the bottom of the **Riders** sidebar on a tablet. You go back to the **Home** tab when you've left.

On onmylead.com, the ride page works the same way.
:::

:::release 5.1
Joining a ride that's live starts sharing your location with the ride right away, so the group sees you without you opening Group Ride. On a ride that hasn't started, sharing begins when it starts. See [Share Your Location](/help/location-sharing#share-with-your-ride).
:::

Leaving always stops your phone sharing your location for that ride, whether or not the ride has started.

:::release 3.1
**No service?** **Leave Ride**, **Withdraw** and **Leave Waitlist** still work. You're off the ride on your phone right away, and OnMyLead hears once your phone gets signal. An organizer handing the ride to someone else, or cancelling it, needs service, because that changes the ride for everyone.
:::

Organized the ride? See [Leave a Ride You Organize](/help/leader-sweep-and-tail-gunner).

Or, on the **Home** tab, swipe left on the ride and tap **Leave** (on onmylead.com, click **Leave** at the end of the ride's row). Your spot opens up for someone else. You can rejoin with the ride's link or code if there's room. If the ride is live, leaving also stops sharing your location with the group.

:::note
You can't join a ride that has ended or been cancelled.
:::

:::release 2.0
## Rides That Are Part of an Event

A ride that belongs to an event shows **Part of** and the event's name at the top of its page; tap it to see the event's agenda and its other rides. You can also join a ride from the event's **Group Rides** with **See Ride and Join**. See [Events](/help/events).
:::
