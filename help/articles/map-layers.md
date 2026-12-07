---
title: Map Layers and Trails
summary: Switch between satellite and topo, pick which roads, trails and land boundaries show in Map Features, and tap a trail or a piece of land to see who can ride it.
category: routes-maps
order: 50
release: "1.0"
updated: 2026-12-07
sources:
  - app/src/hooks/use-dot-size.ts
  - app/src/components/trail-map-overlay.tsx
  - app/src/components/map-weather.tsx
  - app/src/components/trail-width-row.tsx
  - app/src/core/trail-width.ts
  - app/src/lib/trail-width.ts
  - app/src/components/trail-tiles.tsx
  - app/src/components/mapbox-map.tsx
  - app/src/components/mapbox-map.web.tsx
  - app/src/core/terrain.ts
  - app/src/components/trail-tiles.web.tsx
  - app/src/hooks/use-trail-map.ts
  - app/src/core/map-features.ts
  - app/src/core/trails.ts
  - app/src/core/osm-trails.ts
  - app/src/lib/trail-tiles.ts
  - app/src/lib/trail-tiles.web.ts
  - app/src/lib/trail-lookup.ts
  - app/src/lib/map-signal.ts
  - app/src/lib/web-map.ts
  - app/src/components/rides-map.tsx
  - app/src/components/route-builder-map.tsx
  - app/src/components/route-builder-map.web.tsx
  - app/src/components/rides-map.web.tsx
  - app/src/components/waypoint-map.web.tsx
related: [offline-maps, route-builder, ride-mode, find-a-ride, waypoints-and-planned-stops, park-trails]
keywords: [map features, highways, freeways, paved roads, hiking trails, street legal, width limit, land boundaries, national forest, blm land, national park, state park, property lines, private property, parcels, pad-us, rider trails, user submitted trails, closed, closure, closed trail, seasonal closure, trail names, road names, labels, layers, topo, topographic, satellite, trails, forest service, mvum, blm, openstreetmap, osm, legal trails, vehicle access, ohv, utv, map type, tablet]
screenshots:
  - file: map-5.webp
    shows: app/src/components/trail-tiles.tsx
  - file: map.webp
    shows: app/src/components/trail-tiles.tsx
---

OnMyLead's maps can show public trails and roads over satellite imagery or a topo map. Tap a trail to see its name and which vehicles are allowed on it.

:::until 5.0
![Trail lines and rider dots on the satellite map](/help/img/map.webp)
:::

:::release 5.0
![Public trails in solid amber and rider trails in blue dashes on the satellite map](/help/img/map-5.webp)
:::

:::release 2.0
Satellite, topo and the trails layer are Pro features. See [Free and Pro](/help/free-vs-pro). On a Free account, **Map Style** carries a **Pro** tag and the map shows the standard map.
:::

## Open the Layers

:::until 2.1
The layers button is the round button with a stacked layers icon in the top-right corner of the map. You'll find it on:
:::

:::release 2.1
The round **Map Settings** button (a two-slider icon) is in the top-left corner of the map, level with the compass on the right (the compass shows once the map is turned away from north). While a screen's top bar is showing, both sit just under it so nothing covers them; in [Full Map](/help/full-map) they move up to the top of the screen and stay there. On an iPad or Android tablet, Group Ride puts the button just right of the riders column, and Solo Ride, the route builder and the waypoints map held sideways put it just right of the panel. On onmylead.com the compass is with the zoom buttons instead. You'll find it on:

:::release 3.1
In Full Map on Group Ride and Solo Ride, the round **‹** (Exit) takes the top-left corner and **Map Settings** sits just right of it.

:::release 5.0
From 5.0, Solo Ride on a phone puts **Map Settings** in the top-right corner, under the search box, and Full Map in Solo Ride tucks it away with every other button. Tap **Exit Full Map** to get it back.
:::
:::
:::

- Group Ride's map
- Solo Ride
- A ride's waypoints map
- The route builder
- The area picker for offline maps

:::until 2.1
Tap it to open the **Map Style** panel. Tap it again to close the panel.
:::

:::release 2.1
Tap it to open **Map Settings** (below). Swipe the sheet down, tap the map, or tap **X** to close it.

