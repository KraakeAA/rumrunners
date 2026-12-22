"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties, type TouchEvent } from "react";
import { RaidBanner } from "@/components/RaidBanner";
import { rankForLevel } from "@/lib/ranks";
import { clock } from "@/components/EnergyBar";
import { crimeForCity } from "@/lib/city-crimes";
import { GameImage, slugify } from "@/components/GameImage";
import { useGame } from "@/components/GameContext";
import HalfTimerBadge, { useHalfTimers } from "@/components/HalfTimerBadge";
import { energyCostFor } from "@/lib/training";
import { FREE_ENERGY } from "@/lib/testing";
import { CRIMES, crimeChance, crimeCooldownSeconds, crimeEnergy as crimeEnergyOf } from "@/lib/game";
import { MAJOR_CRIMES, majorCooldownText } from "@/lib/major-crimes";
import { useIsApp } from "@/lib/useIsApp";
import CrimesApp, { type AppCrime, type AppMajor, type AppTier } from "@/components/CrimesApp";

const titleBarStyle = {
  padding: "3px 8px",
  textAlign: "center" as const,
  fontSize: 13,
  lineHeight: 1.25,
  fontWeight: 400,
  fontFamily: "Georgia, serif",
  letterSpacing: 0.3,
  color: "#f7efdb",
  background: "linear-gradient(180deg, #8a7038 0%, #4d3d1c 100%)",
  border: "1px solid #b0904a",
  borderRadius: 9,
  textShadow: "0 1px 2px #000"
};

const btn: CSSProperties = {
  border: "1px solid #b0904a",
  borderRadius: 8,
  background: "linear-gradient(180deg, #8a7038, #4d3d1c)",
  color: "#f7efdb",
  cursor: "pointer"
};

// How long a crime makes you wait, in plain words.
function waitWords(secs: number) {
  if (secs >= 3600) return `${Math.round(secs / 3600)} hr`;
  if (secs >= 60) return `${Math.round(secs / 60)} min`;
  return `${Math.round(secs)} sec`;
}

// The crimes are grouped into tabs by rank: each crime unlocks at its own rank.
// Plain-English "what is this?" lines for new players. The city flavour (names and street scenes) stays;
// these say what you actually do and what to watch for, whichever city you are in.
const PLAIN: Record<string, string> = {
  pickpocket: "Steal a wallet from someone in a busy crowd. Easy and safe, but it doesn't pay much.",
  street_robbery: "Rob someone walking alone on a quiet street. Quick cash, but a bit risky.",
  shop_job: "Break into a small shop after it closes and empty the till. Pays more than pickpocketing.",
  car_breakin: "Break into a parked car and take whatever is inside.",
  warehouse: "Break into a warehouse and steal the goods. Big money if you aren't caught.",
  pub_shakedown: "Scare a pub landlord into handing over money. He's unlikely to call the police.",
  lorry_hijack: "Stop a delivery lorry and drive off with everything on it.",
  armoured: "Rob a van carrying cash. Big reward, but the police take notice.",
  jewellery: "Steal diamonds and jewels from a jeweller, then slip away quietly.",
  dockside_run: "Smuggle illegal goods past the customs officers at the docks.",
  bank_job: "Break into a bank vault and escape in a getaway car. Very risky, very rich.",
  train_robbery: "Stop a train at night and rob the goods van.",
  casino_heist: "Rob a casino's cash room. Guarded and risky, with a huge payout.",
  bullion_heist: "Steal a haul of gold bars. The biggest score there is, and the hardest."
};

const CRIME_TABS: { from: number; to: number }[] = [
  { from: 1, to: 3 },
  { from: 4, to: 6 },
  { from: 7, to: 11 },
  { from: 12, to: 13 }
];

// Every crime card is at least this tall, and a tier panel is four cards tall, so no tier looks bigger or smaller than another.
const CARD_H = 128;

