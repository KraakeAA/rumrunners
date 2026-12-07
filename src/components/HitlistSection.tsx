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

// A 1930s police wanted notice: aged paper, black ink, WANTED across the top, a photograph,
// the name in capitals, what he is wanted for and the reward. Tap it to pick it.
const INK = "#1d1812";

function PosterPlain({ b, on, onPick }: { b: Bounty; on: boolean; onPick: () => void }) {
  return (
    <div
      role="button"
      tabIndex={0}
      aria-pressed={on}
      aria-label={`Select the bounty on ${b.targetName}`}
      onClick={onPick}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onPick();
        }
      }}
      style={{
        position: "relative",
        display: "flex",
        flexDirection: "column",
        minWidth: 0,
        padding: 4,
        textAlign: "center",
        cursor: "pointer",
        color: INK,
        background: "radial-gradient(ellipse at 50% 40%, #e3d6b3 0%, #d2c196 70%, #bfae82 100%)",
        boxShadow: on
          ? "0 0 0 2px #f0c14b, 0 0 14px rgba(240,193,75,0.5)"
          : "0 2px 6px rgba(0,0,0,0.6), inset 0 0 22px rgba(90,70,30,0.35)",
        outline: "none"
      }}
    >
      {/* Printed double border */}
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          flex: 1,
          minWidth: 0,
          border: `2px solid ${INK}`,
          outline: `1px solid ${INK}`,
          outlineOffset: -5,
          padding: "5px 6px 6px"
        }}
      >
        <div
          style={{
            fontFamily: "Georgia, 'Times New Roman', serif",
            fontSize: 24,
            fontWeight: 900,
            letterSpacing: 3,
            textIndent: 3,
            lineHeight: 1,
            color: INK
          }}
        >
          WANTED
        </div>
        <div
          style={{
            margin: "2px 0 4px",
            fontSize: 7,
            letterSpacing: 2,
            textIndent: 2,
            textTransform: "uppercase",
            borderTop: `1px solid ${INK}`,
            borderBottom: `1px solid ${INK}`,
            padding: "1px 0"
          }}
        >
          Information Required
        </div>

        {/* The photograph: a grey print of a head and shoulders */}
        <div
          style={{
            alignSelf: "center",
            width: 64,
            height: 74,
            border: `2px solid ${INK}`,
            background: "linear-gradient(180deg, #8d8777, #5e5a4d)",
            overflow: "hidden"
          }}
        >
          <svg viewBox="0 0 64 74" width="64" height="74" aria-hidden="true" style={{ display: "block" }}>
            <ellipse cx="32" cy="29" rx="12" ry="15" fill="#25221b" />
            <path d="M6 74 C8 52 20 46 32 46 C44 46 56 52 58 74 Z" fill="#25221b" />
            <path d="M27 42 L32 50 L37 42 Z" fill="#6f6a5b" />
          </svg>
        </div>

        <strong
          style={{
            marginTop: 5,
            fontFamily: "Georgia, 'Times New Roman', serif",
            fontSize: 13,
            fontWeight: 900,
            letterSpacing: 1,
            textTransform: "uppercase",
            lineHeight: 1.15,
            overflowWrap: "anywhere"
          }}
        >
          <a
            href={`/profile/${encodeURIComponent(b.targetName)}`}
            onClick={(e) => e.stopPropagation()}
            style={{ color: INK, textDecoration: "underline", textUnderlineOffset: 2 }}
          >
            {b.targetName}
          </a>
        </strong>

        <div
          style={{
            flex: 1,
            marginTop: 3,
            fontSize: 10,
            lineHeight: 1.3,
            fontStyle: "italic",
            overflowWrap: "anywhere"
          }}
        >
          {b.reason ? `Wanted for: “${b.reason}”` : "Wanted for questioning."}
        </div>

        <div style={{ marginTop: 5, borderTop: `1px solid ${INK}`, paddingTop: 3 }}>
          <div style={{ fontFamily: "Georgia, 'Times New Roman', serif", fontSize: 18, fontWeight: 900, lineHeight: 1 }}>
            {gbp(b.amount)}
          </div>
          <div style={{ fontSize: 9, fontWeight: 700, letterSpacing: 4, textIndent: 4 }}>REWARD</div>
        </div>

        <div style={{ marginTop: 3, fontSize: 8, lineHeight: 1.25, color: "#4a4030" }}>
          Offered by {b.paidBy} · {when(b.createdAt)}
        </div>
      </div>

      {/* The pin */}
      <span
        aria-hidden="true"
        style={{
          position: "absolute",
          top: -3,
          left: "50%",
          width: 9,
          height: 9,
          marginLeft: -4,
          borderRadius: "50%",
          background: "radial-gradient(circle at 35% 30%, #e8b3a8, #8c2f27)",
          boxShadow: "0 1px 3px #000"
        }}
      />
      {on && (
        <span
          aria-hidden="true"
          style={{
            position: "absolute",
            top: 6,
            right: 6,
            width: 16,
            height: 16,
            borderRadius: "50%",
            background: "#8c2f27",
            color: "#f7efdb",
            fontSize: 10,
            lineHeight: "16px",
            textAlign: "center"
          }}
        >
          ✓
        </span>
      )}
    </div>
  );
}
// The same notice drawn on the printed poster picture (public/images/hitlist/poster.webp).
// Everything is placed as a share of the poster's width, so it scales on any phone.
function PosterArt({ b, on, onPick }: { b: Bounty; on: boolean; onPick: () => void }) {
  const n = b.targetName.length;
  return (
    <div
      className="hl-poster"
      role="button"
      tabIndex={0}
      aria-pressed={on}
      aria-label={`Select the bounty on ${b.targetName}`}
      onClick={onPick}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onPick();
        }
      }}
      style={{
        position: "relative",
        aspectRatio: "800 / 1067",
        minWidth: 0,
        cursor: "pointer",
        color: INK,
        textAlign: "center",
        boxShadow: on ? "0 0 0 2px #f0c14b, 0 0 14px rgba(240,193,75,0.55)" : "0 2px 6px rgba(0,0,0,0.6)",
        outline: "none"
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/images/hitlist/poster.webp"
        alt=""
        draggable={false}
        style={{ position: "absolute", inset: 0, width: "100%", height: "100%", display: "block", userSelect: "none" }}
      />

      {/* The photograph: a head and shoulders in the printed frame */}
      <div style={{ position: "absolute", left: "24.2%", top: "22.6%", width: "51.6%", height: "35.5%", overflow: "hidden" }}>
        <svg viewBox="0 0 100 90" width="100%" height="100%" preserveAspectRatio="xMidYMax slice" aria-hidden="true" style={{ display: "block" }}>
          <ellipse cx="50" cy="34" rx="19" ry="23" fill="#25221b" />
          <path d="M6 90 C8 66 28 58 50 58 C72 58 92 66 94 90 Z" fill="#25221b" />
          <path d="M42 54 L50 64 L58 54 Z" fill="#6f6a5b" />
        </svg>
      </div>

      <div
        style={{
          position: "absolute",
          left: "8%",
          right: "8%",
          top: "60.5%",
          height: "7%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center"
        }}
      >
        <a
          href={`/profile/${encodeURIComponent(b.targetName)}`}
          onClick={(e) => e.stopPropagation()}
          style={{
            maxWidth: "100%",
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
            fontFamily: "Georgia, 'Times New Roman', serif",
            fontSize: n > 14 ? "5.6cqw" : n > 10 ? "7cqw" : "8.4cqw",
            fontWeight: 900,
            lineHeight: 1.1,
            letterSpacing: 0.5,
            textTransform: "uppercase",
            color: INK,
            textDecoration: "underline",
            textUnderlineOffset: 2
          }}
        >
          {b.targetName}
        </a>
      </div>

      <div
        style={{
          position: "absolute",
          left: "10%",
          right: "10%",
          top: "69.4%",
          height: "11.2%",
          overflow: "hidden",
          fontSize: "4.9cqw",
          lineHeight: 1.2,
          fontStyle: "italic",
          display: "-webkit-box",
          WebkitBoxOrient: "vertical",
          WebkitLineClamp: 2,
          overflowWrap: "anywhere"
        }}
      >
        {b.reason ? `“${b.reason}”` : "Wanted for questioning."}
      </div>

      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: "82.2%",
          fontFamily: "Georgia, 'Times New Roman', serif",
          fontSize: b.amount >= 100_000_000 ? "8cqw" : "11cqw",
          fontWeight: 900,
          lineHeight: 1.1
        }}
      >
        {gbp(b.amount)}
      </div>
      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: "92.4%",
          fontFamily: "Georgia, 'Times New Roman', serif",
          fontSize: "4cqw",
          fontWeight: 700,
          letterSpacing: "0.4em",
          textIndent: "0.4em"
        }}
      >
        REWARD
      </div>

      {on && (
        <span
          aria-hidden="true"
          style={{
            position: "absolute",
            top: "3.5%",
            right: "6%",
            width: "9cqw",
            height: "9cqw",
            borderRadius: "50%",
            background: "#8c2f27",
            color: "#f7efdb",
            fontSize: "6cqw",
            lineHeight: "9cqw"
          }}
        >
          ✓
        </span>
      )}
    </div>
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
  // Use the printed poster picture once it has loaded; until then (or without it) the drawn poster shows.
  const [art, setArt] = useState(false);
  useEffect(() => {
    const img = new Image();
    img.onload = () => setArt(true);
    img.src = "/images/hitlist/poster.webp";
  }, []);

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
      <style>{`.hl-poster { container-type: inline-size; }`}</style>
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
            {data.bounties.map((b) =>
              art ? (
                <PosterArt key={b.id} b={b} on={pick === b.id} onPick={() => setPick(pick === b.id ? "" : b.id)} />
              ) : (
                <PosterPlain key={b.id} b={b} on={pick === b.id} onPick={() => setPick(pick === b.id ? "" : b.id)} />
              )
            )}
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
          <span style={{ fontSize: 10, color: "#b7ad93", flex: 1, minWidth: 0 }}>
            {picked ? `Pay to remove the bounty on ${picked.targetName}.` : "Tap a poster to pick it, then pay it off."}
            {picked && (
              <span style={{ display: "block", marginTop: 2, fontSize: 10, fontStyle: "italic", color: "#8f8770", overflowWrap: "anywhere" }}>
                Offered by {picked.paidBy}, {when(picked.createdAt)}.{picked.reason ? ` “${picked.reason}”` : ""}
              </span>
            )}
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
