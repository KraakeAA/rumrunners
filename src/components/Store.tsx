"use client";

import { useCallback, useEffect, useState, type CSSProperties } from "react";
import type { StoreItem } from "@/lib/store";
import ItemIcon from "@/components/ItemIcon";

type Item = StoreItem & { owned: boolean; worn: boolean; sellCash: number; sellGold: number };

type Data = {
  money: number;
  gold: number;
  garageSlots: number;
  strengthLevel: number;
  protection: number;
  protectionHealth: number;
  repairCost: number;
  repairGold: number;
  protectionCap: number;
  garageCap: number;
  items: Item[];
};

type Tab = "gun" | "protection" | "garage";

const TABS: { key: Tab; label: string }[] = [
  { key: "gun", label: "Guns" },
  { key: "protection", label: "Protection" },
  { key: "garage", label: "Garages" }
];

const gbp = (n: number) => `£${n.toLocaleString("en-GB")}`;

const bar: CSSProperties = {
  padding: "5px 10px",
  fontFamily: "Georgia, serif",
  fontSize: 14,
  letterSpacing: 2,
  textTransform: "uppercase",
  color: "#f7efdb",
  background: "linear-gradient(180deg, #2a2418, #0f0d09)",
  borderTop: "1px solid #6b5d3a",
  borderBottom: "1px solid #6b5d3a",
  textAlign: "center"
};

const hint: CSSProperties = {
  margin: "2px 4px",
  fontSize: 11,
  lineHeight: 1.35,
  color: "#9d947c",
  textAlign: "center"
};

const card: CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: 9,
  padding: "6px 8px",
  border: "1px solid #3a372f",
  borderLeft: "2px solid #3a372f",
  borderRadius: 3,
  background: "linear-gradient(180deg, #232320, #181816)"
};

const thumb: CSSProperties = {
  width: 44,
  height: 44,
  flexShrink: 0,
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  overflow: "hidden",
  border: "1px solid #4a3a28",
  borderRadius: 3,
  background: "#0f0d09"
};

const buyBtn: CSSProperties = {
  minWidth: 74,
  padding: "4px 10px",
  border: "1px solid #a08340",
  borderRadius: 12,
  background: "linear-gradient(180deg, #8a7038, #4a3820)",
  color: "#f7efdb",
  fontFamily: "Georgia, serif",
  fontSize: 12,
  cursor: "pointer",
  whiteSpace: "nowrap"
};

const sellBtn: CSSProperties = {
  minWidth: 74,
  padding: "3px 10px",
  border: "1px solid #5a5240",
  borderRadius: 12,
  background: "transparent",
  color: "#c9bfa6",
  fontFamily: "Georgia, serif",
  fontSize: 11,
  cursor: "pointer",
  whiteSpace: "nowrap"
};

const tag: CSSProperties = {
  fontSize: 8,
  letterSpacing: 1.6,
  textTransform: "uppercase",
  color: "#8fbf86"
};

