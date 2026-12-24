"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { CashIcon, GoldIcon } from "@/components/CurrencyIcons";

// App only. The Home screen: a welcome picture, your money, today's reward and update, and your record.
// GameShell.tsx works out the numbers and the full statistics table; this only draws them.

export type HomeCard = { label: string; value: string; tone?: "good" | "bad" };

const GOLD = "#a08340";
const CATS = ["Current", "Crime", "Economy", "Casino", "Social"] as const;

// Kept while the game is open, so the cards are filled the moment Home opens.
let dailyCache: boolean | null = null; // true = today's reward is ready to collect
let updateCache = "";
let tierCache = 0;

const CSS = `
  .rr-hm { display: flex; flex-direction: column; box-sizing: border-box; overflow: hidden; font-family: Georgia, "Times New Roman", serif; color: #f1e8d3; }
  .rr-hm-scroll { flex: 1 1 0; min-height: 0; overflow-y: auto; overscroll-behavior: contain; -webkit-overflow-scrolling: touch; padding: 0 0 6px; }
  .rr-hm-hd { position: relative; display: flex; align-items: center; justify-content: center; gap: 10px; padding: 6px 12px 8px; margin-bottom: 8px; border: 1px solid #b0904a; border-radius: 14px; background: linear-gradient(180deg, #2a2417, #15130c); }
  .rr-hm-hd::after { content: ""; position: absolute; left: 16px; right: 16px; bottom: 0; height: 1px; background: linear-gradient(90deg, transparent, #d9b95f 20%, #f3e0a0 50%, #d9b95f 80%, transparent); }
  .rr-hm-hd span.t { font-size: 16px; letter-spacing: 5px; color: #f3e6bd; text-transform: uppercase; text-shadow: 0 1px 3px #000; }
  .rr-hm-hd span.o { color: #b0904a; font-size: 10px; }
  .rr-hm-hero { position: relative; flex: 1 1 150px; min-height: 140px; max-height: 240px; border: 2px solid ${GOLD}; border-radius: 14px; overflow: hidden; background: #1b2822 url(/images/skyline.webp) center 30% / cover; box-shadow: 0 3px 10px rgba(0, 0, 0, 0.7); }
  .rr-hm-fit { display: flex; flex-direction: column; overflow: hidden; }
  .rr-hm-fit > * { flex-shrink: 0; }
  .rr-hm-fit > .rr-hm-hero { flex-shrink: 1; }
  .rr-hm-hero::before { content: ""; position: absolute; inset: 0; background: linear-gradient(90deg, rgba(6, 10, 8, 0.92) 0%, rgba(6, 10, 8, 0.55) 55%, rgba(6, 10, 8, 0.1) 100%), linear-gradient(180deg, transparent 55%, rgba(6, 10, 8, 0.85)); }
  .rr-hm-man { position: absolute; right: 6px; bottom: 2px; height: calc(100% - 4px); width: auto; filter: drop-shadow(0 4px 8px #000); pointer-events: none; }
  .rr-hm-tx { position: absolute; left: 14px; top: 12px; right: 128px; }
  .rr-hm-tx small { display: block; font-style: italic; font-size: 12px; color: #d9c9a0; }
  .rr-hm-tx h1 { margin: 0; font-weight: 400; font-size: 27px; line-height: 1.1; color: #f7efdb; text-shadow: 0 2px 4px #000; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .rr-hm-pill { display: inline-flex; align-items: center; gap: 6px; margin-top: 7px; border: 1px solid ${GOLD}; border-radius: 999px; padding: 3px 11px 3px 4px; font-size: 12px; color: #e4c482; background: rgba(10, 14, 12, 0.7); }
  .rr-hm-xp { position: absolute; left: 14px; right: 128px; bottom: 12px; }
  .rr-hm-xp .t { display: flex; justify-content: space-between; gap: 6px; font-size: 10.5px; color: #d9c9a0; margin-bottom: 3px; white-space: nowrap; }
  .rr-hm-xp .b { height: 8px; border-radius: 5px; background: rgba(0, 0, 0, 0.65); border: 1px solid #6b5d3a; overflow: hidden; }
  .rr-hm-xp .b i { display: block; height: 100%; background: linear-gradient(90deg, #8a6c26, #f0d682); }
  .rr-hm-sec { display: flex; align-items: center; gap: 10px; margin: 8px 4px 5px; font-size: 14px; color: #f7efdb; }
  .rr-hm-sec::after { content: ""; flex: 1; height: 1px; background: rgba(247, 239, 219, 0.5); }
  .rr-hm-med { display: inline-flex; align-items: center; justify-content: center; border-radius: 50%; border: 2px solid ${GOLD}; background: radial-gradient(circle at 50% 30%, #4a3d1c, #14110a); color: #f0dca0; box-shadow: inset 0 0 0 2px #14110a; box-sizing: border-box; flex: 0 0 auto; }
  .rr-hm-ledger { margin-top: 9px; border: 2px solid ${GOLD}; border-radius: 13px; background: linear-gradient(180deg, rgba(255, 255, 255, 0.06), rgba(0, 0, 0, 0.3)), #25382e; display: grid; grid-template-columns: 1.8fr 0.8fr 0.9fr; }
  .rr-hm-l { position: relative; padding: 8px 4px 8px 10px; text-align: left; background: none; border: 0; font-family: inherit; color: inherit; cursor: pointer; min-width: 0; -webkit-tap-highlight-color: transparent; }
  .rr-hm-l + .rr-hm-l::before { content: ""; position: absolute; left: 0; top: 10px; bottom: 10px; width: 1px; background: linear-gradient(180deg, transparent, ${GOLD}, transparent); }
  .rr-hm-l small { display: flex; align-items: center; gap: 5px; font-size: 10.5px; color: #b7ad93; text-transform: uppercase; letter-spacing: 1px; }
  .rr-hm-l b { display: block; margin-top: 2px; font-size: 16px; color: #f7efdb; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .rr-hm-l:nth-child(3) b { color: #e4c04d; }
  .rr-hm-tot { grid-column: 1 / 4; display: flex; justify-content: space-between; gap: 8px; border-top: 1px solid rgba(160, 131, 64, 0.4); padding: 5px 10px; font-size: 11px; color: #b7ad93; }
  .rr-hm-tot b { color: #f7efdb; font-size: 12px; font-weight: 700; }
  .rr-hm-two { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 7px; }
  .rr-hm-card { position: relative; height: 64px; border: 2px solid ${GOLD}; border-radius: 12px; overflow: hidden; background: #1b2822; padding: 0 8px 0 52px; display: flex; flex-direction: column; justify-content: center; text-align: left; font-family: inherit; color: inherit; cursor: pointer; box-shadow: 0 2px 8px rgba(0, 0, 0, 0.6); min-width: 0; -webkit-tap-highlight-color: transparent; }
  .rr-hm-card::before { content: ""; position: absolute; inset: 0; background: linear-gradient(90deg, rgba(8, 12, 10, 0.9), rgba(8, 12, 10, 0.55)), var(--p, none) center / cover; }
  .rr-hm-card > * { position: relative; }
  .rr-hm-card.glow { border-color: #e4c482; box-shadow: 0 0 12px rgba(228, 196, 130, 0.35), 0 2px 8px rgba(0, 0, 0, 0.6); }
  .rr-hm-card.glow::after { content: ""; position: absolute; right: 9px; top: 9px; width: 9px; height: 9px; border-radius: 50%; background: #f2cf5a; box-shadow: 0 0 8px #f2cf5a; }
  .rr-hm-card .rr-hm-med { position: absolute; left: 9px; top: 50%; transform: translateY(-50%); width: 34px; height: 34px; }
  .rr-hm-card b { display: block; font-weight: 400; font-size: 14px; line-height: 1.1; color: #f7efdb; }
  .rr-hm-card small { display: block; font-size: 10.5px; font-style: italic; color: #d9c9a0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .rr-hm-strip { display: flex; align-items: center; gap: 9px; width: 100%; margin-top: 7px; border: 1px solid ${GOLD}; border-radius: 10px; background: #1b2822; padding: 6px 10px; font-family: inherit; font-size: 12px; color: #d9c9a0; cursor: pointer; text-align: left; min-width: 0; }
  .rr-hm-strip.glow { border-color: #e4c482; box-shadow: 0 0 10px rgba(228, 196, 130, 0.3); }
  .rr-hm-strip b { font-weight: 400; font-size: 13px; color: #f7efdb; }
  .rr-hm-strip .tx { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .rr-hm-strip .ch { color: ${GOLD}; font-size: 12px; }
  .rr-hm-chips { display: flex; gap: 6px; margin-bottom: 7px; overflow-x: auto; scrollbar-width: none; }
  .rr-hm-chips::-webkit-scrollbar { display: none; }
  .rr-hm-chip { flex: 0 0 auto; border: 1px solid ${GOLD}; border-radius: 999px; padding: 3px 11px; font-family: inherit; font-size: 12px; color: #d4cab2; background: none; cursor: pointer; white-space: nowrap; }
  .rr-hm-chip.on { background: #35503f; border-color: #e4c482; color: #fff; }
  .rr-hm-stats { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 7px; }
  .rr-hm-s { border: 1px solid ${GOLD}; border-radius: 10px; background: linear-gradient(180deg, rgba(255, 255, 255, 0.05), rgba(0, 0, 0, 0.3)), #1b2822; padding: 6px 10px; min-width: 0; }
  .rr-hm-s small { display: block; font-size: 10.5px; color: #b7ad93; }
  .rr-hm-s b { display: block; font-weight: 400; font-size: 17px; color: #f7efdb; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .rr-hm-s b.good { color: #6fcf6f; }
  .rr-hm-s b.bad { color: #e0584f; }
  .rr-hm-all { display: block; width: 100%; margin-top: 7px; border: 1px solid ${GOLD}; border-radius: 999px; padding: 5px; background: none; font-family: inherit; font-size: 12px; color: #e4c482; cursor: pointer; text-align: center; }
  .rr-hm-back { display: flex; align-items: center; width: 100%; margin: 0 0 8px; padding: 2px 6px; background: none; border: 0; font-family: inherit; font-size: 15px; color: #e4c76f; cursor: pointer; text-align: left; }
  .rr-hm button:active { filter: brightness(1.2); }
`;

