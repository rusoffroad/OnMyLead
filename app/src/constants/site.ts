/**
 * Facts the onmylead.com showcase and the legal pages share, kept in one place so the prices and
 * the store link only ever change here.
 */

/**
 * The store listings. Every download button on the site links straight to them. Set one back to
 * null to take its buttons off the site (with both null the site says "Coming Soon").
 */
export const APP_STORE_URL: string | null = 'https://apps.apple.com/us/app/onmylead/id6822352321';
export const PLAY_STORE_URL: string | null = 'https://play.google.com/store/apps/details?id=com.rusoffroad.onmylead.app';

/**
 * App Store Connect's provider token (App Analytics > Campaigns > Generate a link: the pt= number).
 * With it, website store buttons carry the visitor's ad campaign, so App Store Connect can show
 * downloads by campaign. Not secret. Null leaves Apple links plain (lib/found-us.ts).
 */
export const APP_STORE_PROVIDER_TOKEN: string | null = null;

/** Pro prices in US dollars, the same in App Store Connect and Google Play Console (see /pro/plan.md). */
export const PRO_PRICES = {
  monthly: '$4.99',
  annual: '$29.99',
  /** The annual plan spread over twelve months. */
  annualPerMonth: '$2.50',
  /** 12 × $4.99 = $59.88 against $29.99 a year. */
  annualSavings: 'Save 50%',
} as const;

/**
 * Black Friday 2026 (Chris, 2026-11-23): Pro Annual $14.99 for the first year for new Pro
 * subscribers, through Tuesday December 1 (US Central). Apple runs it as an introductory offer that
 * ends on its own; Google Play as a temporary US price on the annual base plan. The website shows it
 * only between these times, so it hides itself when the deal ends.
 */
export const PRO_DEAL = {
  name: 'Black Friday',
  annual: '$14.99',
  starts: '2026-11-23T06:00:00Z',
  ends: '2026-12-02T06:00:00Z',
  endsText: 'December 1',
} as const;

/** True while PRO_DEAL runs. */
export function proDealLive(now: number = Date.now()): boolean {
  return now >= Date.parse(PRO_DEAL.starts) && now < Date.parse(PRO_DEAL.ends);
}

/** Days of Pro every new account gets automatically, with no card. */
export const TRIAL_DAYS = 30;

export const COMPANY = 'RUS Offroad LLC';
export const RUS_URL = 'https://rusoffroad.com';

/** Where riders and Apple reach us. Shown on the Support, Terms and Privacy pages. */
export const SUPPORT_EMAIL = 'support@rusoffroad.com';

/**
 * Mapbox's public token for the 3D Terrain map (Ride Mode and Map Mode, apps and website). Kept
 * out of this public repo: builds read EXPO_PUBLIC_MAPBOX_TOKEN (app/.env on the Mac, the
 * MAPBOX_PUBLIC_TOKEN Actions variable for the website). Empty: 3D Terrain isn't offered and every
 * map stays as it was.
 */
export const MAPBOX_PUBLIC_TOKEN = '';

/*
 * The 2.1 showcase lines below were switched on for the 2.1 launch (2026-11-06, build 10). The
 * website is deployed with them only once 2.1 is live in the App Store and Google Play.
 */

/**
 * The 3D Terrain line in the showcase. Off until the app version with 3D Terrain (2.1) is live in
 * the stores and the Mapbox token above is set, so the website never shows what riders can't get.
 */
export const SHOWCASE_3D_TERRAIN: boolean = true;

/**
 * The Map Features line in the showcase (roads, hiking trails and land boundaries you switch on and
 * off). Off until the app version with Map Features (2.1) is live in the stores.
 */
export const SHOWCASE_MAP_FEATURES: boolean = true;

/**
 * The rider dot and Zoom In at Intersections line in the showcase (2.1). Off until that version is
 * live in the stores.
 */
export const SHOWCASE_INTERSECTION_ZOOM: boolean = true;
/**
 * The Leader Trackline line in the showcase (a line behind the leader; older passes fade when the
 * leader crosses back over it). Off until the app version with it (2.1) is live in the stores.
 */
export const SHOWCASE_LEADER_TRACKLINE: boolean = true;
/**
 * The Leader Trackline line says it fades behind the last rider (Faded, the default) or stays
 * bright for the ride (Bright). Off until the app version with it (5.0) is live in the stores.
 */