In Group Ride the leader and the ride's organizers also see **Leader Trackline** in Map Settings, to turn the line behind the leader on or off for everyone. See [Follow the Leader's Trackline](/help/leader-trackline).

:::release 5.0
With the line on, they also pick **Faded** (the part the last rider in line has passed turns faded and dashed) or **Bright** (the whole line stays bright for the ride).
:::
:::

:::release 2.1
## Map Settings

From 2.1 the stacked-layers button is the round **Map Settings** button, with a two-slider icon, and it opens **Map Settings**, one sheet for everything about the map. On a phone it slides up from the bottom; on a tablet held sideways it sits on the right so you can watch the map change. The map stays lightly visible behind it, so each change shows as you make it. Swipe it down, tap the map, or tap **X** to close it. A small blue dot on the button means the map isn't showing the standard set.

- **Map Style**: **Satellite**, **Topo** and **3D Terrain**, each shown as a picture. The one you're using has a blue ring and a check.
:::release 4.0
- **Weather**: **Weather Radar** (Pro) draws rain and snow from NOAA radar over the map, and **Forecast Where You Are** (free) adds a temperature button to Group Ride and Solo Ride. Both start off. See [Weather Radar and Forecast](/help/weather).
:::
- **On the Map**: four big switches, each with a strip of map showing the lines it draws:
  - **Streets and Roads**: highways, paved roads, dirt roads and street-legal-only roads.
  - **Off-Road Trails**: motorized trails and tracks, including width-limited trails.
  - **Hiking Trails**: foot and horse trails.
  - **Land Boundaries**: national forests, BLM land, national and state parks. Turning it on leaves **Property Lines** off; turn that on under **Every Map Feature**.

  A switch is on while any of its lines shows. Tapping it turns them all off, or all on.
- **Every Map Feature**: tap **Fine-Tune** to open the full list below, one row per kind of line or land.
- **Leader Trackline**: for the leader and organizers in Group Ride.
:::until 3.0
- **Your Dot** (Ride Mode and Map Mode): **Dot Style** picks how your own dot looks: **Red, White and Blue** (a glossy navy dome with a white arrow inside a red band and a white rim, the default; a white star when your phone can't tell which way you're facing), **Safety Orange** (an orange 3D dome with a white arrow and a silver rim), **Hi-Viz Dome** (lime with a black arrow), **Reflective Ring**, **Floating Arrowhead** or **Classic** (the cyan dot). **Dot Size** sets how big it is: **Small**, **Medium** or **Large**. Both are also on the **You** tab. Picking a style or size other than Red, White and Blue at Medium is part of OnMyLead Pro; on Free the picker shows the **Pro** tag and your dot stays the default.
:::
:::release 3.0
- **Your Dot** (Group Ride and Solo Ride): **Dot Style** picks how your own dot looks: **Red, White and Blue** (a glossy navy dome with a white arrow inside a red band and a white rim, the default; a white star when your phone can't tell which way you're facing), **Safety Orange** (an orange 3D dome with a white arrow and a silver rim), **Hi-Viz Dome** (lime with a black arrow), **Reflective Ring**, **Floating Arrowhead** or **Classic** (the cyan dot). **Dot Size** sets how big it is: **Small**, **Medium** or **Large**. Both are also on **You** (your picture at the top of Home). Picking a style or size other than Red, White and Blue at Medium is part of OnMyLead Pro; on Free the picker shows the **Pro** tag and your dot stays the default.
:::
- **Following** (Group Ride and Solo Ride): **Follow Me** keeps your dot on screen; **Zoom Out at the Edge** zooms out one step the first time your dot nears an edge, then the next time the map centers on you and moves with you; **Zoom In at Intersections** (on the Mapbox map) closes in on a junction so you can see which way to go. See [Follow Me](/help/follow-me).
:::release 5.0
- From 5.0 **Following** also has **Keep Me Centered** (on unless you turn it off): your dot stays in the middle of the map as you ride, even when you zoom. **Zoom Out at the Edge** only applies with it off.
:::
- **Map Buttons** (Group Ride and Solo Ride): **Tilt Meter** (iPhone, iPad and Android) and **Music Button** (where music controls are available).
- **Download This Ride's Map** (Group Ride), **Offline Maps**, and who the map data comes from.

