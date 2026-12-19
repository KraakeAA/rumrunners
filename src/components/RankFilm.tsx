"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

// The story film for each rank. When a player is promoted, the film for their new rank plays full screen,
// then the usual promotion star shows. If there is no film for that rank yet, the star shows straight away.
//
// Files go in public/videos/ranks/. For each rank there can be a Jack and an Evie version, or one film for both:
//   rank-02-jack.mp4   rank-02-evie.mp4   (or just rank-02.mp4)
//   ... up to rank-13 (Legendary Crime Baron).
// It looks for the player's own version first, then the shared one.
// The same player also plays the mission films (see missionFilmSrcs and MissionsSection).

export function rankFilmSrcs(level: number, gender: string | null | undefined): string[] {
  const nn = String(level).padStart(2, "0");
  const who = gender === "woman" ? "evie" : "jack";
  return [`/videos/ranks/rank-${nn}-${who}.mp4`, `/videos/ranks/rank-${nn}.mp4`];
}

// Mission films, in public/videos/missions/: mission-01-in-jack.mp4, mission-01-out-evie.mp4 and so on
// (or mission-01-in.mp4 for one film for both). "in" is the job being given, "out" is the job done.
// Mission 13 has two endings, mission-13-out-jack-custody.mp4 and mission-13-out-jack-revenge.mp4 (and the same for evie).
export function missionFilmSrcs(n: number, which: "intro" | "outro", gender: string | null | undefined, ending?: string | null): string[] {
  const nn = String(n).padStart(2, "0");
  const part = which === "intro" ? "in" : "out";
  const who = gender === "woman" ? "evie" : "jack";
  const list = [`/videos/missions/mission-${nn}-${part}-${who}.mp4`, `/videos/missions/mission-${nn}-${part}.mp4`];
  if (which === "outro" && ending) return [`/videos/missions/mission-${nn}-${part}-${who}-${ending}.mp4`, `/videos/missions/mission-${nn}-${part}-${ending}.mp4`, ...list];
  return list;
}

// Finds the first film that is really there (a quick check, so there's no black flash when there isn't one).
async function findFilm(srcs: string[]): Promise<string | null> {
  for (const src of srcs) {
    try {
      const ctl = new AbortController();
      const t = window.setTimeout(() => ctl.abort(), 4000);
      const r = await fetch(src, { method: "HEAD", signal: ctl.signal });
      window.clearTimeout(t);
      if (r.ok && (r.headers.get("content-type") ?? "").includes("video")) return src;
    } catch {
      /* not there, try the next */
    }
  }
  return null;
}

const css = `
.rf{position:fixed;inset:0;z-index:100000;overflow:hidden;background:#000;-webkit-user-select:none;user-select:none;animation:rfIn .45s ease both;transition:opacity 1s ease}
.rf.closing{opacity:0}
@keyframes rfIn{from{opacity:0}to{opacity:1}}
.rf-video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:50% 50%;background:#000}
@media (min-aspect-ratio: 3/4){.rf-video{object-fit:contain}}
.rf-x{position:absolute;top:calc(6px + env(safe-area-inset-top));right:calc(6px + env(safe-area-inset-right));z-index:3;width:40px;height:40px;padding:0;border:0;background:none;cursor:pointer;opacity:.28;transition:opacity .2s}
.rf-x:hover,.rf-x:focus-visible{opacity:.7;outline:none}
.rf-x::before,.rf-x::after{content:"";position:absolute;left:50%;top:50%;width:15px;height:1px;background:#fff}
.rf-x::before{transform:translate(-50%,-50%) rotate(45deg)}
.rf-x::after{transform:translate(-50%,-50%) rotate(-45deg)}
.rf-sound{position:absolute;left:50%;bottom:calc(30px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:3;padding:10px 18px;border-radius:999px;border:1px solid rgba(255,227,154,.7);background:rgba(0,0,0,.55);color:#ffe39a;font:700 14px/1 system-ui,sans-serif;white-space:nowrap;cursor:pointer;animation:rfPulse 1.8s ease-out infinite}
@keyframes rfPulse{0%{box-shadow:0 0 0 0 rgba(255,214,100,.55)}100%{box-shadow:0 0 0 18px rgba(255,214,100,0)}}
.rf-play{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);z-index:3;width:88px;height:88px;border-radius:50%;border:2px solid rgba(255,241,192,.85);background:rgba(0,0,0,.45);color:#ffe39a;font-size:32px;padding-left:6px;cursor:pointer;animation:rfPulse 1.8s ease-out infinite}
@media (prefers-reduced-motion:reduce){.rf,.rf-sound,.rf-play{animation:none!important}}
`;

// Give it either a rank level (and gender), or a list of files to try (srcs).
// onMissing runs when none of the files exist (for a mission, the typed scene shows instead); without it, onDone runs.
export default function RankFilm({
  level = 0,
  gender,
  srcs,
  onDone,
  onMissing
}: {
  level?: number;
  gender?: string | null;
  srcs?: string[];
  onDone: () => void;
  onMissing?: () => void;
}) {
  const [src, setSrc] = useState<string | null>(null);
  const [closing, setClosing] = useState(false);
  const [muted, setMuted] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const ref = useRef<HTMLVideoElement>(null);
  const done = useRef(false);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;
  const missingRef = useRef(onMissing);
  missingRef.current = onMissing;
  const list = (srcs ?? rankFilmSrcs(level, gender)).join("|");

  function close() {
    if (done.current) return;
    done.current = true;
    setClosing(true);
    window.setTimeout(() => doneRef.current(), 1000);
  }

  useEffect(() => {
    let alive = true;
    findFilm(list.split("|")).then((s) => {
      if (!alive) return;
      if (s) setSrc(s);
      else {
        done.current = true;
        (missingRef.current ?? doneRef.current)();
      }
    });
    return () => {
      alive = false;
    };
  }, [list]);

  useEffect(() => {
    if (!src) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const esc = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", esc);
    // Sound first; if the phone refuses, play silently with "Tap for sound"; if it won't play at all, a play button.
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src]);

  // A tap turns the sound on. Early on, it goes back to the start so the first lines aren't missed.
  function tap() {
    const v = ref.current;
    if (!v) return;
    if (v.muted && v.currentTime < 12) v.currentTime = 0;
    v.muted = false;
    setMuted(false);
    setBlocked(false);
    v.play().catch(() => {});
  }

  if (!src || typeof document === "undefined") return null;
  // Drawn straight on the page body, so no wrapper on the page (the banner, a scrolling box) can squeeze it. It always covers the whole screen.
  return createPortal(
    <div className={`rf${closing ? " closing" : ""}`} role="dialog" aria-modal="true" aria-label="Story film">
      <style>{css}</style>
      <video
        ref={ref}
        className="rf-video"
        src={src}
        playsInline
        preload="auto"
        onClick={tap}
        // Plays once, never on a loop. If it can't load, it gets out of the way.
        onEnded={close}
        onError={close}
      />
      {blocked ? (
        <button type="button" className="rf-play" onClick={tap} aria-label="Play">
          ▶
        </button>
      ) : (
        muted && (
          <button type="button" className="rf-sound" onClick={tap}>
            🔊 Tap for sound
          </button>
        )
      )}
      <button type="button" className="rf-x" aria-label="Close" onClick={close} />
    </div>,
    document.body
  );
}