// A slim picture strip for each crime. Drop art into public/images/crimes/<crime id>.webp
// (or .jpg / .png). Until it is there the strip is plain, and the little city picture still shows.
function CrimeBanner({
  crimeId,
  slot,
  name,
  locked
}: {
  crimeId: string;
  slot?: string;
  name: string;
  locked: boolean;
}) {
  const [attempt, setAttempt] = useState(0);
  const files = [`${crimeId}.webp`, `${crimeId}.jpg`, `${crimeId}.png`];
  return (
    <div
      style={{
        position: "relative",
        height: 54,
        overflow: "hidden",
        background: "linear-gradient(135deg, #2b2a24, #14130f)",
        borderBottom: "1px solid #6b5d3a"
      }}
    >
      {attempt < files.length && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={`/images/crimes/${files[attempt]}`}
          alt=""
          onError={() => setAttempt((a) => a + 1)}
          style={{
            position: "absolute",
            inset: 0,
            width: "100%",
            height: "100%",
            objectFit: "cover",
            opacity: locked ? 0.35 : 0.85
          }}
        />
      )}
      <div
        style={{
          position: "absolute",
          inset: 0,
          display: "flex",
          alignItems: "center",
          gap: 8,
          padding: "0 4px 0 4px",
          background: "linear-gradient(90deg, rgba(0,0,0,0.7), rgba(0,0,0,0.15))"
        }}
      >
        {slot && <GameImage slot={slot} width={46} height={46} dim={locked} />}
        <span
          style={{
            flex: 1,
            minWidth: 0,
            fontFamily: "Georgia, serif",
            fontSize: 14,
            fontWeight: 700,
            color: locked ? "#a9a28a" : "#f7efdb",
            textShadow: "0 1px 3px #000",
            lineHeight: 1.15
          }}
        >
          {name}
        </span>
      </div>
    </div>
  );
}

// Small original icons for the energy cost and the wait.
function BoltIcon({ color }: { color: string }) {
  return (
    <svg viewBox="0 0 12 16" width="11" height="14" aria-hidden="true" style={{ flexShrink: 0 }}>
      <path d="M7.4 0 L1 9 H5.2 L4 16 L11 6.6 H6.8 Z" fill={color} stroke="#3b2c06" strokeWidth="0.8" strokeLinejoin="round" />
    </svg>
  );
}

