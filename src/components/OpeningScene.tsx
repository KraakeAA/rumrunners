"use client";

import { useEffect, useRef, useState } from "react";

// The opening scene: typed story lines, a rainy night on the London docks, and a newspaper spinning in.
// It plays once for every player who has not seen it (new players, and everyone after a reset), and can be skipped.
// All the sound is made here in the browser; there are no sound or picture files.

const css = `
.op{position:fixed;inset:0;z-index:100000;overflow:hidden;background:#000;color:#efe4cc;font:17px/1.6 "Courier Prime",Courier,monospace;-webkit-user-select:none;user-select:none;transition:opacity 1.4s ease}
.op.closing{opacity:0}
.op button{font:inherit;color:inherit;cursor:pointer}
.op canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
.op-scene{opacity:0;transition:opacity 2.2s ease}
.op-scene.on{opacity:1}
.op-grain{pointer-events:none;mix-blend-mode:screen;opacity:.09}
.op-vig{position:absolute;inset:0;pointer-events:none;background:radial-gradient(ellipse at 50% 45%,transparent 45%,rgba(0,0,0,.55) 80%,rgba(0,0,0,.9) 100%)}
.op-flick{position:absolute;inset:0;pointer-events:none;background:#fff;opacity:0}
.op-flash{position:absolute;inset:0;pointer-events:none;background:#cfd8e6;opacity:0;transition:opacity .9s ease-out}
.op-skip{position:absolute;top:max(14px,env(safe-area-inset-top));right:max(14px,env(safe-area-inset-right));z-index:20;background:none;border:0;padding:12px 10px;color:#8d826c;font:15px/1 system-ui,sans-serif!important;opacity:0;transition:opacity .6s}
.op-skip.on{opacity:1}
.op-skip:focus-visible,.op-btn:focus-visible{outline:2px solid #efe4cc;outline-offset:3px}
.op-text{position:absolute;left:0;right:0;top:50%;transform:translateY(-50%);padding:0 max(9vw,22px);max-width:640px;margin:0 auto;z-index:5;font-size:clamp(19px,5vw,25px);line-height:1.45;text-shadow:0 2px 12px rgba(0,0,0,.9)}
.op-text.low{top:auto;bottom:max(13vh,90px);transform:none}
.op-text p{margin:0 0 .9em;transition:opacity 1.1s ease}
.op-text p.out{opacity:0}
.op-text .c{opacity:0;transition:opacity .25s}
.op-text .c.v{opacity:1}
.op-text .caret{display:inline-block;width:.55em;height:1.05em;margin-left:2px;vertical-align:-.15em;background:#efe4cc;animation:opblink 1s steps(1) infinite}
@keyframes opblink{50%{opacity:0}}
.op-paper{position:absolute;left:50%;top:50%;z-index:6;width:min(84vw,420px);padding:18px 18px 22px;color:#1b1712;background:radial-gradient(ellipse at 30% 20%,#efe6cf,#d9caa6 70%,#c4b088);box-shadow:0 30px 80px rgba(0,0,0,.8),inset 0 0 40px rgba(90,60,20,.35);transform:translate(-50%,-50%) rotate(-4deg) scale(0);opacity:0;font-family:Georgia,serif;line-height:1.3}
.op-paper.spin{animation:opspin 1.5s cubic-bezier(.2,.7,.25,1) forwards}
.op-paper.gone{transition:opacity 1s,transform 1s;opacity:0!important;transform:translate(-50%,-46%) rotate(-4deg) scale(1.08)!important;animation:none}
@keyframes opspin{0%{transform:translate(-50%,-50%) rotate(-1080deg) scale(.05);opacity:1}100%{transform:translate(-50%,-50%) rotate(-4deg) scale(1);opacity:1}}
.op-paper .mast{display:flex;justify-content:space-between;font:11px/1.2 Georgia,serif;border-bottom:1px solid #1b1712;padding-bottom:5px}
.op-paper h2{margin:8px 0 2px;font:700 clamp(20px,5.5vw,26px)/1 Georgia,serif;text-align:center;color:#1b1712}
.op-paper .rule{height:3px;border-top:1px solid #1b1712;border-bottom:1px solid #1b1712;margin:6px 0 10px}
.op-paper h3{margin:0;font:700 clamp(40px,12vw,58px)/.92 Oswald,Impact,sans-serif;text-transform:uppercase;text-align:center;color:#1b1712}
.op-paper .sub{margin:10px 0 12px;font:italic 16px/1.25 Georgia,serif;text-align:center}
.op-paper .cols{display:grid;grid-template-columns:1fr 1fr;gap:12px;font:11.5px/1.35 Georgia,serif;text-align:justify;hyphens:auto}
.op-paper .cols p{margin:0}
.op-end{position:absolute;inset:0;z-index:8;display:grid;place-items:center;align-content:center;gap:10px;padding:24px;text-align:center;opacity:0;pointer-events:none;transition:opacity 1.6s}
.op-end.on{opacity:1;pointer-events:auto}
.op-end h1{margin:0;font:400 clamp(42px,13vw,88px)/1 Limelight,Georgia,serif;letter-spacing:.04em;color:#efe4cc;text-shadow:0 0 30px rgba(179,38,30,.45),0 4px 18px #000}
.op-end .cities{color:#8d826c;font-size:15px}
.op-end .line{width:min(260px,60vw);height:1px;background:linear-gradient(90deg,transparent,#b3261e,transparent);margin:8px 0}
.op-btn{min-height:48px;margin-top:14px;padding:12px 30px;border:1px solid #b3261e;background:#b3261e;color:#fff!important;font:500 17px/1 Oswald,system-ui,sans-serif!important;letter-spacing:.06em;text-transform:uppercase}
.op-start{position:absolute;inset:0;z-index:10;display:grid;place-items:center;align-content:center;gap:16px;padding:24px;text-align:center;background:#000;transition:opacity 1s}
.op-start.out{opacity:0;pointer-events:none}
.op-start .mark{font:400 clamp(30px,9vw,48px)/1 Limelight,Georgia,serif;letter-spacing:.05em}
.op-start p{margin:0;color:#8d826c;font:15px/1.5 system-ui,sans-serif}
@media (prefers-reduced-motion:reduce){.op *,.op *::before,.op *::after{animation:none!important;transition:none!important}}
`;

