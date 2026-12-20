// The picture and sound of a shootout. Browser only: import it from a client component.
//
// You are pinned down in a street fight. It is staged like a real one, not a loop:
//   tense     a lone shot, a ricochet, a police whistle far off, your own heartbeat
//   rising    the first Thompson bursts, pistols answering, a car tearing past
//   war       guns from several sides, a shotgun, a window going in, a bomb up the road, a man hit nearby
//   frenzy    everything at once
//   hush      the last few seconds: sudden near-silence, your ears ringing, your heart
// A "director" picks what happens next, never the same thing twice running, and each thing has its own sound and
// picture. Most rounds leave no mark at all: they chew up plaster, brick and wood and throw dust and splinters. Only
// a few leave holes, so the damage builds up slowly instead of piling into a web.
//
//   GunAudio    – every sound is made in the browser (Web Audio), no files
//   ShootoutFx  – the canvas, the camera, the director

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const pick = <T,>(a: readonly T[]): T => a[Math.floor(Math.random() * a.length)];
const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5; // about -1..1, bell shaped

// ───────────────────────────── Sound ─────────────────────────────

type Mat = "plaster" | "wood" | "brick" | "metal" | "glass";
type OutOpts = { wet?: number; lp?: number; gain?: number };

export class GunAudio {
  readonly ctx: AudioContext;
  private master: GainNode;
  private tone: BiquadFilterNode;
  private dry: GainNode;
  private send: GainNode;
  private noise: AudioBuffer;
  private ring: GainNode | null = null;
  private rumble: GainNode | null = null;
  private muted = false;
  private hushed = false;
  private nextBeat = 0;
  private concussUntil = 0;

