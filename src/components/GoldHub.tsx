"use client";

import { useCallback, useEffect, useState, type CSSProperties } from "react";
import { useGame } from "@/components/GameContext";
import GoldMarketplace from "@/components/GoldMarketplace";
import { GOLD_PACKS, GOLD_SHOP, type GoldShopItem } from "@/lib/goldshop";

type Tx = { at: string; who: string; amount: number };
type Info = { gold: number; money: number; bullets: number; recentValue: number | null; incoming?: Tx[]; outgoing?: Tx[] };

const TABS = ["Gold Shop", "Purchase Gold", "Transactions", "Reclaim", "Marketplace"] as const;
type Tab = (typeof TABS)[number];

const bar: CSSProperties = {
  padding: "7px 8px",
  textAlign: "center",
  fontFamily: "Georgia, serif",
  fontSize: 17,
  color: "#f7efdb",
  background: "linear-gradient(180deg, #8a7038, #4d3d1c)",
  borderTop: "1px solid #b0904a",
  borderBottom: "1px solid #b0904a",
  textShadow: "0 1px 2px #000"
};
const table: CSSProperties = { width: "100%", borderCollapse: "collapse", background: "#3a3d3b", border: "1px solid #6b6b66" };
const cell: CSSProperties = { padding: "6px 8px", border: "1px solid #232625", fontSize: 13, lineHeight: 1.35, overflowWrap: "anywhere" };
const th: CSSProperties = { ...cell, background: "#4a4d4a", textAlign: "left", color: "#e4dac3" };

const n = (v: number) => v.toLocaleString("en-GB");
const stamp = (iso: string) => new Date(iso).toLocaleString("sv-SE", { timeZone: "Europe/London" });

