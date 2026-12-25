"use client";

import { useCallback, useEffect, useState, type CSSProperties } from "react";
import { useGame } from "@/components/GameContext";
import { BONDS, bondOf } from "@/lib/bonds";
import { PURCHASE_TERMS, PURCHASE_TERMS_INTRO, PURCHASE_TERMS_UPDATED } from "@/lib/purchaseTerms";
import { bar, GOLD_MUTED, panel } from "@/components/goldStyles";
import { AppNav, SwipeBody } from "@/components/GoldApp";
import { useAppFit } from "@/lib/useAppFit";
import { useIsApp } from "@/lib/useIsApp";
import { useStore } from "@/lib/useStore";

type Data = { gold: number; owned: Record<string, number>; resets: string };

const n = (v: number) => v.toLocaleString("en-GB");

const head: CSSProperties = { display: "flex", alignItems: "center", gap: 8, fontSize: 12, color: "#ffe08a", margin: "10px 0 5px", letterSpacing: 1, fontFamily: "Georgia, serif" };
const rule: CSSProperties = { flex: 1, height: 1, background: "#3d4a41" };
const goldBtn: CSSProperties = { background: "#b0904a", color: "#1a1408", border: 0, borderRadius: 3, fontFamily: "Georgia, serif", fontSize: 12, cursor: "pointer" };

// A cream bond certificate. It sits behind the real picture (public/images/bonds/bond-N.webp), so it shows
// until that picture has been uploaded.
function Paper({ big }: { big?: boolean }) {
  return (
    <svg viewBox="0 0 40 28" style={{ position: "absolute", inset: 0, margin: "auto", width: big ? "46%" : "34%", height: "auto" }} aria-hidden="true">
      <rect x="1" y="1" width="38" height="26" rx="2" fill="#e9dcb8" stroke="#a08340" />
      <rect x="4" y="4" width="32" height="20" fill="none" stroke="#b9a674" strokeWidth=".6" />
      <line x1="8" y1="10" x2="26" y2="10" stroke="#8a7a52" />
      <line x1="8" y1="14" x2="22" y2="14" stroke="#b9a674" />
      <line x1="8" y1="18" x2="20" y2="18" stroke="#b9a674" />
      <circle cx="30" cy="19" r="4" fill="#8c2f2a" />
    </svg>
  );
}

function Art({ tier, height, room = 3 }: { tier: number; height: number | string; room?: number }) {
  const [ok, setOk] = useState(true);
  return (
    <div style={{ position: "relative", height, background: "radial-gradient(ellipse at 50% 55%, #3a3220 0%, #1d2a22 55%, #14211b 100%)" }}>
      {!ok && <Paper big={tier > 4} />}
      {ok && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={`/images/bonds/bond-${tier}.webp`}
          alt=""
          onError={() => setOk(false)}
          style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "contain", padding: `3px 3px ${room}px`, boxSizing: "border-box", filter: "drop-shadow(0 3px 4px rgba(0,0,0,0.6))" }}
        />
      )}
    </div>
  );
}

