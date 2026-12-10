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
  padding: "6px 8px",
  fontFamily: "Georgia, serif",
  fontSize: 15,
  color: "#f7efdb",
  background: "linear-gradient(180deg, #8a7038, #4d3d1c)",
  borderTop: "1px solid #b0904a",
  borderBottom: "1px solid #b0904a",
  textShadow: "0 1px 2px #000"
};

const box: CSSProperties = {
  border: "1px solid #6b5d3a",
  background: "#1f2a25",
  padding: "7px 8px",
  display: "flex",
  alignItems: "center",
  gap: 8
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

  return (
    <div style={{ width: "100%", maxWidth: 560, margin: "0 auto", minWidth: 0 }}>
      <div style={bar}>Store</div>

      <div style={{ display: "flex", marginTop: 6 }}>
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
              padding: "8px 0",
              fontFamily: "Georgia, serif",
              fontSize: 14,
              cursor: "pointer",
              color: tab === t.key ? "#f7efdb" : "#b7ad93",
              background: tab === t.key ? "linear-gradient(180deg, #8a7038, #4d3d1c)" : "#1a221e",
              border: "1px solid #6b5d3a"
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div style={{ display: "grid", gap: 4, marginTop: 6 }}>
        {tab === "protection" && (
          <div style={{ fontSize: 12, color: "#d4cab2", textAlign: "center" }}>
            Your protection: <strong>{data.protection > 0 ? `Level ${data.protection}` : "None"}</strong> (maximum level {data.protectionCap}). Only one can be worn; a higher level takes more bullets to kill you. The top two cost gold.
          </div>
        )}
        {tab === "protection" && data.protection > 0 && (
          <div style={{ ...box, flexDirection: "column", alignItems: "stretch", gap: 6 }}>
            <div style={{ position: "relative", height: 15, background: "#0f1a24", border: "1px solid #3d5a78", borderRadius: 3, overflow: "hidden" }}>
              <div style={{ width: `${Math.max(0, Math.min(100, data.protectionHealth))}%`, height: "100%", background: "linear-gradient(180deg, #8ad0f5, #3a86bf)" }} />
              <span style={{ position: "absolute", inset: 0, textAlign: "center", fontSize: 10, lineHeight: "14px", fontWeight: 700, color: "#fff", textShadow: "0 1px 1px #000" }}>
                Condition {data.protectionHealth}%
              </span>
            </div>
            {data.protectionHealth >= 100 ? (
              <span style={{ fontSize: 11, color: "#8f8873", textAlign: "center" }}>Your protection is in perfect condition.</span>
            ) : (
              <button
                className="button"
                style={{ padding: "5px 10px", fontSize: 12, opacity: busy || data.money < data.repairCost || data.gold < data.repairGold ? 0.55 : 1 }}
                disabled={busy || data.money < data.repairCost || data.gold < data.repairGold}
                onClick={repair}
              >
                Repair for {data.repairGold > 0 ? `${data.repairGold} gold` : gbp(data.repairCost)}
              </button>
            )}
          </div>
        )}
        {tab === "garage" && (
          <div style={{ fontSize: 12, color: "#d4cab2", textAlign: "center" }}>
            {data.garageSlots > 0 ? <>Your garage holds <strong>{data.garageSlots}</strong> cars (maximum {data.garageCap})</> : <>You have no garage yet. Buy one to keep cars safe from the police.</>}
          </div>
        )}

        {message && (
          <p className="notice" style={{ margin: "2px 0", color: good ? "#7fe08f" : "#f09a8c" }}>
            {message}
          </p>
        )}

        {tab === "gun" && (
          <div style={{ fontSize: 12, color: "#d4cab2", textAlign: "center" }}>
            Your Strength: <strong>{data.strengthLevel}</strong>. Heavier guns need more. Train at the Gymnasium.
          </div>
        )}

        {list.map((i) => {
          const locked = i.kind === "gun" && data.strengthLevel < (i.strength ?? 0);
          return (
          <div key={i.key} style={{ ...box, opacity: locked ? 0.6 : 1 }}>
            <ItemIcon kind={i.kind} itemKey={i.key} size={56} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontFamily: "Georgia, serif", fontSize: 14, color: "#f7efdb" }}>{i.name}</div>
              <div style={{ fontSize: 11, color: "#c9bfa6" }}>{stat(i)}</div>
              <div style={{ fontSize: 11, color: "#8f8873" }}>{i.note}</div>
            </div>
            {i.owned ? (
              i.kind === "garage" ? (
                <span style={{ fontSize: 12, color: "#7fe08f", flexShrink: 0 }}>Owned</span>
              ) : (
                <div style={{ display: "grid", gap: 3, justifyItems: "end", flexShrink: 0 }}>
                  <span style={{ fontSize: 12, color: "#7fe08f" }}>Owned</span>
                  <button
                    className="button"
                    style={{ padding: "3px 8px", fontSize: 11, opacity: busy || i.worn ? 0.55 : 1 }}
                    disabled={busy || i.worn}
                    title={i.worn ? "Put it away in the Character panel first" : "Sell it back to the Store"}
                    onClick={() => sellBack(i)}
                  >
                    Sell {i.sellGold > 0 ? `${i.sellGold} gold` : gbp(i.sellCash)}
                  </button>
                </div>
              )
            ) : locked ? (
              <span style={{ fontSize: 12, color: "#e4c04d", flexShrink: 0 }}>🔒 Strength {i.strength}</span>
            ) : (
              <button
                className="button"
                style={{ padding: "5px 10px", fontSize: 12, flexShrink: 0, opacity: busy || (i.gold ? data.gold < i.gold : data.money < i.price) ? 0.55 : 1 }}
                disabled={busy || (i.gold ? data.gold < i.gold : data.money < i.price)}
                onClick={() => buy(i)}
              >
                {i.gold ? `${i.gold} gold` : gbp(i.price)}
              </button>
            )}
          </div>
          );
        })}
      </div>
    </div>
  );
}
