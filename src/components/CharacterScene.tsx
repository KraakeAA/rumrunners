"use client";

import { useEffect, useRef } from "react";
import { CHARACTER_INFO, type Gender } from "@/lib/character";

// The character's own cut scene: a "motion comic". Eight painted panels per character
// (public/images/scenes/jack/jack-01.webp … 08, public/images/scenes/evie/evie-01.webp … 08), each one slowly
// pushed, panned or drifted like a camera move, with rain, lamp and neon flicker, lightning, sound and the
// story typed at the bottom. Played once, straight after the player picks on the character screen.
// All the sound is made here in the browser.

type Move = { from: [number, number, number]; to: [number, number, number] }; // [scale, x %, y %]
type Shot = {
  img: string;
  lines: string[];
  move: Move;
  rain: number; // 0 = indoors, 1 = pouring
  glow?: "lamp" | "neon"; // a flickering light laid over the picture
  fx?: "punch" | "coins" | "slam" | "steps" | "heels" | "music" | "song";
};

const JACK: Shot[] = [
  { img: "jack-01", lines: ["Bermondsey. The same night."], move: { from: [1.02, 0, 0], to: [1.14, 0, -2] }, rain: 1, glow: "lamp" },
  { img: "jack-02", lines: ["Jack Mallory came home from the war", "with a medal, a cough, and nothing else."], move: { from: [1.05, 0, 0], to: [1.22, 4, 6] }, rain: 0, glow: "lamp" },
  { img: "jack-03", lines: ["Ten years humping sacks on the Surrey Docks", "for a few shillings a day."], move: { from: [1.12, 0, 5], to: [1.12, 0, -5] }, rain: 0.4 },
  { img: "jack-04", lines: ["Tonight the foreman docked his wages", "one time too many."], move: { from: [1.04, 0, 0], to: [1.18, 6, 3] }, rain: 0, glow: "lamp" },
  { img: "jack-05", lines: ["Jack broke his jaw,"], move: { from: [1.2, -3, 0], to: [1.06, 0, 0] }, rain: 0, fx: "punch" },
  { img: "jack-06", lines: ["emptied the pay tin,"], move: { from: [1.15, -3, -3], to: [1.05, 2, 2] }, rain: 0, glow: "lamp", fx: "coins" },
  { img: "jack-07", lines: ["and walked out into the rain."], move: { from: [1.02, 0, 2], to: [1.16, 0, -2] }, rain: 1, glow: "lamp", fx: "steps" },
  { img: "jack-08", lines: ["They call him Ace.", "Nobody remembers why. Everybody remembers him."], move: { from: [1.18, 0, 8], to: [1.04, 0, 0] }, rain: 1, glow: "lamp" }
];

const EVIE: Shot[] = [
  { img: "evie-01", lines: ["Soho. The same night."], move: { from: [1.02, 0, 0], to: [1.14, 4, -2] }, rain: 1, glow: "neon" },
  { img: "evie-02", lines: ["Evelyn Hart sang at the Blue Lantern for six years,", "and was paid in compliments."], move: { from: [1.04, 0, 4], to: [1.2, 0, -4] }, rain: 0, fx: "song" },
  { img: "evie-03", lines: ["Between songs she kept the books", "for men who couldn't count."], move: { from: [1.06, -3, 0], to: [1.2, 3, 4] }, rain: 0, glow: "lamp", fx: "music" },
  { img: "evie-04", lines: ["Tonight the money came up short,", "and they blamed the girl who balanced the ledger."], move: { from: [1.16, -6, 0], to: [1.04, 4, 0] }, rain: 0, fx: "slam" },
  { img: "evie-05", lines: ["So Evie took the ledger."], move: { from: [1.04, 0, 0], to: [1.18, 3, -6] }, rain: 0, glow: "lamp" },
  { img: "evie-06", lines: ["Every name. Every debt. Every secret."], move: { from: [1.2, 0, -6], to: [1.2, 0, 6] }, rain: 0, glow: "lamp" },
  { img: "evie-07", lines: ["She walked out into the rain", "owed favours by half of London."], move: { from: [1.02, 0, 2], to: [1.16, 0, -2] }, rain: 1, glow: "neon", fx: "heels" },
  { img: "evie-08", lines: ["They call her Evie.", "The men who underestimated her call her worse."], move: { from: [1.18, 0, 8], to: [1.04, 0, 0] }, rain: 1, glow: "neon" }
];

