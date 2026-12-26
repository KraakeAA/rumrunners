"use client";

import { useCallback, useEffect, useState } from "react";
import { useGame } from "@/components/GameContext";
import { CashIcon, GoldIcon } from "@/components/CurrencyIcons";
import { commas } from "@/lib/commas";
import { useAppFit } from "@/lib/useAppFit";

// App only. Escrow as an app screen: the office (invitations, start a trade, your trades), then the trade itself with
// your side on the left and theirs on the right, and a sheet to tick several cars at once. Same /api/escrow as the website page.

type Item = { id: string; mine: boolean; kind: string; amount: number; carName: string };
type Escrow = {
  id: string;
  status: "invited" | "active";
  fromMe: boolean;
  expiresAt: string | null;
  other: string;
  myLocked: boolean;
  theirLocked: boolean;
  myAgreed: boolean;
  theirAgreed: boolean;
  items: Item[];
};
type Data = {
  meName: string;
  money: number;
  gold: number;
  feePercent: number;
  maxItems: number;
  cars: { id: string; name: string; plate: string; city: string }[];
  casinos: { id: string; name: string }[];
  statements: { id: string; name: string }[];
  escrows: Escrow[];
};

type Pick = { id: string; title: string; sub: string; plate?: string };
type Sheet =
  | { type: "amount"; kind: "gold" | "cash" }
  | { type: "pick"; kind: "car" | "casino" | "statement" }
  | { type: "more" }
  | null;

const gbp = (n: number) => `£${n.toLocaleString("en-GB")}`;

function secondsLeft(iso: string | null, now: number): number {
  if (!iso) return 0;
  return Math.max(0, Math.floor((new Date(iso).getTime() - now) / 1000));
}
function clock(iso: string | null, now: number): string {
  const s = secondsLeft(iso, now);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

// The server sends cars as "Model (PLATE)", casinos as "Game in City" and witness statements as a sentence.
function splitCar(text: string): { title: string; plate: string } {
  const m = /^(.*) \(([^)]+)\)$/.exec(text);
  return m ? { title: m[1], plate: m[2] } : { title: text, plate: "" };
}
function splitCasino(text: string): { title: string; sub: string } {
  const i = text.lastIndexOf(" in ");
  return i > 0 ? { title: text.slice(0, i), sub: text.slice(i + 4) } : { title: text, sub: "" };
}

const hue = (name: string) => {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) % 360;
  return hash;
};

