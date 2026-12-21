"use client";

import { useCallback, useEffect, useState, type CSSProperties } from "react";
import { GameImage } from "@/components/GameImage";
import { bountyFee, anonymousFee, ANON_FEE_PER_RANK, wantedLevel, ENEMY_ONE_MIN } from "@/lib/bounty";
import { commas } from "@/lib/commas";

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
// The same picture of the man that the top of the screen uses for the face.
const FACE_SRC = "/images/characters/unarmed-plain.webp";

// The frame and the strip get angrier as the price on his head climbs.
const FRAMES = [
  { border: "#6b5a36", paper: "#e9dcb9", strip: "#2a2214", text: "#f0c14b" },
  { border: "#8a7038", paper: "#e9dcb9", strip: "#3a2d12", text: "#f0c14b" },
  { border: "#b0742e", paper: "#e6d2a4", strip: "#4a2a0e", text: "#ffd27a" },
  { border: "#b0472e", paper: "#e2c79a", strip: "#5a1c12", text: "#ffd9a0" },
  { border: "#a8261f", paper: "#dfc193", strip: "#6a1410", text: "#ffe2b0" },
  { border: "#d12a22", paper: "#d9b985", strip: "#8a0f14", text: "#fff0c8" }
];

// What the little strip under each photo says. Short, and split over two lines where it has to be, so it always fits.
const STRIP_TEXT = ["WANTED", "DANGEROUS", "NOTORIOUS", "MOST\nWANTED", "PUBLIC\nENEMY", "ENEMY\nNo. 1"];

// The rules shown when you tap the i in the header.
const INFO = [
  "The Hitlist is where you put a price on a player's head. Pick a name, set an amount and add a reason if you like.",
  "Putting someone up costs a 5% fee on top of the bounty, and that fee is gone for good. The target gets a letter to say he has been added.",
  "Whoever kills the target collects every bounty on him. If several people put him up, the bounties chain together and are all paid at once.",
  "The board is ordered by the total on each head, biggest first.",
  "You can stay anonymous, but it costs £15,000 for every rank of the target on top of the bounty.",
  "Anyone can buy a bounty off by paying its full amount. Tap Buy off, then tap again to confirm.",
  "The more that is on a man, the worse his picture gets: Wanted, Dangerous (£1m), Notorious (£10m), Most Wanted (£30m) and Public Enemy (£100m). Whoever has the most above £100m is Public Enemy No. 1, and there can only be one."
];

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

// His wanted picture for how much is on his head. If the file is missing, the character's own face is used instead.
function WantedPhoto({ level }: { level: number }) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <div
        style={{
          position: "absolute",
          inset: 0,
          backgroundImage: `url(${FACE_SRC})`,
          backgroundRepeat: "no-repeat",
          backgroundSize: "740% auto",
          backgroundPosition: "50% 7.6%",
          filter: "sepia(0.85) contrast(1.05) brightness(1.05)"
        }}
      />
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`/images/hitlist/wanted-${level}.webp`}
      alt=""
      draggable={false}
      onError={() => setFailed(true)}
      style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", display: "block" }}
    />
  );
}