// One bond to buy: the picture fills the whole card, and the amount and price sit over the bottom of it.
function Tile({ b, busy, fill, onBuy }: { b: (typeof BONDS)[number]; busy: boolean; fill: boolean; onBuy: () => void }) {
  const best = b.tier === 9;
  return (
    <div
      style={{
        position: "relative",
        overflow: "hidden",
        minHeight: 0,
        borderRadius: 12,
        border: best ? "1.5px solid #f0cf5f" : "1px solid #7d6a38",
        boxShadow: best ? "0 0 14px rgba(228,192,77,0.45)" : "0 2px 8px rgba(0,0,0,0.6)",
        ...(fill ? {} : { aspectRatio: "1 / 1.12" })
      }}
    >
      <div style={{ position: "absolute", inset: 0 }}>
        <Art tier={b.tier} height="100%" room={44} />
      </div>
      {best && (
        <span style={{ position: "absolute", top: 0, left: 0, zIndex: 2, background: "linear-gradient(#e8c85a, #b8952f)", color: "#2a1d04", fontSize: 9, letterSpacing: 1, fontWeight: 700, padding: "2px 8px", borderRadius: "11px 0 9px 0" }}>BEST VALUE</span>
      )}
      <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, zIndex: 1, padding: "16px 6px 6px", textAlign: "center", background: "linear-gradient(to top, rgba(8,12,10,0.94) 0%, rgba(8,12,10,0.72) 55%, rgba(8,12,10,0) 100%)" }}>
        <div style={{ fontSize: 16, color: "#ffe08a", lineHeight: 1, textShadow: "0 1px 2px #000" }}>
          {n(b.gold)}
          <small style={{ fontSize: 8, letterSpacing: 2, color: "#d9cfae", marginLeft: 3 }}>GOLD</small>
        </div>
        <button type="button" disabled={busy} onClick={onBuy} style={{ marginTop: 4, width: "100%", border: 0, cursor: "pointer", background: "linear-gradient(#d9b862, #a58640)", color: "#1a1408", borderRadius: 12, fontFamily: "Georgia, serif", fontSize: 13, fontWeight: 700, padding: "4px 0", boxShadow: "0 2px 5px rgba(0,0,0,0.6)", opacity: busy ? 0.6 : 1 }}>
          {b.price}
        </button>
      </div>
    </div>
  );
}

