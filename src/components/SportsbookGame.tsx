"use client";

import { useCallback, useEffect, useState, type CSSProperties } from "react";
import { useGame } from "@/components/GameContext";
import { commas } from "@/lib/commas";
import { pickLabel, SPORTS_MAX_BET, SPORTS_MIN_BET, type SportsPick } from "@/lib/sportsbook";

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

const GOLD = "#b9a36a";
const SANS = "system-ui, -apple-system, Arial, sans-serif";
const gbp = (n: number) => `£${Math.round(n).toLocaleString("en-GB")}`;
const TZ = "Europe/London";
const timeOf = (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: TZ });
const dateKey = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: TZ });
const dayLabel = (iso: string) => {
  const k = dateKey(iso);
  const now = Date.now();
  if (k === dateKey(new Date(now).toISOString())) return "Today";
  if (k === dateKey(new Date(now + 86_400_000).toISOString())) return "Tomorrow";
  return new Date(iso).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "short", timeZone: TZ });
};
const dayShort = (iso: string) => {
  const l = dayLabel(iso);
  return l === "Today" || l === "Tomorrow" ? l : new Date(iso).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", timeZone: TZ });
};
const whenShort = (iso: string) => `${dayLabel(iso)} ${timeOf(iso)}`;

const chip = (on: boolean, off = false): CSSProperties => ({
  height: 26,
  padding: "0 11px",
  borderRadius: 13,
  border: on ? "1px solid #ffeeb0" : "1px solid rgba(214,182,96,.35)",
  background: on ? "linear-gradient(180deg, #f3d37a 0%, #c99a2e 55%, #8f6d1f 100%)" : "linear-gradient(180deg, #357a56 0%, #1d4d37 55%, #143626 100%)",
  color: on ? "#2a1c02" : "#efe6d2",
  fontFamily: SANS,
  fontSize: 12,
  fontWeight: 700,
  cursor: off ? "default" : "pointer",
  opacity: off ? 0.5 : 1,
  touchAction: "manipulation"
});

