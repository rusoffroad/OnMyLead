---
title: Invite Friends and Get 50% Off Pro
summary: Invite a riding buddy who's new to OnMyLead. When they finish their first ride, you both get Pro Annual at half price for the first year.
category: pro
order: 45
release: "2.0"
updated: 2026-12-07
sources:
  - app/src/app/invite-friends.tsx
  - app/src/components/invite-promo.tsx
  - app/src/core/invite-promo.ts
  - app/src/lib/invite-promo.ts
  - app/src/components/referral-reward.tsx
  - app/src/app/friend/[code].tsx
  - app/src/app/pro.tsx
  - app/src/app/(tabs)/profile.tsx
  - app/src/core/referrals.ts
  - app/src/lib/referrals.ts
  - supabase/migrations/20261103800000_referrals.sql
  - supabase/migrations/20261105050000_release_fixes_pass1.sql
  - supabase/migrations/20261105060000_release_fixes_pass2.sql
  - supabase/functions/referral-defer/index.ts
related: [friends, subscribe-to-pro, promo-codes, manage-subscription, free-vs-pro]
keywords: [refer a friend, referral, invite friends, invite code, discount, 50% off, half price, reward, pro annual, coupon, friend link]
---

Invite a riding buddy who's new to OnMyLead. When they finish their first ride, you both get **Pro Annual for $14.99 your first year** instead of $29.99. The discount comes from the App Store or Google Play, so it's billed the same way as any Pro subscription.

## Invite a Friend

:::until 3.0
1. On the **You** tab, under **Settings** (**Plan and Privacy** from 5.0), tap **Invite Friends**. You can also tap **Invite Friends, Both Get 50% Off** at the bottom of the Pro screen.
:::
:::release 3.0
1. On **You** (your picture at the top of Home), under **Settings** (**Plan and Privacy** from 5.0), tap **Invite Friends**. You can also tap **Invite Friends, Both Get 50% Off** at the bottom of the Pro screen.
:::
2. Tap **Share Invite** and send it, or tap **Copy Link**.

:::release 3.1
Once, a few seconds after you open Home, OnMyLead shows **Invite Friends, Both Get 50% Off**. Tap **Invite Friends** to go straight to your invite link, or **Not Now** to close it. It doesn't show again, and it doesn't show at all if you've already earned the discount or invites are paused.
:::

Your invite link is your friend link, so your friend can also add you as a friend. See [Add Friends](/help/friends).

## What Your Friend Does

1. Opens your link and creates a new OnMyLead account within 7 days.
2. Finishes a ride: leads one or joins one that starts (goes live), runs for at least 10 minutes and is ended. A ride that's ended without ever starting doesn't count.

That's it. You both get a notification in the inbox, and the discount shows on **Invite Friends** and on the Pro screen.

## Claim Your Discount

1. On **Invite Friends** (or the Pro screen), find **You Earned 50% Off Pro Annual**.
2. Tap **Claim 50% Off**.

On iPhone and iPad, the App Store opens with your personal offer code filled in. Confirm it there. If the App Store doesn't open, the code is shown on the card: tap **Redeem Your Code** to try again.

On an Android phone or tablet, Google Play opens Pro Annual at the discounted price. Confirm the purchase there.

Once the store confirms it, your plan changes to **Pro**. The first year costs $14.99. After that, Pro Annual renews at the regular price unless you cancel. See [Manage Your Subscription](/help/manage-subscription).

### Already Paying for Pro

- **On Google Play:** Google Play offers are for new subscriptions only, so instead your next bill moves back 6 months. Tap **Apply Your Reward**.
- **On the App Store:** your code is used at your next renewal. A monthly plan moves up to Pro Annual at half price.

On the website, the card says to claim the discount in the app.

## The Fine Print

- Each rider can earn the discount once. Your other invites still show under **Your Invites**.
- Your friend's account has to be new. Riders who already had an account can't be invited.
- You have 6 months to claim the discount.
- A discount you claimed in one store works in that store only. An Apple code is redeemed on an iPhone or iPad, and the Google Play offer on Android.
- If you see **Invites aren't open right now**, invites are paused. A discount you already earned can still be claimed.
