// Sounds for the slot machine, made with the Web Audio API so there are no audio files to load.
// Nothing here may ever break the game: every call is wrapped and does nothing if sound is off or unavailable.
// Browser only.

type Ctor = typeof AudioContext;

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let noiseBuf: AudioBuffer | null = null;
let enabled = true;
let spinTimer: number | null = null;

function context(): AudioContext | null {
  if (typeof window === "undefined") return null;
  try {
    if (!ctx) {
      const C: Ctor | undefined = window.AudioContext ?? (window as unknown as { webkitAudioContext?: Ctor }).webkitAudioContext;
      if (!C) return null;
      ctx = new C();
      // A gentle compressor keeps a big win loud and clear without clipping.
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -16;
      comp.knee.value = 14;
      comp.ratio.value = 5;
      comp.attack.value = 0.004;
      comp.release.value = 0.2;
      master = ctx.createGain();
      master.gain.value = 0.8;
      master.connect(comp);
      comp.connect(ctx.destination);
      // One second of white noise, reused for every whoosh and click.
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === "suspended") void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

// A tone with a quick attack and a smooth fade. Optionally glides from one pitch to another.
function tone(c: AudioContext, when: number, freq: number, dur: number, type: OscillatorType, gain: number, endFreq?: number, dest?: AudioNode) {
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, when);
  if (endFreq) o.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), when + dur);
  g.gain.setValueAtTime(0.0001, when);
  g.gain.exponentialRampToValueAtTime(gain, when + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
  o.connect(g);
  g.connect(dest ?? master!);
  o.start(when);
  o.stop(when + dur + 0.05);
}

// A burst of filtered noise: clicks, whooshes and the rattle of coins.
function noise(c: AudioContext, when: number, dur: number, type: BiquadFilterType, freq: number, q: number, gain: number, endFreq?: number) {
  if (!noiseBuf) return;
  const s = c.createBufferSource();
  s.buffer = noiseBuf;
  const f = c.createBiquadFilter();
  f.type = type;
  f.frequency.setValueAtTime(freq, when);
  if (endFreq) f.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), when + dur);
  f.Q.value = q;
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, when);
  g.gain.exponentialRampToValueAtTime(gain, when + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
  s.connect(f);
  f.connect(g);
  g.connect(master!);
  s.start(when, Math.random() * 0.5);
  s.stop(when + dur + 0.05);
}

// A bell: a few sine partials that fade at different speeds.
function bell(c: AudioContext, when: number, freq: number, dur: number, gain: number) {
  const parts: [number, number, number][] = [
    [1, 1, 1],
    [2.76, 0.45, 0.6],
    [5.4, 0.22, 0.35],
    [8.9, 0.1, 0.2]
  ];
  for (const [mult, amp, len] of parts) tone(c, when, freq * mult, dur * len, "sine", gain * amp);
}

// One coin landing: a short bright metallic ping.
function coin(c: AudioContext, when: number, gain: number) {
  const f = 2300 + Math.random() * 2100;
  tone(c, when, f, 0.13, "triangle", gain * 0.5);
  tone(c, when, f * 1.51, 0.09, "sine", gain * 0.35);
  noise(c, when, 0.025, "highpass", 6000, 0.7, gain * 0.25);
}

function coinShower(c: AudioContext, when: number, count: number, span: number, gain: number) {
  for (let i = 0; i < count; i++) {
    const t = when + (i / count) * span + Math.random() * 0.03;
    coin(c, t, gain * (1 - (i / count) * 0.55));
  }
}

// A brassy chord stab for the fanfare.
function stab(c: AudioContext, when: number, freqs: number[], dur: number, gain: number) {
  const lp = c.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.setValueAtTime(900, when);
  lp.frequency.exponentialRampToValueAtTime(4200, when + 0.08);
  lp.frequency.exponentialRampToValueAtTime(1500, when + dur);
  lp.connect(master!);
  for (const f of freqs) {
    tone(c, when, f, dur, "sawtooth", gain / freqs.length, undefined, lp);
    tone(c, when, f * 1.004, dur, "square", (gain * 0.5) / freqs.length, undefined, lp);
  }
}

