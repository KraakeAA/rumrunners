"use client";

import { useEffect, useState, type CSSProperties } from "react";
import OrnamentArt from "@/christmas/OrnamentArt";
import { useGame } from "@/components/GameContext";
import {
  BULLET_PACK,
  CASH_PER_ORNAMENT,
  daysLeft as eventDaysLeft,
  ENERGY_REFILL_COST,
  ORNAMENT_KINDS,
  christmasOn,
  storeOpen,
  type OrnamentKind
} from "@/christmas/config";

const GOLD = "#b9a36a";
const gbp = (n: number) => `£${n.toLocaleString("en-GB")}`;

const btn = (off: boolean): CSSProperties => ({
  height: 22,
  padding: "0 10px",
  borderRadius: 11,
  border: off ? "1px solid rgba(255,255,255,.18)" : "1px solid rgba(255,226,140,.65)",
  background: off ? "rgba(255,255,255,.08)" : "linear-gradient(180deg, #d9b45a, #9a7522)",
  color: off ? "rgba(241,232,211,.4)" : "#1b1405",
  fontFamily: "system-ui, -apple-system, Arial, sans-serif",
  fontWeight: 600,
  fontSize: 12,
  cursor: off ? "default" : "pointer",
  whiteSpace: "nowrap",
  touchAction: "manipulation"
});

const row: CSSProperties = {
  margin: "5px 8px 0",
  padding: "6px 8px",
  borderRadius: 6,
  background: "rgba(0,0,0,.28)",
  border: "1px solid rgba(185,163,106,.3)",
  fontFamily: "system-ui, -apple-system, Arial, sans-serif"
};

const label: CSSProperties = { fontSize: 13, fontWeight: 600, color: "#f7efdb" };
const sub: CSSProperties = { fontSize: 11, color: "#c9bea3", marginTop: 1 };
const field: CSSProperties = { height: 24, padding: "0 6px", background: "#f1e8d3", color: "#1b1b18", border: 0, borderRadius: 4, fontSize: 16, boxSizing: "border-box" };

