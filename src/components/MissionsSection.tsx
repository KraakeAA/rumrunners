"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { useGame } from "@/components/GameContext";
import Cutscene, { Portrait } from "@/components/Cutscene";
import RankFilm, { missionFilmSrcs } from "@/components/RankFilm";
import { CONTACTS, MISSIONS, missionByNumber, type ContactKey, type Line, type Mission } from "@/lib/missions";
import { timerClock } from "@/lib/timers";

// Missions: 13 story jobs played one after another (see src/lib/missions.ts).
// Each one opens with a cutscene, has objectives that use the rest of the game, and closes with a cutscene and a reward.

type Prisoner = { name: string; username: string; security: number; freed: boolean; chance: number };
type Obj = {
  i: number;
  text: string;
  have: number;
  need: number;
  done: boolean;
  action: "pay" | "deliver" | "jailbreak" | "boss" | "debts" | null;
  paid?: boolean; // debts: Nell's £1,500 has been paid
  retryIn?: number; // debts: seconds left before another try after a wrong pick
  accounts?: { id: string; name: string; due: number; location: string; prompt: string; choices: string[]; collected: boolean }[];
  payTo?: string; // the bank name to send a payment to, e.g. Solly_Brandt
  amount?: number;
  inBoot?: number;
  here?: boolean;
  hasCar?: boolean;
  city?: string;
  prisoners?: Prisoner[];
  name?: string;
  username?: string; // the boss's account name, e.g. Knuckles_Malone
  hp?: number;
  maxHp?: number;
  bullets?: number;
};
type View = {
  mission: number;
  finished: boolean;
  ending: "custody" | "revenge" | null;
  current: { n: number; active: boolean; readyIn: number; allDone: boolean; objectives: Obj[] } | null;
  player: { money: number; bullets: number; health: number; city: string; jailed: number; firepower: number; protection: number };
};
type Reward = { cash: number; xp: number; items: string[]; car: string | null };
// A mission scene plays as a film if there is one for it (film: the files to try), otherwise as the typed scene.
type Scene = { lines: Line[]; scene: string; label: string; title: string; then?: () => void; film?: string[]; typed?: boolean };

const GOLD = "#e4c04d";
const n = (v: number) => Math.floor(v).toLocaleString("en-GB");
const bar: CSSProperties = {
  padding: "6px 8px",
  textAlign: "center",
  fontFamily: "Georgia, serif",
  fontSize: 15,
  color: "#f7efdb",
  background: "linear-gradient(180deg, #8a7038, #4d3d1c)",
  border: "1px solid #b0904a",
  borderRadius: 9,
  textShadow: "0 1px 2px #000"
};
const card: CSSProperties = {
  marginTop: 8,
  borderRadius: 10,
  border: "1px solid #3d4a41",
  background: "linear-gradient(180deg, #1d2823, #151d19)",
  boxShadow: "0 2px 8px rgba(0,0,0,0.35)",
  color: "#f1e8d3",
  overflow: "hidden"
};
const goldBtn = (on = true): CSSProperties => ({
  padding: "9px 22px",
  borderRadius: 999,
  border: on ? "1px solid #f4d77a" : "1px solid #4a4d4a",
  background: on ? "linear-gradient(180deg, #fbe58a 0%, #e4b93c 45%, #b98a16 100%)" : "linear-gradient(180deg, #3a3d3b, #2a2d2b)",
  color: on ? "#3a2a00" : "#8d8a7c",
  fontWeight: 700,
  fontSize: 14,
  cursor: on ? "pointer" : "default",
  boxShadow: on ? "0 0 12px rgba(244,215,122,0.45)" : "none"
});
const smallBtn = (on = true): CSSProperties => ({
  padding: "5px 12px",
  borderRadius: 999,
  border: `1px solid ${on ? "#b0904a" : "#3d4a41"}`,
  background: on ? "linear-gradient(180deg, #8a7038, #4d3d1c)" : "#1a221e",
  color: on ? "#f7efdb" : "#6f6a5c",
  fontSize: 12,
  fontWeight: 600,
  cursor: on ? "pointer" : "default",
  whiteSpace: "nowrap"
});

