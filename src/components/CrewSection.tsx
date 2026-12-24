"use client";

import { useCallback, useEffect, useState, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import ForumBoard from "@/components/ForumBoard";
import { ForumBoardApp } from "@/components/ForumApp";
import { GUNS, PROTECTION } from "@/lib/store";
import { CREW_COLOURS, MAX_ANSWER_LENGTH, MAX_MOTTO_LENGTH, MAX_QUESTIONS, MAX_QUESTION_LENGTH } from "@/lib/crew";
import { commas } from "@/lib/commas";
import { timerClock } from "@/lib/timers";
import { useIsApp } from "@/lib/useIsApp";
import { CrewApp, CrewJoinApp } from "@/components/CrewApp";

type CrewRow = { id: string; name: string; color: string; members: number };
export type Member = {
  username: string;
  rank: string;
  isLeader: boolean;
  role: "leader" | "council" | "enforcer" | "member";
  donated: number;
  dead?: boolean;
  wallIn?: number; // seconds before a freshly revived member counts towards a wall again
  counts?: boolean;
  askedToLeave?: boolean; // only sent to the leader and council
};
type Layers = { state: "off" | "warming" | "up"; startsAt: string | null; paidUntil: string | null; fee: number; maxCouncil: number; maxEnforcers?: number };
type Application = { id: string; username: string; rank: string; answers: string[]; createdAt: string };
export type Mine = {
  id: string;
  name: string;
  color: string;
  motto: string;
  questions: string[];
  bank: number;
  tax?: number;
  isLeader: boolean;
  isCouncil: boolean;
  canManage: boolean;
  myRole?: "leader" | "council" | "enforcer" | "member";
  betrayCost?: number;
  askedToLeave?: boolean;
  leaderName: string;
  createdAt: string;
  members: Member[];
  applications: Application[];
  layers?: Layers;
  perks?: { key: string; name: string; price: number; text: string; until: string | null }[];
  lockUntil?: string | null;
};
export type Data = {
  money: number;
  cost: number;
  changeCost?: number;
  maxCrews: number;
  maxMembers: number;
  crewCount: number;
  staff?: boolean;
  crews: CrewRow[];
  mine: Mine | null;
};
export type ApplyInfo = {
  id: string;
  name: string;
  color: string;
  questions: string[];
  members: number;
  maxMembers: number;
  alreadyApplied: boolean;
};

const RUNG: Record<"leader" | "council" | "enforcer" | "member", number> = { member: 0, enforcer: 1, council: 2, leader: 3 };

const gbp = (n: number) => `£${n.toLocaleString("en-GB")}`;

const wrap: CSSProperties = { width: "100%", maxWidth: 560, margin: "0 auto", minWidth: 0 };
const sub: CSSProperties = { fontSize: 11, color: "#b7ad93" };
const field: CSSProperties = {
  width: "100%",
  boxSizing: "border-box",
  padding: "6px 8px",
  border: "1px solid #6b5d3a",
  borderRadius: 8,
  background: "#0e1411",
  color: "#f7efdb",
  fontSize: 16,
  fontFamily: "inherit"
};
const goldBtn: CSSProperties = {
  padding: "6px 14px",
  border: "1px solid #b0904a",
  borderRadius: 8,
  background: "linear-gradient(180deg, #8a7038, #4d3d1c)",
  color: "#f7efdb",
  fontSize: 13,
  fontFamily: "inherit",
  cursor: "pointer",
  textShadow: "0 1px 2px #000"
};
const ghostBtn: CSSProperties = {
  padding: "6px 14px",
  border: "1px solid #6b5d3a",
  borderRadius: 8,
  background: "transparent",
  color: "#d4cab2",
  fontSize: 13,
  fontFamily: "inherit",
  cursor: "pointer"
};
const dim = (off: boolean): CSSProperties => (off ? { opacity: 0.5, cursor: "default" } : {});

// A framed panel with a gold title strip. The strip can carry a crew colour on its left edge.
function Card({ title, accent, children }: { title?: string; accent?: string; children: ReactNode }) {
  return (
    <div
      style={{
        marginBottom: 8,
        border: "1px solid #6b5d3a",
        borderRadius: 9,
        background: "#1f2a25",
        overflow: "hidden",
        boxShadow: "0 1px 6px rgba(0,0,0,.45)"
      }}
    >
      {title && (
        <div
          style={{
            padding: "4px 10px",
            textAlign: "center",
            fontFamily: "Georgia, serif",
            fontSize: 13,
            letterSpacing: 0.5,
            color: "#f7efdb",
            textShadow: "0 1px 2px #000",
            background: "linear-gradient(180deg, #8a7038, #4d3d1c)",
            borderBottom: "1px solid #b0904a",
            borderLeft: accent ? `6px solid ${accent}` : undefined
          }}
        >
          {title}
        </div>
      )}
      <div style={{ padding: "10px 12px", fontSize: 13, lineHeight: 1.45, color: "#f1e8d3" }}>{children}</div>
    </div>
  );
}

function Swatches({ value, onPick, taken = [] }: { value: string; onPick: (c: string) => void; taken?: string[] }) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(8, 1fr)", gap: 6, maxWidth: 320 }}>
      {CREW_COLOURS.map((c) => {
        const used = taken.includes(c);
        return (
          <button
            key={c}
            type="button"
            disabled={used}
            aria-label={used ? `Colour ${c} is taken` : `Colour ${c}`}
            title={used ? "Used by another crew" : undefined}
            onClick={() => onPick(c)}
            style={{
              height: 26,
              padding: 0,
              background: c,
              borderRadius: 8,
              border: value === c ? "2px solid #f7efdb" : "1px solid #3a3a34",
              boxShadow: value === c ? "0 0 0 1px #000" : "none",
              cursor: used ? "not-allowed" : "pointer",
              opacity: used ? 0.25 : 1,
              color: "#fff",
              fontSize: 14,
              lineHeight: 1
            }}
          >
            {used ? "✕" : ""}
          </button>
        );
      })}
    </div>
  );
}

// A round badge in the crew colour.
function Crest({ name, color, size = 34 }: { name: string; color: string; size?: number }) {
  return (
    <span
      title={name}
      aria-hidden="true"
      style={{
        flexShrink: 0,
        width: size,
        height: size,
        borderRadius: "50%",
        display: "block",
        background: `radial-gradient(circle at 35% 30%, ${color}, #14110a 135%)`,
        border: "2px solid #b0904a"
      }}
    />
  );
}