export default function OpeningScene() {
  const [show, setShow] = useState(false);
  const [closing, setClosing] = useState(false);
  const root = useRef<HTMLDivElement | null>(null);

  // Only players who have not seen it yet are shown it.
  useEffect(() => {
    fetch("/api/intro", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.show) setShow(true);
      })
      .catch(() => {});
    // Anywhere in the game can play it again (the Guide has a button): window.dispatchEvent(new Event("rr:opening")).
    const replay = () => {
      setClosing(false);
      setShow(true);
    };
    window.addEventListener("rr:opening", replay);
    return () => window.removeEventListener("rr:opening", replay);
  }, []);

  useEffect(() => {
    if (!show || !root.current) return;
    const el = root.current;
    const q = <T extends HTMLElement>(c: string) => el.querySelector(`.${c}`) as T;
    const cv = q<HTMLCanvasElement>("op-scene"), gr = q<HTMLCanvasElement>("op-grain");
    const textEl = q<HTMLDivElement>("op-text"), paper = q<HTMLDivElement>("op-paper"), endEl = q<HTMLDivElement>("op-end");
    const skipBtn = q<HTMLButtonElement>("op-skip"), flick = q<HTMLDivElement>("op-flick"), flash = q<HTMLDivElement>("op-flash");
    const startEl = q<HTMLDivElement>("op-start"), goBtn = q<HTMLButtonElement>("op-go"), enterBtn = q<HTMLButtonElement>("op-enter");
    const ctx = cv.getContext("2d")!, gctx = gr.getContext("2d")!;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    let W = 0, H = 0, DPR = 1, bg: HTMLCanvasElement | null = null, fogTex: HTMLCanvasElement | null = null;
    let showScene = false, zoomFrom = 0, boatX = -0.2, running = false, alive = true;
    let lamp = { x: 0, y: 0, foot: 0 };
    const t0 = performance.now();
    const drops: { x: number; y: number; l: number; v: number; a: number }[] = [];
    const ripples: { x: number; y: number; r: number; a: number }[] = [];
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
        [55, 55.6, 82.4].forEach((f) => { const o = ac!.createOscillator(); o.type = "sawtooth"; o.frequency.value = f; o.connect(dl); o.start(); });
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
    const whoosh = () => burst(1.6, (f, t) => { f.type = "bandpass"; f.Q.value = 0.8; f.frequency.setValueAtTime(300, t); f.frequency.exponentialRampToValueAtTime(2500, t + 1.3); }, (g, t) => { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.35, t + 1.1); g.gain.exponentialRampToValueAtTime(0.001, t + 1.6); });
    function horn() {
      if (!ac || !master) return;
      const t = ac.currentTime, g = ac.createGain(), f = ac.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 500;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.12, t + 0.6); g.gain.setValueAtTime(0.12, t + 2); g.gain.linearRampToValueAtTime(0, t + 3.2);
      [98, 98.8, 147].forEach((fr) => { const o = ac!.createOscillator(); o.type = "sawtooth"; o.frequency.value = fr; o.connect(f); o.start(t); o.stop(t + 3.3); });
      f.connect(g); g.connect(master);
    }
    function thud() {
      if (!ac || !master) return;
      const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain();
      o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.4);
      g.gain.setValueAtTime(0.6, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
      o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.5);
    }

    /* ---------- the docks at night ---------- */
    function build() {
      const w = Math.round(W * DPR), h = Math.round(H * DPR);
      bg = document.createElement("canvas"); bg.width = w; bg.height = h;
      const b = bg.getContext("2d")!; b.scale(DPR, DPR);
      const hz = H * 0.56;
      let g = b.createLinearGradient(0, 0, 0, hz); g.addColorStop(0, "#05080c"); g.addColorStop(1, "#1d2733"); b.fillStyle = g; b.fillRect(0, 0, W, hz);
      // the far bank: warehouses, chimneys, a great dome and the dock cranes
      b.fillStyle = "#121a23"; let x = 0;
      while (x < W) { const bw = rnd(18, 46), bh = rnd(18, 70); b.fillRect(x, hz - bh, bw, bh); if (Math.random() < 0.35) b.fillRect(x + bw * 0.3, hz - bh - rnd(8, 22), 3, 22); x += bw; }
      const dx = W * 0.64, dy = hz - 78; b.fillStyle = "#0f161e";
      b.fillRect(dx - 34, dy + 18, 68, 60); b.beginPath(); b.ellipse(dx, dy + 20, 30, 30, 0, Math.PI, 0); b.fill(); b.fillRect(dx - 3, dy - 22, 6, 16);
      b.beginPath(); b.arc(dx, dy - 24, 4, 0, 7); b.fill();
      b.strokeStyle = "#0d131a"; b.lineWidth = 3;
      [[0.82, 96], [0.9, 120]].forEach(([cx, ch]) => { const X = W * cx; b.beginPath(); b.moveTo(X, hz); b.lineTo(X, hz - ch); b.lineTo(X - 60, hz - ch + 14); b.moveTo(X, hz - ch); b.lineTo(X + 22, hz - ch + 6); b.moveTo(X - 50, hz - ch + 12); b.lineTo(X - 50, hz - ch + 48); b.stroke(); });
      for (let i = 0; i < 70; i++) { b.fillStyle = Math.random() < 0.7 ? "rgba(232,180,90,.55)" : "rgba(200,210,230,.35)"; b.fillRect(rnd(0, W), hz - rnd(6, 60), 2, 2); }
      g = b.createLinearGradient(0, hz - 90, 0, hz + 10); g.addColorStop(0, "rgba(60,75,92,0)"); g.addColorStop(1, "rgba(60,75,92,.55)"); b.fillStyle = g; b.fillRect(0, hz - 90, W, 100);
      // the river
      g = b.createLinearGradient(0, hz, 0, H); g.addColorStop(0, "#17202b"); g.addColorStop(1, "#030507"); b.fillStyle = g; b.fillRect(0, hz, W, H - hz);
      for (let i = 0; i < 120; i++) { const y = rnd(hz, H), a = (1 - (y - hz) / (H - hz)) * 0.18; b.fillStyle = `rgba(150,170,190,${a})`; b.fillRect(rnd(0, W), y, rnd(10, 60), 1); }
      // the quay in the foreground, wet stone catching the light
      const qy = H * 0.8;
      g = b.createLinearGradient(0, qy, 0, H); g.addColorStop(0, "#16181b"); g.addColorStop(1, "#060708"); b.fillStyle = g;
      b.beginPath(); b.moveTo(0, qy - 14); b.lineTo(W, qy + 6); b.lineTo(W, H); b.lineTo(0, H); b.fill();
      b.strokeStyle = "rgba(200,210,225,.16)"; b.lineWidth = 1.5; b.beginPath(); b.moveTo(0, qy - 14); b.lineTo(W, qy + 6); b.stroke();
      b.strokeStyle = "rgba(255,255,255,.035)"; b.lineWidth = 1;
      for (let r = 1; r < 9; r++) { const y = qy - 14 + r * r * 3.2; b.beginPath(); b.moveTo(0, y); b.lineTo(W, y + 20 * (1 - r / 12)); b.stroke(); }
      for (let i = 0; i < 40; i++) { const y = rnd(qy, H), xx = rnd(0, W); b.beginPath(); b.moveTo(xx, y); b.lineTo(xx, y + rnd(4, 12)); b.stroke(); }
      // stacked crates with stencilled labels, and a mooring post
      const crate = (cx: number, cy: number, s: number, label: string) => {
        b.fillStyle = "#1a140d"; b.fillRect(cx, cy, s, s * 0.8);
        b.strokeStyle = "#2c2114"; b.lineWidth = 2; b.strokeRect(cx + 2, cy + 2, s - 4, s * 0.8 - 4);
        b.beginPath(); b.moveTo(cx + 2, cy + 2); b.lineTo(cx + s - 2, cy + s * 0.8 - 2); b.stroke();
        b.fillStyle = "rgba(226,196,140,.55)"; b.font = `700 ${Math.round(s * 0.17)}px Oswald, Impact, sans-serif`; b.textAlign = "center"; b.textBaseline = "middle";
        b.fillText(label, cx + s / 2, cy + s * 0.4);
      };
      const cs = Math.max(52, W * 0.13), cx0 = W * 0.42, cb = qy + cs * 0.35;
      crate(cx0, cb - cs * 0.8, cs, "WHISKY"); crate(cx0 + cs + 4, cb - cs * 0.72, cs * 0.9, "GIN"); crate(cx0 + cs * 0.45, cb - cs * 1.6 - 2, cs * 0.9, "BRANDY");
      b.fillStyle = "#090a0b"; b.fillRect(W * 0.78, qy - 14, 16, 26); b.beginPath(); b.ellipse(W * 0.78 + 8, qy - 14, 11, 4, 0, 0, 7); b.fill();
      // the gas lamp
      const lx = W * 0.16, lb = qy + 8, lt = lb - H * 0.44; b.fillStyle = "#07090a";
              b.fillRect(lx - 3, lt, 6, H * 0.44); b.fillRect(lx - 9, lb - 8, 18, 8);
      b.beginPath(); b.moveTo(lx - 14, lt); b.lineTo(lx + 14, lt); b.lineTo(lx + 9, lt - 30); b.lineTo(lx - 9, lt - 30); b.fill();
      b.beginPath(); b.moveTo(lx - 13, lt - 30); b.lineTo(lx, lt - 44); b.lineTo(lx + 13, lt - 30); b.fill();
      lamp = { x: lx, y: lt - 15, foot: lb };
      // soft fog, kept inside its sheet so no hard edges show as it drifts
      fogTex = document.createElement("canvas"); fogTex.width = 512; fogTex.height = 256; const f = fogTex.getContext("2d")!;
      for (let i = 0; i < 30; i++) { const r = rnd(36, 70), fx = rnd(r, 512 - r), fy = rnd(r, 256 - r), gg = f.createRadialGradient(fx, fy, 0, fx, fy, r); gg.addColorStop(0, "rgba(150,165,185,.16)"); gg.addColorStop(1, "rgba(150,165,185,0)"); f.fillStyle = gg; f.fillRect(0, 0, 512, 256); }
      drops.length = 0; const n = calm ? 60 : Math.round((W * H) / 2600);
      for (let i = 0; i < n; i++) drops.push({ x: rnd(0, W), y: rnd(0, H), l: rnd(10, 24), v: rnd(11, 17), a: rnd(0.12, 0.35) });
    }
    function size() {
      DPR = Math.min(2, window.devicePixelRatio || 1);
      W = el.clientWidth; H = el.clientHeight;
      for (const c of [cv, gr]) { c.width = Math.round(W * DPR); c.height = Math.round(H * DPR); }
      build();
    }
    // A few sheets of film grain, made once and shuffled every frame.
    const grainPats = [0, 1, 2, 3, 4, 5].map(() => {
      const s = 96, c = document.createElement("canvas"); c.width = c.height = s;
      const x = c.getContext("2d")!, img = x.createImageData(s, s), d = img.data;
      for (let i = 0; i < d.length; i += 4) { const v = Math.random() * 255; d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255; }
      x.putImageData(img, 0, 0); return gctx.createPattern(c, "repeat")!;
    });

    function draw(now: number) {
      if (!alive) return;
      const t = (now - t0) / 1000;
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      if (showScene && bg && fogTex) {
        const k = calm ? 1 : 1 + Math.min(1, (now - zoomFrom) / 26000) * 0.09; // a slow push towards the lamp
        ctx.save(); ctx.translate(lamp.x, H * 0.6); ctx.scale(k, k); ctx.translate(-lamp.x, -H * 0.6);
        ctx.drawImage(bg, 0, 0, W, H);
        // a lighter passing down the river
        boatX += calm ? 0 : 0.00018; if (boatX > 1.3) boatX = -0.3;
        const by = H * 0.6, bx = W * boatX;
        ctx.fillStyle = "#06080a"; ctx.beginPath(); ctx.moveTo(bx - 46, by); ctx.lineTo(bx + 50, by); ctx.lineTo(bx + 40, by + 9); ctx.lineTo(bx - 40, by + 9); ctx.fill();
        ctx.fillRect(bx - 8, by - 14, 18, 14); ctx.fillRect(bx + 2, by - 26, 4, 12);
        ctx.fillStyle = "rgba(255,200,120,.9)"; ctx.fillRect(bx - 4, by - 10, 3, 3);
        ctx.fillStyle = "rgba(255,190,110,.18)"; ctx.fillRect(bx - 5, by + 10, 4, 34);
        // the gas lamp, flickering
        const fl = 0.82 + Math.sin(t * 13) * 0.05 + Math.sin(t * 31) * 0.04 + (Math.random() < 0.02 ? -0.25 : 0);
        let g = ctx.createRadialGradient(lamp.x, lamp.y, 0, lamp.x, lamp.y, H * 0.34);
        g.addColorStop(0, `rgba(255,196,110,${0.55 * fl})`); g.addColorStop(0.25, `rgba(255,170,80,${0.16 * fl})`); g.addColorStop(1, "rgba(255,170,80,0)");
        ctx.fillStyle = g; ctx.fillRect(lamp.x - H * 0.34, lamp.y - H * 0.34, H * 0.68, H * 0.68);
        ctx.fillStyle = `rgba(255,226,170,${fl})`; ctx.fillRect(lamp.x - 6, lamp.y - 8, 12, 16);
        ctx.save(); ctx.translate(lamp.x, lamp.foot + 18); ctx.scale(1, 0.28);
        g = ctx.createRadialGradient(0, 0, 0, 0, 0, 120); g.addColorStop(0, `rgba(255,185,100,${0.28 * fl})`); g.addColorStop(1, "rgba(255,185,100,0)");
        ctx.fillStyle = g; ctx.fillRect(-120, -120, 240, 240); ctx.restore();
        // fog drifting across
        const fw = W * 1.4, fo = (t * 14) % fw, fo2 = (t * 8) % fw;
        ctx.globalAlpha = 0.9; ctx.drawImage(fogTex, -fo, H * 0.3, fw, H * 0.46); ctx.drawImage(fogTex, fw - fo, H * 0.3, fw, H * 0.46);
        ctx.globalAlpha = 0.6; ctx.drawImage(fogTex, fo2 - fw, H * 0.62, fw, H * 0.3); ctx.drawImage(fogTex, fo2, H * 0.62, fw, H * 0.3);
        ctx.globalAlpha = 1;
        // rain hitting the river
        if (!calm && Math.random() < 0.5) ripples.push({ x: rnd(0, W), y: rnd(H * 0.58, H * 0.78), r: 1, a: 0.35 });
        ctx.lineWidth = 1;
        for (let i = ripples.length - 1; i >= 0; i--) {
          const p = ripples[i]; p.r += 0.35; p.a -= 0.008;
          if (p.a <= 0) { ripples.splice(i, 1); continue; }
          ctx.strokeStyle = `rgba(170,190,210,${p.a})`; ctx.beginPath(); ctx.ellipse(p.x, p.y, p.r * 2.2, p.r * 0.5, 0, 0, 7); ctx.stroke();
        }
        ctx.restore();
        // rain, in front of everything
        ctx.lineWidth = 1.1; ctx.lineCap = "round";
        for (const d of drops) {
          d.y += d.v; d.x -= d.v * 0.18; if (d.y > H) { d.y = -20; d.x = rnd(0, W * 1.2); }
          ctx.strokeStyle = `rgba(190,205,225,${d.a})`; ctx.beginPath(); ctx.moveTo(d.x, d.y); ctx.lineTo(d.x + d.l * 0.18, d.y - d.l); ctx.stroke();
        }
      } else { ctx.fillStyle = "#000"; ctx.fillRect(0, 0, W, H); }
      // film grain over everything
      gctx.fillStyle = grainPats[(Math.random() * grainPats.length) | 0];
      gctx.save(); gctx.translate((Math.random() * 96) | 0, (Math.random() * 96) | 0); gctx.fillRect(-96, -96, gr.width + 96, gr.height + 96); gctx.restore();
      flick.style.opacity = calm ? "0" : Math.random() < 0.06 ? "0.035" : "0";
      if (running) requestAnimationFrame(draw);
    }

    /* ---------- the story ---------- */
    class Skip extends Error {}
    let skipped = false;
    const check = () => { if (skipped || !alive) throw new Skip(); };
    async function type(lines: string[], low = false) {
      textEl.className = "op-text" + (low ? " low" : ""); textEl.innerHTML = "";
      for (const line of lines) {
        check();
        const p = document.createElement("p"); textEl.appendChild(p);
        const caret = document.createElement("span"); caret.className = "caret";
        const chars = [...line].map((ch) => { const s = document.createElement("span"); s.className = "c"; s.textContent = ch; p.appendChild(s); return s; });
        p.appendChild(caret);
        for (const s of chars) {
          check(); s.classList.add("v"); p.insertBefore(caret, s.nextSibling);
          const ch = s.textContent || ""; if (ch.trim()) key();
          await wait(ch === "." ? 380 : ch === "," ? 200 : ch === " " ? 55 : 42);
        }
        caret.remove(); await wait(650);
      }
      await wait(1800); check();
      [...textEl.children].forEach((p) => p.classList.add("out")); await wait(1200); textEl.innerHTML = "";
    }
    async function story() {
      try {
        fade(droneGain, 0.06, 4);
        await wait(1200);
        await type(["London. November, 1933."]);
        await type(["The factories have gone quiet.", "The queues at the labour exchange reach round the block."]);
        await type(["But down by the river, the night trade never stops."]);
        check();
        showScene = true; zoomFrom = performance.now(); cv.classList.add("on"); fade(rainGain, 0.22, 3);
        await wait(2600); horn();
        await type(["Whisky off the boats at Wapping.", "Gin down from the distilleries.", "Cigarettes with no duty paid."], true);
        check(); flash.style.transition = "none"; flash.style.opacity = "0.55"; await wait(60); flash.style.transition = ""; flash.style.opacity = "0"; await wait(400); thunder();
        await type(["Every crate passes through somebody's hands.", "And every pair of hands takes its cut."], true);
        check();
        whoosh(); paper.classList.add("spin"); await wait(1300); thud();
        await wait(5200); check(); paper.classList.add("gone"); await wait(900);
        cv.classList.remove("on"); fade(rainGain, 0.05, 3); await wait(1800); showScene = false;
        await type(["The men who run this country's back streets", "all started with nothing."]);
        await type(["£500 in your pocket.", "No name. No friends. No one to answer to."]);
        await type(["Make the city yours."]);
        finish();
      } catch (e) { if (!(e instanceof Skip)) console.error(e); }
    }
    function finish() {
      skipBtn.classList.remove("on"); textEl.innerHTML = ""; paper.className = "op-paper"; paper.style.opacity = "0";
      showScene = true; cv.classList.add("on"); fade(rainGain, 0.12, 2); fade(droneGain, 0.04, 2);
      endEl.classList.add("on");
    }
    // Marked as seen as soon as it starts, so a player who closes the app half-way does not have to sit through it again.
    const markSeen = () => { fetch("/api/intro", { method: "POST" }).catch(() => {}); };

    const onGo = () => {
      startAudio(); markSeen();
      startEl.classList.add("out"); running = true; requestAnimationFrame(draw);
      skipBtn.hidden = false; requestAnimationFrame(() => skipBtn.classList.add("on"));
      void story();
    };
    const onSkip = () => { skipped = true; finish(); };
    const onEnter = () => {
      fade(rainGain, 0, 1.4); fade(droneGain, 0, 1.4);
      setClosing(true);
      timers.push(window.setTimeout(() => {
        setShow(false);
        // Lets the character screen know it can open now (new players pick a man or a woman after this).
        window.dispatchEvent(new Event("rr:intro-done"));
      }, 1500));
    };
    goBtn.addEventListener("click", onGo);
    skipBtn.addEventListener("click", onSkip);
    enterBtn.addEventListener("click", onEnter);
    const ro = new ResizeObserver(size); ro.observe(el);
    size();

    return () => {
      alive = false; running = false;
      timers.forEach((x) => clearTimeout(x));
      ro.disconnect();
      goBtn.removeEventListener("click", onGo); skipBtn.removeEventListener("click", onSkip); enterBtn.removeEventListener("click", onEnter);
      try { void ac?.close(); } catch { /* already closed */ }
      document.body.style.overflow = prevOverflow;
    };
  }, [show]);

  if (!show) return null;
  return (
    <div ref={root} className={`op${closing ? " closing" : ""}`} role="dialog" aria-label="Opening scene">
      {/* eslint-disable-next-line @next/next/no-page-custom-font */}
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Courier+Prime&family=Limelight&family=Oswald:wght@500;700&display=swap" />
      <style>{css}</style>
      <canvas className="op-scene" aria-hidden="true" />
      <canvas className="op-grain" aria-hidden="true" />
      <div className="op-vig" />
      <div className="op-flick" />
      <div className="op-flash" />
      <button className="op-skip" type="button" hidden>
        Skip
      </button>
      <div className="op-text" aria-live="polite" />
      <div className="op-paper" aria-label="Newspaper front page">
        <div className="mast">
          <span>Thursday, 16 November 1933</span>
          <span>One Penny</span>
        </div>
        <h2>The London Night Press</h2>
        <div className="rule" />
        <h3>Gang War On The Docks</h3>
        <div className="sub">Yard baffled as rival mobs carve up the city</div>
        <div className="cols">
          <p>A warehouse at Wapping was found stripped bare in the early hours, its watchman bound and the river gate left swinging. Constables report that no fewer than forty crates were taken by motor lorry before dawn.</p>
          <p>It is the third such raid this month. Publicans in the East End speak of a new supply of spirits at prices no honest firm could match, and of visitors who ask, very politely, for a share of the till.</p>
        </div>
      </div>
      <div className="op-end">
        <h1>Rumrunners</h1>
        <div className="line" />
        <div className="cities">London · Birmingham · Manchester · Liverpool · Glasgow</div>
        <button className="op-btn op-enter" type="button">
          Enter London
        </button>
      </div>
      <div className="op-start">
        <div className="mark">Rumrunners</div>
        <button className="op-btn op-go" type="button">
          Tap to begin
        </button>
        <p>Best with the sound on</p>
      </div>
    </div>
  );
}