export const slotSound = {
  setEnabled(on: boolean) {
    enabled = on;
    if (!on) this.stopSpin();
  },

  // Call from a tap so the browser lets sound start.
  unlock() {
    if (!enabled) return;
    context();
  },

  click() {
    if (!enabled) return;
    const c = context();
    if (!c) return;
    const t = c.currentTime;
    tone(c, t, 1900, 0.04, "square", 0.14, 1200);
    noise(c, t, 0.025, "highpass", 3000, 0.8, 0.18);
  },

  // The reels start: a whoosh, then a fast ratchet of ticks until they stop.
  startSpin() {
    if (!enabled) return;
    const c = context();
    if (!c) return;
    this.stopSpin();
    const t = c.currentTime;
    noise(c, t, 0.5, "bandpass", 300, 1.2, 0.16, 1800);
    tone(c, t, 110, 0.45, "sawtooth", 0.05, 260);
    let n = 0;
    spinTimer = window.setInterval(() => {
      if (!enabled || !ctx) return;
      const now = ctx.currentTime;
      const f = 1500 + (n % 3) * 160 + Math.random() * 120;
      tone(ctx, now, f, 0.016, "square", 0.035);
      noise(ctx, now, 0.012, "bandpass", 2400, 2, 0.05);
      n++;
    }, 62);
  },

  stopSpin() {
    if (spinTimer !== null) {
      window.clearInterval(spinTimer);
      spinTimer = null;
    }
  },

  // A reel drops into place: a soft thunk with a little metal in it. Later reels sit a touch higher.
  reelStop(index: number) {
    if (!enabled) return;
    const c = context();
    if (!c) return;
    const t = c.currentTime;
    const lift = 1 + index * 0.09;
    tone(c, t, 170 * lift, 0.14, "sine", 0.5, 55 * lift);
    noise(c, t, 0.05, "lowpass", 900, 0.8, 0.22);
    tone(c, t, 2600 * lift, 0.04, "triangle", 0.05);
    noise(c, t, 0.02, "highpass", 5000, 0.7, 0.05);
  },

  // Two the same and the third missed.
  near() {
    if (!enabled) return;
    const c = context();
    if (!c) return;
    const t = c.currentTime;
    tone(c, t, 392, 0.22, "triangle", 0.12, 330);
    tone(c, t + 0.2, 294, 0.38, "triangle", 0.12, 220);
  },

  // A win. `times` is how many times the bet was won: it decides how big the celebration is.
  win(times: number) {
    if (!enabled) return;
    const c = context();
    if (!c) return;
    const t = c.currentTime + 0.02;
    if (times < 5) {
      bell(c, t, 1319, 0.5, 0.16);
      bell(c, t + 0.11, 1568, 0.6, 0.16);
      coinShower(c, t + 0.15, 6, 0.4, 0.12);
    } else if (times < 50) {
      [1047, 1319, 1568, 2093].forEach((f, i) => bell(c, t + i * 0.09, f, 0.7, 0.17));
      coinShower(c, t + 0.3, 16, 1.1, 0.13);
    } else {
      [523, 659, 784, 1047, 1319, 1568, 2093].forEach((f, i) => bell(c, t + i * 0.08, f, 0.9, 0.17));
      stab(c, t + 0.6, [523, 659, 784, 1047], 0.9, 0.2);
      noise(c, t + 0.55, 0.9, "bandpass", 3000, 0.8, 0.07, 9000);
      coinShower(c, t + 0.5, 36, 2.2, 0.14);
    }
  },

  // Double 7 or Triple 7: a fanfare, a rising shimmer, and a long shower of coins.
  jackpot(triple: boolean) {
    if (!enabled) return;
    const c = context();
    if (!c) return;
    const t = c.currentTime + 0.02;
    stab(c, t, [262, 330, 392], 0.32, 0.22);
    stab(c, t + 0.3, [294, 370, 440], 0.32, 0.22);
    stab(c, t + 0.6, [330, 415, 494], 0.32, 0.22);
    stab(c, t + 0.9, [392, 494, 587, 784], 1.1, 0.26);
    if (triple) {
      stab(c, t + 2.0, [349, 440, 523, 698], 0.3, 0.22);
      stab(c, t + 2.3, [392, 494, 587, 784], 0.3, 0.22);
      stab(c, t + 2.6, [523, 659, 784, 1047], 1.6, 0.28);
    }
    noise(c, t + 0.2, 1.8, "bandpass", 600, 0.9, 0.08, 10000);
    [1047, 1319, 1568, 2093, 2637, 3136].forEach((f, i) => bell(c, t + 1.0 + i * 0.1, f, 1.2, 0.13));
    coinShower(c, t + 1.0, triple ? 80 : 54, triple ? 4.2 : 3.0, 0.15);
  }
};
