"use client";

import { useCallback, useEffect, useState, type CSSProperties } from "react";
import { useGame } from "@/components/GameContext";
import { BONDS, bondOf } from "@/lib/bonds";
import { PURCHASE_TERMS, PURCHASE_TERMS_INTRO, PURCHASE_TERMS_UPDATED } from "@/lib/purchaseTerms";
import { bar, GOLD_MUTED, panel } from "@/components/goldStyles";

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

function Art({ tier, height }: { tier: number; height: number }) {
  const [ok, setOk] = useState(true);
  return (
    <div style={{ position: "relative", height, background: "#1a2a22" }}>
      <Paper big={tier > 4} />
      {ok && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={`/images/bonds/bond-${tier}.webp`}
          alt=""
          onError={() => setOk(false)}
          style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }}
        />
      )}
    </div>
  );
}

export default function BondsPanel() {
  const { setGold } = useGame();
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

  return (
    <div style={{ fontFamily: "Georgia, serif" }}>
      {message && (
        <p className="notice" style={{ color: good ? "#7fe08f" : "#f09a8c", margin: "0 0 8px" }}>
          {message}
        </p>
      )}

      <div style={bar}>Bonds</div>
      <div style={panel}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 12 }}>
          <span>
            <b style={{ fontWeight: 400, color: "#ffe08a", fontSize: 14 }}>{n(data?.gold ?? 0)}</b> gold
          </span>
          {resets && <span style={{ color: "#c9bfa6", fontSize: 11 }}>Gold resets {resets}</span>}
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 5, marginTop: 6 }}>
          <div style={{ border: "1px solid #3d4a41", borderRadius: 5, background: "#101c16", padding: "5px 7px", fontSize: 11, lineHeight: 1.35, color: "#c9bfa6" }}>
            <b style={{ display: "block", fontWeight: 400, color: "#ffe08a", fontSize: 12 }}>Keep a bond</b>
            It never expires. Unused bonds carry over every round.
          </div>
          <div style={{ border: "1px solid #8c5a2a", borderRadius: 5, background: "#101c16", padding: "5px 7px", fontSize: 11, lineHeight: 1.35, color: "#c9bfa6" }}>
            <b style={{ display: "block", fontWeight: 400, color: "#ffe08a", fontSize: 12 }}>Use a bond</b>
            One use only. The gold is for this round and resets.
          </div>
        </div>

        <div style={head}>
          BUY A BOND<span style={rule} />
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 5 }}>
          {BONDS.map((b) => (
            <div key={b.tier} style={{ position: "relative", border: `1px solid ${b.tier === 9 ? "#e4c04d" : "#6b5d3a"}`, borderRadius: 5, background: "#14211b", textAlign: "center", overflow: "hidden" }}>
              {b.tier === 9 && (
                <span style={{ position: "absolute", top: 0, left: 0, zIndex: 1, background: "#e4c04d", color: "#1a1408", fontSize: 11, padding: "0 5px", borderRadius: "0 0 4px 0" }}>Best value</span>
              )}
              <Art tier={b.tier} height={52} />
              <b style={{ display: "block", fontWeight: 400, fontSize: 13, color: "#ffe08a", padding: "3px 0 2px" }}>{n(b.gold)} gold</b>
              <button type="button" disabled={busy} onClick={() => buy(b.tier)} style={{ ...goldBtn, display: "block", width: "calc(100% - 12px)", margin: "0 6px 5px", padding: "2px 0", opacity: busy ? 0.6 : 1 }}>
                {b.price}
              </button>
            </div>
          ))}
        </div>

        <label style={{ display: "flex", alignItems: "flex-start", gap: 8, margin: "10px 0 0", fontSize: 12, color: GOLD_MUTED, cursor: "pointer" }}>
          <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} style={{ width: 18, height: 18, flexShrink: 0, marginTop: 1 }} />
          <span>I agree to the Purchase Terms. I want my bond delivered straight away, and I understand that once it is delivered I lose my right to cancel.</span>
        </label>
        <button type="button" onClick={() => setTerms(true)} style={{ marginTop: 4, background: "none", border: 0, padding: 4, fontSize: 12, color: "#e4c04d", textDecoration: "underline", cursor: "pointer" }}>
          Purchase Terms
        </button>

        <div style={head}>
          MY BONDS<span style={rule} />
        </div>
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
        <div style={{ fontSize: 11, color: "#9a937d", marginTop: 5, lineHeight: 1.4, textAlign: "center" }}>
          Unused bonds are yours for good. A used bond is gone, and so is any gold it gave once the round resets.
        </div>
      </div>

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
    </div>
  );
}
