// Sounds for the roulette table, made with the Web Audio API so there are no audio files to load, plus the croupier's voice
// (the browser's own speech) that calls the winning number. Nothing here may ever break the game: every call is wrapped and does
// nothing if sound is off or unavailable. Browser only.

type Ctor = typeof AudioContext;

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let noiseBuf: AudioBuffer | null = null;
let enabled = true;
let lastTick = 0;
let rollNode: AudioBufferSourceNode | null = null;

function context(): AudioContext | null {
  if (typeof window === "undefined") return null;
  try {
    if (!ctx) {
      const C: Ctor | undefined = window.AudioContext ?? (window as unknown as { webkitAudioContext?: Ctor }).webkitAudioContext;
      if (!C) return null;
      ctx = new C();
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

function tone(c: AudioContext, when: number, freq: number, dur: number, type: OscillatorType, gain: number, endFreq?: number) {
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, when);
  if (endFreq) o.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), when + dur);
  g.gain.setValueAtTime(0.0001, when);
  g.gain.exponentialRampToValueAtTime(gain, when + 0.005);
  g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
  o.connect(g);
  g.connect(master!);
  o.start(when);
  o.stop(when + dur + 0.05);
}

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

function bell(c: AudioContext, when: number, freq: number, gain: number) {
  tone(c, when, freq, 0.9, "sine", gain);
  tone(c, when, freq * 2.01, 0.6, "sine", gain * 0.4);
  tone(c, when, freq * 3.02, 0.35, "sine", gain * 0.18);
}

function words(n: number, red: boolean): string {
  if (n === 0) return "Zero";
  return `${n}. ${red ? "Red" : "Black"}`;
}

export const rouletteSound = {
  setEnabled(on: boolean) {
    enabled = on;
    if (!on) this.hush();
  },

  // Call from a tap so the browser lets sound and speech start (phones are strict about this).
  unlock() {
    if (!enabled) return;
    context();
    try {
      if ("speechSynthesis" in window) {
        const u = new SpeechSynthesisUtterance(" ");
        u.volume = 0;
        window.speechSynthesis.speak(u);
      }
    } catch {
      // Speech is not available, that is fine.
    }
  },

  hush() {
    try {
      if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
    } catch {
      // Nothing to stop.
    }
  },

  // A chip landing on the felt.
  chip() {
    if (!enabled) return;
    const c = context();
    if (!c) return;
    const t = c.currentTime;
    tone(c, t, 760, 0.07, "triangle", 0.16, 420);
    noise(c, t, 0.04, "bandpass", 2200, 1.2, 0.2);
  },

  // Taking chips off, or clearing the table.
  clear() {
    if (!enabled) return;
    const c = context();
    if (!c) return;
    const t = c.currentTime;
    noise(c, t, 0.18, "bandpass", 1600, 0.9, 0.16, 700);
    tone(c, t, 420, 0.1, "triangle", 0.08, 260);
  },

  // The wheel being set going.
  start() {
    if (!enabled) return;
    const c = context();
    if (!c) return;
    const t = c.currentTime;
    noise(c, t, 0.7, "bandpass", 300, 0.8, 0.2, 2200);
    tone(c, t, 180, 0.5, "sawtooth", 0.04, 520);
  },

  // The ball rolling round the rim while the wheel spins: a soft rumble that fades as the ball slows.
  roll(seconds: number) {
    if (!enabled) return;
    try {
      const c = context();
      if (!c || !noiseBuf || !master) return;
      this.stopRoll();
      const t = c.currentTime;
      const s = c.createBufferSource();
      s.buffer = noiseBuf;
      s.loop = true;
      const f = c.createBiquadFilter();
      f.type = "bandpass";
      f.Q.value = 1.4;
      f.frequency.setValueAtTime(1100, t);
      f.frequency.exponentialRampToValueAtTime(380, t + seconds);
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.22, t + 0.15);
      g.gain.setValueAtTime(0.22, t + seconds * 0.6);
      g.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
      s.connect(f);
      f.connect(g);
      g.connect(master);
      s.start(t, Math.random() * 0.5);
      s.stop(t + seconds + 0.05);
      rollNode = s;
    } catch {
      // No rolling sound, that is fine.
    }
  },

  stopRoll() {
    try {
      rollNode?.stop();
    } catch {
      // Already stopped.
    }
    rollNode = null;
  },

  // The ball clicking over a pocket. Called often, so it limits itself.
  tick() {
    if (!enabled) return;
    const now = typeof performance !== "undefined" ? performance.now() : 0;
    if (now - lastTick < 38) return;
    lastTick = now;
    const c = context();
    if (!c) return;
    const t = c.currentTime;
    tone(c, t, 2300, 0.025, "square", 0.05, 1500);
    noise(c, t, 0.015, "highpass", 4000, 0.7, 0.08);
  },

  // The ball dropping into its pocket.
  drop() {
    if (!enabled) return;
    const c = context();
    if (!c) return;
    const t = c.currentTime;
    [0, 0.1, 0.17, 0.22].forEach((d, i) => tone(c, t + d, 1500 - i * 140, 0.07, "triangle", 0.2 / (i + 1), 900));
    noise(c, t, 0.05, "bandpass", 3000, 1, 0.14);
  },

  win(multiple: number) {
    if (!enabled) return;
    const c = context();
    if (!c) return;
    const t = c.currentTime + 0.15;
    const notes = multiple >= 20 ? [523, 659, 784, 1047, 1319] : multiple >= 5 ? [523, 659, 784, 1047] : [523, 784, 1047];
    notes.forEach((f, i) => bell(c, t + i * 0.1, f, 0.16));
    if (multiple >= 20) noise(c, t, 0.9, "highpass", 5000, 0.6, 0.12);
  },

  lose() {
    if (!enabled) return;
    const c = context();
    if (!c) return;
    const t = c.currentTime + 0.1;
    tone(c, t, 150, 0.35, "sine", 0.2, 80);
  },

  // The croupier calls the number: "Twenty three. Red."
  say(n: number, red: boolean) {
    if (!enabled) return;
    try {
      if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
      const synth = window.speechSynthesis;
      synth.cancel();
      const u = new SpeechSynthesisUtterance(words(n, red));
      const voices = synth.getVoices();
      const v = voices.find((x) => x.lang === "en-GB" && /male|daniel|oliver|arthur/i.test(x.name)) ?? voices.find((x) => x.lang === "en-GB") ?? voices.find((x) => x.lang.startsWith("en"));
      if (v) {
        u.voice = v;
        u.lang = v.lang;
      } else {
        u.lang = "en-GB";
      }
      u.rate = 0.92;
      u.pitch = 0.85;
      u.volume = 1;
      synth.speak(u);
    } catch {
      // Speech is not available, that is fine.
    }
  }
};
