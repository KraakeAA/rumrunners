"use client";

import { useEffect, useRef, useState } from "react";

// The Racket Pass trailer ("Director's Cut"). Three ways to show it:
//  - auto: shown by itself once to every player when they come into the game (rendered once, in GameShell)
//  - card: a big poster with a pulsing play button (on the Racket Pass page)
//  - link: a small "Watch the trailer" button (in the login advert)
// All open the same edge-to-edge player that takes over the whole screen, plays once and closes itself at the end.
// Files: public/videos/racketpass-trailer.mp4 (720x1280, about 5MB) and public/images/racketpass/trailer.webp (poster).

const VIDEO = "/videos/racketpass-trailer.mp4";
const POSTER = "/images/racketpass/trailer.webp";
// Bump the number to show a new trailer to everyone once more.
const SEEN_KEY = "rr:trailer-seen-2";

// Is something already covering the screen (the opening film, the character picker, the daily rewards)?
// Looks at whatever sits in the middle of the screen and climbs up to see if it's inside a full-screen layer.
function screenBusy(): boolean {
  if (document.body.dataset.rrDaily === "open") return true;
  let el = document.elementFromPoint(window.innerWidth / 2, window.innerHeight / 2) as HTMLElement | null;
  while (el && el !== document.body) {
    const cs = window.getComputedStyle(el);
    if (cs.position === "fixed" && Number(cs.zIndex) >= 8000) return true;
    el = el.parentElement;
  }
  return false;
}

function Player({ auto, onClose }: { auto: boolean; onClose: () => void }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [muted, setMuted] = useState(false);
  // iPhone in Low Power Mode won't start any video by itself, so a big play button is shown instead.
  const [blocked, setBlocked] = useState(false);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    // Try with sound first. Phones only allow sound after a tap, so if it's refused (the automatic first showing),
    // play silently and offer a "Tap for sound" button.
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
  }, [onClose]);

  // Any tap starts it (if it was blocked) and turns the sound on.
  function tap() {
    const v = ref.current;
    if (!v) return;
    v.muted = false;
    setMuted(false);
    setBlocked(false);
    v.play().catch(() => {});
  }

  return (
    <div className="tr-back" role="dialog" aria-modal="true" aria-label="The Racket Pass trailer">
      <style>{CSS}</style>
      <video
        ref={ref}
        src={VIDEO}
        poster={POSTER}
        playsInline
        preload="auto"
        onClick={tap}
        onTimeUpdate={(e) => {
          const v = e.currentTarget;
          if (v.duration) setProgress(v.currentTime / v.duration);
        }}
        // Played once, then it closes by itself. Never on a loop.
        onEnded={() => window.setTimeout(onClose, 700)}
        className="tr-video"
      />
      <div className="tr-bars" aria-hidden="true" />
      {blocked ? (
        <button type="button" className="tr-bigplay" onClick={tap} aria-label="Play the trailer">
          <span>▶</span>
        </button>
      ) : (
        muted && (
          <button type="button" className="tr-sound" onClick={tap}>
            🔊 Tap for sound
          </button>
        )
      )}
      <div className="tr-prog" aria-hidden="true">
        <span style={{ width: `${progress * 100}%` }} />
      </div>
      <button type="button" className={auto ? "tr-skip" : "tr-x"} aria-label="Close the trailer" onClick={onClose}>
        {auto ? "Skip ›" : "✕"}
      </button>
    </div>
  );
}