:::until 3.0
The Your Dot, Following and Map Buttons settings are the same ones as on the **You** tab, so a change shows everywhere.
:::
:::release 3.0
The Your Dot, Following and Map Buttons settings are the same ones as on **You** (your picture at the top of Home), so a change shows everywhere.
:::

The round **3D** button from earlier 2.1 test builds is gone: pick **3D Terrain** under **Map Style** instead.

From 2.1 your own dot is a safety-orange 3D dome, half again as big as before at **Medium**, so it's easy to spot on a mount. Other riders' dots keep their colors (the leader blue, the tail gunner violet), so yours stands out.
:::

Your choices are remembered on your phone and used on every map in the app.

:::release 3.1
## On CarPlay

The map on your car's CarPlay screen draws the same Map Features, and **Layers** at the top right of the car map turns the main ones on and off. What you pick there is saved for every map, here too. Rider Trails and Park Trails show only on your phone. See [CarPlay](/help/carplay).
:::

:::release 2.1
## One Map Everywhere

From 2.1 every map in the app, on iPhone, iPad, Android and onmylead.com, is drawn by Mapbox, so a map looks and works the same wherever you open it: the same satellite photos, the same topo, the same trail lines and names, and the same pinch, turn and tap. The website's Group Ride now has the same live map as the apps.

On a Free account the map is Mapbox's outdoors map, with roads, trails, contour lines and shaded hills. Satellite, Topo and 3D Terrain are Pro.
:::

## Satellite or Topo

At the top of the panel, pick:

:::release 2.0
Each style has a small picture of how it looks; the one you're using has a blue outline.
:::

- **Satellite**: aerial imagery with road and place labels. This is the default.
- **Topo**: the USGS topographic map, with contour lines.

:::release 2.1
- **3D Terrain**: satellite on the real shape of the land, with contour lines and peak heights. It shows in Group Ride and Solo Ride; the other maps show plain satellite while it's picked. See [3D Terrain](/help/3d-terrain).
:::

:::release 2.1
## Map Features

:::release 4.0
In Motorcycle, Road Trip and Snowmobile, your activity's own features are at the top of Map Features: Snow on the Ground, Sled Trails, Avalanche Danger, Snow Depth Stations and Falling Snow for Snowmobile, Twisty Roads for Motorcycle, and Scenic Byways and Campgrounds for Road Trip. See [Switch Activities](/help/activities#your-activitys-map). Offroad's Map Features are unchanged, and none of these show on CarPlay.
:::

**Map Features** lists every kind of line and land the map can show, in three groups: **Roads**, **Trails** and **Land**. Each row has a small picture of exactly how it looks on the map, its name and a line about what it is. Tap a row to turn it on or off; a blue check means it's showing. **Show All** and **Hide All** next to a group's name turn the whole group on or off.

### Roads

:::until 5.0
- **Highways and Freeways**: interstates, freeways and major highways, a heavy solid blue line. They show from far out.
- **Paved Public Roads**: state, county and town roads, a lighter blue line, with route numbers or names when zoomed in.
- **Dirt Roads**: Forest Service, BLM and county dirt roads, a solid white line.
:::
:::release 5.0
- **Highways and Freeways**: interstates, freeways and major highways, a solid white line, a little heavier than other roads. They show from far out.
- **Paved Public Roads**: state, county and town roads, a thin pale grey line, with route numbers or names when zoomed in.
- **Dirt Roads**: Forest Service, BLM and county dirt roads, a thin pale sand line.

Roads are thin and pale so the trails stand out.
:::
- **Street-Legal Only**: Forest Service roads open only to plated, highway-legal vehicles, a solid lavender line. Take an unplated UTV or dirt bike somewhere else.

### Trails