export default function StoreSection({ onCash }: { onCash: (money: number) => void }) {
  const [data, setData] = useState<Data | null>(null);
  const [tab, setTab] = useState<Tab>("gun");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [good, setGood] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/store", { cache: "no-store" });
      if (!r.ok) return;
      const d: Data = await r.json();
      setData(d);
      onCash(d.money);
    } catch {
      /* keep what is on screen */
    }
  }, [onCash]);

  useEffect(() => {
    load();
  }, [load]);

  async function buy(item: Item) {
    setBusy(true);
    setMessage("");
    try {
      const r = await fetch("/api/store", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: item.kind, key: item.key })
      });
      const j = await r.json().catch(() => ({}));
      setGood(r.ok);
      if (r.ok) {
        setData(j as Data);
        onCash((j as Data).money);
        setMessage(String(j.message ?? "Bought."));
      } else {
        setMessage(String(j.error ?? "That did not work."));
      }
    } catch {
      setGood(false);
      setMessage("Could not reach the server.");
    } finally {
      setBusy(false);
    }
  }

  async function sellBack(item: Item) {
    setBusy(true);
    setMessage("");
    try {
      const r = await fetch("/api/store", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "sell", kind: item.kind, key: item.key })
      });
      const j = await r.json().catch(() => ({}));
      setGood(r.ok);
      if (r.ok) {
        setData(j as Data);
        onCash((j as Data).money);
        setMessage(String(j.message ?? "Sold."));
      } else {
        setMessage(String(j.error ?? "That did not work."));
      }
    } catch {
      setGood(false);
      setMessage("Could not reach the server.");
    } finally {
      setBusy(false);
    }
  }

  async function repair() {
    setBusy(true);
    setMessage("");
    try {
      const r = await fetch("/api/store", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "repair" })
      });
      const j = await r.json().catch(() => ({}));
      setGood(r.ok);
      if (r.ok) {
        setData(j as Data);
        onCash((j as Data).money);
        setMessage(String(j.message ?? "Repaired."));
      } else {
        setMessage(String(j.error ?? "That did not work."));
      }
    } catch {
      setGood(false);
      setMessage("Could not reach the server.");
    } finally {
      setBusy(false);
    }
  }

  if (!data) {
    return (
      <div style={{ width: "100%", maxWidth: 560, margin: "0 auto" }}>
        <div style={bar}>Store</div>
        <p className="flavour">Loading…</p>
      </div>
    );
  }

  const list = data.items.filter((i) => i.kind === tab);

  function stat(i: Item) {
    if (i.kind === "gun") {
      return `Attack ${i.value}${i.detail ? ` · ${i.detail}` : ""}`;
    }
    if (i.kind === "protection") return `Protection level ${i.value}`;
    return `+${i.value} car spaces`;
  }

  const off = (disabled: boolean): CSSProperties => ({ opacity: disabled ? 0.45 : 1, cursor: disabled ? "default" : "pointer" });
  const priceText = (i: Item) => (i.gold ? `${i.gold} gold` : gbp(i.price));
  const cantAfford = (i: Item) => (i.gold ? data.gold < i.gold : data.money < i.price);

  return (
    <div style={{ width: "100%", maxWidth: 560, margin: "0 auto", minWidth: 0 }}>
      <div style={bar}>Store</div>

      <div style={{ display: "flex", gap: 4, margin: "6px 0 2px" }}>
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => {
              setTab(t.key);
              setMessage("");
            }}
            style={{
              flex: 1,
              padding: "5px 0",
              fontFamily: "Georgia, serif",
              fontSize: 13,
              cursor: "pointer",
              borderRadius: 3,
              color: tab === t.key ? "#f7efdb" : "#8f8873",
              background: tab === t.key ? "linear-gradient(180deg, #8a7038, #4a3820)" : "#161614",
              border: tab === t.key ? "1px solid #a08340" : "1px solid #3a372f"
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div style={{ display: "grid", gap: 4, marginTop: 4 }}>
        {tab === "gun" && (
          <div style={hint}>
            Your Strength: <strong style={{ color: "#e8dcc0" }}>{data.strengthLevel}</strong>. Heavier guns need more. Train at the Gymnasium.
          </div>
        )}
        {tab === "protection" && (
          <div style={hint}>
            Worn now: <strong style={{ color: "#e8dcc0" }}>{data.protection > 0 ? `Level ${data.protection}` : "None"}</strong> (maximum {data.protectionCap}). Only one can be worn. The top two cost gold.
          </div>
        )}
        {tab === "garage" && (
          <div style={hint}>
            {data.garageSlots > 0 ? <>Your garage holds <strong style={{ color: "#e8dcc0" }}>{data.garageSlots}</strong> cars (maximum {data.garageCap}).</> : <>You have no garage yet. Buy one to keep cars safe from the police.</>}
          </div>
        )}

        {tab === "protection" && data.protection > 0 && (
          <div style={{ display: "grid", gap: 5, padding: "6px 8px", border: "1px solid #3a372f", borderRadius: 3, background: "#181816" }}>
            <div style={{ position: "relative", height: 13, background: "#0f1a24", border: "1px solid #2f4a63", borderRadius: 3, overflow: "hidden" }}>
              <div style={{ width: `${Math.max(0, Math.min(100, data.protectionHealth))}%`, height: "100%", background: "linear-gradient(180deg, #8ad0f5, #3a86bf)" }} />
              <span style={{ position: "absolute", inset: 0, textAlign: "center", fontSize: 9, lineHeight: "12px", fontWeight: 700, color: "#fff", textShadow: "0 1px 1px #000" }}>
                Condition {data.protectionHealth}%
              </span>
            </div>
            {data.protectionHealth < 100 && (
              <button
                type="button"
                style={{ ...buyBtn, justifySelf: "center", ...off(busy || data.money < data.repairCost || data.gold < data.repairGold) }}
                disabled={busy || data.money < data.repairCost || data.gold < data.repairGold}
                onClick={repair}
              >
                Repair · {data.repairGold > 0 ? `${data.repairGold} gold` : gbp(data.repairCost)}
              </button>
            )}
          </div>
        )}

        {message && (
          <p style={{ margin: "2px 0", padding: "5px 8px", borderLeft: `2px solid ${good ? "#6fcf6f" : "#d9705f"}`, background: "#181816", color: good ? "#9fe0a4" : "#f09a8c", fontSize: 11, lineHeight: 1.35 }}>
            {message}
          </p>
        )}

        {list.map((i) => {
          const locked = i.kind === "gun" && data.strengthLevel < (i.strength ?? 0);
          return (
            <div key={i.key} style={{ ...card, borderLeftColor: i.owned ? "#8a7038" : "#3a372f", opacity: locked ? 0.55 : 1 }}>
              <span style={thumb}>
                <ItemIcon kind={i.kind} itemKey={i.key} size={42} />
              </span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontFamily: "Georgia, serif", fontSize: 13, lineHeight: 1.2, color: "#f1e8d3" }}>{i.name}</div>
                <div style={{ marginTop: 1, fontSize: 9, letterSpacing: 1.2, textTransform: "uppercase", color: "#c69a48" }}>{stat(i)}</div>
                <div style={{ marginTop: 2, fontSize: 10, lineHeight: 1.3, color: "#8f8873", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{i.note}</div>
              </div>
              <div style={{ display: "grid", gap: 3, justifyItems: "end", flexShrink: 0 }}>
                {i.owned ? (
                  <>
                    <span style={tag}>{i.worn ? "Equipped" : "Owned"}</span>
                    {i.kind !== "garage" && (
                      <button
                        type="button"
                        style={{ ...sellBtn, ...off(busy || i.worn) }}
                        disabled={busy || i.worn}
                        title={i.worn ? "Put it away in the Character panel first" : "Sell it back to the Store"}
                        onClick={() => sellBack(i)}
                      >
                        Sell · {i.sellGold > 0 ? `${i.sellGold} gold` : gbp(i.sellCash)}
                      </button>
                    )}
                  </>
                ) : locked ? (
                  <span style={{ fontSize: 10, color: "#e4c04d", whiteSpace: "nowrap" }}>Needs Strength {i.strength}</span>
                ) : (
                  <button type="button" style={{ ...buyBtn, ...off(busy || cantAfford(i)) }} disabled={busy || cantAfford(i)} onClick={() => buy(i)}>
                    {priceText(i)}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
