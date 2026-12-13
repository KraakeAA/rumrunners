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

type Feed = { configured?: boolean; matches?: Match[]; bets?: Bet[]; error?: string };

const GOLD = "#b9a36a";
const gbp = (n: number) => `£${Math.round(n).toLocaleString("en-GB")}`;
const when = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", { weekday: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" });

const chip = (on: boolean, off = false): CSSProperties => ({
  height: 24,
  padding: "0 10px",
  borderRadius: 12,
  border: on ? "1px solid #ffeeb0" : "1px solid rgba(214,182,96,.35)",
  background: on ? "linear-gradient(180deg, #f3d37a 0%, #c99a2e 55%, #8f6d1f 100%)" : "linear-gradient(180deg, #357a56 0%, #1d4d37 55%, #143626 100%)",
  color: on ? "#2a1c02" : "#efe6d2",
  fontFamily: "system-ui, -apple-system, Arial, sans-serif",
  fontSize: 12,
  fontWeight: 700,
  cursor: off ? "default" : "pointer",
  opacity: off ? 0.5 : 1,
  touchAction: "manipulation"
});

export default function SportsbookGame() {
  const { money, setMoney } = useGame();
  const [feed, setFeed] = useState<Feed | null>(null);
  const [sel, setSel] = useState<{ m: Match; pick: SportsPick } | null>(null);
  const [stake, setStake] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [info, setInfo] = useState(false);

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
    if (stakeNum > SPORTS_MAX_BET) {
      setMessage(`The maximum bet is ${gbp(SPORTS_MAX_BET)}.`);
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
  const groups: { comp: string; list: Match[] }[] = [];
  for (const m of matches) {
    const g = groups.find((x) => x.comp === m.comp);
    if (g) g.list.push(m);
    else groups.push({ comp: m.comp, list: [m] });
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
        style={{
          flex: 1,
          height: 34,
          borderRadius: 6,
          border: on ? "1px solid #ffeeb0" : "1px solid rgba(214,182,96,.35)",
          background: on ? "linear-gradient(180deg, #f3d37a, #c99a2e)" : "rgba(0,0,0,.35)",
          color: on ? "#2a1c02" : "#f1e8d3",
          fontFamily: "system-ui, sans-serif",
          fontSize: 12,
          lineHeight: 1.1,
          opacity: m.open ? 1 : 0.4,
          cursor: m.open ? "pointer" : "default",
          touchAction: "manipulation"
        }}
      >
        <span style={{ display: "block", fontSize: 9, opacity: 0.75 }}>{label}</span>
        <b>{oddsOf(m, p).toFixed(2)}</b>
      </button>
    );
  };

  const statusColour = (s: string) => (s === "won" ? "#a7dc78" : s === "lost" ? "#e58a80" : s === "void" ? "#d4cab2" : "#f4e04a");

  return (
    <section
      style={{
        width: "calc(100% + 6px)",
        margin: "0 -3px",
        boxSizing: "border-box",
        overflow: "hidden",
        border: `2px solid ${GOLD}`,
        borderRadius: 6,
        background: "radial-gradient(ellipse at 50% 30%, #1f5a3a 0%, #123a25 70%, #0c2a1a 100%)",
        color: "#e8e0d4",
        boxShadow: "0 2px 12px rgba(0,0,0,.65)"
      }}
    >
      <div style={{ padding: "4px 8px", minHeight: 36, display: "flex", alignItems: "center", justifyContent: "center", position: "relative", boxSizing: "border-box", background: "linear-gradient(180deg, #2a6b47, #123a25)", borderBottom: `2px solid ${GOLD}` }}>
        <strong style={{ color: "#f7efdb", fontFamily: "system-ui, -apple-system, Arial, sans-serif", fontSize: 14, fontWeight: 500, textShadow: "0 1px 2px #000" }}>Sportsbook</strong>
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
        <div style={{ margin: "8px auto 0", width: "95%", boxSizing: "border-box", padding: "8px 10px", borderRadius: 6, background: "rgba(0,0,0,.42)", border: "1px solid rgba(185,163,106,.55)", fontFamily: "system-ui, sans-serif", fontSize: 12, lineHeight: 1.45, color: "#f1e8d3" }}>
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

      <div style={{ margin: "8px auto", width: "95%", minHeight: 30, padding: "5px 8px", borderRadius: 6, background: "rgba(0,0,0,.35)", textAlign: "center", fontSize: 11, lineHeight: 1.3, color: "#f1e8d3", display: "flex", alignItems: "center", justifyContent: "center", boxSizing: "border-box", fontFamily: "system-ui, sans-serif" }}>
        {message || "Pick a match, tap a price and place your bet."}
      </div>

      {sel && (
        <div style={{ margin: "0 auto 8px", width: "95%", boxSizing: "border-box", padding: "8px 10px", borderRadius: 6, background: "rgba(0,0,0,.5)", border: "1px solid #ffeeb0", fontFamily: "system-ui, sans-serif", fontSize: 12 }}>
          <div style={{ fontWeight: 700, color: "#f4dfb7" }}>
            {pickLabel(sel.pick, sel.m.home, sel.m.away)} at {oddsOf(sel.m, sel.pick).toFixed(2)}
          </div>
          <div style={{ color: "#d4cab2", marginBottom: 6 }}>
            {sel.m.home} v {sel.m.away}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
            <span style={{ fontSize: 13, color: "#d4cab2" }}>£</span>
            <input
              type="text"
              inputMode="numeric"
              value={commas(stake)}
              onChange={(e) => setStake(e.target.value.replace(/[^0-9]/g, ""))}
              placeholder="Stake"
              aria-label="Stake"
              style={{ width: "min(34%, 130px)", height: 30, padding: "0 8px", background: "#f1e8d3", color: "#1b1b18", border: 0, borderRadius: 4, fontSize: 16, boxSizing: "border-box" }}
            />
            <button type="button" style={chip(false)} onClick={() => setStake(String(Math.min(SPORTS_MAX_BET, Math.max(SPORTS_MIN_BET, Math.floor((stakeNum || 200) / 2)))))}>
              ½
            </button>
            <button type="button" style={chip(false)} onClick={() => setStake(String(Math.min(SPORTS_MAX_BET, Math.max(SPORTS_MIN_BET, (stakeNum || 50) * 2))))}>
              2x
            </button>
            <button type="button" style={chip(false)} onClick={() => setStake(String(Math.min(SPORTS_MAX_BET, Math.max(SPORTS_MIN_BET, Math.floor(money)))))}>
              Max
            </button>
          </div>
          <div style={{ marginTop: 6, color: "#f1e8d3" }}>Returns {gbp(returns)} if it wins.</div>
          <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
            <button
              type="button"
              onClick={() => void place()}
              disabled={busy}
              style={{ padding: "0 18px", height: 30, borderRadius: 15, background: "linear-gradient(180deg, #6aa5ff 0%, #2f6ae0 50%, #1c3f9a 100%)", color: "#fff", border: "1px solid #d5e5ff", fontFamily: "system-ui, sans-serif", fontWeight: 700, fontSize: 13, opacity: busy ? 0.55 : 1, cursor: busy ? "default" : "pointer", touchAction: "manipulation" }}
            >
              Place bet
            </button>
            <button type="button" onClick={() => setSel(null)} style={{ ...chip(false), height: 30, borderRadius: 15, padding: "0 16px", fontSize: 13 }}>
              Clear
            </button>
          </div>
        </div>
      )}

      <div style={{ textAlign: "center", fontSize: 13, color: "#f1e8d3", paddingBottom: 6 }}>£{Math.round(money).toLocaleString("en-GB")}</div>

      {feed && feed.configured === false && (
        <div style={{ margin: "0 auto 10px", width: "95%", textAlign: "center", fontSize: 12, color: "#d4cab2", fontFamily: "system-ui, sans-serif" }}>The bookmakers are not open yet. Check back soon.</div>
      )}
      {feed && feed.configured !== false && matches.length === 0 && (
        <div style={{ margin: "0 auto 10px", width: "95%", textAlign: "center", fontSize: 12, color: "#d4cab2", fontFamily: "system-ui, sans-serif" }}>No matches to bet on right now. Check back later.</div>
      )}
      {!feed && <div style={{ margin: "0 auto 10px", textAlign: "center", fontSize: 12, color: "#d4cab2" }}>Loading...</div>}

      {groups.map((g) => (
        <div key={g.comp} style={{ margin: "0 auto 8px", width: "95%" }}>
          <div style={{ fontFamily: "system-ui, sans-serif", fontSize: 11, fontWeight: 700, letterSpacing: 0.3, color: "#ddc18d", padding: "2px 2px 4px", borderBottom: "1px solid rgba(185,163,106,.45)", marginBottom: 4 }}>{g.comp}</div>
          {g.list.map((m) => (
            <div key={m.id} style={{ padding: "5px 0", borderBottom: "1px solid rgba(255,255,255,.07)" }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 8, fontFamily: "system-ui, sans-serif", fontSize: 12, lineHeight: 1.3, marginBottom: 4 }}>
                <span style={{ color: "#f7efdb" }}>
                  {m.home} v {m.away}
                </span>
                <span style={{ color: m.open ? "#d4cab2" : "#e58a80", whiteSpace: "nowrap", fontSize: 11 }}>{m.open ? when(m.kickoff) : "Closed"}</span>
              </div>
              <div style={{ display: "flex", gap: 5 }}>
                {oddsBtn(m, "home", "1")}
                {oddsBtn(m, "draw", "X")}
                {oddsBtn(m, "away", "2")}
              </div>
            </div>
          ))}
        </div>
      ))}

      {bets.length > 0 && (
        <div style={{ margin: "6px auto 0", width: "95%" }}>
          <div style={{ fontFamily: "system-ui, sans-serif", fontSize: 11, fontWeight: 700, letterSpacing: 0.3, color: "#ddc18d", padding: "2px 2px 4px", borderBottom: "1px solid rgba(185,163,106,.45)", marginBottom: 4 }}>My bets</div>
          {bets.map((b) => (
            <div key={b.id} style={{ padding: "5px 0", borderBottom: "1px solid rgba(255,255,255,.07)", fontFamily: "system-ui, sans-serif", fontSize: 11, lineHeight: 1.35 }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                <span style={{ color: "#f7efdb" }}>
                  {b.home} v {b.away}
                  {b.score ? ` (${b.score})` : ""}
                </span>
                <b style={{ color: statusColour(b.status), textTransform: "capitalize" }}>{b.status}</b>
              </div>
              <div style={{ color: "#d4cab2" }}>
                {pickLabel(b.pick, b.home, b.away)} at {b.odds.toFixed(2)}, stake {gbp(b.stake)}
                {b.status === "won" ? `, paid ${gbp(b.payout)}` : b.status === "void" ? ", refunded" : b.status === "open" ? `, returns ${gbp(Math.floor(b.stake * b.odds))}` : ""}
              </div>
            </div>
          ))}
        </div>
      )}

      <div style={{ textAlign: "center", fontSize: 11, lineHeight: 1.4, color: "#f1e8d3", padding: "10px 8px 10px" }}>
        <b>Maximum bet:</b> {gbp(SPORTS_MAX_BET)}
      </div>
    </section>
  );
}