const gbp = (n: number) => `£${n.toLocaleString("en-GB")}`;

function Med({ size, children }: { size: number; children: ReactNode }) {
  return (
    <span className="rr-hm-med" style={{ width: size, height: size }}>
      {children}
    </span>
  );
}

const svg = (d: ReactNode, size = 15) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {d}
  </svg>
);

export default function HomeApp({
  name,
  gender,
  rank,
  nextRank,
  xpPct,
  rankLevel,
  money,
  bank,
  gold,
  worth,
  wealth,
  newUpdate,
  onGo,
  cards,
  full
}: {
  name: string;
  gender: string;
  rank: string;
  nextRank: string; // empty at the top rank
  xpPct: number;
  rankLevel: number;
  money: number;
  bank: number;
  gold: number;
  worth: number;
  wealth: string;
  newUpdate: boolean;
  onGo: (item: string) => void;
  cards: Record<(typeof CATS)[number], HomeCard[]>;
  full: ReactNode;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [fitH, setFitH] = useState<number | null>(null);
  const [cat, setCat] = useState<(typeof CATS)[number]>("Current");
  const [showAll, setShowAll] = useState(false);
  const [dailyReady, setDailyReady] = useState<boolean | null>(dailyCache);
  const [updateTitle, setUpdateTitle] = useState(updateCache);
  const [tier, setTier] = useState(tierCache);

  // Fills the space between the top of the page and the bottom tab bar, and the page itself does not scroll.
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
    const ticks = [150, 400, 900, 1800].map((ms) => window.setTimeout(fit, ms));
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(fit) : null;
    ro?.observe(body);
    const vv = window.visualViewport;
    vv?.addEventListener("resize", fit);
    window.addEventListener("resize", fit);
        window.addEventListener("orientationchange", fit);
    return () => {
      ticks.forEach((x) => window.clearTimeout(x));
      ro?.disconnect();
      vv?.removeEventListener("resize", fit);
      window.removeEventListener("resize", fit);
      window.removeEventListener("orientationchange", fit);
      html.style.overflow = prevHtml;
            body.style.overflow = prevBody;
    };
  }, []);

  // Is today's reward waiting, and what is the newest update called.
  useEffect(() => {
    let alive = true;
    fetch("/api/daily", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!alive || !d || typeof d.collected !== "boolean") return;
        dailyCache = !d.collected;
        setDailyReady(!d.collected);
      })
      .catch(() => {});
    fetch("/api/updates", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const t = d?.updates?.[0]?.title;
        if (!alive || typeof t !== "string") return;
        updateCache = t;
        setUpdateTitle(t);
      })
      .catch(() => {});
    fetch("/api/racketpass", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!alive || !d || typeof d.tier !== "number") return;
        tierCache = d.tier;
        setTier(d.tier);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);


  return (
    <div ref={rootRef} className="rr-hm" style={{ height: fitH ?? undefined, opacity: fitH ? 1 : 0, transition: "opacity 0.15s ease-out" }}>
      <style>{CSS}</style>
      <div className="rr-hm-hd">
        <span className="o" aria-hidden="true">◆</span>
        <span className="t">{showAll ? "Statistics" : "Home"}</span>
        <span className="o" aria-hidden="true">◆</span>
      </div>

      {showAll ? (
        <div className="rr-hm-scroll">
          <button type="button" className="rr-hm-back" onClick={() => setShowAll(false)}>
            « Home
          </button>
          {full}
        </div>
      ) : (
        <div className="rr-hm-scroll rr-hm-fit">
          <div className="rr-hm-hero">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="rr-hm-man" src={gender === "woman" ? "/images/characters/select/woman.webp" : "/images/characters/select/man.webp"} alt="" />
            <div className="rr-hm-tx">
              <small>Welcome back,</small>
              <h1>{name}</h1>
              <span className="rr-hm-pill">
                <Med size={20}>{svg(<path d="M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.5 6.6 19.5l1.2-6L3.3 9.3l6.1-.7z" />, 10)}</Med>
                {rank}
              </span>
            </div>
            <div className="rr-hm-xp">
              <div className="t">
                <span>Rank {rankLevel}</span>
                <span>{nextRank ? `${nextRank}: ${xpPct}% there` : "Top rank"}</span>
              </div>
              <div className="b"><i style={{ width: `${nextRank ? Math.max(0, Math.min(100, xpPct)) : 100}%` }} /></div>
            </div>
          </div>

          <div className="rr-hm-ledger">
            <button type="button" className="rr-hm-l" onClick={() => onGo("Local Bank")}>
              <small><CashIcon width={15} />Cash</small>
              <b>{gbp(money)}</b>
            </button>
            <button type="button" className="rr-hm-l" onClick={() => onGo("Local Bank")}>
              <small>{svg(<path d="M3 10l9-6 9 6M5 10v8M9 10v8M15 10v8M19 10v8M3 20h18" />, 11)}Bank</small>
              <b>{gbp(bank)}</b>
            </button>
            <button type="button" className="rr-hm-l" onClick={() => onGo("Gold")}>
              <small><GoldIcon size={15} />Gold</small>
              <b>{gold.toLocaleString("en-GB")}</b>
            </button>
            <div className="rr-hm-tot">
              <span>Total worth</span>
              <b>{gbp(worth)} · {wealth}</b>
            </div>
          </div>

          <div className="rr-hm-sec">Today</div>
          <div className="rr-hm-two">
            <button type="button" className={dailyReady ? "rr-hm-card glow" : "rr-hm-card"} style={{ ["--p" as string]: "url(/images/daily/strongbox.webp)" }} onClick={() => onGo("Daily Rewards")}>
              <Med size={34}>{svg(<path d="M4 10h16v10H4zM3 7h18v3H3zM12 7v13M12 7c-2-4-6-3-5 0M12 7c2-4 6-3 5 0" />, 15)}</Med>
              <b>Daily reward</b>
              <small>{dailyReady === null ? "Check today's reward" : dailyReady ? "Ready to collect" : "Collected. Back tomorrow"}</small>
            </button>
            <button type="button" className="rr-hm-card" style={{ ["--p" as string]: "url(/images/banners/rackets.webp)" }} onClick={() => onGo("Racket Pass")}>
              <Med size={34}>{svg(<path d="M4 7h16v4a2 2 0 0 0 0 4v4H4v-4a2 2 0 0 0 0-4z" />, 15)}</Med>
              <b>Racket Pass</b>
              <small>{tier > 0 ? `Tier ${tier}` : "Open your pass"}</small>
            </button>
          </div>
          <button type="button" className={newUpdate ? "rr-hm-strip glow" : "rr-hm-strip"} onClick={() => onGo("Updates")}>
            <Med size={24}>{svg(<path d="M6 16v-5a6 6 0 0 1 12 0v5l2 2H4zM10 21h4" />, 11)}</Med>
            <span className="tx">
              <b>{newUpdate ? "New update" : "Latest update"}</b> &nbsp;{updateTitle || "See what's new"}
            </span>
            <span className="ch" aria-hidden="true">›</span>
          </button>

          <div className="rr-hm-sec">Your record</div>
          <div className="rr-hm-chips">
            {CATS.map((c) => (
              <button key={c} type="button" className={c === cat ? "rr-hm-chip on" : "rr-hm-chip"} onClick={() => setCat(c)}>
                {c}
              </button>
            ))}
          </div>
          <div className="rr-hm-stats">
            {cards[cat].map((s) => (
              <div key={s.label} className="rr-hm-s">
                <small>{s.label}</small>
                <b className={s.tone}>{s.value}</b>
              </div>
            ))}
          </div>
          <button type="button" className="rr-hm-all" onClick={() => setShowAll(true)}>
            See all statistics »
          </button>
        </div>
      )}
    </div>
  );
}
