"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { InfoButton } from "@/components/CasinoInfo";

type Props = {
  cash: number;
  onCash: (cash: number) => void;
  ownerName?: string | null;
  ownerCrewColor?: string | null;
  wealth?: string | null;
  maxBet?: number;
  onPlayed?: (info: { takeover: boolean; previousOwner: string | null; payout: number; win?: number }) => void;
};

type Result = {
  money?: number;
  bet?: number;
  payout?: number;
  fullPayout?: number;
  reels?: string[];
  multiplier?: number;
  combination?: string;
  takeover?: boolean;
  previousOwner?: string | null;
  error?: string;
};

const IMG: Record<string, string> = {
  "7": "/seven.png",
  BAR: "/bar-rum.png",
  "🍒": "/cherries.png",
  "🍊": "/orange.png"
};
const SYMBOLS = ["7", "BAR", "🍒", "🍊"];
const STEPS = [
  1, 2, 5, 10, 25, 50, 100, 250, 500, 1_000, 2_500, 5_000, 10_000, 25_000, 50_000, 100_000, 250_000, 500_000,
  1_000_000, 2_500_000, 5_000_000, 10_000_000, 25_000_000, 50_000_000, 100_000_000, 250_000_000, 500_000_000,
  1_000_000_000, 2_000_000_000
];

const gbp = (n: number) => `£${n.toLocaleString("en-GB")}`;
const LOOPS = [
  ["7", "🍒", "BAR", "🍊", "7", "🍊", "BAR", "🍒"],
  ["BAR", "🍊", "7", "🍒", "🍊", "BAR", "7", "🍒"],
  ["🍊", "7", "🍒", "BAR", "🍒", "7", "🍊", "BAR"]
];
const rnd = () => SYMBOLS[Math.floor(Math.random() * SYMBOLS.length)];
const wait = (ms: number) => new Promise((r) => window.setTimeout(r, ms));

