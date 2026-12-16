"use client";

import { useEffect, useState } from "react";
import { CHARACTER_INFO, type Gender } from "@/lib/character";
import CharacterScene from "@/components/CharacterScene";

// The character screen. A new player sees it once, straight after the opening scene,
// and picks who they will play as: a man or a woman. It only changes their pictures.
//
// Each character has a large picture made just for this screen: public/images/characters/select/man.webp and
// woman.webp, portrait 1024 x 1536, figure head to toe filling the height, transparent background.
// Until those exist, the smaller character-panel picture (1152 x 768, figure 85% of the height) is
// cropped to a tall column and blown up instead.
const CHARACTERS: { gender: Gender; label: string; line: string; big: string; small: string }[] = [
  {
    gender: "man",
    label: CHARACTER_INFO.man.name,
    line: CHARACTER_INFO.man.tagline,
    big: "/images/characters/select/man.webp",
    small: "/images/characters/unarmed-plain.webp"
  },
  {
    gender: "woman",
    label: CHARACTER_INFO.woman.name,
    line: CHARACTER_INFO.woman.tagline,
    big: "/images/characters/select/woman.webp",
    small: "/images/characters/woman/unarmed-plain.webp"
  }
];

// How tall each column is. To make the figures bigger or smaller, change FIGURE_VH and FIGURE_MAX.
// For the small stand-in picture, the picture is drawn a little taller (the figure is 85% of it) and nudged up.
const FIGURE_VH = 56; // % of the screen height
const FIGURE_MAX = 470; // never taller than this (px)
const IMG_SCALE = 1.09; // picture height compared with the column
const IMG_UP = 0.045; // how far up the picture is moved, as a share of the column

