"use client";

import { useCallback, useEffect, useState } from "react";
import { useGame } from "@/components/GameContext";
import { commas } from "@/lib/commas";
import { pickLabel, SPORTS_MAX_BET, SPORTS_MIN_BET, type SportsPick } from "@/lib/sportsbook";
import { useAppFit } from "@/lib/useAppFit";

// App only. The Sportsbook as an app screen: a bookmaker's header, a card for every match with big price buttons,
// a bet sheet that slides up when you pick one, and your bets. Same /api/sportsbook as the website page.

type Match = {
  id: string;
  comp: string;
  home: string;
  away: string;
  kickoff: string;
  oddsHome: number;
  oddsDraw: number;
  oddsAway: number;
  open: boolean;
};

type Bet = {
  id: string;
  pick: string;
  stake: number;
  odds: number;
  status: string;
  payout: number;
  home: string;
  away: string;
  kickoff: string;
  score: string | null;
};

type Feed = { configured?: boolean; max?: number; matches?: Match[]; bets?: Bet[]; error?: string };

const gbp = (n: number) => `£${Math.round(n).toLocaleString("en-GB")}`;
const TZ = "Europe/London";
const timeOf = (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: TZ });
const dateKey = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: TZ });
const dayLabel = (iso: string) => {
  const k = dateKey(iso);
  const now = Date.now();
  if (k === dateKey(new Date(now).toISOString())) return "Today";
  if (k === dateKey(new Date(now + 86_400_000).toISOString())) return "Tomorrow";
  return new Date(iso).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: TZ });
};

// A team badge: the first three letters on a colour worked out from the name.
const crest = (name: string) => {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) % 360;
  return { text: name.replace(/[^A-Za-z]/g, "").slice(0, 3).toUpperCase(), bg: `hsl(${hash} 52% 36%)` };
};
const short = (name: string) => name.replace(/ (FC|AFC|CF)$/i, "").replace(/^(AFC|FC) /i, "");

