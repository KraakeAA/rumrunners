"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useGame } from "@/components/GameContext";
import { GoldIcon } from "@/components/CurrencyIcons";
import { GOLD_PACKS, GOLD_SHOP, type GoldShopItem } from "@/lib/goldshop";
import { bar, cell, GOLD_MUTED, panel, radio, rowBg, table, tabStyle, th } from "@/components/goldStyles";

type Tx = { at: string; who: string; amount: number };
type Info = { gold: number; money: number; bullets: number; recentValue: number | null; incoming?: Tx[]; outgoing?: Tx[] };

const TABS = [
  { name: "Gold Shop", href: "/gold" },
  { name: "Purchase Gold", href: "/gold/purchase" },
  { name: "Transactions", href: "/gold/transactions" },
  { name: "Reclaim", href: "/gold/reclaim" },
  { name: "Marketplace", href: "/marketplace" }
] as const;
export type GoldTab = (typeof TABS)[number]["name"];
type Tab = Exclude<GoldTab, "Marketplace">;

const n = (v: number) => v.toLocaleString("en-GB");
const stamp = (iso: string) => new Date(iso).toLocaleString("sv-SE", { timeZone: "Europe/London" });

// Each tab is its own page, so the browser's Back button steps back through them.
export function GoldTabs({ active }: { active: GoldTab }) {
  const router = useRouter();
  return (
    <div style={{ display: "flex", flexWrap: "nowrap", gap: 3, overflowX: "auto", marginBottom: 6 }}>
      {TABS.map((t) => (
        <button
          key={t.name}
          type="button"
          onClick={() => router.push(t.href)}
          style={tabStyle(t.name === active)}
        >
          {t.name}
        </button>
      ))}
    </div>
  );
}

export default function GoldHub({ tab = "Gold Shop" }: { tab?: Tab }) {
  const g = useGame();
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
    setMessage("");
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
      <GoldTabs active={tab} />

      <div style={{ margin: "6px 2px", fontSize: 12, color: GOLD_MUTED, display: "flex", alignItems: "center", flexWrap: "wrap", gap: 4 }}>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 3 }}>
          <GoldIcon size={11} />
          <strong style={{ color: "#e4c04d" }}>{n(gold)}</strong>
        </span>
        <span>&nbsp; Recent Value: {info?.recentValue ? `£${n(info.recentValue)} per gold` : "no sales yet"}</span>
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
                <th style={{ ...th, width: 28 }} />
                <th style={{ ...th, width: 46, textAlign: "center", whiteSpace: "nowrap" }}>Cost</th>
                <th style={th}>Name / Description</th>
              </tr>
            </thead>
            <tbody>
              {GOLD_SHOP.map((i, k) => (
                <tr key={i.key} onClick={() => setPick(i.key)} style={{ cursor: "pointer", ...rowBg(k, pick === i.key) }}>
                  <td style={{ ...cell, textAlign: "center", width: 28 }}>
                    <span aria-hidden="true" style={radio(pick === i.key)} />
                  </td>
                  <td style={{ ...cell, textAlign: "center", fontSize: 13, color: "#e4c04d" }}>{i.cost}</td>
                  <td style={cell}>
                    <div style={{ fontSize: 13, fontWeight: 600, color: "#f7efdb" }}>{i.name}</div>
                    <div style={{ color: GOLD_MUTED }}>{i.note}</div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div
            style={{
              display: "flex",
              justifyContent: "flex-end",
              alignItems: "flex-end",
              minHeight: 56,
              padding: "6px 8px",
              background: "#17201c",
              border: "1px solid #6b5d3a",
              borderTop: 0,
              borderRadius: "0 0 3px 3px"
            }}
          >
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                if (!chosen) {
                  setGood(false);
                  setMessage("Choose an item first.");
                  return;
                }
                if (gold < chosen.cost) {
                  setGood(false);
                  setMessage("You can't afford this.");
                  return;
                }
                buy(chosen);
              }}
              style={{
                padding: "4px 18px",
                fontSize: 14,
                color: "#fff",
                background: "#0a62f0",
                border: "1px solid #0b4fc4",
                borderRadius: 14,
                cursor: "pointer",
                opacity: busy ? 0.55 : 1
              }}
            >
              Purchase!
            </button>
          </div>
        </>
      )}

      {tab === "Purchase Gold" && (
        <>
          <div style={bar}>Purchase Gold</div>
          <div style={panel}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 6 }}>
              {GOLD_PACKS.map((p, i) => (
                <div
                  key={p.gold}
                  style={{
                    position: "relative",
                    aspectRatio: "600 / 560",
                    display: "flex",
                    alignItems: "flex-end",
                    background: `#0e1411 url(/images/gold/gold-${i + 1}.webp) center / cover no-repeat`,
                    border: "1px solid #6b5d3a",
                    borderRadius: 4,
                    overflow: "hidden"
                  }}
                >
                  <div
                    style={{
                      width: "100%",
                      padding: "5px 2px 6px",
                      textAlign: "center",
                      background: "rgba(0, 0, 0, 0.3)",
                      textShadow: "0 1px 3px #000, 0 0 6px #000"
                    }}
                  >
                    <div style={{ fontWeight: 700, fontSize: 13 }}>{n(p.gold)} gold</div>
                    <div style={{ fontWeight: 700, fontSize: 12, marginTop: 3 }}>{p.price}</div>
                  </div>
                </div>
              ))}
            </div>
            <div style={{ textAlign: "center", marginTop: 12 }}>
              <button className="button" disabled style={{ opacity: 0.45 }}>
                Purchase
              </button>
              <p style={{ fontSize: 12, color: GOLD_MUTED, margin: "8px 0 0" }}>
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
                        <td colSpan={3} style={{ ...cell, textAlign: "center", color: GOLD_MUTED, fontStyle: "italic" }}>
                          {info ? "Nothing yet." : "Loading…"}
                        </td>
                      </tr>
                    ) : (
                      rows.map((t, i) => (
                        <tr key={i} style={rowBg(i)}>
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
          <div style={{ ...panel, textAlign: "center" }}>
            <p style={{ fontSize: 13, margin: "0 0 10px" }}>
              If you purchased gold in a previous round it may be eligible to be reclaimed.
            </p>
            <div style={{ background: "#0e1411", border: "1px solid #2a3a30", borderRadius: 3, padding: "26px 8px", color: GOLD_MUTED }}>
              No eligible purchases found.
            </div>
          </div>
        </>
      )}

    </div>
  );
}