const css = `
.sl { container-type: inline-size; width: 100%; max-width: 460px; margin: 0 auto; touch-action: manipulation; user-select: none; -webkit-user-select: none; }
.sl-cab { padding: 2.2cqw; border-radius: 3cqw; background: linear-gradient(135deg, #8d857e, #d2cac3 38%, #918982 70%, #bdb4ad); box-shadow: 0 4px 14px rgba(0,0,0,.6); }
.sl-panel { margin-top: 2cqw; padding: 3cqw; background: linear-gradient(180deg, #10123a, #1b1e66); border: 1.2cqw solid #efe6dd; border-color: #f4ece4 #b9aea5 #b9aea5 #f4ece4; box-sizing: border-box; }
.sl-panel:first-child { margin-top: 0; }
.sl-title { text-align: center; font-family: Georgia, 'Times New Roman', serif; font-weight: 900; font-style: italic; font-size: 9.4cqw; line-height: 1; padding: 1.5cqw 0 2.5cqw; letter-spacing: -.2cqw; }
.sl-title .a { color: #f4c63c; -webkit-text-stroke: .5cqw #3a2a05; paint-order: stroke fill; text-shadow: 0 .6cqw 0 #6b4a05; }
.sl-title .b { color: #d63a2e; -webkit-text-stroke: .5cqw #2a0705; paint-order: stroke fill; margin-left: 1.5cqw; font-size: 11cqw; text-shadow: 0 .6cqw 0 #5a120d; }
.sl-prize { margin: 0 auto; width: 62%; text-align: center; }
.sl-prize.sm { width: 46%; margin-top: 2cqw; }
.sl-prize .v { display: block; padding: 1.2cqw 0; background: #17120f; border: .5cqw solid #9d948c; color: #ee5a4a; font-size: 6.2cqw; letter-spacing: .2cqw; font-family: ui-monospace, 'Courier New', monospace; }
.sl-prize.sm .v { font-size: 4.2cqw; }
.sl-prize .l { display: block; margin-top: .6cqw; font-size: 3.6cqw; color: #cfd0e6; letter-spacing: .15cqw; font-family: system-ui, sans-serif; }
.sl-prize.sm .l { font-size: 3cqw; }
.sl-reels { display: grid; grid-template-columns: repeat(3, 1fr); gap: 2cqw; position: relative; }
.sl-reel { position: relative; height: 31cqw; overflow: hidden; background: #fff; border: .6cqw solid #3a3a3a; box-sizing: border-box; }
.sl-strip { position: absolute; left: 0; right: 0; top: 0; will-change: transform; }
.sl-strip.rest { transform: translateY(-15cqw); animation: slSettle .22s ease-out; }
.sl-strip.spin { animation: slSpin .3s linear infinite; filter: blur(1.1px); }
.sl-cell { height: 20cqw; display: grid; place-items: center; padding: 1.6cqw; box-sizing: border-box; }
.sl-cell img { width: 100%; height: 100%; object-fit: contain; display: block; pointer-events: none; }
.sl-shade { position: absolute; inset: 0; pointer-events: none; background: linear-gradient(180deg, rgba(0,0,0,.65), rgba(0,0,0,0) 26%, rgba(0,0,0,0) 74%, rgba(0,0,0,.65)); }
.sl-line { position: absolute; left: 0; right: 0; top: calc(50% - .4cqw); height: .8cqw; background: #111; pointer-events: none; z-index: 2; }
.sl-line.win { background: #f4c63c; box-shadow: 0 0 2cqw #f4c63c; animation: slBlink .5s steps(2) infinite; }
.sl-row { display: grid; grid-template-columns: 5fr 5fr; gap: 3cqw; margin-top: 3cqw; align-items: end; }
.sl-lab { font-size: 3.7cqw; color: #e3e4f5; margin-bottom: .8cqw; font-family: system-ui, sans-serif; letter-spacing: .1cqw; }
.sl-led { appearance: none; -webkit-appearance: none; position: relative; height: 10cqw; background: #000; border: .5cqw solid #9d948c; overflow: hidden; display: block; width: 100%; box-sizing: border-box; padding: 0; text-align: right; color: #ff4a3a; font-family: ui-monospace, 'Courier New', monospace; font-weight: 700; font-size: 7.4cqw; line-height: 9cqw; letter-spacing: .5cqw; }
.sl-led .ghost { position: absolute; right: 1.4cqw; top: 0; color: #3b1210; }
.sl-led .num { position: absolute; right: 1.4cqw; top: 0; text-shadow: 0 0 1.4cqw rgba(255,74,58,.7); }
.sl-led input { position: absolute; inset: 0; width: 100%; height: 100%; box-sizing: border-box; border: 0; background: #000; color: #ff4a3a; font: inherit; text-align: right; padding: 0 1.4cqw; outline: 0; }
.sl-win { height: 10cqw; background: #000; border: .5cqw solid #9d948c; display: grid; place-items: center; box-sizing: border-box; font-style: italic; font-weight: 800; font-size: 5.2cqw; color: #f4c63c; font-family: system-ui, sans-serif; }
.sl-win.on { animation: slBlink .45s steps(2) 6; }
.sl-ctrl { margin-top: 2cqw; display: flex; gap: 1.6cqw; padding: 2cqw; background: linear-gradient(180deg, #cfc7c0, #8f8780); border-top: .5cqw solid #f4ece4; align-items: stretch; }
.sl-ctrl .gap { flex: 1; min-width: 0; }
.sl-b { appearance: none; -webkit-appearance: none; border: .4cqw solid #5d5752; border-bottom-width: 1.2cqw; border-radius: 2cqw; background: linear-gradient(180deg, #d5cdc6, #a39a93); color: #1c1815; font-family: Impact, 'Arial Narrow', 'Helvetica Neue', sans-serif; font-size: 5.6cqw; line-height: 1; letter-spacing: .1cqw; padding: 2.4cqw 0; min-width: 11.5cqw; cursor: pointer; text-align: center; }
.sl-b.wide { min-width: 19cqw; }
.sl-b small { display: block; font-size: 5cqw; }
.sl-b:active:not(:disabled) { transform: translateY(.5cqw); border-bottom-width: .8cqw; }
.sl-b:disabled { opacity: .55; cursor: default; }
.sl-b.on { background: linear-gradient(180deg, #f4d77a, #c9a43a); }
.sl-info { margin-top: 2.5cqw; padding: 3cqw; background: #3d3936; border: .5cqw solid #6d6762; color: #f1e8d3; font-size: 3.9cqw; line-height: 1.7; font-family: system-ui, sans-serif; }
.sl-info .k { display: inline-block; min-width: 31cqw; text-align: right; margin-right: 2cqw; font-weight: 700; }
@keyframes slSpin { from { transform: translateY(-160cqw); } to { transform: translateY(0); } }
@keyframes slSettle { from { transform: translateY(-21cqw); } to { transform: translateY(-15cqw); } }
@keyframes slBlink { 50% { opacity: .35; } }
`;