function ClockIcon({ color = "#c9bfa6" }: { color?: string }) {
  return (
    <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true" style={{ flexShrink: 0 }}>
      <circle cx="8" cy="8" r="6.6" fill="none" stroke={color} strokeWidth="1.4" />
      <path d="M8 4.2 V8.2 L10.8 9.8" fill="none" stroke={color} strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

// A bar that fills as your chance grows, full at 100%.
function ChanceBar({ chance }: { chance: number }) {
  const pct = Math.round(chance * 100);
  return (
    <div
      title={`${pct}% chance of success`}
      aria-label={`${pct}% chance of success`}
      style={{
        position: "relative",
        flex: 1,
        minWidth: 0,
        height: 14,
        background: "#120d09",
        border: "1px solid #55503f",
        borderRadius: 7,
        overflow: "hidden"
      }}
    >
      <div
        style={{
          width: `${Math.min(100, chance * 100)}%`,
          height: "100%",
          background: "linear-gradient(180deg, #d9b24a, #7a5a14)"
        }}
      />
      <span
        style={{
          position: "absolute",
          inset: 0,
          textAlign: "center",
          fontSize: 10,
          lineHeight: "13px",
          fontWeight: 700,
          color: "#fff",
          textShadow: "0 1px 1px #000"
        }}
      >
        {pct}% chance
      </span>
    </div>
  );
}

// Desktop view only: a taller card, like the Bootleggers one, same details as the phone.
function useDesktopView() {
  const [desk, setDesk] = useState(false);
  useEffect(() => {
    const read = () => setDesk(document.documentElement.getAttribute("data-view") === "desktop");
    read();
    const mo = new MutationObserver(read);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-view"] });
    return () => mo.disconnect();
  }, []);
  return desk;
}
function TallCrime({
  slot,
  name,
  text,
  locked,
  chance,
  energy,
  wait,
  halved,
  needsEnergy,
    label,
  disabled,
  onClick
}: {
  slot: string;
  name: string;
  text: string;
  locked: boolean;
  chance: number;
  energy: number;
  wait: string;
  halved: boolean;
  needsEnergy: boolean;
  label: string;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <div style={{ borderBottom: "1px solid #3d4a40", margin: "0 0 6px", border: "1px solid #6b5d3a", borderRadius: 9, overflow: "hidden", background: "#1f2a25", opacity: locked ? 0.7 : 1 }}>
      <div style={{ padding: "6px 10px", background: "#2a3630", borderBottom: "1px solid #3d4a41" }}>
        <div style={{ fontFamily: "Georgia, serif", fontSize: 15, fontWeight: 700, color: locked ? "#8a8470" : "#f7efdb" }}>{name}</div>
        <div style={{ fontSize: 12, color: "#b7ad93", lineHeight: 1.3 }}>{text}</div>
      </div>
      <div style={{ display: "flex", gap: 12, padding: "10px", alignItems: "flex-start" }}>
        <div style={{ flex: 1, minWidth: 0, display: "grid", gap: 7 }}>
          {locked ? (
            <div style={{ fontSize: 12, color: "#8a8470" }}>Locked</div>
          ) : (
            <>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span title={`${energy} energy`} style={{ display: "inline-flex", alignItems: "center", gap: 3, fontSize: 13, fontWeight: 700, color: needsEnergy ? "#f09a8c" : "#f2cf5a", whiteSpace: "nowrap" }}>
                  <BoltIcon color={needsEnergy ? "#e0735f" : "#f2cf5a"} />
                  {energy}
                </span>
                <span title="Wait before you can do it again" style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 13, color: halved ? "#f0c14b" : "#d8cfb6", whiteSpace: "nowrap" }}>
                  <ClockIcon color={halved ? "#f0c14b" : undefined} />
                  {wait}
                </span>
              </div>
              <ChanceBar chance={chance} />
            </>
          )}
        </div>
        <div style={{ display: "grid", gap: 6, justifyItems: "center", flexShrink: 0 }}>
          <GameImage slot={slot} width={78} height={78} dim={locked} />
          <button
            type="button"
            className="button"
            disabled={disabled}
            onClick={onClick}
            style={{ width: 84, padding: "5px 0", fontSize: 13, opacity: disabled ? 0.55 : 1, cursor: disabled ? "default" : "pointer" }}
          >
            {locked ? "Locked" : label}
          </button>
        </div>
      </div>
    </div>
  );
}

