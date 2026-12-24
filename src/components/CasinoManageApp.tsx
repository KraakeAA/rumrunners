"use client";

import { useEffect, useRef, useState } from "react";
import { commas } from "@/lib/commas";
import { FreeChipsOwnerPanel } from "@/components/FreeChips";
import { MIN_OWNER_MAX_BET, SLOT_MAX_BETS, snapSlotMaxBet, UNLIMITED_BET, type CasinoView } from "@/lib/venues";

// App only. The casino owner's management screen, in four tabs so each one fits the screen.
// Same actions as the website panel in Venues.tsx (deposit, withdraw, set maximum bet, drop); this only draws them differently.

const GOLD = "#a08340";
const gbp = (n: number) => `£${Math.round(n).toLocaleString("en-GB")}`;
const short = (n: number) =>
  n >= 1e9 ? `£${(n / 1e9).toFixed(n >= 1e10 ? 0 : 1).replace(/\.0$/, "")}bn` : n >= 1e6 ? `£${(n / 1e6).toFixed(n >= 1e7 ? 0 : 1).replace(/\.0$/, "")}m` : gbp(n);

// How far one tap on + or - moves the maximum bet (everything except Slots, which steps through its own list).
function stepFor(v: number): number {
  if (v < 50_000) return 2_500;
  if (v < 250_000) return 10_000;
  if (v < 1_000_000) return 50_000;
  if (v < 10_000_000) return 250_000;
  return 1_000_000;
}

