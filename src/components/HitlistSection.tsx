"use client";

import { useCallback, useEffect, useState, type CSSProperties } from "react";
import { GameImage } from "@/components/GameImage";
import { bountyFee, anonymousFee, ANON_FEE_PER_RANK } from "@/lib/bounty";

type Bounty = {
  id: string;
  targetId: string;
  targetName: string;
  amount: number;
  paidBy: string;
  createdAt: string;
  reason: string;
};
type Target = { targetId: string; targetName: string; total: number; bounties: Bounty[] };
type Data = {
  money: number;
  meId: string;
  minimum: number;
  reasonMax: number;
  targets: Target[];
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
const card: CSSProperties = {
  marginTop: 6,
  padding: 8,
  borderRadius: 10,
  border: "1px solid #3d4a41",
  background: "linear-gradient(180deg, #1d2823, #151d19)",
  boxShadow: "0 2px 6px rgba(0,0,0,0.45)",
  fontSize: 13
};
const goldBtn: CSSProperties = {
  height: 26,
  padding: "0 14px",
  borderRadius: 999,
  border: "1px solid #b0904a",
  background: "linear-gradient(180deg, #8a7038, #4d3d1c)",
  color: "#f7efdb",
  fontFamily: "Georgia, serif",
  fontSize: 12,
  cursor: "pointer",
  whiteSpace: "nowrap"
};
const greyBtn: CSSProperties = { ...goldBtn, border: "1px solid #3d4a41", background: "#1a221e", color: "#7d7663", cursor: "not-allowed" };
const label: CSSProperties = { fontSize: 9, letterSpacing: 1.2, textTransform: "uppercase", color: "#b8944a", display: "block", marginBottom: 3 };
const input: CSSProperties = {
  height: 32,
  width: "100%",
  boxSizing: "border-box",
  padding: "0 10px",
  border: "1px solid #3d4a41",
  borderRadius: 8,
  background: "#0e1411",
  color: "#f7efdb",
  fontSize: 16
};

function when(iso: string) {
  return new Date(iso).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit"
  });
}