const CSS = `
.ea{display:flex;flex-direction:column;gap:7px;box-sizing:border-box;font-family:Georgia,'Times New Roman',serif;color:#e8e0d4;min-height:0;position:relative}
.ea *{box-sizing:border-box}
.ea-hd{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:6px 12px 7px;border:1.5px solid #a08340;border-radius:14px;background:linear-gradient(180deg,#34291a,#14110a);box-shadow:0 0 12px rgba(176,144,74,.25);flex:0 0 auto;min-height:44px}
.ea-hd:after{content:"";position:absolute;left:16px;right:16px;bottom:0;height:1px;background:linear-gradient(90deg,transparent,#d9b95f 20%,#f3e0a0 50%,#d9b95f 80%,transparent)}
.ea-hd .t{font-size:16px;letter-spacing:5px;color:#f3e6bd;text-transform:uppercase;text-shadow:0 1px 3px #000;line-height:1.1}
.ea-hd .s{font-size:10px;letter-spacing:1px;color:#b0904a;margin-top:2px}
.ea-hd .b{position:absolute;left:12px;top:50%;transform:translateY(-50%);background:none;border:0;padding:4px 2px;font-size:14px;color:#e4c482;cursor:pointer;font-family:inherit}
.ea-hd .c{position:absolute;right:10px;top:50%;transform:translateY(-50%);width:22px;height:22px;padding:0;border-radius:50%;border:1px solid #8a7038;background:none;color:#e4c482;font-size:12px;cursor:pointer}
.ea-hero{flex:0 0 auto;display:flex;align-items:center;gap:12px;padding:11px 12px;border:1px solid #6b5a30;border-radius:18px;background:linear-gradient(120deg,#2a2412,#111a14 70%);box-shadow:inset 0 0 30px rgba(176,144,74,.12)}
.ea-hero .em{width:46px;height:46px;border-radius:50%;border:1.5px solid #b0904a;background:#0b110d;display:flex;align-items:center;justify-content:center;flex:0 0 auto;box-shadow:0 0 14px rgba(176,144,74,.35)}
.ea-hero h2{margin:0;font-weight:400;font-size:16px;color:#f3e6bd}
.ea-hero p{margin:2px 0 0;font:11px/1.4 Arial,sans-serif;color:#b7ad93}
.ea-body{flex:1 1 0;min-height:0;overflow-y:auto;display:flex;flex-direction:column;gap:7px;padding-bottom:4px;-webkit-overflow-scrolling:touch}
.ea-day{flex:0 0 auto;font-size:10px;letter-spacing:2px;color:#b0904a;text-transform:uppercase;margin:3px 2px 0}
.ea-card{flex:0 0 auto;border:1px solid #2c3a31;border-radius:16px;background:linear-gradient(180deg,#17231c,#0f1813);padding:9px 11px}
.ea-card.hot{border-color:#8a7038;box-shadow:0 0 14px rgba(176,144,74,.18)}
.ea-row{display:flex;align-items:center;gap:10px}
.ea-av{width:36px;height:36px;border-radius:50%;flex:0 0 auto;display:flex;align-items:center;justify-content:center;font:700 14px Georgia,serif;color:#fff;border:2px solid #0a100c;box-shadow:0 0 0 1.5px rgba(255,255,255,.3)}
.ea-nm{flex:1;min-width:0;font-size:14px;color:#f7efdb;overflow-wrap:anywhere}
.ea-nm small{display:block;font:11px Arial,sans-serif;color:#8f8873;margin-top:1px}
.ea-btn{flex:0 0 auto;padding:9px 15px;border-radius:12px;border:1.5px solid #e4c482;background:linear-gradient(180deg,#d8b45a,#b0904a 48%,#8a6e30 52%,#6f5624);color:#1a1405;font:700 11px Georgia,serif;letter-spacing:2px;text-transform:uppercase;box-shadow:0 3px 0 #3d2f10,inset 0 1px 0 rgba(255,255,255,.4);cursor:pointer;touch-action:manipulation}
.ea-btn2{flex:0 0 auto;padding:9px 13px;border-radius:12px;border:1px solid #4a4533;background:#10170f;color:#d9cfae;font:11px Georgia,serif;letter-spacing:2px;text-transform:uppercase;cursor:pointer;touch-action:manipulation}
.ea-btn:disabled,.ea-btn2:disabled{opacity:.55}
.ea-inp{flex:1;min-width:0;height:44px;border:1.5px solid #6b5a30;border-radius:14px;background:#0b110d;padding:0 12px;color:#f7efdb;font:16px Georgia,serif;outline:0}
.ea-pill{display:inline-block;flex:0 0 auto;padding:3px 9px;border-radius:999px;font:700 9px Arial,sans-serif;letter-spacing:1px;text-transform:uppercase;white-space:nowrap}
.ea-pw{border:1px solid #8a7038;color:#e4c482;background:rgba(176,144,74,.15)}
.ea-pg{border:1px solid #4f8a52;color:#9fe29b;background:rgba(80,160,90,.16)}
.ea-pr{border:1px solid #a8503f;color:#f09a8c;background:rgba(200,80,60,.14)}
.ea-note{flex:0 0 auto;font:11px/1.45 Arial,sans-serif;color:#b7ad93;text-align:center;padding:0 4px}
.ea-warn{color:#f0c46a}
.ea-steps{flex:0 0 auto;display:flex;align-items:center;gap:8px;justify-content:center}
.ea-steps span{display:flex;align-items:center;gap:5px;font-size:11px;color:#8f8873}
.ea-steps b{width:20px;height:20px;border-radius:50%;border:1px solid #6b5a30;display:flex;align-items:center;justify-content:center;font:700 10px Arial,sans-serif}
.ea-steps .on{color:#ffe08a}
.ea-steps .on b,.ea-steps .done b{background:linear-gradient(180deg,#d8b45a,#9a7b34);color:#1a1405;border-color:#ffeeb0}
.ea-steps i{width:28px;height:1px;background:#6b5a30}
.ea-vs{flex:0 0 auto;display:flex;align-items:center;justify-content:center}
.ea-pl{width:112px;text-align:center}
.ea-pl .ea-av{width:42px;height:42px;font-size:16px;margin:0 auto 3px}
.ea-pl div.n{font-size:12px;color:#f7efdb;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ea-pl small{font:700 9px Arial,sans-serif;letter-spacing:1px;text-transform:uppercase}
.ea-mid{flex:1;display:flex;flex-direction:column;align-items:center;gap:2px;color:#e4c482}
.ea-mid small{font:10px Arial,sans-serif;color:#8f8873}
.ea-mid small.low{color:#f0c46a}
.ea-cols{flex:1 1 0;min-height:0;display:grid;grid-template-columns:1fr 1fr;gap:8px}
.ea-col{display:flex;flex-direction:column;min-height:0;overflow:hidden;border:1px solid #2c3a31;border-radius:16px;background:linear-gradient(180deg,#17231c,#0f1813)}
.ea-col.lk{border-color:#4f8a52;box-shadow:0 0 14px rgba(80,160,90,.2)}
.ea-sh{flex:0 0 auto;display:flex;justify-content:space-between;align-items:center;gap:4px;padding:8px 9px 6px;font:700 10px Arial,sans-serif;letter-spacing:2px;color:#b0904a;text-transform:uppercase}
.ea-cs{flex:0 0 auto;display:flex;flex-direction:column;gap:5px;padding:0 6px 6px}
.ea-cc{display:flex;align-items:center;gap:8px;padding:5px 8px;border-radius:12px;border:1px solid #3a4a3f;background:#0b110d;font-size:13px;line-height:1.2}
.ea-cc small{display:block;font:9px Arial,sans-serif;color:#8f8873}
.ea-ls{flex:1 1 0;min-height:0;overflow-y:auto;-webkit-overflow-scrolling:touch}
.ea-lh{padding:5px 9px 3px;font:700 9px Arial,sans-serif;letter-spacing:2px;color:#8f8873;text-transform:uppercase;border-top:1px solid #1f2b24}
.ea-li{display:flex;flex-direction:column;gap:3px;align-items:flex-start;padding:6px 9px;border-top:1px solid #1f2b24;font-size:12px;line-height:1.25}
.ea-li small{display:block;font:10px Arial,sans-serif;color:#8f8873}
.ea-plate{display:inline-block;padding:1px 6px;border-radius:4px;background:#f2d03a;color:#111;font:700 10px/1.5 Arial,sans-serif;letter-spacing:1px;border:1px solid #8a6e10}
.ea-none{padding:14px 8px;text-align:center;font-size:12px;color:#8f8873}
.ea-add{flex:0 0 auto;display:grid;grid-template-columns:repeat(4,1fr);gap:6px}
.ea-add button{padding:9px 0;border-radius:12px;border:1px solid #6b5a30;background:rgba(176,144,74,.12);color:#e4c482;font:12px Georgia,serif;cursor:pointer;touch-action:manipulation}
.ea-add button:disabled{opacity:.45}
.ea-bar{flex:0 0 auto;display:flex;gap:8px}
.ea-bar .ea-btn,.ea-bar .ea-btn2{flex:1;padding:13px 0;font-size:13px;border-radius:15px;text-align:center}
.ea-toast{position:absolute;z-index:30;left:50%;transform:translateX(-50%);top:56px;max-width:92%;padding:7px 14px;border-radius:14px;background:rgba(10,14,11,.96);border:1px solid #6b5a30;font-size:12px;color:#f1e8d3;text-align:center;box-shadow:0 6px 20px rgba(0,0,0,.6)}
.ea-toast.err{border-color:#b3403a;background:rgba(70,22,20,.96);color:#ffd9d2}
.ea-dim{position:absolute;inset:0;z-index:20;background:rgba(0,0,0,.55);border-radius:14px}
.ea-sheet{position:absolute;left:0;right:0;bottom:0;z-index:21;display:flex;flex-direction:column;gap:8px;padding:8px 14px 14px;border:1.5px solid #a08340;border-bottom:0;border-radius:22px 22px 0 0;background:linear-gradient(180deg,#1b2a21,#0b110d);box-shadow:0 -10px 30px rgba(0,0,0,.7);animation:eaUp .25s ease-out both}
.ea-sheet.tall{top:70px}
.ea-grab{flex:0 0 auto;width:44px;height:4px;border-radius:2px;background:#4a5a4f;margin:0 auto}
.ea-sheet h3{margin:0;font-weight:400;font-size:20px;color:#f7efdb}
.ea-sheet h3 span{color:#f3d37a}
.ea-sheet .sub{font:11px Arial,sans-serif;color:#8f8873}
.ea-hrow{flex:0 0 auto;display:flex;justify-content:space-between;align-items:baseline}
.ea-in{flex:0 0 auto;display:flex;align-items:center;justify-content:center;gap:6px;height:48px;border-radius:14px;border:1px solid #3d4a41;background:#0a100c}
.ea-in i{font-style:normal;color:#8f8873;font-size:20px}
.ea-in input{width:70%;background:none;border:0;outline:0;color:#f7efdb;font:26px Georgia,serif;text-align:center}
.ea-pick{flex:1 1 0;min-height:0;overflow-y:auto;display:flex;flex-direction:column;gap:6px;-webkit-overflow-scrolling:touch}
.ea-pk{flex:0 0 auto;display:flex;align-items:center;gap:10px;padding:9px 10px;border:1px solid #2c3a31;border-radius:13px;background:#0f1813;cursor:pointer;touch-action:manipulation;text-align:left;color:#f7efdb;font:14px Georgia,serif;width:100%}
.ea-pk.on{border-color:#e4c482;background:rgba(176,144,74,.14)}
.ea-cb{flex:0 0 auto;width:22px;height:22px;border-radius:7px;border:1.5px solid #6b5a30;display:flex;align-items:center;justify-content:center;color:#1a1405;font:700 13px Arial,sans-serif}
.on .ea-cb{background:linear-gradient(180deg,#d8b45a,#9a7b34);border-color:#ffeeb0}
.ea-pk .tx{flex:1;min-width:0;overflow-wrap:anywhere}
.ea-pk .tx small{display:block;font:11px Arial,sans-serif;color:#8f8873;margin-top:1px}
.ea-go{display:block;flex:0 0 auto;width:100%;padding:13px;border-radius:15px;border:1.5px solid #e4c482;background:linear-gradient(180deg,#d8b45a 0,#b0904a 48%,#8a6e30 52%,#6f5624 100%);color:#1a1405;font:700 15px Georgia,serif;letter-spacing:4px;text-transform:uppercase;box-shadow:0 4px 0 #3d2f10,inset 0 1px 0 rgba(255,255,255,.45);cursor:pointer;touch-action:manipulation}
.ea-go:disabled{opacity:.6}
.ea-tabs{flex:0 0 auto;display:grid;grid-template-columns:1fr 1fr;padding:3px;border-radius:999px;border:1px solid #6b5a30;background:#0b110d}
.ea-tabs button{height:28px;border:0;border-radius:999px;background:none;color:#b0a27c;font:12px Georgia,serif;letter-spacing:2px;text-transform:uppercase;cursor:pointer}
.ea-tabs button.on{background:linear-gradient(180deg,#d8b45a,#a98a3c);color:#1a1405;font-weight:700}
.ea-info{position:absolute;inset:0;z-index:40;display:flex;align-items:flex-end;background:rgba(0,0,0,.6);border-radius:14px}
.ea-info>div{width:100%;padding:16px 16px 18px;border:1.5px solid #a08340;border-bottom:0;border-radius:22px 22px 0 0;background:linear-gradient(180deg,#1b2a21,#0b110d);font-size:13px;line-height:1.5;color:#d4cab2}
.ea-info h3{margin:0 0 6px;font-weight:400;font-size:18px;color:#f3e6bd;letter-spacing:2px;text-transform:uppercase;text-align:center}
.ea-info p{margin:0 0 6px}
@keyframes eaUp{from{transform:translateY(100%)}to{transform:translateY(0)}}
`;