export default function CharacterSelect() {
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<Gender | "">("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [missing, setMissing] = useState<string[]>([]);
  // Once picked, the character's own cut scene plays, then the game reloads with their pictures.
  const [scene, setScene] = useState<Gender | null>(null);

  useEffect(() => {
    let waitForIntro = false;
    const afterIntro = () => {
      if (waitForIntro) setOpen(true);
    };
    window.addEventListener("rr:intro-done", afterIntro);
    fetch("/api/character/pick", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d?.pick) return;
        // A brand-new player watches the opening scene first; the screen opens when it ends.
        if (d.introFirst) waitForIntro = true;
        else setOpen(true);
      })
      .catch(() => {});
    return () => window.removeEventListener("rr:intro-done", afterIntro);
  }, []);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  async function confirm() {
    if (!picked || busy) return;
    setBusy(true);
    setError("");
    try {
      const r = await fetch("/api/character/pick", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ gender: picked })
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok && r.status !== 409) {
        setError(d.error || "That didn't work. Try again.");
        setBusy(false);
        return;
      }
      // Their own cut scene plays next; when it ends the game reloads so every picture shows the new character.
      setScene(picked);
    } catch {
      setError("Unable to connect. Please try again.");
      setBusy(false);
    }
  }

  if (scene) return <CharacterScene gender={scene} onDone={() => window.location.reload()} />;
  if (!open) return null;

  const box = `min(${FIGURE_VH}vh, ${FIGURE_MAX}px)`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Select character"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 9000,
        overflowY: "auto",
        background: "radial-gradient(ellipse at 50% 45%, #2b271c 0%, #17150f 55%, #0a0908 100%)",
        color: "#f7efdb",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        padding: "max(18px, env(safe-area-inset-top)) 12px max(18px, env(safe-area-inset-bottom))"
      }}
    >
      <div style={{ width: "100%", maxWidth: 560, margin: "auto 0" }}>
        <div
          style={{
            padding: "8px",
            textAlign: "center",
            fontFamily: "Georgia, serif",
            fontSize: 20,
            background: "linear-gradient(180deg, #8a7038, #4d3d1c)",
            borderTop: "1px solid #b0904a",
            borderBottom: "1px solid #b0904a",
            textShadow: "0 1px 2px #000"
          }}
        >
          Select Character
        </div>
        <p style={{ margin: "10px 4px 12px", fontSize: 13.5, lineHeight: 1.45, color: "#c9bfa6", textAlign: "center" }}>
          Pick who you will play as. This can&apos;t be changed later.
        </p>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            border: "1px solid #4a4436",
            background: "radial-gradient(ellipse at 50% 55%, #34301f 0%, #1f1d17 50%, #121110 100%)",
            padding: "16px 0 10px"
          }}
        >
          {CHARACTERS.map((c) => {
            const on = picked === c.gender;
            // The big picture if it is there, else the small one, else nothing.
            const src = !missing.includes(c.big) ? c.big : !missing.includes(c.small) ? c.small : "";
            const big = src === c.big;
            const dim = picked !== "" && !on;
            return (
              <button
                key={c.gender}
                type="button"
                onClick={() => setPicked(c.gender)}
                aria-pressed={on}
                aria-label={c.label}
                style={{
                  padding: 0,
                  border: 0,
                  background: "transparent",
                  cursor: "pointer",
                  color: "#f7efdb",
                  opacity: dim ? 0.4 : 1,
                  transition: "opacity 0.25s"
                }}
              >
                <div style={{ position: "relative", height: box, overflow: "hidden" }}>
                  {!src ? (
                    <div style={{ height: "100%", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 13, opacity: 0.7 }}>
                      Picture coming soon
                    </div>
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      key={src}
                      src={src}
                      alt=""
                      draggable={false}
                      onError={() => setMissing((m) => [...m, src])}
                      style={{
                        position: "absolute",
                        top: big ? 0 : `calc(${box} * -${IMG_UP})`,
                        left: "50%",
                        height: big ? "100%" : `calc(${box} * ${IMG_SCALE})`,
                        width: "auto",
                        maxWidth: "none",
                        transform: "translateX(-50%)",
                        filter: on ? "drop-shadow(0 0 12px rgba(228,192,77,0.8))" : "none",
                        transition: "filter 0.25s"
                      }}
                    />
                  )}
                </div>
                <div style={{ marginTop: 6, fontFamily: "Georgia, serif", fontSize: 18, lineHeight: 1.15, color: on ? "#e4c04d" : "#f7efdb", textShadow: "0 1px 3px #000" }}>
                  {c.label}
                </div>
                <div style={{ fontFamily: "Georgia, serif", fontSize: 24, lineHeight: 1.1, color: on ? "#e4c04d" : "#f7efdb", textShadow: "0 1px 3px #000" }}>
                  &ldquo;{CHARACTER_INFO[c.gender].nick}&rdquo;
                </div>
                <div style={{ fontSize: 11.5, color: "#8d826c", marginTop: 2 }}>Starts in {CHARACTER_INFO[c.gender].from}</div>
                <div style={{ margin: "2px 6px 0", fontSize: 12, color: "#a99f86" }}>{c.line}</div>
              </button>
            );
          })}
        </div>

        {error && <p style={{ margin: "10px 0 0", textAlign: "center", color: "#ff8a7a", fontSize: 13 }}>{error}</p>}

        <button
          type="button"
          onClick={confirm}
          disabled={!picked || busy}
          style={{
            display: "block",
            width: "100%",
            marginTop: 12,
            minHeight: 48,
            border: "1px solid #b0904a",
            background: picked ? "linear-gradient(180deg, #8a7038, #4d3d1c)" : "#2a2720",
            color: picked ? "#f7efdb" : "#7d7565",
            fontFamily: "Georgia, serif",
            fontSize: 17,
            cursor: picked && !busy ? "pointer" : "default"
          }}
        >
          {busy ? "Please wait…" : picked ? `Play as ${CHARACTER_INFO[picked].nick}` : "Tap a character"}
        </button>
      </div>
    </div>
  );
}
