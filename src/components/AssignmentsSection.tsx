"use client";

import { useCallback, useEffect, useState, type CSSProperties } from "react";
import { useGame } from "@/components/GameContext";

// Assignments: odd jobs for small money. A fixer hands you a contract, you do what it asks, then report back.
// One new contract an hour. Each pays a little cash and a small amount of experience.

type Step = { label: string; done: boolean };

type Data = {
  current: {
    text: string;
    title: string;
    client: string;
    tag: string;
    pay: number;
    xp: number;
    have: number;
    need: number;
    steps: Step[];
    kind: string;
    done: boolean;
  } | null;
  nextInMs: number;
  waitMs: number;
  stats: { done: number; earned: number; standing: string };
  money?: number;
};

const gbp = (n: number) => `£${n.toLocaleString("en-GB")}`;

const GOLD = "#b0904a";
const label: CSSProperties = { fontSize: 9, letterSpacing: 1.3, textTransform: "uppercase", color: "#b8944a" };
const goldBtn: CSSProperties = {
  height: 30,
  padding: "0 16px",
  borderRadius: 999,
  border: `1px solid ${GOLD}`,
  background: "linear-gradient(180deg, #8a7038, #4d3d1c)",
  color: "#f7efdb",
  fontFamily: "Georgia, serif",
  fontSize: 13,
  cursor: "pointer"
};
const quietBtn: CSSProperties = { ...goldBtn, background: "#1a221e", border: "1px solid #3d4a41", color: "#b7ad93", fontSize: 12 };
const dimBtn: CSSProperties = { ...goldBtn, background: "#1a221e", border: "1px solid #3d4a41", color: "#7d7663", cursor: "not-allowed" };
const tile: CSSProperties = {
  flex: 1,
  padding: "6px 4px",
  borderRadius: 8,
  background: "#0f1411",
  border: "1px solid #3d4a41",
  textAlign: "center"
};

