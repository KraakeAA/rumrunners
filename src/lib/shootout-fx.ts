// The picture and sound of a shootout. Browser only: import it from a client component.
//
// The scene is you, pinned behind a pane of glass while a Thompson gun works across the street. Nothing here is a
// cartoon: a Thompson fires .45 ACP, which has no tracers, so what you see is the muzzle flash, the glass breaking and
// the damage piling up. What you hear is the gun, the room it is in, your own heart, and your ears going.
//
//   GunAudio    – the gun, the reverb, the impacts, the heartbeat and the ringing in your ears (Web Audio, no files)
//   ShootoutFx  – the canvas: glass impacts, shards, dust, muzzle light, blood, camera shake and film grain

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
// Roughly bell shaped, -1 to 1.
const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;

// ───────────────────────────── Sound ─────────────────────────────

export class GunAudio {
  readonly ctx: AudioContext;
  private master: GainNode;
  private tone: BiquadFilterNode;
  private dry: GainNode;
  private send: GainNode;
  private noise: AudioBuffer;
  private ring: GainNode | null = null;
  private muted = false;
  private nextBeat = 0;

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
    comp.release.value = 0.12;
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

    // The room: a made-up impulse response, dense and dark, about a second and a half long.
    const len = Math.floor(ctx.sampleRate * 1.6);
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / len;
        lp += (Math.random() * 2 - 1 - lp) * (0.35 - 0.28 * t); // gets darker as it dies away
        d[i] = lp * Math.pow(1 - t, 3.2) * 2.2;
      }
    }
    const verb = ctx.createConvolver();
    verb.buffer = ir;
    this.send = ctx.createGain();
    this.send.gain.value = 0.55;
    const wet = ctx.createGain();
    wet.gain.value = 0.7;
    this.send.connect(verb);
    verb.connect(wet);
    wet.connect(this.tone);

    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const n = this.noise.getChannelData(0);
    for (let i = 0; i < n.length; i++) n[i] = Math.random() * 2 - 1;
  }

  async resume(): Promise<boolean> {
    if (this.ctx.state !== "running") await this.ctx.resume().catch(() => {});
    return this.ctx.state === "running";
  }

  setMuted(m: boolean) {
    this.muted = m;
    this.master.gain.setTargetAtTime(m ? 0 : 0.9, this.ctx.currentTime, 0.05);
  }

  private out(pan: number): AudioNode {
    const ctx = this.ctx;
    const g = ctx.createGain();
    g.connect(this.dry);
    g.connect(this.send);
    if (typeof ctx.createStereoPanner === "function") {
      const p = ctx.createStereoPanner();
      p.pan.value = clamp(pan, -1, 1);
      p.connect(g);
      return p;
    }
    return g;
  }

  private burstOf(dest: AudioNode, type: BiquadFilterType, freq: number, q: number, gain: number, decay: number, at: number, rate = 1) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.playbackRate.value = rate;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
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

  // One round from the gun. `pan` is where he is standing (-1 left, 1 right); `loud` runs from 0.7 to 1.
  shot(pan: number, loud: number) {
    if (this.muted) return;
    const t = this.ctx.currentTime;
    const o = this.out(pan);
    const v = loud * rnd(0.8, 1);
    this.burstOf(o, "highpass", rnd(2200, 3200), 0.7, 0.55 * v, 0.03, t); // the crack
    this.burstOf(o, "bandpass", rnd(700, 1100), 0.8, 0.9 * v, 0.1, t, rnd(0.8, 1.2)); // the body
    this.burstOf(o, "lowpass", rnd(250, 380), 0.7, 0.7 * v, 0.16, t, 0.7); // the weight
    this.thump(o, rnd(110, 140), 40, 0.8 * v, 0.14, t);
  }

  // A round hitting the glass in front of you.
  impact(pan: number) {
    if (this.muted) return;
    const t = this.ctx.currentTime + 0.012;
    const o = this.out(pan);
    this.burstOf(o, "bandpass", rnd(1400, 2200), 1.2, 0.4, 0.05, t);
    this.burstOf(o, "highpass", rnd(5000, 7000), 0.9, 0.22, rnd(0.08, 0.2), t + 0.01); // the glass
    this.thump(o, 180, 70, 0.3, 0.07, t);
  }

  ricochet(pan: number) {
    if (this.muted) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + 0.02;
    const o = this.out(pan);
    const osc = ctx.createOscillator();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(rnd(2600, 3600), t);
    osc.frequency.exponentialRampToValueAtTime(rnd(700, 1200), t + 0.4);
    const f = ctx.createBiquadFilter();
    f.type = "bandpass";
    f.frequency.value = 2200;
    f.Q.value = 6;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.1, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
    osc.connect(f).connect(g).connect(o);
    osc.start(t);
    osc.stop(t + 0.45);
  }

  // Your own heart, faster and harder as it goes on. Call it every frame.
  heart(progress: number) {
    if (this.muted) return;
    const ctx = this.ctx;
    if (ctx.currentTime < this.nextBeat) return;
    const bpm = lerp(70, 135, progress);
    const t = ctx.currentTime;
    this.nextBeat = t + 60 / bpm;
    const o = this.out(0);
    this.thump(o, 70, 38, 0.55 + progress * 0.35, 0.16, t);
    this.thump(o, 62, 34, 0.35 + progress * 0.25, 0.16, t + 0.17);
  }

  // Your ears: a high whine that comes in after the first burst, and the room going dull as it goes on.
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
    this.ring.gain.setTargetAtTime(this.muted ? 0 : 0.004 + progress * 0.02, ctx.currentTime, 0.8);
    this.tone.frequency.setTargetAtTime(lerp(16000, 4200, progress), ctx.currentTime, 0.6);
  }

  close() {
    this.ctx.close().catch(() => {});
  }
}

