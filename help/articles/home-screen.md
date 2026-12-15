---
title: Your Home Screen
summary: What's on your home screen. Joining a ride, riding solo, creating a ride or event, your rides, rides near you, the tabs, and how to customize it.
category: getting-started
order: 15
release: "2.0"
updated: 2026-12-15
sources:
  - app/src/components/invite-bar.tsx
  - app/src/lib/current-ride.ts
  - app/src/core/current-ride.ts
  - app/src/components/your-ride-bar.tsx
  - app/src/core/activities.ts
  - app/src/components/found-us-card.tsx
  - app/src/lib/found-us.ts
  - app/src/app/leaderboard.tsx
  - app/src/components/home/events-card.tsx
  - app/src/app/(tabs)/index.tsx
  - app/src/components/home/**
  - app/src/lib/starlink.ts
  - app/src/components/inbox-bell.tsx
  - app/src/components/language-button.tsx
  - app/src/components/badge-strip.tsx
  - app/src/components/bottom-sheet.tsx
  - app/src/core/home.ts
  - app/src/core/feed.ts
  - app/src/lib/feed.ts
  - app/src/core/track-line.ts
  - app/src/components/launch-cover.tsx
  - app/src/core/home-layout.ts
  - app/src/components/tab-bar.tsx
  - app/src/app/(tabs)/_layout.tsx
  - supabase/migrations/20261102300000_home_feed.sql
related: [scout, join-a-ride, create-a-ride, find-a-ride, navigation-mode, riding-groups, friends, follow-leaders, badges-and-ranks, use-onmylead-on-a-tablet]
keywords: [where did out riding now go, riding status, available to ride, availability, create button, group ride or event, you tab, events tab moved, where did events go, where did places to ride go, where are my badges, back to my ride, get back to my ride, your ride bar, return to ride mode, places to ride, create a ride, one screen, home, starlink card, starlink on home, customize home, reorder home, hide sections, out riding now, up next, ride solo, home screen, rides tab, main screen, feed, activity, customize feed, who sees my activity, toolkit, public rides near me, distance, radius, 500 miles, rides left, unlimited, your group]
screenshots:
  - file: home-5.webp
    shows: app/src/app/(tabs)/index.tsx
---

:::release 3.0
:::until 5.0
:::until 4.0
**Home** is the first tab. It opens on a satellite map of your area with your greeting. Under it are the four things riders do most: **Map Mode**, **Join a Ride**, **Start a Ride** and **Events**. Below those are the sections you pick, like who's out riding and what's up next.
:::
:::release 4.0
**Home** is the first tab. It opens on a satellite map of your area with your greeting. Under it are the things riders do most: **Map Mode**, **Join a Ride**, **Create a Ride**, **Events and Group Rides** and **Places to Ride**. On a phone they all fit on the first screen, without scrolling. On smaller phones (shorter than an iPhone Pro Max or Plus) the greeting is left out to make room. Below those are the sections you pick, like who's out riding and what's up next.
:::

## At the Top

- **Good Morning**, **Good Afternoon** or **Good Evening** with your ride name, over a satellite map of your area. If you haven't allowed location, the map shows a riding area instead. The home screen never asks for your location.
- **Your badges**, just above the greeting: your patches and your rank (like **Veteran**), with **New Badge** when you've earned one you haven't looked at. Tap them to open **Badges**, where **Leaderboard** shows how you rank. See [Earn Badges and Ranks](/help/badges-and-ranks).
- **The bell** opens your notifications, with a red number for new ones. See [See and Clear Your Notifications](/help/notifications-inbox).
- **Your picture** (or your first letter) opens **You**: your profile, settings, Garage, Offline Maps and the rest.
- When you're signed out, a flag lets you pick the app's language. Signed in, it's in **You**. See [Change the App's Language](/help/language).

## Map Mode

The first card, over the bottom of the map. It says **Ride Solo**, because Map Mode is your own offroad map: nobody else sees where you are. When location is allowed it shows how many rider trails are near you.

Tap **Open Map Mode**, or the blue round **Map Mode** key in the middle of the tab bar. Recording, Track Line, drawing a custom trail and offline maps are all inside Map Mode. Pro riders can turn a solo ride into a group ride from there with **Make It a Group Ride**. See [Navigate Offroad and Map Your Own Trails](/help/navigation-mode).

:::release 5.1
## When a Permission Is Off

If you turned down a permission a group ride needs (like Location, Notifications or Bluetooth), an amber card above **Join a Ride** says which one. Tap it to allow it, or **Fix Now** when more than one is off. **✕** hides it for three days. See [Check and Fix App Permissions](/help/permissions).
:::

## Join a Ride

The big red card. Type the invite code from the ride leader, like RED-FOX-TRAIL (spaces and small letters are fine), and tap **Join**. You can also open a ride's link, or scan its QR code with your phone's camera (the QR button on the card explains how). Joining is **Unlimited** on every plan. See [Join a Ride](/help/join-a-ride).

## Start a Ride and Events

Two tiles side by side:

:::release 4.0
From 4.0 the first tile is called **Create a Ride**, and its title is the same size as the one beside it.
:::

- **Start a Ride** creates a new ride. On Free it says how many you have left this month (**1 Left This Month**, or **None Left This Month**, which opens Pro). On Pro and during the trial it says **Lead your group**. See [Create a Ride](/help/create-a-ride) and [Free and Pro](/help/free-vs-pro).
- **Events** opens rallies, poker runs and ride weekends. See [Events](/help/events).

:::release 3.1
From 3.1 the second tile is **Events and Group Rides**: it opens rallies, poker runs and ride weekends, and public group rides near you, with a switch between them. See [Events](/help/events).
:::

:::release 4.0
## Places to Ride

The card under those two tiles, with pins on a satellite map. Tap it to find off-road parks, national forests, OHV areas, trails and motocross tracks near you, see each place's address, phone, hours and rider reviews, and save your Favorite Places. It says **New** until you open it the first time. See [Find Places to Ride With Scout](/help/scout).

In Snowmobile, a **Snow Near You** card shows the snow where you are and today's avalanche danger. See [Switch Activities](/help/activities#snow-near-you).
:::

When one of your rides is live, a card under them says **Your ride is live. Tap to open Ride Mode**.

## Starlink

When your phone or tablet is on a Starlink's Wi-Fi, a **Starlink** card shows under those tiles with whether the dish is **Online**, **Down** and **Up** speeds, **Latency**, **Sky Blocked**, and how many devices are connected to the Starlink. Tap it to open the [Starlink page](/help/starlink). When no Starlink is connected, the card isn't there.

- **iPhone and iPad:** the card starts showing after you've connected to your dish once on the Starlink page and allowed local network access.
- **Android phones and tablets:** it shows on its own when you join the Starlink's Wi-Fi.
- **Website:** browsers can't reach the dish, so there's no card.

## Your Sections

These show by default, in this order:

- **Out Riding Now**: friends who are out riding right now, with the spot they named (never where they are). Tap one, or **See All**, for [Who's Riding](/help/out-riding). When nobody is out, the card asks if you're heading out.
- **Up Next**: ride invites from your riding groups, your next ride (tap **All** to see every ride you're on), and your next event, or the next public event near you.
- **Your Group**: your riding group with the newest chat message, with **Group Chat** and **Plan a Group Ride**. With more than one group, **All** opens your groups.
- **Feed**: what your friends, riders you follow and your riding groups have been up to. Friends out riding show in Out Riding Now instead, so they aren't listed twice. **Customize** changes what the feed shows; **Open Social** opens Social.

You can also turn on **Public Rides Near You** and **Past Rides**.

**Your Toolkit** is always at the bottom of Home, under your sections: shortcuts to **Who's Riding**, **Friends & Social**, **Garage**, **Trip Planner**, **Offline Maps**, **Starlink**, **Battery Saver** and **Share Location**.

Swipe a ride left to delete it (if you organize it) or leave it. On onmylead.com, click **Delete** or **Leave** at the end of the row. The app always asks first.

## Customize Home

1. Scroll to the bottom of Home and tap **Customize Home**.
2. Turn each section on or off with its switch.
3. Use the up and down arrows to move a section higher or lower.
4. Tap **Done**.

Map Mode, Join a Ride, Start a Ride and Events (**Events and Group Rides** from 3.1) always show first, your badges stay at the top and Your Toolkit stays at the bottom.
:::release 4.0
From 4.0, **Places to Ride** always shows with them, after Events and Group Rides.
:::

**Reset to Default** puts everything back. Your layout is saved to your account, so it's the same on your phone, tablet and the website.

## Public Rides Near You

Upcoming public rides, nearest first, as cards you swipe sideways. Tap the distance chip (**Within 500 mi** at first) to pick **50 mi**, **100 mi**, **250 mi**, **500 mi**, **1,000 mi** or **Anywhere**. Signed out, this is the section Home shows.

## The Tab Bar

**Home**, **Rides** (public rides on the map), the blue **Map Mode** key, **Events** and **Social**. Your riding groups are in **Social** (tap **Riding Groups**) and on Home under **Your Group**.

## Your App Version

The very bottom of Home shows which version of OnMyLead you have, like **Version 3.0 (11)**. Tell us this number when you [contact support](/help/contact-support).

## On a Tablet

In landscape, and on a big window, Map Mode, Join a Ride, Start a Ride, Events and Customize Home are on the left and your sections, then Your Toolkit, are on the right, with the tabs in a rail down the left edge (**You** is at the bottom of the rail). In portrait it's one column, like a phone. See [Use OnMyLead on a Tablet](/help/use-onmylead-on-a-tablet).

## On the Website

When you're signed in at onmylead.com, **Home** is the same home screen.
:::
:::release 5.0
**Home** is the first tab. It's built around the three things riders open the app for: joining a ride, riding, and creating a ride or event. Everything else is one tap away in the tabs.

![The 5.0 Home: Join a Ride with a three-word code, the Solo Ride and Create Group Ride tiles, Riding Status and Up Next](/help/img/home-5.webp)

## At the Top

- **Good Morning**, **Good Afternoon** or **Good Evening** with your ride name, over a satellite map of your area. If you haven't allowed location, the map shows a riding area instead. The home screen never asks for your location. On smaller phones the greeting is left out to make room.
- **Your activity** (Offroad, Motorcycle, Road Trip or Snowmobile), when activities are on. Tap it to switch. See [Switch Activities](/help/activities).
- **The bell** opens your notifications, with a red number for new ones. See [See and Clear Your Notifications](/help/notifications-inbox).
- **Your picture** (or your first letter) opens **You**, the same as the **You** tab.
- When you're signed out, a flag lets you pick the app's language. Signed in, it's in **You**. See [Change the App's Language](/help/language).

Your badges moved from the top of Home to **You**, under your name. See [Earn Badges and Ranks](/help/badges-and-ranks).

## When Your Ride Is Live

While a ride you joined is live, Home starts with a red **Live Now** card with the ride's name and a big **Back to Your Ride** button. Tap it to go straight back into Group Ride.

## Join a Ride

The big red card. Type the invite code from the ride leader and tap **Join**. You can also open a ride's link, or scan its QR code with your phone's camera (the QR button on the card explains how). Joining is **Unlimited** on every plan. See [Join a Ride](/help/join-a-ride).

## Ride Solo and Create

Two tiles under Join a Ride:

- **Solo Ride** opens Solo Ride, your own offroad map: trails, recording, Track Line, drawing a custom trail and offline maps. Nobody else sees where you are. The blue **Solo Ride** key in the middle of the tab bar opens it too. See [Navigate Offroad and Map Your Own Trails](/help/navigation-mode).
- **Create Group Ride** asks what you're making: a **Group Ride** or an **Event**. **Group Ride** opens Create a Ride, and **Event** opens the event form. On Free the tile says how many rides you have left this month (**1 Left This Month**, or **None Left This Month**, which opens Pro), and Create a Ride and events show a **Pro** tag when your plan doesn't include them. See [Create a Ride](/help/create-a-ride), [Events](/help/events) and [Free and Pro](/help/free-vs-pro).

**Create** is also at the top right of the **Rides** tab.

## Riding Status

Under **Solo Ride** and **Create Group Ride**, a slim **Riding Status** row lets friends know you're free to ride. Tap it, switch on **Available to Ride**, pick how long, and tap **Save**. The row then shows **Available to Ride** and when it turns off. On the right it shows how many friends are out riding right now and how many are available (like **2 Friends Riding Now** or **3 Friends Available**). Tap the row to see them: **Out Riding Now** lists friends who are riding, with the spot they named (never where they are), and **See All** opens [Who's Riding](/help/out-riding). See [Show Friends You're Available to Ride](/help/riding-availability).

**Out Riding Now** used to be a section of its own on Home. From 5.0 it's in the Riding Status row instead, so it's no longer in **Customize Home**.

## Starlink

When your phone or tablet is on a Starlink's Wi-Fi, a **Starlink** card shows under the tiles with whether the dish is **Online**, **Down** and **Up** speeds, **Latency**, **Sky Blocked**, and how many devices are connected. Tap it to open the [Starlink page](/help/starlink). When no Starlink is connected, the card isn't there.

- **iPhone and iPad:** the card starts showing after you've connected to your dish once on the Starlink page and allowed local network access.
- **Android phones and tablets:** it shows on its own when you join the Starlink's Wi-Fi.
- **Website:** browsers can't reach the dish, so there's no card.

In Snowmobile, a **Snow Near You** card shows the snow where you are and today's avalanche danger. See [Switch Activities](/help/activities#snow-near-you).

## Your Sections

These show by default:

- **Up Next**: your next ride (tap **All** to see every ride you're on), and your next event, or the next public event near you. Ride invitations are in the **You're Invited** card at the top of Home.
- **Rides Near You**: the three nearest public rides coming up. Tap the distance chip (**Within 500 mi** at first) to pick **50 mi**, **100 mi**, **250 mi**, **500 mi**, **1,000 mi** or **Anywhere**. **See All** opens the **Rides** tab with every ride, event and place. Signed out, this is the section Home shows.

Swipe a ride in Up Next left to delete it (if you organize it) or leave it. On onmylead.com, click **Delete** or **Leave** at the end of the row. The app always asks first.

Everything else Home used to show is still there for you to turn on in **Customize Home** (except **Out Riding Now**, which is now in the Riding Status row), and each one also has its own place in the app:

- **Your Group**: your riding group with the newest chat message, with **Group Chat** and **Plan a Group Ride**. Also in **Social**, under **Riding Groups**.
- **Feed**: what your friends, riders you follow and your riding groups have been up to, with **Customize** and **Open Social**. Also in **Social**. See [Like, Comment and Post in Social](/help/social).
- **Places to Ride**: off-road parks, forests, OHV areas, trails and tracks near you. Also in the **Rides** tab, under **Places to Ride**. See [Find Places to Ride With Scout](/help/scout).
- **Your Toolkit**: shortcuts to **Who's Riding**, **Friends & Social**, **Garage**, **Trip Planner**, **Offline Maps**, **Starlink**, **Battery Saver** and **Share Location**. Also in **You**.
- **Past Rides**: rides that ended. Free shows your last few; see [Free and Pro](/help/free-vs-pro).

If you had already set up your own Home before this update, it stays the way you set it, with one change: **Rides Near You** is switched on (before 5.0 it was off unless you turned it on). Don't want it? Turn it off in **Customize Home** and it stays off.

In your first month, Home asks once, under your sections: **How Did You Find OnMyLead?** Tap where you heard about us, or **Not Now**, and it won't ask again. Your answer is only counted, never shown to other riders.

## Customize Home

1. Scroll to the bottom of Home and tap **Customize Home**.
2. Turn each section on or off with its switch.
3. Use the up and down arrows to move a section higher or lower.
4. Tap **Done**.

Join a Ride, Ride Solo and Create always show first. **Reset to Default** puts everything back. Your layout is saved to your account, so it's the same on your phone, tablet and the website.

## The Tab Bar

**Home**, **Rides**, the blue **Solo Ride** key in the middle, **Social** and **You**.

- **Rides** is where you find somewhere to ride: **Group Rides** (public rides near you or in a state, on a map), **Events** (rallies, poker runs and ride weekends, and **Yours**) and **Places to Ride**. **Events** used to be its own tab; old links to it open **Rides** on **Events**. See [Find a Ride](/help/find-a-ride) and [Events](/help/events).
- **Social** has your friends, activity, posts and **Riding Groups**.
- **You** has your profile, badges, Garage, Offline Maps, settings and help. It used to open only from your picture on Home.

## Back to Your Ride

While you're on a live ride, a **Your Ride** bar sits right on top of the tab bar on every tab: **Live Now**, the ride's name and a red **Group Ride** button. Tap it to go straight back into Group Ride, wherever you are in the app. It's there for any ride you've joined, whether you organize it, lead it or ride along, and it stays for the whole ride, even one that runs over several days.

Before the ride starts, the bar shows up 2 hours before the meeting time, in blue, with **Meets in 25 Min** (or **Meeting Now**) and **Open Ride**, which opens the ride page for directions, chat and, for organizers, **Start Group Ride**. If the ride never starts, the bar goes away 12 hours after the meeting time.

The bar goes away when the ride ends, or when you leave the ride. Ride requests, waitlists and invitations don't show it, only rides you've joined. On a tablet sideways (and on a big window on onmylead.com) it's a **Your Ride** tile at the bottom of the rail down the left edge.

## You're Invited

When an organizer invites you to a ride, a **You're Invited** card sits at the top of Home, above **Join a Ride**: who invited you, the ride's name and when it meets, with **Join** and **No Thanks**. Tap the card to open the ride first. With more than one invitation, tap **+1 More Invite** to see the rest.

On the other tabs, a blue **You're Invited** bar sits on top of the tab bar with a red **Join** button (the **Your Ride** bar takes its place while you're on a live ride or one that meets soon). On a tablet sideways and on a big window on onmylead.com, it's a **You're Invited** tile at the bottom of the rail. See [Join a Ride](/help/join-a-ride).

## Your App Version

The very bottom of Home shows which version of OnMyLead you have, like **Version 5.0 (30)**. Tell us this number when you [contact support](/help/contact-support).

## On a Tablet

In landscape, and on a big window, Join a Ride, Ride Solo, Create and Customize Home are on the left and your sections are on the right, with the tabs in a rail down the left edge. In portrait it's one column, like a phone. See [Use OnMyLead on a Tablet](/help/use-onmylead-on-a-tablet).

## On the Website

When you're signed in at onmylead.com, **Home** is the same home screen.
:::
:::

:::until 3.0
:::until 3.0
The **Rides** tab is your home screen. It puts the three things riders do most at the top (join, create and find a ride), then Map Mode, events, your rides, your crew and what your friends have been up to.
:::
:::release 3.0
The **Home** tab is your home screen. It puts the three things riders do most at the top (join, create and find a ride), then Map Mode, events, your rides, your crew and what your friends have been up to.
:::

:::release 2.1
Join a Ride, Create a Ride, Find a Ride, Events and Map Mode all fit on the first screen, without scrolling, in that order. Scroll down for your rides, your crew and what your friends have been up to. On small phones like the iPhone SE, the greeting line is left out to make room.
:::

## At the Top

- **Good morning**, **Good afternoon** or **Good evening** with your ride name. When friends are out riding, a line under it says how many. Tap it for [Who's Riding](/help/out-riding).
- **The flag** shows the language the app is in (for example 🇺🇸 EN). Tap it to pick another. It shows when you're signed out too. See [Change the App's Language](/help/language).
- **The bell** opens your notifications, with a red number for new ones. See [See and Clear Your Notifications](/help/notifications-inbox).
:::until 3.0
- **Your picture** (or your first letter) opens the **You** tab.
:::
:::release 3.0
- **Your picture** (or your first letter) opens **You** (your picture at the top of Home).
:::

:::release 3.0
In your first month, Home asks once: **How Did You Find OnMyLead?** Tap where you heard about us (Facebook, a friend, a riding club and so on) and tap **Send**, or tap **Not Now** and it won't ask again. Your answer is only counted, never shown to other riders.
:::

:::release 3.1
Once, a few seconds after Home opens, it tells you about **Invite Friends, Both Get 50% Off**: tap **Invite Friends** to get your invite link, or **Not Now**. It doesn't show again. See [Invite Friends and Get 50% Off](/help/refer-a-friend).
:::

## Join, Create and Find

- **Join a Ride**, the big red card: type the invite code from the ride leader, like RED-FOX-TRAIL (spaces and small letters are fine), and tap **Join**. You can also open a ride's link or scan its QR code with your phone's camera. Joining is **Unlimited** on every plan. See [Join a Ride](/help/join-a-ride).
- **Create a Ride**, the dark card with the red flag under Join: the label says how many rides you have left this month on Free (**1 Left This Month**, or **None Left This Month**), or **Unlimited** on Pro and during the trial. Tap the label on Free to see what Pro adds. See [Create a Ride](/help/create-a-ride) and [Free and Pro](/help/free-vs-pro).
- **Find a Ride**: opens the map of public rides. The label shows how many are coming up near you, like **12 Within 500 mi**. See [Find a Ride](/help/find-a-ride).

When one of your rides is live, a card says **Your ride is live. Tap to open Ride Mode**.

## Events

:::until 2.1
Under Join, Create, Find and Map Mode, the gold **Events** card opens the Events area: rallies, poker runs and ride weekends. It shows your next event (one you host or said you're going to), or else the next public event near you, and how many are coming up.
:::

:::release 2.1
Right under **Create a Ride** and **Find a Ride**, the gold **Events** card opens the Events area: rallies, poker runs and ride weekends. It shows your next event (one you host or said you're going to), or else the next public event near you, and how many are coming up.
:::

See [Events](/help/events).

## Map Mode

:::until 2.1
Your offroad map for when you're not on a group ride. It's the blue card right under **Create a Ride** and **Find a Ride**, and shows how many rider trails are near you when location is allowed.
:::

:::release 2.1
Your offroad map for when you're not on a group ride. It's the blue card under **Events**.
:::

- **Open Map Mode** opens Map Mode. The blue **Map Mode** button in the tab bar opens it too, from any tab.
- **Map a Custom Trail** opens Map Mode ready to draw a trail that isn't marked on any map.
- **Track Line** draws where you've been, a new colour each day: today red, yesterday blue, older days gold.

:::release 2.1
The **Track Line** switch is the small switch in the top corner of the Map Mode card. Tap it to turn the line on or off.
:::

See [Navigate Offroad and Map Your Own Trails](/help/navigation-mode).

## Your Rides

- **Ride Invites**: rides your riding groups invited you to.
- **Your Next Ride**: the soonest ride you're on. If you're on more than one, tap **All** to see them all.
- **Past Rides**: rides that ended. Free shows your last few; see [Free and Pro](/help/free-vs-pro).

Swipe a ride left to delete it (if you organize it) or leave it. On onmylead.com, click **Delete** or **Leave** at the end of the row. The app always asks first.

## Your Group

Your riding group with the newest group chat message (or your first group), with how many riders are in it, how many of them are out riding now, and the newest message.

- **Group Chat** opens the group's chat.
- **Plan a Group Ride** starts a new ride with that group already picked to invite. Creating rides follows your plan's ride limit.
:::until 3.0
- Tap the group's name for its page. With more than one group, **All** opens the **Groups** tab.
:::
:::release 3.0
- Tap the group's name for its page. With more than one group, **All** opens **Riding Groups** (in **Social**).
:::

:::release 2.1
The card shows the group's photo next to its name, if the rider who made the group added one, or the group's initials. See [Add a Group Photo](/help/riding-groups#add-a-group-photo).
:::

:::until 3.0
No group yet? **Ride With the Same Crew?** takes you to the **Groups** tab. See [Riding Groups](/help/riding-groups).
:::
:::release 3.0
No group yet? **Ride With the Same Crew?** takes you to **Riding Groups** (in **Social**). See [Riding Groups](/help/riding-groups).
:::

## Public Rides Near You

Upcoming public rides, nearest first, as cards you swipe sideways. Each shows how far away its meeting area is, the date and time, and the area. Tap one to open it.

To change how far it looks, tap the distance chip (**Within 500 mi** at first) and pick **50 mi**, **100 mi**, **250 mi**, **500 mi**, **1,000 mi** or **Anywhere**, then **Done**. Your phone remembers it.

The home screen never asks for your location. If you've already allowed it, rides are measured from where you are. If not, you see every upcoming public ride.

## Feed

What your friends, riders you follow and your riding groups have been up to in the last 30 days:

- friends out riding right now (always at the top),
- finished rides, with the miles and how many rode,
- badges earned,
- trails shared with every rider,
- rides posted to your riding groups.

Tap a post about a group ride or a trail to open it. The feed shows a few posts; tap **Show More** for the rest.

:::release 2.0
Riders' own posts show in the feed too. Tap the **heart** on any post to like it, or tap the post to open it in **Social** with every comment. **Open Social**, next to **Customize**, shows all your friends' activity, your friends and your posts. See [Like, Comment and Post in Social](/help/social).
:::

:::release 2.1
A friend's post with a photo shows a small copy of the photo on the right; tap it, or the post, to open it in Social with the photo full width and every comment.
:::

A ride is named only if it was public or you were on it. Your location is never in anyone's feed: an Out Riding post says only the spot words the rider chose, and only to riders who could already see them on Who's Riding.

### Customize Your Feed

Tap **Customize**.

1. Under **Show Posts From**, pick **Friends**, **Friends and Riders I Follow**, or **Friends, Follows and My Groups**.
2. Under **What Shows**, turn off any kind of post you don't want: **Friends Out Riding**, **Finished Rides**, **Badges Earned**, **Trails Shared** or **Group Rides Posted**. From 2.0 there's also **Posts**.
3. Under **Who Sees Your Activity**, pick **Friends Only** (the default), **Friends and Followers** (riders who follow you as a leader) or **Nobody**.
4. Tap **Save**.

Your choices are saved to your account, so they're the same on every phone, tablet and the website. Blocked riders never see your posts, and you never see theirs. See [Add Friends](/help/friends), [Follow Leaders](/help/follow-leaders) and [Report or Block a Rider](/help/report-and-block).

## Your Badges

Your rank and all seven badge patches. Tap **See All** (or the patches) for your progress. See [Earn Badges and Ranks](/help/badges-and-ranks).

:::release 2.1
Tap **Leaderboard** beside **Your Badges** to see where you rank against other riders, everywhere or in your country and state. See [See the Badge Leaderboard](/help/badge-leaderboard).
:::

## Your Toolkit

:::until 3.0
Shortcuts to the tools that live on the **You** tab: **Who's Riding**, **Friends & Social** (your friends, their activity and your posts; see [Like, Comment and Post in Social](/help/social)), **Garage**, **Trip Planner**, **Offline Maps**, **Starlink**, **Battery Saver** and **Share Location**.
:::
:::release 3.0
Shortcuts to the tools that live on **You** (your picture at the top of Home): **Who's Riding**, **Friends & Social** (your friends, their activity and your posts; see [Like, Comment and Post in Social](/help/social)), **Garage**, **Trip Planner**, **Offline Maps**, **Starlink**, **Battery Saver** and **Share Location**.
:::

## Help & Support

Opens Help and Support. At the top, **Help Center: How-To Guides** opens these step-by-step guides; below it are **Contact Us** and quick answers to common questions, each with a **Read the Guide** link.

:::release 2.1
## Your App Version

The very bottom of Home shows which version of OnMyLead you have, like **Version 2.1 (10)**: the version number, then the build number in brackets. The same line shows at the bottom of the logo screen for a moment when the app opens. It's on iPhone, iPad, Android phones and Android tablets; the website is always the newest version, so it doesn't show one. Tell us this number when you [contact support](/help/contact-support).
:::

## On a Tablet

In landscape, and on a big window, Home has two columns: join, create, find, events, Map Mode, your toolkit and help on the left; your rides, group, public rides, feed and badges on the right. In portrait it's one column, like a phone. See [Use OnMyLead on a Tablet](/help/use-onmylead-on-a-tablet).

## On the Website

When you're signed in at onmylead.com, the **Rides** page is the same home screen.
:::

:::release 4.0
### Your Activity

The colored button at the top of Home, next to the bell, shows your activity (Offroad, Motorcycle, Road Trip or Snowmobile). Tap it to switch. Home's colors and words change to match, and public rides, events and places show the ones for that activity. See [Switch Activities](/help/activities).
:::
