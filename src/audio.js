// Procedural ambience, no audio assets: filtered noise shaped into
// waterfall roar (swells as you approach a fall) and high-altitude wind.
// Starts on the first user gesture (browser autoplay policy); M toggles.

export class Ambience {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.master = null;
  }

  start() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    this.ctx = ctx;

    // shared looping noise source
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    noise.loop = true;

    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 1;
    this.master.connect(ctx.destination);

    // waterfall: deep rumble + spray hiss
    this.fallGain = ctx.createGain();
    this.fallGain.gain.value = 0;
    const rumble = ctx.createBiquadFilter();
    rumble.type = 'lowpass';
    rumble.frequency.value = 320;
    rumble.Q.value = 0.4;
    const hiss = ctx.createBiquadFilter();
    hiss.type = 'bandpass';
    hiss.frequency.value = 2400;
    hiss.Q.value = 0.5;
    const hissGain = ctx.createGain();
    hissGain.gain.value = 0.35;
    noise.connect(rumble).connect(this.fallGain);
    noise.connect(hiss).connect(hissGain).connect(this.fallGain);
    this.fallGain.connect(this.master);

    // wind: soft band of noise, louder when flying fast or high above ground
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0;
    const wind = ctx.createBiquadFilter();
    wind.type = 'bandpass';
    wind.frequency.value = 700;
    wind.Q.value = 0.3;
    noise.connect(wind).connect(this.windGain).connect(this.master);

    noise.start();
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 1, this.ctx.currentTime, 0.1);
    }
    return this.muted;
  }

  // fallDist: meters to the nearest waterfall (its drop scales loudness);
  // agl: meters above ground; speed: current movement speed m/s
  update(fallInfo, agl, speed) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    let fall = 0;
    if (fallInfo) {
      const reach = 120 + fallInfo.fall.drop * 1.6; // big falls carry further
      fall = Math.min(1, reach / Math.max(fallInfo.d, 25)) ** 2 * 0.5;
    }
    this.fallGain.gain.setTargetAtTime(fall, t, 0.35);
    const wind = Math.min(1, speed / 600) * 0.12 + Math.min(1, Math.max(0, agl - 60) / 900) * 0.05;
    this.windGain.gain.setTargetAtTime(wind, t, 0.5);
  }
}
