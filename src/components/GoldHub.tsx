"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useGame } from "@/components/GameContext";
import { GoldIcon } from "@/components/CurrencyIcons";
import { GoldItemIcon } from "@/components/GoldItemIcons";
import { GOLD_SHOP, goldCost, type GoldShopItem } from "@/lib/goldshop";
import { FREE_OC_RESET, FREE_TRAVEL_RESET } from "@/lib/testing";
import { ReferralClaim } from "@/components/ReferralTab";
import BondsPanel from "@/components/BondsPanel";
import { useIsApp } from "@/lib/useIsApp";
import { bar, cell, GOLD_MUTED, panel, radio, rowBg, table, tabStyle, th } from "@/components/goldStyles";

type Tx = { at: string; who: string; amount: number };
type Info = { ocWait?: number; gold: number; money: number; bullets: number; recentValue: number | null; incoming?: Tx[]; outgoing?: Tx[] };

const TABS = [
  { name: "Gold Shop", href: "/gold" },
  { name: "Bonds", href: "/gold/purchase" },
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
    <div style={{ display: "flex", flexWrap: "wrap", gap: 3, marginBottom: 6 }}>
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
  const isApp = useIsApp();
  const [info, setInfo] = useState<Info | null>(null);
  const [pick, setPick] = useState("");
  const [qty, setQty] = useState(1);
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
        body: JSON.stringify({ item: item.key, qty: item.key === "bullets" ? qty : 1 })
      });
      const j = await r.json().catch(() => ({}));
      setGood(r.ok);
      setMessage(r.ok ? String(j.message ?? "Done.") : String(j.error ?? "That did not work."));
      if (r.ok) {
        if (typeof j.gold === "number") setGold(j.gold);
        if (typeof j.bullets === "number") setBullets(j.bullets);
        setPick("");
        setQty(1);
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
  const lots = chosen?.key === "bullets" ? Math.max(1, Math.min(100, qty)) : 1;
  const totalCost = chosen ? goldCost(chosen, FREE_OC_RESET, FREE_TRAVEL_RESET, info?.ocWait) * lots : 0;
  const gold = info?.gold ?? g.gold;

  return (
    <div style={{ width: "100%", maxWidth: 560, margin: "0 auto", minWidth: 0, fontFamily: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif' }}>
      {!(isApp && tab === "Bonds") && <GoldTabs active={tab} />}

      {tab !== "Bonds" && (
      <div style={{ margin: "6px 2px", fontSize: 12, color: GOLD_MUTED, display: "flex", alignItems: "center", flexWrap: "wrap", gap: 4 }}>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 3 }}>
          <GoldIcon size={11} />
          <strong style={{ color: "#e4c04d" }}>{n(gold)}</strong>
        </span>
        <span>&nbsp; Recent Value: {info?.recentValue ? `£${n(info.recentValue)} per gold` : "no sales yet"}</span>
      </div>
      )}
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
                <th style={{ ...th, width: 30 }} />
                <th style={{ ...th, width: 50, textAlign: "center" }}>Cost</th>
                <th style={th}>Item</th>
              </tr>
            </thead>
            <tbody>
              {GOLD_SHOP.map((i, k) => (
                <tr key={i.key} onClick={() => setPick(i.key)} style={{ cursor: "pointer", ...rowBg(k, pick === i.key) }}>
                  <td style={{ ...cell, textAlign: "center", padding: "8px 4px 8px 10px" }}>
                    <span aria-hidden="true" style={radio(pick === i.key)} />
                  </td>
                  <td style={{ ...cell, textAlign: "center", padding: "8px 4px" }}>
                    <div style={{ display: "grid", justifyItems: "center", gap: 2 }}>
                      <GoldIcon size={13} />
                      <span style={{ fontSize: 14, fontWeight: 600, color: "#e4c04d" }}>{goldCost(i, FREE_OC_RESET, FREE_TRAVEL_RESET, info?.ocWait)}</span>
                    </div>
                  </td>
                  <td style={{ ...cell, padding: "8px 10px 8px 6px" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                      <GoldItemIcon k={i.key} />
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontFamily: "Georgia, serif", fontSize: 15, color: "#f7efdb", letterSpacing: 0.2 }}>{i.name}</div>
                        <div style={{ fontSize: 12, lineHeight: 1.45, color: GOLD_MUTED, marginTop: 2 }}>{i.note}</div>
                      </div>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: 8,
              padding: "10px 10px",
              background: "#17201c",
              border: "1px solid #6b5d3a",
              borderTop: 0,
              borderRadius: "0 0 3px 3px"
            }}
          >
            <span style={{ fontSize: 12, color: GOLD_MUTED, minWidth: 0 }}>
              {chosen ? (
                <>
                  {chosen.key === "bullets" && (
                    <input
                      type="number"
                      inputMode="numeric"
                      min={1}
                      max={100}
                      value={qty}
                      onChange={(e) => setQty(Math.max(1, Math.min(100, Math.floor(Number(e.target.value)) || 1)))}
                      aria-label="How many lots of 50 bullets"
                      style={{ width: 44, marginRight: 5, padding: "2px 4px", fontSize: 13, textAlign: "center", color: "#f7efdb", background: "#0e1512", border: "1px solid #6b5d3a", borderRadius: 8 }}
                    />
                  )}
                  <span style={{ color: "#f7efdb" }}>{chosen.key === "bullets" ? `× 50 Bullets (${n(50 * lots)})` : chosen.name}</span> for {n(totalCost)} gold
                </>
              ) : (
                "Choose an item"
              )}
            </span>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                if (!chosen) {
                  setGood(false);
                  setMessage("Choose an item first.");
                  return;
                }
                if (gold < totalCost) {
                  setGood(false);
                  setMessage("You can't afford this.");
                  return;
                }
                buy(chosen);
              }}
              style={{
                flexShrink: 0,
                padding: "6px 20px",
                fontSize: 14,
                fontWeight: 600,
                color: "#fff",
                background: "linear-gradient(180deg, #2f7af5 0%, #0a58d8 100%)",
                border: "1px solid #0b4fc4",
                borderRadius: 16,
                cursor: "pointer",
                opacity: busy ? 0.55 : 1
              }}
            >
              Purchase!
            </button>
          </div>
        </>
      )}

      {tab === "Bonds" && <BondsPanel />}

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
            <div style={{ background: "#0e1411", border: "1px solid #2a3a30", borderRadius: 8, padding: "26px 8px", color: GOLD_MUTED }}>
              No eligible purchases found.
            </div>
          </div>
          <ReferralClaim onGold={refresh} />
        </>
      )}

    </div>
  );
}
