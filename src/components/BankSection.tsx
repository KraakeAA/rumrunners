"use client";

import { useCallback, useEffect, useState, type CSSProperties } from "react";

type Row = { id: string; at: string; who: string; player: boolean; amount: number; reference: string };
type History = {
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
const panel: CSSProperties = { border: "1px solid #6b5d3a", background: "#1f2a25" };
const field: CSSProperties = {
  height: 30,
  width: "100%",
  boxSizing: "border-box",
  padding: "0 8px",
  border: "1px solid #a08340",
  background: "#ffffff",
  color: "#111111",
  fontSize: 16,
  minWidth: 0
};
const label: CSSProperties = { fontSize: 11, color: "#b7ad93", marginBottom: 2 };
const pill: CSSProperties = {
  border: "2px solid #0f56d9",
  background: "#2b7fff",
  color: "#fff",
  borderRadius: 999,
  padding: "5px 26px",
  fontSize: 13,
  fontFamily: "inherit",
  lineHeight: 1.2,
  cursor: "pointer"
};
const chip: CSSProperties = {
  border: "1px solid #6b5d3a",
  background: "#17201c",
  color: "#d4cab2",
  borderRadius: 999,
  padding: "2px 10px",
  fontSize: 11,
  fontFamily: "inherit",
  lineHeight: 1.3,
  cursor: "pointer"
};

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

  // Sent and received together, newest first, money out in red and money in in green.
  const ledger = [
    ...(hist?.sent ?? []).map((r) => ({ ...r, dir: "out" as const })),
    ...(hist?.received ?? []).map((r) => ({ ...r, dir: "in" as const }))
  ]
    .filter((r) => filter === "all" || r.dir === filter)
    .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
    .slice(0, showAll ? undefined : 10);

  const tabStyle = (on: boolean): CSSProperties => ({
    flex: 1,
    padding: "5px 0",
    fontSize: 12,
    fontFamily: "Georgia, serif",
    cursor: "pointer",
    border: 0,
    borderRight: "1px solid #6b5d3a",
    color: on ? "#f7efdb" : "#b7ad93",
    background: on ? "linear-gradient(180deg, #8a7038, #4d3d1c)" : "#17201c"
  });
  const bigFigure: CSSProperties = { fontFamily: "Georgia, serif", fontSize: 15, color: "#ffe08a", overflowWrap: "anywhere" };

  return (
    <div style={{ width: "100%", maxWidth: 560, margin: "0 auto", minWidth: 0 }}>
      {/* ---------- THE PASSBOOK ---------- */}
      <div style={bar}>Local Bank</div>
      <div style={{ ...panel, borderTop: 0 }}>
        <div style={{ padding: "8px 8px 4px", textAlign: "center" }}>
          <div style={{ fontSize: 10, color: "#b7ad93", letterSpacing: 1, textTransform: "uppercase" }}>Total</div>
          <div style={{ fontFamily: "Georgia, serif", fontSize: 24, color: "#ffe08a", textShadow: "0 1px 2px #000", overflowWrap: "anywhere" }}>
            {gbp(money + bank)}
          </div>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", borderTop: "1px solid #3d4a41" }}>
          <div style={{ padding: "6px 8px", textAlign: "center", background: "#17201c", borderRight: "1px solid #3d4a41" }}>
            <div style={label}>On hand</div>
            <strong style={bigFigure}>{gbp(money)}</strong>
          </div>
          <div style={{ padding: "6px 8px", textAlign: "center", background: "#17201c" }}>
            <div style={label}>In bank</div>
            <strong style={bigFigure}>{gbp(bank)}</strong>
          </div>
        </div>
        <div style={{ padding: "6px 8px 8px", borderTop: "1px solid #3d4a41" }}>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: "#d4cab2", marginBottom: 3 }}>
            <span>Interest {interest}% a day</span>
            <span>Transfer fee {fee}%</span>
          </div>
          <div style={{ height: 8, background: "#0e1411", border: "1px solid #6b5d3a", borderRadius: 4, overflow: "hidden" }}>
            <div style={{ width: `${progress}%`, height: "100%", background: "linear-gradient(180deg, #c9a43a, #7a6016)", transition: "width 1s linear" }} />
          </div>
          <div style={{ marginTop: 3, textAlign: "center", fontSize: 11, color: "#b7ad93" }}>
            {nextAt !== null
              ? `Next interest ${gbp(hist?.nextInterest ?? 0)} in ${left(remaining)}`
              : `Put money in the bank and it earns ${interest}% every 24 hours`}
          </div>
          {nextAt !== null && (
            <div style={{ textAlign: "center", fontSize: 10, color: "#8f866f" }}>
              Any deposit, withdrawal or transfer restarts the 24 hours.
            </div>
          )}
        </div>
      </div>

      {error && <p className="notice" role="alert" style={{ color: "#f09a8c" }}>{error}</p>}
      {message && <p className="notice" style={{ color: "#9be39f" }}>{message}</p>}

      {/* ---------- ONE FORM FOR DEPOSIT, WITHDRAW AND TRANSFER ---------- */}
      <div style={{ marginTop: 8 }}>
        <div style={{ display: "flex", border: "1px solid #6b5d3a", borderBottom: 0, overflow: "hidden" }}>
          <button type="button" style={tabStyle(mode === "deposit")} onClick={() => setMode("deposit")}>Deposit</button>
          <button type="button" style={tabStyle(mode === "withdraw")} onClick={() => setMode("withdraw")}>Withdraw</button>
          <button type="button" style={{ ...tabStyle(mode === "transfer"), borderRight: 0 }} onClick={() => setMode("transfer")}>Transfer</button>
        </div>
        <div style={{ ...panel, padding: "8px", display: "grid", gap: 6 }}>
          {isTransfer && (
            <div>
              <div style={label}>Send to</div>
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
            <div style={label}>Amount (£)</div>
            <div style={{ display: "flex", gap: 6 }}>
              <input
                style={field}
                aria-label={isTransfer ? "Transfer amount" : "Amount"}
                inputMode="numeric"
                value={amt}
                onChange={(e) => setAmt(e.target.value.replace(/[^0-9]/g, ""))}
              />
              <button type="button" style={chip} onClick={() => setAmt(usable > 0 ? String(usable) : "")}>All</button>
              <button type="button" style={chip} onClick={() => setAmt(usable > 1 ? String(Math.floor(usable / 2)) : "")}>Half</button>
            </div>
          </div>
          {isTransfer && (
            <div>
              <div style={label}>Reference (optional)</div>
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
              They will receive {gbp(receives)} after the {fee}% fee. Paid from your cash on hand.
            </div>
          )}
          <div style={{ display: "grid", justifyItems: "center", marginTop: 2 }}>
            <button
              type="button"
              style={{ ...pill, opacity: canGo ? 1 : 0.55 }}
              disabled={!canGo}
              onClick={() => (isTransfer ? send() : deposit(mode as "deposit" | "withdraw"))}
            >
              {mode === "deposit" ? "Deposit" : mode === "withdraw" ? "Withdraw" : "Send!"}
            </button>
          </div>
        </div>
      </div>

      {/* ---------- THE LEDGER ---------- */}
      <div style={{ marginTop: 8 }}>
        <div style={bar}>Ledger</div>
        <div style={{ ...panel, borderTop: 0, padding: "5px 8px", display: "flex", alignItems: "center", gap: 6 }}>
          <button type="button" style={{ ...chip, ...(filter === "all" ? { background: "#4d3d1c", color: "#f7efdb" } : null) }} onClick={() => setFilter("all")}>All</button>
          <button type="button" style={{ ...chip, ...(filter === "out" ? { background: "#4d3d1c", color: "#f7efdb" } : null) }} onClick={() => setFilter("out")}>Sent</button>
          <button type="button" style={{ ...chip, ...(filter === "in" ? { background: "#4d3d1c", color: "#f7efdb" } : null) }} onClick={() => setFilter("in")}>Received</button>
          <button
            type="button"
            onClick={() => setShowAll((v) => !v)}
            style={{ marginLeft: "auto", background: "none", border: 0, color: "#d9c9a0", textDecoration: "underline", fontSize: 11, cursor: "pointer", fontFamily: "inherit" }}
          >
            {showAll ? "Show 10" : "View all"}
          </button>
        </div>
        {ledger.length === 0 ? (
          <div style={{ ...panel, borderTop: 0, padding: "8px", textAlign: "center", fontSize: 12, color: "#c9bfa6" }}>Nothing yet.</div>
        ) : (
          ledger.map((r) => (
            <div key={`${r.dir}-${r.id}`} style={{ ...panel, borderTop: 0, background: "#26302b", padding: "4px 8px", fontSize: 12 }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                <span style={{ overflowWrap: "anywhere", color: "#f1e8d3" }}>
                  {r.player ? `${r.dir === "out" ? "To" : "From"} ` : ""}
                  <strong>{r.who}</strong>
                </span>
                <strong style={{ flexShrink: 0, color: r.dir === "out" ? "#e08f7f" : "#7fe08f" }}>
                  {r.dir === "out" ? "−" : "+"}{gbp(r.amount)}
                </strong>
              </div>
              <div style={{ fontSize: 10, color: "#b7ad93", overflowWrap: "anywhere" }}>
                {when(r.at)}
                {r.reference ? ` · ${r.reference}` : ""}
              </div>
            </div>
          ))
        )}
        <div style={{ ...panel, borderTop: 0, padding: "5px 8px", display: "flex", justifyContent: "space-between", fontSize: 11, color: "#d4cab2" }}>
          <span>Sent <strong style={{ color: "#e08f7f" }}>{gbp(hist?.totalSent ?? 0)}</strong></span>
          <span>Received <strong style={{ color: "#7fe08f" }}>{gbp(hist?.totalReceived ?? 0)}</strong></span>
        </div>
      </div>
    </div>
  );
}