  constructor() {
    const Ctor = (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext) as typeof AudioContext;
    this.ctx = new Ctor();
    const ctx = this.ctx;

    // Everything goes through a compressor (so a burst has punch and doesn't clip) and a tone filter that closes as your hearing goes.
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.knee.value = 12;
    comp.ratio.value = 6;
    comp.attack.value = 0.002;
    comp.release.value = 0.14;
    this.master = ctx.createGain();
    this.master.gain.value = 0.9;
    this.tone = ctx.createBiquadFilter();
    this.tone.type = "lowpass";
    this.tone.frequency.value = 16000;
    this.tone.Q.value = 0.4;
    this.tone.connect(comp);
    comp.connect(this.master);
    this.master.connect(ctx.destination);

    this.dry = ctx.createGain();
    this.dry.connect(this.tone);

    // The street: a made-up impulse response, dense and dark, about a second and a half long.
    const len = Math.floor(ctx.sampleRate * 1.7);
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / len;
        lp += (Math.random() * 2 - 1 - lp) * (0.35 - 0.28 * t);
        d[i] = lp * Math.pow(1 - t, 3.2) * 2.2;
      }
    }
    const verb = ctx.createConvolver();
    verb.buffer = ir;
    this.send = ctx.createGain();
    this.send.gain.value = 1;
    const wet = ctx.createGain();
    wet.gain.value = 0.7;
    this.send.connect(verb);
    verb.connect(wet);
    wet.connect(this.tone);

    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const n = this.noise.getChannelData(0);
    for (let i = 0; i < n.length; i++) n[i] = Math.random() * 2 - 1;

    // A low rumble under everything, like a city on edge.
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const lpf = ctx.createBiquadFilter();
    lpf.type = "lowpass";
    lpf.frequency.value = 130;
    this.rumble = ctx.createGain();
    this.rumble.gain.value = 0.03;
    src.connect(lpf).connect(this.rumble).connect(this.dry);
    src.start();
  }

  async resume(): Promise<boolean> {
    if (this.ctx.state !== "running") await this.ctx.resume().catch(() => {});
    return this.ctx.state === "running";
  }

  setMuted(m: boolean) {
    this.muted = m;
    this.master.gain.setTargetAtTime(m ? 0 : this.hushed ? 0.3 : 0.9, this.ctx.currentTime, 0.05);
  }

  // The last seconds: nearly everything stops, and you hear your heart and your ears.
  hush() {
    this.hushed = true;
    if (!this.muted) this.master.gain.setTargetAtTime(0.3, this.ctx.currentTime, 0.12);
    this.rumble?.gain.setTargetAtTime(0.004, this.ctx.currentTime, 0.2);
  }

  private get quiet() {
    return this.muted || this.hushed;
  }

  // A route for one sound: panned, with some room, and optionally muffled for distance.
  private out(pan: number, o: OutOpts = {}): AudioNode {
    const ctx = this.ctx;
    const head = ctx.createGain();
    head.gain.value = o.gain ?? 1;
    let tail: AudioNode = head;
    if (o.lp) {
      const f = ctx.createBiquadFilter();
      f.type = "lowpass";
      f.frequency.value = o.lp;
      tail.connect(f);
      tail = f;
    }
    if (typeof ctx.createStereoPanner === "function") {
      const p = ctx.createStereoPanner();
      p.pan.value = clamp(pan, -1, 1);
      tail.connect(p);
      tail = p;
    }
    tail.connect(this.dry);
    const s = ctx.createGain();
    s.gain.value = o.wet ?? 0.55;
    tail.connect(s);
    s.connect(this.send);
    return head;
  }

  private burstOf(dest: AudioNode, type: BiquadFilterType, freq: number, q: number, gain: number, decay: number, at: number, rate = 1, sweepTo = 0) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.playbackRate.value = rate;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, at);
    if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, at + decay);
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(gain, at + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, at + decay);
    src.connect(f).connect(g).connect(dest);
    src.start(at, rnd(0, 1.5), decay + 0.05);
  }

  private thump(dest: AudioNode, from: number, to: number, gain: number, decay: number, at: number) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = "sine";
    o.frequency.setValueAtTime(from, at);
    o.frequency.exponentialRampToValueAtTime(to, at + decay * 0.8);
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + decay);
    o.connect(g).connect(dest);
    o.start(at);
    o.stop(at + decay + 0.02);
  }

  private tone1(dest: AudioNode, type: OscillatorType, from: number, to: number, gain: number, dur: number, at: number) {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(from, at);
    o.frequency.exponentialRampToValueAtTime(to, at + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(gain, at + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(g).connect(dest);
    o.start(at);
    o.stop(at + dur + 0.03);
  }

  // ── guns ──

  // A Thompson round. `dist` is 0 (close) to 1 (far off).
  tommy(pan: number, loud: number, dist = 0) {
    if (this.quiet) return;
    const t = this.ctx.currentTime;
    const o = this.out(pan, { lp: dist > 0.3 ? 900 : 0, gain: 1 - dist * 0.65, wet: 0.5 + dist * 0.45 });
    const v = loud * rnd(0.8, 1);
    this.burstOf(o, "highpass", rnd(2200, 3200), 0.7, 0.5 * v, 0.03, t); // crack
    this.burstOf(o, "bandpass", rnd(700, 1100), 0.8, 0.9 * v, 0.1, t, rnd(0.8, 1.2)); // body
    this.burstOf(o, "lowpass", rnd(250, 380), 0.7, 0.7 * v, 0.16, t, 0.7); // weight
    this.thump(o, rnd(110, 140), 40, 0.8 * v, 0.14, t);
  }

  // A pistol: one flat, sharp crack.
  pistol(pan: number, loud: number, dist = 0) {
    if (this.quiet) return;
    const t = this.ctx.currentTime;
    const o = this.out(pan, { lp: dist > 0.3 ? 1100 : 0, gain: 1 - dist * 0.6, wet: 0.6 + dist * 0.4 });
    const v = loud * rnd(0.85, 1);
    this.burstOf(o, "highpass", rnd(2000, 3000), 0.6, 0.65 * v, 0.045, t);
    this.burstOf(o, "bandpass", rnd(1200, 1800), 1, 0.5 * v, 0.07, t);
    this.thump(o, rnd(150, 190), 60, 0.4 * v, 0.09, t);
  }

  // A shotgun blast: enormous, slow to die away.
  shotgun(pan: number) {
    if (this.quiet) return;
    const t = this.ctx.currentTime;
    const o = this.out(pan, { wet: 0.85 });
    this.burstOf(o, "highpass", 1500, 0.6, 0.85, 0.09, t);
    this.burstOf(o, "bandpass", rnd(500, 800), 0.7, 1, 0.26, t, 0.9);
    this.burstOf(o, "lowpass", 220, 0.7, 1, 0.42, t, 0.6);
    this.thump(o, 95, 26, 1.1, 0.38, t);
  }

  // Working the pump: two metal clacks.
  pump(pan: number) {
    if (this.quiet) return;
    const t = this.ctx.currentTime + 0.5;
    const o = this.out(pan, { wet: 0.4 });
    this.burstOf(o, "bandpass", 3600, 4, 0.3, 0.025, t);
    this.burstOf(o, "bandpass", 2400, 3, 0.35, 0.03, t + 0.16);
    this.thump(o, 300, 150, 0.1, 0.03, t + 0.16);
  }

  // A round going past your head.
  whiz(pan: number) {
    if (this.quiet) return;
    const t = this.ctx.currentTime + 0.01;
    const o = this.out(pan, { wet: 0.2 });
    this.burstOf(o, "bandpass", rnd(4200, 5200), 3, 0.16, 0.2, t, 1.3, rnd(1200, 1800));
  }

  ricochet(pan: number) {
    if (this.quiet) return;
    const t = this.ctx.currentTime + 0.02;
    const o = this.out(pan, { wet: 0.6 });
    const osc = this.ctx.createOscillator();
    osc.type = "sawtooth";
        osc.frequency.setValueAtTime(rnd(2600, 3600), t);
    osc.frequency.exponentialRampToValueAtTime(rnd(700, 1200), t + 0.4);
    const f = this.ctx.createBiquadFilter();
    f.type = "bandpass";
    f.frequency.value = 2200;
    f.Q.value = 6;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.1, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
    osc.connect(f).connect(g).connect(o);
    osc.start(t);
    osc.stop(t + 0.45);
  }

  // A round hitting something near you.
  impact(mat: Mat, pan: number) {
    if (this.quiet) return;
    const t = this.ctx.currentTime + 0.01;
    const o = this.out(pan, { wet: 0.35 });
    if (mat === "plaster") {
      this.burstOf(o, "bandpass", 900, 1, 0.4, 0.06, t);
      this.thump(o, 140, 60, 0.25, 0.06, t);
    } else if (mat === "wood") {
      this.burstOf(o, "bandpass", rnd(1600, 2200), 2, 0.4, 0.05, t);
      this.burstOf(o, "highpass", 3200, 0.8, 0.15, 0.03, t);
      this.thump(o, 200, 90, 0.2, 0.05, t);
    } else if (mat === "brick") {
      this.burstOf(o, "bandpass", 1200, 1.4, 0.45, 0.05, t);
      this.thump(o, 170, 70, 0.3, 0.06, t);
    } else if (mat === "metal") {
      this.burstOf(o, "bandpass", 2500, 2, 0.3, 0.04, t);
      this.tone1(o, "triangle", rnd(1500, 2100), rnd(1300, 1700), 0.1, 0.3, t);
    } else {
      this.burstOf(o, "bandpass", rnd(1400, 2200), 1.2, 0.35, 0.05, t);
      this.burstOf(o, "highpass", rnd(5000, 7000), 0.9, 0.2, rnd(0.08, 0.2), t + 0.01);
    }
  }

  // ── the street ──

  glassSmash(pan: number) {
    if (this.quiet) return;
    const t = this.ctx.currentTime;
    const o = this.out(pan, { wet: 0.6 });
    this.burstOf(o, "highpass", 3500, 0.7, 0.7, 0.5, t);
    this.burstOf(o, "bandpass", 6500, 0.8, 0.45, 0.32, t);
    this.thump(o, 200, 80, 0.35, 0.08, t);
    for (let i = 0; i < 16; i++) this.tone1(o, "sine", rnd(2600, 7200), rnd(1800, 4000), rnd(0.03, 0.1), rnd(0.05, 0.12), t + rnd(0.05, 1.2));
  }

  // A car tearing past, left to right (dir 1) or right to left (-1).
  carPass(dir: number) {
    if (this.quiet) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const dur = 2.3;
    const dest = this.out(0, { wet: 0.45 });
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.22, t + dur * 0.5);
    g.gain.linearRampToValueAtTime(0.0001, t + dur);
    const lpf = ctx.createBiquadFilter();
    lpf.type = "lowpass";
    lpf.frequency.setValueAtTime(350, t);
    lpf.frequency.linearRampToValueAtTime(1100, t + dur * 0.5);
    lpf.frequency.linearRampToValueAtTime(300, t + dur);
    const panner = typeof ctx.createStereoPanner === "function" ? ctx.createStereoPanner() : null;
    if (panner) {
      panner.pan.setValueAtTime(-dir * 0.95, t);
      panner.pan.linearRampToValueAtTime(dir * 0.95, t + dur);
    }
    for (const f of [58, 87]) {
      const o = ctx.createOscillator();
      o.type = "sawtooth";
      o.frequency.setValueAtTime(f * 1.15, t);
      o.frequency.linearRampToValueAtTime(f * 1.4, t + dur * 0.5);
      o.frequency.linearRampToValueAtTime(f * 0.8, t + dur);
      o.connect(g);
      o.start(t);
      o.stop(t + dur + 0.05);
    }
    g.connect(lpf);
    if (panner) lpf.connect(panner).connect(dest);
    else lpf.connect(dest);
  }

  screech(dir: number) {
    if (this.quiet) return;
    const t = this.ctx.currentTime;
    const o = this.out(-dir * 0.4, { wet: 0.5 });
    this.burstOf(o, "bandpass", 2200, 10, 0.22, 0.9, t, 1, 3600);
    this.burstOf(o, "bandpass", 1500, 8, 0.12, 0.8, t + 0.05, 1, 2400);
  }

  horn(dir: number) {
    if (this.quiet) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const o = this.out(dir * 0.3, { wet: 0.5, lp: 1800 });
    for (const f of [349, 440]) {
      const osc = ctx.createOscillator();
      osc.type = "square";
      osc.frequency.setValueAtTime(f * 1.04, t);
      osc.frequency.linearRampToValueAtTime(f * 0.94, t + 0.55);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.07, t + 0.02);
      g.gain.setValueAtTime(0.07, t + 0.4);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
      osc.connect(g).connect(o);
      osc.start(t);
      osc.stop(t + 0.6);
    }
  }

  // A police whistle, two blasts, a long way off.
  whistle(pan: number) {
    if (this.quiet) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime;
    const o = this.out(pan, { wet: 0.8, lp: 3800, gain: 0.8 });
    for (const dt of [0, 0.62]) {
      const t = t0 + dt;
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.value = 2900;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 22;
      const depth = ctx.createGain();
      depth.gain.value = 170;
      lfo.connect(depth).connect(osc.frequency);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.09, t + 0.03);
      g.gain.setValueAtTime(0.09, t + 0.42);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.52);
      osc.connect(g).connect(o);
      osc.start(t);
      lfo.start(t);
      osc.stop(t + 0.55);
      lfo.stop(t + 0.55);
    }
  }

  // A bomb. `dist` 0 is right outside, 1 is the other end of town.
  explosion(pan: number, dist = 0) {
    if (this.muted) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const o = this.out(pan, { wet: 0.7 + dist * 0.3, lp: dist > 0.4 ? 700 : 0, gain: 1 - dist * 0.5 });
    this.thump(o, 72, 17, 1.3, 1.5, t);
    this.burstOf(o, "lowpass", 2400, 0.7, 1, 1.5, t, 0.8, 140);
    this.burstOf(o, "highpass", 800, 0.6, 0.8, 0.16, t);
    // debris coming down
    for (let i = 0; i < 28; i++) this.burstOf(o, "bandpass", rnd(1800, 6000), 1.5, rnd(0.04, 0.14), rnd(0.02, 0.05), t + rnd(0.25, 2.4));
    if (dist < 0.5) this.concuss(3.5 - dist * 3);
  }

  // The blast leaves you deaf for a moment: everything dull, then slowly back.
  concuss(seconds: number) {
    const ctx = this.ctx;
    const t = ctx.currentTime;
    this.concussUntil = t + seconds;
    this.tone.frequency.cancelScheduledValues(t);
    this.tone.frequency.setValueAtTime(650, t);
    this.tone.frequency.setTargetAtTime(9000, t + 0.4, seconds / 3);
    if (this.ring) {
      this.ring.gain.cancelScheduledValues(t);
      this.ring.gain.setValueAtTime(0.05, t);
    }
  }

  // A man hit close by.
  thud(pan: number) {
    if (this.quiet) return;
    const t = this.ctx.currentTime;
    const o = this.out(pan, { wet: 0.4 });
    this.thump(o, 120, 45, 0.6, 0.14, t);
    this.burstOf(o, "lowpass", 600, 0.8, 0.3, 0.1, t);
    this.burstOf(o, "bandpass", 520, 5, 0.12, 0.22, t + 0.05, 1, 280);
  }

  // ── you ──

  // Your own heart, faster and harder as it goes on. Call it every frame.
  heart(progress: number) {
    if (this.muted) return;
    const ctx = this.ctx;
    if (ctx.currentTime < this.nextBeat) return;
    const bpm = lerp(66, 140, progress);
    const t = ctx.currentTime;
    this.nextBeat = t + 60 / bpm;
    const o = this.out(0, { wet: 0.1 });
    const k = this.hushed ? 1.6 : 1;
    this.thump(o, 70, 38, (0.5 + progress * 0.3) * k, 0.16, t);
    this.thump(o, 62, 34, (0.32 + progress * 0.22) * k, 0.16, t + 0.17);
  }

  // Your ears: a high whine, and the world going dull.
  ears(progress: number) {
    const ctx = this.ctx;
    if (!this.ring) {
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.value = 6100;
      this.ring = ctx.createGain();
      this.ring.gain.value = 0;
      osc.connect(this.ring);
      this.ring.connect(this.dry);
      osc.start();
    }
    if (ctx.currentTime < this.concussUntil) return; // the blast is in charge for now
    const want = this.hushed ? 0.07 : 0.004 + progress * 0.015;
    this.ring.gain.setTargetAtTime(this.muted ? 0 : want, ctx.currentTime, this.hushed ? 0.3 : 0.8);
    this.tone.frequency.setTargetAtTime(this.hushed ? 2600 : lerp(16000, 5200, progress), ctx.currentTime, 0.6);
    this.rumble?.gain.setTargetAtTime(this.hushed ? 0.004 : 0.02 + progress * 0.05, ctx.currentTime, 0.5);
  }

  close() {
    this.ctx.close().catch(() => {});
  }
}

