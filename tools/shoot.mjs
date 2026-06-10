// Quick visual-iteration helper: load the app headless, jump to viewpoints,
// optionally switch lighting preset, screenshot. Also prints waterfall drop
// sanity checks (DEM-sampled drop vs published heights).
// Usage: node tools/shoot.mjs [url]
import { chromium } from 'playwright';

const url = process.argv[2] ?? 'http://localhost:5174/';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));

await page.goto(url, { waitUntil: 'networkidle' });
await page.waitForSelector('#start:not(.disabled)', { state: 'attached', timeout: 120000 });
await page.evaluate(() => document.getElementById('overlay').classList.add('hidden'));

// waterfall drop check against published heights
const drops = await page.evaluate(() => {
  const known = { 'Upper Yosemite Fall': 436, 'Lower Yosemite Fall': 98, 'Bridalveil Fall': 188, 'Vernal Fall': 96, 'Nevada Fall': 181, 'Ribbon Fall': 491 };
  return window.__app.falls.falls.map((f) => ({
    name: f.def.name,
    dem: Math.round(f.drop),
    published: known[f.def.name],
    topElev: Math.round(f.top.y),
  }));
});
console.log('Waterfall drops (DEM vs published):');
for (const d of drops) console.log(`  ${d.name}: ${d.dem} m (real ${d.published} m), brink at ${d.topElev} m`);

const forestStats = await page.evaluate(() => window.__app.forest.stats);
console.log('Forest:', JSON.stringify(forestStats));

// [name, camLon, camLat, camAGL, lookLon, lookLat, lookElev, preset]
const views = [
  ['tunnel-view', -119.67738, 37.71562, 120, -119.5332, 37.746, 2693, null],
  ['yosemite-falls', -119.5965, 37.7430, 180, -119.5969, 37.7556, 1900, null],
  ['bridalveil', -119.6515, 37.7215, 60, -119.6466, 37.7155, 1300, null],
  ['vernal-nevada', -119.5475, 37.7300, 300, -119.5345, 37.7243, 1800, null],
  ['forest-walk', -119.6214, 37.7223, 2, -119.6377, 37.7339, 2200, null],
  ['forest-close', -119.6175, 37.7212, 3, -119.6260, 37.7228, 1215, null],
  ['golden-tunnel', -119.67738, 37.71562, 120, -119.5332, 37.746, 2693, 2],
  ['night-stars', -119.67738, 37.71562, 200, -119.5332, 37.746, 4500, 4],
];

for (const [name, lon, lat, h, tlon, tlat, telev, preset] of views) {
  await page.evaluate(async ([lon, lat, h, tlon, tlat, telev, preset]) => {
    const { camera, controls, terrain, lighting, forest } = window.__app;
    const p = terrain.lonLatToWorld(lon, lat);
    p.y = terrain.heightAt(p.x, p.z) + h;
    camera.position.copy(p);
    const t = terrain.lonLatToWorld(tlon, tlat);
    t.y = telev;
    controls.lookAt(t);
    if (preset !== null) { lighting.set(preset); lighting.t = 0.999; }
    forest.prewarm(camera);
  }, [lon, lat, h, tlon, tlat, telev, preset]);
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `shots/${name}.png` });
  console.log(`shot: ${name}`);
}

console.log(errors.length ? `CONSOLE ERRORS:\n${errors.join('\n')}` : 'No console errors.');
await browser.close();
