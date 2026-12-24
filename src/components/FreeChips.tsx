"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { commas } from "@/lib/commas";
import type { FreeInfo } from "@/lib/freechips";

// Free chips at a casino. The owner puts money in a pool and sets what each player can claim. Players claim once,
// the chips only work at that casino, they are bet before the player's cash, and winnings are paid as cash.
// Used on the website and in the app: the player banner above the game, and the owner's panel.

const gbp = (n: number) => `£${Math.floor(n).toLocaleString("en-GB")}`;
const GOLD = "#a08340";
const GOLD_TEXT = "#e4c482";
const PANEL = "#1b2822";

async function postFree(payload: Record<string, unknown>): Promise<{ ok: boolean; error?: string; message?: string }> {
  try {
    const r = await fetch("/api/venues/freechips", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    const body = (await r.json().catch(() => ({}))) as { error?: string; message?: string };
    return { ok: r.ok, error: body.error, message: body.message };
  } catch {
    return { ok: false, error: "Could not reach the server." };
  }
}

// The player's free chips at this casino, kept up to date. refresh() is safe to call often.
export function useFreeChips(city: string, game: string, enabled: boolean) {
  const [info, setInfo] = useState<FreeInfo | null>(null);
  const last = useRef(0);
  const refresh = useCallback(async () => {
    if (!enabled) return;
    last.current = Date.now();
    try {
      const r = await fetch(`/api/venues/freechips?city=${encodeURIComponent(city)}&game=${encodeURIComponent(game)}`, { cache: "no-store" });
      if (!r.ok) return;
      setInfo((await r.json()) as FreeInfo);
    } catch {
      /* ignore */
    }
  }, [city, game, enabled]);

  useEffect(() => {
    if (!enabled) return;
    refresh();
    const t = window.setInterval(() => {
      if (document.visibilityState === "visible") refresh();
    }, 6000);
    return () => window.clearInterval(t);
  }, [refresh, enabled]);

  return { info, refresh };
}

// Sits above the game. Nothing shows when there is nothing to claim and no free chips left.
export function FreeChipsBanner({
  city,
  game,
  info,
  refresh,
  onCash
}: {
  city: string;
  game: string;
  info: FreeInfo | null;
  refresh: () => void;
  onCash: (cash: number) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  if (!info || info.isOwner) return null;

  const box: CSSProperties = {
    margin: "0 0 6px",
    padding: "6px 8px",
    border: `1px solid ${GOLD}`,
    background: PANEL,
    color: "#f1e8d3",
    fontFamily: "Georgia, serif",
    fontSize: 13,
    lineHeight: 1.3,
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    minWidth: 0
  };
  const text: CSSProperties = { minWidth: 0, overflow: "hidden", textOverflow: "ellipsis" };

  async function claim() {
    setBusy(true);
    setNote("");
    const r = await postFree({ action: "claim", city, game });
    setNote(r.ok ? "" : r.error ?? "");
    setBusy(false);
    refresh();
    if (r.ok) {
      try {
        const res = await fetch("/api/venues", { cache: "no-store" });
        const d = (await res.json()) as { me?: { money?: number } };
        if (typeof d.me?.money === "number") onCash(d.me.money);
      } catch {
        /* ignore */
      }
    }
  }

  // They have free chips to play with.
  if (info.balance >= 1) {
    return (
      <div style={{ ...box, borderColor: "#4f7a5a" }} role="status">
        <span style={text}>
          🎁 Free chips: <b style={{ color: GOLD_TEXT }}>{gbp(info.balance)}</b> <span style={{ color: "#c9bfa6" }}>· bet first, winnings paid as cash</span>
        </span>
      </div>
    );
  }

  // Something to claim.
  if (info.on && !info.claimed && info.left > 0) {
    return (
      <div>
        <div style={box}>
          <span style={text}>
            🎁 Free chips from the owner: <b style={{ color: GOLD_TEXT }}>{gbp(info.amount)}</b>{" "}
            <span style={{ color: "#c9bfa6" }}>· {info.left.toLocaleString("en-GB")} left</span>
          </span>
          <button
            type="button"
            disabled={busy}
            onClick={claim}
            style={{ flex: "none", background: GOLD, color: "#1a1408", border: "1px solid #b0904a", padding: "5px 10px", font: "700 12px Georgia, serif", cursor: "pointer" }}
          >
            {busy ? "..." : "Claim"}
          </button>
        </div>
        {note && <div style={{ margin: "-2px 0 6px", color: "#f3b9b0", fontSize: 12 }}>{note}</div>}
      </div>
    );
  }

  // Offer is on and they claimed already, or the pool has run dry.
  if (info.on && info.claimed) {
    return (
      <div style={{ ...box, color: "#c9bfa6" }}>
        <span style={text}>🎁 You have claimed your free chips here.</span>
      </div>
    );
  }
  if (info.on && info.left < 1) {
    return (
      <div style={{ ...box, color: "#c9bfa6" }}>
        <span style={text}>🎁 All the free chips have been claimed.</span>
      </div>
    );
  }
  return null;
}

// The owner's panel: switch, pool, amount. Same on the website and in the app.
export function FreeChipsOwnerPanel({ city, game, cash, onCash }: { city: string; game: string; cash: number; onCash?: (cash: number) => void }) {
  const { info, refresh } = useFreeChips(city, game, true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [poolIn, setPoolIn] = useState("");
  const [amountIn, setAmountIn] = useState("");
  const seeded = useRef(false);

  useEffect(() => {
    if (info && !seeded.current) {
      seeded.current = true;
      setAmountIn(info.amount >= 1 ? String(info.amount) : "");
    }
  }, [info]);

  async function run(payload: Record<string, unknown>) {
    setBusy(true);
    setMsg("");
    const r = await postFree({ ...payload, city, game });
    setMsg(r.error ?? r.message ?? "");
    setBusy(false);
    refresh();
    if (r.ok && onCash && (payload.action === "fund" || payload.action === "unfund")) {
      try {
        const res = await fetch("/api/venues", { cache: "no-store" });
        const d = (await res.json()) as { me?: { money?: number } };
        if (typeof d.me?.money === "number") onCash(d.me.money);
      } catch {
        /* ignore */
      }
    }
  }

  const card: CSSProperties = { border: `1px solid ${GOLD}`, background: PANEL, padding: 10, marginBottom: 8, fontFamily: "Georgia, serif", color: "#f1e8d3" };
  const lab: CSSProperties = { fontSize: 12, color: "#c9bfa6", marginBottom: 4 };
  const inp: CSSProperties = { flex: 1, minWidth: 0, background: "#0f1814", color: "#f7efdb", border: `1px solid ${GOLD}`, padding: "6px 8px", font: "14px Georgia, serif" };
  const btn: CSSProperties = { background: GOLD, color: "#1a1408", border: "1px solid #b0904a", padding: "7px 10px", font: "700 13px Georgia, serif", cursor: "pointer", flex: 1 };
  const btn2: CSSProperties = { ...btn, background: "transparent", color: GOLD_TEXT };

  if (!info) return <div style={card}>Loading...</div>;

  const pool = info.pool ?? 0;
  const claims = info.claims ?? 0;
  const claimedTotal = info.claimedTotal ?? 0;
  const funded = pool + claimedTotal;
  const pct = funded > 0 ? Math.min(100, Math.round((claimedTotal / funded) * 100)) : 0;
  const poolNum = Number(poolIn) || 0;
  const amountNum = Number(amountIn) || 0;
  const on = info.switchedOn === true;

  return (
    <div>
      <div style={{ ...card, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontWeight: 700 }}>Free chips for players</div>
          <div style={{ fontSize: 12, color: "#c9bfa6" }}>
            {on ? "On. Players can claim them." : "Off. Nobody can claim."} Free chips only work at this casino.
          </div>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={() => run({ action: "setOn", on: !on })}
          style={{ flex: "none", ...(on ? btn : btn2), minWidth: 64 }}
        >
          {on ? "Turn off" : "Turn on"}
        </button>
      </div>

      <div style={card}>
        <div style={lab}>Free chip pool</div>
        <div style={{ fontSize: 22, color: GOLD_TEXT, fontWeight: 700 }}>{gbp(pool)}</div>
        <div style={{ height: 6, background: "#0f1814", border: `1px solid ${GOLD}`, margin: "6px 0 4px" }}>
          <div style={{ width: `${pct}%`, height: "100%", background: GOLD }} />
        </div>
        <div style={{ fontSize: 12, color: "#c9bfa6", marginBottom: 8 }}>
          {claims.toLocaleString("en-GB")} claimed ({gbp(claimedTotal)}) · {info.left.toLocaleString("en-GB")} claims left · your cash {gbp(cash)}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 4, marginBottom: 6 }}>
          <span>£</span>
          <input style={inp} inputMode="numeric" placeholder="Amount" value={commas(poolIn)} onChange={(e) => setPoolIn(e.target.value.replace(/[^0-9]/g, ""))} />
        </div>
        <div style={{ display: "flex", gap: 6 }}>
          <button
            type="button"
            style={btn}
            disabled={busy || poolNum < 1}
            onClick={async () => {
              await run({ action: "fund", amount: poolNum });
              setPoolIn("");
            }}
          >
            Add to pool
          </button>
          <button
            type="button"
            style={btn2}
            disabled={busy || poolNum < 1}
            onClick={async () => {
              await run({ action: "unfund", amount: poolNum });
              setPoolIn("");
            }}
          >
            Take out
          </button>
        </div>
      </div>

      <div style={card}>
        <div style={lab}>Each player can claim</div>
        <div style={{ display: "flex", alignItems: "center", gap: 4, marginBottom: 6 }}>
          <span>£</span>
          <input style={inp} inputMode="numeric" placeholder="Amount" value={commas(amountIn)} onChange={(e) => setAmountIn(e.target.value.replace(/[^0-9]/g, ""))} />
        </div>
        <div style={{ display: "flex", gap: 6 }}>
          <button type="button" style={btn} disabled={busy || amountNum < 1} onClick={() => run({ action: "setAmount", amount: amountNum })}>
            Save amount
          </button>
          <button type="button" style={btn2} disabled={busy} onClick={() => run({ action: "newRound" })}>
            Let everyone claim again
          </button>
        </div>
      </div>

      {msg && <div style={{ color: GOLD_TEXT, fontSize: 13, margin: "0 0 8px" }}>{msg}</div>}
      <div style={{ fontSize: 12, color: "#c9bfa6", lineHeight: 1.4 }}>
        Players claim once, first come first served, while the pool lasts. Their free chips are bet before their own cash,
        and winnings are paid as cash. Bets made with free chips go into your casino chips like any other bet.
        If you drop or lose the casino, the pool comes back to you as cash.
      </div>
    </div>
  );
}