const CSS = `
  .rr-cm { display: flex; flex-direction: column; box-sizing: border-box; overflow: hidden; font-family: Georgia, "Times New Roman", serif; color: #f1e8d3; }
  .rr-cm-hd { position: relative; display: flex; align-items: center; justify-content: center; padding: 8px 12px 10px; margin-bottom: 8px; border: 1px solid #b0904a; border-radius: 14px; background: linear-gradient(180deg, #2a2417, #15130c); flex: 0 0 auto; }
  .rr-cm-hd::after { content: ""; position: absolute; left: 16px; right: 16px; bottom: 0; height: 1px; background: linear-gradient(90deg, transparent, #d9b95f 20%, #f3e0a0 50%, #d9b95f 80%, transparent); }
  .rr-cm-hd span { font-size: 15px; letter-spacing: 5px; color: #f3e6bd; text-transform: uppercase; text-shadow: 0 1px 3px #000; }
  .rr-cm-hero { position: relative; flex: 0 0 auto; border: 2px solid #b0904a; border-radius: 16px; padding: 11px 12px; margin-bottom: 7px; background: radial-gradient(ellipse at 20% 0, #2a7a4f 0, #123a25 60%, #0b2216 100%); box-shadow: 0 0 14px rgba(176, 144, 74, 0.2); display: flex; align-items: center; gap: 11px; }
  .rr-cm-hero::before { content: ""; position: absolute; inset: 4px; border: 1px solid rgba(228, 196, 130, 0.25); border-radius: 12px; pointer-events: none; }
  .rr-cm-med { flex: 0 0 auto; width: 50px; height: 50px; border-radius: 50%; border: 2px solid #d9b95f; background: radial-gradient(circle at 50% 28%, #5a4a22, #14110a); display: flex; align-items: center; justify-content: center; color: #f0d78a; font-size: 21px; box-shadow: inset 0 0 0 2px #14110a, 0 0 10px rgba(217, 185, 95, 0.3); }
  .rr-cm-nm { min-width: 0; flex: 1; }
  .rr-cm-nm h2 { margin: 0; font-size: 18px; font-weight: 400; color: #fbf3dc; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .rr-cm-st { font: 11.5px Arial, sans-serif; color: #b9d6c0; margin-top: 2px; }
  .rr-cm-st b { font-size: 10.5px; letter-spacing: 1px; text-transform: uppercase; color: #8fe3a1; }
  .rr-cm-st b.shut { color: #f0b36a; }
  .rr-cm-live { flex: 0 0 auto; text-align: center; background: rgba(0, 0, 0, 0.35); border: 1px solid #3f7a55; border-radius: 12px; padding: 5px 10px; }
  .rr-cm-live b { display: flex; align-items: center; gap: 6px; justify-content: center; font-size: 20px; font-weight: 400; color: #fff; font-variant-numeric: tabular-nums; }
  .rr-cm-live i { width: 8px; height: 8px; border-radius: 50%; background: #4fd36f; box-shadow: 0 0 6px #4fd36f; }
  .rr-cm-live span { font: 9.5px Arial, sans-serif; letter-spacing: 1px; text-transform: uppercase; color: #9fd1ae; }
  .rr-cm-closed { flex: 0 0 auto; margin-bottom: 7px; padding: 6px 10px; text-align: center; font: 12.5px Arial, sans-serif; color: #ddc18d; border: 1px solid #6b5d3a; border-radius: 12px; background: rgba(0, 0, 0, 0.3); }
  .rr-cm-tabs { flex: 0 0 auto; display: flex; gap: 3px; padding: 3px; margin-bottom: 7px; border: 1px solid ${GOLD}; border-radius: 999px; background: #101713; }
  .rr-cm-tabs button { flex: 1; border: 1px solid transparent; border-radius: 999px; padding: 6px 0; background: none; font: 13px Arial, sans-serif; color: #b7ad93; cursor: pointer; }
  .rr-cm-tabs button.on { background: linear-gradient(180deg, #35503f, #25382e); border-color: #e4c482; color: #fff; }
  .rr-cm-body { flex: 1 1 0; min-height: 0; overflow-y: auto; overscroll-behavior: contain; -webkit-overflow-scrolling: touch; display: flex; flex-direction: column; gap: 7px; padding-bottom: 6px; }
  .rr-cm-card { flex: 0 0 auto; border: 1px solid #6b5d3a; border-radius: 14px; background: linear-gradient(180deg, rgba(255, 255, 255, 0.05), rgba(0, 0, 0, 0.25)), #1b2822; padding: 10px 12px; }
  .rr-cm-card.gold { border: 2px solid ${GOLD}; padding: 9px 11px; }
  .rr-cm-lab { font: 10.5px Arial, sans-serif; letter-spacing: 1.5px; text-transform: uppercase; color: #a9a08a; }
  .rr-cm-big { font-size: 26px; line-height: 1.1; color: #f7efdb; margin: 2px 0; font-variant-numeric: tabular-nums; }
  .rr-cm-sub { font: 12px Arial, sans-serif; color: #b7ad93; }
  .rr-cm-sub b { color: #8fdf9a; font-weight: 700; }
  .rr-cm-gw { display: flex; align-items: center; gap: 12px; }
  .rr-cm-badge { display: inline-block; margin-top: 4px; font: 700 11px Arial, sans-serif; border-radius: 999px; padding: 2px 9px; border: 1px solid; }
  .rr-cm-badge.good { color: #8fdf9a; border-color: #3f7a55; background: rgba(47, 143, 95, 0.15); }
  .rr-cm-badge.mid { color: #efdf9e; border-color: #8a7038; background: rgba(228, 192, 77, 0.12); }
  .rr-cm-badge.bad { color: #f3b9b0; border-color: #b3584c; background: rgba(143, 58, 47, 0.25); }
  .rr-cm-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 7px; flex: 0 0 auto; }
  .rr-cm-v { font-size: 17px; color: #f7efdb; margin-top: 2px; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
  .rr-cm-v.g { color: #7fe08f; }
  .rr-cm-v.r { color: #f09a8c; }
  .rr-cm-warn { flex: 0 0 auto; border: 1px solid #b3584c; background: rgba(143, 58, 47, 0.25); border-radius: 12px; padding: 8px 11px; font: 12.5px/1.4 Arial, sans-serif; color: #f3b9b0; }
  .rr-cm-inp { display: flex; align-items: center; gap: 8px; margin: 8px 0; }
  .rr-cm-inp > span { color: #e4c482; font-size: 18px; }
  .rr-cm-inp input { flex: 1; min-width: 0; box-sizing: border-box; border: 1px solid ${GOLD}; border-radius: 22px; background: #f4efe2; color: #100d0c; font: 18px Arial, sans-serif; padding: 8px 15px; outline: none; }
  .rr-cm-q { display: flex; gap: 6px; flex-wrap: wrap; margin-bottom: 9px; }
  .rr-cm-q button { border: 1px solid ${GOLD}; border-radius: 999px; padding: 4px 11px; font: 12.5px Arial, sans-serif; color: #d4cab2; background: #121915; cursor: pointer; }
  .rr-cm-bt { display: flex; gap: 8px; }
  .rr-cm-bt button { flex: 1; border-radius: 999px; padding: 10px; font: 700 14px Arial, sans-serif; color: #fff; border: 1px solid; cursor: pointer; }
  .rr-cm-bt button:disabled, .rr-cm-set:disabled { opacity: 0.55; }
  .rr-cm-bt .dep { background: linear-gradient(180deg, #2f8f5f, #146b3f); border-color: #4fbf7f; }
  .rr-cm-bt .wd { background: #1b2822; border-color: ${GOLD}; color: #e4c482; }
  .rr-cm-step { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-top: 8px; }
  .rr-cm-step button { flex: 0 0 auto; width: 40px; height: 40px; border-radius: 50%; border: 1px solid ${GOLD}; background: #141b17; color: #e4c482; font-size: 20px; cursor: pointer; padding: 0; }
  .rr-cm-step button:disabled { opacity: 0.4; }
  .rr-cm-step .val { flex: 1; min-width: 0; text-align: center; font-size: 22px; color: #f7efdb; }
  .rr-cm-step input { width: 100%; box-sizing: border-box; text-align: center; border: 1px solid ${GOLD}; border-radius: 12px; background: #f4efe2; color: #100d0c; font: 19px Arial, sans-serif; padding: 7px 8px; outline: none; }
  .rr-cm-step input:disabled { background: #2a2f2b; color: #8d856f; }
  .rr-cm-nl { display: flex; align-items: center; justify-content: space-between; margin-top: 10px; font: 13px Arial, sans-serif; color: #d4cab2; }
  .rr-cm-sw { position: relative; width: 44px; height: 25px; border-radius: 999px; border: 1px solid ${GOLD}; background: #0d1410; cursor: pointer; padding: 0; }
  .rr-cm-sw::after { content: ""; position: absolute; left: 2px; top: 2px; width: 19px; height: 19px; border-radius: 50%; background: #8d856f; transition: left 0.15s; }
  .rr-cm-sw.on { background: #35503f; border-color: #e4c482; }
  .rr-cm-sw.on::after { left: 21px; background: #f4e6b3; }
  .rr-cm-set { display: block; width: 100%; margin-top: 10px; text-align: center; font: 700 13.5px Arial, sans-serif; border-radius: 999px; padding: 10px; background: linear-gradient(180deg, #9a7e3e, #4d3d1c); border: 2px solid #d9b95f; color: #fff; cursor: pointer; }
  .rr-cm-note { padding: 2px 4px; font: 11.5px/1.45 Arial, sans-serif; color: #a9c2b0; }
  .rr-cm-msg { flex: 0 0 auto; text-align: center; font: 13px Arial, sans-serif; color: #ddc18d; padding: 2px 6px; }
  .rr-cm-drop { flex: 0 0 auto; padding: 6px 0 8px; text-align: center; }
  .rr-cm-drop button { background: none; border: 0; font: 12px Arial, sans-serif; color: #e0847a; cursor: pointer; padding: 4px 10px; }
  .rr-cm button:active { filter: brightness(1.2); }
`;
export default function CasinoManageApp({
  casino,
  game,
  cash,
  here,
  busy,
  msg,
  openLeft,
  act,
  onCash
}: {
  casino: CasinoView;
  game: string;
  cash: number;
  here: number;
  busy: boolean;
  msg: string;
  openLeft: number;
  act: (payload: Record<string, unknown>) => Promise<void>;
  onCash?: (cash: number) => void;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [fitH, setFitH] = useState<number | null>(null);
  const [tab, setTab] = useState<"overview" | "chips" | "free" | "bet">("overview");
  const [chipInput, setChipInput] = useState("");
  const [maxBetInput, setMaxBetInput] = useState("");
  const [noLimit, setNoLimit] = useState(false);
  const [confirmDrop, setConfirmDrop] = useState(false);
  const isSlots = casino.game === "Slots";

  // Fills the space down to the tab bar, and the page itself does not scroll.
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const html = document.documentElement;
    const body = document.body;
    const prevHtml = html.style.overflow;
    const prevBody = body.style.overflow;
    html.style.overflow = "hidden";
    body.style.overflow = "hidden";
    const fit = () => {
      if (window.scrollY !== 0) window.scrollTo(0, 0);
      const bar = document.querySelector(".rr-app-bar");
      const barTop = bar ? bar.getBoundingClientRect().top : window.innerHeight;
      const top = root.getBoundingClientRect().top;
      setFitH(Math.max(260, Math.floor(barTop - top - 4)));
    };
    fit();
    const t = window.setTimeout(fit, 150);
    const ticks = [400, 900, 1800].map((ms) => window.setTimeout(fit, ms));
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(fit) : null;
    ro?.observe(body);
    const vv = window.visualViewport;
    vv?.addEventListener("resize", fit);
    window.addEventListener("resize", fit);
    window.addEventListener("orientationchange", fit);
    return () => {
      window.clearTimeout(t);
      ticks.forEach((x) => window.clearTimeout(x));
      ro?.disconnect();
      vv?.removeEventListener("resize", fit);
      window.removeEventListener("resize", fit);
      window.removeEventListener("orientationchange", fit);
      html.style.overflow = prevHtml;
      body.style.overflow = prevBody;
    };
  }, []);

  // Start the maximum bet box from the real figure, and again whenever it changes on the server.
  useEffect(() => {
    const unlimited = casino.maxBet >= UNLIMITED_BET;
    setNoLimit(unlimited);
    setMaxBetInput(unlimited ? "" : String(isSlots ? snapSlotMaxBet(casino.maxBet) : casino.maxBet));
  }, [casino.maxBet, isSlots]);

  const chips = casino.chips ?? 0;
  const profit = casino.profit ?? 0;
  const unlimited = casino.maxBet >= UNLIMITED_BET;
  const topWin = unlimited ? null : casino.maxBet * casino.topMultiplier;
  const wins = topWin ? chips / topWin : null;
  const level: "good" | "mid" | "bad" = unlimited || (wins !== null && wins < 1) ? "bad" : wins !== null && wins < 5 ? "mid" : "good";
  const levelText = unlimited ? "No bet limit" : level === "bad" ? "Low" : level === "mid" ? "Okay" : "Healthy";
  const fill = wins === null ? 0 : Math.min(1, wins / 20);
  const gaugeColor = level === "bad" ? "#e0584f" : level === "mid" ? "#e4c04d" : "#e4c482";
  const since = casino.ownedSince ? new Date(casino.ownedSince) : null;
  const days = since ? Math.floor((Date.now() - since.getTime()) / 86_400_000) : 0;
  const ownedText = since ? (days < 1 ? "owned today" : `owned ${days} day${days === 1 ? "" : "s"}`) : "";

  const betNow = Number(maxBetInput) || 0;
  const slotIdx = Math.max(0, SLOT_MAX_BETS.findIndex((v) => v === snapSlotMaxBet(betNow || 2500)));
  function stepBet(dir: 1 | -1) {
    if (noLimit) return;
    if (isSlots) {
      const next = SLOT_MAX_BETS[Math.min(SLOT_MAX_BETS.length - 1, Math.max(0, slotIdx + dir))];
      setMaxBetInput(String(next));
      return;
    }
    const v = betNow || MIN_OWNER_MAX_BET;
    const step = stepFor(dir === -1 ? v - 1 : v);
    setMaxBetInput(String(Math.max(MIN_OWNER_MAX_BET, v + dir * step)));
  }

  const num = Number(chipInput) || 0;
  const rootStyle = { height: fitH ?? undefined, opacity: fitH ? 1 : 0, transition: "opacity 0.15s ease-out" };

  return (
    <div ref={rootRef} className="rr-cm" style={rootStyle}>
      <style>{CSS}</style>
      <div className="rr-cm-hd">
        <span>Management</span>
      </div>

      <div className="rr-cm-hero">
        <div className="rr-cm-med" aria-hidden="true">
          {casino.label.charAt(0)}
        </div>
        <div className="rr-cm-nm">
          <h2>
            {casino.city} {casino.label}
          </h2>
          <div className="rr-cm-st">
            {openLeft > 0 ? <b className="shut">Opening soon</b> : <b>Open</b>}
            {ownedText ? ` · ${ownedText}` : ""}
          </div>
        </div>
        <div className="rr-cm-live">
          <b>
            <i aria-hidden="true" />
            {here}
          </b>
          <span>playing now</span>
        </div>
      </div>

      {openLeft > 0 && (
        <div className="rr-cm-closed">
                    Closed to players for {Math.floor(openLeft / 60)}m {String(openLeft % 60).padStart(2, "0")}s. Stock it with chips.
        </div>
      )}
            <div className="rr-cm-tabs" role="tablist">
        <button type="button" className={tab === "overview" ? "on" : ""} onClick={() => setTab("overview")}>Overview</button>
        <button type="button" className={tab === "chips" ? "on" : ""} onClick={() => setTab("chips")}>Chips</button>
        <button type="button" className={tab === "free" ? "on" : ""} onClick={() => setTab("free")}>Free chips</button>
        <button type="button" className={tab === "bet" ? "on" : ""} onClick={() => setTab("bet")}>Max bet</button>
      </div>

      <div className="rr-cm-body">
        {tab === "overview" && (
          <>
            <div className="rr-cm-card gold">
              <div className="rr-cm-gw">
                <svg width="104" height="70" viewBox="0 0 104 70" aria-hidden="true">
                  <path d="M8 62 A44 44 0 0 1 96 62" fill="none" stroke="#0d1410" strokeWidth="10" strokeLinecap="round" />
                  <path d="M8 62 A44 44 0 0 1 96 62" fill="none" stroke={gaugeColor} strokeWidth="10" strokeLinecap="round" strokeDasharray="138.2" strokeDashoffset={138.2 * (1 - fill)} />
                  <text x="52" y="58" textAnchor="middle" fill="#f7efdb" fontFamily="Georgia, serif" fontSize="17">
                    {wins === null ? "∞" : `${wins >= 100 ? "99+" : Math.floor(wins)}×`}
                  </text>
                </svg>
                <div style={{ minWidth: 0 }}>
                  <div className="rr-cm-lab">Chip supply</div>
                  <div className="rr-cm-big">{gbp(chips)}</div>
                  <div className="rr-cm-sub">
                    {wins === null ? (
                      <>Bets have no limit</>
                    ) : (
                      <>
                        Covers about <b>{wins >= 100 ? "99+" : Math.floor(wins)} top win{Math.floor(wins) === 1 ? "" : "s"}</b> at your max bet
                      </>
                    )}
                  </div>
                  <span className={`rr-cm-badge ${level}`}>● {levelText}</span>
                </div>
              </div>
            </div>
            <div className="rr-cm-card">
              <div className="rr-cm-lab">Profit all time</div>
              <div className={profit >= 0 ? "rr-cm-v g" : "rr-cm-v r"} style={{ fontSize: 28 }}>
                {profit >= 0 ? "+" : "-"}
                {gbp(Math.abs(profit))} {profit >= 0 ? "▲" : "▼"}
              </div>
            </div>
            <div className="rr-cm-grid">
              <div className="rr-cm-card">
                <div className="rr-cm-lab">Games played</div>
                <div className="rr-cm-v">{(casino.plays ?? 0).toLocaleString("en-GB")}</div>
              </div>
              <div className="rr-cm-card">
                <div className="rr-cm-lab">Total wagered</div>
                <div className="rr-cm-v">{short(casino.wagered ?? 0)}</div>
              </div>
              <div className="rr-cm-card">
                <div className="rr-cm-lab">Max bet</div>
                <div className="rr-cm-v">{unlimited ? "No limit" : short(casino.maxBet)}</div>
              </div>
              <div className="rr-cm-card">
                <div className="rr-cm-lab">Your wealth</div>
                <div className="rr-cm-v">{casino.ownerWealth ?? "Bankrupt"}</div>
              </div>
            </div>
            {casino.jackpots && (
              <div className="rr-cm-card">
                <div className="rr-cm-lab">Jackpots</div>
                <div className="rr-cm-grid" style={{ marginTop: 4 }}>
                  <div>
                    <div className="rr-cm-sub">Mini pot</div>
                    <div className="rr-cm-v">{short(casino.jackpots.double)}</div>
                  </div>
                  <div>
                    <div className="rr-cm-sub">Maximum pot</div>
                    <div className="rr-cm-v">{short(casino.jackpots.triple)}</div>
                  </div>
                </div>
                <div className="rr-cm-sub" style={{ marginTop: 6 }}>
                  Paid into pots by this casino: {gbp(casino.jackpots.fed)}
                </div>
              </div>
            )}
          </>
        )}

        {tab === "chips" && (
          <>
            {unlimited ? (
              <div className="rr-cm-warn">There is no limit on bets here, so one big win could take every chip and you would lose the casino.</div>
            ) : (
              wins !== null &&
              wins < 1 && (
                <div className="rr-cm-warn">
                  Chips are low. One top win at {gbp(casino.maxBet)} could take them all, and you would lose the casino.
                </div>
              )
            )}
            <div className="rr-cm-card gold">
              <div className="rr-cm-lab">Chip supply</div>
              <div className="rr-cm-big" style={level === "bad" ? { color: "#f3b9b0" } : undefined}>{gbp(chips)}</div>
              <div className="rr-cm-sub">
                Your cash <b style={{ color: "#f7efdb" }}>{gbp(cash)}</b>
              </div>
              <div className="rr-cm-inp">
                <span>£</span>
                <input
                  inputMode="numeric"
                  aria-label="Amount of chips"
                  placeholder="Amount"
                  value={commas(chipInput)}
                  onChange={(e) => setChipInput(e.target.value.replace(/[^0-9]/g, ""))}
                />
              </div>
              <div className="rr-cm-q">
                <button type="button" onClick={() => setChipInput(String(num + 100_000))}>+100k</button>
                <button type="button" onClick={() => setChipInput(String(num + 1_000_000))}>+1m</button>
                <button type="button" onClick={() => setChipInput(String(num + 10_000_000))}>+10m</button>
                <button type="button" onClick={() => setChipInput(String(Math.max(0, Math.floor(cash))))}>All my cash</button>
                <button type="button" onClick={() => setChipInput(String(Math.max(0, Math.floor(chips))))}>All chips</button>
                <button type="button" onClick={() => setChipInput("")}>Clear</button>
              </div>
              <div className="rr-cm-bt">
                <button
                  type="button"
                  className="dep"
                  disabled={busy || num < 1}
                  onClick={async () => {
                    await act({ action: "deposit", city: casino.city, game, amount: num });
                    setChipInput("");
                  }}
                >
                  Deposit
                </button>
                <button
                  type="button"
                  className="wd"
                  disabled={busy || num < 1}
                  onClick={async () => {
                    await act({ action: "withdraw", city: casino.city, game, amount: num });
                    setChipInput("");
                  }}
                >
                  Withdraw
                </button>
              </div>
            </div>
            <div className="rr-cm-note">
              Players bet with their own cash against your chips. If a player wins more than you hold, they only get what is left. Top prize here is {casino.topMultiplier.toLocaleString("en-GB")}x the bet.
              {isSlots ? " Slot jackpots are paid from their own shared pots, never from your chips. About 12.5% of every bet (counting up to £100,000 of it) moves from your chips into those pots as it is played." : ""} When the casino is sold, its chips come back to you as cash.
            </div>
          </>
        )}

        {tab === "free" && <FreeChipsOwnerPanel city={casino.city} game={game} cash={cash} onCash={onCash} />}

        {tab === "bet" && (
          <>
            <div className="rr-cm-card gold">
              <div className="rr-cm-lab">Maximum bet</div>
              <div className="rr-cm-step">
                <button type="button" aria-label="Lower the maximum bet" disabled={noLimit} onClick={() => stepBet(-1)}>−</button>
                <div className="val">
                  {isSlots ? (
                    <div className="rr-cm-big" style={{ margin: 0, fontSize: 24 }}>{noLimit ? "No limit" : gbp(betNow || 2500)}</div>
                  ) : (
                    <input
                      inputMode="numeric"
                      aria-label="Maximum bet"
                      disabled={noLimit}
                      placeholder={noLimit ? "No limit" : `Min ${MIN_OWNER_MAX_BET.toLocaleString("en-GB")}`}
                      value={noLimit ? "" : commas(maxBetInput)}
                      onChange={(e) => setMaxBetInput(e.target.value.replace(/[^0-9]/g, ""))}
                    />
                  )}
                </div>
                <button type="button" aria-label="Raise the maximum bet" disabled={noLimit} onClick={() => stepBet(1)}>+</button>
              </div>
              <div className="rr-cm-nl">
                <span>No limit</span>
                <button type="button" aria-label="No limit" aria-pressed={noLimit} className={noLimit ? "rr-cm-sw on" : "rr-cm-sw"} onClick={() => setNoLimit((v) => !v)} />
              </div>
              <button
                type="button"
                className="rr-cm-set"
                disabled={busy}
                onClick={() => act({ action: "setMaxBet", city: casino.city, game, maxBet: Number(maxBetInput) || (isSlots ? 2500 : 0), unlimited: noLimit })}
              >
                Update maximum bet
              </button>
            </div>
            <div className="rr-cm-note">
              The most a player can bet here at once. A lower limit keeps your chips safer; a higher one draws bigger players.{isSlots ? " Slots can only be set to the set bet steps." : ""} Currently {unlimited ? "no limit" : gbp(casino.maxBet)}.
            </div>
          </>
        )}
      </div>

      {msg && <div className="rr-cm-msg">{msg}</div>}
      <div className="rr-cm-drop">
        <button type="button" disabled={busy} onClick={() => setConfirmDrop(true)}>Drop this casino</button>
      </div>

      {confirmDrop && (
        <div role="dialog" aria-modal="true" style={{ position: "fixed", inset: 0, zIndex: 100, display: "grid", placeItems: "center", padding: 16, background: "rgba(0, 0, 0, 0.7)" }}>
          <div style={{ width: "100%", maxWidth: 320, border: "2px solid #a08340", borderRadius: 16, background: "#15201a", padding: 16, textAlign: "center", fontFamily: "Georgia, serif", color: "#f1e8d3" }}>
            <div style={{ fontSize: 17, marginBottom: 8, color: "#f3e6bd" }}>Are you sure?</div>
            <p style={{ margin: "0 0 14px", fontSize: 14, lineHeight: 1.45 }}>
              Drop the {casino.city} {casino.label} casino? You will lose ownership and anyone can buy it.
            </p>
            <div style={{ display: "flex", gap: 8 }}>
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  await act({ action: "drop", city: casino.city, game });
                  setConfirmDrop(false);
                }}
                style={{ flex: 1, borderRadius: 999, padding: 10, font: "700 14px Arial, sans-serif", color: "#fff", border: "1px solid #b3584c", background: "linear-gradient(180deg, #7a2a22, #4a1814)", cursor: "pointer" }}
              >
                Yes, drop it
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => setConfirmDrop(false)}
                style={{ flex: 1, borderRadius: 999, padding: 10, font: "700 14px Arial, sans-serif", color: "#e4c482", border: "1px solid #a08340", background: "#1b2822", cursor: "pointer" }}
              >
                No
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
