---
title: Events Found on the Web
summary: OnMyLead finds public rallies, rides and shows on the web for every activity, and you can paste an event link from Facebook or any site.
category: joining
order: 62
release: "4.1"
updated: 2026-12-07
sources:
  - app/src/core/web-events.ts
  - app/src/app/events/index.tsx
  - app/src/app/events/link.tsx
  - app/src/app/e/[code].tsx
  - app/src/components/events/parts.tsx
  - app/src/app/ride/new.tsx
  - supabase/functions/find-web-events/index.ts
  - supabase/functions/_shared/web-events.ts
  - supabase/migrations/20261128100000_web_events.sql
  - supabase/migrations/20261128200000_web_events_more_sources.sql
related: [events, create-a-ride, activities, free-vs-pro]
keywords: [found on the web, web events, scraped, imported, event finder, facebook event, paste link, event link, claim event, remove event, my event, organizer, turn off web events]
---

Besides the events riders post, Events also shows public events that OnMyLead finds on the web: rallies, poker runs, ride weekends, car shows, cruise nights and snowmobile rides. It looks for every activity (Offroad, Motorcycle, Road Trip and Snowmobile) about once a day: on event calendars and listing sites, and on the events pages of Harley-Davidson and other motorcycle dealers, snowmobile clubs and associations, and off-road parks. Seeing them is free on every plan.

## How to Spot One

A found event carries a **Found on the Web** tag on its card and on its page. Its card also says where it came from, like **From eventbrite.com**. When the event has a photo from its listing, the page says **Photo and details from** and the site.

On its page, a gold note says **Found on the web. Double check the dates and details with the organizer before you go.** Under it:

- **See the Original Listing** opens the page it was found on.
- **Create a Group Ride for This Event** (Pro) opens Create a Ride with the event's name, its day, and its place as the meeting point, and the ride shows under the event's **Group Rides**. Anyone can add a ride to a found event; nobody hosts it on OnMyLead yet.

Going, Interested, Share and Directions work like any event. Photos found with the event show on its page.

## Turn Them Off

1. Open **Events**.
2. Turn off **Show Events Found on the Web**.

Events then shows only events riders posted. The switch follows your account to your other devices. Turn it back on any time.

## Paste an Event Link (Pro)

Saw an event on Facebook, a club website or anywhere else? Add it for every rider:

1. On **Events**, tap **Paste an Event Link**.
2. Paste the link and tap **Look Up**. OnMyLead reads what the page shows: its name, photo, and the dates and place when the page has them.
3. Check everything, and fill in what's missing. Facebook only shows part of an event to apps, so you'll usually pick the date and the place yourself.
4. Tap **Add the Event**.

It shows in Events for every rider, tagged **Found on the Web**, with a link back to the page. OnMyLead never reads Facebook on its own; it only reads the link you paste. You can paste up to 10 links a day.

## Is It Your Event?

Organizers stay in charge of their events.

- **Is This Your Event? Claim It** at the bottom of the page asks the OnMyLead team to make you the host. Say who you are with the event. Once the team approves it, usually within a day, the tag comes off and you can edit it, add photos, the agenda and group rides like any event you created.
- **Ask to Remove This Event** takes it off OnMyLead for everyone right away. Tell us why if you like.

Both need you to be signed in. It's the same on iPhone, iPad, Android and the website.

## Hear About New Events Near You

At most once a week, OnMyLead can send you a notification about one new event within 50 miles, found on the web or posted by a rider. Tap it to open the event. To stop them, tap **Turn Off Events Near You** on that event's page, or switch off **Events Near You** in [Notification Settings](/help/notification-settings). If you turned off **Show Events Found on the Web**, you're only told about events riders posted.
