"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useGame } from "@/components/GameContext";
import { useAppFit } from "@/lib/useAppFit";
import Cutscene, { Portrait } from "@/components/Cutscene";
import RankFilm, { missionFilmSrcs } from "@/components/RankFilm";
import { CONTACTS, MISSIONS, missionByNumber, type ContactKey, type Line, type Mission } from "@/lib/missions";
import { timerClock } from "@/lib/timers";

// App only. Missions: the road of 13 stops along the top, then the current mission with the person who gave it standing
// there guiding you, the objectives in a list that scrolls inside the screen, and Take the job / Finish pinned at the bottom.
// Contacts and replaying finished missions live in a sheet. The logic is the same as the website page (MissionsSection.tsx).

type Prisoner = { name: string; username: string; security: number; freed: boolean; chance: number };
type Obj = {
  i: number;
  text: string;
  have: number;
  need: number;
  done: boolean;
  action: "pay" | "deliver" | "jailbreak" | "boss" | "debts" | null;
  paid?: boolean;
  retryIn?: number;
  accounts?: { id: string; name: string; due: number; location: string; prompt: string; choices: string[]; collected: boolean }[];
  payTo?: string;
  amount?: number;
  inBoot?: number;
  here?: boolean;
  hasCar?: boolean;
  city?: string;
  prisoners?: Prisoner[];
  name?: string;
  username?: string;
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
type Scene = { lines: Line[]; scene: string; label: string; title: string; then?: () => void; film?: string[]; typed?: boolean };

const GOLD = "#e4c04d";
const n = (v: number) => Math.floor(v).toLocaleString("en-GB");

const CSS = `
.ms{position:relative;display:flex;flex-direction:column;gap:8px;box-sizing:border-box;overflow:hidden;font-family:Georgia,"Times New Roman",serif;color:#f1e8d3;transition:opacity .15s ease-out;max-width:520px;margin:0 auto}
.ms button{font-family:inherit;-webkit-tap-highlight-color:transparent}
.ms-hd{position:relative;display:flex;align-items:center;justify-content:center;padding:7px 12px 8px;border:1.5px solid #a08340;border-radius:14px;background:linear-gradient(180deg,#34291a,#14110a);box-shadow:0 0 12px rgba(176,144,74,.25);flex:0 0 auto;min-height:34px;box-sizing:border-box}
.ms-hd:after{content:"";position:absolute;left:16px;right:16px;bottom:0;height:1px;background:linear-gradient(90deg,transparent,#d9b95f 20%,#f3e0a0 50%,#d9b95f 80%,transparent)}
.ms-hd .t{font-size:16px;letter-spacing:5px;color:#f3e6bd;text-transform:uppercase;text-shadow:0 1px 3px #000}
.ms-hd .b{position:absolute;left:12px;top:50%;transform:translateY(-50%);background:none;border:0;padding:4px 2px;font-size:14px;color:#e4c482;cursor:pointer}
.ms-hd .c{position:absolute;right:12px;top:50%;transform:translateY(-50%);font-size:12px;color:#e4c482}
.ms-road{display:flex;gap:5px;flex:0 0 auto;overflow-x:auto;padding:3px 2px;-webkit-overflow-scrolling:touch;scrollbar-width:none}
.ms-road::-webkit-scrollbar{display:none}
.ms-road button{flex:0 0 30px;height:30px;border-radius:50%;display:grid;place-items:center;font-size:12px;border:1px solid #3a372f;background:#101310;color:#4f5650;padding:0}
.ms-road button.d{border:1.5px solid #8a7038;background:radial-gradient(circle at 40% 30%,#6f5b2c,#2a2210);color:#f7efdb;cursor:pointer}
.ms-road button.n{border:2px solid #e4c04d;background:radial-gradient(circle at 40% 30%,#4d3d1c,#1a1410);color:#e4c04d;box-shadow:0 0 10px rgba(228,192,77,.5)}
.ms-road button.p{outline:2px solid #e4c04d}
.ms-card{flex:1;min-height:0;display:flex;flex-direction:column;border:1px solid #2c2a1d;border-radius:18px;background:linear-gradient(180deg,#121c16,#0c130e);overflow:hidden;position:relative}
.ms-hero{position:relative;flex:0 1 310px;min-height:200px;overflow:hidden;background-color:#0b100d;background-size:cover;background-position:center}
.ms-hero.wait{flex:1 1 auto;min-height:240px}
.ms-hero:before{content:"";position:absolute;inset:0;background:linear-gradient(180deg,rgba(10,14,11,.55),rgba(12,19,14,.96)),radial-gradient(ellipse at 75% 40%,rgba(228,192,77,.25),transparent 60%)}
.ms-fig{position:absolute;right:-6px;bottom:0;height:100%;max-height:340px;filter:drop-shadow(0 8px 10px rgba(0,0,0,.8))}
.ms-hero.wait .ms-fig{max-height:470px;right:-24px}
.ms-pt{position:absolute;right:16px;bottom:12px}
.ms-l{position:absolute;left:14px;top:12px;width:58%;z-index:2}
.ms-l small{display:block;font:700 9px Arial;letter-spacing:1.5px;white-space:nowrap;color:#e4c04d;text-transform:uppercase}
.ms-l b{display:block;font-weight:400;font-size:25px;line-height:1.05;color:#f7efdb;text-shadow:0 2px 6px #000;margin:3px 0 8px}
.ms-l .nm{font-size:14px;color:#f1e8d3}
.ms-l .ti{font-size:10.5px;color:#b9ae92}
.ms-pill{display:inline-block;margin-top:8px;padding:6px 12px;border-radius:99px;border:1.5px solid #b0904a;background:linear-gradient(180deg,#2b2614,#171409);color:#f3e6bd;font-size:11.5px;cursor:pointer}
.ms-bub{position:absolute;left:12px;bottom:10px;width:56%;z-index:3;padding:8px 10px;border-radius:12px 12px 12px 3px;background:rgba(20,15,8,.92);border:1px solid #8a7038;font-style:italic;font-size:12.5px;line-height:1.35;color:#f1e3b8;animation:msPop .3s}
.ms-tmr{position:absolute;left:12px;bottom:12px;width:46%;z-index:3;padding:8px 10px;border-radius:12px;background:rgba(14,10,5,.88);border:1px solid #8a7038}
.ms-tmr small{display:block;font-size:11px;color:#b9ae92}
.ms-tmr b{font-weight:400;font-size:28px;color:#e4c04d}
.ms-brief{margin:8px 12px 0;font-size:13px;line-height:1.4;color:#c9bfa6;flex:0 0 auto}
.ms-lbl{font:9.5px Arial;letter-spacing:2px;color:#a9a08a;text-transform:uppercase;margin:8px 12px 4px;flex:0 0 auto}
.ms-obj{flex:1 1 auto;min-height:0;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;padding:0 10px 4px}
.ms-o{padding:10px 11px;margin-bottom:9px;border-radius:12px;background:#0f1612;border:1px solid #2a342d}
.ms-o.dn{background:rgba(47,93,58,.22);border-color:#2f5d3a}
.ms-r{display:flex;gap:9px;align-items:flex-start;font-size:14px;line-height:1.35}
.ms-c{width:17px;height:17px;border-radius:50%;flex:0 0 auto;display:grid;place-items:center;font-size:10px;border:1px solid #3d4a41;margin-top:1px;color:#fff}
.dn .ms-c{background:#2f8a4a;border-color:#4fbf6f}
.dn .ms-r{color:#a9d8b4}
.ms-r .tx{flex:1;min-width:0}
.ms-x{margin-left:auto;font-size:11.5px;color:#e4c04d;flex:0 0 auto}
.dn .ms-x{color:#7fe08f}
.ms-pb{height:5px;border-radius:3px;background:#0a0f0c;border:1px solid #2a342d;margin-top:5px;overflow:hidden}
.ms-pb i{display:block;height:100%;background:linear-gradient(90deg,#e4c04d,#fbe58a);transition:width .5s}
.ms-hint{font-size:11.5px;color:#9c927a;margin-top:5px;line-height:1.35}
.ms-sm{display:inline-block;margin:8px 5px 0 0;padding:7px 14px;border-radius:99px;border:1px solid #b0904a;background:linear-gradient(180deg,#8a7038,#4d3d1c);color:#f7efdb;font-size:11.5px;cursor:pointer}
.ms-sm:disabled{background:#1a221e;border-color:#3d4a41;color:#6f6a5c;cursor:default}
.ms-box{margin-top:6px;padding:6px 8px;border-radius:9px;background:#0a0f0c;border:1px solid #2a342d}
.ms-foot{flex:0 0 auto;padding:8px 12px 10px;border-top:1px solid #2a3a30;text-align:center;background:rgba(8,6,4,.5)}
.ms-go{display:block;width:100%;padding:11px;border-radius:15px;border:1.5px solid #e4c482;background:linear-gradient(180deg,#d8b45a 0,#b0904a 48%,#8a6e30 52%,#6f5624 100%);color:#1a1405;font:700 14px Georgia,serif;letter-spacing:3px;text-transform:uppercase;box-shadow:0 4px 0 #3d2f10,inset 0 1px 0 rgba(255,255,255,.45);cursor:pointer}
.ms-go:active:not(:disabled){transform:translateY(3px);box-shadow:0 1px 0 #3d2f10}
.ms-go:disabled{background:linear-gradient(180deg,#2a281c,#1a1810);border-color:#4d4426;color:#8f8873;box-shadow:0 4px 0 #0c0b08;cursor:default}
.ms-rw{font-size:11px;color:#9c927a;margin-top:7px}
.ms-rw b{color:#f6e3a1;font-weight:400}
.ms-lnk{display:inline-block;margin-top:4px;background:none;border:0;padding:0;font-size:11px;color:#e4c482;cursor:pointer}
.ms-end{display:flex;gap:8px;justify-content:center;margin-bottom:8px}
.ms-end button{padding:7px 14px;border-radius:99px;border:1px solid #b0904a;background:linear-gradient(180deg,#8a7038,#4d3d1c);color:#f7efdb;font-size:12px;cursor:pointer}
.ms-end button.on{outline:2px solid #e4c04d;color:#e4c04d}
.ms-done{padding:18px;text-align:center}
.ms-dim{position:absolute;inset:0;z-index:5;background:rgba(0,0,0,.62)}
.ms-sheet{position:absolute;left:0;right:0;bottom:0;height:72%;z-index:6;display:flex;flex-direction:column;border-top:1.5px solid #a08340;border-radius:26px 26px 0 0;background:linear-gradient(180deg,#1a261f,#0c120e);padding:10px 14px 12px;box-shadow:0 -10px 30px rgba(0,0,0,.7)}
.ms-grab{width:44px;height:4px;border-radius:3px;background:#6b5d3a;margin:0 auto 10px;flex:0 0 auto}
.ms-seg{display:flex;gap:5px;margin-bottom:9px;flex:0 0 auto}
.ms-seg button{flex:1;padding:6px 0;border-radius:99px;border:1px solid #3a372f;background:#101310;color:#8f8873;font-size:12px;cursor:pointer}
.ms-seg button.on{color:#f3e6bd;border:1.5px solid #b0904a;background:linear-gradient(180deg,#2b2614,#171409)}
.ms-sb{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch}
.ms-say{margin:0 0 8px;padding:8px 10px;border-radius:10px;background:#0a0f0c;border:1px solid #3d4a41;font-style:italic;font-size:12.5px;color:#e9dfc6}
.ms-ct{display:flex;align-items:center;gap:10px;width:100%;padding:8px;border:1px solid #2c2a1d;border-radius:14px;background:#0c130e;margin-bottom:6px;color:#f1e8d3;text-align:left;cursor:pointer}
.ms-ct.on{border-color:#a08340}
.ms-ct b{font-weight:400;font-size:14px;display:block}
.ms-ct small{font-size:10.5px;color:#9c927a}
.ms-toast{position:absolute;left:50%;top:30%;transform:translate(-50%,-50%);z-index:40;max-width:86%;padding:8px 16px;border-radius:14px;text-align:center;font:13px/1.35 Arial,Helvetica,sans-serif;color:#fff;box-shadow:0 4px 18px rgba(0,0,0,.65);pointer-events:none}
@keyframes msPop{0%{transform:scale(.85);opacity:0}60%{transform:scale(1.03);opacity:1}100%{transform:scale(1)}}
`;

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
  return (
    <div className="ms-rw">
      Reward <b>{parts.join(" · ")}</b>
    </div>
  );
}

