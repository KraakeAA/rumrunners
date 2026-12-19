"use client";

import { useCallback, useEffect, useRef, useState } from "react";

// The opening film: you log in and it cuts straight to it, full screen, edge to edge.
// It plays once for every player who has not seen it (new players, everyone after a reset, and everyone who only saw
// the old typed opening; see src/lib/intro.ts). It never loops and closes itself at the end.
// The only way out early is a small, faint ✕ in the top-right corner.
// Files: public/videos/opening-film.mp4 (1080x1920, about 22MB, 2m42s) and public/images/opening/poster.webp.

const VIDEO = "/videos/opening-film.mp4";
const POSTER = "/images/opening/poster.webp";

const css = `
.op{position:fixed;inset:0;width:100vw;height:100vh;height:100dvh;z-index:100000;overflow:hidden;background:#000;-webkit-user-select:none;user-select:none;animation:opIn .5s ease both;transition:opacity 1.1s ease}
.op.closing{opacity:0}
@keyframes opIn{from{opacity:0}to{opacity:1}}
.op-video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:50% 50%;background:#000}
@media (min-aspect-ratio: 3/4){.op-video{object-fit:contain}}
.op-x{position:absolute;top:calc(6px + env(safe-area-inset-top));right:calc(6px + env(safe-area-inset-right));z-index:3;width:40px;height:40px;padding:0;border:0;background:none;cursor:pointer;opacity:.22;transition:opacity .2s}
.op-x:hover,.op-x:focus-visible{opacity:.7;outline:none}
.op-x::before,.op-x::after{content:"";position:absolute;left:50%;top:50%;width:12px;height:1px;background:#fff}
.op-x::before{transform:translate(-50%,-50%) rotate(45deg)}
.op-x::after{transform:translate(-50%,-50%) rotate(-45deg)}
.op-sound{position:absolute;left:50%;bottom:calc(30px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:3;padding:10px 18px;border-radius:999px;border:1px solid rgba(255,227,154,.7);background:rgba(0,0,0,.55);color:#ffe39a;font:700 14px/1 system-ui,sans-serif;white-space:nowrap;cursor:pointer;animation:opPulse 1.8s ease-out infinite}
@keyframes opPulse{0%{box-shadow:0 0 0 0 rgba(255,214,100,.55)}100%{box-shadow:0 0 0 18px rgba(255,214,100,0)}}
.op-play{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);z-index:3;width:88px;height:88px;border-radius:50%;border:2px solid rgba(255,241,192,.85);background:rgba(0,0,0,.45);color:#ffe39a;font-size:32px;padding-left:6px;cursor:pointer;animation:opPulse 1.8s ease-out infinite}
.op-fail{position:absolute;inset:0;z-index:4;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;background:rgba(0,0,0,.85);color:#ffe39a;font:600 15px/1.4 system-ui,sans-serif;text-align:center;padding:24px}
.op-fail p{margin:0}
.op-fail button{padding:10px 26px;border-radius:999px;border:1px solid rgba(255,227,154,.7);background:rgba(0,0,0,.55);color:#ffe39a;font:700 14px/1 system-ui,sans-serif;cursor:pointer}
@media (prefers-reduced-motion:reduce){.op,.op-sound,.op-play{animation:none!important}}
`;

export default function OpeningScene() {
  const [show, setShow] = useState(false);
  const [closing, setClosing] = useState(false);
  const [muted, setMuted] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [failed, setFailed] = useState("");
  const ref = useRef<HTMLVideoElement>(null);
  const done = useRef(false);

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
      done.current = false;
      setClosing(false);
      setMuted(false);
      setBlocked(false);
      setFailed("");
      setShow(true);
    };
    window.addEventListener("rr:opening", replay);
    return () => window.removeEventListener("rr:opening", replay);
  }, []);

  const close = useCallback(() => {
    if (done.current) return;
    done.current = true;
    setClosing(true);
    try {
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    } catch {
      // Nothing to exit.
    }
    window.setTimeout(() => {
      setShow(false);
      setClosing(false);
      // Lets the character screen know it can open now (new players pick a man or a woman after this).
      window.dispatchEvent(new Event("rr:intro-done"));
    }, 1100);
  }, []);

  useEffect(() => {
    if (!show) return;
    // Marked as seen as soon as it starts, so a player who closes the app half-way does not have to sit through it again.
    fetch("/api/intro", { method: "POST" }).catch(() => {});
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const esc = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", esc);
    // Try with sound first. Phones usually only allow sound after a tap, so if it's refused it plays silently
    // with a "Tap for sound" button. If the phone won't play anything by itself (iPhone Low Power Mode), a play button shows.
    const v = ref.current;
    if (v) {
      v.muted = false;
      v.play().catch(() => {
        v.muted = true;
        setMuted(true);
        v.play().catch(() => setBlocked(true));
      });
    }
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", esc);
    };
  }, [show, close]);

  // A tap turns the sound on. Early on, it goes back to the start so the first lines aren't missed.
  function tap() {
    const v = ref.current;
    if (!v) return;
    if (v.muted && v.currentTime < 20) v.currentTime = 0;
    v.muted = false;
    setMuted(false);
    setBlocked(false);
    v.play().catch(() => {});
    // Real full screen where the browser allows it (not on iPhone, where the film already fills the screen).
    try {
      void document.documentElement.requestFullscreen?.().catch(() => {});
    } catch {
      // Not available, that is fine.
    }
  }

  if (!show) return null;
  return (
    <div className={`op${closing ? " closing" : ""}`} role="dialog" aria-modal="true" aria-label="Opening film">
      <style>{css}</style>
      <video
        ref={ref}
        className="op-video"
        src={VIDEO}
        poster={blocked ? POSTER : undefined}
        playsInline
        preload="auto"
        onClick={tap}
        // Played once, then the game takes over. Never on a loop.
        onEnded={close}
        // If the film can't play it says why, with a Close button, instead of vanishing.
        onError={(e) => {
          const code = e.currentTarget.error?.code ?? 0;
          setFailed(`The film could not play (error ${code}).`);
        }}
      />
      {failed && (
        <div className="op-fail">
          <p>{failed}</p>
          <button type="button" onClick={close}>
            Close
          </button>
        </div>
      )}
      {blocked ? (
        <button type="button" className="op-play" onClick={tap} aria-label="Play the opening">
          ▶
        </button>
      ) : (
        muted && (
          <button type="button" className="op-sound" onClick={tap}>
            🔊 Tap for sound
          </button>
        )
      )}
      <button type="button" className="op-x" aria-label="Close" onClick={close} />
    </div>
  );
}