const FINAL: Record<Gender, string> = { man: "Now he wants the whole river.", woman: "Now she wants the whole city." };
const FOLDER: Record<Gender, string> = { man: "jack", woman: "evie" };

const css = `
.mc{position:fixed;inset:0;z-index:100001;overflow:hidden;background:#000;color:#efe4cc;font:17px/1.6 "Courier Prime",Courier,monospace;-webkit-user-select:none;user-select:none;transition:opacity 1.4s ease}
.mc.closing{opacity:0}
.mc button{font:inherit;color:inherit;cursor:pointer}
.mc-stage{position:absolute;top:0;bottom:0;left:50%;width:min(100vw,66.7vh);transform:translateX(-50%);overflow:hidden;background:#000}
.mc-stage.shake{animation:mcshake .45s cubic-bezier(.36,.07,.19,.97)}
@keyframes mcshake{10%,90%{transform:translate(-51%,1px)}20%,80%{transform:translate(-49%,-2px)}30%,50%,70%{transform:translate(-52%,3px)}40%,60%{transform:translate(-48%,-3px)}}
.mc-shot{position:absolute;inset:0;opacity:0;will-change:opacity,transform}
.mc-shot img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block}
.mc-glow{position:absolute;inset:0;pointer-events:none;mix-blend-mode:screen;opacity:0;transition:opacity 1.2s}
.mc-glow.lamp{background:radial-gradient(ellipse 60% 45% at 30% 20%,rgba(255,180,90,.35),transparent 70%)}
.mc-glow.neon{background:radial-gradient(ellipse 70% 50% at 70% 25%,rgba(90,150,255,.4),transparent 70%)}
.mc canvas{position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none}
.mc-grain{mix-blend-mode:screen;opacity:.08}
.mc-vig{position:absolute;inset:0;pointer-events:none;background:radial-gradient(ellipse at 50% 45%,transparent 50%,rgba(0,0,0,.5) 80%,rgba(0,0,0,.85) 100%)}
.mc-bar{position:absolute;left:0;right:0;height:0;background:#000;z-index:4;transition:height 1.6s ease}
.mc-bar.top{top:0}.mc-bar.bot{bottom:0}
.mc.cine .mc-bar{height:4.5vh}
.mc-flash{position:absolute;inset:0;pointer-events:none;background:#f4f1ea;opacity:0;z-index:5}
.mc-shade{position:absolute;left:0;right:0;bottom:0;height:42%;pointer-events:none;background:linear-gradient(180deg,transparent,rgba(0,0,0,.6) 45%,rgba(0,0,0,.88));z-index:5}
.mc-text{position:absolute;left:0;right:0;bottom:calc(4.5vh + max(18px,env(safe-area-inset-bottom)));padding:0 max(7vw,20px);z-index:6;font-size:clamp(17px,4.6vw,22px);line-height:1.45;text-shadow:0 2px 10px #000,0 0 2px #000}
.mc-text p{margin:0 0 .5em;transition:opacity 1s ease}
.mc-text p.out{opacity:0}
.mc-text .c{opacity:0;transition:opacity .2s}.mc-text .c.v{opacity:1}
.mc-text .caret{display:inline-block;width:.5em;height:1em;margin-left:2px;vertical-align:-.12em;background:#efe4cc;animation:mcblink 1s steps(1) infinite}
@keyframes mcblink{50%{opacity:0}}
.mc-skip{position:absolute;top:calc(4.5vh + max(8px,env(safe-area-inset-top)));right:max(10px,env(safe-area-inset-right));z-index:20;background:rgba(0,0,0,.35);border:1px solid rgba(239,228,204,.25);border-radius:14px;padding:6px 12px;color:#cfc4aa;font:13px/1 system-ui,sans-serif!important;opacity:0;transition:opacity .6s}
.mc-skip.on{opacity:1}
.mc-end{position:absolute;inset:0;z-index:8;display:grid;place-items:center;align-content:end;gap:8px;padding:24px 24px calc(4.5vh + max(28px,env(safe-area-inset-bottom)));text-align:center;opacity:0;pointer-events:none;transition:opacity 1.6s;background:linear-gradient(180deg,transparent 35%,rgba(0,0,0,.7) 70%,rgba(0,0,0,.92))}
.mc-end.on{opacity:1;pointer-events:auto}
.mc-end .nick{font:500 clamp(15px,4.2vw,19px)/1 Oswald,system-ui,sans-serif;letter-spacing:.32em;text-transform:uppercase;color:#d8b453}
.mc-end h1{margin:0;font:400 clamp(36px,10.5vw,64px)/1 Limelight,Georgia,serif;letter-spacing:.03em;color:#f3e6c4;text-shadow:0 0 30px rgba(179,38,30,.45),0 4px 18px #000}
.mc-end .from{color:#b7ad93;font-size:14px}
.mc-end .line{width:min(260px,60vw);height:1px;background:linear-gradient(90deg,transparent,#b3261e,transparent);margin:6px 0}
.mc-btn{min-height:48px;margin-top:10px;padding:12px 30px;border:1px solid #b3261e;border-radius:4px;background:#b3261e;color:#fff!important;font:500 17px/1 Oswald,system-ui,sans-serif!important;letter-spacing:.06em;text-transform:uppercase}
.mc-skip:focus-visible,.mc-btn:focus-visible{outline:2px solid #efe4cc;outline-offset:3px}
@media (prefers-reduced-motion:reduce){.mc *,.mc *::before,.mc *::after{animation:none!important;transition:none!important}}
`;