// ───────────────────────────── Picture ─────────────────────────────

type Gun = { x: number; y: number; side: number };
type Part = {
  k: "chip" | "splinter" | "spark" | "shard" | "speck" | "spray";
  x: number;
  y: number;
  px: number;
  py: number;
  vx: number;
  vy: number;
  rot: number;
  vr: number;
  size: number;
  life: number;
  max: number;
  col: string;
  grav: number;
  drag: number;
};
type Puff = { x: number; y: number; vx: number; vy: number; r: number; grow: number; life: number; max: number; a: number; rgb: string };
type Flash = { x: number; y: number; size: number; life: number; max: number; spikes: number[]; rgb: string };
type Sweep = { t: number; dur: number; dir: number; y: number };
type Ring = { x: number; y: number; t: number; dur: number };
type Job = { at: number; fn: () => void };
type Kind = "snipe" | "ricochet" | "distant" | "whistle" | "duel" | "tommyShort" | "tommyLong" | "shotgun" | "car" | "window" | "hit";

const CAPS = { holes: 16, cracks: 4, splats: 9 };
const COOLDOWN: Record<Kind, number> = { snipe: 4000, ricochet: 5000, distant: 3500, whistle: 14000, duel: 6000, tommyShort: 3500, tommyLong: 9000, shotgun: 7000, car: 15000, window: 11000, hit: 9000 };

export class ShootoutFx {
  private g: CanvasRenderingContext2D;
  private mem: HTMLCanvasElement; // the damage: it stays, so it builds up
  private m: CanvasRenderingContext2D;
  private W = 0;
  private H = 0;
  private dpr = 1;
  private raf = 0;
  private last = 0;
  private clock = 0;
  private running = false;
  private progress = 0;
  private hushed = false;
  private audio: GunAudio | null = null;

  private parts: Part[] = [];
  private puffs: Puff[] = [];
  private flashes: Flash[] = [];
    private sweeps: Sweep[] = [];
  private rings: Ring[] = [];
  private drips: { x: number; y: number; w: number; v: number; dist: number; max: number }[] = [];
  private grain: CanvasPattern[] = [];
  private jobs: Job[] = [];

  private marks = { holes: 0, cracks: 0, splats: 0 };
  private smoke = 0;
  private dim = 0; // a dark wash, from a blast
  private whiteout = 0; // the bright flash of a blast
  private glow = 0; // the orange afterglow
  private glowAt = { x: 0, y: 0 };
  private lightAt = { x: 0, y: 0, a: 0, rgb: "255,190,110" };

  private nextEvent = 0;
  private history: Kind[] = [];
  private lastAt: Partial<Record<Kind, number>> = {};
  private boom1 = false;
  private boom2 = false;
  private lastRegion = -1;

  // The camera, on springs.
  private cam = { x: 0, y: 0, r: 0, z: 0, vx: 0, vy: 0, vr: 0, vz: 0 };

  constructor(private canvas: HTMLCanvasElement, private opts: { reduced: boolean }) {
    this.g = canvas.getContext("2d")!;
    this.mem = document.createElement("canvas");
    this.m = this.mem.getContext("2d")!;
    this.resize();
    this.makeGrain();
    try {
      this.audio = new GunAudio();
    } catch {
      this.audio = null;
    }
  }

  resize = () => {
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    const old = this.mem.width > 0 && this.W > 0 ? document.createElement("canvas") : null;
    if (old) {
      old.width = this.mem.width;
      old.height = this.mem.height;
      old.getContext("2d")!.drawImage(this.mem, 0, 0);
    }
    this.W = window.innerWidth;
    this.H = window.innerHeight;
    for (const c of [this.canvas, this.mem]) {
      c.width = Math.round(this.W * this.dpr);
      c.height = Math.round(this.H * this.dpr);
    }
    this.canvas.style.width = this.W + "px";
    this.canvas.style.height = this.H + "px";
    this.m.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    if (old) this.m.drawImage(old, 0, 0, this.W, this.H);
  };