function Cell({ s }: { s: string }) {
  return (
    <div className="sl-cell">
      <img src={IMG[s] ?? IMG["7"]} alt="" draggable={false} />
    </div>
  );
}

export default function SlotsMachine({ cash, onCash, ownerName, wealth, maxBet, onPlayed }: Props) {
  const limit = maxBet ?? 2_000_000_000;
  const [bet, setBet] = useState(10);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [stopped, setStopped] = useState(3);
  const [reels, setReels] = useState<string[]>(["7", "BAR", "🍒"]);
  const [around, setAround] = useState<string[][]>([
    ["🍊", "BAR"],
    ["BAR", "7"],
    ["🍊", "🍊"]
  ]);
  const [result, setResult] = useState<Result | null>(null);
  const [message, setMessage] = useState("");
  const [fast, setFast] = useState(false);
  const [auto, setAuto] = useState(false);
  const [spins, setSpins] = useState(0);
  const busyRef = useRef(false);
  const live = useRef({ bet, fast, cash, auto });
  live.current = { bet, fast, cash, auto };

  // A reel that is still turning shows a long loop of symbols that scrolls.
  const loops = LOOPS;

  const play = useCallback(async () => {
    if (busyRef.current) return;
    const stake = live.current.bet;
    if (!Number.isSafeInteger(stake) || stake < 1) return setMessage("Enter a valid whole-number bet.");
    if (stake > limit) return setMessage(`The maximum bet here is ${gbp(limit)}.`);
    if (stake > live.current.cash) {
      setAuto(false);
      return setMessage("You do not have enough cash.");
    }

    busyRef.current = true;
    setBusy(true);
    setMessage("");
    setResult(null);
    setStopped(0);
    const started = Date.now();
    const quick = live.current.fast;

    try {
      const r = await fetch("/api/game/slots", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bet: stake })
      });
      const data: Result = await r.json().catch(() => ({}));

      if (!r.ok) {
        setMessage(data.error || "The game could not be played.");
        setAuto(false);
        setStopped(3);
        return;
      }

      await wait(Math.max(0, (quick ? 350 : 900) - (Date.now() - started)));
      const final = data.reels && data.reels.length === 3 ? data.reels : ["7", "BAR", "🍒"];
      setReels(final);
      setAround([0, 1, 2].map(() => [rnd(), rnd()]));
      for (let i = 1; i <= 3; i++) {
        setStopped(i);
        await wait(quick ? 130 : 320);
      }
      setResult(data);
      if (typeof data.money === "number") onCash(data.money);
      onPlayed?.({
        takeover: Boolean(data.takeover),
        previousOwner: data.previousOwner ?? null,
        payout: data.payout || 0,
        win: data.fullPayout ?? data.payout ?? 0
      });
    } catch {
      setMessage("Unable to connect. Please try again.");
      setAuto(false);
      setStopped(3);
    } finally {
      busyRef.current = false;
      setBusy(false);
      setSpins((n) => n + 1);
    }
  }, [limit, onCash, onPlayed]);

  // Auto spin: after each spin finishes, go again until it is switched off or something goes wrong.
  useEffect(() => {
    if (!auto || busy) return;
    const t = window.setTimeout(() => {
      if (live.current.auto) play();
    }, live.current.fast ? 350 : 800);
    return () => window.clearTimeout(t);
  }, [auto, busy, spins, play]);

  function step(dir: 1 | -1) {
    if (busy) return;
    const cap = Math.min(limit, 2_000_000_000);
    if (dir === 1) {
      const next = STEPS.find((s) => s > bet && s <= cap);
      setBet(next ?? Math.min(cap, bet));
    } else {
      const prev = [...STEPS].reverse().find((s) => s < bet);
      setBet(prev ?? 1);
    }
  }

  function commitDraft() {
    const n = parseInt(draft.replace(/\D/g, ""), 10);
    if (Number.isSafeInteger(n) && n >= 1) setBet(Math.min(n, Math.min(limit, 2_000_000_000)));
    setEditing(false);
  }

  const win = result?.fullPayout ?? result?.payout ?? 0;
  const won = !busy && win > 0;
  const fmt = (n: number) => n.toLocaleString("en-GB");

  return (
    <section style={{ width: "100%", padding: "4px 6px 10px", boxSizing: "border-box" }}>
      <style>{css}</style>
      <div className="sl">
        <div className="sl-cab">
          <div className="sl-panel">
            <div className="sl-title">
              <span className="a">Speakeasy</span>
              <span className="b">777</span>
            </div>
            <div className="sl-prize">
              <span className="v">{gbp(bet * 500)}</span>
              <span className="l">777 PAYS ×500</span>
            </div>
            <div className="sl-prize sm">
              <span className="v">{gbp(bet * 100)}</span>
              <span className="l">BAR BAR BAR ×100</span>
            </div>
          </div>

          <div className="sl-panel">
            <div className="sl-reels">
              {[0, 1, 2].map((i) => {
                const spinning = busy && i >= stopped;
                return (
                  <div className="sl-reel" key={i}>
                    {spinning ? (
                      <div className="sl-strip spin" style={{ animationDuration: `${0.3 + i * 0.03}s` }}>
                        {[...loops[i], ...loops[i]].map((s, k) => (
                          <Cell key={k} s={s} />
                        ))}
                      </div>
                    ) : (
                      <div className="sl-strip rest">
                        <Cell s={around[i][0]} />
                        <Cell s={reels[i]} />
                        <Cell s={around[i][1]} />
                      </div>
                    )}
                    <div className="sl-shade" />
                  </div>
                );
              })}
              <div className={`sl-line${won ? " win" : ""}`} aria-hidden="true" />
            </div>

            <div className="sl-row">
              <div>
                <div className="sl-lab">TOTAL BET</div>
                {editing ? (
                  <div className="sl-led">
                    <input
                      autoFocus
                      inputMode="numeric"
                      aria-label="Bet"
                      value={draft}
                      onChange={(e) => setDraft(e.target.value.replace(/\D/g, ""))}
                      onBlur={commitDraft}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") commitDraft();
                      }}
                    />
                  </div>
                ) : (
                  <button
                    type="button"
                    className="sl-led"
                    aria-label={`Total bet ${bet}. Tap to type a bet.`}
                    disabled={busy}
                    onClick={() => {
                      setDraft(String(bet));
                      setEditing(true);
                    }}
                    style={{ cursor: "pointer" }}
                  >
                    <span className="ghost">888,888,888</span>
                    <span className="num">{fmt(bet)}</span>
                  </button>
                )}
              </div>
              <div>
                <div className="sl-lab">WIN</div>
                <div className={`sl-win${won ? " on" : ""}`} aria-live="polite">
                  {busy ? "…" : result ? (won ? gbp(win) : "TRY AGAIN") : "GOOD LUCK!"}
                </div>
              </div>
            </div>
          </div>

          <div className="sl-ctrl">
            <button type="button" className="sl-b" disabled={busy} onClick={() => step(-1)}>
              BET
              <small>−</small>
            </button>
            <button type="button" className="sl-b" disabled={busy} onClick={() => step(1)}>
              BET
              <small>+</small>
            </button>
            <div className="gap" />
            <InfoButton game="Slots" bare className="sl-b" />
            <button type="button" className={`sl-b${fast ? " on" : ""}`} aria-pressed={fast} onClick={() => setFast(!fast)}>
              FAST
            </button>
            <button type="button" className={`sl-b${auto ? " on" : ""}`} aria-pressed={auto} onClick={() => setAuto(!auto)}>
              AUTO
            </button>
            <button type="button" className="sl-b wide" disabled={busy} onClick={play}>
              SPIN
            </button>
          </div>
        </div>

        {message && (
          <p className="notice" role="alert" style={{ margin: "8px 4px 0", textAlign: "center" }}>
            {message}
          </p>
        )}

        <div className="sl-info">
          <div>
            <span className="k">Owner:</span>
            {ownerName ? (
              <a href={`/profile/${encodeURIComponent(ownerName)}`} style={{ color: "#f7efdb", textDecoration: "underline" }}>
                {ownerName}
              </a>
            ) : (
              "Rumrunners"
            )}
          </div>
          <div>
            <span className="k">Max Bet:</span>
            {limit >= 2_000_000_000 ? "No limit" : gbp(limit)}
          </div>
          {wealth ? (
            <div>
              <span className="k">Casino Wealth:</span>
              {wealth}
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}
