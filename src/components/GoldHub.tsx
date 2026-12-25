"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useGame } from "@/components/GameContext";
import { GoldIcon } from "@/components/CurrencyIcons";
import { GoldItemIcon } from "@/components/GoldItemIcons";
import { GOLD_PACKS, GOLD_SHOP, goldCost, type GoldShopItem } from "@/lib/goldshop";
import { FREE_OC_RESET, FREE_TRAVEL_RESET } from "@/lib/testing";
import { PURCHASE_TERMS, PURCHASE_TERMS_INTRO, PURCHASE_TERMS_UPDATED } from "@/lib/purchaseTerms";
import { ReferralClaim } from "@/components/ReferralTab";
import { bar, cell, GOLD_MUTED, panel, radio, rowBg, table, tabStyle, th } from "@/components/goldStyles";

type Tx = { at: string; who: string; amount: number };
type Info = { ocWait?: number; gold: number; money: number; bullets: number; recentValue: number | null; incoming?: Tx[]; outgoing?: Tx[] };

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
  const [info, setInfo] = useState<Info | null>(null);
  const [pick, setPick] = useState("");
  const [qty, setQty] = useState(1);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [good, setGood] = useState(false);
  const [pack, setPack] = useState<number | null>(null);
  const [terms, setTerms] = useState(false);
  const [agree, setAgree] = useState(false);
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
    // Coming back from the Stripe payment page.
    if (tab === "Purchase Gold") {
      const q = new URLSearchParams(window.location.search);
      if (q.get("paid") === "1") {
        setGood(true);
        setMessage("Thank you! Your payment went through. Your gold will be in your account in a moment, and a letter will confirm it.");
        // The gold is added by Stripe's message to the server, which can take a few seconds.
        window.setTimeout(() => load(tab), 4000);
        window.setTimeout(() => load(tab), 12000);
      } else if (q.get("cancelled") === "1") {
        setGood(false);
        setMessage("Payment cancelled. You have not been charged.");
      }
    }
  }, [tab, load]);

  async function checkout() {
    if (pack === null) {
      setGood(false);
      setMessage("Choose a gold package first.");
      return;
    }
    if (!agree) {
      setGood(false);
      setMessage("Tick the box to agree to the Purchase Terms first.");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      const r = await fetch("/api/gold/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pack, agree: true })
      });
      const j = await r.json().catch(() => ({}));
      if (r.ok && typeof j.url === "string") {
        // Off to Stripe's secure payment page.
        window.location.href = j.url;
        return;
      }
      setGood(false);
      setMessage(String(j.error ?? "The payment page could not be opened."));
    } catch {
      setGood(false);
      setMessage("Could not reach the server.");
    }
    setBusy(false);
  }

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
            {tab === "Purchase Gold" && (
        <>
          <div style={bar}>Purchase Gold</div>
          <div style={panel}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 6 }}>
              {GOLD_PACKS.map((p, i) => {
                const on = pack === i;
                return (
                  <div
                    key={p.gold}
                    onClick={() => setPack(i)}
                    style={{
                      position: "relative",
                      aspectRatio: "600 / 560",
                      display: "flex",
                      alignItems: "flex-end",
                      cursor: "pointer",
                      background: `#0e1411 url(/images/gold/gold-${i + 1}.webp) center / cover no-repeat`,
                      border: on ? "2px solid #f4d77a" : "1px solid #6b5d3a",
                      borderRadius: 4,
                      overflow: "hidden",
                      boxShadow: on ? "0 0 10px rgba(244, 215, 122, 0.75), inset 0 0 14px rgba(244, 215, 122, 0.35)" : "none",
                      filter: pack !== null && !on ? "brightness(0.65)" : "none"
                    }}
                  >
                    <div
                      style={{
                        width: "100%",
                        padding: "5px 2px 6px",
                        textAlign: "center",
                        background: on ? "rgba(90, 70, 10, 0.55)" : "rgba(0, 0, 0, 0.3)",
                        textShadow: "0 1px 3px #000, 0 0 6px #000"
                      }}
                    >
                      <div style={{ fontWeight: 700, fontSize: 13 }}>{n(p.gold)} gold</div>
                      <div style={{ fontWeight: 700, fontSize: 12, marginTop: 3 }}>{p.price}</div>
                    </div>
                  </div>
                );
              })}
            </div>
            <div style={{ textAlign: "center", marginTop: 12 }}>
              <button
                type="button"
                onClick={checkout}
                disabled={busy}
                style={{
                  padding: "7px 28px",
                  fontSize: 14,
                  fontWeight: 700,
                  borderRadius: 6,
                  cursor: "pointer",
                  color: pack === null ? "#8d8a7c" : "#3a2a00",
                  background:
                    pack === null
                      ? "linear-gradient(180deg, #3a3d3b, #2a2d2b)"
                      : "linear-gradient(180deg, #fbe58a 0%, #e4b93c 45%, #b98a16 100%)",
                  border: pack === null ? "1px solid #4a4d4a" : "1px solid #f4d77a",
                  boxShadow: pack === null ? "none" : "0 0 12px rgba(244, 215, 122, 0.6), inset 0 1px 0 rgba(255,255,255,0.55)",
                  textShadow: pack === null ? "none" : "0 1px 0 rgba(255,255,255,0.45)"
                }}
              >
                {busy ? "Opening…" : "Purchase"}
              </button>
              <label style={{ display: "flex", alignItems: "flex-start", gap: 8, maxWidth: 420, margin: "10px auto 0", textAlign: "left", fontSize: 12, color: GOLD_MUTED, cursor: "pointer" }}>
                <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} style={{ width: 18, height: 18, flexShrink: 0, marginTop: 1 }} />
                <span>
                  I agree to the Purchase Terms. I want my gold delivered straight away, and I understand that once it is delivered I lose my right to cancel.
                </span>
              </label>
              <p style={{ fontSize: 12, color: GOLD_MUTED, margin: "8px 0 0" }}>
                Payments are handled securely by Stripe. Gold can also be bought from other players on the Marketplace.
              </p>
              <button
                type="button"
                onClick={() => setTerms(true)}
                style={{
                  marginTop: 8,
                  background: "none",
                  border: 0,
                  padding: 4,
                  fontSize: 12,
                  color: "#e4c04d",
                  textDecoration: "underline",
                  cursor: "pointer"
                }}
              >
                Purchase Terms
              </button>
            </div>
          </div>

          {terms && (
            <div
              onClick={() => setTerms(false)}
              style={{
                position: "fixed",
                inset: 0,
                zIndex: 1000,
                background: "rgba(0, 0, 0, 0.75)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                padding: 12
              }}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                style={{ width: "100%", maxWidth: 520, border: "1px solid #6b5d3a", borderRadius: 8, background: "#17201c", overflow: "hidden" }}
              >
                <div style={{ ...bar, position: "relative", borderRadius: 0, fontSize: 16, padding: "8px 40px" }}>
                  Purchase Terms
                  <button
                    type="button"
                    aria-label="Close"
                    onClick={() => setTerms(false)}
                    style={{
                      position: "absolute",
                      right: 6,
                      top: "50%",
                      transform: "translateY(-50%)",
                      width: 28,
                      height: 28,
                      border: "1px solid #b0904a",
                      borderRadius: 3,
                      background: "#1f2a25",
                      color: "#f7efdb",
                      fontSize: 16,
                      cursor: "pointer",
                      lineHeight: 1
                    }}
                  >
                    ×
                  </button>
                </div>
                <div
                  style={{
                    maxHeight: "68vh",
                    overflowY: "auto",
                    WebkitOverflowScrolling: "touch",
                    padding: "12px 16px 16px",
                                        margin: 8,
                    background: "#1c2621",
                    border: "1px solid #2a3a30",
                    fontFamily: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
                    color: "#f1e8d3"
                  }}
                >
                  <h2 style={{ fontSize: 22, margin: "0 0 10px", color: "#f7efdb" }}>Purchase Terms</h2>
                  <p style={{ fontSize: 13, fontWeight: 700, margin: "0 0 10px" }}>Last Updated: {PURCHASE_TERMS_UPDATED}</p>
                  <p style={{ fontSize: 14, lineHeight: 1.5, margin: "0 0 12px" }}>{PURCHASE_TERMS_INTRO}</p>
                  {PURCHASE_TERMS.map((s) => (
                    <section key={s.title}>
                      <h3 style={{ fontSize: 17, margin: "16px 0 8px", color: "#f7efdb" }}>{s.title}</h3>
                      {s.body.map((para, i) => (
                        <p key={i} style={{ fontSize: 14, lineHeight: 1.5, margin: "0 0 10px" }}>
                          {para}
                        </p>
                      ))}
                    </section>
                  ))}
                </div>
              </div>
            </div>
          )}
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
