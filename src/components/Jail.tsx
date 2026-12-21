"use client";

import { useCallback, useEffect, useState, type CSSProperties } from "react";
import Link from "next/link";
import { clock } from "@/components/EnergyBar";
import { GameImage } from "@/components/GameImage";
import { GOLD_SHOP } from "@/lib/goldshop";
import { GoldIcon } from "@/components/CurrencyIcons";
import { SCRIPT_JAIL_REASON } from "@/lib/scripters";

type Inmate = {
  username: string;
  rank: string;
  reason: string;
  security: number;
  remaining: number;
  crewName?: string | null;
  crewColor?: string | null;
};

type SewerInmate = {
  username: string;
  rank: string;
  offence: number;
  remaining: number;
  crewName?: string | null;
  crewColor?: string | null;
};

type Me = {
  username?: string;
  remaining: number;
  reason: string | null;
  security: number;
  selfBustUsed: boolean;
};

type BustStats = {
  wins: number;
  fails: number;
  streak: number;
  best: number;
  worst: number;
  milestones: { number: number; freed: string; date: string }[];
};

const bar: CSSProperties = {
  padding: "3px 8px",
  display: "flex",
  justifyContent: "space-between",
  alignItems: "center",
  fontFamily: "Georgia, serif",
  fontSize: 13,
  lineHeight: 1.25,
  color: "#f7efdb",
  background: "linear-gradient(180deg, #8a7038, #4d3d1c)",
  border: "1px solid #b0904a",
  borderRadius: "9px 9px 0 0",
  textShadow: "0 1px 2px #000",
};

// The box under a title bar: rounded at the bottom so the pair reads as one card.
const box: CSSProperties = { border: "1px solid #6b5d3a", borderTop: 0, borderRadius: "0 0 9px 9px", overflow: "hidden" };

const bustBtn: CSSProperties = {
  flexShrink: 0,
  padding: "3px 10px",
  border: "1px solid #b0904a",
  borderRadius: 8,
  background: "linear-gradient(180deg, #8a7038, #4d3d1c)",
  color: "#f7efdb",
  fontSize: 11,
  cursor: "pointer",
};

const hms = (secs: number) =>
  [Math.floor(secs / 3600), Math.floor((secs % 3600) / 60), secs % 60]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");