// ───────────────────────────── Picture ─────────────────────────────

type Shard = { x: number; y: number; vx: number; vy: number; rot: number; vr: number; size: number; life: number; max: number };
type Dust = { x: number; y: number; vx: number; vy: number; r: number; life: number; max: number; a: number };
type Flash = { x: number; y: number; size: number; life: number; max: number; spikes: number[] };
type Drip = { x: number; y: number; w: number; v: number; dist: number; max: number };

export class ShootoutFx {
  private g: CanvasRenderingContext2D;
  private mem: HTMLCanvasElement; // the damage: it stays, so it piles up
  private m: CanvasRenderingContext2D;
  private W = 0;
  private H = 0;
  private dpr = 1;
  private raf = 0;
  private last = 0;
  private clock = 0;
  private running = false;
  private progress = 0;
  private audio: GunAudio | null = null;
  private soundOn = true;

  private shards: Shard[] = [];
  private dust: Dust[] = [];
  private flashes: Flash[] = [];
  private drips: Drip[] = [];
  private grain: CanvasPattern[] = [];

  // The gun: a burst of rounds, a pause, another burst.
  private roundsLeft = 0;
  private nextShot = 0;
  private gun = { side: 1, y: 0 };
  private aim = { x: 0, y: 0, dx: 0, dy: 0 };
  private nextBlood = 0;
  private lightAt = { x: 0, y: 0, a: 0 };

