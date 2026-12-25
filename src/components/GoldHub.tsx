"use client";

import { useCallback, useEffect, useState, type CSSProperties } from "react";
import { useRouter } from "next/navigation";
import { useGame } from "@/components/GameContext";
import { GoldIcon } from "@/components/CurrencyIcons";
import { GoldItemIcon } from "@/components/GoldItemIcons";
import { GOLD_SHOP, goldCost, type GoldShopItem } from "@/lib/goldshop";
import { FREE_OC_RESET, FREE_TRAVEL_RESET } from "@/lib/testing";
import { ReferralClaim } from "@/components/ReferralTab";
import BondsPanel from "@/components/BondsPanel";
import { AppFrame, APP_BTN, ShopGrid, HistoryList, Stepper } from "@/components/GoldApp";
import { useIsApp } from "@/lib/useIsApp";
import { bar, cell, GOLD_MUTED, radio, rowBg, table, tabStyle, th } from "@/components/goldStyles";

type Tx = { at: string; who: string; amount: number };
type Info = { ocWait?: number; gold: number; money: number; bullets: number; recentValue: number | null; incoming?: Tx[]; outgoing?: Tx[] };

const TABS = [
  { name: "Gold Shop", label: "Shop", href: "/gold" },
  { name: "Bonds", label: "Bonds", href: "/gold/purchase" },
  { name: "Transactions", label: "History", href: "/gold/transactions" },
  { name: "Reclaim", label: "Referral", href: "/gold/reclaim" },
  { name: "Marketplace", label: "Market", href: "/marketplace" }
] as const;

// A header bar with its table or panel under it, all in one rounded box.
const round: CSSProperties = { borderRadius: 14, overflow: "hidden", border: "1px solid #6b5d3a", marginBottom: 12 };
export type GoldTab = (typeof TABS)[number]["name"];
type Tab = Exclude<GoldTab, "Marketplace">;

const n = (v: number) => v.toLocaleString("en-GB");
const stamp = (iso: string) => new Date(iso).toLocaleString("sv-SE", { timeZone: "Europe/London" });

// Each tab is its own page, so the browser's Back button steps back through them.
export function GoldTabs({ active }: { active: GoldTab }) {
  const router = useRouter();
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 4, marginBottom: 8 }}>
      {TABS.map((t) => (
        <button
          key={t.name}
          type="button"
          onClick={() => router.push(t.href)}
          style={tabStyle(t.name === active)}
        >
          {t.label}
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

  function purchase() {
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
  }

  // The phone app gets its own look for everything except Bonds (that one is built inside BondsPanel).
  if (isApp && tab !== "Bonds") {
    const costs = GOLD_SHOP.map((i) => goldCost(i, FREE_OC_RESET, FREE_TRAVEL_RESET, info?.ocWait));
    const shop = tab === "Gold Shop";
    return (
      <AppFrame
        active={shop ? "Shop" : tab === "Transactions" ? "History" : "Referral"}
        gold={gold}
        sub={shop ? "Spend it on shortcuts" : tab === "Transactions" ? "Your gold history" : "Earn gold from friends"}
        message={message}
        good={good}
        bar={
          shop ? (
            <>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ fontSize: 12, color: "#a8a08a", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                  {chosen ? (chosen.key === "bullets" ? `${n(50 * lots)} Bullets` : chosen.name) : "Choose an item"}
                </div>
                {chosen && (
                  <div style={{ fontSize: 15, color: "#ffe08a", display: "flex", alignItems: "center", gap: 5 }}>
                    <GoldIcon size={14} />
                    {n(totalCost)}
                  </div>
                )}
              </div>
              {chosen?.key === "bullets" && <Stepper value={lots} max={100} width={96} onChange={(v) => setQty(Math.max(1, v))} />}
              <button type="button" disabled={busy} onClick={purchase} style={{ ...APP_BTN, flexShrink: 0, opacity: busy ? 0.55 : 1 }}>
                Purchase
              </button>
            </>
          ) : undefined
        }
      >
        {shop && <ShopGrid items={GOLD_SHOP} costs={costs} pick={pick} onPick={setPick} gold={gold} />}
        {tab === "Transactions" && <HistoryList incoming={info?.incoming} outgoing={info?.outgoing} loaded={!!info} />}
        {tab === "Reclaim" && <ReferralClaim app onGold={refresh} />}
      </AppFrame>
    );
  }
    return (
    <div style={{ width: "100%", maxWidth: 560, margin: "0 auto", minWidth: 0, fontFamily: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif' }}>
      {!isApp && <GoldTabs active={tab} />}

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
        <div style={round}>
          <div style={bar}>Gold Shop</div>
          <table style={{ ...table, border: 0 }}>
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
              borderTop: "1px solid #6b5d3a"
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
              onClick={purchase}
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
        </div>
      )}
            {tab === "Bonds" && <BondsPanel />}

      {tab === "Transactions" && (
        <>
          {(["Incoming", "Outgoing"] as const).map((dir) => {
            const rows = (dir === "Incoming" ? info?.incoming : info?.outgoing) ?? [];
            return (
              <div key={dir} style={round}>
                <div style={bar}>{dir} transactions</div>
                <table style={{ ...table, border: 0 }}>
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
        <div style={round}>
          <div style={bar}>Referral Gold</div>
          <ReferralClaim onGold={refresh} />
        </div>
      )}

    </div>
  );
}