// variant "auto" goes in GameShell once: it shows the trailer by itself, one time per player (per device). New players get
// it as soon as they finish or skip the starter guide ("rr:tutorial-done"); players with no guide to do get it as soon as
// nothing else is on screen. The Racket Pass advert waits for it. It also plays it again whenever anything sends
// window.dispatchEvent(new Event("rr:trailer")), which is how the Guide's "Watch the Racket Pass trailer" button works.
export default function Trailer({ variant }: { variant: "card" | "link" | "auto" }) {
  const [open, setOpen] = useState(false);
  const [auto, setAuto] = useState(false);
  const [posterOk, setPosterOk] = useState(true);

  useEffect(() => {
    if (variant !== "auto") return;
    const replay = () => {
      setAuto(false);
      setOpen(true);
    };
    window.addEventListener("rr:trailer", replay);
    let seen = false;
    try {
      seen = localStorage.getItem(SEEN_KEY) === "1";
    } catch {
      seen = true; // no storage: don't risk showing it on every visit
    }
    let timer = 0;
    let waiting = false;
    let live = true;
    const tryShow = () => {
      if (!live) return;
      if (screenBusy()) {
        timer = window.setTimeout(tryShow, 800);
        return;
      }
      try {
        localStorage.setItem(SEEN_KEY, "1");
      } catch {}
      document.body.dataset.rrTrailer = "open";
      setAuto(true);
      setOpen(true);
    };
    // The starter guide sends this when it's finished or put away: that's when a new player gets the trailer.
    const afterGuide = () => {
      if (!waiting) return;
      waiting = false;
      window.clearTimeout(timer);
      timer = window.setTimeout(tryShow, 1200);
    };
    window.addEventListener("rr:tutorial-done", afterGuide);
    if (!seen) {
      document.body.dataset.rrTrailer = "pending";
      // Players who still have the starter guide to do wait until it is finished or skipped. Everyone else sees it straight away.
      fetch("/api/tutorial", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null)
        .then((d) => {
          if (!live) return;
          if (d?.show) waiting = true;
          else timer = window.setTimeout(tryShow, 1500);
        });
    }
    return () => {
      live = false;
      window.removeEventListener("rr:trailer", replay);
      window.removeEventListener("rr:tutorial-done", afterGuide);
      window.clearTimeout(timer);
    };
  }, [variant]);

  function close() {
    setOpen(false);
    if (variant === "auto") delete document.body.dataset.rrTrailer;
  }

  return (
    <>
      <style>{CSS}</style>
      {variant === "card" && (
        <button type="button" className="tr-card" onClick={() => setOpen(true)} aria-label="Watch the Racket Pass trailer">
          {posterOk ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={POSTER} alt="" className="tr-poster" draggable={false} onError={() => setPosterOk(false)} />
          ) : (
            <div className="tr-poster tr-poster-fb" />
          )}
          <div className="tr-shade" />
          <div className="tr-play" aria-hidden="true">
            <span>▶</span>
          </div>
          <div className="tr-label">
            <span className="tr-badge">🎬 DIRECTOR&apos;S CUT</span>
            <span className="tr-cta">Watch the trailer</span>
          </div>
        </button>
      )}
      {variant === "link" && (
        <button
          type="button"
          className="tr-link"
          onClick={(e) => {
            e.stopPropagation();
            setOpen(true);
          }}
        >
          ▶ Watch the trailer
        </button>
      )}
      {open && <Player auto={auto} onClose={close} />}
    </>
  );
}

