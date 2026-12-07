---
title: Draw a Route
summary: Tap the map to lay down your ride's route. It snaps to trails for you, and every rider sees it in Group Ride.
category: routes-maps
order: 10
release: "1.0"
updated: 2026-12-07
sources:
  - app/src/app/ride/[id]/route.tsx
  - app/src/app/r/[code].tsx
  - app/src/app/ride/new.tsx
  - app/src/components/route-builder-map.tsx
  - app/src/components/route-builder-mapbox-map.tsx
  - app/src/components/route-builder-map.web.tsx
  - app/src/components/map-search.tsx
  - app/src/components/trail-map-overlay.tsx
  - app/src/hooks/use-route-draft.ts
  - app/src/hooks/use-remembered-toggle.ts
  - app/src/hooks/use-remembered-text.ts
  - app/src/core/route-eta.ts
  - app/src/core/route.ts
  - app/src/core/route-legs.ts
  - app/src/core/trail-router.ts
  - app/src/core/leg-router.ts
  - app/src/core/osm-trails.ts
  - app/src/core/pro.ts
  - app/src/lib/api.ts
  - app/src/lib/trail-tiles.ts
  - app/src/lib/trail-tiles.web.ts
related: [navigation-mode, import-gpx, waypoints-and-planned-stops, map-layers, create-a-ride, ride-mode, place-search]
keywords: [eta, estimated time, average speed, how long, route builder, draw route, map a route, trail snapping, follow trails, straight line, undo, route miles, mapped ride, edit route]
---

A route is the line your group will follow. Once it's saved, every rider on the ride sees it on the ride page and in Group Ride, with everyone placed along it. You draw it by tapping points on a satellite map, and OnMyLead follows the trails between your taps for you.

:::until 2.0
Drawing a route is free.
:::

:::release 2.0
Drawing a route is a Pro feature. See [Free and Pro](/help/free-vs-pro). On a Free account, **Mapped** on Create a Ride and **Build the Route** carry a **Pro** tag. Freeride rides, and following the leader's route on a ride, stay free.
:::

Bringing one in from a GPX file is covered in [Import a GPX Route](/help/import-gpx).

:::release 1.0.3
To ride one of your own trails from [Navigate](/help/navigation-mode), tap **Use One of My Trails** in the route builder and pick it. The trail is used as the route just as you recorded or drew it. This is a Pro feature, like GPX import. Clear it to draw your own.

:::release 2.0
On the Free plan, the buttons that need Pro carry a small gold **Pro** tag, so you know before you tap. Tapping one shows what Pro includes. During your Pro Trial and on Pro there are no tags.
:::
:::

## Who Can Draw the Route

The ride's organizer and any co-organizers can build or change the route, until the ride has ended or been cancelled. Everyone else on the ride sees the finished route but can't change it. See [Organizer Controls](/help/organizer-controls).

## Open the Route Builder

When you create a ride and pick **Mapped** under **The Route**, the route builder opens as soon as the ride is created.

:::release 3.1
From 3.1, **The Route** on Create a Ride starts on **Freeride**, and after your first ride on what you picked last time.
:::

To open it later:

1. Open the ride and tap the **Map** tab.
2. Tap **Build the Route**. If the ride already has a route, tap **Edit Route**. For a Freeride, tap **Map a Route Anyway**.

:::note
A Freeride that gets a saved route becomes a mapped ride.
:::

## Draw Your Route

The map opens at the ride's meeting point.

1. Tap the map where the ride starts. That's point 1, shown in green. To get there fast, tap **Search** at the top and type a trailhead, park or town.
2. Tap further along the trail. The route follows the trail between your two taps.
3. Keep tapping along the way. Each new point is numbered, and the last one is shown in white.
4. Watch the miles add up at the top of the panel at the bottom of the screen.
5. Tap **Save Route** when you're done.

After you save, you're taken back to the ride. Only riders on this ride can see the route.

### Follow Trails or Straight Line

Two choices in the panel decide how the next points are joined:

- **Follow Trails**: each tap lands on the nearest trail or road, and the line between taps runs along it. While it works this out you'll see a dashed straight line and **Finding the trail…**.
- **Straight Line**: draws straight from point to point. Use it for open ground, a wash or a park nobody has mapped.

You can switch between them as you go. Points you already placed keep the way they were drawn. The app remembers your choice for next time.

If no mapped trail joins two points, that part is drawn as a straight line and the app tells you so. Add a point on the trail, or zoom in and try again.

