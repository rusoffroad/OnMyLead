---
title: Create a Ride
summary: Set the day, time and meeting point, pick who can join, and share your new ride. Everything else is optional.
category: rides
order: 10
release: "1.0"
updated: 2026-12-07
sources:
  - app/src/components/home/start-tiles.tsx
  - app/src/components/meet-point-mapbox-map.tsx
  - app/src/components/meet-point-map.tsx
  - app/src/app/ride/new.tsx
  - app/src/components/events/event-or-ride.tsx
  - app/src/app/(tabs)/index.tsx
  - app/src/components/invite-card.tsx
  - app/src/core/entitlements.ts
  - app/src/core/pro.ts
  - app/src/components/pro-gate.tsx
  - app/src/core/time.ts
  - app/src/core/calendar.ts
  - app/src/components/ride-date-picker.tsx
  - app/src/components/date-calendar.tsx
  - app/src/components/time-picker.tsx
  - app/src/components/when-fields.tsx
  - app/src/core/quick-ride.ts
  - app/src/lib/quick-ride.ts
  - app/src/lib/api.ts
  - supabase/migrations/20261018000000_pro_entitlements.sql
related: [create-a-ride-on-the-website, invite-riders, route-builder, approvals-and-waitlist, edit-cancel-or-delete-a-ride, free-vs-pro]
keywords: [new ride, plan a ride, start a ride, organize, host, meeting point, meet up, public ride, private ride, freeride, tablet]
screenshots:
  - file: create.webp
    shows: app/src/app/ride/new.tsx
---

You lead. Create a ride, tell everyone where and when to meet, and OnMyLead gives you a link, a code and a QR code to share. Public rides show up for riders nearby. Private rides are only for the people you invite.

:::release 4.0
From 4.0, creating rides is part of OnMyLead Pro. Accounts made before 4.0 keep one free ride a month through February 1, 2027. On Free, Create a Ride carries the Pro tag and opens the Pro screen. Joining rides other riders create is always free. See [Free and Pro](/help/free-vs-pro).
:::

![The Create a Ride screen](/help/img/create.webp)

## Create Your Ride

