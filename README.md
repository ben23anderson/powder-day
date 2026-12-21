# Powder Day

A cozy ski-area builder you play in the browser. Lay out lifts and trails, watch skiers find their way down, and grow a small hill into a resort.

**Play:** https://ben23anderson.github.io/powder-day/

## What's in it

- Lifts (carpets to trams, gondolas with pivot mid-stations), trails rated by steepness, catwalks and double blacks
- Skiers with levels, moods and stories, who try harder runs and sometimes bail
- Weather, changing snow, grooming, night skiing and avalanche control
- Base and peak areas you lay out up close, parking, hotels and walkways
- Terrain parks built feature by feature, contests and events
- Points, permits, reputation, a five-day star rating, tiered milestones, scenarios and a daily mountain

## Run it locally

Open `index.html` in a browser. There's no build step and nothing to install.

Saves live in your browser's local storage. Use **Export** in the Resorts menu to move a resort between browsers.

## Layout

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
