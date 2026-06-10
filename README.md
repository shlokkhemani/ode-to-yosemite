# Ode to Yosemite

**Live: [ode-to-yosemite.vercel.app](https://ode-to-yosemite.vercel.app)**

A to-scale, freely explorable 3D rendering of Yosemite Valley in the browser —
built entirely by **Fable 5** (Anthropic's model) running in Claude Code, as a
test of what the model can build, verify, and ship end-to-end from a single
conversation.

The prompt was, roughly: *"an accurate, navigable, to-scale 3D rendering of the
main attractions of Yosemite Valley that I can roam around and explore."* Then:
make it delightful — skies, terrain detail, waterfalls, and world-class trees.
Everything in this repo (data pipeline, rendering, shaders, tests, deployment)
is the model's work product from that session.

![Tunnel View](shots/tunnel-view.png)

## What the model did

- **Built an offline data pipeline** — downloads Terrarium-encoded elevation
  tiles (Mapzen/AWS Open Data, derived from NASA/USGS DEMs) and Esri satellite
  imagery, and bakes them into a bundled dataset: 31 × 19 km at ~7.6 m
  elevation resolution, 1 unit = 1 meter, no API keys.
- **Grew a forest from satellite pixels** — classified canopy vs. granite,
  meadow, and water in the imagery itself (green-dominance + DEM slope), then
  procedurally placed ~266,000 instanced trees exactly where the real forest
  stands. Three painted archetypes (ponderosa, incense cedar, black oak),
  wind sway, streaming LOD cells around the camera. Meadows stay open; cliff
  faces stay bare.
- **Placed the six famous waterfalls on their true cliff brinks** — probed the
  elevation data for the actual brink and base of Upper & Lower Yosemite,
  Bridalveil, Vernal, Nevada, and Ribbon Falls, until the DEM drops matched
  published heights (Lower Yosemite: 99 m vs 98 m real). The satellite imagery
  was shot in late summer when the falls run nearly dry, so the water is
  animated with custom shaders, draped down the real terrain face, with mist
  and procedural audio that swells as you approach.
- **Lighting moods** — five times of day (dawn → midday → golden hour → dusk →
  night with a Milky Way star field), cross-fading sky, fog, exposure, and
  scene tint.
- **Tested itself** — wrote a Playwright rig that drives the app headlessly:
  synthetic mouse/keyboard checks for every control, plus a screenshot loop
  the model used to *look at its own work* and fix what it saw (tree color,
  waterfall placement, buried geometry).
- **Shipped it** — production build + Vercel deployment.

![Yosemite Falls](shots/yosemite-falls.png)
![Night](shots/night-stars.png)

## Run locally

```sh
npm install
npm run dev        # then open the printed localhost URL
```

You spawn hovering above Tunnel View, facing the classic postcard view.

## Controls

| Input | Action |
| --- | --- |
| Click | capture mouse (Esc to release) |
| Mouse | look |
| W A S D | move |
| Space / C | up / down (fly mode) |
| Shift | boost / run |
| Scroll | adjust fly speed |
| F | toggle fly ↔ walk (walk = eye height, clamped to ground) |
| L or 1–5 | time of day, dawn → night |
| M | sound on / off |

## Data

`public/data/` ships prebuilt (~76 MB). `npm run fetch-terrain` rebuilds it
from scratch (only needed if you change the bounding box or zoom levels in
`tools/fetch-terrain.mjs`):

- **Elevation**: Mapzen/AWS Open Data terrain tiles (Terrarium PNG), z14 ≈ 7.6 m/sample,
  decoded into a single Uint16 heightmap (`heights.bin`, 0.1 m precision).
- **Imagery**: Esri World Imagery — z16 (≈1.9 m/px) over the valley core,
  z15 elsewhere, stitched into one JPEG per terrain chunk.
- **Forest mask**: `forest.png`, per-sample tree density classified from the
  imagery + slope; drives all tree placement (`tools/build-mask.mjs` retunes it).

The world is a local metric frame (meters; +X east, +Z south, +Y elevation ASL),
web-mercator distortion corrected by cos(latitude), so distances and heights are
true to scale.

## Verify

```sh
node tools/verify.mjs http://localhost:5174/   # headless control + render checks
node tools/shoot.mjs  http://localhost:5174/   # viewpoint screenshots into shots/
```

Attribution: Elevation — Mapzen/AWS Terrain Tiles. Imagery — Esri World Imagery.
Built by Fable 5 in Claude Code.