export default function BondsPanel() {
  const { setGold } = useGame();
  const { ref, h } = useAppFit();
  const isApp = useIsApp();
  const store = useStore();
  const [sheet, setSheet] = useState(false);
  // Only the app screen is fitted to the phone; the website page just scrolls as normal.
  const fitH = isApp && h ? h : undefined;
  const [data, setData] = useState<Data | null>(null);
  const [message, setMessage] = useState("");
  const [good, setGood] = useState(false);
  const [busy, setBusy] = useState(false);
  const [agree, setAgree] = useState(false);
  const [terms, setTerms] = useState(false);
  const [confirm, setConfirm] = useState<number | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/bonds", { cache: "no-store" });
      if (!r.ok) return;
      const d: Data = await r.json();
      setData(d);
      setGold(d.gold);
    } catch {
      /* keep what is on screen */
    }
  }, [setGold]);

  useEffect(() => {
    load();
    // Coming back from the Stripe payment page.
    const q = new URLSearchParams(window.location.search);
    if (q.get("paid") === "1") {
      setGood(true);
      setMessage("Thank you! Your payment went through. Your bond will be in your account in a moment, and a letter will confirm it.");
      // The bond is added by Stripe's message to the server, which can take a few seconds.
      window.setTimeout(load, 4000);
      window.setTimeout(load, 12000);
    } else if (q.get("cancelled") === "1") {
      setGood(false);
      setMessage("Payment cancelled. You have not been charged.");
    }
  }, [load]);

  async function buy(tier: number) {
    // Inside the App Store / Google Play app the store's own purchase has to be used. That is not hooked up yet.
    if (store !== "web") {
      setGood(false);
      setMessage("Buying bonds inside the app is coming soon. You can buy them on rumrunners.uk and they will be here.");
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
      const r = await fetch("/api/bonds/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tier, agree: true })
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

  async function use(tier: number) {
    setBusy(true);
    setMessage("");
    try {
      const r = await fetch("/api/bonds", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tier })
      });
      const j = await r.json().catch(() => ({}));
      setGood(r.ok);
      setMessage(r.ok ? String(j.message ?? "Done.") : String(j.error ?? "That did not work."));
      if (r.ok) {
        setData({ gold: j.gold, owned: j.owned, resets: j.resets });
        setGold(j.gold);
      }
    } catch {
      setGood(false);
      setMessage("Could not reach the server.");
    } finally {
      setBusy(false);
      setConfirm(null);
    }
  }
    const resets = data?.resets ?? "";
  const mine = BONDS.filter((b) => (data?.owned[String(b.tier)] ?? 0) > 0);
  const asking = confirm !== null ? bondOf(confirm) : undefined;

  const modals = (
    <>
      {asking && (
        <div onClick={() => setConfirm(null)} style={{ position: "fixed", inset: 0, zIndex: 1000, background: "rgba(0,0,0,0.75)", display: "flex", alignItems: "center", justifyContent: "center", padding: 12 }}>
          <div onClick={(e) => e.stopPropagation()} style={{ width: "100%", maxWidth: 340, background: "#14211b", border: "1px solid #b0904a", borderRadius: 8, padding: 12, textAlign: "center", color: "#f1e8d3" }}>
            <h3 style={{ fontFamily: "Georgia, serif", fontWeight: 400, fontSize: 16, color: "#ffe08a", margin: "0 0 6px" }}>Use this bond?</h3>
            <div style={{ margin: "6px 0 8px", fontSize: 13 }}>
              {asking.price} bond = <b style={{ fontWeight: 400, color: "#ffe08a" }}>{n(asking.gold)} gold</b>
            </div>
            <p style={{ fontSize: 12, lineHeight: 1.45, margin: "0 0 5px", color: "#d9cfae" }}>The bond is used up. This can&apos;t be undone.</p>
            <div style={{ border: "1px solid #8c5a2a", background: "#1d1610", borderRadius: 5, padding: "5px 8px", color: "#f0c89a", fontSize: 12, lineHeight: 1.45, margin: "6px 0 9px" }}>
              The gold is for this round only. It resets on {resets} and does not carry over.
            </div>
            <div style={{ display: "flex", gap: 6 }}>
              <button type="button" onClick={() => setConfirm(null)} style={{ flex: 1, borderRadius: 3, fontFamily: "Georgia, serif", fontSize: 12, padding: "5px 0", cursor: "pointer", background: "transparent", color: "#c9bfa6", border: "1px solid #3d4a41" }}>
                Keep it
              </button>
              <button type="button" disabled={busy} onClick={() => use(asking.tier)} style={{ ...goldBtn, flex: 1, padding: "5px 0", opacity: busy ? 0.6 : 1 }}>
                Use bond
              </button>
            </div>
          </div>
        </div>
      )}

      {terms && (
        <div onClick={() => setTerms(false)} style={{ position: "fixed", inset: 0, zIndex: 1000, background: "rgba(0, 0, 0, 0.75)", display: "flex", alignItems: "center", justifyContent: "center", padding: 12 }}>
          <div onClick={(e) => e.stopPropagation()} style={{ width: "100%", maxWidth: 520, border: "1px solid #6b5d3a", borderRadius: 8, background: "#17201c", overflow: "hidden" }}>
            <div style={{ ...bar, position: "relative", borderRadius: 0, fontSize: 16, padding: "8px 40px" }}>
              Purchase Terms
              <button
                type="button"
                aria-label="Close"
                onClick={() => setTerms(false)}
                style={{ position: "absolute", right: 6, top: "50%", transform: "translateY(-50%)", width: 28, height: 28, border: "1px solid #b0904a", borderRadius: 3, background: "#1f2a25", color: "#f7efdb", fontSize: 16, cursor: "pointer", lineHeight: 1 }}
              >
                ×
              </button>
            </div>
            <div style={{ maxHeight: "68vh", overflowY: "auto", WebkitOverflowScrolling: "touch", padding: "12px 16px 16px", margin: 8, background: "#1c2621", border: "1px solid #2a3a30", fontFamily: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif', color: "#f1e8d3" }}>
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
            {sheet && (
        <div onClick={() => setSheet(false)} style={{ position: "fixed", inset: 0, zIndex: 900, background: "rgba(0,0,0,0.7)", display: "flex", alignItems: "flex-end", justifyContent: "center" }}>
          <div onClick={(e) => e.stopPropagation()} style={{ width: "100%", maxWidth: 560, maxHeight: "70vh", display: "flex", flexDirection: "column", background: "#101a14", border: "1px solid #b0904a", borderBottom: 0, borderRadius: "14px 14px 0 0", padding: "12px 12px 18px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
              <span style={{ fontSize: 17, letterSpacing: 2, color: "#ffe08a" }}>MY BONDS</span>
              <button type="button" onClick={() => setSheet(false)} aria-label="Close" style={{ width: 28, height: 28, border: "1px solid #b0904a", borderRadius: 4, background: "#1f2a25", color: "#f7efdb", fontSize: 16, lineHeight: 1 }}>
                ×
              </button>
            </div>
            <div style={{ overflowY: "auto", WebkitOverflowScrolling: "touch" }}>
              {mine.length === 0 ? (
                <div style={{ fontSize: 13, color: GOLD_MUTED, fontStyle: "italic", padding: "14px 0", textAlign: "center" }}>You have no bonds yet.</div>
              ) : (
                mine.map((b) => (
                  <div key={b.tier} style={{ display: "flex", alignItems: "center", gap: 10, border: "1px solid #3d4a41", borderRadius: 8, background: "#14211b", padding: "6px 10px", marginBottom: 6 }}>
                    <div style={{ width: 64, height: 44, flex: "none", position: "relative", borderRadius: 6, overflow: "hidden" }}>
                      <Art tier={b.tier} height="100%" />
                    </div>
                    <span style={{ flex: 1, minWidth: 0, lineHeight: 1.3, fontSize: 14 }}>
                      {b.price} bond <span style={{ color: "#9a937d", fontSize: 12 }}>x{data?.owned[String(b.tier)]}</span>
                      <br />
                      <span style={{ color: "#9a937d", fontSize: 12 }}>Gives {n(b.gold)} gold, this round only</span>
                    </span>
                    <button type="button" disabled={busy} onClick={() => { setSheet(false); setConfirm(b.tier); }} style={{ ...goldBtn, fontSize: 13, fontWeight: 700, padding: "6px 12px", borderRadius: 12, opacity: busy ? 0.6 : 1 }}>
                      Use bond
                    </button>
                  </div>
                ))
              )}
            </div>
            <div style={{ fontSize: 11, color: "#9a937d", marginTop: 6, lineHeight: 1.4, textAlign: "center" }}>
              Unused bonds are yours for good. A used bond is gone, and so is any gold it gave once the round resets.
            </div>
          </div>
        </div>
      )}
    </>
  );

  if (isApp) {
    const total = mine.reduce((a, b) => a + (data?.owned[String(b.tier)] ?? 0), 0);
    return (
      <div ref={ref} style={{ fontFamily: "Georgia, serif", display: "flex", flexDirection: "column", minHeight: 0, ...(fitH ? { height: fitH } : {}) }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", margin: "2px 2px 6px" }}>
          <div style={{ fontSize: 21, letterSpacing: 3, color: "#ffe08a", textShadow: "0 1px 0 #000" }}>
            BONDS
            <div style={{ height: 2, width: 46, marginTop: 2, background: "linear-gradient(90deg, #b0904a, transparent)" }} />
          </div>
          <button type="button" onClick={() => setSheet(true)} style={{ border: 0, cursor: "pointer", background: "linear-gradient(#c7a553, #9b7d38)", color: "#1a1408", borderRadius: 14, padding: "5px 12px", fontSize: 12, fontWeight: 700, fontFamily: "Georgia, serif", boxShadow: "0 2px 6px rgba(0,0,0,0.6)" }}>
            My Bonds
            {total > 0 && <span style={{ display: "inline-block", background: "#8c2f2a", color: "#fff", borderRadius: 9, minWidth: 17, height: 17, lineHeight: "17px", textAlign: "center", marginLeft: 5, fontSize: 11 }}>{total}</span>}
          </button>
        </div>
        <AppNav active="Bonds" />
        {message && (
          <p className="notice" style={{ color: good ? "#7fe08f" : "#f09a8c", margin: "0 0 6px", fontSize: 12 }}>
            {message}
          </p>
        )}
        <SwipeBody active="Bonds" style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column" }}>
          <div style={{ flex: 1, minHeight: 0, display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gridTemplateRows: "repeat(3, minmax(0, 1fr))", gap: 7 }}>
            {BONDS.map((b) => (
              <Tile key={b.tier} b={b} busy={busy} fill onBuy={() => buy(b.tier)} />
            ))}
          </div>
        </SwipeBody>
        <label style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 8, fontSize: 10, lineHeight: 1.25, color: "#b9b19a", cursor: "pointer" }}>
          <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} style={{ width: 20, height: 20, flexShrink: 0 }} />
          <span>
            I agree to the{" "}
            <button type="button" onClick={(e) => { e.preventDefault(); setTerms(true); }} style={{ background: "none", border: 0, padding: 0, color: "#e4c04d", textDecoration: "underline", fontSize: 10, fontFamily: "Georgia, serif", cursor: "pointer" }}>
              Purchase Terms
            </button>
            . I want my bond delivered straight away and I lose my right to cancel once it is.
          </span>
        </label>
        {modals}
      </div>
    );
  }

  return (
    <div ref={ref} style={{ fontFamily: "Georgia, serif", display: "flex", flexDirection: "column", minHeight: 0, ...(fitH ? { height: fitH } : {}) }}>
      {message && (
        <p className="notice" style={{ color: good ? "#7fe08f" : "#f09a8c", margin: "0 0 8px" }}>
          {message}
        </p>
      )}

      <div style={{ borderRadius: 14, overflow: "hidden", border: "1px solid #6b5d3a" }}>
      <div style={bar}>Bonds</div>
      <div style={{ ...panel, border: 0 }}>
        <div style={{ ...head, marginTop: 0 }}>
          BUY A BOND<span style={rule} />
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 7 }}>
          {BONDS.map((b) => (
            <Tile key={b.tier} b={b} busy={busy} fill={false} onBuy={() => buy(b.tier)} />
          ))}
        </div>

        <label style={{ display: "flex", alignItems: "flex-start", gap: 8, margin: "6px 0 0", fontSize: 11, color: GOLD_MUTED, cursor: "pointer" }}>
          <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} style={{ width: 18, height: 18, flexShrink: 0, marginTop: 1 }} />
          <span>I agree to the Purchase Terms. I want my bond delivered straight away, and I understand that once it is delivered I lose my right to cancel.</span>
        </label>
        <button type="button" onClick={() => setTerms(true)} style={{ marginTop: 4, background: "none", border: 0, padding: 4, fontSize: 12, color: "#e4c04d", textDecoration: "underline", cursor: "pointer" }}>
          Purchase Terms
        </button>

        <div style={head}>
          MY BONDS<span style={rule} />
        </div>
        <div>
        {mine.length === 0 ? (
          <div style={{ fontSize: 12, color: GOLD_MUTED, fontStyle: "italic", padding: "2px 0 4px" }}>{data ? "You have no bonds yet." : "Loading..."}</div>
        ) : (
          mine.map((b) => (
            <div key={b.tier} style={{ display: "flex", alignItems: "center", gap: 8, border: "1px solid #3d4a41", borderRadius: 5, background: "#14211b", padding: "4px 8px", marginBottom: 4, fontSize: 12 }}>
              <div style={{ position: "relative", width: 34, height: 24, flex: "none", overflow: "hidden", borderRadius: 3 }}>
                <Art tier={b.tier} height={24} />
              </div>
              <span style={{ flex: 1, minWidth: 0, lineHeight: 1.25 }}>
                {b.price} bond <span style={{ color: "#9a937d", fontSize: 11 }}>x{data?.owned[String(b.tier)]}</span>
                <br />
                <span style={{ color: "#9a937d", fontSize: 11 }}>Gives {n(b.gold)} gold, this round only</span>
              </span>
              <button type="button" disabled={busy} onClick={() => setConfirm(b.tier)} style={{ ...goldBtn, padding: "3px 9px", opacity: busy ? 0.6 : 1 }}>
                Use bond
              </button>
            </div>
          ))
        )}
        </div>
        <div style={{ fontSize: 11, color: "#9a937d", marginTop: 5, lineHeight: 1.4, textAlign: "center" }}>
          Unused bonds are yours for good. A used bond is gone, and so is any gold it gave once the round resets.
        </div>
      </div>
      </div>

      {modals}
    </div>
  );
}
