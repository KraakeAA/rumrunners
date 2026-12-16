"use client";

import { useCallback, useEffect, useState } from "react";
import { CITIES } from "@/lib/venues";

// Police raids (see src/lib/raids.ts): one city at a time, for 15 minutes. Crimes there pay 50% more,
// but you are twice as likely to be caught.

export type RaidInfo = { city: string; startsAt: string; endsAt: string };

// The raid going on now, the city the player is in, and whether they can start or stop raids (head administrator).
// Checks again every minute, and the moment the raid runs out.
export function useRaid() {
  const [raid, setRaid] = useState<RaidInfo | null>(null);
  const [city, setCity] = useState("");
  const [staff, setStaff] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/raid", { cache: "no-store" });
      if (!r.ok) return;
      const d = await r.json();
      setRaid(d.raid ?? null);
      setCity(String(d.city ?? ""));
      setStaff(!!d.staff);
    } catch {
      /* try again next time */
    }
  }, []);

  useEffect(() => {
    load();
    const t = window.setInterval(load, 60_000);
    return () => window.clearInterval(t);
  }, [load]);

  // A clock for the countdown, ticking each second while a raid is on.
  useEffect(() => {
    if (!raid) return;
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [raid]);

  const left = raid ? Math.max(0, Math.round((new Date(raid.endsAt).getTime() - now) / 1000)) : 0;
  useEffect(() => {
    if (raid && left <= 0) load();
  }, [raid, left, load]);

  return { raid: raid && left > 0 ? raid : null, left, city, staff, reload: load, setRaid };
}

export function raidClock(secs: number): string {
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

// The flashing red light used on the banner and on the raided city's card.
export const RAID_CSS = `
@keyframes rrRaidFlash {
  0%, 100% { background-color: rgba(110, 14, 12, 0.85); border-color: #e0453a; box-shadow: 0 0 8px rgba(255, 40, 30, 0.45); }
  50% { background-color: rgba(45, 10, 8, 0.85); border-color: #6a1a14; box-shadow: 0 0 1px rgba(255, 40, 30, 0.1); }
}
@keyframes rrRaidCard {
  0%, 100% { box-shadow: 0 0 8px rgba(255, 40, 30, 0.5); border-color: #e0453a; }
  50% { box-shadow: 0 0 1px rgba(255, 40, 30, 0.1); border-color: #5a2a22; }
}
@keyframes rrRaidTint {
  0%, 100% { opacity: 0.16; }
  50% { opacity: 0.02; }
}
@keyframes rrSirenRed {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.2; }
}
@keyframes rrSirenBlue {
  0%, 100% { opacity: 0.2; }
  50% { opacity: 1; }
}
@media (prefers-reduced-motion: reduce) {
  .rr-raid-flash, .rr-raid-card, .rr-raid-tint, .rr-siren-red, .rr-siren-blue { animation: none !important; }
}
`;

// The red banner. With onlyHere, it only shows when the raid is in the city the player is standing in.
export function RaidBanner({ onlyHere = false }: { onlyHere?: boolean }) {
  const state = useRaid();
  return <RaidBannerView state={state} onlyHere={onlyHere} />;
}

// The same banner, using raid details the page already has (the Cities page shares them with its city cards).
export function RaidBannerView({ state, onlyHere = false, noBanner = false }: { state: ReturnType<typeof useRaid>; onlyHere?: boolean; noBanner?: boolean }) {
  const { raid, left, city, staff, setRaid } = state;
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [pick, setPick] = useState("");

  async function control(body: Record<string, unknown>) {
    setBusy(true);
    setNote("");
    try {
      const r = await fetch("/api/raid", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const d = await r.json().catch(() => ({}));
      setNote(d.message ?? d.error ?? "");
      if (r.ok) setRaid(d.raid ?? null);
    } catch {
      setNote("That could not be completed.");
    }
    setBusy(false);
  }

  const here = !!raid && raid.city === city;
  const showBanner = !noBanner && !!raid && (!onlyHere || here);

  return (
    <>
      <style>{RAID_CSS}</style>
      {showBanner && raid && (
        <div
          role="status"
          className="rr-raid-flash"
          style={{
            margin: "6px 0",
            padding: "8px 10px",
            border: "1px solid #e0453a",
            borderRadius: 4,
            color: "#fff1ea",
            textAlign: "center",
            animation: "rrRaidFlash 1.2s ease-in-out infinite"
          }}
        >
          <div style={{ fontFamily: "Georgia, serif", fontSize: 15, letterSpacing: 1, textShadow: "0 1px 3px #000" }}>
            🚨 POLICE RAID IN {raid.city.toUpperCase()} 🚨
          </div>
          <div style={{ fontSize: 12, marginTop: 2 }}>
            {here ? "You're in the thick of it. " : ""}Crimes in {raid.city} pay <strong>50% more</strong>, but you&apos;re{" "}
            <strong>twice as likely</strong> to be caught.
          </div>
          <div style={{ fontSize: 13, marginTop: 3, fontVariantNumeric: "tabular-nums" }}>
            Ends in <strong>{raidClock(left)}</strong>
          </div>
        </div>
      )}
      {staff && !onlyHere && (
        <div style={{ margin: "6px 0", padding: "6px 8px", border: "1px dashed #6b5d3a", borderRadius: 4, fontSize: 12, color: "#b7ad93" }}>
          <div style={{ marginBottom: 4 }}>Head admin: police raids</div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
            <select
              value={pick}
              onChange={(e) => setPick(e.target.value)}
              style={{ padding: "4px 6px", background: "#0e1411", color: "#f7efdb", border: "1px solid #6b5d3a", borderRadius: 3, fontSize: 16 }}
            >
              <option value="">Random city</option>
              {CITIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={busy}
              onClick={() => control({ action: "start", city: pick })}
              style={{ padding: "4px 10px", border: "1px solid #ff4a3a", borderRadius: 3, background: "#5a120c", color: "#fff1ea", fontSize: 12, cursor: "pointer" }}
            >
              Start a raid
            </button>
            {raid && (
              <button
                type="button"
                disabled={busy}
                onClick={() => control({ action: "end" })}
                style={{ padding: "4px 10px", border: "1px solid #6b5d3a", borderRadius: 3, background: "transparent", color: "#d4cab2", fontSize: 12, cursor: "pointer" }}
              >
                Call it off
              </button>
            )}
          </div>
          {note && <div style={{ marginTop: 4, color: "#e4c04d" }}>{note}</div>}
        </div>
      )}
    </>
  );
}