function Progress({ have, need, colour = GOLD }: { have: number; need: number; colour?: string }) {
  const pct = need > 0 ? Math.min(100, (have / need) * 100) : 0;
  return (
    <div style={{ height: 6, borderRadius: 3, background: "#0e1411", border: "1px solid #2a342d", overflow: "hidden", marginTop: 5 }}>
      <div style={{ width: `${pct}%`, height: "100%", background: `linear-gradient(90deg, ${colour}, #fbe58a)`, transition: "width 0.5s" }} />
    </div>
  );
}

// The people you've met: everyone in the missions you've finished, and whoever gives you the current one.
function contactsMet(current: number): ContactKey[] {
  const seen: ContactKey[] = [];
  const add = (k: Line["who"]) => {
    if (k !== "narrator" && k !== "you" && !seen.includes(k)) seen.push(k);
  };
  for (const m of MISSIONS) {
    if (m.n < current) [...m.intro, ...m.outro].forEach((l) => add(l.who));
    else if (m.n === current) add(m.contact);
  }
  return seen;
}

export default function MissionsSection() {
  const g = useGame();
  const [view, setView] = useState<View | null>(null);
  const [loadedAt, setLoadedAt] = useState(Date.now());
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [good, setGood] = useState(false);
  const [scene, setScene] = useState<Scene | null>(null);
  const [reward, setReward] = useState<Reward | null>(null);
  const [talk, setTalk] = useState<{ who: ContactKey; line: string } | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  // How the last mission ends, picked before it is finished.
  const [endPick, setEndPick] = useState<"custody" | "revenge" | null>(null);
  const [, setTick] = useState(0);
  const talkIdx = useRef<Record<string, number>>({});
  const { setMoney, setBullets, refresh } = g;

  const apply = useCallback(
    (v: View | null) => {
      if (!v) return;
      setView(v);
      setLoadedAt(Date.now());
      setMoney(v.player.money);
      setBullets(v.player.bullets);
    },
    [setMoney, setBullets]
  );

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/missions", { cache: "no-store" });
      if (r.ok) apply(await r.json());
    } catch {
      /* keep what is on screen */
    }
  }, [apply]);

  useEffect(() => {
    load();
    const a = window.setInterval(() => setTick((t) => t + 1), 1000);
    const b = window.setInterval(() => {
      if (!document.hidden) load();
    }, 30000);
    return () => {
      window.clearInterval(a);
      window.clearInterval(b);
    };
  }, [load]);

  async function act(payload: Record<string, unknown>) {
    setBusy(true);
    setMsg("");
    try {
      const r = await fetch("/api/missions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) {
        setGood(false);
        setMsg(String(j.error ?? "That did not work."));
        return null;
      }
      apply(j.view);
      setGood(!j.caught && !j.miss);
      setMsg(String(j.message ?? ""));
      if (j.caught) refresh();
      return j;
    } catch {
      setGood(false);
      setMsg("Could not reach the server.");
      return null;
    } finally {
      setBusy(false);
    }
  }

  // Jack (a man) or Evie (a woman): their own lines play for them, and the other's are skipped.
  const lead = g.gender === "woman" ? "evie" : "jack";
  const play = (m: Mission, which: "intro" | "outro", then?: () => void, ending?: "custody" | "revenge" | null) =>
    setScene({
      lines: m[which].filter((l) => (!l.lead || l.lead === lead) && (!l.end || l.end === ending)),
      scene: m.scene,
      label: `Mission ${m.n}`,
      title: m.title,
      then,
      film: missionFilmSrcs(m.n, which, g.gender, which === "outro" && m.n === 13 ? ending ?? "revenge" : undefined)
    });

  function takeJob(m: Mission) {
    play(m, "intro", () => act({ action: "start" }));
  }

  async function finishJob(m: Mission) {
    if (m.n === 13 && !endPick) {
      setGood(false);
      setMsg("Choose how it ends first.");
      return;
    }
    const j = await act({ action: "claim", ending: m.n === 13 ? endPick : undefined });
    if (!j?.reward) return;
    refresh();
    play(m, "outro", () => setReward(j.reward as Reward), m.n === 13 ? endPick : undefined);
  }

  function chat(who: ContactKey) {
    const lines = CONTACTS[who].chatter;
    const next = ((talkIdx.current[who] ?? Math.floor(Math.random() * lines.length)) + 1) % lines.length;
    talkIdx.current[who] = next;
    setTalk({ who, line: lines[next] });
  }

  if (!view) {
    return (
      <div style={{ width: "100%", maxWidth: 560, margin: "0 auto" }}>
        <div style={bar}>Missions</div>
        <p style={{ textAlign: "center", color: "#9c927a" }}>Loading…</p>
      </div>
    );
  }
    const spent = Math.floor((Date.now() - loadedAt) / 1000);
  const cur = view.current;
  const m = cur ? missionByNumber(cur.n) : undefined;
  const readyIn = cur ? Math.max(0, cur.readyIn - spent) : 0;
  const contact = m ? CONTACTS[m.contact] : null;
  const met = contactsMet(view.finished ? MISSIONS.length + 1 : view.mission);
  const p = view.player;
  const chosen = picked !== null ? missionByNumber(picked) : undefined;

  return (
    <div style={{ width: "100%", maxWidth: 560, margin: "0 auto", minWidth: 0 }}>
      <style>{`
        @keyframes rrGlow { 0%, 100% { box-shadow: 0 0 0 0 rgba(228,192,77,0.0); } 50% { box-shadow: 0 0 12px 2px rgba(228,192,77,0.55); } }
        @keyframes rrShake { 0%, 100% { transform: none; } 20% { transform: translate(-4px, 2px); } 40% { transform: translate(4px, -2px); } 60% { transform: translate(-3px, -1px); } 80% { transform: translate(3px, 1px); } }
        @keyframes rrFlash { 0% { opacity: 0.85; } 100% { opacity: 0; } }
        @keyframes rrPop { 0% { transform: scale(0.8); opacity: 0; } 60% { transform: scale(1.04); opacity: 1; } 100% { transform: scale(1); } }
      `}</style>

      <div style={{ ...bar, borderRadius: "9px 9px 0 0" }}>Missions</div>
      <div style={{ padding: "6px 10px", fontSize: 12.5, lineHeight: 1.5, color: "#c9bfa6", background: "#1f2a25", border: "1px solid #6b5d3a", borderTop: 0, borderRadius: "0 0 9px 9px" }}>
        Thirteen jobs, one story: from the gutters of Wapping to the head of the table. Finish a mission to unlock the next.
      </div>

      {/* The road: one stop per mission */}
      <div style={{ display: "flex", gap: 6, overflowX: "auto", padding: "10px 2px 6px", WebkitOverflowScrolling: "touch" }}>
        {MISSIONS.map((x) => {
          const done = x.n < view.mission;
          const now = x.n === view.mission;
          return (
            <button
              key={x.n}
              type="button"
              onClick={() => (done ? setPicked(picked === x.n ? null : x.n) : undefined)}
              title={done || now ? x.title : "Locked"}
              style={{
                flexShrink: 0,
                width: 46,
                height: 46,
                borderRadius: "50%",
                border: now ? `2px solid ${GOLD}` : done ? "2px solid #8a7038" : "1px solid #3d4a41",
                background: done ? "radial-gradient(circle at 40% 30%, #6f5b2c, #2a2210)" : now ? "radial-gradient(circle at 40% 30%, #4d3d1c, #1a1410)" : "#121815",
                color: done ? "#f7efdb" : now ? GOLD : "#4f5650",
                fontFamily: "Georgia, serif",
                fontSize: 15,
                cursor: done ? "pointer" : "default",
                animation: now ? "rrGlow 2s infinite" : "none",
                outline: picked === x.n ? `2px solid ${GOLD}` : "none"
              }}
            >
              {done ? "✓" : now ? x.n : "🔒"}
            </button>
          );
        })}
      </div>

      {/* A finished mission: watch its scenes again */}
      {chosen && (
        <div style={{ ...card, padding: 10, display: "flex", alignItems: "center", gap: 10, animation: "rrPop 0.3s" }}>
          <Portrait who={chosen.contact} size={44} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 11, color: "#9c927a", letterSpacing: 1, textTransform: "uppercase" }}>Mission {chosen.n} · done</div>
            <div style={{ fontFamily: "Georgia, serif", fontSize: 15 }}>{chosen.title}</div>
          </div>
          <button type="button" style={smallBtn()} onClick={() => play(chosen, "intro")}>
            Start ▶
          </button>
          <button type="button" style={smallBtn()} onClick={() => play(chosen, "outro", undefined, view.ending)}>
            End ▶
          </button>
        </div>
      )}

      {msg && (
        <p className="notice" style={{ margin: "8px 0 0", color: good ? "#7fe08f" : "#f09a8c" }}>
          {msg}
        </p>
      )}

      {/* Every mission done */}
      {view.finished && (
        <div style={{ ...card, padding: 16, textAlign: "center" }}>
          <div style={{ fontSize: 34 }}>👑</div>
          <div style={{ fontFamily: "Georgia, serif", fontSize: 20, color: GOLD, marginTop: 4 }}>London is yours</div>
          <p style={{ fontSize: 13, color: "#c9bfa6", margin: "8px 0 0" }}>
            You've finished all 13 missions. Tap any tick above to watch its scenes again.
          </p>
        </div>
      )}

      {/* The current mission */}
      {m && contact && cur && (
        <div style={card}>
          <div style={{ position: "relative", height: 110, background: `#111 url(${m.scene}) center / cover no-repeat` }}>
            <div style={{ position: "absolute", inset: 0, background: "linear-gradient(180deg, rgba(0,0,0,0.15), rgba(16,22,19,0.95))" }} />
            <div style={{ position: "absolute", left: 12, bottom: 8, right: 12 }}>
              <div style={{ fontSize: 11, letterSpacing: 3, color: GOLD, textTransform: "uppercase" }}>
                Mission {m.n} of {MISSIONS.length} · {m.city}
              </div>
              <div style={{ fontFamily: "Georgia, serif", fontSize: 22, color: "#f7efdb", textShadow: "0 2px 6px #000" }}>{m.title}</div>
            </div>
          </div>

          {/* Who gives the job */}
          <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 12px 0" }}>
            <Portrait who={m.contact} size={54} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontFamily: "Georgia, serif", fontSize: 15 }}>{contact.name}</div>
              <div style={{ fontSize: 11, color: "#9c927a" }}>{contact.title}</div>
            </div>
            <button type="button" style={smallBtn()} onClick={() => chat(m.contact)}>
              💬 Talk
            </button>
          </div>
          {talk && talk.who === m.contact && (
            <div style={{ margin: "8px 12px 0", padding: "8px 10px", borderRadius: 8, background: "#0e1411", border: "1px solid #3d4a41", fontFamily: "Georgia, serif", fontSize: 13.5, fontStyle: "italic", color: "#e9dfc6", animation: "rrPop 0.3s" }}>
              “{talk.line}”
            </div>
          )}
          <p style={{ margin: "10px 12px 0", fontSize: 13, lineHeight: 1.5, color: "#c9bfa6" }}>{m.brief}</p>
                    {/* Not started yet */}
          {!cur.active && (
            <div style={{ padding: 12, textAlign: "center" }}>
              {readyIn > 0 ? (
                <>
                  <div style={{ fontSize: 12, color: "#9c927a" }}>{contact.name.split(" ")[0]} isn't ready for you yet. Lie low for</div>
                  <div style={{ fontFamily: "Georgia, serif", fontSize: 26, color: GOLD, marginTop: 2 }}>{timerClock(readyIn)}</div>
                </>
              ) : (
                <button type="button" disabled={busy} style={goldBtn(!busy)} onClick={() => takeJob(m)}>
                  Take the job ▶
                </button>
              )}
              <RewardLine m={m} />
            </div>
          )}
                    {/* Under way */}
          {cur.active && (
            <div style={{ padding: "10px 12px 12px" }}>
              <div style={{ fontSize: 11, letterSpacing: 2, color: "#9c927a", textTransform: "uppercase", marginBottom: 4 }}>Objectives</div>
              {cur.objectives.map((o) => (
                <div key={o.i} style={{ padding: "8px 10px", marginTop: 6, borderRadius: 8, background: o.done ? "rgba(47,93,58,0.25)" : "#121815", border: `1px solid ${o.done ? "#2f5d3a" : "#2a342d"}` }}>
                  <div style={{ display: "flex", gap: 8, alignItems: "flex-start" }}>
                    <span style={{ width: 18, height: 18, borderRadius: "50%", flexShrink: 0, display: "grid", placeItems: "center", fontSize: 11, background: o.done ? "#2f8a4a" : "#0e1411", border: `1px solid ${o.done ? "#4fbf6f" : "#3d4a41"}`, color: "#fff", marginTop: 1 }}>
                      {o.done ? "✓" : ""}
                    </span>
                    <div style={{ flex: 1, minWidth: 0, fontSize: 13.5, lineHeight: 1.4, color: o.done ? "#a9d8b4" : "#f1e8d3" }}>{o.text}</div>
                    {o.need > 1 && o.action !== "boss" && (
                      <span style={{ fontSize: 12, color: o.done ? "#7fe08f" : GOLD, whiteSpace: "nowrap" }}>
                        {n(o.have)}/{n(o.need)}
                      </span>
                    )}
                  </div>
                  {o.need > 1 && o.action !== "boss" && o.action !== "jailbreak" && !o.done && <Progress have={o.have} need={o.need} />}

                  {/* Pay */}
                  {o.action === "pay" && !o.done && (
                    <div style={{ marginTop: 8 }}>
                      <div style={{ fontSize: 11, color: "#c9bfa6", marginBottom: 6 }}>
                        Open Send Money at the Local Bank and send £{n(o.amount ?? 0)} to <b style={{ color: GOLD }}>{o.payTo}</b>. It comes out of your cash
                        (you have £{n(p.money)}), and ticks off here as soon as it lands.
                      </div>
                      <button type="button" style={smallBtn(true)} onClick={() => g.go("Local Bank")}>
                        Go to the Local Bank
                      </button>
                    </div>
                  )}

                  {/* Debts (Mission 2) */}
                  {o.action === "debts" && !o.done && o.accounts && (
                    <div style={{ marginTop: 8 }}>
                      <div style={{ fontSize: 11, color: "#c9bfa6", marginBottom: 6, lineHeight: 1.45 }}>
                        How it works: {o.paid ? "✓" : "1."} send Solly the £1,500 at the Local Bank (it clears Nell's account), {o.here ? "✓" : "2."} be in {o.city}, then 3. take the debtors one at a time, top to bottom, and pick what you would say.
                        Only one choice works on each. A wrong pick costs nothing, but you wait before the next try.
                      </div>
                      {(o.retryIn ?? 0) - spent > 0 && (
                        <div style={{ margin: "0 0 6px", padding: "6px 8px", borderRadius: 6, background: "#4a1f1a", border: "1px solid #b3403a", fontSize: 12.5, color: "#ffd9d2", textAlign: "center" }}>
                          You chose wrong. Wait a bit before trying again: {timerClock(Math.max(0, (o.retryIn ?? 0) - spent))}
                        </div>
                      )}
                      {o.accounts.map((a) => {
                        const turn = o.accounts?.find((x) => !x.collected)?.id === a.id;
                        return (
                        <div key={a.id} style={{ marginTop: 6, padding: "6px 8px", borderRadius: 6, background: "#0e1411", border: "1px solid #2a342d", opacity: a.collected ? 0.6 : turn ? 1 : 0.45 }}>
                          <div style={{ fontSize: 12.5, color: a.collected ? "#a9d8b4" : GOLD }}>
                            {a.collected ? "✓ " : ""}
                            {a.name} · £{n(a.due)} · {a.location}
                          </div>
                          {!a.collected && !turn && <div style={{ fontSize: 11, color: "#9c927a", marginTop: 2 }}>Locked. Collect the one above first.</div>}
                          {!a.collected && turn && (
                            <>
                              <div style={{ fontSize: 12, color: "#c9bfa6", margin: "3px 0 5px", lineHeight: 1.4 }}>{a.prompt}</div>
                              <div style={{ display: "flex", flexWrap: "wrap", gap: 5 }}>
                                {a.choices.map((label, ci) => (
                                  <button key={ci} type="button" disabled={busy || !o.paid || !o.here || (o.retryIn ?? 0) - spent > 0} style={smallBtn(!busy && !!o.paid && !!o.here && (o.retryIn ?? 0) - spent <= 0)} onClick={() => act({ action: "debts", i: o.i, id: a.id, choice: ci })}>
                                    {label}
                                  </button>
                                ))}
                              </div>
                            </>
                          )}
                        </div>
                        );
                      })}
                    </div>
                  )}
                                    {/* Deliver */}
                  {o.action === "deliver" && !o.done && (
                    <div style={{ marginTop: 8, display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <button type="button" disabled={busy || !o.here} style={smallBtn(!busy && !!o.here)} onClick={() => act({ action: "deliver", i: o.i })}>
                        Hand over the crates
                      </button>
                      <span style={{ fontSize: 11, color: "#9c927a" }}>
                        {!o.here ? `Drive to ${o.city} with the crates in your boot.` : !o.hasCar ? "You need your equipped car here." : `In your boot here: ${o.inBoot ?? 0}.`}
                      </span>
                    </div>
                  )}

                  {/* Jailbreak */}
                  {o.action === "jailbreak" && o.prisoners && (
                    <div style={{ marginTop: 8 }}>
                      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
                        {o.prisoners.map((pr) => (
                          <div key={pr.name} style={{ padding: 8, borderRadius: 8, background: pr.freed ? "rgba(47,93,58,0.3)" : "repeating-linear-gradient(90deg, #0e1411 0 10px, #1a221e 10px 12px)", border: `1px solid ${pr.freed ? "#2f5d3a" : "#3d4a41"}`, textAlign: "center" }}>
                            <div style={{ fontFamily: "Georgia, serif", fontSize: 13, overflowWrap: "anywhere" }}>{pr.username}</div>
                            <div style={{ fontSize: 11, color: "#9c927a", margin: "2px 0 4px" }}>
                              Security {"■".repeat(pr.security)}
                              {"□".repeat(5 - pr.security)}
                            </div>
                            {pr.freed ? (
                              <span style={{ fontSize: 12, color: "#7fe08f" }}>Free ✓</span>
                            ) : (
                              <span style={{ fontSize: 11, color: "#c9bfa6" }}>Bust chance {pr.chance}%</span>
                            )}
                          </div>
                        ))}
                      </div>
                      {!o.done && (
                        <div style={{ marginTop: 8, textAlign: "center" }}>
                          <div style={{ fontSize: 11, color: "#c9bfa6", marginBottom: 6 }}>
                            {p.jailed > 0
                              ? `You're locked up yourself for ${timerClock(Math.max(0, p.jailed - spent))}.`
                              : !o.here
                                ? `They're in ${o.city}. Get yourself there, then bust them from the Jail page. Only you can see them in the list.`
                                : "They're in the Jail list now. Only you can see them. Get caught and you'll be the one behind bars."}
                          </div>
                          <button type="button" style={smallBtn(true)} onClick={() => g.go("Jail")}>
                            Go to the Jail
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Shoot-out: done from the Whack page */}
                  {o.action === "boss" && (
                    <div style={{ marginTop: 8, padding: 10, borderRadius: 8, background: "radial-gradient(circle at 50% 0%, #3a1512, #120a09)", border: "1px solid #5d2a22" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12 }}>
                        <strong style={{ fontFamily: "Georgia, serif", fontSize: 14 }}>{o.username ?? o.name}</strong>
                        <span style={{ color: "#f09a8c" }}>
                          {n(o.hp ?? 0)} / {n(o.maxHp ?? 0)}
                        </span>
                      </div>
                      <Progress have={o.hp ?? 0} need={o.maxHp ?? 1} colour="#b3261e" />
                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginTop: 8 }}>
                        <span>You</span>
                        <span style={{ color: p.health < 30 ? "#f09a8c" : "#7fe08f" }}>{p.health} / 100</span>
                      </div>
                      <Progress have={p.health} need={100} colour="#2f8a4a" />
                      <div style={{ fontSize: 11, color: "#c9a89a", marginTop: 8 }}>
                        Gun attack {p.firepower} · Protection {p.protection} · Bullets {n(p.bullets)} · {n(o.bullets ?? 0)} a round
                      </div>
                      {!o.done && (
                        <div style={{ marginTop: 10, textAlign: "center" }}>
                          <div style={{ fontSize: 11, color: "#c9a89a", marginBottom: 6 }}>
                            {!o.here
                              ? `${o.username ?? o.name} is in ${o.city}. Get there, then open fire from the Whack page. No detective needed.`
                              : `${o.username ?? o.name} is waiting for you on the Whack page. No detective needed.`}
                          </div>
                          <button type="button" style={smallBtn(true)} onClick={() => g.go("Whack")}>
                            Go to Whack
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}

              <div style={{ marginTop: 12, textAlign: "center" }}>
                {m.n === 13 && cur.allDone && (
                  <div style={{ marginBottom: 10 }}>
                    <div style={{ fontSize: 12.5, color: "#c9bfa6", marginBottom: 6 }}>Blackwood is beaten. How does it end? This can't be changed.</div>
                    <div style={{ display: "flex", gap: 8, justifyContent: "center" }}>
                      {([["custody", "Take him in"], ["revenge", "Settle it here"]] as const).map(([k, label]) => (
                        <button key={k} type="button" disabled={busy} onClick={() => setEndPick(k)} style={{ ...smallBtn(), outline: endPick === k ? `2px solid ${GOLD}` : "none", color: endPick === k ? GOLD : "#f7efdb" }}>
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                <button type="button" disabled={busy || !cur.allDone || (m.n === 13 && !endPick)} style={goldBtn(!busy && cur.allDone && (m.n !== 13 || !!endPick))} onClick={() => finishJob(m)}>
                  {cur.allDone ? "Finish the mission ★" : "Finish the mission"}
                </button>
                <RewardLine m={m} />
                <button type="button" onClick={() => play(m, "intro")} style={{ marginTop: 6, background: "none", border: 0, color: GOLD, fontSize: 12, textDecoration: "underline", cursor: "pointer" }}>
                  Watch the briefing again
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* The people you've met */}
      {met.length > 0 && (
        <>
          <div style={{ ...bar, marginTop: 12, fontSize: 13 }}>Your contacts</div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: 6, marginTop: 6 }}>
            {met.map((k) => {
              const c = CONTACTS[k];
              return (
                <button
                  key={k}
                  type="button"
                  onClick={() => chat(k)}
                  style={{ display: "flex", alignItems: "center", gap: 8, padding: 8, borderRadius: 8, border: talk?.who === k ? `1px solid ${GOLD}` : "1px solid #3d4a41", background: "#151d19", color: "#f1e8d3", textAlign: "left", cursor: "pointer" }}
                >
                  <Portrait who={k} size={38} ring={false} />
                  <span style={{ minWidth: 0 }}>
                    <span style={{ display: "block", fontFamily: "Georgia, serif", fontSize: 13 }}>{c.name}</span>
                    <span style={{ display: "block", fontSize: 10.5, color: "#9c927a" }}>{c.city}</span>
                  </span>
                </button>
              );
            })}
          </div>
          {talk && (!m || talk.who !== m.contact) && (
            <div style={{ ...card, padding: 10, display: "flex", gap: 10, alignItems: "center", animation: "rrPop 0.3s" }}>
              <Portrait who={talk.who} size={44} />
              <div style={{ fontFamily: "Georgia, serif", fontSize: 13.5, fontStyle: "italic", color: "#e9dfc6" }}>“{talk.line}”</div>
            </div>
          )}
        </>
      )}

      {scene && scene.film && !scene.typed && (
        <RankFilm
          key={scene.film.join("|")}
          srcs={scene.film}
          onMissing={() => setScene((sc) => (sc ? { ...sc, typed: true } : sc))}
          onDone={() => {
            const then = scene.then;
            setScene(null);
            if (then) then();
          }}
        />
      )}

      {scene && (!scene.film || scene.typed) && (
        <Cutscene
          lines={scene.lines}
          scene={scene.scene}
          label={scene.label}
          title={scene.title}
          onDone={() => {
            const then = scene.then;
            setScene(null);
            if (then) then();
          }}
        />
      )}

      {/* The pay-out */}
      {reward && (
        <div onClick={() => setReward(null)} style={{ position: "fixed", inset: 0, zIndex: 2500, background: "rgba(0,0,0,0.8)", display: "grid", placeItems: "center", padding: 16 }}>
          <div onClick={(e) => e.stopPropagation()} style={{ width: "100%", maxWidth: 360, borderRadius: 14, border: `1px solid ${GOLD}`, background: "linear-gradient(180deg, #2a2210, #120e08)", padding: 18, textAlign: "center", animation: "rrPop 0.45s", boxShadow: "0 0 40px rgba(228,192,77,0.35)" }}>
            <div style={{ fontSize: 12, letterSpacing: 4, color: GOLD, textTransform: "uppercase" }}>Mission complete</div>
            <div style={{ fontFamily: "Georgia, serif", fontSize: 26, color: "#f7efdb", margin: "6px 0 12px" }}>Your cut</div>
            <div style={{ display: "grid", gap: 6, fontSize: 15 }}>
              <div>💷 £{n(reward.cash)}</div>
              <div>⭐ {n(reward.xp)} XP</div>
              {reward.items.map((it) => (
                <div key={it}>🎁 {it}</div>
              ))}
              {reward.car && <div style={{ color: GOLD, fontWeight: 700 }}>🚗 {reward.car}</div>}
            </div>
            <button type="button" style={{ ...goldBtn(), marginTop: 16 }} onClick={() => setReward(null)}>
              Lovely
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

const ITEM_WORDS: Record<string, [string, string]> = {
  cigarette: ["cigarette", "cigarettes"],
  coffee: ["strong coffee", "strong coffees"],
  beer: ["pint of beer", "pints of beer"],
  joint: ["joint", "joints"],
  ticket: ["railway pass", "railway passes"],
  lootbox: ["loot box", "loot boxes"]
};

function RewardLine({ m }: { m: Mission }) {
  const parts = [`£${n(m.reward.cash)}`, `${n(m.reward.xp)} XP`];
  for (const it of m.reward.items ?? []) {
    const w = ITEM_WORDS[it.key] ?? [it.key, it.key];
    parts.push(`${it.n} ${it.n === 1 ? w[0] : w[1]}`);
  }
  if (m.reward.car) parts.push("a very special car");
  return <div style={{ marginTop: 8, fontSize: 11.5, color: "#9c927a" }}>Reward: {parts.join(" · ")}</div>;
}