const clock = (ms: number) => {
  const t = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = t % 60;
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}` : `${m}:${String(s).padStart(2, "0")}`;
};

// The drawn street scene, used only if public/images/banners/assignments.webp is missing.
function DrawnBanner() {
  return (
    <svg viewBox="0 0 360 150" width="100%" role="img" aria-label="Assignments" style={{ display: "block" }}>
      <rect width="360" height="150" fill="#10161c" />
      <rect y="70" width="360" height="80" fill="#171d22" />
      <path
        d="M0 70 V40 H18 V52 H30 V30 H52 V48 H70 V36 H96 V56 H118 V26 H140 V44 H166 V34 H190 V58 H214 V28 H240 V46 H262 V38 H290 V54 H312 V32 H336 V48 H360 V70Z"
        fill="#0b0f0d"
      />
      <g fill="#f2c96a" opacity="0.8">
        <rect x="36" y="36" width="3" height="3" />
        <rect x="104" y="40" width="3" height="3" />
        <rect x="124" y="34" width="3" height="3" />
        <rect x="220" y="36" width="3" height="3" />
        <rect x="298" y="42" width="3" height="3" />
      </g>
      <polygon points="262,28 232,150 292,150" fill="#f2c96a" opacity="0.13" />
      <rect x="261" y="28" width="3" height="122" fill="#2a3138" />
      <circle cx="262" cy="26" r="6" fill="#f2c96a" />
      <ellipse cx="262" cy="148" rx="34" ry="5" fill="#f2c96a" opacity="0.18" />
      <g fill="#050708">
        <circle cx="212" cy="88" r="9" />
        <path d="M200 150 Q198 104 212 98 Q226 104 224 150Z" />
        <rect x="198" y="80" width="28" height="4" rx="2" />
        <path d="M203 82 Q212 70 221 82Z" />
      </g>
      <circle cx="222" cy="106" r="2" fill="#e8742a" />
      <path d="M0 110 H360" stroke="#222a31" strokeWidth="1" />
      <rect x="0" y="100" width="360" height="50" fill="#0b0f0d" opacity="0.35" />
      <text x="16" y="116" fontSize="22" fill="#f7efdb" fontFamily="Georgia, serif" letterSpacing="3">
        ASSIGNMENTS
      </text>
      <text x="16" y="134" fontSize="11" fill="#c9a557" fontFamily="Georgia, serif" fontStyle="italic">
        Odd jobs. Honest pay. No questions.
      </text>
    </svg>
  );
}

// The picture across the top is public/images/banners/assignments.webp. The title sits over its dark left side.
// If the picture is missing, the drawn scene above is shown instead.
function Banner() {
  const [bad, setBad] = useState(false);
  if (bad) return <DrawnBanner />;
  return (
    <div style={{ position: "relative", lineHeight: 0, background: "#0b0f0d" }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/images/banners/assignments.webp"
        alt=""
        onError={() => setBad(true)}
        style={{ display: "block", width: "100%", height: "auto", aspectRatio: "2.4 / 1", objectFit: "cover" }}
      />
      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          bottom: 0,
          top: 0,
          background: "linear-gradient(90deg, rgba(5,8,7,0.55) 0%, rgba(5,8,7,0) 55%)",
          pointerEvents: "none"
        }}
      />
      <div style={{ position: "absolute", left: 14, bottom: 10, lineHeight: 1.2, fontFamily: "Georgia, serif", textShadow: "0 2px 6px #000, 0 0 3px #000" }}>
        <div style={{ fontSize: 20, letterSpacing: 3, color: "#f7efdb" }}>ASSIGNMENTS</div>
        <div style={{ marginTop: 2, fontSize: 11, fontStyle: "italic", color: "#d9b865" }}>Odd jobs. Honest pay. No questions.</div>
      </div>
    </div>
  );
}

function Ring({ fraction }: { fraction: number }) {
  const f = Math.max(0, Math.min(1, fraction));
  const c = 2 * Math.PI * 16;
  return (
    <svg viewBox="0 0 38 38" width="38" height="38" aria-hidden="true" style={{ flexShrink: 0 }}>
      <circle cx="19" cy="19" r="16" fill="none" stroke="#2a332d" strokeWidth="4" />
      <circle
        cx="19"
        cy="19"
        r="16"
        fill="none"
        stroke={GOLD}
        strokeWidth="4"
        strokeDasharray={`${c * f} ${c}`}
        transform="rotate(-90 19 19)"
      />
    </svg>
  );
}

export default function AssignmentsSection() {
  const { setMoney, setExperience, noteRank } = useGame();
  const [data, setData] = useState<Data | null>(null);
  const [loadedAt, setLoadedAt] = useState(Date.now());
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [good, setGood] = useState(false);
  const [, setTick] = useState(0);

  const apply = useCallback(
    (d: Data & { experience?: number; rank?: string; rankLevel?: number }) => {
      setData(d);
      setLoadedAt(Date.now());
      if (typeof d.money === "number") setMoney(d.money);
      if (typeof d.experience === "number") setExperience(d.experience);
      if (typeof d.rank === "string" && d.rank && typeof d.rankLevel === "number") noteRank(d.rank, d.rankLevel);
    },
    [setMoney, setExperience, noteRank]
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
        setMsg(action === "report" ? `${d.message} You earned ${gbp(d.paid)} and ${d.xp} XP.` : d.message);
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
        <Banner />
        <p style={{ textAlign: "center", color: "#9c927a" }}>Loading…</p>
      </div>
    );
  }

  const spent = Date.now() - loadedAt;
  const cur = data.current;
  const nextIn = Math.max(0, data.nextInMs - spent);
  const canGet = !cur && nextIn <= 0;
  const percent = cur ? Math.round((cur.have / Math.max(1, cur.need)) * 100) : 0;
  const tagColour = cur?.tag === "HARD" ? "#e08f7f" : cur?.tag === "EASY" ? "#9fe0b0" : "#e4c04d";
  const stat = (name: string, value: string, extra?: CSSProperties) => (
    <div style={{ flex: 1, textAlign: "center", ...extra }}>
      <div style={label}>{name}</div>
      <div style={{ fontSize: 14, color: "#f7efdb" }}>{value}</div>
    </div>
  );

  return (
    <div
      style={{
        width: "100%",
        maxWidth: 560,
        margin: "0 auto",
        minWidth: 0,
        fontFamily: "Georgia, serif",
        color: "#f1e8d3",
        border: "1px solid #3d4a41",
        borderRadius: 10,
        overflow: "hidden",
        background: "#0b0f0d"
      }}
    >
      <Banner />

      <div style={{ display: "flex", padding: "8px 10px", background: "#161d19", borderBottom: "1px solid #3d4a41" }}>
        {stat("Jobs done", data.stats.done.toLocaleString("en-GB"))}
        {stat("Earned", gbp(data.stats.earned), { borderLeft: "1px solid #3d4a41", borderRight: "1px solid #3d4a41" })}
        {stat("Standing", data.stats.standing)}
      </div>

      <div style={{ padding: 10 }}>
        {msg && (
          <div
            style={{
              marginBottom: 8,
              padding: "5px 8px",
              fontSize: 12.5,
              textAlign: "center",
              borderRadius: 6,
              color: "#f7efdb",
              background: good ? "#2f5b3c" : "#7a2a2a",
              border: `1px solid ${good ? "#4f8a5e" : "#b04a4a"}`
            }}
          >
            {msg}
          </div>
        )}

        {cur ? (
          <div style={{ border: `1px solid ${GOLD}`, borderRadius: 10, background: "#1a211d", overflow: "hidden" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, padding: 10, background: "#222a24", borderBottom: "1px solid #3d4a41" }}>
              <div
                aria-hidden="true"
                style={{
                  width: 40,
                  height: 40,
                  flexShrink: 0,
                  borderRadius: "50%",
                  background: "#2c3a30",
                  border: `1px solid ${GOLD}`,
                  display: "flex",
                  alignItems: "center",
                                    justifyContent: "center",
                  fontSize: 16,
                  color: "#e4c04d"
                }}
              >
                {cur.client.charAt(0)}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={label}>Contract from</div>
                <div style={{ fontSize: 14 }}>{cur.client}</div>
              </div>
              <span
                style={{
                  fontSize: 10,
                  letterSpacing: 1,
                  padding: "2px 8px",
                  borderRadius: 999,
                  background: "#2a2412",
                  border: `1px solid ${GOLD}`,
                  color: tagColour
                }}
              >
                {cur.tag}
              </span>
            </div>

            <div style={{ padding: 10 }}>
              <div style={{ fontSize: 15, color: "#f7efdb", lineHeight: 1.3 }}>{cur.title}</div>
              <div style={{ marginTop: 4, fontSize: 12, lineHeight: 1.5, color: "#c9bfa6", fontStyle: "italic" }}>&ldquo;{cur.text}&rdquo;</div>

              <div style={{ marginTop: 10, display: "flex", justifyContent: "space-between", fontSize: 11, color: "#b7ad93" }}>
                <span>Progress</span>
                <span style={{ color: "#f0dfa8" }}>
                  {cur.kind === "gym" ? `${percent}%` : cur.steps.length > 0 ? `${cur.have} of ${cur.need} steps` : `${cur.have} of ${cur.need}`}
                </span>
              </div>
              <div style={{ marginTop: 4, height: 8, borderRadius: 4, background: "#0b0f0d", border: "1px solid #3d4a41", overflow: "hidden" }}>
                <div style={{ width: `${percent}%`, height: "100%", background: cur.done ? "#4f9a60" : GOLD, transition: "width 0.4s" }} />
              </div>

              {cur.steps.length > 0 && (
                <div style={{ marginTop: 6, display: "flex", gap: 6, fontSize: 11 }}>
                  {cur.steps.map((s) => (
                    <span
                      key={s.label}
                      style={{
                        flex: 1,
                        padding: "3px 6px",
                        borderRadius: 6,
                        background: s.done ? "#1f3a29" : "#161d19",
                        border: `1px solid ${s.done ? "#3f7a52" : "#3d4a41"}`,
                        color: s.done ? "#9fe0b0" : "#9c927a"
                      }}
                    >
                      {s.done ? "✓ " : ""}
                      {s.label}
                    </span>
                  ))}
                </div>
              )}

              <div style={{ marginTop: 10, display: "flex", gap: 6 }}>
                <div style={tile}>
                  <div style={label}>Pay</div>
                  <div style={{ fontSize: 15, color: "#f7efdb" }}>{gbp(cur.pay)}</div>
                </div>
                <div style={tile}>
                  <div style={label}>XP</div>
                  <div style={{ fontSize: 15, color: "#7fe08f" }}>+{cur.xp}</div>
                </div>
                <div style={tile}>
                  <div style={label}>Time</div>
                  <div style={{ fontSize: 15, color: "#f7efdb" }}>Any</div>
                </div>
              </div>

              <div style={{ marginTop: 10, display: "flex", gap: 8 }}>
                <button type="button" disabled={busy} onClick={() => act("giveup")} style={{ ...quietBtn, flex: 1 }}>
                  Give up
                </button>
                <button
                  type="button"
                  disabled={busy || !cur.done}
                  onClick={() => act("report")}
                  style={{ ...(cur.done ? goldBtn : dimBtn), flex: 2 }}
                >
                  Report back
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div style={{ border: `1px solid ${GOLD}`, borderRadius: 10, background: "#1a211d", padding: 12, textAlign: "center" }}>
            <div style={label}>No contract</div>
            <div style={{ marginTop: 6, fontSize: 13, lineHeight: 1.5, color: "#c9bfa6" }}>
              {canGet ? "There is work going. Ask around." : `Nothing for you yet. Come back in ${clock(nextIn)}.`}
            </div>
            <div style={{ marginTop: 10 }}>
              <button type="button" disabled={busy || !canGet} onClick={() => act("get")} style={canGet ? goldBtn : dimBtn}>
                Get new job
              </button>
            </div>
          </div>
        )}

        <div style={{ marginTop: 10, padding: 10, border: "1px solid #3d4a41", borderRadius: 10, background: "#141a17", display: "flex", alignItems: "center", gap: 10 }}>
          <Ring fraction={data.waitMs > 0 ? 1 - nextIn / data.waitMs : 1} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={label}>Next contract</div>
            <div style={{ fontSize: 13, color: "#c9bfa6" }}>
              {nextIn > 0 ? `More work in ${clock(nextIn)}` : cur ? "Finish this job to take another" : "Work is waiting for you"}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
