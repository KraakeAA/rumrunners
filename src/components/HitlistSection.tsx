"use client";

import { useCallback, useEffect, useState, type CSSProperties } from "react";
import { Banner } from "@/components/GameImage";
import { bountyFee } from "@/lib/bounty";

type Bounty = {
  id: string;
  targetId: string;
  targetName: string;
  amount: number;
  paidBy: string;
  createdAt: string;
  reason: string;
};
type Data = {
  money: number;
  meId: string;
  minimum: number;
  reasonMax: number;
  bounties: Bounty[];
};

const gbp = (n: number) => `£${n.toLocaleString("en-GB")}`;

const GOLD = "#f0c14b";

const bar: CSSProperties = {
  padding: "3px 8px",
  textAlign: "center",
  fontFamily: "Georgia, serif",
  fontSize: 13,
  color: "#f7efdb",
  background: "linear-gradient(180deg, #8a7038, #4d3d1c)",
  borderTop: "1px solid #b0904a",
  borderBottom: "1px solid #b0904a",
  textShadow: "0 1px 2px #000"
};
const box: CSSProperties = {
  background: "#1f2a25",
  border: "1px solid #6b5d3a",
  marginBottom: 6,
  color: "#f1e8d3",
  fontSize: 12
};
const input: CSSProperties = {
  height: 30,
  width: "100%",
  boxSizing: "border-box",
  padding: "0 8px",
  border: "1px solid #a08340",
  borderRadius: 0,
  background: "#0e1411",
  color: "#f7efdb",
  fontSize: 16
};
const goldBtn: CSSProperties = {
  border: "1px solid #b0904a",
  borderRadius: 3,
  background: "linear-gradient(180deg, #8a7038, #4d3d1c)",
  color: "#f7efdb",
  fontFamily: "Georgia, serif",
  fontWeight: 400,
  letterSpacing: 0.3,
  textShadow: "0 1px 2px #000",
  appearance: "none",
  WebkitAppearance: "none"
};
const label: CSSProperties = { fontSize: 10, color: "#c9bfa6", marginBottom: 2, display: "block" };

function when(iso: string) {
  return new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short" });
}