export const SHOWCASE_TRACKLINE_CLEARS: boolean = true;
/**
 * The Follow Me line says the map keeps your dot centered even as you zoom, and picks back up by
 * itself after a drag (Keep Me Centered, F161). Off until the app version with it (5.0) is live in the stores.
 */
export const SHOWCASE_KEEP_CENTERED: boolean = true;
/** The group spread ruler line in the showcase (leader-to-last-rider distance under the leader line). Off until 2.1 is live in the stores. */
export const SHOWCASE_SPREAD_RULER: boolean = true;
/** The Park Trails line in the showcase. Off until the app version with park trails (2.1) is live in the stores. */
export const SHOWCASE_PARK_TRAILS: boolean = true;
/** The comment likes and replies line in the showcase. Off until the app version with them (2.1) is live in the stores. */
export const SHOWCASE_COMMENT_REPLIES: boolean = true;
/** The Emergency Siren line in the showcase. Off until the app version with the siren (2.1 build 10) is live in the stores. */
export const SHOWCASE_EMERGENCY_SIREN: boolean = true;
/**
 * The No Service section on the homepage (Bluetooth Sharing: riders pass spots, status taps,
 * EMERGENCY and messages phone to phone with no cell service), its hero link and nav link. Off
 * until the app version with Bluetooth Sharing (2.1) is live in the stores. Also adds the 2.1 Pro
 * lines to the Free vs Pro table (Bluetooth Sharing, Group Photos, Custom Dots).
 */
export const SHOWCASE_NO_SERVICE: boolean = true;
/** The Group Photos line in the showcase. Off until the app version with group photos (2.1) is live in the stores. */
export const SHOWCASE_GROUP_PHOTOS: boolean = true;
/** The Crop Every Photo line in the showcase. Off until the app version with the crop screen (3.0) is live in the stores. */
export const SHOWCASE_PHOTO_CROP: boolean = true;
/**
 * The 3.0 redesign lines in the showcase (Home leads with Map Mode, Customize Home, and Make It a
 * Group Ride from a solo Map Mode ride). Off until the app version with them (3.0) is live in the stores.
 */
export const SHOWCASE_REDESIGN_3: boolean = true;
/**
 * The showcase's Leave Any Time line in its 3.1 words (Leave Ride beside You're Going under the
 * ride's name, and under Exit in Ride Mode). Off until the app version with it (3.1) is live in the stores.
 */
export const SHOWCASE_EASY_LEAVE: boolean = true;
/**
 * True once 3.2 is in the stores: the organizer ends the ride for everyone from Ride Mode's Exit
 * sheet (End Ride for Everyone). Until then the showcase doesn't mention it.
 */
export const SHOWCASE_END_RIDE_IN_MODE: boolean = true;
/**
 * Back to Your Ride (Chris after the Hidden Falls ride, 2026-12-06): the Your Ride bar on top of the
 * tab bar. Off until the app version with it is live in the stores.
 */
export const SHOWCASE_BACK_TO_RIDE: boolean = true;
/**
 * Easy private ride invites (Chris after the Hidden Falls ride, 2026-12-06): Invite Riders on the ride
 * page, invite riders you know one by one, and the You're Invited banner. Off until 5.0 is live.
 */
export const SHOWCASE_RIDE_INVITES: boolean = true;
/**
 * The 5.0 redesign (Chris 2026-12-06, "Open the app. Start riding."): Home leads with Join, Ride
 * Solo and Create, and the tabs are Home, Rides, Map Mode, Social and You. Off until 5.0 is live.
 */
export const SHOWCASE_REDESIGN_5: boolean = true;
/**
 * True once 3.3 is in the stores: every rider starts out friends with OnMyLead's founder, whose
 * name carries an OnMyLead Founder tag. Until then the showcase's Friends line doesn't mention it.
 */
export const SHOWCASE_FOUNDER_FRIENDS: boolean = true;
/**
 * The showcase's Create a Ride step in its 3.1 words (one short screen that starts on today, now
 * and where you are; everything else under More Options). Off until the app version with it (3.1)
 * is live in the stores; when it flips, retake the step's screenshot (site/create) too.
 */
