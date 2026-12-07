---
title: Invite Riders
summary: Send your ride by text, email or any app, copy its link, show a QR code, or invite a whole riding group in one tap.
category: joining
order: 30
release: "1.0"
updated: 2026-12-07
sources:
  - supabase/migrations/20261207450000_my_friends_named_first.sql
  - supabase/migrations/20261207200000_ride_invites.sql
  - app/src/core/ride-invites.ts
  - app/src/components/rider-invite.tsx
  - app/src/components/invite-card.tsx
  - app/src/components/group-invite.tsx
  - app/src/components/ride-qr-sheet.tsx
  - app/src/core/discovery.ts
  - app/src/core/ride-link.ts
  - app/src/app/r/[code].tsx
  - app/src/app/ride/new.tsx
  - app/src/app/groups/[id]/index.tsx
  - supabase/migrations/20261017430000_riding_groups.sql
related: [join-a-ride, qr-codes, riding-groups, create-a-ride, approvals-and-waitlist]
keywords: [invite, share, send, text, sms, email, link, copy link, invite code, invite group, crew, friends, tablet]
screenshots:
  - file: invite-riders-5.webp
    shows: app/src/components/invite-card.tsx
---

Every ride has a link, an invite code and a QR code. Send any of them and your friends can open the ride and join.

## Find the Invite Card

Right after you create a ride, its page opens with the invite card at the top.
:::until 5.0
Later, open the ride page and tap **Riders** to find the **Invite Riders** card.
:::
:::release 5.0
Later, open the ride page and tap **Invite Riders**, right under **Start Group Ride**. Everything for inviting is in that one sheet: **Share Invite**, the code and QR code, **Invite Riders You Know** and **Invite a Group**. Riders on the ride also find the card under **Riders**.

![The Invite Riders sheet: Share Invite, Text, Email, Copy Link, the QR code and code, and Invite Riders You Know](/help/img/invite-riders-5.webp)
:::

Anyone on a ride can share it, not just the organizer. On a public ride, anyone who can see the ride page can share it. On a private ride, only riders who have joined see the invite card.

## Send the Invite

On the invite card, tap:

- **Share Invite** to send it with any app on your phone
- **Text** to open a new text message
- **Email** to open a new email
- **Copy Link** to copy the ride's link, then paste it anywhere

:::until 5.0
The message includes the ride name, the link and the invite code.
:::
:::release 5.0
The message includes the ride name, the link, and the code with how to use it: open OnMyLead, tap **Join a Ride** and type the code.
:::
When your friend taps the link, the ride opens in OnMyLead if they have it, or on onmylead.com with a button to get the app.

On Android, ride and riding group links open straight in the OnMyLead app once it's installed.

## Share the Code

:::until 3.0
The **Invite Code** is shown in big letters on the card. Friends can type it on the **Rides** tab under **Join a Ride**. See [Join a Ride](/help/join-a-ride).
:::
:::release 3.0
The **Invite Code** is shown in big letters on the card. Friends can type it on the **Home** tab under **Join a Ride**. See [Join a Ride](/help/join-a-ride).
:::

:::release 1.0.3
A new ride's code is three words, like RED-FOX-TRAIL, so it's easy to read out at the trailhead, and riders can type it with spaces or small letters. Want your own, like MOAB-2026? The ride's organizers can tap **Choose Your Own Code** under the QR code, type a new one and tap **Save Code**. OnMyLead checks right away that no other ride uses it. The old link, QR code and code stop working; riders already on the ride stay on it. See [Choose Your Own Code](/help/custom-codes).
:::

## Show a QR Code

Tap **Show QR Code** (or the small QR code) to show it full screen, so riders at the trailhead can scan it off your phone. See [QR Codes](/help/qr-codes).

:::release 5.0
## Invite Riders You Know

Organizers can invite riders one by one, right in the app, without sending a link or a code:

1. On the ride page, tap **Invite Riders**.
2. Under **Invite Riders You Know**, tick your friends and riders you've ridden with. Friends are listed first, and riders who haven't picked a ride name yet (shown as **Rider**) are at the end. With a long list, type in **Search by name**.
3. Tap **Send Invite** (or **Send 3 Invites**).

Each rider gets a notification and a **You're Invited** banner in the app, and joins with one tap. Riders already on the ride, already invited, or who said no thanks aren't listed again. Only riders you know can be invited this way: friends, riders in a riding group with you, and riders you've been on a ride with. See [Join a Ride](/help/join-a-ride).
:::

## Invite a Riding Group

:::until 3.0
Organizers can invite everyone in a riding group at once. Each rider gets a notification and sees the ride on their **Rides** tab, and they join with one tap.
:::
:::release 3.0
Organizers can invite everyone in a riding group at once. Each rider gets a notification and sees the ride on their **Home** tab, and they join with one tap.
:::

From the ride page:

:::until 5.0
1. Open the ride page and tap **Riders**.
2. On the invite card, under **Invite a Group**, tap **Invite All** next to the group.
:::
:::release 5.0
1. Open the ride page and tap **Invite Riders**.
2. Under **Invite a Group**, tap **Invite All** next to the group.
:::

:::release 2.1
Each group shows its group photo (or its initials) beside its name.
:::

From the group:

:::until 3.0
1. On the **Groups** tab, open the group.
:::
:::release 3.0
1. On **Riding Groups** (in **Social**), open the group.
:::
2. Tap **Invite to a Ride**.
3. Tap the ride. It lists the upcoming rides you organize.

You can also pick groups under **Invite a Group** when you create the ride. See [Create a Ride](/help/create-a-ride).

:::note
Invited riders skip approval, even on a ride where you approve riders. Saving a riding group is a Pro feature, but inviting a group you're already in to your ride is not. See [Riding Groups](/help/riding-groups) and [Free and Pro](/help/free-vs-pro).
:::

## Public or Private?

- **Public** rides can also be found by riders near you or in your state on the Find tab.
- **Private** rides are only found by people you send the link, QR code or code to. Anyone holding them can join, so share them only with people you want on the ride.