  // The camera, on a spring.
  private cam = { x: 0, y: 0, r: 0, vx: 0, vy: 0, vr: 0 };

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
    this.soundOn = on;
    this.audio?.setMuted(!on);
  }
  setProgress(p: number) {
    this.progress = clamp(p, 0, 1);
  }

  start() {
    if (this.running) return;
    this.running = true;
    window.addEventListener("resize", this.resize);
    this.aim = { x: this.W * 0.5, y: this.H * 0.45, dx: 0, dy: 0 };
    this.last = performance.now();
    this.clock = 0;
    this.nextShot = 700; // a beat of quiet, then it starts
    this.nextBlood = 2200;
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

  // ───── the gun ─────

  private beginBurst() {
    const p = this.progress;
    this.roundsLeft = Math.round(lerp(rnd(5, 10), rnd(9, 18), p));
    this.gun = { side: Math.random() < 0.5 ? -1 : 1, y: rnd(this.H * 0.4, this.H * 0.85) };
    // The burst walks across the glass, the way a Thompson climbs.
    const sx = this.gun.side < 0 ? rnd(this.W * 0.55, this.W * 0.9) : rnd(this.W * 0.1, this.W * 0.45);
    const sy = rnd(this.H * 0.3, this.H * 0.7);
    const ang = Math.atan2(rnd(-0.5, 0.2), this.gun.side < 0 ? -1 : 1);
    const step = rnd(18, 34);
    this.aim = { x: sx, y: sy, dx: Math.cos(ang) * step, dy: Math.sin(ang) * step };
    if (navigator.vibrate && !this.opts.reduced) navigator.vibrate([24, 50, 24, 50, 24]);
  }

  private fireRound() {
    const { W, H } = this;
    this.aim.x += this.aim.dx + gauss() * 9;
    this.aim.y += this.aim.dy + gauss() * 9;
    if (this.aim.x < 20 || this.aim.x > W - 20) this.aim.dx *= -1;
    if (this.aim.y < 20 || this.aim.y > H - 20) this.aim.dy *= -1;
    this.aim.x = clamp(this.aim.x, 12, W - 12);
    this.aim.y = clamp(this.aim.y, 12, H - 12);

    const power = rnd(0.7, 1);
    this.impact(this.aim.x, this.aim.y, power);
    this.muzzle();
    if (!this.opts.reduced) {
      const k = 40 * power;
      this.cam.vx += rnd(-k, k);
      this.cam.vy += rnd(-k, k) - 10;
      this.cam.vr += rnd(-0.012, 0.012);
    }
    const pan = this.gun.side * 0.8;
    this.audio?.shot(pan, rnd(0.7, 1));
    this.audio?.impact(clamp((this.aim.x / W) * 2 - 1, -1, 1));
    if (Math.random() < 0.07) this.audio?.ricochet(pan);
  }

  private muzzle() {
    if (this.opts.reduced) return;
    const x = this.gun.side < 0 ? -rnd(0, 18) : this.W + rnd(0, 18);
    const y = this.gun.y + rnd(-14, 14);
    const spikes = Array.from({ length: 9 }, () => rnd(0.35, 1));
    this.flashes.push({ x, y, size: rnd(70, 125), life: 0, max: rnd(34, 55), spikes });
    this.lightAt = { x, y, a: 0.2 };
  }

  // ───── what a round does to the glass ─────

  private impact(x: number, y: number, power: number) {
    this.crack(x, y, power);
    // Glass flying at you.
    const n = Math.round(rnd(6, 14) * power);
    for (let i = 0; i < n && this.shards.length < 160; i++) {
      const a = rnd(0, Math.PI * 2);
      const s = rnd(40, 260);
      this.shards.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - rnd(0, 60), rot: rnd(0, 6.3), vr: rnd(-12, 12), size: rnd(1.2, 4.2), life: 0, max: rnd(0.35, 0.9) });
    }
    if (this.dust.length < 60) this.dust.push({ x, y, vx: rnd(-14, 14), vy: rnd(-26, -6), r: rnd(10, 22), life: 0, max: rnd(0.7, 1.5), a: rnd(0.12, 0.22) });
  }

  // A bullet hole in toughened glass: a crater, cracks running out from it, rings of cracks joining them, chips.
  private crack(x: number, y: number, power: number) {
    const m = this.m;
    const R = rnd(14, 30) * (0.8 + power * 0.4);
    const rays = 9 + Math.floor(rnd(0, 6));
    const base = rnd(0, Math.PI * 2);
    type Pt = { x: number; y: number };
    const paths: Pt[][] = [];
    const reach: number[] = [];
    for (let i = 0; i < rays; i++) {
      const a = base + (i / rays) * Math.PI * 2 + rnd(-0.18, 0.18);
      const L = R * (Math.random() < 0.35 ? rnd(2.4, 4) : rnd(1.1, 2.2));
      reach.push(L);
      const pts: Pt[] = [{ x: x + Math.cos(a) * 2.2, y: y + Math.sin(a) * 2.2 }];
      const segs = 5;
      for (let s = 1; s <= segs; s++) {
        const r = (s / segs) * L;
        const side = rnd(-1.8, 1.8);
        pts.push({ x: x + Math.cos(a) * r - Math.sin(a) * side, y: y + Math.sin(a) * r + Math.cos(a) * side });
      }
      paths.push(pts);
    }
    const stroke = (draw: () => void) => {
      m.save();
      draw();
      m.restore();
    };
    const lines = (offset: number, colour: string, width: number) => {
      m.strokeStyle = colour;
      m.lineWidth = width;
      m.lineCap = "round";
      m.lineJoin = "round";
      m.beginPath();
      for (const p of paths) {
        m.moveTo(p[0].x + offset, p[0].y + offset);
        for (let i = 1; i < p.length; i++) m.lineTo(p[i].x + offset, p[i].y + offset);
      }
      // rings: join neighbouring cracks at the same distance, the way glass really breaks
      const rings = 2 + Math.floor(rnd(0, 2));
      for (let k = 1; k <= rings; k++) {
        const rr = R * (0.28 + k * 0.38) * rnd(0.9, 1.1);
        for (let i = 0; i < rays; i++) {
          const j = (i + 1) % rays;
          if (reach[i] < rr || reach[j] < rr || Math.random() < 0.15) continue;
          const seg = Math.min(paths[i].length - 1, Math.max(1, Math.round((rr / reach[i]) * (paths[i].length - 1))));
          const a = paths[i][seg];
          const segJ = Math.min(paths[j].length - 1, Math.max(1, Math.round((rr / reach[j]) * (paths[j].length - 1))));
          const b = paths[j][segJ];
          const mx = (a.x + b.x) / 2 + rnd(-1.5, 1.5);
          const my = (a.y + b.y) / 2 + rnd(-1.5, 1.5);
          m.moveTo(a.x + offset, a.y + offset);
          m.quadraticCurveTo(mx + offset, my + offset, b.x + offset, b.y + offset);
        }
      }
      m.stroke();
    };
    // a faint darkening round it, where the glass has crazed
    stroke(() => {
      const gr = m.createRadialGradient(x, y, 0, x, y, R * 1.5);
      gr.addColorStop(0, "rgba(0,0,0,0.35)");
      gr.addColorStop(1, "rgba(0,0,0,0)");
      m.fillStyle = gr;
      m.beginPath();
      m.arc(x, y, R * 1.5, 0, Math.PI * 2);
      m.fill();
    });
    stroke(() => lines(0.9, "rgba(0,0,0,0.55)", 1.5)); // shadow side
    stroke(() => lines(0, "rgba(230,240,245,0.5)", 0.7)); // lit edge
    // chips knocked out beside the hole
    stroke(() => {
      for (let i = 0; i < 6; i++) {
        const a = rnd(0, Math.PI * 2);
        const d = rnd(3, R * 0.7);
        const cx = x + Math.cos(a) * d;
        const cy = y + Math.sin(a) * d;
        const s = rnd(1, 3.2);
        m.fillStyle = `rgba(215,228,235,${rnd(0.25, 0.55)})`;
        m.beginPath();
        m.moveTo(cx, cy - s);
        m.lineTo(cx + s * rnd(0.6, 1.2), cy + s * 0.5);
        m.lineTo(cx - s * rnd(0.6, 1.2), cy + s * 0.7);
        m.closePath();
        m.fill();
      }
    });
    // the crater itself: black in the middle, a bright broken rim
    stroke(() => {
      const r0 = rnd(2.2, 3.6);
      const gr = m.createRadialGradient(x, y, 0, x, y, r0 * 2);
      gr.addColorStop(0, "rgba(0,0,0,1)");
      gr.addColorStop(0.5, "rgba(0,0,0,0.95)");
      gr.addColorStop(0.72, "rgba(235,245,250,0.7)");
      gr.addColorStop(1, "rgba(235,245,250,0)");
      m.fillStyle = gr;
      m.beginPath();
      m.arc(x, y, r0 * 2, 0, Math.PI * 2);
      m.fill();
    });
  }

  // ───── blood on the glass ─────

  private splat(x: number, y: number, size: number, angle: number) {
    const m = this.m;
    m.save();
    const dark = () => `rgba(${84 + Math.floor(rnd(0, 34))},${4 + Math.floor(rnd(0, 6))},${8 + Math.floor(rnd(0, 6))},${rnd(0.78, 0.92)})`;
    // the main body: a lump of overlapping drops
    for (let i = 0; i < 12; i++) {
      m.fillStyle = dark();
      m.beginPath();
      m.arc(x + gauss() * size * 0.45, y + gauss() * size * 0.45, size * rnd(0.22, 0.55), 0, Math.PI * 2);
      m.fill();
    }
    // fingers thrown out in the direction it was travelling
    for (let i = 0; i < 5; i++) {
      const a = angle + rnd(-0.5, 0.5);
      const len = size * rnd(1.2, 2.6);
      const w = size * rnd(0.12, 0.26);
      m.fillStyle = dark();
      m.beginPath();
      m.moveTo(x - Math.sin(a) * w, y + Math.cos(a) * w);
      m.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
      m.lineTo(x + Math.sin(a) * w, y - Math.cos(a) * w);
      m.closePath();
      m.fill();
    }
    // satellite drops, stretched along the direction of travel
    const n = 10 + Math.floor(size * 0.7);
    for (let i = 0; i < n; i++) {
      const a = angle + gauss() * 0.9;
      const d = size * (0.9 + Math.pow(Math.random(), 1.6) * 4.5);
      const r = rnd(0.7, 2.6) * (1 + size / 40);
      m.fillStyle = dark();
      m.beginPath();
      m.ellipse(x + Math.cos(a) * d, y + Math.sin(a) * d, r * rnd(1.3, 2.2), r, a, 0, Math.PI * 2);
      m.fill();
    }
    // the wet shine
    m.fillStyle = "rgba(255,190,190,0.2)";
    m.beginPath();
    m.ellipse(x - size * 0.18, y - size * 0.22, size * 0.2, size * 0.1, -0.6, 0, Math.PI * 2);
    m.fill();
    m.restore();
    if (Math.random() < 0.8 && this.drips.length < 40) {
      this.drips.push({ x: x + gauss() * size * 0.3, y: y + size * 0.2, w: clamp(size * rnd(0.1, 0.2), 1.4, 4.2), v: rnd(10, 26), dist: 0, max: rnd(40, 190) });
    }
  }

  // ───── the frame ─────
    private frame = (now: number) => {
    if (!this.running) return;
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.clock += dt * 1000;
    const p = this.progress;
    const { g, m, W, H } = this;

    // the gun
    if (this.clock >= this.nextShot) {
      if (this.roundsLeft <= 0) this.beginBurst();
      this.fireRound();
      this.roundsLeft--;
      this.nextShot =
        this.roundsLeft > 0 ? this.clock + rnd(70, 92) : this.clock + lerp(rnd(1500, 2900), rnd(500, 1300), p);
    }
    // the blood
    if (this.clock >= this.nextBlood) {
      this.splat(rnd(W * 0.05, W * 0.95), rnd(H * 0.02, H * 0.65), lerp(7, 24, p) * rnd(0.6, 1.4), rnd(0, Math.PI * 2));
      this.nextBlood = this.clock + lerp(2800, 650, p) * rnd(0.6, 1.3);
    }
    // blood runs down the glass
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
      m.strokeStyle = "rgba(255,170,170,0.14)"; // shine down one side
      m.lineWidth = Math.max(0.5, d.w * 0.25);
      m.beginPath();
      m.moveTo(d.x - d.w * 0.22, y0);
      m.lineTo(d.x - d.w * 0.22, y1);
      m.stroke();
      if (d.dist >= d.max) {
        // the bead where it stops
        m.fillStyle = "rgba(84,4,8,0.92)";
        m.beginPath();
        m.ellipse(d.x, y1 + d.w * 0.6, d.w * 0.75, d.w * 1.05, 0, 0, Math.PI * 2);
        m.fill();
        m.fillStyle = "rgba(255,190,190,0.28)";
        m.beginPath();
        m.arc(d.x - d.w * 0.25, y1 + d.w * 0.3, d.w * 0.22, 0, Math.PI * 2);
        m.fill();
      }
    }

    // the camera: a spring that every round kicks
    const c = this.cam;
    const k = 190;
    const damp = 15;
    c.vx += (-k * c.x - damp * c.vx) * dt;
    c.vy += (-k * c.y - damp * c.vy) * dt;
    c.vr += (-k * 4 * c.r - damp * 0.8 * c.vr) * dt;
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    c.r += c.vr * dt;
    const t = this.clock / 1000;
    const sway = this.opts.reduced ? 0 : 1;
    const breathX = Math.sin(t * 1.3) * 1.2 * sway;
    const breathY = Math.sin(t * 1.7 + 1) * 1.6 * sway;
    this.canvas.style.transform = `translate(${(c.x + breathX).toFixed(2)}px,${(c.y + breathY).toFixed(2)}px) rotate(${c.r.toFixed(4)}rad) scale(1.05)`;

    // draw
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    g.drawImage(this.mem, 0, 0, W, H);

    // dust drifting in the light
    for (let i = this.dust.length - 1; i >= 0; i--) {
      const d = this.dust[i];
      d.life += dt;
      if (d.life >= d.max) {
        this.dust.splice(i, 1);
        continue;
      }
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      const k2 = d.life / d.max;
      const r = d.r * (1 + k2 * 1.6);
      const gr = g.createRadialGradient(d.x, d.y, 0, d.x, d.y, r);
      gr.addColorStop(0, `rgba(190,180,165,${d.a * (1 - k2)})`);
      gr.addColorStop(1, "rgba(190,180,165,0)");
      g.fillStyle = gr;
      g.fillRect(d.x - r, d.y - r, r * 2, r * 2);
    }
    // glass flying at the lens
    for (let i = this.shards.length - 1; i >= 0; i--) {
      const s = this.shards[i];
      s.life += dt;
      if (s.life >= s.max) {
        this.shards.splice(i, 1);
        continue;
      }
      s.vy += 520 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.rot += s.vr * dt;
      const a = 1 - s.life / s.max;
      g.save();
      g.translate(s.x, s.y);
      g.rotate(s.rot);
      g.fillStyle = `rgba(225,238,245,${0.75 * a})`;
      g.beginPath();
      g.moveTo(-s.size, -s.size * 0.4);
      g.lineTo(s.size * 1.3, 0);
      g.lineTo(-s.size * 0.2, s.size * 0.7);
      g.closePath();
      g.fill();
      g.restore();
    }
    // muzzle flashes, added to the light
    g.globalCompositeOperation = "lighter";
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
      gr.addColorStop(0.25, `rgba(255,205,110,${0.7 * a})`);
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
    // the flash lights the whole pane for a moment
    if (this.lightAt.a > 0.002 && !this.opts.reduced) {
      const L = this.lightAt;
      const R = Math.max(W, H) * 1.1;
      const gr = g.createRadialGradient(L.x, L.y, 0, L.x, L.y, R);
      gr.addColorStop(0, `rgba(255,190,110,${L.a})`);
      gr.addColorStop(1, "rgba(255,190,110,0)");
      g.fillStyle = gr;
      g.fillRect(0, 0, W, H);
      L.a *= 0.72;
    }
    g.globalCompositeOperation = "source-over";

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
    this.audio?.ears(this.clock > 900 ? p : 0);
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
