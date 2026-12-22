"use client";

import { useCallback, useEffect, useState, type CSSProperties } from "react";
import { GameImage } from "@/components/GameImage";
import { commas } from "@/lib/commas";
import { MEMBER_TIERS } from "@/lib/bank-member";

type Row = { id: string; at: string; who: string; player: boolean; amount: number; reference: string };
type History = {
  member?: { tier: number; level: number; covers: number; activeAt: string | null; warnUntil: string | null };
  money: number;
  bank: number;
  interestPercent: number;
  nextInterestAt: string | null;
  nextInterest: number;
  feePercent: number;
  sent: Row[];
  received: Row[];
  totalSent: number;
  totalReceived: number;
};

type Mode = "deposit" | "withdraw" | "transfer";
type Filter = "all" | "out" | "in";

const gbp = (n: number) => `£${n.toLocaleString("en-GB")}`;
const DAY_MS = 24 * 60 * 60 * 1000;
const GREEN = "#7fe08f";
// Softer tones for the ledger, so only the sign and the arrow carry the colour.
const SOFT_GREEN = "#8fbf98";
const SOFT_RED = "#c4857d";

// The same look as the Bullet Factory and Railway pages: rounded cards on a dark gradient.
const card: CSSProperties = {
  marginTop: 6,
  padding: 8,
  borderRadius: 10,
  border: "1px solid #3d4a41",
  background: "linear-gradient(180deg, #1d2823, #151d19)",
  boxShadow: "0 2px 6px rgba(0,0,0,0.45)",
  fontSize: 12,
  color: "#f1e8d3"
};
const tag: CSSProperties = { fontSize: 9, letterSpacing: 1.2, textTransform: "uppercase", color: "#b8944a" };
const field: CSSProperties = {
  height: 30,
  width: "100%",
  boxSizing: "border-box",
  padding: "0 10px",
  borderRadius: 8,
  border: "1px solid #a08340",
  background: "#0e1411",
  color: "#f7efdb",
  fontSize: 16,
  minWidth: 0
};
const pill: CSSProperties = {
  height: 28,
  padding: "0 26px",
  borderRadius: 999,
  border: "1px solid #b0904a",
  background: "linear-gradient(180deg, #8a7038, #4d3d1c)",
  color: "#f7efdb",
  fontFamily: "Georgia, serif",
  fontSize: 13,
  cursor: "pointer"
};
const chip: CSSProperties = {
  height: 30,
  padding: "0 12px",
  borderRadius: 8,
  border: "1px solid #3d4a41",
  background: "#1a221e",
  color: "#d9c9a0",
  fontFamily: "Georgia, serif",
  fontSize: 12,
  cursor: "pointer",
  flexShrink: 0
};

// £51.8m, £100m, £1.2bn
function short(n: number) {
  if (n >= 1_000_000_000) return `£${+(n / 1_000_000_000).toFixed(1)}bn`;
  if (n >= 1_000_000) return `£${+(n / 1_000_000).toFixed(1)}m`;
  return `£${n.toLocaleString("en-GB")}`;
}

// The colour of each tier's badge: Bronze, Silver, Gold, Platinum, Diamond.
const TIER_COLOUR = ["#c98a55", "#c4c9ce", "#e4c04d", "#9fd0ee", "#cfeaff"];

// Card look for each tier: border, gradient top, gradient bottom, glow.
const TIER_CARD = [
  ["#d9a77a", "#4a2e18", "#22150b", "rgba(217,167,122,0.22)"],
  ["#dfe2e5", "#4a5057", "#202326", "rgba(223,226,229,0.2)"],
  ["#c9a54e", "#3a2f14", "#231c0b", "rgba(228,192,77,0.22)"],
  ["#b9c9de", "#3b4b66", "#161e2c", "rgba(185,201,222,0.28)"],
  ["#d6f0ff", "#1f6590", "#0a2235", "rgba(150,220,255,0.4)"]
];