const CSS = `
.sa{display:flex;flex-direction:column;gap:6px;box-sizing:border-box;font-family:Georgia,'Times New Roman',serif;color:#e8e0d4;min-height:0;position:relative}
.sa *{box-sizing:border-box}
.sa-hd{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:6px 12px 7px;border:1.5px solid #a08340;border-radius:14px;background:linear-gradient(180deg,#34291a,#14110a);box-shadow:0 0 12px rgba(176,144,74,.25);flex:0 0 auto;min-height:44px}
.sa-hd:after{content:"";position:absolute;left:16px;right:16px;bottom:0;height:1px;background:linear-gradient(90deg,transparent,#d9b95f 20%,#f3e0a0 50%,#d9b95f 80%,transparent)}
.sa-hd .t{font-size:16px;letter-spacing:5px;color:#f3e6bd;text-transform:uppercase;text-shadow:0 1px 3px #000;line-height:1.1}
.sa-hd .s{font-size:10px;letter-spacing:1px;color:#b0904a;margin-top:2px}
.sa-hd .b{position:absolute;left:12px;top:50%;transform:translateY(-50%);background:none;border:0;padding:4px 2px;font-size:14px;color:#e4c482;cursor:pointer;font-family:inherit}
.sa-hd .c{position:absolute;right:10px;top:50%;transform:translateY(-50%);width:22px;height:22px;padding:0;border-radius:50%;border:1px solid #8a7038;background:none;color:#e4c482;font-size:12px;cursor:pointer}
.sa-hero{position:relative;flex:0 0 auto;height:78px;border:1.5px solid #a08340;border-radius:18px;overflow:hidden;background:#120d0a}
.sa-hero .bg{position:absolute;inset:0;background:url(/images/bookmaking.webp) 70% 12%/cover;opacity:.55}
.sa-hero:after{content:"";position:absolute;inset:0;background:linear-gradient(90deg,rgba(8,12,9,.95) 30%,rgba(8,12,9,.2))}
.sa-hero .in{position:absolute;inset:0;z-index:1;display:flex;justify-content:space-between;align-items:center;padding:0 14px}
.sa-hero small{display:block;font-size:10px;letter-spacing:2px;color:#b0904a;text-transform:uppercase}
.sa-hero .big{font-size:23px;color:#ffe08a;line-height:1.15;text-shadow:0 0 12px rgba(228,192,77,.3)}
.sa-hero .pill{padding:6px 11px;border-radius:14px;background:rgba(10,14,11,.82);border:1px solid #6b5a30;font-size:11px;line-height:1.3;text-align:center;color:#d9cfae}
.sa-hero .pill b{display:block;font-size:15px;color:#f3d37a;font-weight:400}
.sa-seg{position:relative;flex:0 0 auto;display:grid;grid-template-columns:1fr 1fr;padding:3px;border-radius:999px;border:1px solid #6b5a30;background:#0b110d}
.sa-seg button{position:relative;z-index:1;height:30px;border:0;border-radius:999px;background:none;color:#b0a27c;font:13px Georgia,serif;letter-spacing:2px;text-transform:uppercase;cursor:pointer;touch-action:manipulation}
.sa-seg button.on{background:linear-gradient(180deg,#d8b45a,#a98a3c);color:#1a1405;font-weight:700;box-shadow:0 2px 0 #3d2f10}
.sa-seg em{font-style:normal;display:inline-block;margin-left:6px;min-width:17px;padding:1px 5px;border-radius:9px;background:#d9534f;color:#fff;font-size:10px;letter-spacing:0}
.sa-comps{flex:0 0 auto;display:flex;gap:6px;overflow-x:auto;scrollbar-width:none;padding:0 1px}
.sa-comps::-webkit-scrollbar{display:none}
.sa-comps button{flex:0 0 auto;height:28px;padding:0 13px;border-radius:14px;border:1px solid #3d4a41;background:#0e1713;color:#cfc6ad;font:12px Georgia,serif;cursor:pointer;touch-action:manipulation;white-space:nowrap}
.sa-comps button.on{border-color:#e4c482;background:rgba(176,144,74,.28);color:#ffe08a}
.sa-list{flex:1 1 0;min-height:0;overflow-y:auto;display:flex;flex-direction:column;gap:7px;padding-bottom:4px;-webkit-overflow-scrolling:touch}
.sa-day{font-size:10px;letter-spacing:2px;color:#b0904a;text-transform:uppercase;padding:2px 4px 0}
.sa-card{flex:0 0 auto;padding:8px 10px 10px;border:1px solid #2c3a31;border-radius:16px;background:linear-gradient(180deg,#17231c,#0e1712)}
.sa-top{display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;font-size:10px;letter-spacing:1px;color:#8f8873;text-transform:uppercase}
.sa-top b{font-weight:400;padding:2px 9px;border-radius:999px;background:rgba(176,144,74,.18);border:1px solid #6b5a30;color:#e4c482;letter-spacing:0;font-size:11px;text-transform:none}
.sa-teams{display:flex;align-items:center;margin-bottom:7px}
.sa-tm{display:flex;align-items:center;gap:8px;flex:1;min-width:0;font-size:14px;color:#f7efdb}
.sa-tm.r{justify-content:flex-end}
.sa-tm span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sa-cr{width:30px;height:30px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:10px;font-weight:700;color:#fff;border:2px solid rgba(255,255,255,.25);flex:0 0 auto}
.sa-vs{font-size:11px;color:#6b5d3a;padding:0 8px}
.sa-odds{display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px}
.sa-odds button{padding:6px 4px;border-radius:12px;border:1px solid #3d4a41;background:linear-gradient(180deg,#1a2620,#0b110d);text-align:center;line-height:1.15;cursor:pointer;touch-action:manipulation;color:#f1e8d3;font:inherit}
.sa-odds button:disabled{opacity:.4;cursor:default}
.sa-odds small{display:block;font-size:10px;color:#8f8873;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sa-odds b{font-size:17px;font-weight:400}
.sa-odds button.on{border-color:#ffeeb0;background:linear-gradient(180deg,#f3d37a,#c99a2e);box-shadow:0 3px 0 #6f5624}
.sa-odds button.on small{color:#4a3508}
.sa-odds button.on b{color:#2a1c02}
.sa-empty{padding:30px 16px;text-align:center;color:#9a917b;font-size:13px;line-height:1.5}
.sa-bet .st{font-weight:700;font-size:9px;letter-spacing:1px;text-transform:uppercase;padding:2px 9px;border-radius:999px;border:1px solid currentColor}
.sa-bet .ln{display:flex;justify-content:space-between;gap:8px;font-size:12px;color:#d4cab2}
.sa-bet .ln b{color:#f3d37a;font-weight:400}
.sa-toast{position:absolute;z-index:30;left:50%;transform:translateX(-50%);top:56px;max-width:92%;padding:7px 14px;border-radius:14px;background:rgba(10,14,11,.96);border:1px solid #6b5a30;font-size:12px;color:#f1e8d3;text-align:center;box-shadow:0 6px 20px rgba(0,0,0,.6)}
.sa-toast.err{border-color:#b3403a;background:rgba(70,22,20,.96);color:#ffd9d2}
.sa-dim{position:absolute;inset:0;z-index:20;background:rgba(0,0,0,.55);border-radius:14px}
.sa-sheet{position:absolute;left:0;right:0;bottom:0;z-index:21;padding:8px 14px 14px;border:1.5px solid #a08340;border-bottom:0;border-radius:22px 22px 0 0;background:linear-gradient(180deg,#1b2a21,#0b110d);box-shadow:0 -10px 30px rgba(0,0,0,.7);animation:saUp .25s ease-out both}
.sa-grab{width:44px;height:4px;border-radius:2px;background:#4a5a4f;margin:0 auto 8px}
.sa-sheet h3{margin:0;font-weight:400;font-size:20px;color:#f7efdb}
.sa-sheet h3 span{color:#f3d37a}
.sa-sheet .sub{font-size:11px;color:#8f8873;margin:2px 0 8px}
.sa-in{display:flex;align-items:center;justify-content:center;gap:6px;height:46px;border-radius:14px;border:1px solid #3d4a41;background:#0a100c}
.sa-in i{font-style:normal;color:#8f8873;font-size:20px}
.sa-in input{width:60%;background:none;border:0;outline:0;color:#f7efdb;font:26px Georgia,serif;text-align:center}
.sa-pre{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin-top:8px}
.sa-pre button{padding:8px 0;border-radius:10px;border:1px solid #6b5a30;background:rgba(176,144,74,.12);font:13px Georgia,serif;color:#e4c482;cursor:pointer;touch-action:manipulation}
.sa-ret{display:flex;justify-content:space-between;align-items:baseline;margin:10px 2px 2px;font-size:13px;color:#9a917b}
.sa-ret b{font-weight:400;font-size:22px;color:#f3d37a}
.sa-go{display:block;width:100%;margin-top:8px;padding:13px;border-radius:15px;border:1.5px solid #e4c482;background:linear-gradient(180deg,#d8b45a 0,#b0904a 48%,#8a6e30 52%,#6f5624 100%);color:#1a1405;font:700 15px Georgia,serif;letter-spacing:4px;text-transform:uppercase;box-shadow:0 4px 0 #3d2f10,inset 0 1px 0 rgba(255,255,255,.45);cursor:pointer;touch-action:manipulation}
.sa-go:disabled{opacity:.7}
.sa-foot{margin-top:8px;text-align:center;font-size:10px;color:#8f8873}
.sa-info{position:absolute;inset:0;z-index:40;display:flex;align-items:flex-end;background:rgba(0,0,0,.6);border-radius:14px}
.sa-info>div{width:100%;padding:16px 16px 18px;border:1.5px solid #a08340;border-bottom:0;border-radius:22px 22px 0 0;background:linear-gradient(180deg,#1b2a21,#0b110d);font-size:13px;line-height:1.5;color:#d4cab2}
.sa-info h3{margin:0 0 6px;font-weight:400;font-size:18px;color:#f3e6bd;letter-spacing:2px;text-transform:uppercase;text-align:center}
.sa-info p{margin:0 0 6px}
@keyframes saUp{from{transform:translateY(100%)}to{transform:translateY(0)}}
`;

