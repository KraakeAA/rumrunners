"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { CHARACTER_INFO, type Gender } from "@/lib/character";
import CharacterScene from "@/components/CharacterScene";
import RankFilm from "@/components/RankFilm";

// The character screen, laid out like a phone app: one character shown big in the middle, swipe or tap the
// two faces at the bottom to switch, and a button to play as them. Seen once: by new players straight after
// the opening scene, and by players from before characters existed the next time they come in.
// After picking, the character's own cut scene plays, then the game reloads with their pictures.
//
// Each character has a large picture made just for this screen: public/images/characters/select/man.webp and
// woman.webp (portrait, figure head to toe filling the height, transparent background). Until those exist,
// the smaller character-panel picture is used instead.
const ORDER: Gender[] = ["man", "woman"];
const BIG: Record<Gender, string> = { man: "/images/characters/select/man.webp", woman: "/images/characters/select/woman.webp" };
const SMALL: Record<Gender, string> = { man: "/images/characters/unarmed-plain.webp", woman: "/images/characters/woman/unarmed-plain.webp" };

const GOLD = "#e4c04d";

const css = `
@keyframes rrcsIn { from { opacity: 0; transform: translateY(10px) scale(.98); } to { opacity: 1; transform: none; } }
@keyframes rrcsFig { from { opacity: 0; transform: translateX(var(--from, 0)) scale(.97); } to { opacity: 1; transform: none; } }
@keyframes rrcsSpot { 0%, 100% { opacity: .75; } 50% { opacity: 1; } }
.rrcs-arrow { position: absolute; top: 50%; transform: translateY(-50%); width: 38px; height: 38px; border-radius: 50%;
  border: 1px solid rgba(228,192,77,.45); background: rgba(10,9,7,.55); color: #f3e6c4; font-size: 18px; line-height: 36px;
  text-align: center; padding: 0; cursor: pointer; backdrop-filter: blur(4px); -webkit-backdrop-filter: blur(4px); z-index: 3; }
.rrcs-arrow:active { transform: translateY(-50%) scale(.92); }
.rrcs-pill { transition: border-color .25s, background .25s, box-shadow .25s, opacity .25s; }
.rrcs-pill:active { transform: scale(.97); }
.rrcs-go:active { transform: scale(.98); }
`;