export default function CharacterScene({ gender, onDone }: { gender: Gender; onDone: () => void }) {
  const root = useRef<HTMLDivElement | null>(null);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;
  const info = CHARACTER_INFO[gender];

  useEffect(() => {
    const host = root.current;
    if (!host) return;
    const el: HTMLDivElement = host;
    const q = <T extends HTMLElement>(c: string) => el.querySelector(`.${c}`) as T;
    const stage = q<HTMLDivElement>("mc-stage");
    const slots = [...el.querySelectorAll<HTMLDivElement>(".mc-shot")];
    const glow = q<HTMLDivElement>("mc-glow");
    const rainCv = q<HTMLCanvasElement>("mc-rain"), grainCv = q<HTMLCanvasElement>("mc-grain");
    const textEl = q<HTMLDivElement>("mc-text"), endEl = q<HTMLDivElement>("mc-end");
    const skipBtn = q<HTMLButtonElement>("mc-skip"), flash = q<HTMLDivElement>("mc-flash"), enterBtn = q<HTMLButtonElement>("mc-enter");
    const rctx = rainCv.getContext("2d")!, gctx = grainCv.getContext("2d")!;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const shots = gender === "man" ? JACK : EVIE;
    const src = (s: Shot) => `/images/scenes/${FOLDER[gender]}/${s.img}.webp`;
    // Load every panel up front so the cuts never wait.
    const loaded = shots.map((s) => {
      const im = new Image();
      im.src = src(s);
      return im.decode ? im.decode().catch(() => {}) : Promise.resolve();
    });

    let alive = true, W = 0, H = 0, DPR = 1, rainLevel = 0, rainTarget = 0, glowKind: Shot["glow"];
    const drops: { x: number; y: number; l: number; v: number; a: number }[] = [];
    const timers: number[] = [];
    const wait = (ms: number) => new Promise<void>((r) => timers.push(window.setTimeout(r, ms)));
    const rnd = (a: number, b: number) => a + Math.random() * (b - a);

    /* ---------- sound ---------- */
    let ac: AudioContext | null = null, master: GainNode | null = null, rainGain: GainNode | null = null, droneGain: GainNode | null = null;
    const noiseBuf = (sec: number) => {
      const b = ac!.createBuffer(1, Math.floor(ac!.sampleRate * sec), ac!.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      return b;
    };
    function startAudio() {
      try {
        const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        ac = new AC();
        master = ac.createGain(); master.gain.value = 0.9; master.connect(ac.destination);
        const n = ac.createBufferSource(); n.buffer = noiseBuf(3); n.loop = true;
        const hp = ac.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 900;
        const lp = ac.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 6000;
        rainGain = ac.createGain(); rainGain.gain.value = 0;
        n.connect(hp); hp.connect(lp); lp.connect(rainGain); rainGain.connect(master); n.start();
        droneGain = ac.createGain(); droneGain.gain.value = 0;
        const dl = ac.createBiquadFilter(); dl.type = "lowpass"; dl.frequency.value = 220;
        (gender === "man" ? [49, 49.5, 73.4] : [58.3, 58.8, 87.3]).forEach((f) => { const o = ac!.createOscillator(); o.type = "sawtooth"; o.frequency.value = f; o.connect(dl); o.start(); });
        dl.connect(droneGain); droneGain.connect(master);
        if (ac.state === "suspended") void ac.resume();
      } catch { ac = null; }
    }
    const fade = (g: GainNode | null, v: number, s: number) => {
      if (!ac || !g) return;
      const t = ac.currentTime; g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(v, t + s);
    };
    const burst = (sec: number, filter: (f: BiquadFilterNode, t: number) => void, env: (g: GainNode, t: number) => void, delay = 0) => {
      if (!ac || !master) return;
      const t = ac.currentTime + delay, s = ac.createBufferSource(); s.buffer = noiseBuf(sec);
      const f = ac.createBiquadFilter(); filter(f, t);
      const g = ac.createGain(); env(g, t);
      s.connect(f); f.connect(g); g.connect(master); s.start(t);
    };
    const key = () => burst(0.04, (f) => { f.type = "bandpass"; f.frequency.value = 1800 + Math.random() * 1400; f.Q.value = 1.2; }, (g, t) => { g.gain.setValueAtTime(0.25, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.04); });
    const thunder = () => burst(4, (f, t) => { f.type = "lowpass"; f.frequency.setValueAtTime(400, t); f.frequency.exponentialRampToValueAtTime(60, t + 3.5); }, (g, t) => { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.9, t + 0.08); g.gain.exponentialRampToValueAtTime(0.001, t + 3.8); });
    function thud(freq = 120, vol = 0.8) {
      if (!ac || !master) return;
      const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain();
      o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(35, t + 0.35);
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
      o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.5);
      burst(0.12, (f) => { f.type = "lowpass"; f.frequency.value = 1400; }, (gg, tt) => { gg.gain.setValueAtTime(0.6, tt); gg.gain.exponentialRampToValueAtTime(0.001, tt + 0.12); });
    }
    function coins() {
      if (!ac || !master) return;
      for (let i = 0; i < 9; i++) {
        const t = ac.currentTime + i * 0.07 + Math.random() * 0.05, o = ac.createOscillator(), g = ac.createGain();
        o.type = "triangle"; o.frequency.value = 2400 + Math.random() * 2200;
        g.gain.setValueAtTime(0.12, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
        o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.2);
      }
    }
    function steps(n: number, heels: boolean) {
      for (let i = 0; i < n; i++) burst(0.08, (f) => { f.type = heels ? "bandpass" : "lowpass"; f.frequency.value = heels ? 2600 : 800; }, (g, t) => { g.gain.setValueAtTime(heels ? 0.45 : 0.7, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.08); }, i * (heels ? 0.42 : 0.56));
    }
    // A few muffled bars from inside: a pub piano for Jack's street, a club tune for Evie.
    function tune(notes: number[], type: OscillatorType, step: number, vol: number) {
      if (!ac || !master) return;
      const t0 = ac.currentTime, lp = ac.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 1400;
      const g = ac.createGain(); g.gain.value = vol; lp.connect(g); g.connect(master);
      notes.forEach((fr, i) => {
        const o = ac!.createOscillator(), e = ac!.createGain(); o.type = type; o.frequency.value = fr;
        const s = t0 + i * step; e.gain.setValueAtTime(0, s); e.gain.linearRampToValueAtTime(1, s + 0.03); e.gain.exponentialRampToValueAtTime(0.001, s + step * 1.6);
        o.connect(e); e.connect(lp); o.start(s); o.stop(s + step * 1.7);
      });
    }
    const SONG = [311, 370, 415, 466, 415, 370, 311, 277, 311, 370, 415, 311, 277, 233];

    /* ---------- rain and film grain, drawn over the panels ---------- */
    function size() {
      DPR = Math.min(2, window.devicePixelRatio || 1);
      W = stage.clientWidth; H = stage.clientHeight;
      for (const c of [rainCv, grainCv]) { c.width = Math.round(W * DPR); c.height = Math.round(H * DPR); }
      drops.length = 0;
      const n = calm ? 50 : Math.round((W * H) / 2200);
      for (let i = 0; i < n; i++) drops.push({ x: rnd(0, W), y: rnd(0, H), l: rnd(12, 26), v: rnd(12, 18), a: rnd(0.12, 0.35) });
    }
    const grainPats = [0, 1, 2, 3, 4, 5].map(() => {
      const s = 96, c = document.createElement("canvas"); c.width = c.height = s;
      const x = c.getContext("2d")!, img = x.createImageData(s, s), d = img.data;
      for (let i = 0; i < d.length; i += 4) { const v = Math.random() * 255; d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255; }
      x.putImageData(img, 0, 0); return gctx.createPattern(c, "repeat")!;
    });
    function draw(now: number) {
      if (!alive) return;
      rainLevel += (rainTarget - rainLevel) * 0.04;
      rctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      rctx.clearRect(0, 0, W, H);
      if (rainLevel > 0.02) {
        rctx.lineWidth = 1.1; rctx.lineCap = "round";
        const count = Math.floor(drops.length * rainLevel);
        for (let i = 0; i < count; i++) {
          const d = drops[i];
          d.y += d.v; d.x -= d.v * 0.16; if (d.y > H + 20) { d.y = -20; d.x = rnd(0, W * 1.2); }
          rctx.strokeStyle = `rgba(200,212,230,${d.a * Math.min(1, rainLevel * 1.4)})`;
          rctx.beginPath(); rctx.moveTo(d.x, d.y); rctx.lineTo(d.x + d.l * 0.16, d.y - d.l); rctx.stroke();
        }
      }
      // the light over the picture: a gas lamp breathes, a neon sign buzzes and now and then cuts out
      if (glowKind === "lamp") glow.style.opacity = String(0.55 + Math.sin(now / 90) * 0.08 + Math.sin(now / 37) * 0.05 + (Math.random() < 0.015 ? -0.3 : 0));
      else if (glowKind === "neon") glow.style.opacity = String(Math.random() < 0.025 ? 0.1 : 0.7 + Math.sin(now / 60) * 0.05);
      gctx.fillStyle = grainPats[(Math.random() * grainPats.length) | 0];
      gctx.save(); gctx.translate((Math.random() * 96) | 0, (Math.random() * 96) | 0); gctx.fillRect(-96, -96, grainCv.width + 96, grainCv.height + 96); gctx.restore();
      requestAnimationFrame(draw);
    }
            /* ---------- the shots ---------- */
    let slot = 0, current: HTMLDivElement | null = null;
    const tf = (m: [number, number, number]) => `scale(${m[0]}) translate(${m[1]}%, ${m[2]}%)`;
    function cut(s: Shot, hold: number) {
      const next = slots[slot]; slot = 1 - slot;
      const img = next.querySelector("img")!;
      img.src = src(s);
      next.getAnimations().forEach((a) => a.cancel());
      next.style.zIndex = "2"; if (current) current.style.zIndex = "1";
      next.animate([{ opacity: 0 }, { opacity: 1 }], { duration: calm ? 300 : 1300, easing: "ease-in-out", fill: "forwards" });
      if (!calm) next.animate([{ transform: tf(s.move.from) }, { transform: tf(s.move.to) }], { duration: hold + 2600, easing: "ease-in-out", fill: "forwards" });
      else next.style.transform = tf(s.move.to);
      const prev = current; current = next;
      if (prev) timers.push(window.setTimeout(() => prev.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, fill: "forwards" }), 1400));
      rainTarget = s.rain; fade(rainGain, 0.05 + s.rain * 0.2, 1.5);
      glowKind = s.glow;
      glow.className = "mc-glow" + (s.glow ? ` ${s.glow}` : "");
      if (!s.glow) glow.style.opacity = "0";
    }
    function lightning(strong: boolean) {
      flash.animate([{ opacity: strong ? 0.7 : 0.4 }, { opacity: 0 }], { duration: strong ? 700 : 500, easing: "ease-out" });
      if (strong && !calm) { stage.classList.remove("shake"); void stage.offsetWidth; stage.classList.add("shake"); }
    }

    /* ---------- the story ---------- */
    class Skip extends Error {}
    let skipped = false;
    const check = () => { if (skipped || !alive) throw new Skip(); };
    const typeTime = (lines: string[]) => lines.reduce((n, l) => n + l.length * 45 + 600, 0);
    async function type(lines: string[]) {
      textEl.innerHTML = "";
      for (const line of lines) {
        check();
        const p = document.createElement("p"); textEl.appendChild(p);
        const caret = document.createElement("span"); caret.className = "caret";
        const chars = [...line].map((ch) => { const s = document.createElement("span"); s.className = "c"; s.textContent = ch; p.appendChild(s); return s; });
        p.appendChild(caret);
        for (const s of chars) {
          check(); s.classList.add("v"); p.insertBefore(caret, s.nextSibling);
          const ch = s.textContent || ""; if (ch.trim()) key();
          await wait(ch === "." ? 340 : ch === "," ? 180 : ch === " " ? 50 : 38);
        }
        caret.remove(); await wait(550);
      }
    }
    async function clearText() {
      [...textEl.children].forEach((p) => p.classList.add("out")); await wait(700); textEl.innerHTML = "";
    }
    async function play() {
      try {
        fade(droneGain, 0.05, 4);
        await Promise.race([Promise.all(loaded), wait(2500)]);
        check();
        el.classList.add("cine");
        await wait(700);
        for (let i = 0; i < shots.length; i++) {
          const s = shots[i];
          const hold = typeTime(s.lines) + 2000;
          cut(s, hold);
          await wait(900); check();
          if (s.fx === "punch") { thud(140, 0.9); lightning(true); thunder(); }
          if (s.fx === "slam") { thud(90, 0.7); lightning(false); }
          if (s.fx === "coins") coins();
          if (s.fx === "steps") steps(7, false);
          if (s.fx === "heels") steps(9, true);
          if (s.fx === "song") tune(SONG, "sawtooth", 0.42, 0.045);
          if (s.fx === "music") tune(SONG.slice(0, 8), "sawtooth", 0.5, 0.025);
          if (i === 0) { await wait(600); lightning(false); timers.push(window.setTimeout(thunder, 400)); }
          await type(s.lines);
          await wait(1500); check();
          if (i < shots.length - 1) await clearText();
        }
        await wait(500); await clearText();
        await type([FINAL[gender]]);
        await wait(1400); check();
        finish();
      } catch (e) { if (!(e instanceof Skip)) console.error(e); }
    }
    function finish() {
      skipBtn.classList.remove("on"); textEl.innerHTML = "";
      const last = shots[shots.length - 1];
      if (skipped) cut(last, 6000);
      fade(rainGain, 0.12, 2); fade(droneGain, 0.04, 2);
      endEl.classList.add("on");
    }

    const onSkip = () => { skipped = true; finish(); };
    const onEnter = () => {
      fade(rainGain, 0, 1.4); fade(droneGain, 0, 1.4);
      el.classList.add("closing");
      timers.push(window.setTimeout(() => doneRef.current(), 1400));
    };
    skipBtn.addEventListener("click", onSkip);
    enterBtn.addEventListener("click", onEnter);
    const ro = new ResizeObserver(size); ro.observe(stage);
    size();

    // The player has just tapped to pick, so sound is allowed straight away.
    startAudio();
    requestAnimationFrame(draw);
    timers.push(window.setTimeout(() => skipBtn.classList.add("on"), 1200));
    void play();

    return () => {
      alive = false;
      timers.forEach((x) => clearTimeout(x));
      ro.disconnect();
      skipBtn.removeEventListener("click", onSkip); enterBtn.removeEventListener("click", onEnter);
      try { void ac?.close(); } catch { /* already closed */ }
      document.body.style.overflow = prevOverflow;
    };
  }, [gender]);

  return (
    <div ref={root} className="mc" role="dialog" aria-label={`${info.name}'s story`}>
      {/* eslint-disable-next-line @next/next/no-page-custom-font */}
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Courier+Prime&family=Limelight&family=Oswald:wght@500;700&display=swap" />
      <style>{css}</style>
      <div className="mc-stage">
        <div className="mc-shot">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img alt="" draggable={false} />
        </div>
        <div className="mc-shot">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img alt="" draggable={false} />
        </div>
        <div className="mc-glow" />
        <canvas className="mc-rain" aria-hidden="true" />
        <canvas className="mc-grain" aria-hidden="true" />
        <div className="mc-vig" />
        <div className="mc-flash" />
        <div className="mc-shade" />
        <div className="mc-bar top" />
        <div className="mc-bar bot" />
        <div className="mc-text" aria-live="polite" />
        <div className="mc-end">
          <div className="nick">&ldquo;{info.nick}&rdquo;</div>
          <h1>{info.name}</h1>
          <div className="line" />
          <div className="from">{info.from}</div>
          <button className="mc-btn mc-enter" type="button">
            Make your name
          </button>
        </div>
      </div>
      <button className="mc-skip" type="button">
        Skip
      </button>
    </div>
  );
}