// Whether the snow is on, read the same way the snow button reads it.
function snowSaved(): boolean {
  try {
    const v = window.localStorage.getItem("rr-snow");
    if (v === "1") return true;
    if (v === "0") return false;
  } catch {
    // No storage.
  }
  return !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export default function OrnamentStore() {
  const { setMoney, setEnergy, setBullets, money } = useGame();
  const [count, setCount] = useState<number | null>(null);
  const [ever, setEver] = useState(0);
  const [qty, setQty] = useState("1");
  const [packs, setPacks] = useState("1");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [snow, setSnow] = useState(true);
  const open = storeOpen();

  useEffect(() => {
    setSnow(snowSaved());
    const onSnow = (e: Event) => setSnow(Boolean((e as CustomEvent<boolean>).detail));
    const onCount = (e: Event) => setCount(Number((e as CustomEvent<number>).detail));
    window.addEventListener("rr-snow-changed", onSnow);
    window.addEventListener("rr-ornaments", onCount);
    fetch("/api/ornaments", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d) return;
        setCount(Number(d.count) || 0);
        setEver(Number(d.ever) || 0);
      })
      .catch(() => {});
    return () => {
      window.removeEventListener("rr-snow-changed", onSnow);
      window.removeEventListener("rr-ornaments", onCount);
    };
  }, []);

  function toggleSnow() {
    window.dispatchEvent(new CustomEvent("rr-snow-set", { detail: !snow }));
  }

  async function trade(item: "cash" | "energy" | "bullets", amount: number) {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      const r = await fetch("/api/ornaments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "trade", item, qty: amount })
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        setMessage(d.error || "That did not work.");
        return;
      }
      setCount(d.count);
      if (typeof d.money === "number") setMoney(d.money);
      if (item === "energy" && typeof d.energy === "number") setEnergy(d.energy);
      if (item === "bullets" && typeof d.bullets === "number") setBullets(d.bullets);
      setMessage(
        item === "cash"
          ? `Traded ${amount.toLocaleString("en-GB")} for ${gbp(amount * CASH_PER_ORNAMENT)}.`
          : item === "energy"
            ? "Your energy is full."
            : `You got ${(amount * BULLET_PACK.bullets).toLocaleString("en-GB")} bullets.`
      );
    } catch {
      setMessage("Unable to connect. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const have = count ?? 0;
  const qtyN = Math.floor(Number(qty.replace(/[^0-9]/g, "")) || 0);
  const packsN = Math.floor(Number(packs.replace(/[^0-9]/g, "")) || 0);
  const daysLeft = eventDaysLeft();

  return (
    <section
      style={{
        width: "calc(100% + 6px)",
        margin: "0 -3px",
        boxSizing: "border-box",
        overflow: "hidden",
        border: `2px solid ${GOLD}`,
        borderRadius: 6,
        background: "radial-gradient(ellipse at 50% 20%, #7b1a24 0%, #4a0f17 60%, #2a080d 100%)",
        color: "#f1e8d3",
        boxShadow: "0 2px 12px rgba(0,0,0,.65)",
        paddingBottom: 10
      }}
    >
      <div style={{ padding: "4px 8px", textAlign: "center", background: "linear-gradient(180deg, #2a6b47, #123a25)", borderBottom: `2px solid ${GOLD}` }}>
        <strong style={{ fontSize: 14, fontWeight: 600, color: "#f7efdb", fontFamily: "system-ui, -apple-system, Arial, sans-serif" }}>Ornament Store</strong>
        <div style={{ fontSize: 11, color: "#d4cab2", fontFamily: "system-ui, -apple-system, Arial, sans-serif" }}>
          {christmasOn() ? `Ornaments are turning up for ${daysLeft} more day${daysLeft === 1 ? "" : "s"}` : open ? "The hunt is over. Spend what you have left." : "The event is over"}
        </div>
      </div>

      <div style={{ textAlign: "center", padding: "8px 8px 0", fontFamily: "system-ui, -apple-system, Arial, sans-serif" }}>
        <div style={{ display: "flex", justifyContent: "center", gap: 16 }}>
          {(Object.keys(ORNAMENT_KINDS) as OrnamentKind[]).map((k) => (
            <div key={k} style={{ fontSize: 10, color: "#d4cab2" }}>
              <OrnamentArt kind={k} size={22} />
              <div style={{ marginTop: 2 }}>{ORNAMENT_KINDS[k].name.split(" ")[0]}</div>
              <b style={{ color: "#ffe27a" }}>
                {ORNAMENT_KINDS[k].value}
              </b>
            </div>
          ))}
        </div>
        <div style={{ marginTop: 6, fontSize: 18, fontWeight: 700, color: "#ffe27a" }}>
          {count === null ? "…" : have.toLocaleString("en-GB")} <span style={{ fontSize: 12, color: "#f1e8d3", fontWeight: 400 }}>ornaments</span>
        </div>
        <div style={{ fontSize: 10, color: "#c9bea3" }}>{ever.toLocaleString("en-GB")} collected in total</div>
      </div>

      <div style={{ margin: "6px 10px 0", fontSize: 11, lineHeight: 1.35, color: "#c9bea3", textAlign: "center", fontFamily: "system-ui, -apple-system, Arial, sans-serif" }}>
        Ornaments turn up as you play. Tap one to collect it. Trade them in below.
      </div>

      <div style={{ ...row, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <span style={label}>Snow</span>
        <button type="button" onClick={toggleSnow} aria-pressed={snow} style={btn(false)}>
          {snow ? "Turn off" : "Turn on"}
        </button>
      </div>

      <div style={row}>
        <div style={label}>Cash</div>
        <div style={sub}>1 ornament = {gbp(CASH_PER_ORNAMENT)}</div>
        <div style={{ display: "flex", alignItems: "center", gap: 5, marginTop: 5, flexWrap: "wrap" }}>
          <input
            type="text"
            inputMode="numeric"
            value={qty}
            onChange={(e) => setQty(e.target.value.replace(/[^0-9]/g, ""))}
            aria-label="Ornaments to trade for cash"
            style={{ ...field, width: 70 }}
          />
          <button type="button" onClick={() => setQty(String(have))} disabled={busy || have < 1} style={btn(busy || have < 1)}>
            All
          </button>
          <button type="button" onClick={() => void trade("cash", qtyN)} disabled={busy || !open || qtyN < 1 || qtyN > have} style={btn(busy || !open || qtyN < 1 || qtyN > have)}>
            Trade for {gbp(qtyN * CASH_PER_ORNAMENT)}
          </button>
        </div>
      </div>

      <div style={{ ...row, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <div>
          <div style={label}>Full energy</div>
          <div style={sub}>{ENERGY_REFILL_COST} ornaments</div>
        </div>
        <button type="button" onClick={() => void trade("energy", 1)} disabled={busy || !open || have < ENERGY_REFILL_COST} style={btn(busy || !open || have < ENERGY_REFILL_COST)}>
          Refill
        </button>
      </div>

      <div style={row}>
        <div style={label}>Bullets</div>
        <div style={sub}>
          {BULLET_PACK.cost} ornaments = {BULLET_PACK.bullets} bullets
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 5, marginTop: 5, flexWrap: "wrap" }}>
          <input
            type="text"
            inputMode="numeric"
            value={packs}
            onChange={(e) => setPacks(e.target.value.replace(/[^0-9]/g, ""))}
            aria-label="Bullet packs to buy"
            style={{ ...field, width: 56 }}
          />
          <span style={{ fontSize: 11, color: "#c9bea3" }}>packs</span>
          <button type="button" onClick={() => void trade("bullets", packsN)} disabled={busy || !open || packsN < 1 || packsN * BULLET_PACK.cost > have} style={btn(busy || !open || packsN < 1 || packsN * BULLET_PACK.cost > have)}>
            Buy {(packsN * BULLET_PACK.bullets).toLocaleString("en-GB")}
          </button>
        </div>
      </div>

      <div style={{ textAlign: "center", marginTop: 8, minHeight: 16, fontSize: 12, color: "#ffe27a", fontFamily: "system-ui, -apple-system, Arial, sans-serif" }}>{message}</div>
      <div style={{ textAlign: "center", fontSize: 11, color: "#c9bea3", fontFamily: "system-ui, -apple-system, Arial, sans-serif" }}>Your cash: {gbp(money)}</div>
    </section>
  );
}