function Stat({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div style={{ flex: 1, minWidth: 0, padding: "6px 4px", textAlign: "center", background: "rgba(0,0,0,.28)", border: "1px solid #3a3a2c", borderRadius: 8 }}>
      <div style={{ fontSize: 9, letterSpacing: 1, textTransform: "uppercase", color: "#b7ad93" }}>{label}</div>
      <div style={{ fontFamily: "Georgia, serif", fontSize: 14, color: "#f7efdb", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{value}</div>
    </div>
  );
}

// The crew boss's ledger: every payment in and out of the crew bank, newest first.
type LedgerRow = {
  id: string;
  kind: string;
  into: boolean;
  actor: string;
  target: string | null;
  amount: number;
  note: string | null;
  day: string | null;
  at: string;
};
type Ledger = { weekIn: number; weekOut: number; rows: LedgerRow[] };

const LEDGER_WORDS: Record<string, string> = {
  donate: "Donation",
  perk: "Perk",
  tax: "Crew tax",
  withdraw: "Withdrawal",
  pay: "Paid to member",
  gear: "Armoury",
    layers: "Layers"
};

function ledgerLine(r: LedgerRow): string {
  if (r.kind === "donate") return `${r.actor} put money in`;
  if (r.kind === "tax") return `Tax on ${r.actor}'s winnings`;
  if (r.kind === "withdraw") return `${r.actor} took money out${r.note ? `, ${r.note}` : ""}`;
  if (r.kind === "pay") return `${r.actor} sent ${r.target ?? "a member"} money${r.note ? `, ${r.note}` : ""}`;
  if (r.kind === "gear") return `${r.actor} bought ${r.target ?? "a member"} the ${r.note ?? "kit"}`;
  if (r.kind === "layers") return r.note ?? "Layers";
  if (r.kind === "perk") return `${r.actor} bought ${r.note ?? "a perk"}`;
  return r.actor;
}

function CrewLedger() {
  const [ledger, setLedger] = useState<Ledger | null>(null);
  const [error, setError] = useState("");
  const [show, setShow] = useState<"all" | "in" | "out">("all");

  const load = useCallback(async () => {
    setError("");
    try {
      const r = await fetch("/api/crew?log=1", { cache: "no-store" });
            const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        setError(d.error ?? "The ledger could not be loaded.");
        return;
      }
      setLedger(d);
    } catch {
      setError("The ledger could not be loaded.");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (error) return <Card><span style={{ color: "#e08a7a" }}>{error}</span></Card>;
  if (!ledger) return <Card><span style={sub}>Loading the ledger…</span></Card>;

  const rows = ledger.rows.filter((r) => (show === "all" ? true : show === "in" ? r.into : !r.into));
  const pill = (on: boolean): CSSProperties => ({
    flex: 1,
    padding: "4px 0",
    fontSize: 12,
    fontFamily: "inherit",
    borderRadius: 8,
    cursor: "pointer",
    border: `1px solid ${on ? "#b0904a" : "#6b5d3a"}`,
    background: on ? "linear-gradient(180deg, #8a7038, #4d3d1c)" : "#17201c",
    color: on ? "#f7efdb" : "#b7ad93"
  });

  return (
    <>
      <Card title="Crew ledger">
        <div style={{ display: "flex", gap: 5 }}>
          <Stat label="In, last 7 days" value={<span style={{ color: "#6fcf6f" }}>{gbp(ledger.weekIn)}</span>} />
          <Stat label="Out, last 7 days" value={<span style={{ color: "#e08a7a" }}>{gbp(ledger.weekOut)}</span>} />
        </div>
        <div style={{ display: "flex", gap: 4, marginTop: 8 }}>
          <button type="button" onClick={() => setShow("all")} style={pill(show === "all")}>All</button>
          <button type="button" onClick={() => setShow("in")} style={pill(show === "in")}>Money in</button>
          <button type="button" onClick={() => setShow("out")} style={pill(show === "out")}>Money out</button>
          <button type="button" onClick={load} aria-label="Refresh" style={{ ...pill(false), flex: "0 0 34px" }}>↻</button>
        </div>
        <p style={{ ...sub, margin: "8px 0 0" }}>
          Only you, the crew boss, can see this. It shows the last 200 payments. Crew tax is added up into one line per member each day.
        </p>
      </Card>

      <Card>
        {rows.length === 0 ? (
          <span style={sub}>Nothing here yet. Payments show here from now on.</span>
        ) : (
          <div style={{ display: "grid", gap: 4 }}>
            {rows.map((r) => (
              <div
                key={r.id}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  padding: "5px 7px",
                  background: "rgba(0,0,0,.25)",
                  border: "1px solid #3a3a2c",
                  borderLeft: `3px solid ${r.into ? "#4fa83a" : "#a04a3c"}`,
                  borderRadius: 8
                }}
              >
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 9, letterSpacing: 1, textTransform: "uppercase", color: "#c69a48" }}>{LEDGER_WORDS[r.kind] ?? r.kind}</div>
                  <div style={{ fontSize: 12, color: "#f1e8d3", overflowWrap: "anywhere" }}>{ledgerLine(r)}</div>
                  <div style={{ fontSize: 10, color: "#8f8873" }}>
                    {new Date(r.at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                  </div>
                </div>
                <div style={{ fontFamily: "Georgia, serif", fontSize: 14, whiteSpace: "nowrap", color: r.into ? "#6fcf6f" : "#e08a7a" }}>
                  {r.into ? "+" : "−"}
                  {gbp(r.amount)}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </>
  );
}

export default function CrewSection({
  onCash,
  isAdmin = false,
  playerId = ""
}: {
  onCash: (money: number) => void;
  isAdmin?: boolean;
  playerId?: string;
}) {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const isApp = useIsApp();

  // Not in a crew
  const [starting, setStarting] = useState(false);
  const [name, setName] = useState("");
  const [color, setColor] = useState(CREW_COLOURS[0]);
  const [applyInfo, setApplyInfo] = useState<ApplyInfo | null>(null);
  const [answers, setAnswers] = useState<string[]>([]);

  // In a crew
  const [tab, setTab] = useState<"overview" | "members" | "bank" | "forum" | "applications" | "settings" | "ledger" | "perks">("overview");
  const [amount, setAmount] = useState("");
  const [motto, setMotto] = useState("");
  const [setColour, setSetColour] = useState("");
  const [questions, setQuestions] = useState<string[]>([]);
  const [confirm, setConfirm] = useState("");
  const [giveTo, setGiveTo] = useState("");
  const [gearTo, setGearTo] = useState("");
  const [payTo, setPayTo] = useState("");
  const [payAmount, setPayAmount] = useState("");
  const [newName, setNewName] = useState("");

  // Start the colour picker on a colour no other crew is using.
  useEffect(() => {
    if (!data || data.mine) return;
    const used = data.crews.map((c) => c.color);
    setColor((cur) => (used.includes(cur) ? CREW_COLOURS.find((c) => !used.includes(c)) ?? cur : cur));
  }, [data]);

  const sync = useCallback(
    (d: Data) => {
      setData(d);
      onCash(d.money);
      if (d.mine) {
        setMotto(d.mine.motto);
        setSetColour(d.mine.color);
        setQuestions(d.mine.questions);
      }
    },
    [onCash]
  );

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/crew", { cache: "no-store" });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        setError(d.error ?? "Crews could not be loaded.");
        return;
      }
      sync(d);
    } catch {
      setError("Crews could not be loaded.");
    }
  }, [sync]);

  useEffect(() => {
    load();
  }, [load]);

  async function act(body: Record<string, unknown>, after?: () => void) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const r = await fetch("/api/crew", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body)
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        setError(d.error ?? "That could not be completed.");
      } else {
        setMessage(d.message ?? "");
        sync(d);
        after?.();
      }
    } catch {
      setError("That could not be completed.");
    }
    setBusy(false);
  }

  async function openApplication(crewId: string) {
    setError("");
    setMessage("");
    try {
      const r = await fetch(`/api/crew?apply=${encodeURIComponent(crewId)}`, { cache: "no-store" });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        setError(d.error ?? "That crew could not be loaded.");
        return;
      }
      setApplyInfo(d);
      setAnswers((d.questions as string[]).map(() => ""));
          } catch {
      setError("That crew could not be loaded.");
    }
  }

  if (!data) {
    return (
      <div style={wrap}>
        <Card title="Crews">
          {error ? <span style={{ color: "#f09a8c" }}>{error}</span> : <span style={sub}>Loading…</span>}
        </Card>
      </div>
    );
  }

  const notices = (
    <>
      {error && (
        <p role="alert" style={{ color: "#f09a8c", margin: "0 0 8px", fontSize: 13, textAlign: "center" }}>
          {error}
        </p>
      )}
      {message && <p style={{ color: "#9be39f", margin: "0 0 8px", fontSize: 13, textAlign: "center" }}>{message}</p>}
    </>
  );

  // ------------------------------------------------------------- not in a crew
  if (!data.mine) {
    if (isApp) {
      return (
        <CrewJoinApp
          data={data}
          busy={busy}
          act={act}
          error={error}
          message={message}
          openApplication={openApplication}
          applyInfo={applyInfo}
          setApplyInfo={setApplyInfo}
          answers={answers}
          setAnswers={setAnswers}
        />
      );
    }
    const full = !data.staff && data.crewCount >= data.maxCrews;

    if (applyInfo) {
      const open = !applyInfo.alreadyApplied && applyInfo.members < applyInfo.maxMembers;
      return (
        <div style={wrap}>
          <Card title={`Apply to ${applyInfo.name}`} accent={applyInfo.color}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
              <Crest name={applyInfo.name} color={applyInfo.color} />
              <div style={{ minWidth: 0 }}>
                <div style={{ fontFamily: "Georgia, serif", fontSize: 15, color: "#f7efdb" }}>{applyInfo.name}</div>
                <div style={sub}>
                  {applyInfo.members}/{applyInfo.maxMembers} members
                </div>
              </div>
            </div>
                        {applyInfo.alreadyApplied ? (
                        <p style={{ margin: 0 }}>You have already applied to this crew. The leader will get back to you by letter.</p>
            ) : applyInfo.members >= applyInfo.maxMembers ? (
              <p style={{ margin: 0 }}>This crew is full.</p>
            ) : applyInfo.questions.length === 0 ? (
              <p style={{ margin: 0 }}>This crew has no questions. Press Apply and the leader will see your name.</p>
            ) : (
              <p style={{ margin: 0 }}>Answer the leader&apos;s questions below.</p>
            )}
                        {open && (
              <div style={{ display: "grid", gap: 8, marginTop: 8 }}>
                {applyInfo.questions.map((q, i) => (
                  <label key={i} style={{ display: "grid", gap: 3 }}>
                    <strong style={{ fontSize: 12, color: "#e4c04d" }}>
                      {i + 1}. {q}
                    </strong>
                    <textarea
                      rows={2}
                      maxLength={MAX_ANSWER_LENGTH}
                      value={answers[i] ?? ""}
                      onChange={(e) => setAnswers(answers.map((a, j) => (j === i ? e.target.value : a)))}
                      style={{ ...field, resize: "vertical" }}
                    />
                  </label>
                ))}
              </div>
            )}
          </Card>
          {notices}
          <div style={{ display: "flex", gap: 6, justifyContent: "flex-end" }}>
            <button type="button" onClick={() => setApplyInfo(null)} style={ghostBtn}>
              Back
            </button>
            {open && (
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  act({ action: "apply", crewId: applyInfo.id, answers }, () => {
                    setApplyInfo(null);
                  })
                }
                style={{ ...goldBtn, padding: "6px 20px", ...dim(busy) }}
              >
                Apply!
              </button>
            )}
          </div>
        </div>
      );
    }
        return (
      <div style={wrap}>
        {/* Title */}
        <div style={{ textAlign: "center", margin: "2px 0 10px" }}>
          <div style={{ fontFamily: "Georgia, serif", fontSize: 20, color: "#f7efdb", textShadow: "0 1px 3px #000", letterSpacing: 1 }}>Crews</div>
          <div style={{ ...sub, marginTop: 2 }}>You are not in a crew. Join one or start your own.</div>
        </div>

        {notices}

        {/* Perks */}
        <Card title="Why be in a crew">
          <div style={{ display: "grid", gap: 6 }}>
            {[
              ["Crew bank", "Pool money with your members. Anyone can pay in, the leader and council take it out."],
              ["Private forum", "A board only your crew can read, for planning and talk."],
              ["Your colours", "Your crew's colour shows on every member's profile."],
              ["Recruitment", `Up to ${data.maxMembers} members, chosen by the leader and council from applications.`]
            ].map(([t, d]) => (
              <div key={t} style={{ display: "flex", gap: 8, alignItems: "baseline" }}>
                <span style={{ color: "#e4c04d", fontSize: 12 }}>◆</span>
                <div style={{ minWidth: 0 }}>
                  <strong style={{ color: "#f7efdb", fontFamily: "Georgia, serif" }}>{t}</strong>
                  <div style={sub}>{d}</div>
                </div>
              </div>
            ))}
          </div>
        </Card>

        {/* Join */}
        <Card title="Join a crew">
          {data.crews.length === 0 ? (
            <p style={{ ...sub, margin: 0, textAlign: "center" }}>There are no crews yet. Start the first one below.</p>
          ) : (
            <>
              <p style={{ ...sub, margin: "0 0 8px" }}>Pick a crew to apply. Its leader sets the questions.</p>
              <div style={{ display: "grid", gap: 5 }}>
                {data.crews.map((c) => {
                  const crewFull = c.members >= data.maxMembers;
                  return (
                    <div
                      key={c.id}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 8,
                        padding: "5px 6px",
                        background: "rgba(0,0,0,.25)",
                        border: "1px solid #3a3a2c",
                        borderLeft: `5px solid ${c.color}`,
                        borderRadius: 8
                      }}
                    >
                      <Crest name={c.name} color={c.color} size={28} />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontFamily: "Georgia, serif", fontSize: 14, color: "#f7efdb", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {c.name}
                        </div>
                        <div style={sub}>
                          {c.members}/{data.maxMembers} members
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={crewFull}
                        onClick={() => openApplication(c.id)}
                        style={{ ...goldBtn, padding: "4px 12px", fontSize: 12, flexShrink: 0, ...dim(crewFull) }}
                      >
                        {crewFull ? "Full" : "Apply"}
                      </button>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </Card>

        {/* Start */}
        <Card title="Start a crew">
          <p style={{ margin: "0 0 6px" }}>Become leader of a crew with up to {data.maxMembers} members.</p>
          <p style={{ ...sub, margin: 0 }}>
            Only {data.maxCrews} crews can exist at once ({data.crewCount} so far). Starting one costs money, but no weekly payment is due.
          </p>
          <div style={{ textAlign: "center", margin: "10px 0 8px" }}>
            <div style={{ fontFamily: "Georgia, serif", fontSize: 20, color: "#e4c04d" }}>{gbp(data.cost)}</div>
            <div style={sub}>Start cost</div>
          </div>

          {!starting ? (
            <div style={{ textAlign: "center" }}>
              <button type="button" disabled={full} onClick={() => setStarting(true)} style={{ ...goldBtn, padding: "6px 24px", ...dim(full) }}>
                {full ? "All crews taken" : "Start a crew"}
              </button>
            </div>
          ) : (
            <div style={{ display: "grid", gap: 8 }}>
              <label style={{ display: "grid", gap: 3 }}>
                <strong style={{ fontSize: 12, color: "#e4c04d" }}>Name</strong>
                <input value={name} maxLength={24} placeholder="Name of crew" onChange={(e) => setName(e.target.value)} style={field} />
              </label>
              <div style={{ display: "grid", gap: 4 }}>
                <strong style={{ fontSize: 12, color: "#e4c04d" }}>Colour</strong>
                <Swatches value={color} onPick={setColor} taken={data ? data.crews.map((c) => c.color) : []} />
                <div style={sub}>Your colour is the banner shown on every member&apos;s profile.</div>
              </div>
                <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  padding: "5px 6px",
                  background: "rgba(0,0,0,.25)",
                  border: "1px solid #3a3a2c",
                  borderLeft: `5px solid ${color}`,
                  borderRadius: 8
                }}
              >
                <Crest name={name || "?"} color={color} size={28} />
                <span style={{ fontFamily: "Georgia, serif", fontSize: 14, color: "#f7efdb" }}>{name.trim() || "Your crew"}</span>
              </div>
              <div style={{ display: "flex", gap: 6, justifyContent: "flex-end" }}>
                <button type="button" onClick={() => setStarting(false)} style={ghostBtn}>
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={busy || !name.trim()}
                  onClick={() => act({ action: "start", name, color })}
                  style={{ ...goldBtn, padding: "6px 20px", ...dim(busy || !name.trim()) }}
                >
                  Start!
                </button>
              </div>
            </div>
          )}
        </Card>
      </div>
    );
  }

  // --------------------------------------------------------------- in a crew
  const crew = data.mine;
  const pending = crew.applications.length;
  const tabs: { key: typeof tab; label: string; note: string }[] = [
    { key: "overview", label: "Crew", note: `${crew.members.length} members` },
    { key: "bank", label: "Bank", note: gbp(crew.bank) },
    { key: "forum", label: "Forum", note: "Crew only" },
    { key: "perks", label: "Perks", note: `${(crew.perks ?? []).filter((p) => p.until && new Date(p.until).getTime() > Date.now()).length} on` },
    ...(crew.canManage
      ? [
          { key: "applications" as const, label: "Applications", note: pending > 0 ? `${pending} waiting` : "None waiting" },
          { key: "settings" as const, label: "Settings", note: "Run the crew" }
        ]
      : []),
    ...(crew.isLeader ? [{ key: "ledger" as const, label: "Ledger", note: "Boss only" }] : [])
  ];

  const tabBtn = (active: boolean): CSSProperties => ({
    padding: "6px 4px",
    fontSize: 13,
    lineHeight: 1.2,
    border: "1px solid #6b5d3a",
    borderRadius: 8,
    background: active ? "linear-gradient(180deg, #8a7038, #4d3d1c)" : "#17201c",
    borderColor: active ? "#b0904a" : "#6b5d3a",
    color: active ? "#f7efdb" : "#b7ad93",
    cursor: "pointer",
    fontFamily: "inherit",
    textShadow: active ? "0 1px 2px #000" : "none"
  });

  const body = (
    <>
      {!isApp && (
        <>
      {/* Crew header */}
      <div
        style={{
          marginBottom: 8,
          border: "1px solid #6b5d3a",
          borderLeft: `6px solid ${crew.color}`,
          borderRadius: 8,
          background: "linear-gradient(180deg, #26332d, #1b2520)",
          padding: "10px 10px 8px",
          boxShadow: "0 1px 6px rgba(0,0,0,.45)"
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <Crest name={crew.name} color={crew.color} size={40} />
          <div style={{ minWidth: 0 }}>
            <div style={{ fontFamily: "Georgia, serif", fontSize: 19, lineHeight: 1.15, color: "#f7efdb", textShadow: "0 1px 3px #000", overflowWrap: "anywhere" }}>
                            {crew.name}
            </div>
            <div style={sub}>
              Led by <strong style={{ color: "#e4c04d", fontWeight: 600 }}>{crew.leaderName}</strong>
            </div>
          </div>
        </div>
        <div style={{ display: "flex", gap: 5, marginTop: 8 }}>
          <Stat label="Members" value={`${crew.members.length}/${data.maxMembers}`} />
          <Stat label="Crew bank" value={gbp(crew.bank)} />
          <Stat label="Founded" value={new Date(crew.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "2-digit" })} />
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 4, marginBottom: 8 }}>
        {tabs.map((t) => (
          <button
                        key={t.key}
            type="button"
            onClick={() => {
              setTab(t.key);
              setError("");
              setMessage("");
              setConfirm("");
            }}
            style={tabBtn(tab === t.key)}
          >
            <div style={{ fontFamily: "Georgia, serif" }}>{t.label}</div>
            <div style={{ fontSize: 10, opacity: 0.75 }}>{t.note}</div>
          </button>
        ))}
      </div>
        </>
      )}
      {!isApp && notices}

      {!isApp && crew.lockUntil && (
        <div style={{ margin: "0 0 8px", padding: "6px 8px", borderRadius: 6, background: "#4a1f1a", border: "1px solid #b3403a", fontSize: 12.5, color: "#ffd9d2", textAlign: "center" }}>
          Lockdown. A member was shot dead. Nobody can join, leave or be moved. Money can still come out of the bank. For another {timerClock(Math.max(0, Math.ceil((new Date(crew.lockUntil).getTime() - Date.now()) / 1000)))}.
        </div>
      )}

      {tab === "forum" && isApp && (
        <ForumBoardApp key="CREW" embedded category="CREW" title={`${crew.name} Forum`} isAdmin={isAdmin} playerId={playerId} onBack={() => setTab("overview")} />
      )}
      {tab === "forum" && !isApp && (
        <ForumBoard
          key="CREW"
          category="CREW"
          title={`${crew.name} Forum`}
          isAdmin={isAdmin}
          playerId={playerId}
          leader={crew.isLeader}
        />
      )}
            {!isApp && tab === "overview" && (
        <>
          <Card title="About the crew">
            {crew.motto ? (
              <p style={{ margin: 0, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{crew.motto}</p>
            ) : (
              <p style={{ ...sub, margin: 0 }}>No crew description yet.</p>
            )}
            <div style={{ marginTop: 8 }}>
              <Link href={`/crew/${crew.id}`} style={{ color: "#e4c04d", fontSize: 12 }}>
                View the crew profile »
              </Link>
            </div>
          </Card>

          {crew.layers && (
            <Card title="Layers">
              <p style={{ ...sub, margin: "0 0 6px" }}>
                Four walls: members, then enforcers (up to {crew.layers.maxEnforcers ?? 6}), then the council (up to {crew.layers.maxCouncil}), then the boss. With layers up, nobody can shoot an enforcer until every member standing is dead, the council until the enforcers are dead too, or the boss until the council is dead as well. A shot at a protected man kills the shooter. If the boss is shot dead, the crew is gone. Betrayal: you can shoot the nearest manned rung above or below yours for 100 bullets, walls or no walls. If a rung is empty it is skipped, so with no enforcers or council a member can reach the boss. It always kills, but the crew kills you in the same moment. You must have been in the crew for 24 hours, and not under new-player protection.
              </p>
              <div style={{ fontSize: 13, color: crew.layers.state === "up" ? "#7fe08f" : crew.layers.state === "warming" ? "#e4c04d" : "#f09a8c" }}>
                {crew.layers.state === "up" && crew.layers.paidUntil
                  ? `Layers are UP. Paid until ${new Date(crew.layers.paidUntil).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}.`
                  : crew.layers.state === "warming" && crew.layers.startsAt
                    ? `Switched on. The walls go up in ${timerClock(Math.max(0, Math.ceil((new Date(crew.layers.startsAt).getTime() - Date.now()) / 1000)))}. Until then everyone is open to a shot.`
                    : "Layers are OFF. Everyone in the crew is open to a shot."}
              </div>
              <p style={{ ...sub, margin: "6px 0 0" }}>
                {gbp(crew.layers.fee)} comes out of the crew bank every hour the walls stand. If the bank can't pay, it goes into debt, up to £6,000,000. Nobody can take money out while it owes. Past that, the whole crew falls. Dead members, new recruits and members who have just come back (24 hours) and anyone under protection or in a safe house don't count towards a wall.
              </p>
              {crew.isLeader && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => act({ action: "layers", on: crew.layers?.state === "off" })}
                  style={{ ...(crew.layers.state === "off" ? goldBtn : ghostBtn), width: "100%", marginTop: 8, ...dim(busy) }}
                >
                  {crew.layers.state === "off" ? "Switch layers on" : crew.layers.state === "warming" ? "Cancel (free)" : "Switch layers off"}
                </button>
              )}
            </Card>
          )}

          <Card title={`Members (${crew.members.length})`}>
            <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 5 }}>
              {crew.members.map((m) => (
                <div
                  key={m.username}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    flexWrap: "wrap",
                    gap: 8,
                    padding: "5px 6px",
                    background: m.dead ? "rgba(120,20,16,.28)" : "rgba(0,0,0,.25)",
                    border: m.dead ? "1px solid #7a2a24" : "1px solid #3a3a2c",
                    borderRadius: 8
                  }}
                >
                  <Crest name={m.username} color={crew.color} size={26} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <Link href={`/profile/${encodeURIComponent(m.username)}`} style={{ color: m.dead ? "#e0584c" : "#f7efdb", textDecoration: "none", fontWeight: 600, fontSize: 13 }}>
                      {m.username}
                    </Link>
                    {m.dead && <span style={{ marginLeft: 6, fontSize: 10, color: "#e0584c" }}>dead</span>}
                    {m.role !== "member" && (
                      <span style={{ marginLeft: 6, padding: "0 5px", fontSize: 9, letterSpacing: 1, textTransform: "uppercase", color: m.role === "leader" ? "#2a1d05" : "#e4c04d", background: m.role === "leader" ? "#e4c04d" : "transparent", border: m.role === "leader" ? "0" : "1px solid #a08340", borderRadius: 8 }}>
                        {m.role === "leader" ? "Leader" : m.role === "enforcer" ? "Enforcer" : "Council"}
                      </span>
                    )}
                    <div style={sub}>
                      {m.rank} · gave {gbp(m.donated)}
                      {!m.dead && (m.wallIn ?? 0) > 0 ? ` · back on the wall in ${timerClock(m.wallIn ?? 0)}` : ""}
                      {m.askedToLeave ? " · asked to be let go" : ""}
                    </div>
                  </div>
                  {crew.isLeader && !m.isLeader && m.role !== "member" && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => act({ action: "demote", username: m.username })}
                                            style={{ ...ghostBtn, padding: "3px 9px", fontSize: 11, flexShrink: 0 }}
                    >
                      Demote
                    </button>
                  )}
                  {crew.isLeader && !m.isLeader && m.role !== "council" && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => act({ action: "promote", username: m.username })}
                      style={{ ...ghostBtn, padding: "3px 9px", fontSize: 11, flexShrink: 0 }}
                    >
                      {m.role === "enforcer" ? "To council" : "Enforcer"}
                    </button>
                  )}
                  {!m.dead && RUNG[crew.myRole ?? "member"] !== RUNG[m.role] && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => (confirm === `betray:${m.username}` ? act({ action: "betray", username: m.username }, () => setConfirm("")) : setConfirm(`betray:${m.username}`))}
                      style={{ ...ghostBtn, padding: "3px 9px", fontSize: 11, flexShrink: 0, borderColor: "#7a2a24", color: "#e0584c", ...(confirm === `betray:${m.username}` ? { background: "#4a1f1a", color: "#ffd9d2" } : {}) }}
                    >
                      {confirm === `betray:${m.username}` ? `Kill him, and die? ${crew.betrayCost ?? 100} bullets` : "Betray"}
                    </button>
                  )}
                  {crew.canManage && !m.isLeader && (crew.isLeader || m.role !== "council") && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => (confirm === `kick:${m.username}` ? act({ action: "kick", username: m.username }, () => setConfirm("")) : setConfirm(`kick:${m.username}`))}
                      style={{ ...ghostBtn, padding: "3px 9px", fontSize: 11, flexShrink: 0, ...(confirm === `kick:${m.username}` ? { borderColor: "#b3584c", color: "#f09a8c" } : {}) }}
                    >
                      {confirm === `kick:${m.username}` ? "Sure?" : "Remove"}
                    </button>
                  )}
                  {crew.canManage && m.askedToLeave && (crew.isLeader || m.role !== "council") && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => act({ action: "release", username: m.username })}
                      style={{ ...ghostBtn, padding: "3px 9px", fontSize: 11, flexShrink: 0, borderColor: "#a08340", color: "#e4c04d" }}
                    >
                      Let him go
                    </button>
                  )}
                  {crew.isLeader && !m.isLeader && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => (confirm === `hardkick:${m.username}` ? act({ action: "hardkick", username: m.username }, () => setConfirm("")) : setConfirm(`hardkick:${m.username}`))}
                      style={{ ...ghostBtn, padding: "3px 9px", fontSize: 11, flexShrink: 0, borderColor: "#7a2a24", color: "#e0584c", ...(confirm === `hardkick:${m.username}` ? { background: "#4a1f1a", color: "#ffd9d2" } : {}) }}
                    >
                      {confirm === `hardkick:${m.username}` ? "Strip him and throw him out? 1% health, all guns and protection gone" : "Hard kick"}
                    </button>
                  )}
                </div>
              ))}
                          </div>
          </Card>

          {!crew.isLeader && (
            <div style={{ textAlign: "center", marginTop: 4, display: "grid", gap: 6, justifyItems: "center" }}>
              <button
                type="button"
                disabled={busy}
                onClick={() => act({ action: crew.askedToLeave ? "cancelleave" : "askleave" })}
                style={{ ...ghostBtn, borderColor: "#a08340", color: "#e4c04d" }}
              >
                {crew.askedToLeave ? "Take back my request to leave" : "Ask to be let go"}
              </button>
              <div style={{ ...sub, maxWidth: 300 }}>
                {crew.askedToLeave
                  ? "The boss and council can see your request. If they let you go, you walk out clean."
                  : "If the boss or council agree, you walk out clean."}
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => (confirm === "leave" ? act({ action: "leave" }, () => setConfirm("")) : setConfirm("leave"))}
                style={{ ...ghostBtn, ...(confirm === "leave" ? { borderColor: "#b3584c", color: "#f09a8c" } : {}) }}
              >
                {confirm === "leave" ? "Press again: you lose all your guns and protection, and drop to 1% health" : "Leave the hard way"}
              </button>
            </div>
          )}
        </>
      )}

      {!isApp && tab === "bank" && (
        <>
          <Card title="Crew bank">
            <div style={{ textAlign: "center" }}>
              <div style={{ fontFamily: "Georgia, serif", fontSize: 24, color: "#e4c04d" }}>{gbp(crew.bank)}</div>
              <div style={sub}>You hold {gbp(data.money)} in cash.</div>
            </div>
          </Card>
          <Card>
            <input
              inputMode="numeric"
              placeholder="Amount (£)"
              value={commas(amount)}
              onChange={(e) => setAmount(e.target.value.replace(/\D/g, ""))}
              style={field}
            />
            <div style={{ display: "flex", gap: 6, marginTop: 8 }}>
              <button
                type="button"
                disabled={busy || !amount}
                onClick={() => act({ action: "donate", amount: Number(amount) }, () => setAmount(""))}
                style={{ ...goldBtn, flex: 1, ...dim(busy || !amount) }}
              >
                Donate
              </button>
              {crew.canManage && (
                <button
                  type="button"
                  disabled={busy || !amount}
                  onClick={() => act({ action: "withdraw", amount: Number(amount) }, () => setAmount(""))}
                  style={{ ...ghostBtn, flex: 1, ...dim(busy || !amount) }}
                >
                  Withdraw
                </button>
              )}
            </div>
            <p style={{ ...sub, margin: "8px 0 0" }}>Any member can put money in. Only the leader and council can take it out.</p>
          </Card>

          {crew.isLeader && (
            <Card title="Pay a member">
              <div style={{ display: "grid", gap: 6 }}>
                <select value={payTo} onChange={(e) => setPayTo(e.target.value)} style={field}>
                  <option value="">Choose a member</option>
                  {crew.members
                    .filter((m) => !m.isLeader)
                    .map((m) => (
                      <option key={m.username} value={m.username}>
                                                {m.username}
                      </option>
                    ))}
                </select>
                <input
                  inputMode="numeric"
                  placeholder="Amount (£)"
                  value={commas(payAmount)}
                  onChange={(e) => setPayAmount(e.target.value.replace(/\D/g, ""))}
                  style={field}
                />
                <button
                  type="button"
                  disabled={busy || !payTo || !payAmount}
                  onClick={() => act({ action: "pay", username: payTo, amount: Number(payAmount) }, () => setPayAmount(""))}
                  style={{ ...goldBtn, ...dim(busy || !payTo || !payAmount) }}
                >
                  Send from the crew bank
                </button>
                <button
                  type="button"
                  disabled={busy || !payAmount}
                  onClick={() => act({ action: "payall", amount: Number(payAmount) }, () => setPayAmount(""))}
                  style={{ ...ghostBtn, ...dim(busy || !payAmount) }}
                >
                  Send the same to every member
                </button>
                <p style={{ ...sub, margin: 0 }}>The game takes its usual 10% fee on money sent to a player. Sending to everyone is all or nothing: the bank must hold the amount for every living member, or nobody is paid. It shows in the ledger.</p>
              </div>
            </Card>
          )}

          {crew.canManage && (
            <Card title="Armoury">
              <div style={{ display: "grid", gap: 6 }}>
                <p style={{ ...sub, margin: 0 }}>Buy a gun or protection for a member out of the crew bank. They put it on straight away if it is better than what they wear.</p>
                <select
                  value={gearTo}
                  onChange={(e) => {
                    setGearTo(e.target.value);
                    setConfirm("");
                  }}
                  style={field}
                >
                  <option value="">Choose a member</option>
                  {crew.members.map((m) => (
                    <option key={m.username} value={m.username}>
                      {m.username}
                    </option>
                  ))}
                </select>
                {[...GUNS, ...PROTECTION]
                  .filter((i) => !i.gold && i.price > 0)
                  .map((i) => {
                    const id = `gear:${i.kind}:${i.key}`;
                    const off = busy || !gearTo || i.price > crew.bank;
                    return (
                      <div
                        key={id}
                        style={{ display: "flex", alignItems: "center", gap: 8, padding: "5px 6px", background: "rgba(0,0,0,.25)", border: "1px solid #3a3a2c", borderRadius: 8 }}
                      >
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: 13, color: "#f7efdb" }}>{i.name}</div>
                          <div style={sub}>
                            {gbp(i.price)} · {i.kind === "gun" ? `Attack ${i.value}, Strength ${i.strength ?? 0}` : `Protection ${i.value}`}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={off}
                                                    onClick={() =>
                            confirm === id
                              ? act({ action: "gear", kind: i.kind, key: i.key, username: gearTo }, () => setConfirm(""))
                              : setConfirm(id)
                          }
                          style={{ ...ghostBtn, padding: "3px 9px", fontSize: 11, flexShrink: 0, ...dim(off), ...(confirm === id ? { borderColor: "#b0904a", color: "#e4c04d" } : {}) }}
                        >
                          {confirm === id ? "Sure?" : "Buy"}
                        </button>
                      </div>
                    );
                  })}
              </div>
            </Card>
          )}
        </>
      )}

      {!isApp && tab === "perks" && (
        <>
          <Card title="Perk store">
              <p style={{ ...sub, margin: "0 0 6px" }}>Bought once from the crew bank for the whole crew. Each lasts 7 days and everyone in the crew gets it, including anyone who joins while it runs. Leave the crew and you lose it. Buying one that is running adds 7 more days.</p>
              {(crew.perks ?? []).map((p) => {
                const on = p.until && new Date(p.until).getTime() > Date.now();
                return (
                  <div key={p.key} style={{ borderTop: "1px solid #3a3a2c", paddingTop: 6, marginTop: 6 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 13 }}>
                      <strong>{p.name}</strong>
                      <span style={{ color: on ? "#7fe08f" : "#8f8873" }}>
                        {on ? `On until ${new Date(p.until!).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}` : "Off"}
                      </span>
                    </div>
                    <p style={{ ...sub, margin: "3px 0 0" }}>{p.text}</p>
                    {crew.canManage && (
                                          <button
                        type="button"
                        disabled={busy}
                        onClick={() => act({ action: "perk", key: p.key })}
                        style={{ ...goldBtn, width: "100%", marginTop: 6, ...dim(busy) }}
                      >
                        {on ? `Add 7 days (${gbp(p.price)})` : `Buy for 7 days (${gbp(p.price)})`}
                      </button>
                    )}
                  </div>
                );
              })}
            </Card>
        </>
      )}

      {tab === "ledger" && crew.isLeader && <CrewLedger />}

      {!isApp && tab === "applications" && crew.canManage && (
        <>
          {crew.applications.length === 0 ? (
            <Card>
              <span style={{ color: "#b7ad93" }}>No applications waiting.</span>
            </Card>
          ) : (
            crew.applications.map((a) => (
              <Card key={a.id}>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <Crest name={a.username} color={crew.color} size={26} />
                  <div>
                    <Link href={`/profile/${encodeURIComponent(a.username)}`} style={{ color: "#f7efdb", fontWeight: 700 }}>
                      {a.username}
                    </Link>
                    <div style={sub}>{a.rank}</div>
                  </div>
                </div>
                {crew.questions.length === 0 ? (
                  <div style={{ ...sub, marginTop: 6 }}>No questions were set.</div>
                ) : (
                  crew.questions.map((q, i) => (
                    <div key={i} style={{ marginTop: 6 }}>
                      <div style={{ ...sub, color: "#e4c04d" }}>{q}</div>
                      <div style={{ overflowWrap: "anywhere" }}>{a.answers[i] || "—"}</div>
                    </div>
                  ))
                )}
                <div style={{ display: "flex", gap: 6, marginTop: 10 }}>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => act({ action: "review", applicationId: a.id, accept: true })}
                    style={{ ...goldBtn, flex: 1, ...dim(busy) }}
                  >
                    Accept
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => act({ action: "review", applicationId: a.id, accept: false })}
                    style={{ ...ghostBtn, flex: 1, ...dim(busy) }}
                  >
                    Decline
                  </button>
                </div>
              </Card>
            ))
          )}
        </>
      )}

      {!isApp && tab === "settings" && crew.canManage && (
        <>
          <Card title="Crew settings">
            <div style={{ display: "grid", gap: 10 }}>
              <label style={{ display: "grid", gap: 3 }}>
                <strong style={{ fontSize: 12, color: "#e4c04d" }}>Crew description</strong>
                <textarea
                  rows={4}
                  maxLength={MAX_MOTTO_LENGTH}
                  value={motto}
                  onChange={(e) => setMotto(e.target.value)}
                  style={{ ...field, resize: "vertical" }}
                />
              </label>
              <div style={{ display: "grid", gap: 4 }}>
                <strong style={{ fontSize: 12, color: "#e4c04d" }}>Application questions</strong>
                <div style={sub}>Up to {MAX_QUESTIONS}. Leave them all empty to take applicants without questions.</div>
                {Array.from({ length: MAX_QUESTIONS }, (_, i) => (
                  <input
                    key={i}
                    value={questions[i] ?? ""}
                    maxLength={MAX_QUESTION_LENGTH}
                    placeholder={`Question ${i + 1}`}
                    onChange={(e) => {
                      const next = Array.from({ length: MAX_QUESTIONS }, (_, j) => questions[j] ?? "");
                      next[i] = e.target.value;
                      setQuestions(next);
                    }}
                    style={field}
                  />
                ))}
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => act({ action: "edit", motto, questions })}
                style={{ ...goldBtn, ...dim(busy) }}
              >
                Save
              </button>
            </div>
          </Card>

          {crew.isLeader && (
            <Card title="Crew tax">
              <div style={{ display: "grid", gap: 8 }}>
                <p style={{ ...sub, margin: 0 }}>
                  Take a share of every member's crime and organised crime winnings, paid straight into the crew bank. Now: {crew.tax ? `${crew.tax}%` : "off"}.
                </p>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 6 }}>
                  {[0, 5, 10, 15].map((n) => {
                    const on = (crew.tax ?? 0) === n;
                    return (
                      <button
                        key={n}
                        type="button"
                        disabled={busy || on}
                        onClick={() => act({ action: "tax", tax: n })}
                        style={{ ...goldBtn, ...(on ? {} : { opacity: 0.75 }), ...dim(busy) }}
                      >
                        {n === 0 ? "Off" : `${n}%`}
                      </button>
                    );
                  })}
                </div>
              </div>
            </Card>
          )}

          {crew.isLeader && (
            <Card title="Name and colour">
              <div style={{ display: "grid", gap: 10 }}>
                <p style={{ ...sub, margin: 0 }}>Each change costs {gbp(data.changeCost ?? 10000000)}, paid from your own cash.</p>
                <div style={{ display: "grid", gap: 4 }}>
                  <strong style={{ fontSize: 12, color: "#e4c04d" }}>Crew name</strong>
                  <input value={newName} maxLength={24} placeholder={crew.name} onChange={(e) => setNewName(e.target.value)} style={field} />
                                    <button
                    type="button"
                    disabled={busy || !newName.trim() || newName.trim() === crew.name}
                    onClick={() => act({ action: "rename", name: newName }, () => setNewName(""))}
                    style={{ ...goldBtn, ...dim(busy || !newName.trim() || newName.trim() === crew.name) }}
                  >
                    Change name ({gbp(data.changeCost ?? 10000000)})
                  </button>
                </div>
                <div style={{ display: "grid", gap: 4 }}>
                  <strong style={{ fontSize: 12, color: "#e4c04d" }}>Crew colour</strong>
                  <Swatches value={setColour} onPick={setSetColour} taken={data.crews.filter((c) => c.id !== crew.id).map((c) => c.color)} />
                  <button
                    type="button"
                    disabled={busy || setColour === crew.color}
                    onClick={() => act({ action: "recolour", color: setColour })}
                    style={{ ...goldBtn, ...dim(busy || setColour === crew.color) }}
                  >
                    Change colour ({gbp(data.changeCost ?? 10000000)})
                  </button>
                </div>
              </div>
            </Card>
          )}

          {crew.isLeader && (
            <Card title="Hand over the crew">
              <div style={{ display: "grid", gap: 8 }}>
                <p style={{ ...sub, margin: 0 }}>Make a council member the new leader. You stay on as council.</p>
                {crew.members.some((m) => m.role === "council") ? (
                  <>
                    <select
                      value={giveTo}
                      onChange={(e) => {
                        setGiveTo(e.target.value);
                        setConfirm("");
                      }}
                      style={field}
                    >
                      <option value="">Choose a council member</option>
                      {crew.members
                        .filter((m) => m.role === "council")
                        .map((m) => (
                          <option key={m.username} value={m.username}>
                            {m.username}
                          </option>
                        ))}
                    </select>
                    <button
                      type="button"
                      disabled={busy || !giveTo}
                      onClick={() =>
                        confirm === "give"
                          ? act({ action: "transfer", username: giveTo }, () => {
                              setConfirm("");
                              setGiveTo("");
                              setTab("overview");
                            })
                          : setConfirm("give")
                      }
                      style={{ ...ghostBtn, ...dim(busy || !giveTo), ...(confirm === "give" ? { borderColor: "#b3584c", color: "#f09a8c" } : {}) }}
                    >
                      {confirm === "give" ? "Press again to hand over" : "Hand over the crew"}
                    </button>
                  </>
                ) : (
                  <p style={{ ...sub, margin: 0, color: "#e4c04d" }}>Promote a member to the council first.</p>
                )}
              </div>
            </Card>
          )}

          {crew.isLeader && (
          <Card title="Disband">
            <div style={{ textAlign: "center" }}>
                            <p style={{ ...sub, margin: "0 0 8px" }}>Disbanding ends the crew for everyone. What is left in the crew bank comes to you.</p>
              <button
                type="button"
                disabled={busy}
                onClick={() => (confirm === "disband" ? act({ action: "disband" }, () => setConfirm("")) : setConfirm("disband"))}
                style={{ ...ghostBtn, borderColor: "#b3584c", color: "#f09a8c" }}
              >
                {confirm === "disband" ? "Press again to disband" : "Disband crew"}
              </button>
            </div>
          </Card>
          )}
        </>
      )}
    </>
  );

  return isApp ? (
    <CrewApp crew={crew} data={data} tab={tab} setTab={setTab} busy={busy} act={act} error={error} message={message}>
      {body}
    </CrewApp>
  ) : (
    <div style={wrap}>{body}</div>
  );
}