:::until 4.0.2
Points very far apart are also joined with a straight line, so tap more often on long stretches.
:::

:::release 4.0.2
Points far apart still follow the roads and trails between them, even from one town to the next. A long stretch can take a few seconds to work out, and you'll see **Finding the trail…** meanwhile.

The line follows the roads your activity uses (see [Activities](/help/activities)):

- **Motorcycle** and **Road Trip**: paved roads and highways, staying on the road you tapped. Dirt and gravel are used only where no paved road goes.
- **Offroad** and **Snowmobile**: dirt roads and trails first. Highways are used only where nothing else goes.

A ride's route follows the ride's activity, whichever activity you're in when you draw it.
:::

:::tip
Trails come from OpenStreetMap, so snapping works best where riders have mapped the trails. Zooming in before you tap helps each point land on the trail you meant.
:::

### Fix Mistakes

- **Undo** takes back the last point.
- Drag any numbered point to move it. If the line next to it was following a trail, it snaps again.
- **Clear** removes every point. Nothing is saved until you tap **Save Route**.

To see more of the map, swipe the panel down or tap its handle. It folds down to the miles and an **Undo** button.

:::release 2.0
For the whole screen, tap **Full Map** on the panel's grab bar. The top bar, layers button and panel tuck away, and a slim bar keeps the miles and **Undo**. Keep tapping the map to add points, and tap **Controls** (or swipe the bar up) to bring everything back. See [Full Map](/help/full-map).
:::

:::release 4.0
## Estimate Your Time

Under the tools, type the average speed you expect to ride in **Average Speed** (in mph). **Estimated Time** shows about how long the route takes at that speed, and it updates as you add, move or undo points. It works for imported GPX routes and your own trails too.

The estimate is moving time only, a rough guess for planning. It doesn't know about terrain, weather, stops, regroups or fuel, so plan extra time. Nothing is saved with the route; the app remembers your speed for next time, on all your devices.

On a phone the panel moves up while you type the speed, as far as it can without covering the ride's name or the map settings button at the top. The panel needs to be open: when it's folded or in Full Map, only the miles show.
:::

## Search for a Place

To jump the map to a trailhead, park, forest or town before you draw:

1. Tap **Search** at the top of the screen.
2. Type a name, an address or coordinates.
3. Tap a result. The map moves there and marks it.

Searching only moves the map. Nothing is added to your route. See [Search for a Place](/help/place-search).

## Check Who Can Ride a Trail

While drawing, a tap adds a point, so press and hold a trail line instead to see its name and which vehicles it's open to. You can also turn trail lines on or off and switch to a topo map with the layers button. See [Map Layers and Trails](/help/map-layers).

## Change or Remove a Route

1. Open the ride, tap the **Map** tab, and tap **Edit Route**.
2. Move, add or undo points, then tap **Save Route**.

To take the route off the ride, tap **Clear**, confirm, then tap **Remove Route**.

When you save a route, the ride's listed miles update to match it.

## On the Website

You can build the route at onmylead.com too, using the same steps:

- Click the map instead of tapping, and drag a point to move it.
- Press Ctrl+Z (Cmd+Z on a Mac) to undo the last point.
- Trail lines and their names appear once you zoom in to about a county's width, and **Follow Trails** snaps to them the same way.
- On a wide screen, the tools panel sits beside the map.

On a tablet held sideways, the tools panel sits beside the map; swipe it up or tap **Hide** to fold it. Held upright, it floats in the bottom corner of the map.

:::release 2.1
The route builder's map is drawn by Mapbox on every device from 2.1, so it looks the same on the phone and the website. Tapping, dragging a numbered point and the trail lines work as described here. It stays flat: with **3D Terrain** picked, the builder shows plain satellite.
:::

The website's map has the same layers button: switch to **Topo**, turn trail lines on or off, and see trail names and closed trails in red. A click adds a point while you draw, so to see a trail's card, click its line on a route you aren't editing (an imported GPX route). See [Map Layers and Trails](/help/map-layers). A route you save on the website is in the app as soon as you save it.

## No Signal

Once you've opened a ride with a route, the route is saved on your phone, so it's still there without signal. With no signal, **Follow Trails** can only use trail data already saved on your phone, so in other places it draws straight lines. Saving a route needs a connection.

## Map Data

Trail lines and snapping use map data © OpenStreetMap contributors, © OpenMapTiles, served by OpenFreeMap. Snapping is worked out on your phone or in your browser. Your taps aren't sent to a routing service.
