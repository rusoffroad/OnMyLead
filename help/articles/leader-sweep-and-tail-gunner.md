---
title: Leader, Sweep and Tail Gunner
summary: Who rides up front, who rides at the rear, and how to make someone leader, pick a tail gunner or hand off the ride.
category: rides
order: 50
release: "1.0"
updated: 2026-12-07
sources:
  - app/src/components/rider-list.tsx
  - supabase/migrations/20261206700000_remove_ride_member.sql
  - supabase/migrations/20261207300000_pass_ride_lead.sql
  - app/src/components/route-strip.tsx
  - app/src/components/pass-lead-sheet.tsx
  - app/src/components/rider-pin.tsx
  - app/src/components/rider-puck.tsx
  - app/src/components/rider-dot.tsx
  - app/src/core/leaving.ts
  - app/src/components/leave-ride.tsx
  - app/src/components/ride-roster.tsx
  - app/src/core/roles.ts
  - app/src/core/chat.ts
  - app/src/app/(tabs)/index.tsx
  - app/src/lib/api.ts
  - supabase/migrations/20261014000000_ride_handoff_tail_gunner.sql
  - supabase/migrations/20261015000000_notification_settings.sql
related: [organizer-controls, ride-mode, ride-bubble, ride-chat, follow-leaders]
keywords: [leader, lead, pass the lead, make leader, tap dot, sweep, tail gunner, tail, rear, back of the pack, hand off, give ride, transfer, co-leader, roles, tablet]
---

Every group ride needs someone up front and someone at the back. OnMyLead shows the riding order on the roster: the leader first, the tail gunner last, everyone else in between.

## The Roles

- **Organizer**: the rider who created the ride (or was given it). Runs the ride page, starts and ends Group Ride, and leads unless someone else is made leader.
- **Leader**: rides up front. Messages sent to the leader in ride chat go to them.
- **Tail Gunner**: rides at the rear so nobody gets left behind. In OnMyLead, the tail gunner is the sweep.
- **Rider**: everyone else.

On the **Riders** section of the ride page, the line at the top of the **Going** list shows who is **Leader** and who is **Tail Gunner** (or "Not picked yet").

:::release 2.1
## On the Map

In Group Ride the leader and the tail gunner stand out from everyone else: the leader is the biggest dot, in blue with a blue name tag, and the tail gunner is the next biggest, in violet with a violet name tag. Every other rider is a graphite dot with a dark name tag. The riders list uses the same colors.

A blue line also follows behind the leader on every rider's map, so the group can see exactly where the leader went. The leader can turn it off for everyone in **Map Settings**. See [Follow the Leader's Trackline](/help/leader-trackline).
:::

## Make Someone Leader

The organizer can put another rider up front while still organizing.

1. On the ride page, tap **Riders**.
2. Tap the rider's name in the **Going** list.
3. Tap **Make Leader**.

To take the lead back, tap their name and tap **Remove as Leader**. You can make more than one rider a leader.

## Pick a Tail Gunner

The organizer or the leader can pick the one rider who rides at the rear.

1. On the ride page, tap **Riders**.
2. Tap the rider's name.
3. Tap **Make Tail Gunner**.

There's only one tail gunner at a time. Picking someone new moves the job to them. To clear it, tap the tail gunner's name and tap **Remove as Tail Gunner**. The leader and organizers ride up front, so they can't also be tail gunner.

:::release 5.0
## Remove a Rider Who Left

A rider who went home without tapping **Leave Ride** stays on the ride. The organizer, a co-organizer or a rider made leader can take them off: on the ride page tap **Riders**, tap their name and tap **Remove From Ride**, or in Group Ride tap the red **✕** beside their name in the **Riders** list. Leaders and co-organizers can remove riders and the tail gunner; only the organizer can remove a leader or co-organizer. See [Organizer Controls](/help/organizer-controls#remove-a-rider).
:::

:::release 5.0
## Pass the Lead in Group Ride

Whoever is leading can hand the lead to another rider without leaving Group Ride. The organizer and co-organizers can do it too, for example if the leader's phone died.

1. Tap the rider's dot, either on the map or on the leader line at the bottom.
2. Tap **Make Leader**. The confirm is there so a bump while riding can't hand off the lead.

Their dot turns blue and moves to the front of the leader line, the Leader Trackline starts following them, and messages to the leader go to them. They get a **You're Leading Now** notice. Only the lead moves: the organizer stays the organizer, and whoever led before rides along as a rider. To give the lead back to the organizer, the leader taps the organizer's dot and taps **Make Leader**. The organizer can also take it back by tapping their own **You** dot on the leader line.

Everyone else's taps work as before: tapping a dot on the leader line shows who it is and their place. It needs service, like the other role changes.
:::

## Hand Off the Lead

A rider who was made leader can pass the lead to someone else.

1. On the ride page, tap **Riders**.
2. Tap the rider's name.
3. Tap **Hand Them the Lead**, then **Hand Off**.

They lead from here, messages to the leader go to them, and you stay on the ride as a rider.

## Give Away the Whole Ride

The organizer can hand the entire ride to another rider, for example if you can't make it.

1. On the ride page, tap **Riders**.
2. Tap the rider's name.
3. Tap **Give Them the Ride**, then **Give Ride**.

They become the organizer and the leader. You stay on the ride as a rider and can't undo this yourself.

:::release 2.0
## Leave a Ride You Organize

Can't make it? You don't have to cancel the ride on everyone.

:::until 3.1
1. Tap **Leave Ride** at the bottom of the ride page (or under **Riders** in Ride Mode).
:::
:::release 3.1
1. Tap **Leave Ride** beside **You're Organizing**, right under the ride's name on the ride page (in Group Ride, tap **‹ Exit** and it's at the bottom of the box).
:::
2. **Who Takes Over?** lists everyone who has joined, leaders and co-organizers first. Tap who should run it.
3. Tap **Give Ride and Leave**.

They become the organizer and the leader, and you're off the ride. Your location sharing for the ride stops. You can rejoin later as a rider with the ride's link or code.

Rather call it off? Tap **Cancel the Ride Instead**. If nobody else has joined yet, **Leave Ride** offers to cancel the ride, since there's nobody to hand it to. See [Edit, Cancel or Delete a Ride](/help/edit-cancel-or-delete-a-ride).

If you were made leader (but aren't the organizer) and you leave, the lead goes back to the organizer.
:::

:::note
Roles can only go to riders who have joined the ride, and they can't change after the ride has ended or been cancelled.
:::

The rider gets a notification when they're made leader, made tail gunner or given the ride.

:::release 1.0.3
Leading a ride earns toward the **Trail Boss** badge, and riding at the rear as tail gunner earns toward **Tail Gunner**. See [Earn Badges and Ranks](/help/badges-and-ranks).
:::
