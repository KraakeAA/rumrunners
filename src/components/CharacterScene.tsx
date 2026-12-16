"use client";

import { useEffect, useRef } from "react";
import { CHARACTER_INFO, characterSrcs, type Gender } from "@/lib/character";

// The character's own cut scene, played once straight after they are picked on the character screen.
// Jack Mallory gets a wet back street in Bermondsey with the Anchor pub; Evie Hart gets Soho and the
// Blue Lantern club. The character's own picture steps into the lamplight while their story is typed out.
// All the sound is made here in the browser; the only file used is the character's picture.

type Story = {
  place: string;
  before: string[][]; // typed on black, before the street appears
  during: string[][]; // typed at the top while the character stands in the street
  after: string[][]; // typed on black once the street fades
  sign: string; // the glowing sign over the door
  signColour: [number, number, number]; // its light
  wall: string; // brick colour
};

const STORIES: Record<Gender, Story> = {
  man: {
    place: "Bermondsey",
    before: [
      ["Bermondsey. The same night."],
      ["Jack Mallory came home from the war", "with a medal, a cough, and nothing else."],
      ["Ten years humping sacks on the Surrey Docks", "for a few shillings a day."]
    ],
    during: [
      ["Tonight the foreman docked his wages", "one time too many."],
      ["Jack broke his jaw, emptied the pay tin,", "and walked out into the rain."],
      ["By morning, every docker on the river", "knew his name."]
    ],
    after: [["They call him Ace.", "Nobody remembers why. Everybody remembers him."], ["Now he wants the whole river."]],
    sign: "THE ANCHOR",
    signColour: [255, 190, 110],
    wall: "#2a1a14"
  },
  woman: {
    place: "Soho",
    before: [
      ["Soho. The same night."],
      ["Evelyn Hart sang at the Blue Lantern for six years,", "and was paid in compliments."],
      ["Between songs she kept the books", "for men who couldn't count."]
    ],
    during: [
      ["Tonight the money came up short,", "and they blamed the girl who balanced the ledger."],
      ["So Evie took the ledger.", "Every name. Every debt. Every secret."],
      ["She walked out into the rain", "owed favours by half of London."]
    ],
    after: [["They call her Evie.", "The men who underestimated her call her worse."], ["Now she wants the whole city."]],
    sign: "BLUE LANTERN",
    signColour: [120, 170, 255],
    wall: "#1d1a1f"
  }
};

const css = `
.cs{position:fixed;inset:0;z-index:100001;overflow:hidden;background:#000;color:#efe4cc;font:17px/1.6 "Courier Prime",Courier,monospace;-webkit-user-select:none;user-select:none;transition:opacity 1.4s ease}
.cs.closing{opacity:0}
.cs button{font:inherit;color:inherit;cursor:pointer}
.cs canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
.cs-scene{opacity:0;transition:opacity 2.4s ease}
.cs-scene.on{opacity:1}
.cs-grain{pointer-events:none;mix-blend-mode:screen;opacity:.09}
.cs-vig{position:absolute;inset:0;pointer-events:none;background:radial-gradient(ellipse at 50% 45%,transparent 45%,rgba(0,0,0,.55) 80%,rgba(0,0,0,.9) 100%)}
.cs-flash{position:absolute;inset:0;pointer-events:none;background:#cfd8e6;opacity:0;transition:opacity .9s ease-out}
.cs-skip{position:absolute;top:max(14px,env(safe-area-inset-top));right:max(14px,env(safe-area-inset-right));z-index:20;background:none;border:0;padding:12px 10px;color:#8d826c;font:15px/1 system-ui,sans-serif!important;opacity:0;transition:opacity .6s}
.cs-skip.on{opacity:1}
.cs-skip:focus-visible,.cs-btn:focus-visible{outline:2px solid #efe4cc;outline-offset:3px}
.cs-text{position:absolute;left:0;right:0;top:50%;transform:translateY(-50%);padding:0 max(9vw,22px);max-width:640px;margin:0 auto;z-index:5;font-size:clamp(19px,5vw,25px);line-height:1.45;text-shadow:0 2px 12px rgba(0,0,0,.95)}
.cs-text.top{top:max(9vh,56px);transform:none;font-size:clamp(17px,4.4vw,23px)}
.cs-text p{margin:0 0 .9em;transition:opacity 1.1s ease}
.cs-text p.out{opacity:0}
.cs-text .c{opacity:0;transition:opacity .25s}
.cs-text .c.v{opacity:1}
.cs-text .caret{display:inline-block;width:.55em;height:1.05em;margin-left:2px;vertical-align:-.15em;background:#efe4cc;animation:csblink 1s steps(1) infinite}
@keyframes csblink{50%{opacity:0}}
.cs-end{position:absolute;inset:0;z-index:8;display:grid;place-items:center;align-content:end;gap:8px;padding:24px 24px max(9vh,40px);text-align:center;opacity:0;pointer-events:none;transition:opacity 1.6s;background:linear-gradient(180deg,transparent 40%,rgba(0,0,0,.75) 75%,rgba(0,0,0,.92))}
.cs-end.on{opacity:1;pointer-events:auto}
.cs-end .nick{font:500 clamp(16px,4.5vw,20px)/1 Oswald,system-ui,sans-serif;letter-spacing:.3em;text-transform:uppercase;color:#c9a44a}
.cs-end h1{margin:0;font:400 clamp(38px,11vw,72px)/1 Limelight,Georgia,serif;letter-spacing:.03em;color:#efe4cc;text-shadow:0 0 30px rgba(179,38,30,.45),0 4px 18px #000}
.cs-end .from{color:#a99f86;font-size:15px}
.cs-end .line{width:min(260px,60vw);height:1px;background:linear-gradient(90deg,transparent,#b3261e,transparent);margin:6px 0}
.cs-btn{min-height:48px;margin-top:10px;padding:12px 30px;border:1px solid #b3261e;background:#b3261e;color:#fff!important;font:500 17px/1 Oswald,system-ui,sans-serif!important;letter-spacing:.06em;text-transform:uppercase}
@media (prefers-reduced-motion:reduce){.cs *,.cs *::before,.cs *::after{animation:none!important;transition:none!important}}
`;