export default function EscrowApp({ onBack }: { onBack?: () => void }) {
  const { ref, h } = useAppFit();
  const { setMoney, setGold } = useGame();
  const [data, setData] = useState<Data | null>(null);
  const [username, setUsername] = useState("");
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ text: string; err: boolean } | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [sheet, setSheet] = useState<Sheet>(null);
  const [amount, setAmount] = useState("");
  const [ticked, setTicked] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const [moreTab, setMoreTab] = useState<"casino" | "statement">("casino");
  const [info, setInfo] = useState(false);
    // /escrow?trade=Name fills in the player to invite.
  useEffect(() => {
    const who = new URLSearchParams(window.location.search).get("trade");
    if (who) setUsername(who.slice(0, 40));
  }, []);

  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);

  const say = useCallback((text: string, err = false) => {
    setToast({ text, err });
    window.setTimeout(() => setToast((t) => (t && t.text === text ? null : t)), 3200);
  }, []);

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/escrow", { cache: "no-store" });
      if (!r.ok) return;
      const d: Data = await r.json();
      setData(d);
      setMoney(d.money);
      setGold(d.gold);
    } catch {
      /* keep what is on screen */
    }
  }, [setMoney, setGold]);

  useEffect(() => {
    void load();
    const t = window.setInterval(() => void load(), 4000);
    return () => window.clearInterval(t);
  }, [load]);

  async function post(payload: Record<string, unknown>): Promise<{ ok: boolean; text: string }> {
    try {
      const r = await fetch("/api/escrow", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const j = await r.json().catch(() => ({}));
      return { ok: r.ok, text: r.ok ? String(j.message ?? "Done.") : String(j.error ?? "That did not work.") };
    } catch {
      return { ok: false, text: "Could not reach the server." };
    }
  }

  async function act(payload: Record<string, unknown>) {
    if (busy) return;
    setBusy(true);
    const res = await post(payload);
    say(res.text, !res.ok);
    if (res.ok && payload.action === "invite") setUsername("");
    await load();
    setBusy(false);
  }

  function closeSheet() {
    setSheet(null);
    setAmount("");
    setTicked([]);
    setSearch("");
  }

  async function addAmount(tradeId: string, kind: "gold" | "cash") {
    const n = Number(amount);
    if (!(n > 0) || busy) return;
    setBusy(true);
    const res = await post({ action: "add", id: tradeId, kind, amount: n });
    say(res.text, !res.ok);
    if (res.ok) closeSheet();
    await load();
    setBusy(false);
  }

  // Several things at once: one request each, stopping at the first one the server refuses.
  async function addMany(tradeId: string, kind: "car" | "casino" | "statement", ids: string[]) {
    if (ids.length === 0 || busy) return;
    const key = kind === "car" ? "carId" : kind === "casino" ? "casinoId" : "statementId";
    setBusy(true);
    let done = 0;
    let failed = "";
    for (const id of ids) {
      const res = await post({ action: "add", id: tradeId, kind, [key]: id });
      if (!res.ok) {
        failed = res.text;
        break;
      }
      done++;
    }
    if (failed) say(done > 0 ? `${done} added. ${failed}` : failed, true);
    else say(done === 1 ? "Added to the trade." : `${done} added to the trade.`);
    if (done > 0 || failed) closeSheet();
    await load();
    setBusy(false);
  }

  const header = (title: string, sub: string, back?: () => void) => (
    <div className="ea-hd">
      {back && (
        <button type="button" className="b" onClick={back}>
          ‹ Home
        </button>
      )}
      <span className="t">{title}</span>
      <span className="s">{sub}</span>
      <button type="button" className="c" aria-label="How escrow works" onClick={() => setInfo(true)}>
        i
      </button>
    </div>
  );

  const infoSheet = info && data && (
    <div className="ea-info" onClick={() => setInfo(false)}>
      <div onClick={(e) => e.stopPropagation()}>
        <h3>How it works</h3>
        <p>
          Trade safely with another player. Once they accept your invitation, an agent holds what each of you adds. When you have both agreed, the agent
          hands everything over.
        </p>
        <p>
          Cash, gold, cars, casinos and witness statements can be traded. Guns, protection and bullets can&apos;t. The agent takes a {data.feePercent}%
          transfer fee on cash.
        </p>
        <p>What you add is taken from your account and held by the agent. It can&apos;t be taken back. A trade cancels itself after 30 minutes if you haven&apos;t both agreed.</p>
        <button type="button" className="ea-go" onClick={() => setInfo(false)}>
          Got it
        </button>
      </div>
    </div>
  );

  if (!data) {
    return (
      <div className="ea" ref={ref} style={{ height: h ?? undefined, opacity: h ? 1 : 0 }}>
        <style>{CSS}</style>
        {header("Escrow", "Safe trades between players", onBack)}
        <div className="ea-none" style={{ padding: 30 }}>
          Loading…
        </div>
      </div>
    );
  }

  const current = data.escrows.find((e) => e.status === "active");

  // ---------------------------------------------------------------- the trade
  if (current) {
    const mine = current.items.filter((i) => i.mine);
    const theirs = current.items.filter((i) => !i.mine);
    const bothAccepted = current.myLocked && current.theirLocked;
    const fee = (n: number) => Math.floor((n * data.feePercent) / 100);
    const left = secondsLeft(current.expiresAt, now);
    const sum = (list: Item[], kind: string) => list.filter((i) => i.kind === kind).reduce((n, i) => n + i.amount, 0);
    const myCash = sum(mine, "cash");
    const theirCash = sum(theirs, "cash");
    const mineStatus = bothAccepted ? current.myAgreed : current.myLocked;
    const theirStatus = bothAccepted ? current.theirAgreed : current.theirLocked;
    const full = mine.length >= data.maxItems;
    const canAdd = !bothAccepted && !current.myLocked;

    const lists = (list: Item[]) => {
      const cars = list.filter((i) => i.kind === "car");
      const casinos = list.filter((i) => i.kind === "casino");
      const notes = list.filter((i) => i.kind === "statement");
      return { cars, casinos, notes };
    };

    const column = (who: "you" | "them", list: Item[], ok: boolean) => {
      const gold = sum(list, "gold");
      const cash = sum(list, "cash");
      const { cars, casinos, notes } = lists(list);
      const empty = list.length === 0;
      const pill = ok
        ? { cls: "ea-pg", text: bothAccepted ? "Agreed" : "Locked" }
        : { cls: "ea-pw", text: bothAccepted ? "Waiting" : who === "you" ? `${list.length} ${list.length === 1 ? "item" : "items"}` : "Waiting" };
      return (
        <div className={"ea-col" + (ok ? " lk" : "")}>
                    <div className="ea-sh">
            <span>{who === "you" ? "You give" : "You get"}</span>
            <span className={"ea-pill " + pill.cls}>{pill.text}</span>
          </div>
          {(gold > 0 || cash > 0) && (
            <div className="ea-cs">
              {gold > 0 && (
                <div className="ea-cc">
                  <GoldIcon size={22} />
                  <div>
                    {gold.toLocaleString("en-GB")}
                    <small>gold</small>
                  </div>
                </div>
              )}
              {cash > 0 && (
                <div className="ea-cc">
                  <CashIcon width={22} />
                  <div>
                    {gbp(cash)}
                    <small>{gbp(cash - fee(cash))} received</small>
                  </div>
                </div>
              )}
            </div>
          )}
          <div className="ea-ls">
            {empty && <div className="ea-none">Nothing added yet</div>}
            {cars.length > 0 && <div className="ea-lh">Cars · {cars.length}</div>}
            {cars.map((i) => {
              const c = splitCar(i.carName);
              return (
                <div className="ea-li" key={i.id}>
                  <span>{c.title}</span>
                  {c.plate && <span className="ea-plate">{c.plate}</span>}
                </div>
              );
            })}
            {casinos.length > 0 && <div className="ea-lh">Casinos · {casinos.length}</div>}
            {casinos.map((i) => {
              const c = splitCasino(i.carName);
              return (
                <div className="ea-li" key={i.id}>
                  <span>{c.title}</span>
                  {c.sub && <small>{c.sub}</small>}
                </div>
              );
            })}
            {notes.length > 0 && <div className="ea-lh">Notes · {notes.length}</div>}
            {notes.map((i) => (
              <div className="ea-li" key={i.id}>
                <span>{i.carName}</span>
              </div>
            ))}
          </div>
        </div>
      );
    };

    const initial = (name: string) => (name.trim().charAt(0) || "?").toUpperCase();

    // What the picker sheet lists.
    const pickList = (kind: "car" | "casino" | "statement"): Pick[] =>
      kind === "car"
        ? data.cars.map((c) => ({ id: c.id, title: c.name, sub: c.city, plate: c.plate }))
        : kind === "casino"
          ? data.casinos.map((c) => ({ id: c.id, title: c.name, sub: "" }))
          : (data.statements ?? []).map((c) => ({ id: c.id, title: c.name, sub: "" }));

    const picker = (kind: "car" | "casino" | "statement") => {
      const all = pickList(kind);
      const q = search.trim().toLowerCase();
      const shown = q ? all.filter((p) => `${p.title} ${p.plate ?? ""} ${p.sub}`.toLowerCase().includes(q)) : all;
      const label = kind === "car" ? "cars" : kind === "casino" ? "casinos" : "notes";
      return (
        <>
          <div className="ea-hrow">
            <h3>
              Add <span>{label}</span>
            </h3>
            <span className="sub">{ticked.length} chosen</span>
          </div>
          {kind === "car" && all.length > 6 && (
            <input className="ea-inp" style={{ flex: "0 0 auto", height: 38, fontSize: 14 }} placeholder="Search name or plate…" value={search} onChange={(e) => setSearch(e.target.value)} />
          )}
          <div className="ea-pick">
            {all.length === 0 && <div className="ea-none">{kind === "car" ? "You have no cars to trade." : kind === "casino" ? "You don't own a casino." : "You have no witness statements."}</div>}
            {shown.map((p) => {
              const on = ticked.includes(p.id);
              return (
                <button
                  key={p.id}
                  type="button"
                  className={"ea-pk" + (on ? " on" : "")}
                  aria-pressed={on}
                  onClick={() => setTicked((t) => (on ? t.filter((x) => x !== p.id) : [...t, p.id]))}
                >
                  <span className="ea-cb">{on ? "✓" : ""}</span>
                  <span className="tx">
                    {p.title}
                    {p.sub && <small>{p.sub}</small>}
                  </span>
                  {p.plate && <span className="ea-plate">{p.plate}</span>}
                </button>
              );
            })}
          </div>
          <button type="button" className="ea-go" disabled={busy || ticked.length === 0} onClick={() => void addMany(current.id, kind, ticked)}>
            {busy ? "Adding…" : ticked.length === 0 ? "Choose some" : `Add ${ticked.length} ${ticked.length === 1 ? label.replace(/s$/, "") : label}`}
          </button>
        </>
      );
    };

    const sheetView =
      sheet &&
      (sheet.type === "amount" ? (
        <div className="ea-sheet">
          <div className="ea-grab" />
          <div className="ea-hrow">
            <h3>
              Add <span>{sheet.kind}</span>
            </h3>
            <span className="sub">{sheet.kind === "cash" ? `${data.feePercent}% transfer fee` : "No fee on gold"}</span>
          </div>
          <div className="ea-in">
            {sheet.kind === "cash" && <i>£</i>}
            <input type="text" inputMode="numeric" value={commas(amount)} onChange={(e) => setAmount(e.target.value.replace(/[^0-9]/g, ""))} placeholder="Amount" aria-label={`${sheet.kind} to add`} autoFocus />
          </div>
          <button type="button" className="ea-go" disabled={busy || !(Number(amount) > 0)} onClick={() => void addAmount(current.id, sheet.kind)}>
            {busy ? "Adding…" : "Add to trade"}
          </button>
        </div>
      ) : sheet.type === "pick" ? (
        <div className="ea-sheet tall">
          <div className="ea-grab" />
          {picker(sheet.kind)}
        </div>
      ) : (
        <div className="ea-sheet tall">
          <div className="ea-grab" />
          <div className="ea-tabs">
            <button type="button" className={moreTab === "casino" ? "on" : ""} onClick={() => { setMoreTab("casino"); setTicked([]); }}>
              Casinos
            </button>
            <button type="button" className={moreTab === "statement" ? "on" : ""} onClick={() => { setMoreTab("statement"); setTicked([]); }}>
              Notes
            </button>
          </div>
          {picker(moreTab)}
        </div>
      ));

    const waitText = bothAccepted
      ? "Both offers are locked in. Check them, then agree. The agent hands everything over once you've both agreed."
      : current.myLocked
        ? `Your offer is locked in. Waiting for ${current.other} to accept.`
        : "Add what you want to trade, then press Accept to lock your offer in.";

    return (
      <div className="ea" ref={ref} style={{ height: h ?? undefined, opacity: h ? 1 : 0 }}>
        <style>{CSS}</style>
        {header("Trade", bothAccepted ? "Check it, then agree" : "Make your offer")}

        <div className="ea-steps">
          <span className={bothAccepted ? "done" : "on"}>
            <b>{bothAccepted ? "✓" : 1}</b>Offers
          </span>
          <i />
          <span className={bothAccepted ? "on" : ""}>
            <b>2</b>Agree
          </span>
        </div>

        <div className="ea-vs">
          <div className="ea-pl">
            <div className="ea-av" style={{ background: `hsl(${hue(data.meName)} 45% 38%)` }}>
              {initial(data.meName)}
            </div>
            <div className="n">You</div>
                        <small style={{ color: mineStatus ? "#9fe29b" : "#e4c482" }}>{mineStatus ? (bothAccepted ? "Agreed" : "Locked in") : bothAccepted ? "Not agreed" : "Not locked"}</small>
          </div>
          <div className="ea-mid">
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#e4c482" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M4 8h14l-3-3M20 16H6l3 3" />
            </svg>
            <small className={left < 300 ? "low" : ""}>{clock(current.expiresAt, now)} left</small>
          </div>
          <div className="ea-pl">
            <div className="ea-av" style={{ background: `hsl(${hue(current.other)} 45% 38%)` }}>
              {initial(current.other)}
            </div>
            <div className="n">{current.other}</div>
            <small style={{ color: theirStatus ? "#9fe29b" : "#e4c482" }}>{theirStatus ? (bothAccepted ? "Agreed" : "Locked in") : bothAccepted ? "Not agreed yet" : "Not locked"}</small>
          </div>
        </div>

        <div className="ea-note">{waitText}</div>

        <div className="ea-cols">
          {column("you", mine, mineStatus)}
          {column("them", theirs, theirStatus)}
        </div>

        {(myCash > 0 || theirCash > 0) && (
          <div className="ea-note">
            {myCash > 0 && (
              <div>
                {current.other} receives {gbp(myCash - fee(myCash))} of your {gbp(myCash)} after the {data.feePercent}% transfer fee.
              </div>
            )}
            {theirCash > 0 && (
              <div>
                You receive {gbp(theirCash - fee(theirCash))} of their {gbp(theirCash)} after the {data.feePercent}% transfer fee.
              </div>
            )}
          </div>
        )}

        {canAdd && (
          <>
            <div className="ea-add">
              <button type="button" disabled={busy || full} onClick={() => { setAmount(""); setSheet({ type: "amount", kind: "gold" }); }}>
                + Gold
              </button>
              <button type="button" disabled={busy || full} onClick={() => { setAmount(""); setSheet({ type: "amount", kind: "cash" }); }}>
                + Cash
              </button>
              <button type="button" disabled={busy || full} onClick={() => { setTicked([]); setSearch(""); setSheet({ type: "pick", kind: "car" }); }}>
                + Cars
              </button>
              <button type="button" disabled={busy || full} onClick={() => { setTicked([]); setSearch(""); setMoreTab("casino"); setSheet({ type: "more" }); }}>
                + More
              </button>
            </div>
            <div className="ea-note ea-warn">
              {full ? `You have added the most you can (${data.maxItems} items). ` : ""}Accept locks your offer in. What you add can&apos;t be taken back. Made a mistake? Cancel and start again.
            </div>
          </>
        )}

        <div className="ea-bar">
          <button type="button" className="ea-btn2" disabled={busy} onClick={() => void act({ action: "cancel", id: current.id })}>
            Cancel
          </button>
          {bothAccepted ? (
            <button type="button" className="ea-btn" disabled={busy || current.myAgreed} onClick={() => void act({ action: "agree", id: current.id })}>
              {current.myAgreed ? "Agreed ✓" : "Agree"}
            </button>
          ) : (
            <button type="button" className="ea-btn" disabled={busy || current.myLocked} onClick={() => void act({ action: "lock", id: current.id })}>
              {current.myLocked ? "Accepted ✓" : "Accept"}
            </button>
          )}
        </div>

        {toast && <div className={"ea-toast" + (toast.err ? " err" : "")}>{toast.text}</div>}
        {sheet && <div className="ea-dim" onClick={closeSheet} />}
        {sheetView}
        {infoSheet}
      </div>
    );
  }

  // ---------------------------------------------------------------- the office
  const invites = data.escrows.filter((e) => e.status === "invited" && !e.fromMe);
  const waiting = data.escrows.filter((e) => e.status === "invited" && e.fromMe);

  return (
    <div className="ea" ref={ref} style={{ height: h ?? undefined, opacity: h ? 1 : 0 }}>
      <style>{CSS}</style>
      {header("Escrow", "Safe trades between players", onBack)}

      <div className="ea-hero">
        <div className="em">
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#e4c482" strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z" />
            <path d="M8.5 12l2.5 2.5L16 9.5" strokeLinecap="round" />
          </svg>
        </div>
        <div>
          <h2>Trade with a trusted agent</h2>
          <p>The agent holds both offers and hands over only when you both agree. {data.feePercent}% transfer fee on cash.</p>
        </div>
      </div>

      <div className="ea-body">
        {invites.length > 0 && (
          <>
            <div className="ea-day">Invitations for you</div>
            {invites.map((e) => (
              <div className="ea-card hot" key={e.id}>
                <div className="ea-row">
                  <div className="ea-av" style={{ background: `hsl(${hue(e.other)} 45% 38%)` }}>
                    {(e.other.trim().charAt(0) || "?").toUpperCase()}
                  </div>
                  <div className="ea-nm">
                    {e.other}
                    <small>wants to trade with you</small>
                  </div>
                  <button type="button" className="ea-btn" disabled={busy} onClick={() => void act({ action: "accept", id: e.id })}>
                    Accept
                  </button>
                  <button type="button" className="ea-btn2" disabled={busy} onClick={() => void act({ action: "decline", id: e.id })}>
                    No
                  </button>
                </div>
              </div>
            ))}
          </>
        )}

        <div className="ea-day">Start a trade</div>
        <div className="ea-row" style={{ flex: "0 0 auto" }}>
          <input
            className="ea-inp"
            placeholder="Player's username"
            value={username}
            maxLength={40}
            autoCapitalize="off"
            autoCorrect="off"
            onChange={(e) => setUsername(e.target.value)}
            aria-label="Username to invite"
          />
          <button type="button" className="ea-btn" style={{ padding: "14px 16px" }} disabled={busy || !username.trim()} onClick={() => void act({ action: "invite", username: username.trim() })}>
            Invite
          </button>
        </div>

        {waiting.length > 0 && (
          <>
            <div className="ea-day">Invitations you sent</div>
            {waiting.map((e) => (
              <div className="ea-card" key={e.id}>
                <div className="ea-row">
                  <div className="ea-av" style={{ background: `hsl(${hue(e.other)} 45% 38%)` }}>
                    {(e.other.trim().charAt(0) || "?").toUpperCase()}
                  </div>
                  <div className="ea-nm">
                    {e.other}
                    <small>Waiting for them to accept</small>
                  </div>
                  <span className="ea-pill ea-pw">Waiting</span>
                  <button type="button" className="ea-btn2" style={{ padding: "7px 11px" }} disabled={busy} onClick={() => void act({ action: "cancel", id: e.id })}>
                    Cancel
                  </button>
                </div>
              </div>
            ))}
          </>
        )}

        {invites.length === 0 && waiting.length === 0 && <div className="ea-none">No trades open. Invite a player to start one.</div>}
      </div>

      {toast && <div className={"ea-toast" + (toast.err ? " err" : "")}>{toast.text}</div>}
      {infoSheet}
    </div>
  );
}
