import * as THREE from 'three';

// Time-of-day lighting presets. The terrain/trees are unlit (sun shading is
// baked into the satellite imagery), so a preset is: sky shader state, fog,
// tone-mapping exposure, a multiplicative tint on every material, and stars.
// Transitions lerp smoothly over a couple of seconds.

const PRESETS = [
  {
    key: 'dawn', label: 'Dawn',
    sunElev: 6, sunAzim: 95, turbidity: 7, rayleigh: 2.6, mieC: 0.006, mieG: 0.86,
    exposure: 0.46, fog: 0xe3c4a8, fogNear: 8000, fogFar: 70000,
    tint: 0xffdfc4, fallTint: 0xffe8d6, stars: 0.25,
  },
  {
    key: 'day', label: 'Midday',
    sunElev: 38, sunAzim: 155, turbidity: 6, rayleigh: 1.8, mieC: 0.004, mieG: 0.85,
    exposure: 0.6, fog: 0xcfdcec, fogNear: 9000, fogFar: 80000,
    tint: 0xffffff, fallTint: 0xffffff, stars: 0,
  },
  {
    key: 'golden', label: 'Golden hour',
    sunElev: 11, sunAzim: 262, turbidity: 4.5, rayleigh: 3.2, mieC: 0.006, mieG: 0.88,
    exposure: 0.55, fog: 0xeccfa6, fogNear: 7500, fogFar: 65000,
    tint: 0xffd9ae, fallTint: 0xffe9c8, stars: 0,
  },
  {
    key: 'dusk', label: 'Dusk',
    sunElev: 1.5, sunAzim: 285, turbidity: 5, rayleigh: 3.8, mieC: 0.009, mieG: 0.9,
    exposure: 0.38, fog: 0x9088a8, fogNear: 7000, fogFar: 60000,
    tint: 0xa2a8c6, fallTint: 0xc2c8e0, stars: 0.55,
  },
  {
    key: 'night', label: 'Night',
    sunElev: -10, sunAzim: 0, turbidity: 2, rayleigh: 0.6, mieC: 0.002, mieG: 0.8,
    exposure: 0.24, fog: 0x0e131f, fogNear: 6000, fogFar: 52000,
    tint: 0x4d5a78, fallTint: 0x8a96b4, stars: 1,
  },
];

export class Lighting {
  constructor({ renderer, scene, sky, terrain, forest, falls }) {
    this.renderer = renderer;
    this.scene = scene;
    this.sky = sky;
    this.terrain = terrain;
    this.forest = forest;
    this.falls = falls;
    this.index = 1; // midday
    this.stars = makeStars();
    scene.add(this.stars);

    this.state = this.paramsFor(PRESETS[this.index]);
    this.from = null;
    this.to = null;
    this.t = 1;
    this.applyState();
  }

  get current() { return PRESETS[this.index].key; }
  get label() { return PRESETS[this.index].label; }
  get count() { return PRESETS.length; }

  paramsFor(p) {
    return {
      sun: new THREE.Vector3().setFromSphericalCoords(
        1,
        THREE.MathUtils.degToRad(90 - p.sunElev),
        THREE.MathUtils.degToRad(p.sunAzim)
      ),
      turbidity: p.turbidity, rayleigh: p.rayleigh, mieC: p.mieC, mieG: p.mieG,
      exposure: p.exposure,
      fog: new THREE.Color(p.fog), fogNear: p.fogNear, fogFar: p.fogFar,
      tint: new THREE.Color(p.tint), fallTint: new THREE.Color(p.fallTint),
      stars: p.stars,
    };
  }

  set(index) {
    this.index = ((index % PRESETS.length) + PRESETS.length) % PRESETS.length;
    this.from = this.state;
    this.to = this.paramsFor(PRESETS[this.index]);
    this.t = 0;
    return PRESETS[this.index].label;
  }

  cycle() { return this.set(this.index + 1); }

  update(dt) {
    if (this.t >= 1) return;
    this.t = Math.min(1, this.t + dt / 2.2);
    const f = this.t * this.t * (3 - 2 * this.t); // smoothstep
    const a = this.from, b = this.to, s = this.state;
    s.sun.lerpVectors(a.sun, b.sun, f).normalize();
    for (const k of ['turbidity', 'rayleigh', 'mieC', 'mieG', 'exposure', 'fogNear', 'fogFar', 'stars']) {
      s[k] = a[k] + (b[k] - a[k]) * f;
    }
    s.fog.lerpColors(a.fog, b.fog, f);
    s.tint.lerpColors(a.tint, b.tint, f);
    s.fallTint.lerpColors(a.fallTint, b.fallTint, f);
    this.applyState();
  }

  applyState() {
    const s = this.state;
    const u = this.sky.material.uniforms;
    u.sunPosition.value.copy(s.sun);
    u.turbidity.value = s.turbidity;
    u.rayleigh.value = s.rayleigh;
    u.mieCoefficient.value = s.mieC;
    u.mieDirectionalG.value = s.mieG;
    this.renderer.toneMappingExposure = s.exposure;
    this.scene.fog.color.copy(s.fog);
    this.scene.fog.near = s.fogNear;
    this.scene.fog.far = s.fogFar;
    this.terrain.setTint(s.tint);
    this.forest?.setTint(s.tint);
    // waterfalls get a lighter tint so they stay luminous at night
    this.falls?.setTint(s.fallTint);
    this.stars.material.opacity = s.stars;
    this.stars.visible = s.stars > 0.01;
  }
}

// Star dome with a faint Milky Way band, drawn additively beyond the fog.
function makeStars() {
  const R = 160000;
  const N = 3200;
  const positions = new Float32Array(N * 3);
  const colors = new Float32Array(N * 3);
  let i3 = 0;
  for (let i = 0; i < N; i++) {
    let dir;
    if (i < N * 0.45) {
      // band: scattered around a tilted great circle
      const a = Math.random() * Math.PI * 2;
      const spread = (Math.random() - 0.5) * 0.5 * (Math.random() < 0.7 ? 1 : 2.5);
      dir = new THREE.Vector3(Math.cos(a), spread, Math.sin(a)).normalize();
      dir.applyAxisAngle(new THREE.Vector3(1, 0, 0), 1.0);
    } else {
      dir = new THREE.Vector3(Math.random() * 2 - 1, Math.random(), Math.random() * 2 - 1).normalize();
    }
    if (dir.y < 0.02) dir.y = 0.02 + Math.random() * 0.1;
    dir.normalize();
    positions[i3] = dir.x * R;
    positions[i3 + 1] = dir.y * R;
    positions[i3 + 2] = dir.z * R;
    const m = 0.4 + Math.random() ** 3 * 0.6;
    const warm = Math.random();
    colors[i3] = m * (warm > 0.8 ? 1 : 0.85 + warm * 0.15);
    colors[i3 + 1] = m * 0.92;
    colors[i3 + 2] = m * (warm < 0.2 ? 1 : 0.9);
    i3 += 3;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const mat = new THREE.PointsMaterial({
    size: 2.2,
    sizeAttenuation: false,
    vertexColors: true,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    fog: false,
    blending: THREE.AdditiveBlending,
  });
  mat.toneMapped = false;
  const stars = new THREE.Points(geo, mat);
  stars.visible = false;
  stars.frustumCulled = false;
  return stars;
}