  async unlock(): Promise<boolean> {
    return this.audio ? this.audio.resume() : false;
  }
  setSound(on: boolean) {
    this.audio?.setMuted(!on);
  }
  setProgress(p: number) {
    this.progress = clamp(p, 0, 1);
    if (this.progress >= 0.965 && !this.hushed) {
      // The last few seconds: it all stops.
      this.hushed = true;
      this.jobs.length = 0;
      this.audio?.hush();
    }
  }

  start() {
    if (this.running) return;
    this.running = true;
    window.addEventListener("resize", this.resize);
    this.last = performance.now();
    this.clock = 0;
    this.nextEvent = 1400; // a beat of nothing but your heart
    this.audio?.resume().catch(() => {});
    this.raf = requestAnimationFrame(this.frame);
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.raf);
    window.removeEventListener("resize", this.resize);
    this.audio?.close();
    this.audio = null;
    this.canvas.style.transform = "none";
  }

  private at(ms: number, fn: () => void) {
    this.jobs.push({ at: this.clock + ms, fn });
  }

  // ───────────── the director ─────────────

  private weights(p: number): Partial<Record<Kind, number>> {
    if (p < 0.12) return { snipe: 3, distant: 3, ricochet: 2, whistle: 1 };
    if (p < 0.4) return { snipe: 1, duel: 3, tommyShort: 3, car: 1.5, distant: 2, ricochet: 1, hit: 0.4 };
    if (p < 0.82) return { tommyShort: 2, tommyLong: 3, duel: 2, shotgun: 2.5, window: 1.5, car: 1, hit: 1.5, whistle: 0.7, distant: 1.5, ricochet: 1 };
    return { tommyLong: 3, shotgun: 2.5, tommyShort: 2, duel: 2, window: 1.5, hit: 2, distant: 1.5 };
  }

  private gap(p: number) {
    if (p < 0.12) return rnd(1600, 3200);
    if (p < 0.4) return rnd(1000, 2200);
    if (p < 0.82) return rnd(550, 1500);
    return rnd(350, 900);
  }

  private direct() {
    const p = this.progress;
    // set pieces
    if (!this.boom1 && p >= 0.52) {
      this.boom1 = true;
      this.explosion(1);
      this.nextEvent = this.clock + 3600; // a stunned moment afterwards
      return;
    }
    if (!this.boom2 && p >= 0.8) {
      this.boom2 = true;
      this.at(0, () => {
        this.audio?.explosion(rnd(-0.8, 0.8), 0.75);
        this.kick(40, 0.6);
        this.rain(0.5);
      });
    }
    const w = this.weights(p);
    const entries = (Object.keys(w) as Kind[]).filter((k) => this.clock - (this.lastAt[k] ?? -1e9) > COOLDOWN[k]);
    const fresh = entries.filter((k) => !this.history.slice(-2).includes(k));
    const pool = fresh.length ? fresh : entries.length ? entries : (Object.keys(w) as Kind[]);
    let total = 0;
    for (const k of pool) total += w[k] ?? 0;
    let r = Math.random() * total;
    let kind = pool[0];
    for (const k of pool) {
      r -= w[k] ?? 0;
      if (r <= 0) {
        kind = k;
        break;
      }
    }
    this.history.push(kind);
    this.lastAt[kind] = this.clock;
    this.run(kind);
    this.nextEvent = this.clock + this.gap(p);
  }

  private run(kind: Kind) {
    switch (kind) {
      case "snipe": {
        const gun = this.pickGun();
        this.round("pistol", gun, this.target(), 0.9);
        if (Math.random() < 0.5) this.at(rnd(900, 1500), () => this.round("pistol", this.pickGun(), this.target(), 0.9));
        break;
      }
      case "ricochet": {
        const t = this.target();
        this.at(0, () => {
          this.hit(t.x, t.y, "metal", 1);
          this.audio?.ricochet(this.pan(t.x));
          this.audio?.whiz(this.pan(t.x));
        });
        break;
      }
      case "distant": {
        const n = 2 + Math.floor(Math.random() * 3);
        const side = Math.random() < 0.5 ? -1 : 1;
        for (let i = 0; i < n; i++)
          this.at(i * rnd(110, 260), () => {
            if (Math.random() < 0.5) this.audio?.tommy(side * 0.6, 0.6, 0.85);
            else this.audio?.pistol(side * 0.6, 0.6, 0.85);
            this.faintFlash(side);
          });
        break;
      }
      case "whistle":
        this.audio?.whistle(rnd(-0.8, 0.8));
        break;
      case "duel": {
        // two men trading shots across the street: mostly flashes and noise, now and then something hits near you
        const a = this.pickGun(-1);
        const b = this.pickGun(1);
        const n = 6 + Math.floor(Math.random() * 5);
        let t = 0;
        for (let i = 0; i < n; i++) {
          t += rnd(160, 340);
          const g = i % 2 === 0 ? a : b;
          this.at(t, () => this.round("pistol", g, Math.random() < 0.3 ? this.target() : null, 0.85));
        }
        break;
      }
      case "tommyShort":
        this.tommy(3 + Math.floor(Math.random() * 4));
        break;
      case "tommyLong":
        this.tommy(8 + Math.floor(Math.random() * 7));
        break;
      case "shotgun":
        this.shotgun();
        break;
      case "car":
        this.car();
        break;
      case "window":
        this.window();
        break;
      case "hit":
        this.manHit();
        break;
    }
  }

  // ───────────── guns, targets, rounds ─────────────

  private pickGun(side?: number): Gun {
    const { W, H } = this;
    const s = side ?? (Math.random() < 0.5 ? -1 : 1);
    const where = pick(["mid", "low", "high"] as const);
    const y = where === "mid" ? rnd(H * 0.4, H * 0.6) : where === "low" ? rnd(H * 0.65, H * 0.9) : rnd(H * 0.08, H * 0.3);
    return { x: s < 0 ? -rnd(0, 14) : W + rnd(0, 14), y, side: s };
  }

  // Somewhere on the screen to hit, spread about: never the same part twice running.
  private target() {
    const { W, H } = this;
    let region = Math.floor(Math.random() * 6);
    if (region === this.lastRegion) region = (region + 1 + Math.floor(Math.random() * 5)) % 6;
    this.lastRegion = region;
    const col = region % 3;
    const row = Math.floor(region / 3);
    return { x: ((col + rnd(0.15, 0.85)) / 3) * W, y: ((row + rnd(0.15, 0.85)) / 2) * H };
  }

  private pan(x: number) {
    return clamp((x / this.W) * 2 - 1, -1, 1);
  }

  private tommy(n: number) {
    const gun = this.pickGun();
    const start = this.target();
    const ang = Math.atan2(rnd(-0.5, 0.2), gun.side < 0 ? -1 : 1);
    const step = rnd(16, 30);
    let x = start.x;
    let y = start.y;
    let t = 0;
    for (let i = 0; i < n; i++) {
      t += rnd(72, 92);
      x += Math.cos(ang) * step + gauss() * 8;
      y += Math.sin(ang) * step + gauss() * 8;
      const tx = clamp(x, 10, this.W - 10);
      const ty = clamp(y, 10, this.H - 10);
      const miss = Math.random() < 0.3; // a quarter of the rounds go somewhere else entirely
      this.at(t, () => this.round("tommy", gun, miss ? null : { x: tx, y: ty }, 1));
    }
  }

  private shotgun() {
    const gun = this.pickGun();
    const c = this.target();
    this.at(0, () => {
      this.flash(gun, "shotgun");
      this.audio?.shotgun(gun.side * 0.8);
      this.audio?.pump(gun.side * 0.8);
      this.kick(60, 1);
      this.cam.vz += 0.5;
      this.smokeAt(gun, 3);
    });
    // a spread of pellets
    const n = 8 + Math.floor(Math.random() * 5);
    for (let i = 0; i < n; i++) {
      this.at(rnd(25, 60), () => {
        const x = clamp(c.x + gauss() * 90, 8, this.W - 8);
        const y = clamp(c.y + gauss() * 90, 8, this.H - 8);
        this.hit(x, y, pick(["plaster", "plaster", "brick", "wood"] as const), 0.55);
      });
    }
    this.at(rnd(30, 50), () => this.audio?.impact("plaster", this.pan(c.x)));
  }

  // One round fired: flash, bang, kick, and (if it hits) what it does to the wall.
  private round(kind: "tommy" | "pistol", gun: Gun, tgt: { x: number; y: number } | null, loud: number) {
    if (this.hushed) return;
    this.flash(gun, kind);
    this.smokeAt(gun, kind === "tommy" ? 1 : 0.6);
    if (kind === "tommy") this.audio?.tommy(gun.side * 0.8, loud);
    else this.audio?.pistol(gun.side * 0.8, loud);
    this.kick(kind === "tommy" ? 16 : 12, 0.15);
    if (tgt) {
      const t = tgt;
      this.at(rnd(8, 35), () => {
        const mat = pick(["plaster", "plaster", "plaster", "wood", "wood", "brick", "metal", "glass"] as const);
        this.hit(t.x, t.y, mat, 1);
                this.audio?.impact(mat, this.pan(t.x));
      });
    } else {
      this.audio?.whiz(this.pan(gun.x < 0 ? this.W * 0.3 : this.W * 0.7));
    }
  }

  // ───────────── what a round does ─────────────

  private hit(x: number, y: number, mat: Mat, power: number) {
    const cap = 360;
    const add = (p: Partial<Part> & Pick<Part, "k" | "col">) => {
      if (this.parts.length >= cap) return;
      this.parts.push({ x, y, px: x, py: y, vx: 0, vy: 0, rot: rnd(0, 6.3), vr: rnd(-14, 14), size: 2, life: 0, max: 0.6, grav: 500, drag: 0, ...p });
    };
    const burst = (n: number, speed: number, make: () => Partial<Part> & Pick<Part, "k" | "col">) => {
      for (let i = 0; i < n; i++) {
        const a = rnd(0, Math.PI * 2);
        const s = rnd(speed * 0.25, speed);
        add({ vx: Math.cos(a) * s, vy: Math.sin(a) * s - rnd(0, speed * 0.3), ...make() });
      }
    };
    if (mat === "plaster") {
      this.puff(x, y, rnd(14, 26) * power, 0.35, "215,210,198");
      burst(Math.round(7 * power), 240, () => ({ k: "chip", col: pick(["235,232,222", "205,200,188"]), size: rnd(1.2, 3.2), max: rnd(0.35, 0.8) }));
      if (this.marks.holes < CAPS.holes && Math.random() < 0.16 * power) this.pit(x, y);
    } else if (mat === "brick") {
      this.puff(x, y, rnd(12, 22) * power, 0.3, "190,150,125");
      burst(Math.round(8 * power), 260, () => ({ k: "chip", col: pick(["150,70,50", "120,55,40", "170,110,85"]), size: rnd(1.5, 3.8), max: rnd(0.35, 0.8) }));
      if (this.marks.holes < CAPS.holes && Math.random() < 0.12 * power) this.pit(x, y);
    } else if (mat === "wood") {
      this.puff(x, y, rnd(8, 14) * power, 0.22, "170,140,100");
      burst(Math.round(10 * power), 300, () => ({ k: "splinter", col: pick(["196,160,110", "165,128,84", "120,90,58"]), size: rnd(4, 11), max: rnd(0.4, 0.9) }));
      if (this.marks.holes < CAPS.holes && Math.random() < 0.1 * power) this.pit(x, y);
    } else if (mat === "metal") {
      burst(Math.round(14 * power), 380, () => ({ k: "spark", col: pick(["255,220,120", "255,170,70", "255,245,200"]), size: rnd(1, 2), max: rnd(0.15, 0.45), grav: 700 }));
      this.addFlash(x, y, 22, 40, "255,230,160", 0.8);
    } else {
      // glass
      burst(Math.round(10 * power), 280, () => ({ k: "shard", col: "225,238,245", size: rnd(1.5, 4.2), max: rnd(0.4, 0.9) }));
      if (this.marks.cracks < CAPS.cracks && power >= 0.9) this.crack(x, y);
      else if (this.marks.holes < CAPS.holes) this.pit(x, y);
    }
  }

  private puff(x: number, y: number, r: number, a: number, rgb: string) {
    if (this.puffs.length > 70) return;
    this.puffs.push({ x, y, vx: rnd(-12, 12), vy: rnd(-24, -4), r, grow: rnd(1.2, 2.2), life: 0, max: rnd(0.7, 1.5), a, rgb });
  }

  private smokeAt(g: Gun, n: number) {
    this.smoke = clamp(this.smoke + 0.025 * n, 0, 1);
    if (this.puffs.length < 70 && Math.random() < 0.5) this.puffs.push({ x: g.x + g.side * -8, y: g.y, vx: -g.side * rnd(8, 30), vy: rnd(-14, 2), r: rnd(24, 50), grow: 1.8, life: 0, max: rnd(1.4, 2.6), a: 0.12, rgb: "170,160,150" });
  }

  // a small dark pit in the wall: not a web, just a hole
  private pit(x: number, y: number) {
    this.marks.holes++;
    const m = this.m;
    const r = rnd(2, 4.5);
    m.save();
    let gr = m.createRadialGradient(x, y, 0, x, y, r * 3);
    gr.addColorStop(0, "rgba(0,0,0,0.4)");
    gr.addColorStop(1, "rgba(0,0,0,0)");
    m.fillStyle = gr;
    m.beginPath();
    m.arc(x, y, r * 3, 0, Math.PI * 2);
    m.fill();
    gr = m.createRadialGradient(x, y, 0, x, y, r * 1.6);
    gr.addColorStop(0, "rgba(0,0,0,1)");
    gr.addColorStop(0.6, "rgba(8,6,5,0.95)");
    gr.addColorStop(0.8, "rgba(205,195,178,0.5)");
    gr.addColorStop(1, "rgba(205,195,178,0)");
    m.fillStyle = gr;
    m.beginPath();
    m.arc(x, y, r * 1.6, 0, Math.PI * 2);
    m.fill();
    m.restore();
  }

  // a cracked pane: small, and rare
  private crack(x: number, y: number) {
    this.marks.cracks++;
    const m = this.m;
    const R = rnd(12, 22);
    const rays = 6 + Math.floor(Math.random() * 4);
    const base = rnd(0, Math.PI * 2);
    const paths: { x: number; y: number }[][] = [];
    for (let i = 0; i < rays; i++) {
      const a = base + (i / rays) * Math.PI * 2 + rnd(-0.2, 0.2);
      const L = R * rnd(1, 2.2);
      const pts = [{ x: x + Math.cos(a) * 2, y: y + Math.sin(a) * 2 }];
      for (let s = 1; s <= 4; s++) {
        const r = (s / 4) * L;
        const side = rnd(-1.6, 1.6);
        pts.push({ x: x + Math.cos(a) * r - Math.sin(a) * side, y: y + Math.sin(a) * r + Math.cos(a) * side });
      }
      paths.push(pts);
    }
    const draw = (off: number, colour: string, w: number) => {
      m.strokeStyle = colour;
      m.lineWidth = w;
      m.lineCap = "round";
      m.lineJoin = "round";
      m.beginPath();
      for (const p of paths) {
        m.moveTo(p[0].x + off, p[0].y + off);
        for (let i = 1; i < p.length; i++) m.lineTo(p[i].x + off, p[i].y + off);
      }
      // one ring joining neighbouring cracks
      for (let i = 0; i < paths.length; i++) {
        const a = paths[i][2];
        const b = paths[(i + 1) % paths.length][2];
        m.moveTo(a.x + off, a.y + off);
        m.quadraticCurveTo((a.x + b.x) / 2 + rnd(-1.5, 1.5) + off, (a.y + b.y) / 2 + rnd(-1.5, 1.5) + off, b.x + off, b.y + off);
      }
      m.stroke();
    };
    m.save();
    draw(0.8, "rgba(0,0,0,0.5)", 1.4);
    draw(0, "rgba(230,240,245,0.5)", 0.7);
    m.restore();
    this.pit(x, y);
  }

  // ───────────── set pieces ─────────────

  private explosion(power: number) {
    const x = rnd(this.W * 0.25, this.W * 0.75);
    const y = rnd(this.H * 0.25, this.H * 0.55);
    this.audio?.explosion(this.pan(x), 0);
    this.at(0, () => {
      this.whiteout = this.opts.reduced ? 0.2 : 0.85;
      this.glow = 1;
      this.glowAt = { x, y };
      this.dim = 0.55;
      this.rings.push({ x, y, t: 0, dur: 550 });
      this.kick(240 * power, 1);
      this.cam.vz += 1.4;
      this.smoke = 1;
      this.rain(1);
      for (let i = 0; i < 40; i++) {
        const a = rnd(0, Math.PI * 2);
        const s = rnd(120, 520);
        this.parts.push({ k: i % 3 === 0 ? "spark" : "chip", x, y, px: x, py: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 60, rot: rnd(0, 6), vr: rnd(-10, 10), size: rnd(1.5, 4.5), life: 0, max: rnd(0.5, 1.3), col: i % 3 === 0 ? "255,190,90" : pick(["150,130,110", "110,100,90", "200,190,175"]), grav: 600, drag: 0 });
      }
      for (let i = 0; i < 8; i++) this.puffs.push({ x: x + gauss() * 60, y: y + gauss() * 40, vx: gauss() * 40, vy: rnd(-40, 10), r: rnd(50, 110), grow: 1.8, life: 0, max: rnd(2, 3.6), a: 0.35, rgb: "120,105,92" });
    });
  }

  // dust and grit coming down from above, after a blast
  private rain(amount: number) {
    const n = Math.round(90 * amount);
    for (let i = 0; i < n; i++) {
      this.at(rnd(0, 1800), () => {
        if (this.parts.length > 380) return;
        const x = rnd(0, this.W);
        this.parts.push({ k: "speck", x, y: -4, px: x, py: -4, vx: rnd(-10, 10), vy: rnd(40, 140), rot: 0, vr: 0, size: rnd(1, 2.6), life: 0, max: rnd(1.2, 2.4), col: pick(["190,180,165", "150,140,125"]), grav: 20, drag: 0.2 });
      });
    }
  }

  private car() {
    const dir = Math.random() < 0.5 ? 1 : -1;
    this.audio?.carPass(dir);
    this.sweeps.push({ t: 0, dur: 2300, dir, y: rnd(this.H * 0.35, this.H * 0.65) });
    this.at(1100, () => {
      const r = Math.random();
      if (r < 0.45) this.audio?.horn(dir);
      else if (r < 0.75) this.audio?.screech(dir);
      this.kick(20, 0.2);
    });
  }

  private window() {
    const x = rnd(this.W * 0.15, this.W * 0.85);
    const y = rnd(this.H * 0.05, this.H * 0.25);
    this.audio?.glassSmash(this.pan(x));
    this.kick(45, 0.4);
    for (let i = 0; i < 70; i++) {
      this.at(rnd(0, 250), () => {
        if (this.parts.length >= 380) return;
        const px = x + gauss() * 120;
        const py = y + rnd(0, 40);
        this.parts.push({ k: "shard", x: px, y: py, px, py, vx: gauss() * 150, vy: rnd(-40, 160), rot: rnd(0, 6), vr: rnd(-10, 10), size: rnd(1.5, 6), life: 0, max: rnd(0.9, 1.9), col: "225,238,245", grav: 700, drag: 0 });
      });
    }
  }

  // a man hit close by: a spray of blood towards you, then a splash on the lens
  private manHit() {
    const side = Math.random() < 0.5 ? -1 : 1;
    const x0 = side < 0 ? rnd(0, this.W * 0.25) : rnd(this.W * 0.75, this.W);
    const y0 = rnd(this.H * 0.25, this.H * 0.7);
    this.audio?.thud(side * 0.6);
    this.kick(30, 0.3);
    for (let i = 0; i < 26; i++) {
      this.parts.push({ k: "spray", x: x0, y: y0, px: x0, py: y0, vx: -side * rnd(40, 260) + gauss() * 40, vy: rnd(-160, 60), rot: 0, vr: 0, size: rnd(1.2, 3.4), life: 0, max: rnd(0.35, 0.9), col: "120,6,10", grav: 600, drag: 0 });
    }
    if (this.marks.splats < CAPS.splats) this.at(180, () => this.splat(x0 - side * rnd(30, 90), y0 + rnd(-30, 50), rnd(9, 18), side < 0 ? 0 : Math.PI));
  }

  // ───────────── light and camera ─────────────

  private flash(g: Gun, kind: "tommy" | "pistol" | "shotgun") {
    if (this.opts.reduced) return;
    const size = kind === "shotgun" ? rnd(150, 220) : kind === "tommy" ? rnd(70, 120) : rnd(45, 75);
    const spikes = Array.from({ length: kind === "pistol" ? 6 : 9 }, () => rnd(0.35, 1));
    this.flashes.push({ x: g.x, y: g.y + rnd(-10, 10), size, life: 0, max: kind === "shotgun" ? 80 : rnd(34, 52), spikes, rgb: kind === "pistol" ? "255,240,200" : "255,205,120" });
    this.lightAt = { x: g.x, y: g.y, a: kind === "shotgun" ? 0.3 : 0.17, rgb: "255,190,110" };
  }

  private faintFlash(side: number) {
    if (this.opts.reduced) return;
    const x = side < 0 ? 0 : this.W;
    this.flashes.push({ x, y: rnd(this.H * 0.3, this.H * 0.8), size: rnd(30, 55), life: 0, max: 40, spikes: [0.6, 0.8, 0.5, 0.7, 0.6, 0.9], rgb: "255,200,130" });
  }

  private addFlash(x: number, y: number, size: number, max: number, rgb: string, a: number) {
        this.flashes.push({ x, y, size, life: 0, max, spikes: [0.7, 1, 0.6, 0.9, 0.5, 0.8], rgb });
    void a;
  }

  private kick(strength: number, zoom: number) {
    if (this.opts.reduced) return;
    this.cam.vx += rnd(-strength, strength);
    this.cam.vy += rnd(-strength, strength) - strength * 0.2;
    this.cam.vr += rnd(-0.0002, 0.0002) * strength;
    this.cam.vz += zoom * 0.05 * (strength / 20);
  }

  // ───────────── blood ─────────────

  private splat(x: number, y: number, size: number, angle: number) {
    if (this.marks.splats >= CAPS.splats) return;
    this.marks.splats++;
    const m = this.m;
    m.save();
    const dark = () => `rgba(${84 + Math.floor(rnd(0, 34))},${4 + Math.floor(rnd(0, 6))},${8 + Math.floor(rnd(0, 6))},${rnd(0.78, 0.92)})`;
    for (let i = 0; i < 10; i++) {
      m.fillStyle = dark();
      m.beginPath();
      m.arc(x + gauss() * size * 0.45, y + gauss() * size * 0.45, size * rnd(0.22, 0.55), 0, Math.PI * 2);
      m.fill();
    }
    for (let i = 0; i < 4; i++) {
      const a = angle + rnd(-0.5, 0.5);
      const len = size * rnd(1.2, 2.4);
      const w = size * rnd(0.1, 0.22);
      m.fillStyle = dark();
      m.beginPath();
      m.moveTo(x - Math.sin(a) * w, y + Math.cos(a) * w);
      m.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
      m.lineTo(x + Math.sin(a) * w, y - Math.cos(a) * w);
      m.closePath();
      m.fill();
    }
    const n = 8 + Math.floor(size * 0.6);
    for (let i = 0; i < n; i++) {
      const a = angle + gauss() * 0.9;
      const d = size * (0.9 + Math.pow(Math.random(), 1.6) * 3.5);
      const r = rnd(0.7, 2.4);
      m.fillStyle = dark();
      m.beginPath();
      m.ellipse(x + Math.cos(a) * d, y + Math.sin(a) * d, r * rnd(1.3, 2.1), r, a, 0, Math.PI * 2);
      m.fill();
    }
    m.fillStyle = "rgba(255,190,190,0.2)";
    m.beginPath();
    m.ellipse(x - size * 0.18, y - size * 0.22, size * 0.2, size * 0.1, -0.6, 0, Math.PI * 2);
    m.fill();
    m.restore();
    if (this.drips.length < 24) this.drips.push({ x: x + gauss() * size * 0.3, y: y + size * 0.2, w: clamp(size * rnd(0.1, 0.18), 1.4, 3.6), v: rnd(10, 24), dist: 0, max: rnd(30, 150) });
  }

  // ───────────── the frame ─────────────

  private frame = (now: number) => {
    if (!this.running) return;
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.clock += dt * 1000;
    const p = this.progress;
    const { g, m, W, H } = this;

    // the director and anything it has queued
    if (!this.hushed && this.clock >= this.nextEvent) this.direct();
    if (this.jobs.length) {
      const due = this.jobs.filter((j) => j.at <= this.clock);
      if (due.length) {
        this.jobs = this.jobs.filter((j) => j.at > this.clock);
        for (const j of due) j.fn();
      }
    }
    // the odd splash of blood, more towards the end
    if (!this.hushed && Math.random() < dt * lerp(0.03, 0.14, p) && this.marks.splats < CAPS.splats) this.splat(rnd(W * 0.05, W * 0.95), rnd(H * 0.02, H * 0.6), lerp(8, 20, p) * rnd(0.7, 1.3), rnd(0, Math.PI * 2));

    // blood running down
    for (const d of this.drips) {
      if (d.dist >= d.max) continue;
      const step = d.v * dt;
      d.v = Math.max(3, d.v * (1 - dt * 0.35)) + rnd(-0.6, 0.6);
      const y0 = d.y + d.dist;
      d.dist += step;
      const y1 = d.y + d.dist;
      m.strokeStyle = "rgba(96,5,9,0.88)";
      m.lineWidth = d.w;
      m.lineCap = "round";
      m.beginPath();
      m.moveTo(d.x, y0);
      m.lineTo(d.x + rnd(-0.15, 0.15), y1);
      m.stroke();
      m.strokeStyle = "rgba(255,170,170,0.14)";
      m.lineWidth = Math.max(0.5, d.w * 0.25);
      m.beginPath();
      m.moveTo(d.x - d.w * 0.22, y0);
      m.lineTo(d.x - d.w * 0.22, y1);
      m.stroke();
      if (d.dist >= d.max) {
        m.fillStyle = "rgba(84,4,8,0.92)";
        m.beginPath();
        m.ellipse(d.x, y1 + d.w * 0.6, d.w * 0.75, d.w * 1.05, 0, 0, Math.PI * 2);
        m.fill();
      }
    }

    // the camera: springs that every blast kicks
    const c = this.cam;
    const k = 190;
    const damp = 15;
    c.vx += (-k * c.x - damp * c.vx) * dt;
    c.vy += (-k * c.y - damp * c.vy) * dt;
    c.vr += (-k * 4 * c.r - damp * 0.8 * c.vr) * dt;
    c.vz += (-k * c.z - damp * c.vz) * dt;
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    c.r += c.vr * dt;
    c.z += c.vz * dt;
    const t = this.clock / 1000;
    const sway = this.opts.reduced ? 0 : 1;
    const breath = this.hushed ? 2.2 : 1;
    const bx = Math.sin(t * 1.3) * 1.2 * sway * breath;
    const by = Math.sin(t * 1.7 + 1) * 1.6 * sway * breath;
    this.canvas.style.transform = `translate(${(c.x + bx).toFixed(2)}px,${(c.y + by).toFixed(2)}px) rotate(${c.r.toFixed(4)}rad) scale(${(1.06 + c.z).toFixed(4)})`;

    // draw
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    g.drawImage(this.mem, 0, 0, W, H);

    // haze: it thickens the more is fired, and clears slowly
    this.smoke = Math.max(0, this.smoke - dt * 0.05);
    if (this.smoke > 0.02) {
      for (let i = 0; i < 6; i++) {
        const x = ((i / 6) * W * 1.3 + t * (6 + i * 2)) % (W * 1.3) - W * 0.15;
        const y = H * (0.2 + 0.12 * i) + Math.sin(t * 0.3 + i) * 30;
        const r = Math.max(W, H) * 0.35;
        const gr = g.createRadialGradient(x, y, 0, x, y, r);
        gr.addColorStop(0, `rgba(150,140,128,${0.12 * this.smoke})`);
        gr.addColorStop(1, "rgba(150,140,128,0)");
        g.fillStyle = gr;
        g.fillRect(x - r, y - r, r * 2, r * 2);
      }
    }

    // puffs of dust and smoke
    for (let i = this.puffs.length - 1; i >= 0; i--) {
      const d = this.puffs[i];
      d.life += dt;
      if (d.life >= d.max) {
        this.puffs.splice(i, 1);
        continue;
      }
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      const k2 = d.life / d.max;
      const r = d.r * (1 + k2 * d.grow);
      const gr = g.createRadialGradient(d.x, d.y, 0, d.x, d.y, r);
      gr.addColorStop(0, `rgba(${d.rgb},${d.a * (1 - k2)})`);
      gr.addColorStop(1, `rgba(${d.rgb},0)`);
      g.fillStyle = gr;
      g.fillRect(d.x - r, d.y - r, r * 2, r * 2);
    }

    // chips, splinters, shards, grit, droplets, sparks
    for (let i = this.parts.length - 1; i >= 0; i--) {
      const s = this.parts[i];
      s.life += dt;
      if (s.life >= s.max || s.y > H + 20) {
        if (s.k === "spray" && s.y < H) {
          m.fillStyle = "rgba(100,5,9,0.8)";
          m.beginPath();
          m.ellipse(s.x, s.y, s.size * 1.4, s.size, 0, 0, Math.PI * 2);
          m.fill();
        }
        this.parts.splice(i, 1);
        continue;
      }
      s.px = s.x;
      s.py = s.y;
      s.vy += s.grav * dt;
      s.vx *= 1 - s.drag * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.rot += s.vr * dt;
      const a = 1 - s.life / s.max;
      if (s.k === "chip") {
        g.save();
        g.translate(s.x, s.y);
        g.rotate(s.rot);
        g.fillStyle = `rgba(${s.col},${0.9 * a})`;
        g.fillRect(-s.size, -s.size * 0.6, s.size * 2, s.size * 1.2);
        g.restore();
      } else if (s.k === "splinter") {
        g.strokeStyle = `rgba(${s.col},${0.9 * a})`;
        g.lineWidth = 1.3;
        g.lineCap = "round";
        g.beginPath();
        g.moveTo(s.x, s.y);
        g.lineTo(s.x + Math.cos(s.rot) * s.size, s.y + Math.sin(s.rot) * s.size);
        g.stroke();
      } else if (s.k === "shard") {
        g.save();
        g.translate(s.x, s.y);
        g.rotate(s.rot);
        g.fillStyle = `rgba(${s.col},${0.75 * a})`;
        g.beginPath();
        g.moveTo(-s.size, -s.size * 0.4);
        g.lineTo(s.size * 1.3, 0);
        g.lineTo(-s.size * 0.2, s.size * 0.7);
        g.closePath();
        g.fill();
        g.restore();
      } else if (s.k === "speck") {
        g.fillStyle = `rgba(${s.col},${0.7 * a})`;
        g.fillRect(s.x, s.y, s.size, s.size);
      } else if (s.k === "spray") {
        g.fillStyle = `rgba(${s.col},0.85)`;
        g.beginPath();
        g.ellipse(s.x, s.y, s.size * 1.6, s.size, Math.atan2(s.vy, s.vx), 0, Math.PI * 2);
        g.fill();
      }
    }

    // everything made of light is added on top
    g.globalCompositeOperation = "lighter";
    for (const s of this.parts) {
      if (s.k !== "spark") continue;
      const a = 1 - s.life / s.max;
      g.strokeStyle = `rgba(${s.col},${a})`;
      g.lineWidth = s.size;
      g.lineCap = "round";
      g.beginPath();
      g.moveTo(s.px, s.py);
      g.lineTo(s.x, s.y);
      g.stroke();
    }
    for (let i = this.flashes.length - 1; i >= 0; i--) {
      const f = this.flashes[i];
      f.life += dt * 1000;
      if (f.life >= f.max) {
        this.flashes.splice(i, 1);
        continue;
      }
      const a = 1 - f.life / f.max;
      const gr = g.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.size);
      gr.addColorStop(0, `rgba(255,250,225,${0.95 * a})`);
      gr.addColorStop(0.25, `rgba(${f.rgb},${0.7 * a})`);
      gr.addColorStop(1, "rgba(255,110,20,0)");
      g.fillStyle = gr;
      g.beginPath();
      const n = f.spikes.length;
      for (let s = 0; s < n * 2; s++) {
        const ang = (s / (n * 2)) * Math.PI * 2;
        const rr = f.size * (s % 2 === 0 ? f.spikes[s >> 1] : 0.22);
        const px = f.x + Math.cos(ang) * rr;
        const py = f.y + Math.sin(ang) * rr;
        if (s === 0) g.moveTo(px, py);
        else g.lineTo(px, py);
      }
      g.closePath();
      g.fill();
    }
    // the flash from a gun lights the whole scene for a moment
    if (this.lightAt.a > 0.002 && !this.opts.reduced) {
      const L = this.lightAt;
      const R = Math.max(W, H) * 1.1;
      const gr = g.createRadialGradient(L.x, L.y, 0, L.x, L.y, R);
      gr.addColorStop(0, `rgba(${L.rgb},${L.a})`);
      gr.addColorStop(1, `rgba(${L.rgb},0)`);
      g.fillStyle = gr;
      g.fillRect(0, 0, W, H);
      L.a *= 0.72;
    }
    // headlights sweeping across the wall
    for (let i = this.sweeps.length - 1; i >= 0; i--) {
      const s = this.sweeps[i];
            s.t += dt * 1000;
      if (s.t >= s.dur) {
        this.sweeps.splice(i, 1);
        continue;
      }
      const k3 = s.t / s.dur;
      const x = s.dir > 0 ? lerp(-W * 0.4, W * 1.4, k3) : lerp(W * 1.4, -W * 0.4, k3);
      const a = Math.sin(k3 * Math.PI) * 0.32;
      const gr = g.createRadialGradient(x, s.y, 0, x, s.y, W * 0.7);
      gr.addColorStop(0, `rgba(255,243,205,${a})`);
      gr.addColorStop(0.5, `rgba(255,230,170,${a * 0.35})`);
      gr.addColorStop(1, "rgba(255,230,170,0)");
      g.fillStyle = gr;
      g.fillRect(0, 0, W, H);
    }
    // a blast: shockwave, then the orange afterglow
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.t += dt * 1000;
      if (r.t >= r.dur) {
        this.rings.splice(i, 1);
        continue;
      }
      const k4 = r.t / r.dur;
      const rad = k4 * Math.max(W, H) * 1.1;
      const gr = g.createRadialGradient(r.x, r.y, Math.max(0, rad - 40), r.x, r.y, rad + 10);
      gr.addColorStop(0, "rgba(255,230,190,0)");
      gr.addColorStop(0.8, `rgba(255,230,190,${0.3 * (1 - k4)})`);
      gr.addColorStop(1, "rgba(255,230,190,0)");
      g.fillStyle = gr;
      g.fillRect(0, 0, W, H);
    }
    if (this.glow > 0.01) {
      const R = Math.max(W, H) * 0.9;
      const gr = g.createRadialGradient(this.glowAt.x, this.glowAt.y, 0, this.glowAt.x, this.glowAt.y, R);
      gr.addColorStop(0, `rgba(255,150,60,${0.4 * this.glow})`);
      gr.addColorStop(1, "rgba(255,120,30,0)");
      g.fillStyle = gr;
      g.fillRect(0, 0, W, H);
      this.glow *= Math.pow(0.35, dt);
    }
    g.globalCompositeOperation = "source-over";

    // the washes: a blast blinds you, then everything goes dark and slowly comes back
    if (this.whiteout > 0.01) {
      g.fillStyle = `rgba(255,248,230,${this.whiteout})`;
      g.fillRect(0, 0, W, H);
      this.whiteout *= Math.pow(0.0008, dt);
    }
    if (this.dim > 0.01) {
      g.fillStyle = `rgba(0,0,0,${this.dim})`;
      g.fillRect(0, 0, W, H);
      this.dim *= Math.pow(0.35, dt);
    }
    if (this.hushed) {
      g.fillStyle = "rgba(0,0,0,0.18)";
      g.fillRect(0, 0, W, H);
    }

    // grain
    if (this.grain.length) {
      g.save();
      g.globalAlpha = 0.07;
      g.fillStyle = this.grain[Math.floor(Math.random() * this.grain.length)];
      g.translate(Math.floor(rnd(0, 96)), Math.floor(rnd(0, 96)));
      g.fillRect(-96, -96, W + 192, H + 192);
      g.restore();
    }

    this.audio?.heart(p);
    this.audio?.ears(this.clock > 1200 ? p : 0);
    this.raf = requestAnimationFrame(this.frame);
  };

  private makeGrain() {
    for (let i = 0; i < 4; i++) {
      const c = document.createElement("canvas");
      c.width = c.height = 96;
      const x = c.getContext("2d")!;
      const img = x.createImageData(96, 96);
      for (let j = 0; j < img.data.length; j += 4) {
        const v = Math.random() < 0.5 ? 0 : 255;
        img.data[j] = img.data[j + 1] = img.data[j + 2] = v;
        img.data[j + 3] = Math.random() * 255;
      }
      x.putImageData(img, 0, 0);
      const pat = this.g.createPattern(c, "repeat");
      if (pat) this.grain.push(pat);
    }
  }
}
