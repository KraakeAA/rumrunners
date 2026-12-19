"use client";

import { useEffect, useRef, useState } from "react";
import RankFilm, { missionFilmSrcs } from "@/components/RankFilm";
import type { FilmItem } from "@/lib/missionFilms";

// The mission films catch-up. A player who was already part-way through the missions is shown every film they have
// earned (in order, full screen, once), the next time they come in. Each film has the same faint ✕ to close it, and
// a faint "Skip all" in the top-left ends the lot. It waits for the opening film to finish first.
// Which films a player is due is decided by api/mission-films (see src/lib/missionFilms.ts).

export default function MissionCatchUp({ gender }: { gender?: string | null }) {
  const [items, setItems] = useState<FilmItem[] | null>(null);
  const [at, setAt] = useState(0);
  const started = useRef(false);

  useEffect(() => {
    let alive = true;
    let waiting = false;
    const begin = (list: FilmItem[]) => {
      if (!alive || started.current) return;
      started.current = true;
      // Marked as seen as soon as they start, so quitting half-way does not bring them back.
      fetch("/api/mission-films", { method: "POST" }).catch(() => {});
      setAt(0);
      setItems(list);
    };
    const onIntroDone = () => {
      window.removeEventListener("rr:intro-done", onIntroDone);
      if (pending.length) begin(pending);
    };
    let pending: FilmItem[] = [];
    (async () => {
      try {
        const r = await fetch("/api/mission-films", { cache: "no-store" });
        const d = r.ok ? await r.json() : null;
        pending = Array.isArray(d?.items) ? d.items : [];
        if (!alive || pending.length === 0) return;
        // If the opening film is due, wait until it has finished.
        const i = await fetch("/api/intro", { cache: "no-store" }).then((x) => (x.ok ? x.json() : null)).catch(() => null);
        if (i?.show) {
          waiting = true;
          window.addEventListener("rr:intro-done", onIntroDone);
        } else {
          begin(pending);
        }
      } catch {
        /* nothing to show */
      }
    })();
    return () => {
      alive = false;
      if (waiting) window.removeEventListener("rr:intro-done", onIntroDone);
    };
  }, []);

  if (!items || at >= items.length) return null;
  const it = items[at];
  const next = () => setAt((n) => n + 1);
  return (
    <>
      <RankFilm
        key={`${it.n}-${it.which}`}
        srcs={it.character ? [`/videos/character/character-${gender === "woman" ? "evie" : "jack"}.mp4`] : missionFilmSrcs(it.n, it.which, gender, it.ending)}
        onDone={next}
        onMissing={next}
      />
      <button
        type="button"
        onClick={() => setItems(null)}
        style={{
          position: "fixed",
          zIndex: 100001,
          top: "calc(14px + env(safe-area-inset-top))",
          left: "calc(10px + env(safe-area-inset-left))",
          padding: "4px 8px",
          border: 0,
          background: "none",
          color: "#fff",
          opacity: 0.28,
          fontSize: 11,
          letterSpacing: 1,
          cursor: "pointer"
        }}
      >
        Skip all
      </button>
    </>
  );
}
