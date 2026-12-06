# Foundations

The values below describe the code as of December 2026. The code is the source of truth: read
`app/src/constants/theme.ts`, `app/src/core/appearance.ts` and `app/src/components/ui.tsx` before
relying on a number here, and update this file in the same PR when a token changes.

## Colour

- All colour comes from `Colors`, `Glass`, `GlassSurface`, `TileSurface` and `RideColors`
  (`app/src/constants/theme.ts`). Write module styles with `themedStyles(() => ({...}))`, never a
  bare `StyleSheet.create` with theme colours, and never copy a theme colour into a module-level
  constant. Literal colours only for things that look the same in every theme (white on logo red,
  `MapLabelText` name tags on the map, the share card).
- Night Navy dark (default): background `#0A1019`, card `#131C29`, selected `#1B2636`, border
  `#2C3B53`, text `#F5F7FA`, secondary text `#9AA6B6`. Light and the Carbon, Desert and Forest
  themes are in `SKINS` in `core/appearance.ts`; every screen must work in all of them.
- Brand: logo red `#E5262E` (light `#D61F27`) for the one primary action, active/live state, the
  lead line and emergencies; logo blue `#3B86F7` for links, sharing and the leader; Map Mode blue
  `#2F74EA` (`MAP_BLUE`) for Map Mode's key and banner. The Activity (Offroad, Motorcycle, Road
  Trip, Snowmobile) can repaint the accent: read it from `Colors.accent`, don't hard-code red.
- Red is scarce: one red primary per screen. Emergency red must never be confused with a normal
  action.
- Rider status and roles: `RideColors` (green/yellow/red/unknown, leader blue, sweep purple, rider
  grey). Color Blind Mode swaps to Okabe-Ito (`RIDE_INK_CB`) and adds a symbol; colour is never the
  only signal. New status colours go in both sets and pass `core/__tests__/appearance.test.ts`.
- No teal. No new accent colours without Chris.

## Type

- Barlow for body, Barlow Condensed for titles, buttons, tabs and numbers. One family per weight;
  `ThemedText` maps `fontWeight` to the family, and raw `<Text>` uses `font(weight, 'display' |
  'body')`.
- `ThemedText` types: `title` 36/38, `subtitle` 28/31, `heading` 24/27 (display); `default`
  16/23, `small` 14/20, `smallBold`, `link` 15/22 (body). Use these before inventing a size.
- Minimums: body 16, secondary 14, nothing a rider must read below 13. On map screens, numbers a
  moving rider reads (speed, distance, ETA, heading) are display weight 700+ and at least 20.
- Title Case for titles, buttons, tabs, menu rows, section heads and links. Sentence case only for
  body sentences and help text.
- Respect the phone's text size: don't set `allowFontScaling={false}` except on tiny fixed badges
  (Pro tag, Founder tag). Layouts must survive the largest standard size without clipping the
  primary action.

## Spacing and Shape

- Spacing scale `Spacing`: 2, 4, 8, 16, 24, 32, 64. Row gap < group gap < section gap; don't use
  the same value at every level.
- Radius `Radius`: `pill` 999 (chips), `control` 14 (buttons, inputs), `card` 20 (cards, grouped
  lists). Nested shapes get a smaller radius than their parent.
- Tiles use `TileSurface` (card colour, 1.5px visible edge, soft shadow): Chris asked for the edge;
  keep it. Map controls use `GlassSurface`.
- Readable widths: forms and text cap at 640 (`READABLE_WIDTH`, `Screen width="readable"`).

## Touch and Outdoor Use

- Touch targets: at least 48 on every screen (meets iOS 44pt and Android 48dp); at least 56 for
  anything used while moving (Ride Mode, Map Mode, the tab bar); emergency controls bigger still.
  Expand hit areas with `hitSlop` when the visual is smaller.
- At least 8 between adjacent targets; destructive actions never sit next to frequent ones.
- Text contrast at least 4.5:1, large text and meaningful icons at least 3:1; aim for 7:1 for
  anything read on a map or in sun.
- Prefer thick strokes (Icon `strokeWidth` 2 to 2.4), solid fills and high contrast over thin,
  pale, translucent detail. Glass panels must stay legible over satellite imagery.
- Primary actions in the thumb zone (lower half on phones). Nothing critical in the top corners
  of a phone except system-standard back.
- Actions that matter while riding are a single tap with clear feedback (haptic on iOS, visible
  state change everywhere). Emergency uses press-and-hold (`HoldButton`) so it can't fire by
  accident.

## Icons

- One icon set: the stroke icons in `app/src/components/icon.tsx` (`<Icon name=... />`). Add new
  glyphs there in the same style (24 grid, round joins, 2px stroke). No emoji as icons, no mixed
  icon libraries, no filled and outline icons at the same level.
- Icon-only buttons need an `accessibilityLabel`; most icons in OnMyLead sit beside a text label.

## Motion and Feedback

- Motion explains a change (a sheet opening, a rider joining, a panel folding). No decorative
  entrance animations on routine screens.
- Honour Reduce Motion (`AccessibilityInfo.isReduceMotionEnabled`) for anything beyond a short
  fade; today only the activity splash does, so new motion must.
- Haptics: `expo-haptics`, iOS only today (`Platform.OS === 'ios'` guard), light selection on tabs,
  impact on primary actions.
- Every pop-up sheet swipes down to close (`SwipeSheet`); Android back closes the top sheet first.

## Components To Reuse

| Need | Use |
|---|---|
| Screen scaffold, readable width | `Screen` in `components/ui.tsx` |
| Buttons (primary, secondary, Pro) | `Button` in `components/ui.tsx` |
| Inputs | `Field`, `PasswordField`, `Choice`, `Segmented`, `MultiChoice` |
| Cards, section titles, tags | `Card`, `Section`, `Tag` (`ui.tsx`); Home uses `components/home/parts.tsx` |
| Settings-style lists | `MenuGroup`, `MenuRow` in `components/menu.tsx` |
| Sheets | `SwipeSheet`, `SheetRoot`, `SheetScroll`, `SheetModal` |
| Tablet layouts | `useLayout()`, `TwoPane`, `usePanelFold()`, `mapPanelWidth()` |
| Pro badge and gates | `ProTag`, `ProChip` (`pro-tag.tsx`), `ProLock`, `ProShield`, `ProGateHost` (`pro-gate.tsx`), `ProFeatureGate`, `ProFeaturePage` |
| Swipe actions on rows | `SwipeRow` |
| Press-and-hold (Emergency) | `HoldButton` |
| Back to a live ride | `YourRideStrip`, `YourRideTile` (`your-ride-bar.tsx`) |
| Tabs and rail | `components/tab-bar.tsx` (`TABS`, `MapKey`, Your Ride bar) |
| Map chrome | `Glass`, `GlassSurface`, `components/rides-map-chrome.tsx`, `full-map.tsx` |

A pattern used on two or more screens becomes a shared component; a one-off stays local with a
comment saying why.