export default function HitlistSection({ onCash }: { onCash?: (money: number) => void }) {
  const [data, setData] = useState<Data | null>(null);
  const [tab, setTab] = useState<"board" | "add">("board");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  // The bounty you have tapped Buy off on once. A second tap pays.
  const [sure, setSure] = useState("");
  const [target, setTarget] = useState("");
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [anonymous, setAnonymous] = useState(false);
  // The rank of the man you are putting up, found by name, so an anonymous bounty can be priced.
  const [targetRank, setTargetRank] = useState<number | null>(null);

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

  // The "are you sure" step goes away by itself.
  useEffect(() => {
    if (!sure) return;
    const t = window.setTimeout(() => setSure(""), 4000);
    return () => window.clearTimeout(t);
  }, [sure]);

  useEffect(() => {
    const name = target.trim();
    if (!anonymous || !name) {
      setTargetRank(null);
      return;
    }
    let live = true;
    const t = window.setTimeout(async () => {
      try {
        const res = await fetch(`/api/hitlist?target=${encodeURIComponent(name)}`, { cache: "no-store" });
        const d = await res.json().catch(() => ({}));
        if (live) setTargetRank(typeof d.rankLevel === "number" ? d.rankLevel : null);
      } catch {
        if (live) setTargetRank(null);
      }
    }, 400);
    return () => {
      live = false;
      window.clearTimeout(t);
    };
  }, [target, anonymous]);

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

  const reasonMax = data?.reasonMax ?? 150;
  const amountNum = Number(amount);
  const fee = amountNum > 0 ? bountyFee(amountNum) : 0;
  const anonFee = anonymous && targetRank ? anonymousFee(targetRank) : 0;
  const canAdd = !busy && Boolean(target.trim()) && Boolean(amount);
  const count = data ? data.targets.length : 0;

  return (
    <div style={{ width: "100%", maxWidth: 560, margin: "0 auto", minWidth: 0 }}>
      <div style={{ ...bar, borderRadius: "10px 10px 0 0", border: "1px solid #b0904a", borderBottom: "none" }}>Hitlist</div>
      <div style={{ borderRadius: "0 0 10px 10px", overflow: "hidden", border: "1px solid #3d4a41", borderTop: "none", boxShadow: "0 2px 6px rgba(0,0,0,0.45)" }}>
        <div style={{ margin: "0 -1px -1px" }}>
          <GameImage slot="banners/hitlist" width="calc(100% + 2px)" ratio={1150 / 300} bare />
        </div>
      </div>

      {error && (
        <p className="notice" role="alert" style={{ color: "#f09a8c" }}>
          {error}
        </p>
      )}
      {message && (
        <div role="status" style={{ ...card, padding: "6px 10px", fontSize: 11, lineHeight: 1.4, color: "#e8dfc6", borderLeft: "3px solid #b8944a" }}>
          {message}
        </div>
      )}

      <div style={{ display: "flex", gap: 4, marginTop: 8 }}>
        {(["board", "add"] as const).map((t) => {
          const on = tab === t;
          return (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              aria-pressed={on}
              style={{
                flex: 1,
                padding: "5px 2px",
                fontFamily: "Georgia, serif",
                fontSize: 12,
                cursor: "pointer",
                borderRadius: "8px 8px 0 0",
                border: `1px solid ${on ? "#e4c04d" : "#3d4a41"}`,
                borderBottom: on ? "1px solid #221c0e" : "1px solid #e4c04d",
                color: on ? "#f7efdb" : "#9a917b",
                background: on ? "linear-gradient(180deg, #3a3019, #221c0e)" : "#151d19"
              }}
            >
              {t === "board" ? `On the board${data ? ` (${count})` : ""}` : "Add target"}
            </button>
          );
        })}
      </div>
            <div style={{ borderTop: "1px solid #e4c04d", marginTop: -1 }}>
        {tab === "board" && (
          <>
            {!data && <div style={{ ...card, color: "#9a917b", textAlign: "center", fontSize: 12 }}>Loading…</div>}
            {data && count === 0 && (
              <div style={{ ...card, color: "#9a917b", textAlign: "center", fontSize: 12 }}>
                Nobody has a price on their head. Add a target to put the first one up.
              </div>
            )}
            {data?.targets.map((g) => (
              <div key={g.targetId} style={{ ...card, display: "flex", gap: 8 }}>
                {/* A grey print of a head and shoulders */}
                <div
                  style={{
                    width: 46,
                    height: 54,
                    flexShrink: 0,
                    borderRadius: 8,
                    overflow: "hidden",
                    border: "1px solid #3d4a41",
                    background: "linear-gradient(180deg, #4a4a40, #2a2a24)"
                  }}
                >
                  <svg viewBox="0 0 46 54" width="46" height="54" aria-hidden="true" style={{ display: "block" }}>
                    <ellipse cx="23" cy="21" rx="9" ry="11" fill="#17150f" />
                    <path d="M3 54 C5 38 14 34 23 34 C32 34 41 38 43 54 Z" fill="#17150f" />
                  </svg>
                </div>

                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
                    <strong style={{ fontFamily: "Georgia, serif", fontSize: 13, overflowWrap: "anywhere" }}>
                      <a
                        href={`/profile/${encodeURIComponent(g.targetName)}`}
                        style={{ color: "#f7efdb", textDecoration: "underline", textDecorationColor: "#b0904a", textUnderlineOffset: 3 }}
                      >
                        {g.targetName}
                      </a>
                    </strong>
                    <span style={{ fontFamily: "Georgia, serif", fontSize: 14, color: GOLD, whiteSpace: "nowrap" }}>{gbp(g.total)}</span>
                  </div>
                  {g.bounties.length > 1 && (
                    <div style={{ fontSize: 10, color: "#b8944a", marginTop: 1 }}>{g.bounties.length} bounties chained, total price on his head</div>
                  )}

                  {/* Every bounty on him, chained down a gold line, biggest first */}
                  <div style={{ marginTop: 4, marginLeft: 3, borderLeft: "2px solid #8a7038", paddingLeft: 8, display: "grid", gap: 6 }}>
                    {g.bounties.map((b) => {
                      const asking = sure === b.id;
                      return (
                        <div key={b.id} style={{ position: "relative" }}>
                          <span
                            aria-hidden="true"
                            style={{ position: "absolute", left: -13, top: 4, width: 8, height: 8, borderRadius: 999, background: "#b0904a", border: "1px solid #4d3d1c" }}
                          />
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
                            <span
                              style={{
                                fontSize: 11,
                                lineHeight: 1.35,
                                fontStyle: "italic",
                                color: b.reason ? "#b7ad93" : "#6f7a70",
                                overflowWrap: "anywhere",
                                minWidth: 0
                              }}
                            >
                              {b.reason ? `“${b.reason}”` : "No message"}
                            </span>
                            {g.bounties.length > 1 && (
                              <span style={{ fontFamily: "Georgia, serif", fontSize: 12, color: GOLD, whiteSpace: "nowrap" }}>{gbp(b.amount)}</span>
                            )}
                          </div>
                          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginTop: 3 }}>
                            <span style={{ fontSize: 9, color: "#7d7663", minWidth: 0 }}>
                              From {b.paidBy} · {when(b.createdAt)}
                            </span>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => {
                                if (!asking) {
                                  setSure(b.id);
                                  return;
                                }
                                setSure("");
                                act({ action: "buyoff", id: b.id });
                              }}
                              style={{ ...(busy ? greyBtn : goldBtn), height: 22, fontSize: 11, color: asking ? "#ffe08a" : undefined }}
                            >
                              {asking ? `Pay ${gbp(b.amount)}` : "Buy off"}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            ))}
            <div style={{ marginTop: 6, fontSize: 10, color: "#7d7663", textAlign: "center" }}>
              Anyone can pay a bounty off. Whoever kills the target collects every bounty on him.
            </div>
          </>
        )}
                      {tab === "add" && (
          <div style={card}>
            <div style={{ fontSize: 11, lineHeight: 1.4, color: "#b7ad93", marginBottom: 8 }}>
              Fee 5% of the amount{data ? `, minimum bounty ${gbp(data.minimum)}` : ""}. Whoever kills the target collects
              every bounty on him.
            </div>

            <div style={{ display: "flex", gap: 8 }}>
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

            <div style={{ marginTop: 8 }}>
              <span style={label}>Reason ({reasonMax - reason.length} left)</span>
              <textarea
                aria-label="Reason"
                maxLength={reasonMax}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                style={{ ...input, height: 56, padding: "6px 10px", resize: "none" }}
              />
            </div>

            {anonymous && (
              <div style={{ marginTop: 8, fontSize: 10, lineHeight: 1.4, color: "#b8944a" }}>
                Staying anonymous costs {gbp(ANON_FEE_PER_RANK)} for every rank of the target
                {targetRank ? `. He is rank ${targetRank}, so ${gbp(anonFee)} extra.` : "."}
              </div>
            )}
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 8 }}>
              <button
                type="button"
                aria-pressed={anonymous}
                onClick={() => setAnonymous((v) => !v)}
                style={{
                  ...goldBtn,
                  height: 24,
                  padding: "0 12px",
                  fontSize: 11,
                  border: anonymous ? "1px solid #e4c04d" : "1px solid #3d4a41",
                  background: anonymous ? "linear-gradient(180deg, #8a7038, #4d3d1c)" : "#1a221e",
                  color: anonymous ? "#f7efdb" : "#9a917b"
                }}
              >
                {anonymous ? "✓ Anonymous" : "Anonymous"}
              </button>
              <span style={{ flex: 1, textAlign: "right", fontSize: 11, color: fee > 0 ? GOLD : "#7d7663" }}>
                {fee > 0 ? `You pay ${gbp(amountNum + fee + anonFee)}` : ""}
              </span>
              <button
                type="button"
                disabled={!canAdd}
                onClick={() =>
                  act({ action: "add", target: target.trim(), amount: Number(amount), reason, anonymous }, () => {
                    setTarget("");
                    setAmount("");
                    setReason("");
                    setTab("board");
                  })
                }
                style={canAdd ? goldBtn : greyBtn}
              >
                Add target
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