export default function GoldHub() {
  const g = useGame();
  const [tab, setTab] = useState<Tab>("Gold Shop");
  const [info, setInfo] = useState<Info | null>(null);
  const [pick, setPick] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [good, setGood] = useState(false);
  const { setGold, setMoney, setBullets, refresh } = g;

  const load = useCallback(
    async (which: Tab) => {
      try {
        const r = await fetch(`/api/gold${which === "Transactions" ? "?tab=transactions" : ""}`, { cache: "no-store" });
        if (!r.ok) return;
        const d: Info = await r.json();
        setInfo(d);
        setGold(d.gold);
        setMoney(d.money);
        setBullets(d.bullets);
      } catch {
        /* keep what is on screen */
      }
    },
    [setGold, setMoney, setBullets]
  );

  useEffect(() => {
    load(tab);
  }, [tab, load]);

  async function buy(item: GoldShopItem) {
    setBusy(true);
    setMessage("");
    try {
      const r = await fetch("/api/gold", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ item: item.key })
      });
      const j = await r.json().catch(() => ({}));
      setGood(r.ok);
      setMessage(r.ok ? String(j.message ?? "Done.") : String(j.error ?? "That did not work."));
      if (r.ok) {
        if (typeof j.gold === "number") setGold(j.gold);
        if (typeof j.bullets === "number") setBullets(j.bullets);
        setPick("");
        refresh();
      }
    } catch {
      setGood(false);
      setMessage("Could not reach the server.");
    } finally {
      setBusy(false);
    }
  }

  const chosen = GOLD_SHOP.find((i) => i.key === pick);
  const gold = info?.gold ?? g.gold;

  return (
    <div style={{ width: "100%", maxWidth: 560, margin: "0 auto", minWidth: 0 }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
        {TABS.map((t) => (
          <button
            key={t}
            onClick={() => {
              setTab(t);
              setMessage("");
            }}
            style={{
              padding: "6px 9px",
              fontSize: 13,
              color: "#f7efdb",
              background: t === tab ? "#5a5d5a" : "#3a3d3b",
              border: "1px solid #6b6b66",
              borderRadius: 0,
              cursor: "pointer"
            }}
          >
            {t}
          </button>
        ))}
      </div>

      <div style={{ margin: "10px 2px", fontSize: 14, color: "#e4dac3" }}>
        <strong style={{ color: "#e4c04d" }}>{n(gold)}</strong> gold &nbsp; Recent Value:{" "}
        {info?.recentValue ? `£${n(info.recentValue)} per gold` : "no sales yet"}
      </div>

      {message && (
        <p className="notice" style={{ color: good ? "#7fe08f" : "#f09a8c", margin: "0 0 8px" }}>
          {message}
        </p>
      )}

      {tab === "Gold Shop" && (
        <>
          <div style={bar}>Gold Shop</div>
          <table style={table}>
            <thead>
              <tr>
                <th style={{ ...th, width: 34 }} />
                <th style={{ ...th, width: 54, textAlign: "center" }}>Cost</th>
                <th style={th}>Name / Description</th>
              </tr>
            </thead>
            <tbody>
              {GOLD_SHOP.map((i) => (
                <tr key={i.key} onClick={() => setPick(i.key)} style={{ cursor: "pointer" }}>
                  <td style={{ ...cell, textAlign: "center" }}>
                    <span
                      aria-hidden="true"
                      style={{
                        display: "inline-block",
                        width: 22,
                        height: 22,
                        borderRadius: "50%",
                        background: pick === i.key ? "#d9a63c" : "#f4f1ea",
                        border: "2px solid #232625",
                        verticalAlign: "middle"
                      }}
                    />
                  </td>
                  <td style={{ ...cell, textAlign: "center", fontSize: 15 }}>{i.cost}</td>
                  <td style={cell}>
                    <strong style={{ fontSize: 15 }}>{i.name}</strong>
                    <div style={{ color: "#d4cab2" }}>{i.note}</div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div style={{ textAlign: "center", marginTop: 10 }}>
            <button
              className="button"
              style={{ opacity: busy || !chosen ? 0.55 : 1 }}
              disabled={busy || !chosen}
              onClick={() => chosen && buy(chosen)}
            >
              {chosen ? `Buy for ${chosen.cost} gold` : "Choose an item"}
            </button>
          </div>
        </>
      )}

      {tab === "Purchase Gold" && (
        <>
          <div style={bar}>Purchase Gold</div>
          <div style={{ background: "#3a3d3b", border: "1px solid #6b6b66", borderTop: 0, padding: 10 }}>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
              {GOLD_PACKS.map((p) => (
                <div key={p.gold} style={{ background: "#262928", border: "1px solid #4a4d4a", padding: "14px 6px", textAlign: "center" }}>
                  <div style={{ fontWeight: 700, fontSize: 16 }}>{n(p.gold)} gold</div>
                  <div style={{ fontWeight: 700, fontSize: 14, marginTop: 6 }}>{p.price}</div>
                </div>
              ))}
            </div>
            <div style={{ textAlign: "center", marginTop: 12 }}>
              <button className="button" disabled style={{ opacity: 0.45 }}>
                Purchase
              </button>
              <p style={{ fontSize: 12, color: "#d4cab2", margin: "8px 0 0" }}>
                Buying gold with real money is not open yet. Gold can be bought from other players on the Marketplace.
              </p>
            </div>
          </div>
        </>
      )}

      {tab === "Transactions" && (
        <>
          {(["Incoming", "Outgoing"] as const).map((dir) => {
            const rows = (dir === "Incoming" ? info?.incoming : info?.outgoing) ?? [];
            return (
              <div key={dir} style={{ marginBottom: 14 }}>
                <div style={bar}>{dir} transactions</div>
                <table style={table}>
                  <thead>
                    <tr>
                      <th style={th}>Date</th>
                      <th style={th}>{dir === "Incoming" ? "From" : "To"}</th>
                      <th style={th}>Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.length === 0 ? (
                      <tr>
                        <td colSpan={3} style={{ ...cell, textAlign: "center", color: "#b7ad93", fontStyle: "italic" }}>
                          {info ? "Nothing yet." : "Loading…"}
                        </td>
                      </tr>
                    ) : (
                      rows.map((t, i) => (
                        <tr key={i}>
                          <td style={cell}>{stamp(t.at)}</td>
                          <td style={{ ...cell, fontStyle: "italic" }}>{t.who}</td>
                          <td style={cell}>{n(t.amount)} gold</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            );
          })}
        </>
      )}

      {tab === "Reclaim" && (
        <>
          <div style={bar}>Reclaim Gold</div>
          <div style={{ background: "#3a3d3b", border: "1px solid #6b6b66", borderTop: 0, padding: 10, textAlign: "center" }}>
            <p style={{ fontSize: 13, margin: "0 0 10px" }}>
              If you purchased gold in a previous round it may be eligible to be reclaimed.
            </p>
            <div style={{ background: "#2c2f2d", border: "1px solid #6b6b66", padding: "26px 8px", color: "#d4cab2" }}>
              No eligible purchases found.
            </div>
          </div>
        </>
      )}

      {tab === "Marketplace" && <GoldMarketplace onCash={g.setMoney} onGold={g.setGold} />}
    </div>
  );
}