export default function JailSection({ onChanged, onBrokeOut }: { onChanged: () => void; onBrokeOut?: () => void }) {
  const [me, setMe] = useState<Me | null>(null);
  const [inmates, setInmates] = useState<Inmate[]>([]);
  // The Sewer: accounts the game thinks are scripts. The normal cells load first, and this is a switch to look at them.
  const [sewer, setSewer] = useState<SewerInmate[]>([]);
  const [view, setView] = useState<"prison" | "sewer">("prison");
  const [stats, setStats] = useState<BustStats | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [good, setGood] = useState(false);
  const [tick, setTick] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/game/jail", { cache: "no-store" });
      if (!r.ok) return;
      const d = await r.json();
      setMe(d.me);
      setStats(d.bustStats ?? null);
      setInmates(d.inmates ?? []);
      setSewer(d.sewer ?? []);
      setTick(0);
      // Tell the top-bar jail icon who is inside right now (seconds left on each sentence).
      window.dispatchEvent(new CustomEvent("rr-jail", { detail: (d.inmates ?? []).map((i: { remaining: number }) => i.remaining) }));
    } catch {
      /* keep what we have */
    }
  }, []);

  useEffect(() => {
    load();
    const poll = window.setInterval(load, 30000);
    const t = window.setInterval(() => setTick((n) => n + 1), 1000);
    return () => {
      window.clearInterval(poll);
      window.clearInterval(t);
    };
  }, [load]);

  // The little refresh button: reloads the cells and your own sentence, and updates the top bar too.
  async function refresh() {
    if (refreshing) return;
    setRefreshing(true);
    setMessage("");
    await Promise.all([load(), new Promise((resolve) => window.setTimeout(resolve, 600))]);
    onChanged();
    setRefreshing(false);
  }

  async function act(body: object) {
    setBusy(true);
    setMessage("");
    try {
      const r = await fetch("/api/game/jail", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const d = await r.json();
      setGood(Boolean(d.success));
      setMessage(d.message || d.error || "");
      // The full-screen popup is kept for milestone busts (1st, 10th, 25th...). Every other bust just shows the banner.
      if (d.success && d.milestone) onBrokeOut?.();
    } catch {
      setGood(false);
      setMessage("Unable to connect. Please try again.");
    } finally {
      setBusy(false);
      await load();
      onChanged();
    }
  }

  // Pay gold to walk out (the price comes from the Gold Shop list). A paid exit asks you to tap twice so it is never spent by accident.
  const outCost = GOLD_SHOP.find((i) => i.key === "jail")?.cost ?? 1;
  const [confirmOut, setConfirmOut] = useState(false);
  useEffect(() => {
    if (!confirmOut) return;
    const t = window.setTimeout(() => setConfirmOut(false), 4000);
    return () => window.clearTimeout(t);
  }, [confirmOut]);

  async function payOut() {
    if (outCost > 0 && !confirmOut) {
      setConfirmOut(true);
      return;
    }
    setConfirmOut(false);
    setBusy(true);
    setMessage("");
    try {
      const r = await fetch("/api/gold", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ item: "jail" })
      });
      const d = await r.json().catch(() => ({}));
      setGood(r.ok);
      setMessage(d.message || d.error || "");
    } catch {
      setGood(false);
      setMessage("Unable to connect. Please try again.");
    } finally {
      setBusy(false);
      await load();
      onChanged();
    }
  }

  const myLeft = me ? Math.max(0, me.remaining - tick) : 0;
  const locked = myLeft > 0;
  // Anyone still inside, with you always at the top.
  const visible = inmates
    .filter((i) => Math.max(0, i.remaining - tick) > 0)
    .sort((a, b) => Number(b.username === me?.username) - Number(a.username === me?.username));

  const sewerVisible = sewer.filter((i) => Math.max(0, i.remaining - tick) > 0);
  const inSewer = me?.reason === SCRIPT_JAIL_REASON && locked;
  const tabBtn = (on: boolean): CSSProperties => ({
    flex: 1,
    padding: "3px 6px",
    fontSize: 12,
    cursor: "pointer",
    border: "1px solid #6b5d3a",
    borderRadius: 9,
    background: on ? "linear-gradient(180deg, #8a7038, #4d3d1c)" : "#1c2621",
    color: on ? "#f7efdb" : "#b7ad93"
  });

  return (
    <div style={{ width: "100%", maxWidth: 560, margin: "0 auto", minWidth: 0 }}>
      <div style={bar}>
        <span style={{ flex: 1, textAlign: "center" }}>{view === "sewer" ? "The Sewer" : "Pentonville Prison"}</span>
      </div>

      {/* The prison picture, with the result of what you just tried sitting on top of it. */}
      <div style={{ position: "relative", height: 130, overflow: "hidden", background: "#14110d", border: "1px solid #6b5d3a", borderTop: 0, borderRadius: "0 0 9px 9px" }}>
        <div style={{ position: "absolute", inset: 0, opacity: 0.85 }}>
          <GameImage slot="banners/jail" width="100%" height="100%" bare />
        </div>
        {message && (
          <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", padding: "0 14px" }}>
            <div
              role="status"
              style={{
                maxWidth: "88%",
                padding: "8px 16px",
                textAlign: "center",
                fontSize: 14,
                lineHeight: 1.3,
                color: "#fff",
                background: good ? "rgba(30, 96, 48, 0.92)" : "rgba(104, 34, 34, 0.92)",
                border: `1px solid ${good ? "#4fae66" : "#c4503f"}`,
                borderRadius: 9,
                boxShadow: "0 2px 10px rgba(0,0,0,0.6)"
              }}
            >
              {message}
            </div>
          </div>
        )}
      </div>

      <div style={{ display: "flex", gap: 4, marginTop: 4 }}>
        <button type="button" onClick={() => setView("prison")} style={tabBtn(view === "prison")}>
          Prison
        </button>
        <button type="button" onClick={() => setView("sewer")} style={tabBtn(view === "sewer")}>
          Scripters ({sewerVisible.length})
        </button>
      </div>

      {view === "sewer" && (
        <>
          <div style={{ ...bar, marginTop: 4 }}>
            <span style={{ flex: 1, textAlign: "center" }}>In the Sewer ({sewerVisible.length})</span>
          </div>
          <div style={box}>
            {sewerVisible.length === 0 && (
              <div style={{ padding: 10, textAlign: "center", fontSize: 12, color: "#b7ad93" }}>The Sewer is empty.</div>
            )}
            {sewerVisible.map((i) => (
              <div key={i.username} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, padding: "3px 8px", borderBottom: "1px solid #2b3630", background: "#1a231d" }}>
                <span style={{ display: "grid", minWidth: 0 }}>
                  <span style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
                    {i.crewColor ? <span title={i.crewName ?? undefined} style={{ width: 9, height: 9, flexShrink: 0, background: i.crewColor }} /> : null}
                    <Link href={`/profile/${encodeURIComponent(i.username)}`} style={{ color: "#f7efdb", textDecoration: "none", fontSize: 12, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {i.username}
                    </Link>
                  </span>
                  <span style={{ fontSize: 10, lineHeight: 1.2, marginTop: 1, color: "#c9a06a" }}>
                    {SCRIPT_JAIL_REASON}
                    {i.offence > 1 ? ` · offence ${i.offence}` : ""}
                  </span>
                </span>
                <span style={{ fontSize: 11, color: "#c9bfa6", fontVariantNumeric: "tabular-nums", flexShrink: 0 }}>
                  {hms(Math.max(0, i.remaining - tick))}
                </span>
              </div>
            ))}
          </div>
          <div style={{ marginTop: 6, fontSize: 10, lineHeight: 1.4, color: "#a89f86", textAlign: "center" }}>
            The game watches for scripts and macros. Nobody can break out of the Sewer or be busted out of it, and gold will not buy a way out. A first offence can be bailed by passing the two human checks. After that, you serve the time.
          </div>
        </>
      )}
            {view === "prison" && (
      <>
      <div style={{ ...bar, marginTop: 4 }}>
        <span style={{ flex: 1, textAlign: "center" }}>Inmates ({visible.length})</span>
        <button
          type="button"
          aria-label="Refresh"
          onClick={refresh}
          disabled={refreshing}
          style={{ background: "none", border: 0, color: "#f7efdb", fontSize: 16, cursor: "pointer", opacity: refreshing ? 0.5 : 1 }}
        >
          <span style={{ display: "inline-block", animation: refreshing ? "rr-jail-spin 0.8s linear infinite" : "none" }}>⟳</span>
          <style>{`@keyframes rr-jail-spin { to { transform: rotate(360deg); } }`}</style>
        </button>
      </div>

      <div style={box}>
        {visible.length === 0 && (
          <div style={{ padding: 10, textAlign: "center", fontSize: 12, color: "#b7ad93" }}>
            The cells are empty.
          </div>
        )}

        {visible.map((i) => (
          <div
            key={i.username}
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 8,
              padding: "3px 8px",
              borderBottom: "1px solid #2b3630",
              background: "#1c2621",
            }}
          >
            <span style={{ display: "grid", minWidth: 0 }}>
              <span style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
                {i.crewColor ? (
                  <span
                    title={i.crewName ?? undefined}
                    style={{ width: 9, height: 9, flexShrink: 0, background: i.crewColor }}
                  />
                ) : null}
                <Link
                  href={`/profile/${encodeURIComponent(i.username)}`}
                  style={{
                    color: "#f7efdb",
                    textDecoration: "none",
                    fontSize: 12,
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}
                >
                  {i.username}
                </Link>
              </span>
              {/* Why they are inside, under their name. */}
              <span style={{ fontSize: 10, lineHeight: 1.2, marginTop: 1, color: "#a89f86", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {i.reason}
              </span>
            </span>
            <span style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
              <span style={{ fontSize: 11, color: "#c9bfa6", fontVariantNumeric: "tabular-nums" }}>
                {hms(Math.max(0, i.remaining - tick))}
              </span>
              {i.username === me?.username ? (
                <button
                  type="button"
                  disabled={busy || !!me?.selfBustUsed}
                  onClick={() => act({ action: "self" })}
                  style={{ ...bustBtn, opacity: busy || !!me?.selfBustUsed ? 0.55 : 1 }}
                >
                  {me?.selfBustUsed ? "Tried" : "Break out"}
                </button>
              ) : !locked ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => act({ action: "bust", username: i.username })}
                  style={{ ...bustBtn, opacity: busy ? 0.55 : 1 }}
                >
                  Bust out
                </button>
              ) : null}
            </span>
          </div>
        ))}
      </div>

      </>
      )}

      {locked && !inSewer && (
        <button
          type="button"
          disabled={busy}
          onClick={payOut}
                    style={{
            display: "block",
            margin: "6px auto 0",
            padding: "4px 16px",
            border: "1px solid #b9b9b0",
            borderRadius: 9,
            background: "linear-gradient(180deg, #9a9a94, #5e5e58)",
            boxShadow: "inset 0 1px 0 rgba(255,255,255,0.3), 0 1px 3px rgba(0,0,0,0.5)",
            color: "#fff",
            textShadow: "0 1px 1px rgba(0,0,0,0.6)",
            fontSize: 12,
            cursor: busy ? "default" : "pointer",
            opacity: busy ? 0.55 : 1
          }}
        >
          <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
            {confirmOut ? "Tap again to spend" : "Get out of jail"}
            <GoldIcon size={12} />
            {outCost}
          </span>
        </button>
      )}

      {stats && (
        <>
          <div style={{ ...bar, marginTop: 8 }}>
            <span style={{ flex: 1, textAlign: "center" }}>Your Statistics</span>
          </div>
          <div style={box}>
            {(() => {
              const total = stats.wins + stats.fails;
              const pct = (n: number) => (total > 0 ? ((n / total) * 100).toFixed(1) : "0.0");
              const rows: [string, string, boolean][] = [
                ["Successful:", `${stats.wins.toLocaleString("en-GB")} (${pct(stats.wins)}%)`, false],
                ["Failed:", `${stats.fails.toLocaleString("en-GB")} (${pct(stats.fails)}%)`, false],
                ["Total:", total.toLocaleString("en-GB"), false],
                ["Current Streak:", String(stats.streak), stats.streak < 0],
                ["Best Streak:", String(stats.best), false],
                ["Worst Streak:", String(stats.worst), false]
              ];
              return rows.map(([label, value, bad], i) => (
                <div
                  key={label}
                  style={{
                    display: "grid",
                    gridTemplateColumns: "34% 1fr",
                    borderTop: i === 0 ? 0 : "1px solid #6b5d3a",
                    fontSize: 11
                  }}
                >
                  <div style={{ padding: "3px 6px", background: "#2a382f", borderRight: "1px solid #6b5d3a", color: "#f1e8d3" }}>{label}</div>
                  <div style={{ padding: "3px 6px", background: bad ? "#523b3b" : "#222e27", color: "#f1e8d3" }}>{value}</div>
                </div>
              ));
            })()}
          </div>

          <div style={{ ...bar, marginTop: 8 }}>
            <span style={{ flex: 1, textAlign: "center" }}>Milestone Busts</span>
          </div>
          <div style={{ ...box, fontSize: 11 }}>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "18% 1fr 30%",
                padding: "3px 8px",
                fontWeight: 400,
                background: "#2a382f",
                borderBottom: "1px solid #6b5d3a"
              }}
            >
              <span>Bust</span>
              <span style={{ textAlign: "center" }}>Username</span>
              <span style={{ textAlign: "right" }}>Date</span>
            </div>
            {stats.milestones.length === 0 && (
              <div style={{ padding: 8, textAlign: "center", fontSize: 12, color: "#b7ad93", background: "#222e27" }}>
                No milestone busts yet. Your 1st, 10th, 25th, 50th and 100th are recorded here.
              </div>
            )}
            {stats.milestones.map((m) => (
              <div
                key={m.number}
                style={{ display: "grid", gridTemplateColumns: "18% 1fr 30%", padding: "3px 8px", background: "#222e27", borderTop: "1px solid #2b3630" }}
              >
                <span>{m.number.toLocaleString("en-GB")}</span>
                <span style={{ textAlign: "center" }}>
                  <Link href={`/profile/${encodeURIComponent(m.freed)}`} style={{ color: "#f7efdb", textDecoration: "none" }}>
                    {m.freed}
                  </Link>
                </span>
                <span style={{ textAlign: "right" }}>{m.date}</span>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