export default function CharacterSelect() {
  const [open, setOpen] = useState(false);
  const [shown, setShown] = useState<Gender>("man");
  const [dir, setDir] = useState(0); // which way the last switch went, for the slide-in
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [missing, setMissing] = useState<string[]>([]);
  // Once picked, the character's own cut scene plays, then the game reloads with their pictures.
  const [scene, setScene] = useState<Gender | null>(null);
  // The film is public/videos/character/character-jack.mp4 and character-evie.mp4. The painted story scene plays after it (or on its own if the film is missing).
  const [noFilm, setNoFilm] = useState(false);
  // The film plays first, then the painted story scene, then the game reloads.
  const [filmDone, setFilmDone] = useState(false);
  const touchX = useRef<number | null>(null);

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

  function show(g: Gender) {
    if (g === shown) return;
    setDir(ORDER.indexOf(g) > ORDER.indexOf(shown) ? 1 : -1);
    setShown(g);
  }
  const step = (by: number) => show(ORDER[(ORDER.indexOf(shown) + by + ORDER.length) % ORDER.length]);

  async function confirm() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const r = await fetch("/api/character/pick", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ gender: shown })
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok && r.status !== 409) {
        setError(d.error || "That didn't work. Try again.");
        setBusy(false);
        return;
      }
      // Their own cut scene plays next; when it ends the game reloads so every picture shows the new character.
      setScene(shown);
    } catch {
      setError("Unable to connect. Please try again.");
      setBusy(false);
    }
  }

  if (scene && !noFilm && !filmDone) {
    const who = scene === "woman" ? "evie" : "jack";
    return <RankFilm srcs={[`/videos/character/character-${who}.mp4`]} onDone={() => setFilmDone(true)} onMissing={() => setNoFilm(true)} />;
  }
  if (scene) return <CharacterScene gender={scene} onDone={() => window.location.reload()} />;
  if (!open) return null;

  const info = CHARACTER_INFO[shown];
  const srcOf = (g: Gender) => (!missing.includes(BIG[g]) ? BIG[g] : !missing.includes(SMALL[g]) ? SMALL[g] : "");
  const heroSrc = srcOf(shown);
  const heroBig = heroSrc === BIG[shown];

  const screen: CSSProperties = {
    position: "fixed",
    inset: 0,
    zIndex: 9000,
    display: "flex",
    flexDirection: "column",
    height: "100dvh",
    background: "radial-gradient(ellipse 90% 60% at 50% 38%, #2b2418 0%, #14110c 55%, #070605 100%)",
    color: "#f7efdb",
    overflow: "hidden",
    paddingTop: "max(12px, env(safe-area-inset-top))",
    paddingBottom: "max(12px, env(safe-area-inset-bottom))"
  };

  return (
    <div role="dialog" aria-modal="true" aria-label="Choose your character" style={screen}>
      <style>{css}</style>
      <div style={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0, width: "100%", maxWidth: 460, margin: "0 auto", padding: "0 14px", boxSizing: "border-box", animation: "rrcsIn .5s ease-out" }}>
        {/* Title */}
        <div style={{ textAlign: "center", flexShrink: 0 }}>
          <div style={{ fontSize: 10, letterSpacing: 4, color: "#a08a55", textTransform: "uppercase" }}>Rumrunners · 1933</div>
          <div style={{ fontFamily: "Georgia, serif", fontSize: 22, lineHeight: 1.2, marginTop: 2, color: "#f3e6c4", textShadow: "0 2px 8px #000" }}>Choose your character</div>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, margin: "6px auto 0", maxWidth: 220 }}>
            <span style={{ flex: 1, height: 1, background: "linear-gradient(90deg, transparent, #b0904a)" }} />
            <span style={{ color: GOLD, fontSize: 8 }}>◆</span>
            <span style={{ flex: 1, height: 1, background: "linear-gradient(90deg, #b0904a, transparent)" }} />
          </div>
        </div>

        {/* The character, big, in a pool of light. Swipe left or right to switch. */}
        <div
          style={{ position: "relative", flex: 1, minHeight: 0, margin: "8px 0 4px" }}
          onTouchStart={(e) => (touchX.current = e.touches[0].clientX)}
          onTouchEnd={(e) => {
            if (touchX.current === null) return;
            const dx = e.changedTouches[0].clientX - touchX.current;
            touchX.current = null;
            if (Math.abs(dx) > 40) step(dx < 0 ? 1 : -1);
          }}
        >
          <div
            aria-hidden="true"
            style={{
              position: "absolute",
              inset: 0,
              background: "radial-gradient(ellipse 45% 55% at 50% 45%, rgba(228,192,77,0.22), rgba(228,192,77,0) 70%)",
              animation: "rrcsSpot 3s ease-in-out infinite"
            }}
          />
          <div
            aria-hidden="true"
            style={{ position: "absolute", left: "28%", right: "28%", bottom: 0, height: 16, borderRadius: "50%", background: "radial-gradient(ellipse at center, rgba(0,0,0,0.8), rgba(0,0,0,0) 70%)" }}
          />
          {heroSrc ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={heroSrc}
              src={heroSrc}
              alt={info.name}
              draggable={false}
              onError={() => setMissing((m) => [...m, heroSrc])}
              style={{
                position: "absolute",
                inset: 0,
                width: "100%",
                height: "100%",
                objectFit: heroBig ? "contain" : "cover",
                objectPosition: heroBig ? "50% 100%" : "50% 60%",
                animation: "rrcsFig .45s ease-out",
                ["--from" as string]: `${dir * 30}px`
              } as CSSProperties}
            />
          ) : (
            <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 13, opacity: 0.7 }}>Picture coming soon</div>
          )}
          <button type="button" className="rrcs-arrow" aria-label="Previous character" onClick={() => step(-1)} style={{ left: 0 }}>
            ‹
          </button>
          <button type="button" className="rrcs-arrow" aria-label="Next character" onClick={() => step(1)} style={{ right: 0 }}>
            ›
          </button>
        </div>

        {/* Who they are */}
        <div key={shown} style={{ textAlign: "center", flexShrink: 0, animation: "rrcsIn .4s ease-out" }}>
          <div style={{ fontFamily: "Georgia, serif", fontSize: 20, lineHeight: 1.15, color: "#f3e6c4" }}>
            {info.name} <span style={{ fontStyle: "italic", color: GOLD }}>&ldquo;{info.nick}&rdquo;</span>
          </div>
          <div style={{ marginTop: 3, fontSize: 11, letterSpacing: 1.5, textTransform: "uppercase", color: "#8d826c" }}>{info.from}</div>
          <div style={{ marginTop: 4, fontSize: 13, color: "#b7ad93" }}>{info.tagline}</div>
        </div>

        {/* The two faces: tap to switch */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginTop: 12, flexShrink: 0 }}>
          {ORDER.map((g) => {
            const on = g === shown;
            const face = srcOf(g);
            const faceBig = face === BIG[g];
            return (
              <button
                key={g}
                type="button"
                className="rrcs-pill"
                aria-pressed={on}
                onClick={() => show(g)}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 9,
                  padding: "6px 10px 6px 6px",
                  borderRadius: 999,
                  border: `1px solid ${on ? GOLD : "rgba(176,144,74,0.3)"}`,
                  background: on ? "linear-gradient(180deg, #3a2f1b, #1c160d)" : "rgba(20,17,12,0.8)",
                  boxShadow: on ? "0 0 16px rgba(228,192,77,0.25)" : "none",
                  color: "#f7efdb",
                  opacity: on ? 1 : 0.7,
                  cursor: "pointer",
                  textAlign: "left"
                }}
              >
                <span
                  aria-hidden="true"
                  style={{
                    width: 38,
                    height: 38,
                    flexShrink: 0,
                    borderRadius: "50%",
                    border: `1px solid ${on ? GOLD : "#4a4436"}`,
                                        backgroundColor: "#1a1610",
                    backgroundImage: face ? `url(${face})` : undefined,
                    backgroundRepeat: "no-repeat",
                    // A close crop on the face: the big picture has the head near the top, the small one a little lower.
                    backgroundSize: faceBig ? "330% auto" : "900% auto",
                    backgroundPosition: faceBig ? "50% 3%" : "50% 12%"
                  }}
                />
                <span style={{ minWidth: 0 }}>
                  <span style={{ display: "block", fontFamily: "Georgia, serif", fontSize: 15, lineHeight: 1.1, color: on ? GOLD : "#d8ccb0" }}>{CHARACTER_INFO[g].nick}</span>
                  <span style={{ display: "block", fontSize: 10.5, color: "#8d826c", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{CHARACTER_INFO[g].name}</span>
                </span>
              </button>
            );
          })}
        </div>

        {error && <p style={{ margin: "8px 0 0", textAlign: "center", color: "#ff8a7a", fontSize: 13 }}>{error}</p>}

        {/* Play */}
        <button
          type="button"
          className="rrcs-go"
          onClick={confirm}
          disabled={busy}
          style={{
            flexShrink: 0,
            width: "100%",
            marginTop: 12,
            minHeight: 50,
            borderRadius: 12,
            border: `1px solid ${GOLD}`,
            background: "linear-gradient(180deg, #a5863f, #5c4620)",
            boxShadow: "0 6px 18px rgba(228,192,77,0.25), inset 0 1px 0 rgba(255,240,200,0.35)",
            color: "#fff6dc",
            fontFamily: "Georgia, serif",
            fontSize: 17,
            letterSpacing: 0.5,
            textShadow: "0 1px 2px #000",
            cursor: busy ? "default" : "pointer",
            transition: "transform .1s"
          }}
        >
          {busy ? "Please wait…" : `Play as ${info.nick}`}
        </button>
        <div style={{ textAlign: "center", marginTop: 6, fontSize: 11, color: "#6f6757", flexShrink: 0 }}>You can only choose once.</div>
      </div>
    </div>
  );
}