export const SHOWCASE_QUICK_CREATE: boolean = true;
/**
 * The showcase's Events card in its 3.1 words (Events and Group Rides: events, public group rides
 * near you and your own, under one switch). Off until the app version with it (3.1) is live in the stores.
 */
export const SHOWCASE_EVENTS_AND_RIDES: boolean = true;
/**
 * The showcase's Places to Ride card in its 4.0 words (its own Home card, a profile for each park
 * with address, phone, hours and rider reviews, Favorite Places, Open in Map Mode). Off until the
 * app version with it (4.0) is live in the stores.
 */
export const SHOWCASE_PLACES_TO_RIDE: boolean = true;
/**
 * The Radio Sharing (Meshtastic) lines in the showcase's No Service section. Off until the app
 * version with it (4.0) is live in the stores (docs/feature-parity.md F140).
 */
export const SHOWCASE_RADIO_SHARING: boolean = false;
/**
 * The showcase's Create a Ride step mentions the route builder's Estimated Time (type an average
 * speed, see about how long the route takes). Off until the app version with it (4.0) is live in
 * the stores.
 */
export const SHOWCASE_ROUTE_ETA: boolean = true;
/**
 * Import Waypoints (Pro): pins from a GPX, KML or KMZ file exported from another map app, into Map
 * Mode or onto a ride. Off until the app version with it (4.0) is live in the stores.
 */
export const SHOWCASE_IMPORT_WAYPOINTS: boolean = true;
/**
 * The 4.0 Free and Pro plan (Chris, 2026-11-19) in the homepage's Free vs Pro table: Free joins,
 * follows and talks to the group with 5 Map Mode hours a month; creating rides and the rest is Pro.
 * Off until 4.0 is live in both stores, flipped in the same go-live pull request that turns on the
 * pro_plan_4 server switch, so the table always matches what riders get (core/pro.ts COMPARISON_4).
 */
export const SHOWCASE_PRO_PLAN_4: boolean = true;
/**
 * Weather on the map: Weather Radar (Pro) over Ride Mode and Map Mode and the free Forecast Where
 * You Are button (NOAA and the National Weather Service). Off until the app version with it (4.0)
 * is live in the stores.
 */
export const SHOWCASE_WEATHER: boolean = true;

/**
 * Activities (Offroad, Motorcycle, Road Trip, Snowmobile, each with its own colours, Ride Mode
 * buttons, rides, events and places). Off until the app version with it (4.0) is live in the
 * stores and the activities flag is switched on.
 */
export const SHOWCASE_ACTIVITIES: boolean = true;

/**
 * Events Found on the Web: public events the daily finder reads for every activity, tagged Found on
 * the Web, plus Paste an Event Link. On since 4.1 went live in both stores (2026-11-30).
 */
export const SHOWCASE_WEB_EVENTS: boolean = true;

/**
 * Remove a Rider (Chris 2026-12-06, after the Hidden Falls ride): the leader and organizers take a
 * rider who went home without leaving off the ride. Off until the build with it is live in both
 * stores; then flip on (help text is in :::release 5.0 blocks).
 */
export const SHOWCASE_REMOVE_RIDER: boolean = true;

/**
 * Pass the Lead in Ride Mode (Chris 2026-12-06): the leader taps a rider's dot on the map or the
 * rider line and taps Make Leader. Off until 5.0 is live in both stores; then flip on (help text
 * is in :::release 5.0 blocks).
 */
export const SHOWCASE_PASS_LEAD: boolean = true;

/**
 * Navigate to a Rider in Group Ride (Chris 2026-12-07): tap a rider's dot, get a way to them along
 * the trails, with an Easier Route and a Faster Route when a trail is rated Hard. Off until 5.0 is
 * live in both stores; then flip on (help is a release 5.0 article).
 */
export const SHOWCASE_NAVIGATE_TO_RIDER: boolean = true;

/**
 * Riding Availability on Home (Chris 2026-12-07): Available to Ride until a time you pick or Always
 * On, seen by friends and riders you know. Off until 5.0 is live in both stores; then flip on (help
 * text is in :::release 5.0 blocks).
 */
export const SHOWCASE_RIDING_STATUS: boolean = true;

/** 5.1: joining a live ride shares your location with it right away (lib/auto-ride-share). Switch on once 5.1 is in both stores. */
export const SHOWCASE_AUTO_RIDE_SHARE: boolean = false;
