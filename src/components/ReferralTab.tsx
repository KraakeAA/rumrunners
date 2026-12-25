"use client";

import { useEffect, useState, type CSSProperties } from "react";

const bar: CSSProperties = {
  padding: "4px 8px",
  textAlign: "center",
  fontFamily: "Arial, Helvetica, sans-serif",
  fontWeight: 400,
  fontSize: 15,
  color: "#ffffff",
  background: "linear-gradient(180deg, #8a7038, #4d3d1c)",
  border: "1px solid #b0904a",
  textShadow: "0 1px 2px #000"
};
const cell: CSSProperties = { background: "#1f2a25", border: "1px solid #6b5d3a", padding: 6 };

type Friend = {
  username: string;
  status: string;
  rank: string;
  verified: boolean;
  days: number;
  rankOk: boolean;
  ocs: number;
  ready: boolean;
};
type Data = {
  link: string;
  friends: Friend[];
  paidThisMonth: number;
  claimsOpen: boolean;
  waiting: number;
  claimable: { id: string; friend: string; at: string }[];
  rules: { gold: number; days: number; rank: string; ocs: number; cap: number };
};

const ok = (v: boolean) => <span style={{ color: v ? "#7fe08f" : "#f09a8c" }}>{v ? "✓" : "✗"}</span>;

