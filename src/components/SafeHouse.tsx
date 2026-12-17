"use client";

import { useCallback, useEffect, useState, type CSSProperties } from "react";
import Link from "next/link";

// The Safe House page: the 12-hour time bank as a ring, Enter and Leave, the fee, and why you can't go in
// if something stops you. The rules are in lib/safehouse.ts.

type SafeData = {
  owned: boolean;
  inside: boolean;
  leftMs: number;
  dailyMs: number;
  fee: number;
  half: boolean;
  money: number;
  block: string | null;
  until: string | null;
};

const GOLD = "#e4c04d";

function clock(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
}

const box: CSSProperties = {
  marginTop: 12,
  border: "1px solid #4a3f26",
  borderRadius: 12,
  background: "linear-gradient(180deg, #18201b, #0f1512)",
  overflow: "hidden"
};

function Ring({ left, total, inside }: { left: number; total: number; inside: boolean }) {
  const r = 86;
  const len = 2 * Math.PI * r;
  const frac = Math.max(0, Math.min(1, left / Math.max(1, total)));
  return (
    <svg viewBox="0 0 200 200" width="210" height="210" aria-hidden="true" style={{ display: "block", margin: "0 auto" }}>
      <defs>
        <linearGradient id="sh-ring" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={inside ? "#9fe0b0" : "#ffe9a0"} />
          <stop offset="1" stopColor={inside ? "#2f8f5f" : "#a8822f"} />
        </linearGradient>
        <radialGradient id="sh-core" cx="0.5" cy="0.4" r="0.6">
          <stop offset="0" stopColor={inside ? "#1d3a2a" : "#2e2713"} />
          <stop offset="1" stopColor="#0b0f0d" />
        </radialGradient>
      </defs>
      <circle cx="100" cy="100" r="96" fill="url(#sh-core)" stroke="#2a2414" strokeWidth="2" />
      <circle cx="100" cy="100" r={r} fill="none" stroke="#1d2520" strokeWidth="12" />
      <circle
        cx="100"
        cy="100"
        r={r}
        fill="none"
        stroke="url(#sh-ring)"
        strokeWidth="12"
        strokeLinecap="round"
        strokeDasharray={`${len * frac} ${len}`}
        transform="rotate(-90 100 100)"
        style={{ transition: "stroke-dasharray 900ms ease", filter: `drop-shadow(0 0 6px ${inside ? "rgba(111,207,140,0.7)" : "rgba(228,192,77,0.6)"})` }}
      />
    </svg>
  );
}

