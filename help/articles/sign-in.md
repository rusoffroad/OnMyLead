---
title: Sign In and Create an Account
summary: Sign in with Apple, Google or Facebook, an email and password, or an emailed sign-in link, and reset a forgotten password.
category: account
order: 10
release: "1.0"
updated: 2026-12-07
sources:
  - app/src/core/app-settings.ts
  - app/src/app/sign-in.tsx
  - app/src/app/reset-password.tsx
  - app/src/app/auth-callback.tsx
  - app/src/components/social-button.tsx
  - app/src/lib/session.ts
  - app/src/lib/apple-sign-in.ts
  - app/src/lib/apple-sign-in.web.ts
  - app/src/lib/google-sign-in.ts
  - app/src/lib/google-sign-in.web.ts
  - app/src/core/auth-link.ts
  - app/src/core/google-oauth.ts
  - supabase/templates/build.mjs
  - app/src/app/(tabs)/profile.tsx
  - app/src/components/ui.tsx
  - app/src/core/duplicate-accounts.ts
  - app/src/core/session-refresh.ts
related: [getting-started, ride-name-and-profile, delete-account, troubleshooting]
keywords: [two accounts, duplicate account, hide my email, new account, log in, login, sign up, register, password, show password, hide password, forgot password, reset, magic link, email link, apple, google, facebook, sign out, log out, tablet]
---

You need an account to create rides, keep a Garage and save riding groups. You can sign in with a social account, with your email and a password, or with a link we email you.

## Open the Sign-In Screen

:::until 3.0
1. On the **Rides** tab or the **You** tab, tap **Sign In or Create a Free Account**.
:::
:::release 3.0
1. On the **Home** tab or **You** (your picture at the top of Home), tap **Sign In or Create a Free Account**.
:::
2. At the top, choose **Sign In** if you already have an account, or **Create Account** if you're new.

:::until 3.0
Tapping something that needs an account, like the **Groups** tab, also opens this screen.
:::
:::release 3.0
Tapping something that needs an account, like **Riding Groups** (in **Social**), also opens this screen.
:::

## Sign In With Apple, Google or Facebook

Depending on what's turned on, you'll see **Continue with Apple**, **Continue with Google** and **Continue with Facebook** at the top of the screen.

1. Tap the button for the account you want to use.
2. Follow the steps on the Apple, Google or Facebook screen.
3. You're signed in and taken back to OnMyLead. If you were new, your account is created.

With Apple, the name on your Apple Account is used as your ride name the first time you sign in, if Apple shares it. You can change it any time. See [Your Ride Name and Profile](/help/ride-name-and-profile).

:::tip
Sign in the same way every time. OnMyLead finds your account by the email your Apple, Google or Facebook account shares. If you chose **Hide My Email** with Apple, or your social account uses a different email than the one you signed up with, signing in that way makes a second, empty account. Your rides and Pro stay on the first one.
:::

:::release 5.0
If you tap **Sign In** and Apple, Google or Facebook makes a new account instead of finding yours, you see **This Is a New OnMyLead Account**:

- Tap **Sign Out, I Have an Account**, then sign in the way you did before (for example with your email and password).
- Tap **Keep This New Account** if you really are new to OnMyLead.
:::

Already have two accounts? [Contact Us](/help/contact-support) and pick **Account and Sign-In**. We can move your Apple, Google or Facebook sign-in, Pro and badges onto the account you keep, so signing in either way opens it.

:::note
On the website and on Android, **Continue with Apple** uses Apple's web sign-in: the page goes to Apple and comes straight back. It's only there when it's been switched on; if you don't see it, use Apple in the iPhone app or sign in another way. The Android app needs version 2.1 or later for it.
:::

## Create an Account With Email and a Password

1. Tap **Create Account** at the top.
2. Enter **Your Name**. This is what riders will see, and you can change it later.
3. Enter your **Email**.
4. Enter a **Password** of at least 8 characters.
5. Tap **Create Account**.
6. If the app says **Almost done**, open the email we sent and tap the link on the same iPhone. Your email is confirmed and you're signed in.

## Sign In With Email and a Password

1. Tap **Sign In** at the top.
2. Enter your **Email** and **Password**.
3. Tap **Sign In**.

:::release 3.0
## See the Password You Typed

Every password box (Sign In, Create Account and New Password) has an eye button at its right edge. Tap it to show what you typed so you can check it, and tap it again to hide it. The password starts hidden each time the screen opens.
:::

## Sign In With an Email Link (No Password)

1. Enter your **Email**.
2. Tap **Or email me a sign-in link instead (no password)**.
3. Open the email on the same iPhone and tap the link.

The link signs you in and opens Home, even if the sign-in screen was still open. If you don't have an account yet, it creates one.

## Reset a Forgotten Password

1. Tap **Sign In** at the top.
2. Enter your **Email**.
3. Tap **Forgot your password? Email me a reset link**.
4. Open the email on your iPhone and tap the link.
5. Enter a **New Password** of at least 8 characters.
6. Tap **Save Password**.

If you see **This Link Has Expired**, tap **Back to Sign In** and ask for a new reset link.

## Opening an Email Link on Another Device

If you tap a link from us in a browser on an iPhone, you may see **Open OnMyLead**. Tap **Open in the App** to finish in the app, or **Continue on the Website** to stay in the browser.

:::release android
On an Android phone or tablet, a link from us opens Chrome for a moment and then OnMyLead, which finishes signing you in. If OnMyLead isn't installed, the website signs you in instead. If you see **Open OnMyLead** in the browser, tap **Open in the App**.
:::

If you see **Your Email Is Confirmed** and a request to sign in again, the link opened somewhere other than where you signed up. Your email is confirmed. Tap **Sign In** and sign in once more with your email and password.

## Sign Out

:::until 3.0
1. Go to the **You** tab.
:::
:::release 3.0
1. Go to **You** (your picture at the top of Home).
:::
2. Scroll down and tap **Sign Out**.

This signs you out on this device only. If you're also signed in on another device or the website, you stay signed in there, and any location you're sharing from that device keeps going.

:::release 5.0
Once you sign in, you stay signed in until you tap **Sign Out**, even when you have no service or bad signal for days. The app only asks you to sign in again if your account is deleted or suspended, or you delete and reinstall the app.
:::

## If Something Goes Wrong

- **That email and password don't match**: check for typos, or use the reset link above.
- **Please confirm your email first**: tap the link in the email we sent you, then sign in.
- **Can't find our email**: it comes from **OnMyLead** (rides@onmylead.com) with the subject **Confirm Your Email for OnMyLead**, usually within a minute. Look in your Spam or Junk folder, and if it's there, mark it **Not Spam** so the next one lands in your inbox.
- **There's already an account with that email**: switch to **Sign In** at the top.
- **Too many emails sent just now**: wait a few minutes and try again.
- **That Link Didn't Work**: the link expired or was already used. Tap **Back to Sign In** and ask for a new one.

Still stuck? [Contact Us](/help/contact-support) and pick **Account and Sign-In**.