// The Crimes page, at /crimes.
export default function CrimesPage() {
  const g = useGame();
  const desk = useDesktopView();
  const isApp = useIsApp();
  const half = useHalfTimers().active;
  // The wait shown on each crime: halved (and marked) while Dolly's favour is running.
  const waitShown = (secs: number) => waitWords(half ? secs / 2 : secs);
  const [crimeTier, setCrimeTier] = useState(-1);
    // How many times you have tried each crime: your chance grows with every attempt.
  const [practice, setPractice] = useState<Record<string, number>>({});
  // The gun in your hand and the small boost it gives every crime (see gunCrimeBonus in src/lib/game.ts).
  const [gun, setGun] = useState<{ name: string; bonus: number } | null>(null);
  useEffect(() => {
    if (g.busy) return;
    let alive = true;
    fetch("/api/game/crime/practice", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (alive && d && d.practice && typeof d.practice === "object") setPractice(d.practice);
        if (alive && d) setGun(d.gun && typeof d.gun.bonus === "number" ? { name: String(d.gun.name), bonus: d.gun.bonus } : null);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [g.busy]);

  // Every crime is listed; the ones above your rank are greyed out with the rank that unlocks them.
  const crimeTiers = useMemo(
    () =>
      CRIME_TABS.map((t) => CRIMES.filter((c) => c.minRankLevel >= t.from && c.minRankLevel <= t.to)).filter(
        (list) => list.length > 0
      ),
    []
  );
  const topOpenTier = Math.max(
    0,
    crimeTiers.reduce((n, t, i) => (t[0].minRankLevel <= g.rankLevel ? i : n), 0)
  );
  // The Major tab sits after the last tier.
  const majorIndex = crimeTiers.length;
  const activeTier = crimeTier === -1 ? topOpenTier : Math.min(crimeTier, majorIndex);
  const onMajor = activeTier === majorIndex;

  // The four major jobs: open once every crime in their tier is at 100%.
  const [majors, setMajors] = useState<{ id: string; tier: number; open: boolean; wait: number; minEnergy: number; pay: number; mastered: number; total: number }[]>([]);
  useEffect(() => {
    if (!onMajor || g.busy) return;
    let alive = true;
    fetch("/api/game/crime/major", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (alive && d && Array.isArray(d.jobs)) setMajors(d.jobs);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [onMajor, g.busy, g.energy]);

  // Put a finger on a tier button and slide it along the row: whichever tier is under the finger opens.
  const [slide, setSlide] = useState(0);
  const tabsRef = useRef<HTMLDivElement | null>(null);
  function goTier(i: number) {
    if (i < 0 || i > majorIndex || i === activeTier) return;
    setSlide(i > activeTier ? 1 : -1);
    setCrimeTier(i);
  }
  function scrub(e: TouchEvent) {
    const t = e.touches[0];
    const row = tabsRef.current;
    if (!t || !row) return;
    const box = row.getBoundingClientRect();
    const i = Math.floor(((t.clientX - box.left) / box.width) * (crimeTiers.length + 1));
    goTier(Math.max(0, Math.min(majorIndex, i)));
  }

  // App only: everything the new Crimes page needs, worked out here so the rules stay in one place.
  function appTiers(): AppTier[] {
    return crimeTiers.map((list) => ({
      open: g.isAdmin || list[0].minRankLevel <= g.rankLevel,
      unlock: rankForLevel(list[0].minRankLevel),
      crimes: list.map((baseCrime): AppCrime => {
        const crime = crimeForCity(baseCrime, g.currentCity);
        const locked = !g.isAdmin && crime.minRankLevel > g.rankLevel;
        const wait = g.isAdmin ? 0 : g.crimeLeft(crime.id);
        const crimeEnergy = FREE_ENERGY ? 0 : energyCostFor(crimeEnergyOf(baseCrime), g.staminaLevel);
        const needsEnergy = !g.isAdmin && !FREE_ENERGY && g.energy < crimeEnergy;
        const jailed = !g.isAdmin && g.jailLeft > 0;
        return {
          id: crime.id,
          name: crime.name,
          locked,
          unlock: rankForLevel(crime.minRankLevel),
          energy: crimeEnergy,
          needsEnergy,
          wait: waitShown(crimeCooldownSeconds(crime.energyCost)),
          halved: half,
          chance: crimeChance(baseCrime, practice[crime.id] ?? 0, gun?.bonus ?? 0),
          label: jailed ? "Jailed" : wait > 0 ? clock(wait) : needsEnergy ? "No energy" : "Commit",
          disabled: g.busy || locked || wait > 0 || needsEnergy || jailed
        };
      })
    }));
  }
  function appMajors(): AppMajor[] {
    return MAJOR_CRIMES.map((m): AppMajor => {
      const info = majors.find((j) => j.tier === m.tier);
      const open = g.isAdmin || !!info?.open;
      const wait = g.isAdmin ? 0 : info?.wait ?? 0;
      const needsEnergy = !g.isAdmin && !FREE_ENERGY && !!info && g.energy < info.minEnergy;
      const jailed = !g.isAdmin && g.jailLeft > 0;
      return {
        id: m.id,
        name: m.name,
        tierNo: m.tier + 1,
        open,
        energy: info ? info.minEnergy : null,
        needsEnergy,
        cooldown: majorCooldownText(m.tier),
        pay: info ? `Pays about £${info.pay.toLocaleString("en-GB")}` : "",
        label: jailed ? "Jailed" : wait > 0 ? clock(wait) : needsEnergy ? "No energy" : "Go all in",
        disabled: g.busy || !open || wait > 0 || needsEnergy || jailed,
        progress: `Tier ${m.tier + 1}: ${info?.mastered ?? 0} of ${info?.total ?? crimeTiers[m.tier]?.length ?? 0} crimes done`
      };
    });
  }

  return (
    <div style={{ width: "100%", maxWidth: 560, margin: "0 auto", minWidth: 0 }}>
      <style>{`@keyframes crimeInR { from { opacity: 0; } to { opacity: 1; } } @keyframes crimeInL { from { opacity: 0; } to { opacity: 1; } }`}</style>
      {isApp ? (
        <div style={{ textAlign: "center", margin: "4px 0 8px" }}>
          <div style={{ fontFamily: "Georgia, 'Times New Roman', serif", fontSize: 22, lineHeight: 1.05, letterSpacing: 8, textIndent: 8, color: "#f0dca0", fontWeight: 700 }}>CRIMES</div>
          <div style={{ marginTop: 6, fontFamily: "system-ui, sans-serif", fontSize: 9.5, letterSpacing: 2.3, color: "#b9ad85", textTransform: "uppercase" }}>{g.currentCity} streets</div>
        </div>
      ) : (
        <div style={titleBarStyle}>Crimes</div>
      )}
      <HalfTimerBadge what="crime" />
      {/* A police raid in the city you're in: crimes pay more, but the law is everywhere. */}
      <RaidBanner onlyHere />

      {g.jailLeft > 0 && (
        <p className="notice">
          You are in jail for another {clock(g.jailLeft)}.{" "}
          <button
            type="button"
            onClick={() => g.go("Jail")}
            style={{ background: "none", border: 0, color: "#e4c04d", textDecoration: "underline", cursor: "pointer", fontSize: 12 }}
          >
            Go to the prison
          </button>
        </p>
      )}

      {g.notice && <p className="notice">{g.notice}</p>}

      {isApp ? (
        <CrimesApp
          tiers={appTiers()}
          majors={appMajors()}
          start={activeTier}
          onTier={(i) => setCrimeTier(i)}
          onCommit={(id) => g.commitCrime(id)}
        />
      ) : (
        <>
      <div
        ref={tabsRef}
        onTouchStart={scrub}
        onTouchMove={scrub}
        style={{ display: "flex", gap: 4, marginTop: 6, touchAction: "pan-y", userSelect: "none", WebkitUserSelect: "none" }}
      >
        {crimeTiers.map((t, i) => {
          const open = t[0].minRankLevel <= g.rankLevel;
          const on = i === activeTier;
          return (
            <button
              key={i}
              type="button"
              onClick={() => goTier(i)}
              style={{
                flex: 1,
                minWidth: 0,
                padding: "4px 0",
                fontSize: 13,
                                borderRadius: 9,
                border: open ? (on ? "1px solid #f0dfa8" : "1px solid #6b5d3a") : "1px solid rgba(255,255,255,0.18)",
                background: open
                  ? on
                    ? "#8f8668"
                    : "#4a4640"
                  : on
                    ? "linear-gradient(180deg, rgba(255,255,255,0.2), rgba(255,255,255,0.06))"
                    : "linear-gradient(180deg, rgba(255,255,255,0.1), rgba(255,255,255,0.03))",
                boxShadow: open ? undefined : "inset 0 1px 0 rgba(255,255,255,0.22)",
                                backdropFilter: open ? undefined : "blur(3px)",
                WebkitBackdropFilter: open ? undefined : "blur(3px)",
                color: open ? "#f7efdb" : "rgba(247,239,219,0.45)",
                opacity: open ? 1 : on ? 0.8 : 0.6,
                cursor: "pointer"
              }}
            >
              Tier {i + 1}
              {!open && <span style={{ fontSize: 11 }}> 🔒</span>}
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => goTier(majorIndex)}
          style={{
            flex: 1,
            minWidth: 0,
            padding: "4px 0",
            fontSize: 13,
            borderRadius: 9,
            border: onMajor ? "1px solid #f0b3a8" : "1px solid #7a3a30",
            background: onMajor ? "linear-gradient(180deg, #a3392b, #5a1a12)" : "linear-gradient(180deg, #6e2b21, #3d130d)",
            color: "#f7efdb",
            cursor: "pointer"
          }}
        >
          Major
        </button>
      </div>

      <div style={{ height: 4 }} />

      <div
        key={activeTier}
        style={{
          position: "relative",
          background: "#1f2a25",
          border: "1px solid #6b5d3a",
          borderRadius: 9,
          overflow: "hidden",
          color: "#f1e8d3",
          fontSize: 12,
          marginBottom: 6,
          minHeight: onMajor ? undefined : CARD_H * 4 + 2,
          animation: slide === 0 ? undefined : `${slide > 0 ? "crimeInR" : "crimeInL"} 0.15s ease-out`
        }}
      >
        {onMajor && (
          <div>
            {MAJOR_CRIMES.map((m) => {
              const info = majors.find((j) => j.tier === m.tier);
              const open = g.isAdmin || !!info?.open;
              const wait = g.isAdmin ? 0 : info?.wait ?? 0;
              const needsEnergy = !g.isAdmin && !FREE_ENERGY && !!info && g.energy < info.minEnergy;
              const jailed = !g.isAdmin && g.jailLeft > 0;
              const disabled = g.busy || !open || wait > 0 || needsEnergy || jailed;
              const label = jailed ? "Jailed" : wait > 0 ? clock(wait) : needsEnergy ? "No energy" : "Go all in";
              return (
                <div key={m.id} style={{ position: "relative", borderBottom: "1px solid #3d4a40" }}>
                  <CrimeBanner crimeId={m.id} name={`${m.name} (Tier ${m.tier + 1})`} locked={!open} />
                  <div style={{ padding: "5px 8px 7px" }}>
                  <div style={{ fontSize: 12, lineHeight: "16px", minHeight: 32, color: open ? "#e2d8bd" : "#a89f86", margin: "0 0 6px" }}>
                    {m.text}
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <span title="Energy cost" style={{ display: "inline-flex", alignItems: "center", gap: 3, fontSize: 13, fontWeight: 700, color: needsEnergy ? "#f09a8c" : "#f2cf5a", whiteSpace: "nowrap", flexShrink: 0 }}>
                      <BoltIcon color={needsEnergy ? "#e0735f" : "#f2cf5a"} />
                      {info ? info.minEnergy : ""}
                    </span>
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 13, color: "#d8cfb6", whiteSpace: "nowrap", flexShrink: 0 }}>
                      <ClockIcon />
                      {majorCooldownText(m.tier)}
                    </span>
                    <span style={{ flex: 1, minWidth: 0, fontSize: 12, color: "#a6f09c", textAlign: "right", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                      {open && info ? `Pays about £${info.pay.toLocaleString("en-GB")}` : ""}
                    </span>
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => g.commitCrime(m.id)}
                      style={{ ...btn, width: 72, padding: "3px 0", fontSize: 12, flexShrink: 0, opacity: disabled ? 0.5 : 1, cursor: disabled ? "default" : "pointer" }}
                    >
                      {open ? label : "Locked"}
                    </button>
                  </div>
                  </div>
                  {/* A major job that is not open yet sits behind the same grey smoke screen as a locked tier. */}
                  {!open && (
                    <div
                      style={{
                        position: "absolute",
                        inset: 0,
                        display: "flex",
                        flexDirection: "column",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: 2,
                        background: "radial-gradient(ellipse at 50% 40%, rgba(150,150,150,0.5), rgba(70,70,70,0.62))",
                        backdropFilter: "blur(3px)",
                        WebkitBackdropFilter: "blur(3px)",
                        fontFamily: "Georgia, serif",
                        letterSpacing: 0.5,
                        color: "rgba(255,255,255,0.8)",
                        textShadow: "0 1px 6px rgba(0,0,0,0.6)",
                        textAlign: "center"
                      }}
                    >
                      <span style={{ fontSize: 15 }}>Unlocks at 100% completion</span>
                      <span style={{ fontSize: 11 }}>
                        Tier {m.tier + 1}: {info?.mastered ?? 0} of {info?.total ?? crimeTiers[m.tier]?.length ?? 0} crimes done
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
        {!onMajor && crimeTiers[activeTier].map((baseCrime) => {
          const crime = crimeForCity(baseCrime, g.currentCity);
          const slot = `crimes/${slugify(g.currentCity)}/${crime.id}`;
          const locked = !g.isAdmin && crime.minRankLevel > g.rankLevel;
          const wait = g.isAdmin ? 0 : g.crimeLeft(crime.id);
          const crimeEnergy = FREE_ENERGY ? 0 : energyCostFor(crimeEnergyOf(baseCrime), g.staminaLevel);
                  const needsEnergy = !g.isAdmin && !FREE_ENERGY && g.energy < crimeEnergy;
          const jailed = !g.isAdmin && g.jailLeft > 0;
          const disabled = g.busy || locked || wait > 0 || needsEnergy || jailed;
          const label = jailed ? "Jailed" : wait > 0 ? clock(wait) : needsEnergy ? "No energy" : "Commit!";

          if (desk) {
            return (
              <TallCrime
                key={crime.id}
                slot={slot}
                name={crime.name}
                text={locked ? `Unlocks at ${rankForLevel(crime.minRankLevel)}` : PLAIN[crime.id] ?? crime.description}
                locked={locked}
                chance={crimeChance(baseCrime, practice[crime.id] ?? 0, gun?.bonus ?? 0)}
                energy={crimeEnergy}
                wait={waitShown(crimeCooldownSeconds(crime.energyCost))}
                halved={half}
                needsEnergy={needsEnergy}
                label={label}
                disabled={disabled}
                onClick={() => g.commitCrime(crime.id)}
              />
            );
          }

          return (
            <div key={crime.id} style={{ position: "relative", borderBottom: "1px solid #3d4a40", minHeight: CARD_H }}>
              <CrimeBanner
                crimeId={crime.id}
                slot={slot}
                name={crime.name}
                locked={locked}
              />
              <div style={{ padding: "5px 8px 6px", opacity: locked ? 0.55 : 1, filter: locked ? "grayscale(1)" : undefined }}>
                <div style={{ fontSize: 12, lineHeight: "16px", minHeight: 32, color: locked ? "#a89f86" : "#e2d8bd", marginBottom: 7 }}>
                  {locked ? `Unlocks at ${rankForLevel(crime.minRankLevel)}` : PLAIN[crime.id] ?? crime.description}
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span
                    title={`${crimeEnergy} energy`}
                    style={{ display: "inline-flex", alignItems: "center", gap: 3, fontSize: 13, fontWeight: 700, color: needsEnergy ? "#f09a8c" : "#f2cf5a", whiteSpace: "nowrap", flexShrink: 0 }}
                  >
                    <BoltIcon color={needsEnergy ? "#e0735f" : "#f2cf5a"} />
                    {crimeEnergy}
                  </span>
                  <span
                    title="Wait before you can do it again"
                    style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 13, color: half ? "#f0c14b" : "#d8cfb6", whiteSpace: "nowrap", flexShrink: 0 }}
                  >
                    <ClockIcon color={half ? "#f0c14b" : undefined} />
                    {waitShown(crimeCooldownSeconds(crime.energyCost))}
                  </span>
                  <ChanceBar chance={crimeChance(baseCrime, practice[crime.id] ?? 0, gun?.bonus ?? 0)} />
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => g.commitCrime(crime.id)}
                    style={{
                      ...btn,
                      width: 66,
                      padding: "3px 0",
                      fontSize: 12,
                      flexShrink: 0,
                      opacity: disabled ? 0.5 : 1,
                      cursor: disabled ? "default" : "pointer"
                    }}
                  >
                    {locked ? "Locked" : label}
                  </button>
                </div>
              </div>
            </div>
          );
        })}
        {/* A tier you haven't unlocked sits behind a grey smoke screen: you can just make out what is under it. */}
        {!onMajor && !g.isAdmin && crimeTiers[activeTier][0].minRankLevel > g.rankLevel && (
          <div
            style={{
              position: "absolute",
              inset: 0,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              background: "radial-gradient(ellipse at 50% 40%, rgba(150,150,150,0.5), rgba(70,70,70,0.62))",
              backdropFilter: "blur(3px)",
              WebkitBackdropFilter: "blur(3px)",
              fontFamily: "Georgia, serif",
              fontSize: 15,
              letterSpacing: 0.5,
              color: "rgba(255,255,255,0.8)",
              textShadow: "0 1px 6px rgba(0,0,0,0.6)"
            }}
          >
            Unlocks at {rankForLevel(crimeTiers[activeTier][0].minRankLevel)}
          </div>
        )}
      </div>
        </>
      )}
    </div>
  );
}