:::until 3.1
:::until 3.0
1. On the **Rides** tab, tap **Create a Ride**.
:::
:::release 3.0
1. On the **Home** tab, tap **Create a Ride**.
:::
2. Under **What Kind of Ride?**, tap **Public** (open to anyone, found by riders near you or in your state) or **Private** (only friends you invite by link, text or email).
3. Type a **Ride Name**.
4. Under **When**, pick the day (see [Pick the Day](#pick-the-day) below).
5. Set the time in **Meet At** (see [Pick the Time](#pick-the-time) below).
6. Set the **Meeting Point**. You can search in **Search a Place or Address**, tap **Use My Current Location**, or paste **Coordinates** like "38.57, -109.55".
7. Add a **Place Name** if you like, such as "Gas station on Main St".
8. Under **The Route**, tap **Mapped** (you draw the route or import a GPX file next) or **Freeride** (no set route, everyone follows the leader).
9. Under **Who's Riding**, pick the **Vehicles Welcome**.
10. Tap **Create Public Ride** or **Create Private Ride**.
:::

:::release 3.1
From 3.1, Create a Ride is one short screen that starts out already filled in: today, the next quarter hour, where you are, and a ride for the friends you invite. A ride from here, right now, is two taps.

1. On the **Home** tab, tap **Start a Ride** (**Create a Ride** from 4.0).
2. Type a **Ride Name**, or leave it empty and the ride is named for its day, like "Saturday Ride".
3. Tap **Day** to pick another day (see [Pick the Day](#pick-the-day) below). It starts on today.
4. Tap **Meet At** to pick another time (see [Pick the Time](#pick-the-time) below). It starts on the next quarter hour.
5. Check the **Meeting Point**. When location is allowed it starts as **Where You Are Now**. To meet somewhere else, tap one of your last meeting points under it, or tap **Change** (see [Set the Meeting Point](#set-the-meeting-point) below).
6. Under **The Route**, tap **Mapped** (a fixed route: you draw it or import a GPX file right after the ride is created) or **Freeride** (no set route, everyone follows the leader). It starts on **Freeride**, and after your first ride it starts on what you picked last time.
7. Under **Who Can Join**, tap **Friends I Invite** (a private ride, only for friends you invite by link, text or email) or **Public** (open to anyone, found by riders near you or in your state). It starts on **Friends I Invite**, and after your first ride it starts on what you picked last time.
8. Tap **Create Private Ride** or **Create Public Ride**.

Everything else is optional and sits under **More Options**: the vehicles welcome, rider limits, your own invite code, riding groups to invite and the ride's details. You can also add most of it later with [Edit Ride Details](/help/edit-cancel-or-delete-a-ride). Public or private can't be changed after the ride is created, so pick it here.

### Set the Meeting Point

Tap **Change** on the meeting point and the search, the map and the other ways to set it open under it:

- Search in **Search a Place or Address** and pick a result.
- Tap the satellite map to drop the pin, then drag the pin to fine-tune it.
- Tap **Use My Current Location**.
- Paste **Coordinates** like "38.57, -109.55".

Add a **Place Name** if you like, such as "Gas station on Main St". A meeting point with a name is remembered on your phone, tablet or browser: your last three show as buttons under **Meeting Point** the next time you create a ride, so your usual spot is one tap. Tap **Done** to fold the search and map away.

### The Route

**The Route** is on the main screen, between the meeting point and **Who Can Join**. Pick **Mapped** and the route builder opens as soon as the ride is created. Pick **Freeride** and there is no set route; you can still map one later from the ride's page.
:::

:::release 2.1
From 2.1 a satellite map sits under **Search a Place or Address**, on every device. It opens near where you are. Tap it to drop the meeting point there, then drag the pin to fine-tune the spot. Searching a place, **Use My Current Location** and typed **Coordinates** move the pin too. (The map needs a signal; without one, set the point by search, location or coordinates as before.)
:::

:::release 2.1
Found a park in [Scout](/help/scout)? Tap **Create a Ride Here** on its page: Create a Ride opens as a public ride with the meeting point and **Place Name** already set to the park. Move the pin if your group meets somewhere else, such as the park's gate or a gas station nearby.
:::

:::release 2.0
Planning a rally or a ride weekend with several rides? That's an event, not one ride. Tap **Event or Public Ride?** on Create a Ride to see the difference, or see [Events](/help/events).

:::until 3.1
**Event or Public Ride?** is at the top of the screen.
:::
:::release 3.1
From 3.1, **Event or Public Ride?** shows under **Who Can Join** once you pick **Public**.
:::
:::

If you picked **Mapped**, the route builder opens right away so you can draw the trail. See [Build a Route](/help/route-builder). Once the ride is saved you land on its page, ready to invite riders.

:::release 1.0.3
### Ride One of Your Trails

This is a Pro feature. Open a trail in [Navigate](/help/navigation-mode) and tap **Plan a Group Ride on This Trail**. The new ride starts with the trail's name, the trail as its route and its start as the meeting point, under a **Riding** banner. Pick the day, change anything you like and create it.

:::release 2.0
If the trail has a width limit, the **Riding** banner shows it (and whether your Garage machines fit), and the ride's **Instructions for Joined Riders** start with a line like "Trail width limit: 50". Wider machines won't fit." so everyone who joins sees it. Edit or delete that line like any other.
:::
:::

:::tip
Only riders who have joined see the exact meeting spot. Public pages show the general area, within about a mile.
:::

:::release 2.0
A **Mapped** ride, where you draw the route, is a Pro feature. See [Free and Pro](/help/free-vs-pro). On a Free account, **Mapped** carries a **Pro** tag; pick **Freeride** to create the ride for free.
:::

## Pick the Day

:::release 3.1
From 3.1, **Day** is a field that starts on today. Tap it and a calendar opens. Type the date in **Type a Date** (such as 06/12/2027; the slashes go in for you), or tap a day. Use the arrows to go to another month, or tap the month's name to choose a year and month. Any day from today up to three years out works. The calendar closes as soon as you pick, and the field shows **Today**, **Tomorrow** or the weekday, with the date under it.
:::

:::until 3.1
:::until 1.0.1
Under **When**, tap **Today**, **Tomorrow** or any day in the next two weeks.
:::

:::release 1.0.1
Under **When**, tap **Today**, **Tomorrow**, **Sat** or **Sun** for the coming weekend. For any other day, tap **Calendar**.

:::until 1.0.2
Pick the day from the month calendar. Use the arrows to go to another month. You can schedule a ride for any day from today up to a year out.
:::

:::release 1.0.2
Then either type the date or pick it on the calendar:

- **Type a Date:** tap the box and type the month, day and year, such as 06/12/2027. The number pad is enough; the slashes go in for you. The calendar jumps to that day.
- **Tap a day:** use the arrows to go to another month, or tap the month's name (such as "November 2026") to choose a year and month, then tap the day.

You can schedule a ride for any day from today up to three years out, so rides next year and the year after are fine. Past days and days further out are greyed out.
:::

The day you picked shows under **When**, with how far away it is, such as "In 8 Weeks". Tap **Done** to fold the calendar away.

On a tablet, the calendar sits in the same form, with bigger day buttons.
:::

## Pick the Time

:::release 3.1
From 3.1, **Meet At** is a field that starts on the next quarter hour (late at night, it starts on 8:00 AM tomorrow). Tap it and a list of times opens, every 15 minutes, already scrolled to the time that's set. For a ride today, the list starts at the next quarter hour, so you can't pick a time that has already passed. Tap a time and the list closes. No typing needed.

**Departure Time** and **Expected Finish** are under **More Options**. They start as **Not Set**: tap **Add** and the app suggests a time (30 minutes after you meet for departure, 8 hours after for the finish), then tap **AM** or **PM**, the hour and the minute to adjust. Tap **Clear** to leave one empty.
:::

:::until 3.1
:::until 1.0.3
Type the time in **Meet At**, for example "8:00 am" or "2:30 pm".
:::

:::release 1.0.3
No typing needed. **Meet At** starts at 8:00 AM. To change it, tap the time, then:

1. Tap **AM** or **PM**.
2. Tap the hour, **1** to **12**.
3. Tap the minute, from **:00** to **:55** in 5-minute steps.

The time shows in big letters as you tap. Tap **Done** to fold the picker away.

**Departure Time** and **Expected Finish** (under **Add Route, Difficulty and More**) work the same way. They start as **Not Set**: tap **Add** and the app suggests a time (30 minutes after you meet for departure, 8 hours after for the finish), then tap to adjust. Tap **Clear** to leave one empty.

On a tablet or a computer, all 12 hours and all 12 minutes fit in one row each.
:::
:::
:::

## Public Ride Options

A public ride is listed in its state so riders can find it. The **State** fills in from the meeting point. If it's wrong (it can happen near a border), tap **Change State** and pick the right one.

Public rides also have a **Joining** choice:

- **Anyone Can Join**
- **I Approve Riders**

See [Approvals and the Waitlist](/help/approvals-and-waitlist) for how requests work. Private rides don't have this choice: anyone holding your invite link or code can join.

:::release 3.1
From 3.1, the **State** shows when you tap **Change** on the meeting point, and **Joining** is under **More Options**, in **Who's Riding**. Joining starts on what you picked for your last ride.
:::

## Limit Who Can Come

Under **Who's Riding**, set **Max Vehicles**, **Max Riders** or both. Leave them empty for no limit. When the ride is full, new riders go on a waitlist. See [Approvals and the Waitlist](/help/approvals-and-waitlist).

:::release 3.1
From 3.1, **Who's Riding** is under **More Options**. **Vehicles Welcome** starts on what you picked for your last ride.
:::

:::release 1.0.3
**Pick your own invite code.** Under **Invite Code**, leave **Your Own Code (Optional)** empty and OnMyLead makes a code for you. Or type your own, like MOAB-2026: 6 to 20 letters and numbers, with dashes between words. A green **Available** means no other ride uses it. See [Choose Your Own Code](/help/custom-codes).
:::

## Invite a Riding Group

If you're in a riding group, an **Invite a Group** section shows up. Pick one or more groups under **Your Riding Groups**. Everyone in them gets a notification and sees the ride on their Rides tab, and they join with one tap. See [Riding Groups](/help/riding-groups).

:::release 3.1
From 3.1, **Invite a Group** is under **More Options**.
:::

## Add More Details

:::until 3.1
Tap **Add Route, Difficulty and More** to fill in any of these:
:::
:::release 3.1
Tap **More Options** to fill in any of these:
:::


- **Description**
- **Departure Time** and **Expected Finish** (used to check your ride against sunset, see [Ride Day and Weather](/help/ride-day-and-weather))
- **Destination**, which anyone who can see the ride sees, with directions in Apple Maps or Google Maps
- **Route Length (Miles)**, used to warn riders whose fuel range is too short (see [Fuel Range](/help/fuel-range))
- **Difficulty**: Easy, Moderate, Hard or Extreme
- **Experience**: Beginner, Intermediate, Advanced or Expert
- **What to Bring**, **Required Equipment** and **Fuel**
- **Instructions for Joined Riders**, which only riders on the ride see
- **Ride Bubble**: Standard, Tight Trail, Desert or Highway (see [Ride Bubble](/help/ride-bubble))

## After You Create It

Your ride page opens with a card that has the invite code, a QR code and buttons to share it. See [Invite Riders](/help/invite-riders). You're also the ride's organizer and leader. See [Organizer Controls](/help/organizer-controls).

## How Many Rides You Can Create

Free accounts create one ride each month. Joining rides is always free and unlimited. On Free, the top of the Create a Ride screen shows **Rides Created This Month** so you know where you stand. When you've used this month's free ride, the app tells you the date your next one opens (the first of the month, UTC). Creating more rides than that is a Pro feature. See [Free and Pro](/help/free-vs-pro).

:::note
A ride counts toward the month you create it, even if you later cancel or delete it. Copying a ride or using **Ride Again** also creates a new ride.
:::

Pro bought on Android through Google Play lifts the monthly limit the same way, on every device you sign in to.

:::release 2.0
On Home, the **Create a Ride** card shows where you stand: **1 Left This Month** or **None Left This Month** on Free, and **Unlimited** on Pro or the trial. On Free, tap the label to see what Pro adds.

:::release 5.0
From 5.0, Home's tile is called **Create Group Ride**: tap it and pick **Group Ride** (or **Event**). On Free the tile shows the same **1 Left This Month** or **None Left This Month**, and **Group Ride** carries the **Pro** tag on the plan where creating rides is Pro. **Create** is also at the top right of the **Rides** tab.
:::
:::

:::release 2.0
## Create a Ride for an Event

On an event you host, **Group Rides > Add > Create a New Ride for This Event** opens Create a Ride with a **For Your Event** note at the top. Once you create the ride, it shows under the event's Group Rides. See [Events](/help/events).
:::