export default function HitlistSection({ onCash }: { onCash?: (money: number) => void }) {
  const [data, setData] = useState<Data | null>(null);
  const [tab, setTab] = useState<"board" | "add">("board");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  // The little i in the header opens the rules.
  const [info, setInfo] = useState(false);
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
  // Only one man can be Public Enemy No. 1: the top of the board, once he has enough on his head. He gets a notice of his own.
  const enemyOne = data && data.targets[0] && data.targets[0].total >= ENEMY_ONE_MIN ? data.targets[0] : null;
    const renderTarget = (g: Target, gi: number) => (
              <div key={g.targetId} style={{ ...card, display: "flex", gap: 8 }}>
                {/* The man's own face, printed as an old sepia mugshot with a WANTED strip and a pin */}
                <div
                  style={{
                    position: "relative",
                    width: 58,
                    height: 80,
                    flexShrink: 0,
                    marginTop: 2,
                    transform: "rotate(-2deg)",
                    boxSizing: "border-box",
                    padding: 3,
                    background: FRAMES[wantedLevel(g.total, gi === 0).level - 1].paper,
                    border: `2px solid ${FRAMES[wantedLevel(g.total, gi === 0).level - 1].border}`,
                    borderRadius: 8,
                    boxShadow: wantedLevel(g.total, gi === 0).level >= 5 ? "0 0 8px rgba(209,42,34,0.55), 0 2px 4px rgba(0,0,0,0.6)" : "0 2px 4px rgba(0,0,0,0.6)"
                  }}
                >
                  <div
                    style={{
                      position: "relative",
                      width: 48,
                      height: 48,
                      margin: "0 auto",
                      overflow: "hidden",
                      background: "linear-gradient(180deg, #8c7a56, #5e5036)"
                    }}
                  >
                    <WantedPhoto key={wantedLevel(g.total, gi === 0).level} level={wantedLevel(g.total, gi === 0).level} />
                    <div style={{ position: "absolute", inset: 0, background: "radial-gradient(ellipse at 50% 40%, rgba(0,0,0,0) 50%, rgba(0,0,0,0.55) 100%)" }} />
                  </div>
                  <div
                    style={{
                      position: "absolute",
                      left: 3,
                      right: 3,
                      bottom: 3,
                      height: 21,
                      display: "grid",
                      placeItems: "center",
                      textAlign: "center",
                      background: FRAMES[wantedLevel(g.total, gi === 0).level - 1].strip,
                      color: FRAMES[wantedLevel(g.total, gi === 0).level - 1].text,
                      fontFamily: "Georgia, serif",
                      fontSize: 6.4,
                      lineHeight: 1.1,
                      fontWeight: 700,
                      letterSpacing: 0.2,
                      whiteSpace: "pre-line",
                      overflow: "hidden"
                    }}
                  >
                    {STRIP_TEXT[wantedLevel(g.total, gi === 0).level - 1]}
                  </div>
                  <span
                    aria-hidden="true"
                    style={{ position: "absolute", top: -2, left: "50%", marginLeft: -3, width: 6, height: 6, borderRadius: 999, background: "#a4332c", border: "1px solid #4a1512" }}
                  />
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
                  <div style={{ fontSize: 10, color: "#b8944a", marginTop: 1, letterSpacing: 0.6, textTransform: "uppercase" }}>
                    {wantedLevel(g.total, gi === 0).name}
                    {g.bounties.length > 1 ? ` · ${g.bounties.length} bounties chained` : ""}
                  </div>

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
                              style={{ ...(busy ? greyBtn : goldBtn), height: 22, fontSize: 11, ...(asking && !busy ? { color: "#ffe08a" } : {}) }}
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
  );

  return (
    <div style={{ width: "100%", maxWidth: 560, margin: "0 auto", minWidth: 0 }}>
      <div style={{ ...bar, position: "relative", borderRadius: "10px 10px 0 0", border: "1px solid #b0904a", borderBottom: "none" }}>
        Hitlist
        <button
          type="button"
          aria-label="How the Hitlist works"
          onClick={() => setInfo(true)}
          style={{
            position: "absolute",
            right: 4,
            top: "50%",
            transform: "translateY(-50%)",
            width: 24,
            height: 24,
            padding: 0,
            border: 0,
            background: "transparent",
            color: "#f7efdb",
            fontSize: 16,
            lineHeight: "24px",
            cursor: "pointer",
            textShadow: "0 1px 2px #000"
          }}
        >
          ⓘ
        </button>
      </div>
      {info && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Hitlist rules"
          onClick={() => setInfo(false)}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 1000,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 14,
            background: "rgba(0,0,0,0.78)",
            textAlign: "left"
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: 420,
              maxHeight: "86vh",
              overflowY: "auto",
              boxSizing: "border-box",
              padding: "16px 16px 14px",
              background: "#1c1816",
              border: "2px solid #c69a48",
              borderRadius: 8,
              color: "#f1e8d3"
            }}
          >
            <h3 style={{ margin: "0 0 10px", fontFamily: "Georgia, serif", fontSize: 20, color: "#ffffff" }}>Hitlist</h3>
            {INFO.map((t, i) => (
              <p key={i} style={{ margin: "0 0 9px", fontSize: 13, lineHeight: 1.5, color: "#d4cab2" }}>
                {t}
              </p>
            ))}
            <div style={{ textAlign: "right", marginTop: 12 }}>
              <button
                type="button"
                onClick={() => setInfo(false)}
                style={{
                  minWidth: 88,
                  padding: "6px 16px",
                  border: "1px solid #c69a48",
                  borderRadius: 999,
                  background: "#f1e8d3",
                  color: "#1c1816",
                  fontSize: 14,
                  cursor: "pointer"
                }}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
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
            {enemyOne && (
              <div
                style={{
                  marginTop: 6,
                  padding: "6px 6px 6px",
                  borderRadius: 12,
                  border: "1px solid #a8261f",
                  background: "linear-gradient(180deg, #2a1311, #170d0c)",
                  boxShadow: "0 0 10px rgba(209,42,34,0.35), 0 2px 6px rgba(0,0,0,0.45)"
                }}
              >
                <div style={{ textAlign: "center", fontFamily: "Georgia, serif", fontSize: 13, letterSpacing: 2, color: "#ffe2b0", textTransform: "uppercase", textShadow: "0 1px 2px #000" }}>
                  ★ Public Enemy No. 1 ★
                </div>
                <div style={{ textAlign: "center", fontSize: 9, color: "#c58a7a", marginBottom: 2 }}>The most wanted man in the city</div>
                {renderTarget(enemyOne, 0)}
              </div>
            )}
            {data?.targets.map((g, gi) => (gi === 0 && enemyOne ? null : renderTarget(g, gi)))}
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
                  value={commas(amount)}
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