export default function SportsbookApp({ onBack }: { onBack?: () => void }) {
  const { ref, h } = useAppFit();
  const { money, setMoney } = useGame();
  const [feed, setFeed] = useState<Feed | null>(null);
  const [sel, setSel] = useState<{ m: Match; pick: SportsPick } | null>(null);
  const [stake, setStake] = useState("");
  const [toast, setToast] = useState<{ text: string; err: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [info, setInfo] = useState(false);
  const [tab, setTab] = useState<"matches" | "bets">("matches");
  const [openComp, setOpenComp] = useState<string | null>(null);

  // The biggest bet follows the money in the game, so the server says what it is right now.
  const maxBet = feed?.max ?? SPORTS_MAX_BET;

  const say = useCallback((text: string, err = false) => {
    setToast({ text, err });
    window.setTimeout(() => setToast((t) => (t && t.text === text ? null : t)), 3200);
  }, []);
    const load = useCallback(async () => {
    try {
      const response = await fetch("/api/sportsbook", { cache: "no-store" });
      const data: Feed = await response.json().catch(() => ({}));
      if (response.ok) setFeed(data);
      else say(data.error || "The bookmakers could not be reached.", true);
    } catch {
      say("Unable to connect. Please try again.", true);
    }
  }, [say]);

  useEffect(() => {
    void load();
    const t = window.setInterval(() => void load(), 60_000);
    return () => window.clearInterval(t);
  }, [load]);

  const stakeNum = Number(stake) || 0;
  const oddsOf = (m: Match, p: SportsPick) => (p === "home" ? m.oddsHome : p === "away" ? m.oddsAway : m.oddsDraw);
  const returns = sel ? Math.floor(stakeNum * oddsOf(sel.m, sel.pick)) : 0;

  async function place() {
    if (!sel || busy) return;
    if (stakeNum < SPORTS_MIN_BET) return say(`The minimum bet is £${SPORTS_MIN_BET}.`, true);
    if (stakeNum > maxBet) return say(`The maximum bet is ${gbp(maxBet)}.`, true);
    if (stakeNum > money) return say("You do not have enough cash.", true);
    setBusy(true);
    try {
      const response = await fetch("/api/sportsbook", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ matchId: sel.m.id, pick: sel.pick, stake: stakeNum })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        say(data.error || "The bet could not be placed.", true);
      } else {
        if (typeof data.money === "number") setMoney(data.money);
        say(`Bet placed: ${pickLabel(sel.pick, short(sel.m.home), short(sel.m.away))} at ${(data.odds ?? 0).toFixed(2)} for ${gbp(stakeNum)}.`);
        setSel(null);
      }
      await load();
    } catch {
      say("Unable to connect. Please try again.", true);
    } finally {
      setBusy(false);
    }
  }

  const matches = feed?.matches ?? [];
  const bets = feed?.bets ?? [];
  const openList = bets.filter((b) => b.status === "open");
  const openStake = openList.reduce((n, b) => n + b.stake, 0);

  const comps = Array.from(new Set(matches.map((m) => m.comp)));
  const comp = openComp && comps.includes(openComp) ? openComp : comps[0] ?? null;
  const shown = matches.filter((m) => m.comp === comp);
  const days: { key: string; label: string; list: Match[] }[] = [];
  for (const m of shown) {
    const k = dateKey(m.kickoff);
    let d = days.find((x) => x.key === k);
    if (!d) {
      d = { key: k, label: dayLabel(m.kickoff), list: [] };
      days.push(d);
    }
    d.list.push(m);
  }

  const statusColour = (st: string) => (st === "won" ? "#a7dc78" : st === "lost" ? "#e58a80" : st === "void" ? "#d4cab2" : "#f4e04a");
  const setAmount = (n: number) => setStake(String(Math.max(0, Math.min(n, maxBet))));

  const priceBtn = (m: Match, p: SportsPick, label: string) => {
    const on = sel?.m.id === m.id && sel.pick === p;
    return (
      <button key={p} type="button" className={on ? "on" : ""} disabled={!m.open} aria-pressed={on} aria-label={`${pickLabel(p, m.home, m.away)} at ${oddsOf(m, p).toFixed(2)}`} onClick={() => setSel({ m, pick: p })}>
        <small>{label}</small>
        <b>{oddsOf(m, p).toFixed(2)}</b>
      </button>
    );
  };

  return (
    <div className="sa" ref={ref} style={{ height: h ?? undefined, opacity: h ? 1 : 0 }}>
      <style>{CSS}</style>

      <div className="sa-hd">
        {onBack && (
          <button type="button" className="b" onClick={onBack}>
            ‹ Home
          </button>
        )}
        <span className="t">Sportsbook</span>
        <span className="s">Football · Win, draw or lose</span>
        <button type="button" className="c" aria-label="How the sportsbook works" onClick={() => setInfo(true)}>
          i
        </button>
      </div>

      <div className="sa-hero">
        <div className="bg" />
        <div className="in">
          <div>
            <small>Football</small>
            <div className="big">{matches.length} {matches.length === 1 ? "match" : "matches"}</div>
          </div>
          <div className="pill">
            Open bets
            <b>
              {openList.length}
              {openList.length > 0 ? ` · ${gbp(openStake)}` : ""}
            </b>
          </div>
        </div>
      </div>

      <div className="sa-seg">
        <button type="button" className={tab === "matches" ? "on" : ""} onClick={() => setTab("matches")}>
          Matches
        </button>
        <button type="button" className={tab === "bets" ? "on" : ""} onClick={() => setTab("bets")}>
          My bets{openList.length > 0 && <em>{openList.length}</em>}
        </button>
      </div>

      {tab === "matches" && comps.length > 1 && (
        <div className="sa-comps">
          {comps.map((c) => (
            <button key={c} type="button" className={c === comp ? "on" : ""} onClick={() => setOpenComp(c)}>
              {c}
            </button>
          ))}
        </div>
      )}

      <div className="sa-list">
        {tab === "matches" ? (
          !feed ? (
            <div className="sa-empty">Loading the odds…</div>
          ) : feed.configured === false ? (
            <div className="sa-empty">The bookmakers are not open yet. Come back soon.</div>
          ) : days.length === 0 ? (
            <div className="sa-empty">No matches to bet on right now.</div>
          ) : (
            days.map((d) => (
              <div key={d.key} style={{ display: "flex", flexDirection: "column", gap: 7 }}>
                <div className="sa-day">{d.label}</div>
                {d.list.map((m) => {
                  const hc = crest(m.home);
                  const ac = crest(m.away);
                                  return (
                    <div className="sa-card" key={m.id}>
                      <div className="sa-top">
                        <span>{m.comp}</span>
                        <b>{m.open ? timeOf(m.kickoff) : "Closed"}</b>
                      </div>
                      <div className="sa-teams">
                        <div className="sa-tm">
                          <span className="sa-cr" style={{ background: hc.bg }}>
                            {hc.text}
                          </span>
                          <span>{short(m.home)}</span>
                        </div>
                        <div className="sa-vs">v</div>
                        <div className="sa-tm r">
                          <span>{short(m.away)}</span>
                          <span className="sa-cr" style={{ background: ac.bg }}>
                            {ac.text}
                          </span>
                        </div>
                      </div>
                      <div className="sa-odds">
                        {priceBtn(m, "home", short(m.home).split(" ")[0])}
                        {priceBtn(m, "draw", "Draw")}
                        {priceBtn(m, "away", short(m.away).split(" ")[0])}
                      </div>
                    </div>
                  );
                })}
              </div>
            ))
          )
        ) : bets.length === 0 ? (
          <div className="sa-empty">You have no bets yet. Pick a price on the Matches tab.</div>
        ) : (
          bets.map((b) => {
            const hc = crest(b.home);
            const ac = crest(b.away);
            return (
              <div className="sa-card sa-bet" key={b.id}>
                <div className="sa-top">
                  <span>
                    {dayLabel(b.kickoff)} {timeOf(b.kickoff)}
                  </span>
                  <span className="st" style={{ color: statusColour(b.status) }}>
                    {b.status}
                  </span>
                </div>
                <div className="sa-teams" style={{ marginBottom: 5 }}>
                  <div className="sa-tm">
                    <span className="sa-cr" style={{ background: hc.bg }}>
                      {hc.text}
                    </span>
                    <span>{short(b.home)}</span>
                  </div>
                  <div className="sa-vs">{b.score ?? "v"}</div>
                  <div className="sa-tm r">
                    <span>{short(b.away)}</span>
                    <span className="sa-cr" style={{ background: ac.bg }}>
                      {ac.text}
                    </span>
                  </div>
                </div>
                <div className="ln">
                  <span>
                    {pickLabel(b.pick, short(b.home), short(b.away))} <b>@ {b.odds.toFixed(2)}</b>
                  </span>
                  <span>
                    Stake {gbp(b.stake)} ·{" "}
                    {b.status === "won" ? `paid ${gbp(b.payout)}` : b.status === "void" ? "refunded" : b.status === "open" ? `returns ${gbp(Math.floor(b.stake * b.odds))}` : "no return"}
                  </span>
                </div>
              </div>
            );
          })
        )}
      </div>

      {toast && <div className={`sa-toast${toast.err ? " err" : ""}`}>{toast.text}</div>}

      {sel && (
        <>
          <div className="sa-dim" onClick={() => !busy && setSel(null)} />
          <div className="sa-sheet" role="dialog" aria-label="Bet slip">
            <div className="sa-grab" />
            <h3>
              {pickLabel(sel.pick, short(sel.m.home), short(sel.m.away))} <span>@ {oddsOf(sel.m, sel.pick).toFixed(2)}</span>
            </h3>
            <div className="sub">
              {short(sel.m.home)} v {short(sel.m.away)} · kicks off {timeOf(sel.m.kickoff)}
            </div>
            <div className="sa-in">
              <i>£</i>
              <input
                type="text"
                inputMode="numeric"
                value={commas(stake)}
                onChange={(e) => setStake(e.target.value.replace(/[^0-9]/g, ""))}
                placeholder="Stake"
                aria-label="Stake"
              />
            </div>
            <div className="sa-pre">
              <button type="button" onClick={() => setAmount(100)}>
                £100
              </button>
              <button type="button" onClick={() => setAmount(500)}>
                £500
              </button>
              <button type="button" onClick={() => setAmount(1000)}>
                £1,000
              </button>
              <button type="button" onClick={() => setAmount(Math.floor(Math.min(money, maxBet)))}>
                Max
              </button>
            </div>
            <div className="sa-ret">
              <span>Returns</span>
              <b>{stakeNum >= SPORTS_MIN_BET ? gbp(returns) : "£0"}</b>
            </div>
            <button type="button" className="sa-go" disabled={busy} onClick={() => void place()}>
              {busy ? "Placing…" : stakeNum >= SPORTS_MIN_BET ? `Place bet · ${gbp(stakeNum)}` : "Place bet"}
            </button>
            <div className="sa-foot">
              Minimum {gbp(SPORTS_MIN_BET)} · Maximum {gbp(maxBet)}
            </div>
          </div>
        </>
      )}

      {info && (
        <div className="sa-info" onClick={() => setInfo(false)}>
          <div onClick={(e) => e.stopPropagation()}>
            <h3>How it works</h3>
            <p>Pick a home win, a draw or an away win at the price shown. If you are right, you get your stake times the price.</p>
            <p>Bets are settled when the match ends. A match that is called off is refunded.</p>
            <p>
              The smallest bet is {gbp(SPORTS_MIN_BET)}. The biggest is {gbp(maxBet)}, and that limit rises and falls with the money in the game. You can have up to 30 open bets.
            </p>
            <button type="button" className="sa-go" onClick={() => setInfo(false)}>
              Got it
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