// The full-length picture of whoever gives the job, or their round portrait until the picture is uploaded.
function Figure({ who }: { who: ContactKey }) {
  const [bad, setBad] = useState(false);
  if (bad) {
    return (
      <span className="ms-pt">
        <Portrait who={who} size={96} />
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img className="ms-fig" src={`/images/missions/${who}-full.webp`} alt={CONTACTS[who].name} onError={() => setBad(true)} />
  );
}

function Toast({ message, good }: { message: string; good: boolean }) {
  const [shown, setShown] = useState<{ t: string; good: boolean } | null>(null);
  useEffect(() => {
    if (!message) return;
    setShown({ t: message, good });
    const id = window.setTimeout(() => setShown(null), 3400);
    return () => window.clearTimeout(id);
  }, [message, good]);
  if (!shown) return null;
  return (
    <div className="ms-toast" style={{ background: shown.good ? "rgba(30,90,45,.96)" : "rgba(122,40,30,.96)", border: `1px solid ${shown.good ? "#6fcf6f" : "#e25a48"}` }}>
      {shown.t}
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

export default function MissionsApp() {
  const g = useGame();
  const { ref, h } = useAppFit();
  const [view, setView] = useState<View | null>(null);
  const [loadedAt, setLoadedAt] = useState(Date.now());
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [good, setGood] = useState(false);
  const [scene, setScene] = useState<Scene | null>(null);
  const [reward, setReward] = useState<Reward | null>(null);
  const [talk, setTalk] = useState<{ who: ContactKey; line: string } | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const [sheet, setSheet] = useState<"" | "contacts" | "replay">("");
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
  const play = (m: Mission, which: "intro" | "outro", then?: () => void, ending?: "custody" | "revenge" | null) => {
    setSheet("");
    setScene({
      lines: m[which].filter((l) => (!l.lead || l.lead === lead) && (!l.end || l.end === ending)),
      scene: m.scene,
      label: `Mission ${m.n}`,
      title: m.title,
      then,
      film: missionFilmSrcs(m.n, which, g.gender, which === "outro" && m.n === 13 ? ending ?? "revenge" : undefined)
    });
  };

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

  const spent = Math.floor((Date.now() - loadedAt) / 1000);
  const cur = view?.current ?? null;
  const m = cur ? missionByNumber(cur.n) : undefined;
  const readyIn = cur ? Math.max(0, cur.readyIn - spent) : 0;
  const contact = m ? CONTACTS[m.contact] : null;
  const p = view?.player;
  const chosen = picked !== null ? missionByNumber(picked) : undefined;
  const met = view ? contactsMet(view.finished ? MISSIONS.length + 1 : view.mission) : [];
  const waiting = !!cur && !cur.active;

  return (
    <>
      <div ref={ref} className="ms" style={{ height: h ?? undefined, opacity: h ? 1 : 0 }}>
        <style>{CSS}</style>
        <div className="ms-hd">
          <button type="button" className="b" onClick={() => g.go("Home")}>
            ‹ Home
          </button>
          <span className="t">Missions</span>
          {view && (
            <span className="c">
              {view.finished ? MISSIONS.length : view.mission} / {MISSIONS.length}
            </span>
          )}
        </div>

        {!view && <div style={{ textAlign: "center", color: "#9c927a", padding: 16 }}>Loading…</div>}

        {view && (
          <>
            <div className="ms-road">
              {MISSIONS.map((x) => {
                const done = x.n < view.mission || view.finished;
                const now = !view.finished && x.n === view.mission;
                return (
                  <button
                    key={x.n}
                    type="button"
                    className={`${done ? "d" : now ? "n" : ""}${picked === x.n ? " p" : ""}`}
                    title={done || now ? x.title : "Locked"}
                    onClick={() => {
                      if (!done) return;
                      setPicked(x.n);
                      setSheet("replay");
                    }}
                  >
                    {done ? "✓" : now ? x.n : "🔒"}
                  </button>
                );
              })}
            </div>

            {/* Every mission done */}
            {view.finished && (
              <div className="ms-card">
                <div className="ms-done" style={{ margin: "auto" }}>
                  <div style={{ fontSize: 40 }}>👑</div>
                  <div style={{ fontSize: 22, color: GOLD, marginTop: 4 }}>London is yours</div>
                  <p style={{ fontSize: 13, color: "#c9bfa6", margin: "8px 0 0" }}>You&apos;ve finished all 13 missions. Tap any tick above to watch its scenes again.</p>
                  <button type="button" className="ms-pill" onClick={() => setSheet("contacts")}>
                    Your contacts
                  </button>
                </div>
              </div>
            )}

            {/* The current mission */}
            {m && contact && cur && p && (
              <div className="ms-card">
                  <div className={`ms-hero${waiting ? " wait" : ""}`} style={{ backgroundImage: `url(/images/missions/scenes/m${m.n}.webp), url(${m.scene})` }}>
                  <Figure who={m.contact} />
                  <div className="ms-l">
                    <small>
                      Mission {m.n} of {MISSIONS.length} · {m.city}
                    </small>
                    <b>{m.title}</b>
                    <div className="nm">{contact.name}</div>
                    <div className="ti">{contact.title}</div>
                    <button type="button" className="ms-pill" onClick={() => chat(m.contact)}>
                      💬 Talk
                    </button>
                  </div>
                  {waiting && readyIn > 0 && (
                    <div className="ms-tmr">
                      <small>{contact.name.split(" ")[0]} isn&apos;t ready for you yet. Lie low for</small>
                      <b>{timerClock(readyIn)}</b>
                    </div>
                  )}
                  {talk && talk.who === m.contact && <div className="ms-bub">“{talk.line}”</div>}
                </div>

                {/* Not started yet */}
                {waiting && (
                  <>
                    <div className="ms-brief">{m.brief}</div>
                    <div style={{ flex: 1 }} />
                    <div className="ms-foot">
                      <button type="button" className="ms-go" disabled={busy || readyIn > 0} onClick={() => takeJob(m)}>
                        Take the job
                      </button>
                      <RewardLine m={m} />
                    </div>
                  </>
                )}

                {/* Under way */}
                {cur.active && (
                  <>
                    <div className="ms-lbl">
                      Objectives · {cur.objectives.filter((o) => o.done).length} of {cur.objectives.length}
                    </div>
                    <div className="ms-obj">
                      {cur.objectives.map((o) => (
                        <div key={o.i} className={`ms-o${o.done ? " dn" : ""}`}>
                          <div className="ms-r">
                            <span className="ms-c">{o.done ? "✓" : ""}</span>
                            <span className="tx">{o.text}</span>
                            {o.need > 1 && o.action !== "boss" && (
                              <span className="ms-x">
                                {n(o.have)}/{n(o.need)}
                              </span>
                            )}
                          </div>
                          {o.need > 1 && o.action !== "boss" && o.action !== "jailbreak" && !o.done && (
                            <div className="ms-pb">
                              <i style={{ width: `${Math.min(100, (o.have / o.need) * 100)}%` }} />
                            </div>
                          )}

                          {/* Pay */}
                          {o.action === "pay" && !o.done && (
                            <>
                              <div className="ms-hint">
                                Local Bank, Send Money, £{n(o.amount ?? 0)} to <b style={{ color: GOLD }}>{o.payTo}</b>. You have £{n(p.money)}. It ticks off here as soon as it lands.
                              </div>
                              <button type="button" className="ms-sm" onClick={() => g.go("Local Bank")}>
                                Go to the Local Bank
                              </button>
                            </>
                          )}
                                                    {/* Debts (Mission 2) */}
                          {o.action === "debts" && !o.done && o.accounts && (
                            <div style={{ marginTop: 6 }}>
                              <div className="ms-hint" style={{ marginTop: 0 }}>
                                {o.paid ? "✓" : "1."} Send Solly the £1,500 at the Local Bank, {o.here ? "✓" : "2."} be in {o.city}, then 3. take the debtors one at a time, top to bottom, and pick what you would say. Only one choice works on each. A wrong pick costs nothing, but you wait before the next try.
                              </div>
                              {(o.retryIn ?? 0) - spent > 0 && (
                                <div style={{ margin: "6px 0", padding: "6px 8px", borderRadius: 6, background: "#4a1f1a", border: "1px solid #b3403a", fontSize: 12.5, color: "#ffd9d2", textAlign: "center" }}>
                                  You chose wrong. Wait a bit before trying again: {timerClock(Math.max(0, (o.retryIn ?? 0) - spent))}
                                </div>
                              )}
                              {o.accounts.map((a) => {
                                const turn = o.accounts?.find((x) => !x.collected)?.id === a.id;
                                const ok = !busy && !!o.paid && !!o.here && (o.retryIn ?? 0) - spent <= 0;
                                return (
                                  <div key={a.id} className="ms-box" style={{ opacity: a.collected ? 0.6 : turn ? 1 : 0.45 }}>
                                    <div style={{ fontSize: 12.5, color: a.collected ? "#a9d8b4" : GOLD }}>
                                      {a.collected ? "✓ " : ""}
                                      {a.name} · £{n(a.due)} · {a.location}
                                    </div>
                                    {!a.collected && !turn && <div className="ms-hint">Locked. Collect the one above first.</div>}
                                    {!a.collected && turn && (
                                      <>
                                        <div style={{ fontSize: 12, color: "#c9bfa6", margin: "3px 0 2px", lineHeight: 1.4 }}>{a.prompt}</div>
                                        {a.choices.map((label, ci) => (
                                          <button key={ci} type="button" className="ms-sm" disabled={!ok} onClick={() => act({ action: "debts", i: o.i, id: a.id, choice: ci })}>
                                            {label}
                                          </button>
                                        ))}
                                      </>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          )}

                          {/* Deliver */}
                          {o.action === "deliver" && !o.done && (
                            <>
                              <button type="button" className="ms-sm" disabled={busy || !o.here} onClick={() => act({ action: "deliver", i: o.i })}>
                                Hand over the crates
                              </button>
                              <div className="ms-hint">{!o.here ? `Drive to ${o.city} with the crates in your boot.` : !o.hasCar ? "You need your equipped car here." : `In your boot here: ${o.inBoot ?? 0}.`}</div>
                            </>
                          )}

                          {/* Jailbreak */}
                          {o.action === "jailbreak" && o.prisoners && (
                            <div style={{ marginTop: 6 }}>
                              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
                                {o.prisoners.map((pr) => (
                                  <div key={pr.name} style={{ padding: 8, borderRadius: 8, background: pr.freed ? "rgba(47,93,58,0.3)" : "repeating-linear-gradient(90deg, #0e1411 0 10px, #1a221e 10px 12px)", border: `1px solid ${pr.freed ? "#2f5d3a" : "#3d4a41"}`, textAlign: "center" }}>
                                    <div style={{ fontSize: 13, overflowWrap: "anywhere" }}>{pr.username}</div>
                                    <div style={{ fontSize: 11, color: "#9c927a", margin: "2px 0 4px" }}>
                                      Security {"■".repeat(pr.security)}
                                      {"□".repeat(5 - pr.security)}
                                    </div>
                                    {pr.freed ? <span style={{ fontSize: 12, color: "#7fe08f" }}>Free ✓</span> : <span style={{ fontSize: 11, color: "#c9bfa6" }}>Bust chance {pr.chance}%</span>}
                                  </div>
                                ))}
                              </div>
                              {!o.done && (
                                <>
                                  <div className="ms-hint">
                                    {p.jailed > 0
                                      ? `You're locked up yourself for ${timerClock(Math.max(0, p.jailed - spent))}.`
                                      : !o.here
                                        ? `They're in ${o.city}. Get yourself there, then bust them from the Jail page. Only you can see them in the list.`
                                        : "They're in the Jail list now. Only you can see them. Get caught and you'll be the one behind bars."}
                                  </div>
                                  <button type="button" className="ms-sm" onClick={() => g.go("Jail")}>
                                    Go to the Jail
                                  </button>
                                </>
                              )}
                            </div>
                          )}

                          {/* Shoot-out: done from the Whack page */}
                          {o.action === "boss" && (
                            <div style={{ marginTop: 6, padding: 10, borderRadius: 8, background: "radial-gradient(circle at 50% 0%, #3a1512, #120a09)", border: "1px solid #5d2a22" }}>
                              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12 }}>
                                <strong style={{ fontSize: 14 }}>{o.username ?? o.name}</strong>
                                <span style={{ color: "#f09a8c" }}>
                                  {n(o.hp ?? 0)} / {n(o.maxHp ?? 0)}
                                </span>
                              </div>
                              <div className="ms-pb">
                                <i style={{ width: `${Math.min(100, ((o.hp ?? 0) / Math.max(1, o.maxHp ?? 1)) * 100)}%`, background: "#b3261e" }} />
                              </div>
                              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginTop: 8 }}>
                                <span>You</span>
                                <span style={{ color: p.health < 30 ? "#f09a8c" : "#7fe08f" }}>{p.health} / 100</span>
                              </div>
                              <div className="ms-pb">
                                <i style={{ width: `${Math.min(100, p.health)}%`, background: "#2f8a4a" }} />
                              </div>
                              <div style={{ fontSize: 11, color: "#c9a89a", marginTop: 8 }}>
                                Gun attack {p.firepower} · Protection {p.protection} · Bullets {n(p.bullets)} · {n(o.bullets ?? 0)} a round
                              </div>
                              {!o.done && (
                                <>
                                  <div className="ms-hint" style={{ color: "#c9a89a" }}>
                                    {!o.here ? `${o.username ?? o.name} is in ${o.city}. Get there, then open fire from the Whack page. No detective needed.` : `${o.username ?? o.name} is waiting for you on the Whack page. No detective needed.`}
                                  </div>
                                  <button type="button" className="ms-sm" onClick={() => g.go("Whack")}>
                                    Go to Whack
                                  </button>
                                </>
                              )}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                                        <div className="ms-foot">
                      {m.n === 13 && cur.allDone && (
                        <>
                          <div style={{ fontSize: 12.5, color: "#c9bfa6", marginBottom: 6 }}>Blackwood is beaten. How does it end? This can&apos;t be changed.</div>
                          <div className="ms-end">
                            {([["custody", "Take him in"], ["revenge", "Settle it here"]] as const).map(([k, label]) => (
                              <button key={k} type="button" disabled={busy} className={endPick === k ? "on" : ""} onClick={() => setEndPick(k)}>
                                {label}
                              </button>
                            ))}
                          </div>
                        </>
                      )}
                      <button type="button" className="ms-go" disabled={busy || !cur.allDone || (m.n === 13 && !endPick)} onClick={() => finishJob(m)}>
                        {cur.allDone ? "Finish the mission ★" : "Finish the mission"}
                      </button>
                      <RewardLine m={m} />
                      <button type="button" className="ms-lnk" onClick={() => play(m, "intro")}>
                        Watch the briefing again
                      </button>
                      {" · "}
                      <button type="button" className="ms-lnk" onClick={() => setSheet("contacts")}>
                        Contacts
                      </button>
                    </div>
                  </>
                )}

                {waiting && (
                  <div style={{ textAlign: "center", paddingBottom: 6 }}>
                    <button type="button" className="ms-lnk" onClick={() => setSheet("contacts")}>
                      Contacts
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Contacts, and replaying finished missions */}
            {sheet && (
              <>
                <div className="ms-dim" onClick={() => setSheet("")} />
                <div className="ms-sheet" role="dialog">
                  <div className="ms-grab" />
                  <div className="ms-seg">
                    <button type="button" className={sheet === "contacts" ? "on" : ""} onClick={() => setSheet("contacts")}>
                      Contacts
                    </button>
                    {chosen && (
                      <button type="button" className={sheet === "replay" ? "on" : ""} onClick={() => setSheet("replay")}>
                        Mission {chosen.n} · replay
                      </button>
                    )}
                  </div>
                  <div className="ms-sb">
                    {sheet === "contacts" && (
                      <>
                        {talk && <div className="ms-say">“{talk.line}”</div>}
                        {met.length === 0 && <div style={{ color: "#9c927a", fontSize: 13 }}>You haven&apos;t met anyone yet.</div>}
                        {met.map((k) => {
                          const c = CONTACTS[k];
                          return (
                            <button key={k} type="button" className={`ms-ct${talk?.who === k ? " on" : ""}`} onClick={() => chat(k)}>
                              <Portrait who={k} size={40} ring={false} />
                              <span style={{ flex: 1, minWidth: 0 }}>
                                <b>{c.name}</b>
                                <small>{c.city}</small>
                              </span>
                            </button>
                          );
                        })}
                      </>
                    )}
                    {sheet === "replay" && chosen && (
                      <div className="ms-ct" style={{ cursor: "default", flexWrap: "wrap" }}>
                        <Portrait who={chosen.contact} size={44} />
                        <span style={{ flex: 1, minWidth: 0 }}>
                          <small>Mission {chosen.n} · done</small>
                          <b style={{ fontSize: 16 }}>{chosen.title}</b>
                        </span>
                        <span style={{ display: "flex", gap: 6, width: "100%" }}>
                          <button type="button" className="ms-sm" style={{ flex: 1, margin: "6px 0 0" }} onClick={() => play(chosen, "intro")}>
                            Start ▶
                          </button>
                          <button type="button" className="ms-sm" style={{ flex: 1, margin: "6px 0 0" }} onClick={() => play(chosen, "outro", undefined, view.ending)}>
                            End ▶
                          </button>
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              </>
            )}
          </>
        )}
        <Toast message={msg} good={good} />
      </div>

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
          <div onClick={(e) => e.stopPropagation()} style={{ width: "100%", maxWidth: 360, borderRadius: 14, border: `1px solid ${GOLD}`, background: "linear-gradient(180deg, #2a2210, #120e08)", padding: 18, textAlign: "center", boxShadow: "0 0 40px rgba(228,192,77,0.35)", fontFamily: "Georgia, serif", color: "#f1e8d3" }}>
            <div style={{ fontSize: 12, letterSpacing: 4, color: GOLD, textTransform: "uppercase" }}>Mission complete</div>
            <div style={{ fontSize: 26, color: "#f7efdb", margin: "6px 0 12px" }}>Your cut</div>
            <div style={{ display: "grid", gap: 6, fontSize: 15 }}>
              <div>💷 £{n(reward.cash)}</div>
              <div>⭐ {n(reward.xp)} XP</div>
              {reward.items.map((it) => (
                <div key={it}>🎁 {it}</div>
              ))}
              {reward.car && <div style={{ color: GOLD, fontWeight: 700 }}>🚗 {reward.car}</div>}
            </div>
            <button type="button" className="ms-go" style={{ marginTop: 16 }} onClick={() => setReward(null)}>
              Lovely
            </button>
          </div>
        </div>
      )}
    </>
  );
}