export default function SportsbookGame() {
  const { money, setMoney } = useGame();
  const [feed, setFeed] = useState<Feed | null>(null);
  // The biggest bet follows the money in the game, so the server says what it is right now.
  const maxBet = feed?.max ?? SPORTS_MAX_BET;
  const [sel, setSel] = useState<{ m: Match; pick: SportsPick } | null>(null);
  const [stake, setStake] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [info, setInfo] = useState(false);
  const [tab, setTab] = useState<"matches" | "bets">("matches");
  const [openComp, setOpenComp] = useState<string | null>(null);
  const [showAll, setShowAll] = useState<Record<string, boolean>>({});

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/sportsbook", { cache: "no-store" });
      const data: Feed = await response.json().catch(() => ({}));
      if (response.ok) setFeed(data);
      else setMessage(data.error || "The bookmakers could not be reached.");
    } catch {
      setMessage("Unable to connect. Please try again.");
    }
  }, []);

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
    if (stakeNum < SPORTS_MIN_BET) {
      setMessage(`The minimum bet is £${SPORTS_MIN_BET}.`);
      return;
    }
    if (stakeNum > maxBet) {
      setMessage(`The maximum bet is ${gbp(maxBet)}.`);
      return;
    }
    if (stakeNum > money) {
      setMessage("You do not have enough cash.");
      return;
    }
    setBusy(true);
    try {
      const response = await fetch("/api/sportsbook", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ matchId: sel.m.id, pick: sel.pick, stake: stakeNum })
      });
      const data: { error?: string; money?: number; odds?: number } = await response.json().catch(() => ({}));
      if (!response.ok) {
        setMessage(data.error || "The bet could not be placed.");
      } else {
        if (typeof data.money === "number") setMoney(data.money);
        setMessage(`Bet placed: ${pickLabel(sel.pick, sel.m.home, sel.m.away)} at ${(data.odds ?? 0).toFixed(2)} for ${gbp(stakeNum)}.`);
        setSel(null);
      }
      await load();
    } catch {
      setMessage("Unable to connect. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const matches = feed?.matches ?? [];
  const bets = feed?.bets ?? [];
  const openBets = bets.filter((b) => b.status === "open").length;

  // League, then day, then matches.
    const groups: { comp: string; days: { key: string; label: string; list: Match[] }[] }[] = [];
  for (const m of matches) {
    let g = groups.find((x) => x.comp === m.comp);
    if (!g) {
      g = { comp: m.comp, days: [] };
      groups.push(g);
    }
    const k = dateKey(m.kickoff);
    let d = g.days.find((x) => x.key === k);
    if (!d) {
      d = { key: k, label: dayLabel(m.kickoff), list: [] };
      g.days.push(d);
    }
    d.list.push(m);
  }

  const oddsBtn = (m: Match, p: SportsPick, label: string) => {
    const on = sel?.m.id === m.id && sel.pick === p;
    return (
      <button
        key={p}
        type="button"
        disabled={!m.open}
        onClick={() => setSel(on ? null : { m, pick: p })}
        aria-pressed={on}
        aria-label={`${pickLabel(p, m.home, m.away)} at ${oddsOf(m, p).toFixed(2)}`}
        style={{
          width: 50,
          height: 32,
          flexShrink: 0,
          borderRadius: 7,
          border: on ? "1px solid #ffeeb0" : "1px solid rgba(214,182,96,.3)",
          background: on ? "linear-gradient(180deg, #f3d37a, #c99a2e)" : "linear-gradient(180deg, rgba(255,255,255,.07), rgba(0,0,0,.35))",
          color: on ? "#2a1c02" : "#f1e8d3",
          fontFamily: SANS,
          fontSize: 13,
          lineHeight: 1.1,
          padding: 0,
          opacity: m.open ? 1 : 0.4,
          cursor: m.open ? "pointer" : "default",
          touchAction: "manipulation"
        }}
      >
        <span style={{ display: "block", fontSize: 8, opacity: 0.65 }}>{label}</span>
        <b>{oddsOf(m, p).toFixed(2)}</b>
      </button>
    );
  };

  const statusColour = (st: string) => (st === "won" ? "#a7dc78" : st === "lost" ? "#e58a80" : st === "void" ? "#d4cab2" : "#f4e04a");

  const tabBtn = (id: "matches" | "bets", text: string) => (
    <button
      type="button"
      onClick={() => setTab(id)}
      aria-pressed={tab === id}
      style={{
        flex: 1,
        height: 30,
        borderRadius: 15,
        border: tab === id ? "1px solid #ffeeb0" : "1px solid rgba(214,182,96,.3)",
        background: tab === id ? "linear-gradient(180deg, #f3d37a, #b98a26)" : "rgba(0,0,0,.3)",
        color: tab === id ? "#2a1c02" : "#e8dfc9",
        fontFamily: SANS,
        fontSize: 12,
        fontWeight: 700,
        cursor: "pointer",
        touchAction: "manipulation"
      }}
    >
      {text}
    </button>
  );

  return (
    <section
      style={{
        width: "calc(100% + 6px)",
        margin: "0 -3px",
        boxSizing: "border-box",
        border: `2px solid ${GOLD}`,
        borderRadius: 8,
        background: "radial-gradient(ellipse at 50% 20%, #1f5a3a 0%, #123a25 65%, #0c2a1a 100%)",
        color: "#e8e0d4",
        boxShadow: "0 2px 12px rgba(0,0,0,.65)"
      }}
    >
      <div style={{ padding: "6px 8px", minHeight: 44, display: "flex", alignItems: "center", justifyContent: "center", position: "relative", boxSizing: "border-box", background: "linear-gradient(180deg, #2a6b47, #123a25)", borderBottom: `2px solid ${GOLD}`, borderRadius: "6px 6px 0 0" }}>
        <div style={{ textAlign: "center", lineHeight: 1.15 }}>
          <strong style={{ display: "block", color: "#f7efdb", fontFamily: "Georgia, serif", fontSize: 16, fontWeight: 700, letterSpacing: 1, textShadow: "0 1px 2px #000" }}>⚽ SPORTSBOOK</strong>
          <span style={{ fontFamily: SANS, fontSize: 10, color: "#cfc3a3" }}>Football · Win, draw or lose</span>
        </div>
        <button
          type="button"
          onClick={() => setInfo((v) => !v)}
          aria-expanded={info}
          aria-label="How to play"
          title="How to play"
          style={{ position: "absolute", right: 8, top: "50%", transform: "translateY(-50%)", width: 24, height: 24, padding: 0, borderRadius: 12, border: "1px solid rgba(244,223,183,.7)", background: info ? "rgba(244,223,183,.25)" : "transparent", color: "#f4dfb7", fontSize: 14, fontWeight: 700, fontFamily: "Georgia, serif", cursor: "pointer" }}
        >
          i
        </button>
      </div>

      {info && (
        <div style={{ margin: "8px auto 0", width: "95%", boxSizing: "border-box", padding: "8px 10px", borderRadius: 6, background: "rgba(0,0,0,.42)", border: "1px solid rgba(185,163,106,.55)", fontFamily: SANS, fontSize: 12, lineHeight: 1.45, color: "#f1e8d3" }}>
          <div style={{ fontWeight: 700, color: "#ddc18d", marginBottom: 4 }}>How to play</div>
          <ol style={{ margin: 0, paddingLeft: 18 }}>
            <li>These are real football matches. Bet on who wins after 90 minutes: 1 is the home side, X is a draw, 2 is the away side.</li>
            <li>Tap a price, type your stake and press Place bet.</li>
            <li>Your stake is taken at once and the price is locked in. Betting closes at kick-off.</li>
            <li>When the match ends, a win is paid your stake times the price. It is added to your cash and you get a message.</li>
            <li>If a match is called off, your stake is given back.</li>
          </ol>
          <div style={{ marginTop: 4, color: "#d4cab2" }}>Extra time and penalties do not count. You can have 30 open bets at once.</div>
        </div>
      )}

      <div style={{ margin: "8px auto 0", width: "95%", display: "flex", alignItems: "center", gap: 6 }}>
        {tabBtn("matches", "Matches")}
        {tabBtn("bets", openBets > 0 ? `My bets (${openBets})` : "My bets")}
                <div style={{ flexShrink: 0, height: 30, padding: "0 10px", display: "flex", alignItems: "center", borderRadius: 15, background: "rgba(0,0,0,.4)", border: "1px solid rgba(214,182,96,.3)", fontFamily: SANS, fontSize: 12, fontWeight: 700, color: "#f4e9c8" }}>{gbp(money)}</div>
      </div>

      {message && (
        <button
          type="button"
          onClick={() => setMessage("")}
          style={{ display: "block", margin: "8px auto 0", width: "95%", padding: "6px 8px", borderRadius: 6, background: "rgba(0,0,0,.4)", border: "1px solid rgba(214,182,96,.35)", textAlign: "center", fontSize: 12, lineHeight: 1.3, color: "#f1e8d3", boxSizing: "border-box", fontFamily: SANS, cursor: "pointer" }}
        >
          {message}
        </button>
      )}

      {tab === "matches" && (
        <div style={{ paddingTop: 8 }}>
          {feed && feed.configured === false && (
            <div style={{ margin: "0 auto 10px", width: "95%", textAlign: "center", fontSize: 12, color: "#d4cab2", fontFamily: SANS }}>The bookmakers are not open yet. Check back soon.</div>
          )}
          {feed && feed.configured !== false && matches.length === 0 && (
            <div style={{ margin: "0 auto 10px", width: "95%", textAlign: "center", fontSize: 12, color: "#d4cab2", fontFamily: SANS }}>No matches to bet on right now. Check back later.</div>
          )}
          {!feed && <div style={{ margin: "0 auto 10px", textAlign: "center", fontSize: 12, color: "#d4cab2" }}>Loading...</div>}

          {groups.map((g) => {
                      const isOpen = (openComp ?? groups[0]?.comp) === g.comp;
            const all = g.days.flatMap((d) => d.list);
            const shown = showAll[g.comp] ? all : all.slice(0, 6);
            return (
              <div key={g.comp} style={{ margin: "0 auto 6px", width: "95%", borderRadius: 8, overflow: "hidden", border: "1px solid rgba(185,163,106,.4)", background: "rgba(0,0,0,.22)" }}>
                <button
                  type="button"
                  onClick={() => setOpenComp(isOpen ? "" : g.comp)}
                  aria-expanded={isOpen}
                  style={{ display: "flex", width: "100%", alignItems: "center", justifyContent: "space-between", padding: "6px 10px", border: 0, fontFamily: "Georgia, serif", fontSize: 13, fontWeight: 700, color: "#2a1c02", background: "linear-gradient(180deg, #e6c460, #a98228)", cursor: "pointer", textAlign: "left" }}
                >
                  <span>{g.comp}</span>
                  <span style={{ fontFamily: SANS, fontSize: 11 }}>
                    {all.length} {isOpen ? "▴" : "▾"}
                  </span>
                </button>
                {isOpen &&
                  shown.map((m) => (
                    <div key={m.id} style={{ display: "flex", alignItems: "center", gap: 6, padding: "5px 6px 5px 8px", borderTop: "1px solid rgba(255,255,255,.06)" }}>
                      <div style={{ flexShrink: 0, width: 46, textAlign: "center", fontFamily: SANS, fontSize: 10, lineHeight: 1.25, color: m.open ? "#d4cab2" : "#e58a80" }}>
                        {m.open ? (
                          <>
                            {dayShort(m.kickoff)}
                            <br />
                            <b style={{ fontSize: 11, color: "#f1e8d3" }}>{timeOf(m.kickoff)}</b>
                          </>
                        ) : (
                          "Closed"
                        )}
                      </div>
                      <div style={{ flex: 1, minWidth: 0, fontFamily: SANS, fontSize: 12, lineHeight: 1.3, color: "#f7efdb" }}>
                        <div style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{m.home}</div>
                        <div style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{m.away}</div>
                      </div>
                      <div style={{ display: "flex", gap: 3, flexShrink: 0 }}>
                        {oddsBtn(m, "home", "1")}
                        {oddsBtn(m, "draw", "X")}
                        {oddsBtn(m, "away", "2")}
                      </div>
                    </div>
                  ))}
                {isOpen && all.length > 6 && (
                  <button type="button" onClick={() => setShowAll((v) => ({ ...v, [g.comp]: !v[g.comp] }))} style={{ display: "block", width: "100%", height: 26, border: 0, borderTop: "1px solid rgba(255,255,255,.06)", background: "rgba(0,0,0,.25)", color: "#ddc18d", fontFamily: SANS, fontSize: 11, fontWeight: 700, cursor: "pointer" }}>
                    {showAll[g.comp] ? "Show fewer" : `Show all ${all.length}`}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {tab === "bets" && (
        <div style={{ margin: "8px auto 0", width: "95%" }}>
          {bets.length === 0 && <div style={{ padding: "14px 0", textAlign: "center", fontSize: 12, color: "#d4cab2", fontFamily: SANS }}>You have not placed any bets yet.</div>}
          {bets.map((b) => (
            <div key={b.id} style={{ marginBottom: 6, padding: "6px 10px", borderRadius: 7, background: "rgba(0,0,0,.3)", borderLeft: `4px solid ${statusColour(b.status)}`, fontFamily: SANS, fontSize: 11.5, lineHeight: 1.4 }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                <span style={{ color: "#f7efdb", minWidth: 0 }}>
                  {b.home} v {b.away}
                  {b.score ? ` (${b.score})` : ""}
                </span>
                <b style={{ color: statusColour(b.status), textTransform: "capitalize" }}>{b.status}</b>
              </div>
              <div style={{ color: "#e8dfc9" }}>
                {pickLabel(b.pick, b.home, b.away)} at {b.odds.toFixed(2)}
              </div>
              <div style={{ color: "#bdb294" }}>
                Stake {gbp(b.stake)}
                {b.status === "won" ? ` · paid ${gbp(b.payout)}` : b.status === "void" ? " · refunded" : b.status === "open" ? ` · returns ${gbp(Math.floor(b.stake * b.odds))} · ${whenShort(b.kickoff)}` : ""}
              </div>
            </div>
          ))}
        </div>
      )}

      <div style={{ textAlign: "center", fontFamily: SANS, fontSize: 11, lineHeight: 1.4, color: "#bdb294", padding: "4px 8px 10px" }}>
        Maximum bet {gbp(maxBet)} · Minimum {gbp(SPORTS_MIN_BET)}
      </div>

      {sel && (
        <div style={{ position: "sticky", bottom: 6, zIndex: 5, margin: "0 auto 8px", width: "95%", boxSizing: "border-box", padding: "8px 10px", borderRadius: 10, background: "linear-gradient(180deg, #0f2a1c, #08170f)", border: "1px solid #ffeeb0", boxShadow: "0 -4px 16px rgba(0,0,0,.7)", fontFamily: SANS, fontSize: 12 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 700, color: "#f4dfb7" }}>
                {pickLabel(sel.pick, sel.m.home, sel.m.away)} <span style={{ color: "#f3d37a" }}>@ {oddsOf(sel.m, sel.pick).toFixed(2)}</span>
              </div>
              <div style={{ color: "#bdb294", fontSize: 11 }}>
                {sel.m.home} v {sel.m.away}
              </div>
            </div>
            <button type="button" onClick={() => setSel(null)} aria-label="Close bet slip" style={{ flexShrink: 0, width: 24, height: 24, padding: 0, borderRadius: 12, border: "1px solid rgba(244,223,183,.5)", background: "transparent", color: "#f4dfb7", fontSize: 13, cursor: "pointer" }}>
              ✕
            </button>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 6 }}>
            <span style={{ fontSize: 13, color: "#d4cab2" }}>£</span>
            <input
              type="text"
              inputMode="numeric"
              value={commas(stake)}
              onChange={(e) => setStake(e.target.value.replace(/[^0-9]/g, ""))}
              placeholder="Stake"
              aria-label="Stake"
              style={{ flex: 1, minWidth: 0, height: 30, padding: "0 8px", background: "#f1e8d3", color: "#1b1b18", border: 0, borderRadius: 4, fontSize: 16, boxSizing: "border-box" }}
            />
            <button type="button" style={chip(false)} onClick={() => setStake(String(Math.min(maxBet, Math.max(SPORTS_MIN_BET, Math.floor((stakeNum || 200) / 2)))))}>
              ½
            </button>
            <button type="button" style={chip(false)} onClick={() => setStake(String(Math.min(maxBet, Math.max(SPORTS_MIN_BET, (stakeNum || 50) * 2))))}>
              2x
            </button>
            <button type="button" style={chip(false)} onClick={() => setStake(String(Math.min(maxBet, Math.max(SPORTS_MIN_BET, Math.floor(money)))))}>
              Max
            </button>
          </div>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginTop: 8 }}>
            <span style={{ color: "#f1e8d3" }}>
              Returns <b style={{ color: "#f3d37a" }}>{gbp(returns)}</b>
            </span>
            <button
              type="button"
              onClick={() => void place()}
              disabled={busy}
              style={{ padding: "0 22px", height: 32, borderRadius: 16, background: "linear-gradient(180deg, #6aa5ff 0%, #2f6ae0 50%, #1c3f9a 100%)", color: "#fff", border: "1px solid #d5e5ff", fontFamily: SANS, fontWeight: 700, fontSize: 13, opacity: busy ? 0.55 : 1, cursor: busy ? "default" : "pointer", touchAction: "manipulation" }}
            >
              Place bet
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
