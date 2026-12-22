"use client";

import { useCallback, useEffect, useState } from "react";
import { timerClock, type TimerRow } from "@/lib/timers";

// The timers a player has picked in Profile > Timers, shown on the menu.
// The phone menu shows them under the menu buttons; desktop view shows them in the right-hand column.
type Props = {
  onGo: (page: string) => void;
  desktop?: boolean;
  active?: boolean; // false stops it loading (e.g. the desktop box while on the phone view)
  app?: boolean; // the app menu: timers drawn as little gold cards
};

// The last timers fetched, kept while the game is open, so the menu shows them the moment it opens instead of popping in.
let cache: { rows: TimerRow[]; at: number } | null = null;

export default function MenuTimers({ onGo, desktop = false, active = true, app = false }: Props) {
  const [rows, setRows] = useState<TimerRow[] | null>(cache ? cache.rows : null);
  const [loadedAt, setLoadedAt] = useState(cache ? cache.at : 0);
  const [, setTick] = useState(0);

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/timers", { cache: "no-store" });
      if (!r.ok) return;
      const j = await r.json();
      const show: string[] = Array.isArray(j.show) ? j.show : [];
      const all: TimerRow[] = Array.isArray(j.timers) ? j.timers : [];
      const picked = all.filter((t) => show.includes(t.key));
      const at = Date.now();
      cache = { rows: picked, at };
      setRows(picked);
      setLoadedAt(at);
    } catch {
      /* keep what is on screen */
    }
  }, []);

  useEffect(() => {
    if (!active) return;
    load();
    const tick = window.setInterval(() => setTick((n) => n + 1), 1000);
    const poll = window.setInterval(() => {
      if (!document.hidden) load();
    }, 20000);
    // Doing a crime, a theft or a drink starts a timer, so look again shortly after any tap.
    let soon = 0;
    const onClick = () => {
      window.clearTimeout(soon);
      soon = window.setTimeout(load, 1500);
    };
    const onShow = () => {
      if (!document.hidden) load();
    };
    document.addEventListener("click", onClick);
    document.addEventListener("visibilitychange", onShow);
    window.addEventListener("rr:timers", load);
    return () => {
      window.clearInterval(tick);
      window.clearInterval(poll);
      window.clearTimeout(soon);
      document.removeEventListener("click", onClick);
      document.removeEventListener("visibilitychange", onShow);
      window.removeEventListener("rr:timers", load);
    };
  }, [active, load]);

  if (!active || !rows) return null;
  const spent = Math.floor((Date.now() - loadedAt) / 1000);
  const go = (t: TimerRow) => {
    if (t.page) onGo(t.page);
  };

  if (desktop) {
    return (
      <div className="rc-box">
        <p className="rc-head">Timers</p>
        {rows.length === 0 ? (
          <div className="rc-line" style={{ fontStyle: "italic" }}>None picked</div>
        ) : (
          rows.map((t) => {
            const s = t.seconds - spent;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => go(t)}
                style={{
                  display: "flex",
                  width: "100%",
                  justifyContent: "space-between",
                  gap: 6,
                  padding: "2px 8px",
                  background: "none",
                  border: 0,
                  font: "inherit",
                  fontSize: 11,
                  color: "#f1e8d3",
                  cursor: t.page ? "pointer" : "default",
                  textAlign: "left"
                }}
              >
                <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{t.name}</span>
                <strong style={{ flexShrink: 0, color: s > 0 ? "#e4c04d" : "#6fcf6f" }}>{s > 0 ? timerClock(s) : t.ready}</strong>
              </button>
            );
          })
        )}
      </div>
    );
  }

  if (app) {
    return (
      <>
        <div style={{ display: "flex", alignItems: "center", gap: 10, margin: "9px 4px 6px" }}>
          <span style={{ fontFamily: "Georgia, serif", fontSize: 15, color: "#f7efdb" }}>Timers</span>
          <span style={{ flex: 1, height: 1, background: "rgba(247,239,219,0.5)" }} />
        </div>
        {rows.length === 0 ? (
          <p style={{ margin: "4px 0 0", textAlign: "center", fontSize: 13, fontStyle: "italic", color: "#b7ad93" }}>
            No timers picked. Choose them in Profile, on the Timers tab.
          </p>
        ) : (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 7 }}>
            {rows.map((t) => {
              const s = t.seconds - spent;
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => go(t)}
                  style={{
                    minWidth: 0,
                    padding: "4px 8px",
                    border: "1px solid #a08340",
                    borderRadius: 10,
                    background: "linear-gradient(180deg, rgba(255,255,255,0.05), rgba(0,0,0,0.3)), #1b2822",
                    color: "#b7ad93",
                    fontFamily: "Georgia, serif",
                    fontSize: 11,
                    textAlign: "left",
                    cursor: t.page ? "pointer" : "default",
                    WebkitAppearance: "none"
                  }}
                >
                  <span style={{ display: "block", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{t.name}</span>
                  <strong style={{ display: "block", marginTop: 0, fontSize: 14, color: s > 0 ? "#e4c04d" : "#6fcf6f" }}>{s > 0 ? timerClock(s) : t.ready}</strong>
                </button>
              );
            })}
          </div>
        )}
      </>
    );
  }

  return (
    <>
      <div style={{ display: "flex", alignItems: "center", gap: 10, margin: "14px 4px 4px" }}>
        <span style={{ fontFamily: "Georgia, serif", fontSize: 15, color: "#f7efdb" }}>Timers</span>
        <span style={{ flex: 1, height: 1, background: "rgba(247,239,219,0.55)" }} />
      </div>
      {rows.length === 0 ? (
        <p style={{ margin: "4px 0 0", textAlign: "center", fontSize: 13, fontStyle: "italic", color: "#b7ad93" }}>
          No timers picked. Choose them in Profile, on the Timers tab.
        </p>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 4 }}>
          {rows.map((t) => {
            const s = t.seconds - spent;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => go(t)}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 6,
                  minWidth: 0,
                  padding: "5px 8px",
                  border: "1px solid #3d4a41",
                  background: "#171d1a",
                  color: "#f1e8d3",
                  font: "inherit",
                  fontSize: 13,
                  cursor: t.page ? "pointer" : "default",
                  textAlign: "left"
                }}
              >
                <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{t.name}</span>
                <strong style={{ flexShrink: 0, color: s > 0 ? "#e4c04d" : "#6fcf6f" }}>{s > 0 ? timerClock(s) : t.ready}</strong>
              </button>
            );
          })}
        </div>
      )}
    </>
  );
}