// One wanted poster: a pinned sheet with the name, the price and the message. Tap it to pick it.
function Poster({ b, on, onPick }: { b: Bounty; on: boolean; onPick: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={`Select the bounty on ${b.targetName}`}
      onClick={onPick}
      style={{
        position: "relative",
        display: "flex",
        flexDirection: "column",
        minWidth: 0,
        padding: "0 0 5px",
        textAlign: "center",
        cursor: "pointer",
        color: "#f1e8d3",
        background: "linear-gradient(180deg, #2c2719 0%, #1c1910 100%)",
        border: on ? "1px solid #f0dfa8" : "1px solid #6b5d3a",
        boxShadow: on ? "0 0 0 1px #f0dfa8, 0 0 12px rgba(240,193,75,0.35)" : "inset 0 0 18px rgba(0,0,0,0.45)",
        outline: "none",
        appearance: "none",
        WebkitAppearance: "none"
      }}
    >
      {/* The pin */}
      <span
        aria-hidden="true"
        style={{
          position: "absolute",
          top: 3,
          left: "50%",
          width: 7,
          height: 7,
          marginLeft: -3,
          borderRadius: "50%",
          background: "radial-gradient(circle at 35% 30%, #e8b3a8, #8c2f27)",
          boxShadow: "0 1px 2px #000"
        }}
      />
      <span
        style={{
          padding: "13px 0 2px",
          fontFamily: "Georgia, serif",
          fontSize: 9,
          letterSpacing: 4,
          textIndent: 4,
          color: on ? GOLD : "#b0904a"
        }}
      >
        WANTED
      </span>
      <span style={{ margin: "0 8px", borderTop: "1px solid #6b5d3a" }} />
      <strong
        style={{
          padding: "4px 6px 0",
          fontFamily: "Georgia, serif",
          fontSize: 14,
          fontWeight: 700,
          color: "#f7efdb",
          overflowWrap: "anywhere",
          lineHeight: 1.15
        }}
      >
        {b.targetName}
      </strong>
      <span style={{ padding: "2px 0 3px", fontFamily: "Georgia, serif", fontSize: 15, color: GOLD, textShadow: "0 1px 2px #000" }}>
        {gbp(b.amount)}
      </span>
      <span
        style={{
          flex: 1,
          padding: "0 8px",
          fontSize: 10,
          lineHeight: 1.3,
          fontStyle: "italic",
          color: b.reason ? "#d9cfb4" : "#6f7a70",
          overflowWrap: "anywhere"
        }}
      >
        {b.reason ? `“${b.reason}”` : "No message"}
      </span>
      <span style={{ marginTop: 4, padding: "0 6px", fontSize: 9, color: "#8f8770" }}>
        {b.paidBy} · {when(b.createdAt)}
      </span>
      {on && (
        <span
          aria-hidden="true"
          style={{
            position: "absolute",
            top: 3,
            right: 4,
            fontSize: 11,
            lineHeight: 1,
            color: GOLD
          }}
        >
          ✓
        </span>
      )}
    </button>
  );
}
export default function HitlistSection({ onCash }: { onCash?: (money: number) => void }) {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [pick, setPick] = useState("");
  const [target, setTarget] = useState("");
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [anonymous, setAnonymous] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/hitlist", { cache: "no-store" });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(String(d.error ?? "The Hitlist could not be loaded."));
        return;
      }
      setData(d);
    } catch {
      setError("Unable to connect. Please try again.");
    }
  }, []);

  useEffect(() => {
    load();
    // Keep the list fresh, so a bounty that has just been paid out disappears by itself.
    const t = window.setInterval(() => {
      if (!document.hidden) load();
    }, 3_000);
    return () => window.clearInterval(t);
  }, [load]);

  async function act(body: Record<string, unknown>, done?: () => void) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const res = await fetch("/api/hitlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body)
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(String(d.error ?? "That could not be completed."));
      } else {
        setData(d);
        setMessage(String(d.message ?? ""));
        if (typeof d.money === "number") onCash?.(d.money);
        done?.();
      }
    } catch {
      setError("Unable to connect. Please try again.");
    }
    setBusy(false);
  }

  const picked = data?.bounties.find((b) => b.id === pick);
  const canBuyOff = Boolean(picked);
  const reasonMax = data?.reasonMax ?? 150;
  const amountNum = Number(amount);
  const fee = amountNum > 0 ? bountyFee(amountNum) : 0;
  const canAdd = !busy && Boolean(target.trim()) && Boolean(amount);

  return (
    <div style={{ width: "100%", maxWidth: 560, margin: "0 auto", minWidth: 0 }}>
      <Banner slot="banners/hitlist" />

      {error && (
        <div
          role="alert"
          style={{ ...box, padding: "5px 8px", borderLeft: "3px solid #e0584f", color: "#e8c4bc", fontSize: 11 }}
        >
          {error}
        </div>
      )}
      {message && (
        <div style={{ ...box, padding: "5px 8px", borderLeft: "3px solid #b0904a", color: "#e4d9bb", fontSize: 11 }}>
          {message}
        </div>
      )}

      <div style={box}>
        <div style={bar}>Hitlist{data ? ` (${data.bounties.length})` : ""}</div>

        {!data ? (
          <div style={{ padding: "7px 8px", color: "#b7ad93", fontSize: 11 }}>Loading…</div>
        ) : data.bounties.length === 0 ? (
          <div style={{ padding: "10px 8px", textAlign: "center", fontStyle: "italic", color: "#c9bfa6", fontSize: 11 }}>
            The board is bare. Nobody has a price on their head.
          </div>
        ) : (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 6, padding: 6 }}>
            {data.bounties.map((b) => (
              <Poster key={b.id} b={b} on={pick === b.id} onPick={() => setPick(pick === b.id ? "" : b.id)} />
            ))}
          </div>
        )}

        <div
          style={{
            display: "flex",
            justifyContent: "flex-end",
            alignItems: "center",
            gap: 8,
            padding: "5px 8px",
            background: "#17201c",
            borderTop: "1px solid #3d4a40"
          }}
        >
          <span style={{ fontSize: 10, color: "#b7ad93", flex: 1 }}>
            {picked ? `Pay to remove the bounty on ${picked.targetName}.` : "Tap a poster to pick it, then pay it off."}
          </span>
          <button
            type="button"
            style={{
              ...goldBtn,
              padding: "4px 14px",
              fontSize: 12,
              opacity: busy || !canBuyOff ? 0.5 : 1,
              cursor: busy || !canBuyOff ? "default" : "pointer"
            }}
            disabled={busy || !canBuyOff}
            onClick={() => act({ action: "buyoff", id: pick }, () => setPick(""))}
          >
            Buy off{picked && canBuyOff ? ` (${gbp(picked.amount)})` : ""}
          </button>
        </div>
      </div>

      <div style={box}>
        <div style={bar}>Add Target</div>
        <div style={{ padding: 8 }}>
          <div style={{ fontSize: 10, color: "#b7ad93", marginBottom: 6 }}>
            Fee 5% of the amount{data ? `, minimum bounty ${gbp(data.minimum)}` : ""}. Whoever kills the target collects
            every bounty on him.
          </div>

          <div style={{ display: "flex", gap: 6 }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <span style={label}>Username</span>
              <input
                style={input}
                aria-label="Target username"
                autoCapitalize="none"
                autoCorrect="off"
                value={target}
                onChange={(e) => setTarget(e.target.value)}
              />
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <span style={label}>Amount (£)</span>
              <input
                style={input}
                aria-label="Bounty amount"
                inputMode="numeric"
                value={amount}
                onChange={(e) => setAmount(e.target.value.replace(/[^0-9]/g, ""))}
              />
            </div>
          </div>

          <div style={{ marginTop: 6 }}>
            <span style={label}>Reason ({reasonMax - reason.length} left)</span>
            <textarea
              aria-label="Reason"
              maxLength={reasonMax}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              style={{ ...input, height: 54, padding: 6, resize: "none" }}
            />
          </div>

          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginTop: 6 }}>
            <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11, color: "#c9bfa6" }}>
              <input
                type="checkbox"
                checked={anonymous}
                onChange={(e) => setAnonymous(e.target.checked)}
                style={{ width: 16, height: 16, margin: 0, accentColor: "#b0904a" }}
              />
              Anonymous
            </label>
            <span style={{ flex: 1, textAlign: "right", fontSize: 10, color: fee > 0 ? GOLD : "#8f8770" }}>
              {fee > 0 ? `You pay ${gbp(amountNum + fee)}` : ""}
            </span>
            <button
              type="button"
              style={{
                ...goldBtn,
                padding: "4px 16px",
                fontSize: 12,
                opacity: canAdd ? 1 : 0.5,
                cursor: canAdd ? "pointer" : "default"
              }}
              disabled={!canAdd}
              onClick={() =>
                act({ action: "add", target: target.trim(), amount: Number(amount), reason, anonymous }, () => {
                  setTarget("");
                  setAmount("");
                  setReason("");
                })
              }
            >
              Add target
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
