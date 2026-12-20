"use client";

import { useCallback, useEffect, useState, type CSSProperties } from "react";
import { useGame } from "@/components/GameContext";

// Assignments: small errands for small money. Get a job, wait for it to finish, hand it in. One new job an hour.

type Data = {
  current: { text: string; pay: number; have: number; need: number; kind: string; done: boolean } | null;
  nextInMs: number;
  money?: number;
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
  cursor: "pointer"
};
const greyBtn: CSSProperties = { ...goldBtn, border: "1px solid #3d4a41", background: "#1a221e", color: "#7d7663", cursor: "not-allowed" };
const label: CSSProperties = { fontSize: 9, letterSpacing: 1.2, textTransform: "uppercase", color: "#b8944a" };

const clock = (ms: number) => {
  const t = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = t % 60;
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}` : `${m}:${String(s).padStart(2, "0")}`;
};

export default function AssignmentsSection() {
  const { setMoney } = useGame();
  const [data, setData] = useState<Data | null>(null);
  const [loadedAt, setLoadedAt] = useState(Date.now());
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [good, setGood] = useState(false);
  const [, setTick] = useState(0);

  const apply = useCallback(
    (d: Data) => {
      setData(d);
      setLoadedAt(Date.now());
      if (typeof d.money === "number") setMoney(d.money);
    },
    [setMoney]
  );

  useEffect(() => {
    let alive = true;
    fetch("/api/assignments")
      .then((r) => r.json())
      .then((d) => {
        if (alive && !d.error) apply(d);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [apply]);

  // Count down on the page.
  useEffect(() => {
    const t = setInterval(() => setTick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, []);

  async function act(action: "get" | "report" | "giveup") {
    if (busy) return;
    setBusy(true);
    setMsg("");
    try {
      const r = await fetch("/api/assignments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action })
      });
      const d = await r.json();
      if (!r.ok || d.error) {
        setGood(false);
        setMsg(d.error ?? "That could not be completed.");
      } else {
        apply(d);
        setGood(true);
        setMsg(action === "report" ? `${d.message} You earned ${gbp(d.paid)}.` : d.message);
      }
    } catch {
      setGood(false);
      setMsg("That could not be completed.");
    }
    setBusy(false);
  }

  if (!data) {
    return (
      <div style={{ width: "100%", maxWidth: 560, margin: "0 auto" }}>
        <div style={bar}>Assignments</div>
        <p style={{ textAlign: "center", color: "#9c927a" }}>Loading…</p>
      </div>
    );
  }

  const spent = Date.now() - loadedAt;
  const cur = data.current;
  const nextIn = Math.max(0, data.nextInMs - spent);
  const canGet = !cur && nextIn <= 0;

  return (
    <div style={{ width: "100%", maxWidth: 560, margin: "0 auto", minWidth: 0 }}>
      <div style={bar}>Assignments</div>
      <div style={{ padding: "6px 10px", fontSize: 12.5, lineHeight: 1.5, color: "#c9bfa6", background: "#1f2a25", border: "1px solid #6b5d3a", borderTop: 0 }}>
        Odd jobs for small money. Take a job, do what it asks, then report back. You can take one new job an hour.
      </div>

      {msg && (
        <div
          style={{
            marginTop: 6,
            padding: "4px 8px",
            fontSize: 12.5,
            textAlign: "center",
            color: "#f7efdb",
            background: good ? "#2f5b3c" : "#7a2a2a",
            border: `1px solid ${good ? "#4f8a5e" : "#b04a4a"}`
          }}
        >
          {msg}
        </div>
      )}

      <div style={card}>
        {cur ? (
          <>
            <div style={label}>Your job</div>
            <div style={{ marginTop: 4, lineHeight: 1.45, color: "#e6dcc2" }}>{cur.text}</div>
            <div style={{ marginTop: 6, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
              <span style={{ color: "#b7ad93", fontSize: 12 }}>
                Pay <b style={{ color: "#f0dfa8" }}>{gbp(cur.pay)}</b>
                {cur.need > 1 && cur.kind !== "gym" && (
                  <>
                    {" "}
                    · <b style={{ color: "#f0dfa8" }}>{cur.have}</b> of {cur.need}
                  </>
                )}
                {cur.kind === "gym" && !cur.done && cur.have > 0 && <> · {Math.round((cur.have / cur.need) * 100)}%</>}
              </span>
              <span style={{ display: "flex", gap: 6 }}>
                <button type="button" disabled={busy} onClick={() => act("giveup")} style={{ ...goldBtn, background: "#1a221e", border: "1px solid #3d4a41", color: "#b7ad93" }}>
                  Give up
                </button>
                {cur.done ? (
                  <button type="button" disabled={busy} onClick={() => act("report")} style={goldBtn}>
                    Report back
                  </button>
                ) : (
                  <button type="button" disabled style={greyBtn}>
                    Report back
                  </button>
                )}
              </span>
            </div>
          </>
        ) : (
          <>
            <div style={label}>No job</div>
            <div style={{ marginTop: 4, lineHeight: 1.45, color: "#c9bfa6" }}>
              {canGet ? "There is work going. Ask around." : `Nothing for you yet. Come back in ${clock(nextIn)}.`}
            </div>
            <div style={{ marginTop: 6, textAlign: "right" }}>
              {canGet ? (
                <button type="button" disabled={busy} onClick={() => act("get")} style={goldBtn}>
                  Get new job
                </button>
              ) : (
                <button type="button" disabled style={greyBtn}>
                  Get new job
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