:::until 5.0
- **Off-Road Trails**: motorized trails and dirt tracks, bold amber dashes, with names.
:::
:::release 5.0
- **Off-Road Trails**: motorized trails and dirt tracks, a bold solid amber line with a dark edge, with names along the line.
:::
- **Width-Limited Trails**: Forest Service trails open only to vehicles 50 inches wide or less, or only to dirt bikes, shorter orange dashes.
- **Hiking Trails**: foot and horse trails with no motor vehicles, a thinner pink dash-dot line with a light outline, so it never looks like a trail you can drive. They come from Forest Service trails closed to motor vehicles, BLM non-motorized trails and OpenStreetMap paths.
- **Closures**: red dashes. See [Closed Trails and Roads](#closed-trails-and-roads).
:::until 5.0
- **Rider Trails**: mint dots. See [Rider Trails](#rider-trails).
:::
:::release 5.0
- **Rider Trails**: blue dashes with a white edge. See [Rider Trails](#rider-trails).
:::
- **Park Trails**: the trails of offroad parks in the park's own level colors (green, blue, white, red). Free for everyone. See [Park Trails](#park-trails).

Roads, trails and closures are all on unless you turn them off. Highways, paved roads and hiking paths from OpenStreetMap are drawn on Mapbox maps (every map from 2.1); on the rare map that falls back to Apple, Google or the website's basic map, the base map shows roads in its own colors.

### Land

Land is off until you turn it on, since it tints the whole map:

- **National Forests**: Forest Service land and grasslands, tinted green with a green edge.
- **BLM Land**: Bureau of Land Management land, tinted gold.
- **National Parks**: national parks, monuments and recreation areas, tinted purple.
- **State Parks**: state parks and state recreation areas, tinted teal.
- **Property Lines**: private parcel lines in coral, in Texas for now. They show when you're zoomed in to a few blocks across. No owner names are shown.

Land shows once the map is about one county across (about 60 miles on a phone screen), fading in as you zoom, with each area's name when you're zoomed in closer. Further out it stays hidden, so whole states aren't covered in color. If you turned land on and see **Zoom In to See Land Boundaries**, zoom in a little. iPad and Android tablets show it at the same zoom as a phone, over their bigger map. Tap the map with land on to see a card with whose land it is: the area's name, who manages it, whether it's open to the public and its size. In Texas, with **Property Lines** on, tapping private land shows **Property Parcel**, its county and acres. If you tap a trail, its card comes first.

Land boundaries come from public records (USGS PAD-US and the Texas Geographic Information Office) and can be out of date. Posted signs and fences always win. Land doesn't download with an offline map yet; it shows when you have signal.

Your Map Features choices are saved and follow you to your other devices.
:::

:::until 2.1
## Public Trails and Roads

Turn **Public Trails and Roads** on to draw trail and road lines on the map. It's on unless you turn it off.
:::

:::until 1.0.1
- **Trail**: a dashed sand-colored line.
- **Road**: a solid pale line.
:::

:::release 1.0.1
:::until 5.0
- **Trail**: a bold dashed amber line.
- **Road**: a solid white line.
:::
:::release 5.0
- **Trail**: a bold solid amber line.
- **Road**: a thin pale sand line.
:::
- **Closed**: red dashes on a dark outline. See [Closed Trails and Roads](#closed-trails-and-roads).

Every line has a dark outline, so it stands out on forest, desert and snow.

### Trail and Road Names

Zoomed in, the map shows names:

- OpenStreetMap trails get a name tag in the middle of the trail, like **Hell's Revenge 4x4 Trail**. A tag with a red border and **Closed** marks a trail mapped as closed or private. Each name follows its line's switch: Off-Road Trails names show with **Off-Road Trails**, hiking path names with **Hiking Trails**.
- Forest Service roads and trails show their name and number along the line, like **Jenny Lind 414.1**.
- Road names come from the satellite map's own labels, and the topo map has its own road names.
:::

The lines come from:

- **USDA Forest Service**: the Motor Vehicle Use Map roads and trails.
- **Bureau of Land Management**: BLM routes.

:::release 2.1
:::until 5.0
BLM moved its route map to a new address in 2026, which kept BLM lines from showing for a while. From 2.1 they show again: motorized roads in white, motorized trails as amber dashes, and trails closed to motor vehicles as pink hiking trails.
:::
:::release 5.0
BLM moved its route map to a new address in 2026, which kept BLM lines from showing for a while. From 2.1 they show again: motorized roads as pale sand lines, motorized trails as solid amber lines, and trails closed to motor vehicles as pink hiking trails.
:::

Trail lines also show up faster when you zoom in. The Forest Service and BLM draw their lines on request, so the map now asks them for far fewer, bigger pieces at a time, and close in, Mapbox draws OpenStreetMap tracks and their names itself as you pinch, instead of waiting for the map to finish loading.
:::
- **OpenStreetMap**: tracks mapped by riders, including off-road parks, state land and county roads.

:::until 1.0.2
Trail lines show once you zoom in. If you see **Zoom In to See Trails**, zoom in a little. If you see **Zoom In for Park and Local Trails**, the Forest Service and BLM lines are showing, and the OpenStreetMap tracks appear when you zoom in closer.
:::

:::release 1.0.2
Trail lines show from pretty far out. Forest Service and BLM lines appear when the map is about 60 miles across a phone screen, and OpenStreetMap tracks when it's about 15 miles across. iPad and Android tablets show them at the same zoom as a phone, over their bigger map.

- If you see **Zoom In to See Trails**, zoom in a little.
- If you see **Zoom In for Park and Local Trails**, the Forest Service and BLM lines are showing, and the OpenStreetMap tracks appear when you zoom in a bit more.
- Zoomed far out, the map draws the longest trails first and fills in short spurs as you zoom in.
- Lines already on screen stay put while you pan and zoom.
:::

:::release 1.0.3
## Rider Trails

:::until 5.0
Trails other riders mapped and shared in [Navigate](/help/navigation-mode) are drawn as **mint dotted lines**, so you can tell them apart from agency and OpenStreetMap trails. They show once you zoom in to about a county's width, when you're signed in. Tap one to see its card: it says **User Submitted Trail**, who mapped it, its difficulty, its **Quality** and **Line Accuracy** stars, and has **Rate Trail**, **Navigate** and **Details**.
:::
:::release 5.0
Trails other riders mapped and shared in [Navigate](/help/navigation-mode) are drawn as **blue dashed lines with a white edge**, so you can tell them apart from agency and OpenStreetMap trails, which are solid amber. They show once you zoom in to about a county's width, when you're signed in. Tap one to see its card: it says **User Submitted Trail**, who mapped it, its difficulty, its **Quality** and **Line Accuracy** stars, and has **Rate Trail**, **Navigate** and **Details**.
:::

:::until 3.0
Turn **Rider Trails** off in the panel (in **Map Features** from 2.1) to hide them. The same choice is on the **You** tab as **Rider Trails on Maps**. They're on unless you turn them off.
:::
:::release 3.0
Turn **Rider Trails** off in the panel (in **Map Features** from 2.1) to hide them. The same choice is on **You** (your picture at the top of Home) as **Rider Trails on Maps**. They're on unless you turn them off.
:::
:::

:::release 2.1
## Park Trails

The trails of offroad parks (Hidden Falls Adventure Park, Katemcy Rocks, Hollister Hills and about fifty more) draw on every map as **solid lines with a dark edge**, colored by the park's own level where it rates its trails, with the park's name from far out. The **Park Trails** row in the **Trails** group of Map Features turns them off; it's free for everyone. See [Offroad Park Trails](/help/park-trails).
:::

The map on the **Find a Ride** tab shows trail lines too when you zoom in, following the choice you made here.

## See Who Can Ride a Trail

1. Make sure **Public Trails and Roads** is on (from 2.1, the trail and road rows in **Map Features**) and you're zoomed in.
2. Tap a trail or road line. In the route builder, press and hold instead, since a tap adds a route point.
3. A card shows the trail's name, where it is, whether it's a trail, road or track, the segment's miles and surface when known.

Under **Open To**, the card lists the vehicles the agency allows. If access changes by season, it says **Open To, by Season** with the open dates. If the agency data doesn't say, the card tells you.

:::release 1.0.1
If the trail or road is closed today, a red box at the top of the card says so, for example **Closed for the Season** with the date it opens again, **Closed to Motor Vehicles** or **No Public Access**. On a seasonal trail, a vehicle whose season is over shows **Closed Now** next to its dates.
:::

For an OpenStreetMap track, the card says it was mapped by riders on OpenStreetMap, and that parks and private land need permission or a pass.

:::release 2.0
## Trail Width Limits

Some trails only fit narrow machines. When the card knows a trail's width limit, it shows it under the trail's name, for example **50" Width Limit**:

- **Forest Service trails** open only to ATVs and side-by-sides 50 inches or less show **50" Width Limit**, from the Forest Service's own vehicle rules.
- **Any public trail** (Forest Service, BLM or OpenStreetMap) can show a width other riders added. The card shows the middle of everyone's entries, so one wrong number doesn't change it, and says how many riders added one.

If you added widths to your machines in the [Garage](/help/garage), the card also says whether they fit, for example **Your RZR Is Too Wide (64")** in red or **Your Grizzly Fits (48")** in green.

### Add a Width Limit

Found a gate, a posted limit or a narrow gap? Add it so other riders know before they go.

1. Tap the trail line to open its card. You need to be signed in and have signal.
2. Tap **Add Width Limit**.
3. Type the narrowest width in inches (30 to 120) and tap **Save Width**.

Your width counts once per trail. To change it, tap **Change Your Width** on the same trail. To take it back, tap **Change Your Width**, then **Remove My Width**. OnMyLead can remove a width that's far off from what other riders found.

Trails other riders mapped show the width their mapper entered. See [Solo Ride](/help/navigation-mode).
:::

:::warning
Map data can be out of date. Always check posted signs and closures before you ride.
:::

:::release 1.0.1
## Closed Trails and Roads

Closed trails and roads are drawn as red dashes on a dark outline, and the panel's legend shows **Trail**, **Road** and **Closed**. A line is marked closed when:

- **Forest Service**: the road is listed as closed to motor vehicles (red, labeled **CLOSED** along the line), or a seasonal road or trail is outside its open dates for every vehicle today (red, over the trail's normal line).
- **BLM**: the route's travel plan closes it to off-highway vehicles.
- **OpenStreetMap**: the track is mapped as closed or private.

Seasonal closures show once you zoom in to about a county's width, and need a signal to load. The other closures are part of the trail lines, so they're saved with a downloaded map.

:::warning
Closures come from the agencies' published travel plans and seasons and from OpenStreetMap. They are not live gate reports: a trail can also be closed for fire, snow, repairs or a local order that isn't in this data, and coverage outside Forest Service and BLM land depends on what riders have mapped. Always check posted signs and local orders before you ride.
:::
:::

## Download a Ride's Map

On a ride with a route, the panel has **Download This Ride's Map**. One tap saves satellite, topo and trails around the route for riding with no signal. This is a Pro feature. See [Free and Pro](/help/free-vs-pro) and [Offline Maps](/help/offline-maps).

The **Offline Maps** link at the bottom of the panel opens all your downloaded maps.

## With No Signal

When your phone loses signal, a **No Signal** tag with **Downloaded Map** appears under the layers button. The map then shows only what's saved on your phone, and the satellite view switches to downloaded USGS aerial photos. See [Offline Maps](/help/offline-maps).

## On the Website

The website's route builder and waypoints map have the same layers button and map panel: **Satellite** or **Topo**, **Public Trails and Roads** (from 2.1, every **Map Features** row, including land), the trail and road names, and closed trails in red. The satellite map shows road names too. Zoomed in, the **Find a Ride** map shows the trail lines and names as well.

On the website, click a trail line to see its card when you're not adding points: on a route imported from a GPX file, for example. On the waypoints map a click adds a waypoint, so read the names on the map there. Downloading maps for no signal is only in the app.

## Map Data and Credits

- Trails and roads: USDA Forest Service MVUM and Forest Service roads, Bureau of Land Management, and map data © OpenStreetMap contributors, © OpenMapTiles, served by OpenFreeMap.
- Topo: USGS The National Map.
- Land (from 2.1): USGS PAD-US for national forests, BLM land and parks, and the Texas Geographic Information Office (StratMap land parcels) for Texas property lines.
- Hiking trails (from 2.1): USDA Forest Service trails.
- Satellite with no signal: USGS The National Map: Orthoimagery.

The credits for what's showing are listed at the bottom of the layers panel. Loading map squares only sends the area being looked at, never anything about you.