export default function ReferralTab() {
  const [d, setD] = useState<Data | null>(null);
  const [copied, setCopied] = useState(false);

  function load() {
    fetch("/api/referral")
      .then((r) => r.json())
      .then((j) => {
        if (j && j.link) setD(j);
      })
      .catch(() => {});
  }
  useEffect(load, []);

  if (!d) return <div style={{ ...cell, textAlign: "center" }}>Loading…</div>;

  async function copy() {
    try {
      await navigator.clipboard.writeText(d!.link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* the link is shown below so it can be copied by hand */
    }
  }

  const r = d.rules;
  return (
    <>
      <div style={{ borderRadius: 9, overflow: "hidden" }}>
      <div style={bar}>Invite a friend</div>
      <div style={{ ...cell, display: "grid", gap: 6 }}>
        <div>
          Earn <b>{r.gold} gold</b> for every friend who joins with your link and sticks around.
        </div>
        <div style={{ wordBreak: "break-all", background: "#0e1411", border: "1px solid #a08340", padding: 6, fontSize: 12 }}>
          {d.link}
        </div>
        <button className="button" onClick={copy} style={{ padding: "4px 14px", fontSize: 13 }}>
          {copied ? "Copied" : "Copy link"}
        </button>
      </div>
      </div>

      <div style={{ marginTop: 8, borderRadius: 9, overflow: "hidden" }}>
      <div style={bar}>What your friend needs to do</div>
      <div style={{ ...cell, lineHeight: 1.5 }}>
        • Verify their email
        <br />• Play on {r.days} different days
        <br />• Reach the rank of {r.rank}
        <br />• Complete {r.ocs} organised crime
        <br />
        <span style={{ color: "#b9ad8c", fontSize: 12 }}>
          Rewards can be claimed once your friend has done everything, when claims open after a reset. Claiming needs exactly the same email you have now. Accounts made from the same connection don&apos;t count. Up to{" "}
          {r.cap} rewards a month ({d.paidThisMonth} paid this month).
        </span>
      </div>
      </div>

      {d.waiting > 0 && (
        <div style={{ ...cell, borderRadius: 9, marginTop: 8, textAlign: "center" }}>
          <b>{d.waiting} gold</b> ready to claim from referrals. Claim it from Reclaim in the Gold Market when claims open after a reset.
        </div>
      )}

      <div style={{ marginTop: 8, borderRadius: 9, overflow: "hidden" }}>
      <div style={bar}>Your friends</div>
      {d.friends.length === 0 && <div style={{ ...cell, textAlign: "center" }}>No one has joined with your link yet.</div>}
      {d.friends.map((f) => (
        <div key={f.username} style={cell}>
          <div style={{ display: "flex", justifyContent: "space-between" }}>
            <b>{f.username}</b>
            <span style={{ color: f.status === "paid" || f.status === "earned" ? "#7fe08f" : f.status === "pending" ? "#f7efdb" : "#f09a8c" }}>
              {f.status === "paid"
                ? "Claimed"
                : f.status === "earned"
                  ? "Earned"
                : f.status === "pending"
                  ? f.ready
                    ? "Ready to claim"
                    : "In progress"
                  : f.status === "rejected"
                    ? "Not approved"
                    : "Not eligible"}
            </span>
          </div>
          {(f.status === "pending" || f.status === "earned" || f.status === "paid") && (
            <div style={{ fontSize: 12, marginTop: 4 }}>
              {ok(f.verified)} Email · {ok(f.days >= r.days)} {Math.min(f.days, r.days)}/{r.days} days · {ok(f.rankOk)} {f.rank} ·{" "}
              {ok(f.ocs >= r.ocs)} Organised crime
            </div>
          )}
        </div>
      ))}
      </div>
    </>
  );
}

// Shown on the Reclaim page of the Gold Market: one row per friend who has done everything.
export function ReferralClaim({ onGold }: { onGold?: () => void }) {
  const [d, setD] = useState<Data | null>(null);
  const [note, setNote] = useState("");
  const [bad, setBad] = useState(false);
  const [busy, setBusy] = useState(false);

  function load() {
    fetch("/api/referral")
      .then((r) => r.json())
      .then((j) => {
        if (j && j.link) setD(j);
      })
      .catch(() => {});
  }
  useEffect(load, []);

  async function claim(id: string) {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch("/api/referral", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id })
      });
      const j = await res.json().catch(() => ({}));
      setBad(!j.ok || !j.gold);
      setNote(j.ok && j.gold ? `You reclaimed ${j.gold} gold!` : j.message || j.error || "");
      load();
      if (j.ok && onGold) onGold();
    } finally {
      setBusy(false);
    }
  }

  if (!d) return null;
  const when = (iso: string) => new Date(iso).toLocaleString("en-GB", { timeZone: "Europe/London", dateStyle: "long", timeStyle: "short" });
  return (
    <div style={{ background: "#17201c", padding: 12, textAlign: "center" }}>
      {note && (
        <div
          style={{
            borderRadius: 12,
            padding: "8px 10px",
            marginBottom: 10,
            fontSize: 13,
            background: bad ? "#5a2a24" : "#2f6b34",
            border: bad ? "1px solid #f09a8c" : "1px solid #7fe08f",
            color: "#f7efdb"
          }}
        >
          {note}
        </div>
      )}
      <div style={{ display: "grid", gap: 10 }}>
        <div style={{ fontSize: 13, lineHeight: 1.45, color: "#d9cfae" }}>
          If a friend you invited has done everything required, their referral gold can be claimed here once claims are open. You
          must use the same email you invited them with.
        </div>
        {!d.claimsOpen && <div style={{ color: "#b9ad8c", fontSize: 12 }}>Claims are not open yet.</div>}
        {d.claimable.length === 0 && (
          <div style={{ borderRadius: 14, background: "#0e1411", border: "1px solid #2a3a30", padding: "26px 8px", color: "#9a937d", fontSize: 13 }}>No eligible referrals found.</div>
        )}
        {d.claimable.map((c) => (
          <div key={c.id} style={{ borderRadius: 14, background: "#0e1411", border: "1px solid #2a3a30", padding: "10px 12px", textAlign: "left" }}>
            <b style={{ fontWeight: 400, color: "#f7efdb" }}>Referral: {c.friend}</b>
            <div style={{ fontSize: 12, color: "#b9ad8c" }}>Joined {when(c.at)}</div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 8 }}>
              <span style={{ color: "#ffe08a" }}>{d.rules.gold} gold</span>
              <button
                type="button"
                disabled={busy || !d.claimsOpen}
                onClick={() => claim(c.id)}
                style={{ border: 0, cursor: "pointer", background: "linear-gradient(#d9b862, #a58640)", color: "#1a1408", borderRadius: 14, fontFamily: "Georgia, serif", fontSize: 13, fontWeight: 700, padding: "6px 16px", opacity: busy || !d.claimsOpen ? 0.55 : 1 }}
              >
                Claim
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