export default function CharacterScene({ gender, onDone }: { gender: Gender; onDone: () => void }) {
  const root = useRef<HTMLDivElement | null>(null);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;
  const story = STORIES[gender];
  const info = CHARACTER_INFO[gender];

  useEffect(() => {
    const host = root.current;
    if (!host) return;
    const el: HTMLDivElement = host;
    const q = <T extends HTMLElement>(c: string) => el.querySelector(`.${c}`) as T;
    const cv = q<HTMLCanvasElement>("cs-scene"), gr = q<HTMLCanvasElement>("cs-grain");
    const textEl = q<HTMLDivElement>("cs-text"), endEl = q<HTMLDivElement>("cs-end");
    const skipBtn = q<HTMLButtonElement>("cs-skip"), flash = q<HTMLDivElement>("cs-flash"), enterBtn = q<HTMLButtonElement>("cs-enter");
    const ctx = cv.getContext("2d")!, gctx = gr.getContext("2d")!;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    let W = 0, H = 0, DPR = 1, bg: HTMLCanvasElement | null = null, fogTex: HTMLCanvasElement | null = null;
    let showScene = false, alive = true, figureFrom = 0, sceneFrom = 0;
    let lamp = { x: 0, y: 0 }, door = { x: 0, y: 0, w: 0, h: 0 };
    const drops: { x: number; y: number; l: number; v: number; a: number }[] = [];
    const splashes: { x: number; y: number; r: number; a: number }[] = [];
    const timers: number[] = [];
    const wait = (ms: number) => new Promise<void>((r) => timers.push(window.setTimeout(r, ms)));
    const rnd = (a: number, b: number) => a + Math.random() * (b - a);
    const [sr, sg, sb] = story.signColour;

    /* ---------- the character's picture ---------- */
    // The big select-screen picture (portrait, figure fills it), or the smaller panel picture (figure in the middle).
    const figure = new Image();
    let figureCrop: [number, number, number, number] | null = null;
    let figureReady = false;
    const bigSrc = `/images/characters/select/${gender}.webp`;
    const smallSrc = characterSrcs(gender, "unarmed-plain")[0];
    figure.onload = () => {
      figureReady = true;
      const w = figure.naturalWidth, h = figure.naturalHeight;
      figureCrop = figure.src.endsWith(bigSrc) ? [0, 0, w, h] : [w * 0.3, h * 0.05, w * 0.4, h * 0.88];
    };
    figure.onerror = () => {
      if (!figure.src.endsWith(smallSrc)) figure.src = smallSrc;
    };
    figure.src = bigSrc;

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
        const notes = gender === "man" ? [49, 49.5, 73.4] : [58.3, 58.8, 87.3];
        notes.forEach((f) => { const o = ac!.createOscillator(); o.type = "sawtooth"; o.frequency.value = f; o.connect(dl); o.start(); });
        dl.connect(droneGain); droneGain.connect(master);
        if (ac.state === "suspended") void ac.resume();
      } catch { ac = null; }
    }
    const fade = (g: GainNode | null, v: number, s: number) => {
      if (!ac || !g) return;
      const t = ac.currentTime; g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(v, t + s);
    };
    const burst = (sec: number, filter: (f: BiquadFilterNode, t: number) => void, env: (g: GainNode, t: number) => void) => {
      if (!ac || !master) return;
      const t = ac.currentTime, s = ac.createBufferSource(); s.buffer = noiseBuf(sec);
      const f = ac.createBiquadFilter(); filter(f, t);
      const g = ac.createGain(); env(g, t);
      s.connect(f); f.connect(g); g.connect(master); s.start(t);
    };
    const key = () => burst(0.04, (f) => { f.type = "bandpass"; f.frequency.value = 1800 + Math.random() * 1400; f.Q.value = 1.2; }, (g, t) => { g.gain.setValueAtTime(0.35, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.04); });
    const thunder = () => burst(4, (f, t) => { f.type = "lowpass"; f.frequency.setValueAtTime(400, t); f.frequency.exponentialRampToValueAtTime(60, t + 3.5); }, (g, t) => { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.9, t + 0.08); g.gain.exponentialRampToValueAtTime(0.001, t + 3.8); });
    // Footsteps on wet stone as the character walks into the light.
    function steps(n: number) {
      for (let i = 0; i < n; i++) {
        timers.push(window.setTimeout(() => burst(0.09, (f) => { f.type = "lowpass"; f.frequency.value = gender === "woman" ? 2600 : 900; }, (g, t) => { g.gain.setValueAtTime(gender === "woman" ? 0.5 : 0.7, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.09); }), i * (gender === "woman" ? 420 : 560)));
      }
    }
    // A few bars from inside: an old pub piano for Jack, a muted club trumpet line for Evie.
    function musicFromInside() {
      if (!ac || !master) return;
      const t0 = ac.currentTime, lp = ac.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 1100;
      const g = ac.createGain(); g.gain.value = 0.05; lp.connect(g); g.connect(master);
      const tune = gender === "man" ? [262, 330, 392, 330, 294, 349, 440, 349, 262, 330, 392, 523] : [311, 370, 415, 466, 415, 370, 311, 277, 311, 370, 415, 311];
      tune.forEach((fr, i) => {
        const o = ac!.createOscillator(), e = ac!.createGain(); o.type = gender === "man" ? "triangle" : "sawtooth"; o.frequency.value = fr;
        const s = t0 + i * 0.42; e.gain.setValueAtTime(0, s); e.gain.linearRampToValueAtTime(1, s + 0.02); e.gain.exponentialRampToValueAtTime(0.001, s + 0.4);
        o.connect(e); e.connect(lp); o.start(s); o.stop(s + 0.42);
      });
    }

    /* ---------- the back street ---------- */
    function build() {
      const w = Math.round(W * DPR), h = Math.round(H * DPR);
      bg = document.createElement("canvas"); bg.width = w; bg.height = h;
      const b = bg.getContext("2d")!; b.scale(DPR, DPR);
      const hz = H * 0.5, vx = W * 0.5; // the vanishing point, far down the street
      // night sky between the roofs
      let g = b.createLinearGradient(0, 0, 0, hz); g.addColorStop(0, "#04060a"); g.addColorStop(1, "#141b25"); b.fillStyle = g; b.fillRect(0, 0, W, H);
      // the far end of the street: a row of dark houses with a few lit windows
      b.fillStyle = "#0d1118"; b.fillRect(vx - W * 0.16, hz - H * 0.18, W * 0.32, H * 0.18);
      for (let i = 0; i < 9; i++) { b.fillStyle = Math.random() < 0.5 ? "rgba(232,180,90,.5)" : "rgba(20,24,30,1)"; b.fillRect(vx - W * 0.14 + i * W * 0.032, hz - H * 0.12 + (i % 2) * H * 0.05, 4, 6); }
      // brick walls on both sides, running away to the vanishing point
      const wall = (side: -1 | 1) => {
        const xEdge = side < 0 ? 0 : W, xNear = vx + side * W * 0.16;
        b.fillStyle = story.wall;
        b.beginPath(); b.moveTo(xEdge, -H * 0.1); b.lineTo(xNear, hz - H * 0.22); b.lineTo(xNear, hz + H * 0.02); b.lineTo(xEdge, H * 0.98); b.closePath(); b.fill();
        // courses of brick: lines running to the vanishing point
        b.strokeStyle = "rgba(0,0,0,.35)"; b.lineWidth = 1;
        for (let r = 0; r < 26; r++) {
          const t = r / 26, y0 = -H * 0.1 + t * (H * 1.08), y1 = hz - H * 0.22 + t * (H * 0.24);
          b.beginPath(); b.moveTo(xEdge, y0); b.lineTo(xNear, y1); b.stroke();
        }
        // shade the wall darker towards the far end
        g = b.createLinearGradient(xEdge, 0, xNear, 0); g.addColorStop(0, "rgba(0,0,0,.15)"); g.addColorStop(1, "rgba(0,0,0,.75)");
        b.fillStyle = g; b.beginPath(); b.moveTo(xEdge, -H * 0.1); b.lineTo(xNear, hz - H * 0.22); b.lineTo(xNear, hz + H * 0.02); b.lineTo(xEdge, H * 0.98); b.closePath(); b.fill();
      };
      wall(-1); wall(1);
      // the wet cobbles
      g = b.createLinearGradient(0, hz, 0, H); g.addColorStop(0, "#11151b"); g.addColorStop(1, "#05070a"); b.fillStyle = g;
      b.beginPath(); b.moveTo(vx - W * 0.16, hz + H * 0.02); b.lineTo(vx + W * 0.16, hz + H * 0.02); b.lineTo(W, H * 0.98); b.lineTo(W, H); b.lineTo(0, H); b.lineTo(0, H * 0.98); b.closePath(); b.fill();
      b.strokeStyle = "rgba(200,210,225,.05)";
      for (let r = 1; r < 14; r++) { const y = hz + H * 0.02 + r * r * (H * 0.0027); b.beginPath(); b.moveTo(0, y); b.lineTo(W, y); b.stroke(); }
      for (let i = 0; i < 70; i++) { const y = rnd(hz + H * 0.06, H), x = rnd(0, W); b.fillStyle = "rgba(170,190,215,.05)"; b.fillRect(x, y, rnd(6, 18), 2); }
      // the door on the left wall, with its window and the glowing sign above
      door = { x: W * 0.06, y: H * 0.4, w: W * 0.12, h: H * 0.34 };
      b.fillStyle = "#0a0706"; b.fillRect(door.x, door.y, door.w, door.h);
      b.fillStyle = `rgba(${sr},${sg},${sb},.35)`; b.fillRect(door.x + door.w * 0.18, door.y + door.h * 0.1, door.w * 0.64, door.h * 0.3);
      b.fillStyle = "#0a0706"; b.fillRect(door.x + door.w * 0.49, door.y + door.h * 0.1, 2, door.h * 0.3);
      // the lamp on the right
      const lx = W * 0.82, lb = H * 0.86, lt = lb - H * 0.5;
              b.fillStyle = "#07090a"; b.fillRect(lx - 3, lt, 6, H * 0.5); b.fillRect(lx - 9, lb - 8, 18, 8);
      b.beginPath(); b.moveTo(lx - 14, lt); b.lineTo(lx + 14, lt); b.lineTo(lx + 9, lt - 30); b.lineTo(lx - 9, lt - 30); b.fill();
      b.beginPath(); b.moveTo(lx - 13, lt - 30); b.lineTo(lx, lt - 44); b.lineTo(lx + 13, lt - 30); b.fill();
      lamp = { x: lx, y: lt - 15 };
      // fog
      fogTex = document.createElement("canvas"); fogTex.width = 512; fogTex.height = 256; const f = fogTex.getContext("2d")!;
      for (let i = 0; i < 30; i++) { const r = rnd(36, 70), fx = rnd(r, 512 - r), fy = rnd(r, 256 - r), gg = f.createRadialGradient(fx, fy, 0, fx, fy, r); gg.addColorStop(0, "rgba(150,165,185,.14)"); gg.addColorStop(1, "rgba(150,165,185,0)"); f.fillStyle = gg; f.fillRect(0, 0, 512, 256); }
      drops.length = 0; const n = calm ? 60 : Math.round((W * H) / 2400);
      for (let i = 0; i < n; i++) drops.push({ x: rnd(0, W), y: rnd(0, H), l: rnd(10, 24), v: rnd(11, 17), a: rnd(0.12, 0.35) });
    }
    function size() {
      DPR = Math.min(2, window.devicePixelRatio || 1);
      W = el.clientWidth; H = el.clientHeight;
      for (const c of [cv, gr]) { c.width = Math.round(W * DPR); c.height = Math.round(H * DPR); }
      build();
    }
    const grainPats = [0, 1, 2, 3, 4, 5].map(() => {
      const s = 96, c = document.createElement("canvas"); c.width = c.height = s;
      const x = c.getContext("2d")!, img = x.createImageData(s, s), d = img.data;
      for (let i = 0; i < d.length; i += 4) { const v = Math.random() * 255; d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255; }
      x.putImageData(img, 0, 0); return gctx.createPattern(c, "repeat")!;
    });

    function draw(now: number) {
      if (!alive) return;
      const t = now / 1000;
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      if (showScene && bg && fogTex) {
        // a slow push into the street
        const k = calm ? 1 : 1 + Math.min(1, (now - sceneFrom) / 30000) * 0.08;
        ctx.save(); ctx.translate(W * 0.5, H * 0.62); ctx.scale(k, k); ctx.translate(-W * 0.5, -H * 0.62);
        ctx.drawImage(bg, 0, 0, W, H);
        // the sign over the door, buzzing
        const buzz = gender === "woman" ? (Math.random() < 0.03 ? 0.35 : 1) : 0.9 + Math.sin(t * 9) * 0.05;
        const sx = door.x + door.w / 2, sy = door.y - H * 0.05;
        let g = ctx.createRadialGradient(sx, sy, 0, sx, sy, W * 0.3);
        g.addColorStop(0, `rgba(${sr},${sg},${sb},${0.35 * buzz})`); g.addColorStop(1, `rgba(${sr},${sg},${sb},0)`);
        ctx.fillStyle = g; ctx.fillRect(sx - W * 0.3, sy - W * 0.3, W * 0.6, W * 0.6);
        ctx.font = `700 ${Math.max(12, Math.round(W * 0.032))}px Oswald, Impact, sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.shadowColor = `rgba(${sr},${sg},${sb},${buzz})`; ctx.shadowBlur = 16;
        ctx.fillStyle = `rgba(${Math.min(255, sr + 40)},${Math.min(255, sg + 40)},${Math.min(255, sb + 40)},${0.95 * buzz})`;
        // kept clear of the screen's edge on a narrow phone
        const half = ctx.measureText(story.sign).width / 2 + 10;
        ctx.fillText(story.sign, Math.max(sx, half), sy); ctx.shadowBlur = 0;
        // light from the door spilling onto the cobbles
        ctx.save(); ctx.translate(sx + door.w * 0.6, door.y + door.h + H * 0.04); ctx.scale(1, 0.25);
        g = ctx.createRadialGradient(0, 0, 0, 0, 0, W * 0.3); g.addColorStop(0, `rgba(${sr},${sg},${sb},${0.22 * buzz})`); g.addColorStop(1, `rgba(${sr},${sg},${sb},0)`);
        ctx.fillStyle = g; ctx.fillRect(-W * 0.3, -W * 0.3, W * 0.6, W * 0.6); ctx.restore();
        // the gas lamp, flickering, with its pool of light
        const fl = 0.82 + Math.sin(t * 13) * 0.05 + Math.sin(t * 31) * 0.04 + (Math.random() < 0.02 ? -0.25 : 0);
        g = ctx.createRadialGradient(lamp.x, lamp.y, 0, lamp.x, lamp.y, H * 0.36);
        g.addColorStop(0, `rgba(255,196,110,${0.5 * fl})`); g.addColorStop(0.25, `rgba(255,170,80,${0.14 * fl})`); g.addColorStop(1, "rgba(255,170,80,0)");
        ctx.fillStyle = g; ctx.fillRect(lamp.x - H * 0.36, lamp.y - H * 0.36, H * 0.72, H * 0.72);
        ctx.fillStyle = `rgba(255,226,170,${fl})`; ctx.fillRect(lamp.x - 6, lamp.y - 8, 12, 16);
        // the light the character stands in, in the middle of the street
        const fx = W * 0.5, footY = H * 0.9;
        ctx.save(); ctx.translate(fx, footY); ctx.scale(1, 0.22);
        g = ctx.createRadialGradient(0, 0, 0, 0, 0, W * 0.32); g.addColorStop(0, `rgba(255,200,130,${0.3 * fl})`); g.addColorStop(1, "rgba(255,200,130,0)");
        ctx.fillStyle = g; ctx.fillRect(-W * 0.32, -W * 0.32, W * 0.64, W * 0.64); ctx.restore();
        // fog drifting across, behind the character
        const fw = W * 1.4, fo = (t * 14) % fw;
        ctx.globalAlpha = 0.8; ctx.drawImage(fogTex, -fo, H * 0.3, fw, H * 0.4); ctx.drawImage(fogTex, fw - fo, H * 0.3, fw, H * 0.4); ctx.globalAlpha = 1;
        // the character steps out of the dark and into the light
        if (figureReady && figureCrop && figureFrom > 0) {
          const p = calm ? 1 : Math.min(1, (now - figureFrom) / 3200);
          const ease = 1 - Math.pow(1 - p, 3);
          const fh = Math.min(H * 0.66, W * 1.15), fwid = fh * (figureCrop[2] / figureCrop[3]);
          const grow = 0.9 + 0.1 * ease; // walking a few steps closer
          const dh = fh * grow, dw = fwid * grow;
          ctx.save();
          ctx.globalAlpha = ease;
          // a shadow on the wet ground under the feet
          ctx.save(); ctx.translate(fx, footY); ctx.scale(1, 0.12);
          g = ctx.createRadialGradient(0, 0, 0, 0, 0, dw * 0.45); g.addColorStop(0, "rgba(0,0,0,.7)"); g.addColorStop(1, "rgba(0,0,0,0)");
          ctx.fillStyle = g; ctx.fillRect(-dw * 0.5, -dw * 0.5, dw, dw); ctx.restore();
          // dim the figure a touch so it sits in the night, then light it as it arrives
          ctx.filter = `brightness(${0.55 + 0.4 * ease}) contrast(1.05)`;
          ctx.drawImage(figure, figureCrop[0], figureCrop[1], figureCrop[2], figureCrop[3], fx - dw / 2, footY - dh, dw, dh);
          ctx.filter = "none";
          // a faint reflection in the puddles
          ctx.globalAlpha = ease * 0.12; ctx.save(); ctx.translate(0, footY * 2); ctx.scale(1, -1);
          ctx.drawImage(figure, figureCrop[0], figureCrop[1], figureCrop[2], figureCrop[3], fx - dw / 2, footY - dh, dw, dh); ctx.restore();
          ctx.restore();
        }
        // splashes on the cobbles
        if (!calm && Math.random() < 0.6) splashes.push({ x: rnd(0, W), y: rnd(H * 0.62, H), r: 1, a: 0.3 });
        ctx.lineWidth = 1;
        for (let i = splashes.length - 1; i >= 0; i--) {
          const s = splashes[i]; s.r += 0.4; s.a -= 0.01;
          if (s.a <= 0) { splashes.splice(i, 1); continue; }
          ctx.strokeStyle = `rgba(170,190,210,${s.a})`; ctx.beginPath(); ctx.ellipse(s.x, s.y, s.r * 2.2, s.r * 0.5, 0, 0, 7); ctx.stroke();
        }
        ctx.restore();
        // rain in front of everything
        ctx.lineWidth = 1.1; ctx.lineCap = "round";
        for (const d of drops) {
          d.y += d.v; d.x -= d.v * 0.18; if (d.y > H) { d.y = -20; d.x = rnd(0, W * 1.2); }
          ctx.strokeStyle = `rgba(190,205,225,${d.a})`; ctx.beginPath(); ctx.moveTo(d.x, d.y); ctx.lineTo(d.x + d.l * 0.18, d.y - d.l); ctx.stroke();
        }
      } else { ctx.fillStyle = "#000"; ctx.fillRect(0, 0, W, H); }
      gctx.fillStyle = grainPats[(Math.random() * grainPats.length) | 0];
      gctx.save(); gctx.translate((Math.random() * 96) | 0, (Math.random() * 96) | 0); gctx.fillRect(-96, -96, gr.width + 96, gr.height + 96); gctx.restore();
      requestAnimationFrame(draw);
    }

    /* ---------- the story ---------- */
    class Skip extends Error {}
    let skipped = false;
    const check = () => { if (skipped || !alive) throw new Skip(); };
    async function type(lines: string[], top = false) {
      textEl.className = "cs-text" + (top ? " top" : ""); textEl.innerHTML = "";
      for (const line of lines) {
        check();
        const p = document.createElement("p"); textEl.appendChild(p);
        const caret = document.createElement("span"); caret.className = "caret";
        const chars = [...line].map((ch) => { const s = document.createElement("span"); s.className = "c"; s.textContent = ch; p.appendChild(s); return s; });
        p.appendChild(caret);
        for (const s of chars) {
          check(); s.classList.add("v"); p.insertBefore(caret, s.nextSibling);
          const ch = s.textContent || ""; if (ch.trim()) key();
          await wait(ch === "." ? 380 : ch === "," ? 200 : ch === " " ? 55 : 40);
        }
        caret.remove(); await wait(600);
      }
      await wait(1700); check();
      [...textEl.children].forEach((p) => p.classList.add("out")); await wait(1100); textEl.innerHTML = "";
    }
    async function play() {
      try {
        fade(droneGain, 0.06, 4);
        await wait(900);
        for (const block of story.before) await type(block);
        check();
        showScene = true; sceneFrom = performance.now(); cv.classList.add("on"); fade(rainGain, 0.22, 3);
        await wait(1600); musicFromInside();
        await wait(1200); check();
        figureFrom = performance.now(); steps(6);
        await wait(2800);
        for (let i = 0; i < story.during.length; i++) {
          await type(story.during[i], true);
          if (i === 0) { check(); flash.style.transition = "none"; flash.style.opacity = "0.5"; await wait(60); flash.style.transition = ""; flash.style.opacity = "0"; await wait(350); thunder(); }
        }
        check();
        cv.classList.remove("on"); fade(rainGain, 0.06, 3); await wait(2000); showScene = false;
        for (const block of story.after) await type(block);
        finish();
      } catch (e) { if (!(e instanceof Skip)) console.error(e); }
    }
    function finish() {
      skipBtn.classList.remove("on"); textEl.innerHTML = "";
      showScene = true; if (!figureFrom) figureFrom = performance.now(); if (!sceneFrom) sceneFrom = performance.now();
      cv.classList.add("on"); fade(rainGain, 0.12, 2); fade(droneGain, 0.04, 2);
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
    const ro = new ResizeObserver(size); ro.observe(el);
    size();

    // The player has just tapped to pick, so sound is allowed straight away.
    startAudio();
    requestAnimationFrame(draw);
    requestAnimationFrame(() => skipBtn.classList.add("on"));
    void play();

    return () => {
      alive = false;
      timers.forEach((x) => clearTimeout(x));
      ro.disconnect();
      skipBtn.removeEventListener("click", onSkip); enterBtn.removeEventListener("click", onEnter);
      try { void ac?.close(); } catch { /* already closed */ }
      document.body.style.overflow = prevOverflow;
    };
  }, [gender, story]);

  return (
    <div ref={root} className="cs" role="dialog" aria-label={`${info.name}'s story`}>
      {/* eslint-disable-next-line @next/next/no-page-custom-font */}
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Courier+Prime&family=Limelight&family=Oswald:wght@500;700&display=swap" />
      <style>{css}</style>
      <canvas className="cs-scene" aria-hidden="true" />
      <canvas className="cs-grain" aria-hidden="true" />
      <div className="cs-vig" />
      <div className="cs-flash" />
      <button className="cs-skip" type="button">
        Skip
      </button>
      <div className="cs-text" aria-live="polite" />
      <div className="cs-end">
        <div className="nick">&ldquo;{info.nick}&rdquo;</div>
        <h1>{info.name}</h1>
        <div className="line" />
        <div className="from">{info.from}</div>
        <button className="cs-btn cs-enter" type="button">
          Make your name
        </button>
      </div>
    </div>
  );
}