const CSS = `
.tr-card{position:relative;display:block;width:100%;height:190px;margin-top:12px;padding:0;border:2px solid #c99a32;border-radius:16px;overflow:hidden;background:#0b0906;cursor:pointer;box-shadow:0 0 22px rgba(228,192,77,0.3),0 8px 20px rgba(0,0,0,0.6)}
.tr-poster{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:50% 42%;transform:scale(1.04);transition:transform 600ms ease}
.tr-card:hover .tr-poster{transform:scale(1.09)}
.tr-poster-fb{background:radial-gradient(circle at 50% 40%,#4a3a12,#0b0906 70%)}
.tr-shade{position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,0.1) 30%,rgba(0,0,0,0.75) 100%)}
.tr-play{position:absolute;left:50%;top:54%;transform:translate(-50%,-50%);width:66px;height:66px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:radial-gradient(circle at 40% 30%,#ffe9a0,#e4c04d 55%,#a8822f);border:3px solid #fff1c0;color:#2a1d05;font-size:24px;padding-left:5px;box-shadow:0 0 0 0 rgba(255,214,100,0.7);animation:trPulse 1.6s ease-out infinite}
@keyframes trPulse{0%{box-shadow:0 0 0 0 rgba(255,214,100,0.75)}100%{box-shadow:0 0 0 22px rgba(255,214,100,0)}}
.tr-label{position:absolute;left:0;right:0;bottom:10px;display:flex;flex-direction:column;align-items:center;gap:3px}
.tr-badge{font-size:9.5px;font-weight:900;letter-spacing:2px;color:#2a1d05;background:linear-gradient(180deg,#ffe9a0,#e4c04d);border-radius:999px;padding:2px 9px}
.tr-cta{font-family:Georgia,serif;font-size:17px;color:#fff1c0;text-shadow:0 2px 6px #000}
.tr-link{display:inline-block;margin-top:10px;padding:6px 14px;border-radius:999px;border:1px solid #c99a32;background:rgba(0,0,0,0.45);color:#ffdd7a;font-family:inherit;font-size:12.5px;font-weight:800;cursor:pointer}
.tr-back{position:fixed;inset:0;z-index:9500;background:#000;overflow:hidden;animation:trFade 350ms ease both}
@keyframes trFade{from{opacity:0}to{opacity:1}}
.tr-video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:50% 50%;background:#000}
@media (min-aspect-ratio: 3/4){.tr-video{object-fit:contain}}
.tr-bars{position:absolute;inset:0;pointer-events:none;background:linear-gradient(180deg,rgba(0,0,0,0.55) 0,rgba(0,0,0,0) 14%,rgba(0,0,0,0) 86%,rgba(0,0,0,0.55) 100%)}
.tr-sound{position:absolute;left:50%;bottom:calc(34px + env(safe-area-inset-bottom));transform:translateX(-50%);padding:10px 18px;border-radius:999px;border:2px solid #ffe39a;background:linear-gradient(180deg,#f5d57a,#c99a32 60%,#a8822f);color:#2a1d05;font-family:inherit;font-size:14px;font-weight:900;cursor:pointer;box-shadow:0 4px 14px rgba(0,0,0,0.6);animation:trPulse 1.6s ease-out infinite;z-index:2;white-space:nowrap}
.tr-bigplay{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:92px;height:92px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:radial-gradient(circle at 40% 30%,#ffe9a0,#e4c04d 55%,#a8822f);border:3px solid #fff1c0;color:#2a1d05;font-size:34px;padding-left:7px;cursor:pointer;animation:trPulse 1.6s ease-out infinite;z-index:2}
.tr-prog{position:absolute;left:0;right:0;bottom:0;height:3px;background:rgba(255,255,255,0.12);z-index:2}
.tr-prog span{display:block;height:100%;background:linear-gradient(90deg,#a8822f,#ffe39a);box-shadow:0 0 8px #e4c04d;transition:width 250ms linear}
.tr-skip{position:absolute;top:calc(12px + env(safe-area-inset-top));right:12px;padding:8px 14px;border-radius:999px;border:1px solid #6b5d3a;background:rgba(0,0,0,0.7);color:#f1e8d3;font-family:inherit;font-size:13px;font-weight:800;cursor:pointer;z-index:2}
.tr-x{position:absolute;top:calc(12px + env(safe-area-inset-top));right:12px;width:38px;height:38px;border-radius:50%;border:1px solid #6b5d3a;background:rgba(0,0,0,0.7);color:#f1e8d3;font-size:16px;cursor:pointer;z-index:2}
@media (prefers-reduced-motion: reduce){.tr-play,.tr-back,.tr-sound,.tr-bigplay{animation:none!important}}
`;
