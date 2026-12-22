# Powder Day

A cozy ski-area builder you play in the browser. Lay out lifts and trails, watch skiers find their way down, and grow a small hill into a resort.

| Version | Play | What it is |
| --- | --- | --- |
| V1 | https://ben23anderson.github.io/powder-day/v1/ | The finished 2D game. The main link opens this one. |
| V2 | https://ben23anderson.github.io/powder-day/v2/ | A playable 3D mockup of where the game could go next. |

## What's in V1

- Lifts (carpets to trams, gondolas with pivot mid-stations), trails rated by steepness, catwalks and double blacks
- Skiers with levels, moods and stories, who try harder runs and sometimes bail
- Weather, changing snow, grooming, night skiing and avalanche control
- Base and peak areas you lay out up close, parking, hotels and walkways
- Terrain parks built feature by feature, and events with stands and event-only lifts
- Points, permits, reputation, a five-day star rating, tiered milestones, scenarios and a daily mountain

## Run it locally

V1: open `v1/index.html` in a browser.

V2 uses JavaScript modules, so it needs a small web server: run `python3 -m http.server` in this folder and open http://localhost:8000/v2/. Neither version has a build step.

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

## V2 mockup

The story: you inherit a one-chair hill and grow it into a place people fly to. What pulls you forward is the living mountain, with every skier riding a real chair and skiing a real run.

It is a prototype with one mountain. The game saves in your browser every game hour, at closing, and when you leave the page.

| File in `v2/` | What it does |
| --- | --- |
| `js/terrain.js` | The height map: noise, rain erosion, and the grading for pads and trails |
| `js/camera.js` | Moving the view by touch, mouse and keys |
| `js/scene.js` | Renderer, sky, light, snow surface and forest |
| `js/buildings.js` | Building models by type, level and style |
| `js/models.js` | Lifts, event stands, skiers, cars and snowcats |
| `js/data.js` | Lift and building types, stages, and the three starting resorts |
| `js/resort.js` | What is built, and how lifts and trails connect |
| `js/edit.js` | Dragging, reshaping, prices, undo and the tree brush |
| `js/park.js` | Terrain parks: feature shapes, flight, scores and how skiers ride them |
| `js/paths.js` | Walking paths, how guests find their way, and ski racks |
| `js/draw.js` | Coloured strips for selections and sketches |
| `js/skiers.js` | Skiers: lines, chairs, runs, food and mood |
| `js/lenses.js` | Map views: traffic, mood, food reach, snow and steepness |
| `js/ops.js` | Snowcats, night skiing and ski patrol |
| `js/help.js` | Keyboard shortcuts and view sensitivity |
| `js/events.js` | The season calendar, events, star rating, forecast trouble and winter bonuses |
| `js/economy.js` | Demand, daily profit and loss, reputation and goals |
| `js/ui.js`, `js/season-ui.js`, `js/main.js` | Panels, event screens, first steps, build tools and the frame loop |
| `vendor/three.js` | [Three.js](https://threejs.org) 0.188, minified, with its map controls (MIT) |