export default function SafeHouse() {
  const [data, setData] = useState<SafeData | null>(null);
  const [loadedAt, setLoadedAt] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/safehouse", { cache: "no-store" });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || "The safe house could not be reached.");
      setData(d);
      setLoadedAt(Date.now());
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "The safe house could not be reached.");
    }
  }, []);

  useEffect(() => {
    load();
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [load]);

  // Inside, the clock counts down; when it runs out, look again (you've been put out).
  const left = data ? (data.inside ? Math.max(0, data.leftMs - (now - loadedAt)) : data.leftMs) : 0;
  useEffect(() => {
    if (data?.inside && left <= 0) load();
  }, [data?.inside, left, load]);

  async function act(action: "enter" | "leave") {
    setBusy(true);
    setError("");
    setNote("");
    try {
      const r = await fetch("/api/safehouse", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) setError(d.error || "That didn't work.");
      else setNote(d.message || "");
      await load();
    } catch {
      setError("Unable to connect. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  if (!data) {
    return <div style={{ maxWidth: 560, margin: "0 auto", padding: 16, textAlign: "center", color: error ? "#f09a8c" : "#b7ad93" }}>{error || "Knocking on the door…"}</div>;
  }

  if (!data.owned) {
    return (
      <div style={{ maxWidth: 560, margin: "0 auto", color: "#f1e8d3" }}>
        <div style={{ ...box, marginTop: 0, padding: "22px 16px", textAlign: "center", background: "radial-gradient(120% 90% at 50% 0%, #3d3112 0%, #15110a 70%)", border: "1px solid #7a6330" }}>
          <div style={{ fontSize: 48 }}>🏠</div>
          <div style={{ fontFamily: "Georgia, serif", fontSize: 22, color: GOLD, marginTop: 6 }}>The Safe House</div>
          <p style={{ margin: "10px 0 0", fontSize: 13, color: "#d4cab2", lineHeight: 1.5 }}>
            A locked room above a pawnbroker&apos;s where nobody can find you. Hide there while you sleep: detectives lose your trail and nobody can shoot you.
          </p>
          <p style={{ margin: "10px 0 0", fontSize: 12, color: "#cfb27a" }}>It&apos;s the first Gold reward on the Racket Pass, and you keep it through every reset.</p>
          <Link
            href="/racketpass"
            style={{ display: "inline-block", marginTop: 14, padding: "9px 20px", borderRadius: 999, border: "2px solid #ffe39a", background: "linear-gradient(180deg, #f5d57a, #c99a32 60%, #a8822f)", color: "#2a1d05", fontWeight: 800, textDecoration: "none" }}
          >
            Open the Racket Pass
          </Link>
        </div>
      </div>
    );
  }

  const canEnter = !data.inside && !data.block && data.leftMs >= 60_000 && data.money >= data.fee;
  return (
    <div style={{ maxWidth: 560, margin: "0 auto", color: "#f1e8d3", fontSize: 13 }}>
      <div
        style={{
          ...box,
          marginTop: 0,
          padding: "16px 12px 18px",
          textAlign: "center",
          border: `1px solid ${data.inside ? "#2f6b44" : "#7a6330"}`,
          background: data.inside ? "radial-gradient(120% 90% at 50% 0%, #163322 0%, #0b120e 70%)" : "radial-gradient(120% 90% at 50% 0%, #3d3112 0%, #15110a 70%)"
        }}
      >
        <div style={{ fontFamily: "Georgia, serif", fontSize: 22, color: data.inside ? "#9fe0b0" : GOLD }}>🏠 Safe House</div>
        <div style={{ fontSize: 12, color: "#b7ad93", marginTop: 2 }}>{data.inside ? "You're lying low. Nobody can touch you." : "Out on the street."}</div>
        <div style={{ position: "relative", marginTop: 10 }}>
          <Ring left={left} total={data.dailyMs} inside={data.inside} />
          <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
            <div style={{ fontSize: 10, letterSpacing: 2, color: "#9a937d" }}>{data.inside ? "TIME LEFT INSIDE" : "TODAY'S BANK"}</div>
            <div style={{ fontSize: 30, fontWeight: 800, fontVariantNumeric: "tabular-nums", color: "#f7efdb", textShadow: "0 2px 0 #000" }}>{clock(left)}</div>
            <div style={{ fontSize: 11, color: "#9a937d" }}>of 12:00:00</div>
          </div>
        </div>

        {note && <div style={{ marginTop: 12, padding: "8px 12px", borderRadius: 10, background: "#16301f", border: "1px solid #2f6b44", color: "#bfeccb" }}>{note}</div>}
        {error && <div role="alert" style={{ marginTop: 12, padding: "8px 12px", borderRadius: 10, background: "#3a1a16", border: "1px solid #7a3a30", color: "#f5b3a8" }}>{error}</div>}
        {!data.inside && data.block && <div style={{ marginTop: 12, padding: "8px 12px", borderRadius: 10, background: "#2a1d14", border: "1px solid #7a5a3a", color: "#f0c79a" }}>🚫 {data.block}</div>}

        {data.inside ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => act("leave")}
            style={{ marginTop: 14, padding: "11px 30px", borderRadius: 999, border: "2px solid #9fe0b0", background: "linear-gradient(180deg, #3aa36b, #1f6b44)", color: "#fff", fontFamily: "inherit", fontSize: 15, fontWeight: 800, cursor: "pointer" }}
          >
            Leave the safe house
          </button>
        ) : (
          <button
            type="button"
            disabled={busy || !canEnter}
            onClick={() => act("enter")}
            style={{
              marginTop: 14,
              padding: "11px 30px",
              borderRadius: 999,
              border: `2px solid ${canEnter ? "#ffe39a" : "#6b5d3a"}`,
              background: canEnter ? "linear-gradient(180deg, #f5d57a, #c99a32 60%, #a8822f)" : "#2a2a24",
              color: canEnter ? "#2a1d05" : "#8f8873",
              fontFamily: "inherit",
              fontSize: 15,
              fontWeight: 800,
              cursor: canEnter ? "pointer" : "default",
              boxShadow: canEnter ? "0 4px 14px rgba(228,192,77,0.4)" : "none"
            }}
          >
            Go in · £{data.fee.toLocaleString("en-GB")}
          </button>
        )}
        {!data.inside && data.money < data.fee && <div style={{ marginTop: 6, fontSize: 11, color: "#f0c79a" }}>You need £{data.fee.toLocaleString("en-GB")} on you.</div>}
        {data.half && <div style={{ marginTop: 6, fontSize: 11, color: "#cfb27a" }}>Half-price entry (Racket Pass tier 10).</div>}
      </div>

      <div style={box}>
        <div style={{ padding: "8px 12px", fontFamily: "Georgia, serif", fontSize: 15, background: "linear-gradient(180deg, #2a2414, #17140b)", borderBottom: "1px solid #4a3f26" }}>House rules</div>
        <ul style={{ margin: 0, padding: "8px 12px 10px 28px", lineHeight: 1.6, color: "#d4cab2" }}>
          <li>12 hours a day. The clock only runs while you&apos;re inside, and the bank refills at midnight.</li>
          <li>Inside, detectives can&apos;t find you and nobody can shoot you.</li>
          <li>Do anything in the game (a crime, travel, a trade) and you wake up and leave.</li>
          <li>No hiding once a detective has found you, or for 30 minutes after you shoot someone.</li>
          <li>If anyone in your crew was shot in the last 2 hours, the door stays shut.</li>
          <li>Going in costs £2,000 for every rank level{data.half ? " (half for you)" : ""}.</li>
        </ul>
      </div>
    </div>
  );
}
