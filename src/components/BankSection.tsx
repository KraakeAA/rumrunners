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

const gbp = (n: number) => `£${n.toLocaleString("en-GB")}`;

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
const cell: CSSProperties = { border: "1px solid #6b5d3a", background: "#1f2a25", padding: "6px 8px", fontSize: 12 };
const field: CSSProperties = {
  height: 30,
  width: "100%",
  boxSizing: "border-box",
  padding: "0 8px",
  border: "1px solid #a08340",
  background: "#0e1411",
  color: "#f7efdb",
  fontSize: 16,
  minWidth: 0
};
const label: CSSProperties = { fontSize: 11, color: "#b7ad93", marginBottom: 2 };
const pill: CSSProperties = {
  border: "2px solid #0f56d9",
  background: "#2b7fff",
  color: "#fff",
  borderRadius: 999,
  padding: "5px 18px",
  fontSize: 13,
  fontFamily: "inherit",
  lineHeight: 1.2,
  cursor: "pointer"
};
const pillGrey: CSSProperties = { ...pill, border: "2px solid #5b605d", background: "#7d8480" };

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
  const [tab, setTab] = useState<"sent" | "received">("sent");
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
  const sendNum = Number(sendAmount);
  const receives = Number.isSafeInteger(sendNum) && sendNum > 0 ? sendNum - Math.floor((sendNum * fee) / 100) : 0;

  const rows = tab === "sent" ? hist?.sent : hist?.received;
  const prefix = tab === "sent" ? "To" : "From";
  const totalLabel = tab === "sent" ? "Total sent" : "Total received";
  const total = tab === "sent" ? (hist?.totalSent ?? 0) : (hist?.totalReceived ?? 0);

  const tabStyle = (on: boolean): CSSProperties => ({
    flex: 1,
    padding: "5px 0",
    fontSize: 12,
    fontFamily: "Georgia, serif",
    cursor: "pointer",
    border: "1px solid #6b5d3a",
    color: on ? "#f7efdb" : "#b7ad93",
    background: on ? "linear-gradient(180deg, #8a7038, #4d3d1c)" : "#17201c"
  });

  return (
    <div style={{ width: "100%", maxWidth: 560, margin: "0 auto", minWidth: 0 }}>
      <div style={bar}>Local Bank</div>
      <div style={{ ...cell, borderTop: 0, display: "flex", justifyContent: "space-around", textAlign: "center", color: "#d4cab2" }}>
        <span>Interest <strong style={{ color: "#f7efdb" }}>{hist?.interestPercent ?? 3}% a day</strong></span>
        <span>Transfer fee <strong style={{ color: "#f7efdb" }}>{fee}%</strong></span>
      </div>

      {error && <p className="notice" role="alert" style={{ color: "#f09a8c" }}>{error}</p>}
      {message && <p className="notice" style={{ color: "#9be39f" }}>{message}</p>}

      <div style={{ marginTop: 8 }}>
        <div style={bar}>Bank Account</div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr" }}>
          <div style={{ ...cell, borderTop: 0, textAlign: "center" }}>
            <div style={label}>On hand</div>
            <strong style={{ fontFamily: "Georgia, serif", fontSize: 16, color: "#ffe08a", overflowWrap: "anywhere" }}>{gbp(money)}</strong>
          </div>
          <div style={{ ...cell, borderTop: 0, borderLeft: 0, textAlign: "center" }}>
            <div style={label}>In bank</div>
            <strong style={{ fontFamily: "Georgia, serif", fontSize: 16, color: "#ffe08a", overflowWrap: "anywhere" }}>{gbp(bank)}</strong>
          </div>
        </div>
        <div style={{ ...cell, borderTop: 0, fontSize: 11, textAlign: "center", color: "#b7ad93" }}>
          {hist?.nextInterestAt
            ? `Next interest: ${gbp(hist.nextInterest)} in ${left(new Date(hist.nextInterestAt).getTime() - now)}. Any deposit, withdrawal or transfer restarts the 24 hours.`
            : `Put money in the bank and it earns ${hist?.interestPercent ?? 3}% every 24 hours.`}
        </div>
        <div style={{ ...cell, borderTop: 0, display: "grid", gap: 6, justifyItems: "center" }}>
          <input
            style={field}
            aria-label="Amount"
            inputMode="numeric"
            placeholder="Amount (£)"
            value={amountText}
            onChange={(e) => setAmountText(e.target.value.replace(/[^0-9]/g, ""))}
          />
          <div style={{ display: "flex", gap: 8 }}>
            <button type="button" style={{ ...pill, opacity: busy ? 0.55 : 1 }} disabled={busy} onClick={() => deposit("deposit")}>
              Deposit
            </button>
            <button type="button" style={{ ...pillGrey, opacity: busy ? 0.55 : 1 }} disabled={busy} onClick={() => deposit("withdraw")}>
              Withdraw
            </button>
          </div>
        </div>
      </div>

      <div style={{ marginTop: 8 }}>
        <div style={bar}>Transfer money</div>
        <div style={{ ...cell, borderTop: 0, display: "grid", gap: 6 }}>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            <div style={{ minWidth: 0 }}>
              <div style={label}>Send to</div>
              <input
                style={field}
                aria-label="Send to"
                autoCapitalize="none"
                autoCorrect="off"
                value={to}
                onChange={(e) => setTo(e.target.value)}
              />
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={label}>Amount (£)</div>
              <input
                style={field}
                aria-label="Transfer amount"
                inputMode="numeric"
                value={sendAmount}
                onChange={(e) => setSendAmount(e.target.value.replace(/[^0-9]/g, ""))}
              />
            </div>
          </div>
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
          {receives > 0 && (
            <span style={{ fontSize: 11, color: "#c9bfa6", textAlign: "center" }}>
              They will receive {gbp(receives)} after the {fee}% fee. Paid from your cash on hand.
            </span>
          )}
          <div style={{ display: "grid", justifyItems: "center" }}>
            <button
              type="button"
              style={{ ...pill, padding: "5px 26px", opacity: busy || !to.trim() || !sendAmount ? 0.55 : 1 }}
              disabled={busy || !to.trim() || !sendAmount}
              onClick={send}
            >
              Send!
            </button>
          </div>
        </div>
      </div>

      <div style={{ marginTop: 8 }}>
        <div style={bar}>
          Transfers{" "}
          <button
            type="button"
            onClick={() => setShowAll((v) => !v)}
            style={{ background: "none", border: 0, color: "#f7efdb", textDecoration: "underline", fontSize: 12, cursor: "pointer", fontFamily: "inherit" }}
          >
            ({showAll ? "Show 10" : "View all"})
          </button>
        </div>
        <div style={{ display: "flex" }}>
          <button type="button" style={tabStyle(tab === "sent")} onClick={() => setTab("sent")}>
            Sent
          </button>
          <button type="button" style={tabStyle(tab === "received")} onClick={() => setTab("received")}>
            Received
          </button>
        </div>
        {!rows || rows.length === 0 ? (
          <div style={{ ...cell, borderTop: 0, color: "#c9bfa6", textAlign: "center" }}>Nothing yet.</div>
        ) : (
          rows.map((r) => (
            <div key={r.id} style={{ ...cell, borderTop: 0, background: "#26302b", padding: "4px 8px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                <span style={{ overflowWrap: "anywhere" }}>
                  {r.player ? `${prefix} ` : ""}
                  <strong>{r.who}</strong>
                </span>
                <strong style={{ flexShrink: 0 }}>{gbp(r.amount)}</strong>
              </div>
              <div style={{ fontSize: 10, color: "#b7ad93", overflowWrap: "anywhere" }}>
                {when(r.at)}
                {r.reference ? ` · ${r.reference}` : ""}
              </div>
            </div>
          ))
        )}
        <div style={{ ...cell, borderTop: 0, textAlign: "right" }}>
          <strong>{totalLabel}:</strong> {gbp(total)}
        </div>
      </div>
    </div>
  );
}