function left(ms: number) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return `${h}h ${m}m ${s}s`;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function when(iso: string) {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()} · ${p(d.getHours())}:${p(d.getMinutes())}`;
}

export default function BankSection({
  money,
  bank,
  onMoney,
  onBank
}: {
  money: number;
  bank: number;
  onMoney: (n: number) => void;
  onBank: (n: number) => void;
}) {
  const [hist, setHist] = useState<History | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [mode, setMode] = useState<Mode>("deposit");
  const [filter, setFilter] = useState<Filter>("all");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [amountText, setAmountText] = useState("");
  const [to, setTo] = useState("");
  const [sendAmount, setSendAmount] = useState("");
  const [reference, setReference] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const [perksOpen, setPerksOpen] = useState(false);

  // /localbank?send=Name opens Transfer with that player filled in.
  useEffect(() => {
    const who = new URLSearchParams(window.location.search).get("send");
    if (who) {
      setMode("transfer");
      setTo(who.slice(0, 40));
    }
  }, []);

  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);

  const load = useCallback(async (all: boolean) => {
    try {
      const res = await fetch(`/api/bank/transfer${all ? "?all=1" : ""}`, { cache: "no-store" });
      const d = await res.json().catch(() => ({}));
      if (res.ok) {
        setHist(d);
        if (typeof d.bank === "number") onBank(d.bank);
      }
    } catch {
      // keep what we have
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    load(showAll);
  }, [load, showAll]);

  async function deposit(action: "deposit" | "withdraw") {
    const amount = Number(amountText);
    if (!Number.isSafeInteger(amount) || amount < 1) {
      setError("Enter a whole number amount.");
      return;
    }
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const res = await fetch("/api/game/bank", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, amount })
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(String(d.error ?? "Bank transaction failed."));
      } else {
        onMoney(d.money);
        onBank(d.bank);
        load(showAll);
        setAmountText("");
        setMessage(action === "deposit" ? `Deposited ${gbp(amount)}.` : `Withdrew ${gbp(amount)}.`);
      }
    } catch {
      setError("Unable to reach the bank.");
    }
    setBusy(false);
  }

  async function send() {
    const amount = Number(sendAmount);
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const res = await fetch("/api/bank/transfer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ to: to.trim(), amount, reference })
      });
      const d = await res.json().catch(() => ({}));
            if (!res.ok) {
        setError(String(d.error ?? "That could not be completed."));
      } else {
        onMoney(d.money);
        onBank(d.bank);
        setMessage(String(d.message ?? "Sent."));
        setTo("");
        setSendAmount("");
        setReference("");
        if (showAll) load(true);
        else setHist(d);
        load(showAll);
      }
    } catch {
      setError("Unable to reach the bank.");
    }
    setBusy(false);
  }

  const fee = hist?.feePercent ?? 10;
  const interest = hist?.interestPercent ?? 3;
  const sendNum = Number(sendAmount);
  const receives = Number.isSafeInteger(sendNum) && sendNum > 0 ? sendNum - Math.floor((sendNum * fee) / 100) : 0;

  const isTransfer = mode === "transfer";
  const amt = isTransfer ? sendAmount : amountText;
  const setAmt = isTransfer ? setSendAmount : setAmountText;
  // "All" and "Half" fill from what that action can use: cash for deposits and transfers, the bank for withdrawals.
  const usable = mode === "withdraw" ? bank : money;
  const canGo = !busy && amt !== "" && (!isTransfer || to.trim() !== "");

  // The next interest payment, as a bar that fills over the 24 hours.
  const nextAt = hist?.nextInterestAt ? new Date(hist.nextInterestAt).getTime() : null;
  const remaining = nextAt !== null ? Math.max(0, nextAt - now) : DAY_MS;
  const progress = nextAt !== null ? Math.min(100, Math.max(0, (1 - remaining / DAY_MS) * 100)) : 0;

  // Bank membership: the tier you are a member of, when its perks come on, and the countdowns.
  const tier = hist?.member?.tier ?? 0;
  const covers = Math.max(hist?.member?.covers ?? 0, 0);
  const warnAt = hist?.member?.warnUntil ? new Date(hist.member.warnUntil).getTime() : null;
  const onAt = hist?.member?.activeAt ? new Date(hist.member.activeAt).getTime() : null;
  const reach = Math.max(tier, covers);
  const nextTier = reach < MEMBER_TIERS.length ? MEMBER_TIERS[reach] : null;
  const tierColour = tier > 0 ? TIER_COLOUR[tier - 1] : "#8a7a5a";
  let memberSub = `Keep ${short(MEMBER_TIERS[0].min)} in the bank to become a Bronze member.`;
  let memberSubColour = "#b7ad93";
  if (tier > 0 && warnAt !== null) {
    memberSub = `Perks off. Put the money back in ${left(Math.max(0, warnAt - now))} to keep ${MEMBER_TIERS[tier - 1].name}.`;
    memberSubColour = "#f09a8c";
  } else if (tier > 0 && onAt !== null && onAt > now) {
    memberSub = `${MEMBER_TIERS[tier - 1].name} perks switch on in ${left(onAt - now)}.`;
    memberSubColour = "#ddc18d";
  } else if (tier > 0) {
    memberSub = "Your perks are active.";
    memberSubColour = GREEN;
  }
  const memberPct = nextTier ? Math.min(100, Math.max(0, (bank / nextTier.min) * 100)) : 100;

  // Sent and received together, newest first.
  const ledger = [
    ...(hist?.sent ?? []).map((r) => ({ ...r, dir: "out" as const })),
    ...(hist?.received ?? []).map((r) => ({ ...r, dir: "in" as const }))
  ]
    .filter((r) => filter === "all" || r.dir === filter)
    .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
    .slice(0, showAll ? undefined : 10);

  const tabStyle = (on: boolean): CSSProperties => ({
    flex: 1,
    height: 28,
    borderRadius: 999,
    border: on ? "1px solid #e4c04d" : "1px solid #3d4a41",
    background: on ? "linear-gradient(180deg, #8a7038, #4d3d1c)" : "#1a221e",
    color: on ? "#f7efdb" : "#a89f86",
    fontFamily: "Georgia, serif",
    fontSize: 12,
    cursor: "pointer"
  });
  const bigFigure: CSSProperties = { fontFamily: "Georgia, serif", fontSize: 16, color: "#ffe08a", overflowWrap: "anywhere", lineHeight: 1.2 };
  const tile: CSSProperties = {
    flex: 1,
    minWidth: 0,
    padding: "6px 8px",
    borderRadius: 8,
    border: "1px solid #2f3b34",
    background: "#111915",
    textAlign: "center"
  };

  return (
    <div style={{ width: "100%", maxWidth: 560, margin: "0 auto", minWidth: 0, color: "#f1e8d3" }}>
      {/* ---------- HEADER AND PICTURE ---------- */}
      <div
        style={{
          padding: "3px 8px",
          textAlign: "center",
          fontFamily: "Georgia, serif",
          fontWeight: 400,
          fontSize: 13,
          textShadow: "0 1px 2px #000",
          color: "#f7efdb",
          background: "linear-gradient(180deg, #8a7038, #4d3d1c)",
          borderRadius: "10px 10px 0 0",
          border: "1px solid #b0904a",
          borderBottom: "none"
        }}
      >
        Local Bank
      </div>
      <div
        style={{
          borderRadius: "0 0 10px 10px",
          overflow: "hidden",
          border: "1px solid #3d4a41",
          borderTop: "none",
          boxShadow: "0 2px 6px rgba(0,0,0,0.45)"
        }}
      >
        <div style={{ margin: "0 -1px -1px" }}>
          <GameImage slot="banners/local-bank" width="calc(100% + 2px)" ratio={1150 / 300} bare />
        </div>
      </div>

      {/* ---------- BALANCE ---------- */}
      <div style={card}>
        <div style={{ textAlign: "center" }}>
          <div style={tag}>Total worth</div>
          <div style={{ fontFamily: "Georgia, serif", fontSize: 26, color: "#ffe08a", textShadow: "0 1px 2px #000", overflowWrap: "anywhere", lineHeight: 1.15 }}>
            {gbp(money + bank)}
          </div>
        </div>
        <div style={{ display: "flex", gap: 6, marginTop: 8 }}>
          <div style={tile}>
            <div style={tag}>💷 On hand</div>
            <div style={bigFigure}>{gbp(money)}</div>
          </div>
          <div style={tile}>
            <div style={tag}>🏦 In bank</div>
            <div style={bigFigure}>{gbp(bank)}</div>
          </div>
        </div>
      </div>

      {/* ---------- MEMBERSHIP ---------- */}
      <div
        style={{
          ...card,
          border: `1px solid ${tier > 0 ? TIER_CARD[tier - 1][0] : "#3d4a41"}`,
          background:
            tier > 0
              ? `linear-gradient(180deg, ${TIER_CARD[tier - 1][1]}, ${TIER_CARD[tier - 1][2]})`
              : "linear-gradient(180deg, #1d2823, #151d19)",
          boxShadow: tier > 0 ? `0 2px 8px rgba(0,0,0,0.5), 0 0 12px ${TIER_CARD[tier - 1][3]}` : card.boxShadow
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <span
            aria-hidden="true"
            style={{
              width: 30,
              height: 30,
              borderRadius: "50%",
              flexShrink: 0,
              display: "grid",
              placeItems: "center",
              fontFamily: "Georgia, serif",
              fontSize: 14,
              color: "#1a1408",
              background: tierColour,
              border: "2px solid rgba(255,255,255,0.35)"
            }}
          >
            {tier > 0 ? MEMBER_TIERS[tier - 1].name[0] : "·"}
          </span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontFamily: "Georgia, serif", fontSize: 15, letterSpacing: 1.5, textTransform: "uppercase", color: "#f3e6bd" }}>
              {tier > 0 ? `${MEMBER_TIERS[tier - 1].name} Member` : "Standard Account"}
            </div>
            <div style={{ fontSize: 11, lineHeight: 1.35, color: memberSubColour }}>{memberSub}</div>
          </div>
          <button
            type="button"
            onClick={() => setPerksOpen((v) => !v)}
            style={{ ...chip, height: 26, padding: "0 10px", fontSize: 11 }}
          >
            {perksOpen ? "Hide perks" : "Perks"}
          </button>
        </div>
        <div style={{ marginTop: 8 }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 10, color: "#a9a08a", marginBottom: 3 }}>
            <span>{nextTier ? `${short(Math.max(0, nextTier.min - bank))} more to ${nextTier.name}` : "Top tier"}</span>
            <span>{nextTier ? `${short(bank)} / ${short(nextTier.min)}` : short(bank)}</span>
          </div>
          <div style={{ height: 5, borderRadius: 3, background: "#0b100d", border: "1px solid #3d4a41", overflow: "hidden" }}>
            <div style={{ width: `${memberPct}%`, height: "100%", background: "linear-gradient(90deg, #8a7038, #e4c04d)" }} />
          </div>
        </div>
        {perksOpen && (
          <div style={{ marginTop: 8, display: "grid", gap: 6 }}>
            {MEMBER_TIERS.map((t, i) => (
              <div
                key={t.name}
                style={{
                  display: "flex",
                  gap: 8,
                  alignItems: "flex-start",
                  padding: "6px 8px",
                  borderRadius: 8,
                  border: tier === i + 1 ? "1px solid #e4c04d" : "1px solid #2f3b34",
                  background: tier === i + 1 ? "#2a2417" : "#111915"
                }}
              >
                <span
                  aria-hidden="true"
                  style={{ width: 18, height: 18, borderRadius: "50%", flexShrink: 0, marginTop: 1, background: TIER_COLOUR[i], border: "1px solid rgba(255,255,255,0.35)" }}
                                  />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontFamily: "Georgia, serif", fontSize: 12, letterSpacing: 1, textTransform: "uppercase", color: "#f3e6bd" }}>
                    {t.name}
                    {tier === i + 1 && <span style={{ marginLeft: 6, fontSize: 9, color: GREEN, letterSpacing: 1 }}>YOU</span>}
                  </div>
                  <div style={{ fontSize: 11, lineHeight: 1.35, color: "#b7ad93" }}>{t.perks}</div>
                </div>
                <div style={{ flexShrink: 0, fontSize: 11, fontWeight: 700, color: "#e4c482" }}>{short(t.min)}</div>
              </div>
            ))}
            <div style={{ fontSize: 10.5, lineHeight: 1.4, color: "#7d7663", textAlign: "center" }}>
              Tiers use the money in the bank, not cash. You become a member the moment you deposit, and the perks switch on 24 hours later. If the money drops below your tier, the perks stop straight away. You have 24 hours to put it back and they come straight back, or you fall to the tier your bank covers.
            </div>
          </div>
        )}
      </div>

      {/* ---------- INTEREST ---------- */}
      <div style={card}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={tag}>Interest · {interest}% a day</div>
            <div style={{ fontFamily: "Georgia, serif", fontSize: 15, color: "#f7efdb" }}>
              {nextAt !== null ? gbp(hist?.nextInterest ?? 0) : "Not earning yet"}
            </div>
          </div>
          <div style={{ textAlign: "right" }}>
            <div style={tag}>{nextAt !== null ? "Paid in" : "Transfer fee"}</div>
            <div style={{ fontSize: 14, color: nextAt !== null ? "#ddc18d" : "#f7efdb" }}>
              {nextAt !== null ? left(remaining) : `${fee}%`}
            </div>
          </div>
        </div>
        <div style={{ height: 5, marginTop: 8, borderRadius: 3, background: "#0b100d", border: "1px solid #3d4a41", overflow: "hidden" }}>
          <div
            style={{
              width: `${progress}%`,
              height: "100%",
              background: "linear-gradient(90deg, #8a7038, #e4c04d)",
              transition: "width 1s linear"
            }}
          />
        </div>
        <div style={{ marginTop: 6, fontSize: 11, lineHeight: 1.4, color: "#7d7663", textAlign: "center" }}>
          {nextAt !== null
            ? `Any deposit, withdrawal or transfer restarts the 24 hours. Transfer fee ${fee}%.`
            : `Put money in the bank and it earns ${interest}% every 24 hours. Transfer fee ${fee}%.`}
        </div>
      </div>

      {error && <p className="notice" role="alert" style={{ color: "#f09a8c" }}>{error}</p>}
      {message && <p className="notice" style={{ color: GREEN }}>{message}</p>}

      {/* ---------- ONE FORM FOR DEPOSIT, WITHDRAW AND TRANSFER ---------- */}
      <div style={{ display: "flex", gap: 6, marginTop: 8 }}>
        <button type="button" style={tabStyle(mode === "deposit")} onClick={() => setMode("deposit")}>Deposit</button>
        <button type="button" style={tabStyle(mode === "withdraw")} onClick={() => setMode("withdraw")}>Withdraw</button>
        <button type="button" style={tabStyle(mode === "transfer")} onClick={() => setMode("transfer")}>Transfer</button>
      </div>
      <div style={{ ...card, display: "grid", gap: 8 }}>
        {isTransfer && (
          <div>
            <div style={{ ...tag, marginBottom: 3 }}>Send to</div>
            <input
              style={field}
              aria-label="Send to"
              placeholder="Player name"
              autoCapitalize="none"
              autoCorrect="off"
              value={to}
              onChange={(e) => setTo(e.target.value)}
            />
          </div>
        )}
        <div>
          <div style={{ ...tag, marginBottom: 3 }}>
            Amount (£) · {mode === "withdraw" ? "from your bank" : "from your cash"}
          </div>
          <div style={{ display: "flex", gap: 6 }}>
            <input
              style={field}
              aria-label={isTransfer ? "Transfer amount" : "Amount"}
              inputMode="numeric"
              value={commas(amt)}
              onChange={(e) => setAmt(e.target.value.replace(/[^0-9]/g, ""))}
            />
            <button type="button" style={chip} onClick={() => setAmt(usable > 0 ? String(usable) : "")}>All</button>
            <button type="button" style={chip} onClick={() => setAmt(usable > 1 ? String(Math.floor(usable / 2)) : "")}>Half</button>
          </div>
        </div>
        {isTransfer && (
          <div>
            <div style={{ ...tag, marginBottom: 3 }}>Reference (optional)</div>
            <input
              style={field}
              aria-label="Reference"
              maxLength={60}
              value={reference}
              onChange={(e) => setReference(e.target.value)}
            />
          </div>
        )}
        {isTransfer && receives > 0 && (
          <div style={{ fontSize: 11, color: "#c9bfa6", textAlign: "center" }}>
            They will receive <strong style={{ color: "#f7efdb" }}>{gbp(receives)}</strong> after the {fee}% fee. Paid from your cash on hand.
          </div>
        )}
        <div style={{ display: "grid", justifyItems: "center" }}>
          <button
            type="button"
            style={{ ...pill, opacity: canGo ? 1 : 0.5, cursor: canGo ? "pointer" : "default" }}
            disabled={!canGo}
            onClick={() => (isTransfer ? send() : deposit(mode as "deposit" | "withdraw"))}
          >
            {mode === "deposit" ? "Deposit" : mode === "withdraw" ? "Withdraw" : "Send!"}
          </button>
        </div>
      </div>

      {/* ---------- LEDGER ---------- */}
      <div style={{ display: "flex", gap: 6, marginTop: 8, alignItems: "center" }}>
        <button type="button" style={tabStyle(filter === "all")} onClick={() => setFilter("all")}>All</button>
        <button type="button" style={tabStyle(filter === "out")} onClick={() => setFilter("out")}>Sent</button>
        <button type="button" style={tabStyle(filter === "in")} onClick={() => setFilter("in")}>Received</button>
      </div>
      <div style={{ ...card, padding: 0, overflow: "hidden" }}>
        {ledger.length === 0 ? (
          <div style={{ padding: 10, textAlign: "center", color: "#c9bfa6" }}>Nothing yet.</div>
        ) : (
          ledger.map((r, i) => (
            <div
              key={`${r.dir}-${r.id}`}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                padding: "6px 8px",
                borderTop: i === 0 ? 0 : "1px solid #26302b"
              }}
            >
              <span
                aria-hidden="true"
                style={{
                  width: 22,
                  height: 22,
                  borderRadius: "50%",
                  flexShrink: 0,
                  display: "grid",
                  placeItems: "center",
                  fontSize: 12,
                  fontWeight: 700,
                  color: r.dir === "out" ? SOFT_RED : SOFT_GREEN,
                  background: "#111915",
                  border: `1px solid ${r.dir === "out" ? "rgba(196,133,125,0.45)" : "rgba(143,191,152,0.45)"}`
                }}
              >
                {r.dir === "out" ? "↑" : "↓"}
              </span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ overflowWrap: "anywhere", color: "#f7efdb" }}>
                  {r.player ? <span style={{ color: "#9a917b" }}>{r.dir === "out" ? "To " : "From "}</span> : null}
                  <strong>{r.who}</strong>
                </div>
                <div style={{ fontSize: 10, color: "#9a917b", overflowWrap: "anywhere" }}>
                  {when(r.at)}
                  {r.reference ? ` · ${r.reference}` : ""}
                </div>
              </div>
              <span style={{ flexShrink: 0, fontFamily: "Georgia, serif", fontSize: 13, color: "#f1e8d3", letterSpacing: 0.2 }}>
                <span style={{ color: r.dir === "out" ? SOFT_RED : SOFT_GREEN, marginRight: 2 }}>{r.dir === "out" ? "−" : "+"}</span>
                {gbp(r.amount)}
              </span>
            </div>
          ))
        )}
        <div style={{ display: "flex", borderTop: "1px solid #3d4a41", background: "#111915" }}>
          <div style={{ flex: 1, padding: "6px 8px", textAlign: "center", borderRight: "1px solid #26302b" }}>
            <div style={tag}>Total sent</div>
            <strong style={{ fontFamily: "Georgia, serif", fontWeight: 400, fontSize: 13, color: "#f1e8d3" }}>{gbp(hist?.totalSent ?? 0)}</strong>
          </div>
          <div style={{ flex: 1, padding: "6px 8px", textAlign: "center" }}>
            <div style={tag}>Total received</div>
            <strong style={{ fontFamily: "Georgia, serif", fontWeight: 400, fontSize: 13, color: "#f1e8d3" }}>{gbp(hist?.totalReceived ?? 0)}</strong>
          </div>
        </div>
      </div>
      <div style={{ textAlign: "center", marginTop: 6 }}>
        <button
          type="button"
          onClick={() => setShowAll((v) => !v)}
          style={{ background: "none", border: 0, color: "#d9c9a0", textDecoration: "underline", fontSize: 11, cursor: "pointer", fontFamily: "inherit" }}
        >
          {showAll ? "Show latest 10" : "View all transfers"}
        </button>
      </div>
    </div>
  );
}
