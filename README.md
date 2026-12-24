# Powder Day

A cozy ski-area builder you play in the browser. Lay out lifts and trails, watch skiers find their way down, and grow a small hill into a resort.

| Version | Play | What it is |
| --- | --- | --- |
| V1 | https://ben23anderson.github.io/powder-day/v1/ | The finished 2D game. The main link opens this one. |
| V2 | https://ben23anderson.github.io/powder-day/v2/ | The 3D game: shape a mountain, drop your first lodge and build a resort. |
| V3 | https://ben23anderson.github.io/powder-day/v3/ | The new 3D game: endless multi-peak mountains, lifts you put together yourself, and a village that keeps busy. |

## What's in V1

- Lifts (carpets to trams, gondolas with pivot mid-stations), trails rated by steepness, catwalks and double blacks
- Skiers with levels, moods and stories, who try harder runs and sometimes bail
- Weather, changing snow, grooming, night skiing and avalanche control
- Base and peak areas you lay out up close, parking, hotels and walkways
- Terrain parks built feature by feature, and events with stands and event-only lifts
- Points, permits, reputation, a five-day star rating, tiered milestones, scenarios and a daily mountain

## Run it locally

V1: open `v1/index.html` in a browser.

V2 uses JavaScript modules, so it needs a small web server: run `python3 -m http.server` in this folder and open http://localhost:8000/v2/. V3 works the same way at `/v3/`. No version has a build step.

V1 saves live in your browser's local storage. Use **Export** in the Resorts menu to move a resort between browsers.

## V1 layout

All paths are inside `v1/`.

| File | What it does |
| --- | --- |
| `index.html`, `style.css` | The page and its look |
| `js/core.js` | Shared state, constants and helpers |
| `js/terrain.js` | Mountain generation |
| `js/network.js` | Lifts, trails and the skier route graph |
| `js/sim.js` | Skiers and the day |
| `js/weather.js`, `js/snow.js` | Weather, night and snow conditions |
| `js/economy.js`, `js/demand.js` | Points, reputation, land and what skiers want |
| `js/goals.js` | Milestones, stars, scenarios |
| `js/areas.js`, `js/base.js` | Area close-ups, parking and paths |
| `js/park.js` | Terrain park features |
| `js/render.js`, `js/views.js`, `js/ui.js` | Drawing, map views and the interface |

## V2

The story: you inherit a one-chair hill and grow it into a place people fly to. What pulls you forward is the living mountain, with every skier riding a real chair and skiing a real run.

Start on Granite Ridge or shape a new mountain from a seed. Later on you can buy the land next door and open a second peak. Each resort has its own save slot, and the menu can copy, export and import them. The game saves in your browser every game hour, at closing, and when you leave the page.

| File in `v2/` | What it does |
| --- | --- |
| `js/terrain.js` | The height map: noise, rain erosion, and the grading for pads and trails |
| `js/camera.js` | Moving the view by touch, mouse and keys |
| `js/scene.js` | Renderer, sky, light, snow surface and forest |
| `js/buildings.js`, `js/shells.js` | Building models by type, level and style |
| `js/coaster.js`, `js/fences.js` | The mountain coaster's track and rides, and fences |
| `js/upkeep.js` | Wear on lifts and buildings, workshops and overhauls |
| `js/models.js` | Lifts, event stands, skiers, cars and snowcats |
| `js/data.js` | Lift and building types, stages, and the three starting resorts |
| `js/menu.js`, `js/saves.js` | The main menu, new resorts, and save slots |
| `js/site.js`, `js/roads.js` | Where the village stands, and the roads to it |
| `js/resort.js` | What is built, and how lifts and trails connect |
| `js/edit.js` | Dragging, reshaping, prices, undo and the tree brush |
| `js/park.js` | Terrain parks: feature shapes, flight, scores and how skiers ride them |
| `js/areas.js` | Base and peak snow areas you outline |
| `js/paths.js` | Walking paths, automatic or drawn, how guests find their way, and ski racks |
| `js/draw.js` | Coloured strips for selections and sketches |
| `js/skiers.js` | Skiers: lines, chairs, runs, food and mood |
| `js/lenses.js` | Map views: traffic, mood, food, snow, steepness and TV cameras |
| `js/meals.js` | How far guests ski to reach a meal |
| `js/runs.js` | Kinds of run: open, moguls and glades |
| `js/ops.js` | Snowcats, night skiing and ski patrol |
| `js/help.js` | Keyboard shortcuts and view sensitivity |
| `js/sound.js`, `js/synth.js` | What plays where, and the sounds themselves, made in the browser |
| `js/events.js` | The season calendar, events, star rating, forecast trouble and winter bonuses |
| `js/economy.js` | Demand, daily profit and loss, reputation and goals |
| `js/ui.js`, `js/season-ui.js`, `js/main.js` | Panels, event screens, first steps, build tools and the frame loop |
| `vendor/three.js` | [Three.js](https://threejs.org) 0.188, minified, with its map controls (MIT) |

## V3

You start with bare snow and some money. Every mountain is generated from a seed: a giant, a few smaller peaks, bowls and chutes. You can see them all from the first day and choose which to buy next. V3 has its own saves, so V1 and V2 resorts are safe beside it.

It grew out of V2, so files with the same name do the same job. These are new:

| File in `v3/` | What it does |
| --- | --- |
| `js/pickers.js` | Building your own lift, choosing a kind of run, and what guests are asking for |
| `js/weather.js` | Wind, sun and shade, storm mornings, and snowmaking |
| `js/arrive.js` | Which lot guests park in, and the bus, link lift or walk to the village |
| `js/life.js` | Buses, plows, lessons, lift hosts and snow guns |
| `js/summer.js` | The planning screen between winters |
| `js/demo.js` | Lays out the three sample resorts on any mountain |
| `js/kit.js`, `js/liftkit.js`, `js/machinekit.js`, `js/housekit.js` | Parts for the detailed models |
| `js/finelift.js`, `js/finehouse.js`, `js/detail.js` | Close-up lifts and buildings, swapped in as the camera nears |
