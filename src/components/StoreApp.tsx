"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useGame } from "@/components/GameContext";
import { useAppFit } from "@/lib/useAppFit";
import type { StoreItem } from "@/lib/store";
import ItemIcon from "@/components/ItemIcon";
import { CashIcon, GoldIcon } from "@/components/CurrencyIcons";

// App only. The Store: one item at a time on a ticket-style card, with a dashed track to jump between items.
// Store.tsx is the website version. /api/store is unchanged.

type Item = StoreItem & { owned: boolean; worn: boolean; sellCash: number; sellGold: number };

type Data = {
  money: number;
  gold: number;
  garageSlots: number;
  strengthLevel: number;
  protection: number;
  protectionHealth: number;
  repairCost: number;
  repairGold: number;
  protectionCap: number;
  garageCap: number;
  items: Item[];
};

type Tab = "gun" | "protection" | "garage";

const TABS: { key: Tab; label: string }[] = [
  { key: "gun", label: "Guns" },
  { key: "protection", label: "Protection" },
  { key: "garage", label: "Garages" }
];

const SHORT: Record<string, string> = {
  webley: "Webley",
  colt: "Colt",
  greener: "Greener",
  lee_enfield: "Enfield",
  thompson: "Tommy",
  browning: "BAR",
  hit_squad: "Hit Squad",
  guard_dog: "Dog",
  leather_coat: "Coat",
  iron_door: "Door",
  bodyguard: "Heavy",
  plated_jacket: "Jacket",
  limousine: "Limo",
  vest: "Vest",
  lockup: "Lock-up",
  yard: "Scrapyard",
  warehouse: "Warehouse",
  depot: "Depot"
};

const gbp = (n: number) => `£${n.toLocaleString("en-GB")}`;

const CSS = `
.st{position:relative;display:flex;flex-direction:column;gap:8px;box-sizing:border-box;overflow:hidden;font-family:Georgia,"Times New Roman",serif;color:#f1e8d3;transition:opacity .15s ease-out;max-width:520px;margin:0 auto}
.st-hd{position:relative;display:flex;align-items:center;justify-content:center;padding:7px 12px 8px;border:1.5px solid #a08340;border-radius:14px;background:linear-gradient(180deg,#34291a,#14110a);box-shadow:0 0 12px rgba(176,144,74,.25);flex:0 0 auto;min-height:34px;box-sizing:border-box}
.st-hd:after{content:"";position:absolute;left:16px;right:16px;bottom:0;height:1px;background:linear-gradient(90deg,transparent,#d9b95f 20%,#f3e0a0 50%,#d9b95f 80%,transparent)}
.st-hd .t{font-size:16px;letter-spacing:5px;color:#f3e6bd;text-transform:uppercase;text-shadow:0 1px 3px #000}
.st-hd .b{position:absolute;left:12px;top:50%;transform:translateY(-50%);background:none;border:0;padding:4px 2px;font-family:inherit;font-size:14px;color:#e4c482;cursor:pointer}
.st-tabs{display:flex;gap:7px;flex:0 0 auto}
.st-tabs button{flex:1;padding:7px 0;border-radius:99px;border:1px solid #3a372f;background:#101310;color:#8f8873;font:13px Georgia,serif;cursor:pointer}
.st-tabs button.on{color:#f3e6bd;border:1.5px solid #b0904a;background:linear-gradient(180deg,#2b2614,#171409);box-shadow:0 0 10px rgba(176,144,74,.2)}
.st-cond{display:flex;align-items:center;gap:10px;border:1px solid #3a372f;border-radius:14px;background:#101310;padding:6px 10px;flex:0 0 auto}
.st-cond small{font:9px Arial;letter-spacing:1.6px;text-transform:uppercase;color:#a9a08a}
.st-cond .bar{flex:1;height:12px;border:1px solid #2f4a63;border-radius:6px;background:#0c1620;position:relative;overflow:hidden}
.st-cond .bar b{position:absolute;inset:0 auto 0 0;background:linear-gradient(180deg,#7fbfe6,#3a86bf)}
.st-cond button{font:12px Georgia,serif;letter-spacing:1.4px;text-transform:uppercase;color:#f3e6bd;border:1.5px solid #a08340;border-radius:99px;padding:5px 12px;background:linear-gradient(180deg,#2b2614,#171409);cursor:pointer}
.st-cond button:disabled{opacity:.45}
.st-card{flex:1;min-height:0;border:1.5px solid #a08340;border-radius:20px;background:linear-gradient(180deg,#16211b,#0d1410);position:relative;display:flex;flex-direction:column;box-shadow:0 0 16px rgba(176,144,74,.12)}
.st-art{flex:1;min-height:70px;border-radius:18px 18px 0 0;overflow:hidden;position:relative;display:grid;place-items:center;background:radial-gradient(ellipse at 50% 55%,#2a3a2c 0,#101a14 70%);touch-action:pan-y}
.st-art:before{content:"";position:absolute;inset:0;background:repeating-linear-gradient(0deg,rgba(255,255,255,.025) 0 1px,transparent 1px 34px);pointer-events:none}
.st-pic{position:absolute;left:34px;right:34px;top:4px;bottom:4px;filter:drop-shadow(0 0 18px rgba(228,196,130,.3))}
.st-ph{font-size:84px;color:#cfc9a8;opacity:.55;text-shadow:0 0 18px rgba(228,196,130,.35)}
.st-tag{position:absolute;top:10px;left:10px;z-index:2;font:700 9.5px Arial;letter-spacing:1.6px;text-transform:uppercase;color:#f3e6bd;background:rgba(10,13,11,.7);border:1px solid #a08340;border-radius:99px;padding:3px 10px}
.st-tag.ok{color:#8fe3a1;border-color:#3f7a55}
.st-ar{position:absolute;top:50%;margin-top:-17px;z-index:2;width:34px;height:34px;border-radius:50%;border:1.5px solid #a08340;background:radial-gradient(circle at 50% 25%,#2c4034,#121a15);color:#e4c482;font-size:20px;line-height:30px;padding:0 0 3px;cursor:pointer;box-shadow:0 3px 10px rgba(0,0,0,.6),inset 0 0 0 3px #0d110f;font-family:inherit;-webkit-tap-highlight-color:transparent}
.st-ar:disabled{opacity:.3}
.st-cnt{position:absolute;top:12px;right:12px;z-index:2;font:11px Arial;color:#a9a08a}
.st-div{flex:0 0 auto;height:0;border-top:1.5px dashed #4d4426;margin:0 14px}
.st-info{flex:0 0 auto;padding:10px 16px 12px}
.st-nm{font-size:22px;color:#f6ecd0;letter-spacing:.5px;line-height:1.1}
.st-sub{margin-top:3px;font-size:12px;color:#9d947c}
.st-stats{display:flex;margin:9px 0 8px;border-top:1px solid #2c2a1d;border-bottom:1px solid #2c2a1d}
.st-stats div{flex:1;min-width:0;text-align:center;padding:6px 0}.st-stats div+div{border-left:1px solid #2c2a1d}
.st-stats small{display:block;font:9px Arial;letter-spacing:1.6px;text-transform:uppercase;color:#8f8873}
.st-stats b{display:block;font-weight:400;font-size:18px;color:#f1e8d3;margin-top:2px}.st-stats b.g{color:#9fd6a8}.st-stats b.r{color:#e8998a}
.st-note{font:italic 12.5px/1.35 Georgia,serif;color:#bdb394;text-align:center;margin-bottom:10px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.st-bar{display:flex;align-items:center;gap:10px;border:1.5px solid #3a3320;border-radius:20px;background:#0a0f0c;padding:6px 6px 6px 16px;box-shadow:inset 0 2px 8px rgba(0,0,0,.6)}
.st-bar .p{flex:1;min-width:0}
.st-bar .p small{display:block;font:9px Arial;letter-spacing:1.8px;text-transform:uppercase;color:#8f8873}
.st-bar .p b{display:flex;align-items:center;gap:7px;font-weight:400;font-size:22px;line-height:1.15;color:#f6e3a1;white-space:nowrap}
.st-bar.off .p b{color:#a59a78}
.st-buy{padding:12px 30px;border-radius:15px;border:1.5px solid #e4c482;background:linear-gradient(180deg,#d8b45a 0,#b0904a 48%,#8a6e30 52%,#6f5624 100%);color:#1a1405;font:700 14px Georgia,serif;letter-spacing:3px;text-transform:uppercase;box-shadow:0 4px 0 #3d2f10,0 6px 12px rgba(0,0,0,.6),inset 0 1px 0 rgba(255,255,255,.45);cursor:pointer;-webkit-tap-highlight-color:transparent;transition:transform .06s,box-shadow .06s;margin-bottom:4px}
.st-buy:active:not(:disabled){transform:translateY(3px);box-shadow:0 1px 0 #3d2f10,0 2px 6px rgba(0,0,0,.6),inset 0 1px 0 rgba(255,255,255,.35)}
.st-buy:disabled{background:linear-gradient(180deg,#2a281c,#1a1810);border-color:#4d4426;color:#8f8873;box-shadow:0 4px 0 #0c0b08;cursor:default}
.st-sub2{margin-top:5px;text-align:center;font-size:11px;color:#8f8873}
.st-track{position:relative;flex:0 0 auto;padding:0 2px 2px}
.st-track:before{content:"";position:absolute;left:22px;right:22px;top:8px;border-top:1.5px dashed #4d4426}
.st-nodes{display:flex;position:relative}
.st-nd{flex:1;min-width:0;background:none;border:0;padding:0;text-align:center;font:9.5px Georgia,serif;color:#7d7560;line-height:1.15;cursor:pointer;-webkit-tap-highlight-color:transparent}
.st-nd i{display:block;width:16px;height:16px;border-radius:50%;margin:0 auto 4px;border:1.5px solid #6b5d3a;background:#0a0d0b}
.st-nd.ok i{background:#a08340;border-color:#e4c482}
.st-nd.on i{border-color:#f3e6bd;background:#e4c482;box-shadow:0 0 10px rgba(228,196,130,.7)}.st-nd.on{color:#f3e6bd}
.st-nd.lk i{border-style:dashed;opacity:.6}.st-nd.lk{opacity:.65}
.st-hint{flex:0 0 auto;text-align:center;font-size:11px;color:#8f8873}.st-hint b{color:#e8dcc0;font-weight:400}
.st-toast{position:absolute;left:50%;top:34%;transform:translate(-50%,-50%);z-index:22;max-width:86%;padding:8px 16px;border-radius:14px;text-align:center;font:13px/1.35 Arial,Helvetica,sans-serif;color:#fff;box-shadow:0 4px 18px rgba(0,0,0,.65);pointer-events:none;transition:opacity .7s ease}
`;
export default function StoreApp({ onCash }: { onCash: (money: number) => void }) {
  const { go } = useGame();
  const { ref, h } = useAppFit();
  const [data, setData] = useState<Data | null>(null);
  const [tab, setTab] = useState<Tab>("gun");
  const [pos, setPos] = useState<Record<Tab, number>>({ gun: 0, protection: 0, garage: 0 });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [toast, setToast] = useState<{ text: string; good: boolean } | null>(null);
  const [toastOn, setToastOn] = useState(false);
  const touchX = useRef<number | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/store", { cache: "no-store" });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        setError(String(d.error ?? "The Store could not be reached."));
        return;
      }
      setError("");
      setData(d as Data);
      onCash((d as Data).money);
    } catch {
      setError("Unable to connect. Please try again.");
    }
  }, [onCash]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!toast) {
      setToastOn(false);
      return;
    }
    setToastOn(true);
    const fade = window.setTimeout(() => setToastOn(false), 2200);
    const gone = window.setTimeout(() => setToast(null), 2900);
    return () => {
      window.clearTimeout(fade);
      window.clearTimeout(gone);
    };
  }, [toast]);

  async function act(body: Record<string, unknown>, fallback: string) {
    if (busy) return;
    setBusy(true);
    try {
      const r = await fetch("/api/store", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const j = await r.json().catch(() => ({}));
      if (r.ok) {
        setData(j as Data);
        onCash((j as Data).money);
        setToast({ text: String(j.message ?? fallback), good: true });
      } else {
        setToast({ text: String(j.error ?? "That did not work."), good: false });
      }
    } catch {
      setToast({ text: "Could not reach the server.", good: false });
    } finally {
      setBusy(false);
    }
  }

  const list = data ? data.items.filter((i) => i.kind === tab) : [];
  const idx = Math.min(pos[tab], Math.max(0, list.length - 1));
  const item = list[idx];

  function move(to: number) {
    if (to < 0 || to >= list.length) return;
    setPos({ ...pos, [tab]: to });
  }

  function onTouchEnd(x: number) {
    if (touchX.current === null) return;
    const dx = x - touchX.current;
    touchX.current = null;
    if (dx < -45) move(idx + 1);
    else if (dx > 45) move(idx - 1);
  }

  const compact = (h ?? 700) < 600;
  const cantAfford = (i: Item) => (data ? (i.gold ? data.gold < i.gold : data.money < i.price) : true);
  const lockedGun = (i: Item) => i.kind === "gun" && data !== null && data.strengthLevel < (i.strength ?? 0);

  function stats(i: Item) {
    if (!data) return null;
    const sell = i.kind === "garage" ? "—" : i.sellGold > 0 ? `${i.sellGold} gold` : gbp(i.sellCash);
    if (i.kind === "gun") {
      const ok = data.strengthLevel >= (i.strength ?? 0);
      return [
        { l: "Attack", v: String(i.value), c: "" },
        { l: "Needs strength", v: String(i.strength ?? 0), c: ok ? "g" : "r" },
        { l: "Sells for", v: sell, c: "" }
      ];
    }
    if (i.kind === "protection") {
      return [
        { l: "Protection", v: String(i.value), c: "" },
        { l: "Condition", v: i.worn ? `${data.protectionHealth}%` : "100%", c: "" },
        { l: "Sells for", v: sell, c: "" }
      ];
    }
    return [
      { l: "Adds", v: `+${i.value} cars`, c: "" },
      { l: "Your space now", v: `${data.garageSlots} cars`, c: "" },
      { l: "Most possible", v: `${data.garageCap} cars`, c: "" }
    ];
  }

  function subtitle(i: Item) {
    if (i.kind === "gun") return i.detail ?? "";
    if (i.kind === "protection") return `Protection ${i.value}`;
    return "Garage";
  }

  function hint() {
    if (!data) return null;
    if (tab === "gun") return <>Your Strength <b>{data.strengthLevel}</b> · Train at the Gymnasium</>;
    if (tab === "protection") return <>Worn now <b>{data.protection > 0 ? `Protection ${data.protection}` : "None"}</b> of {data.protectionCap} · Only one can be worn · The top two cost gold</>;
    return data.garageSlots > 0 ? <>Your garage has space for <b>{data.garageSlots}</b> of a possible {data.garageCap} cars</> : <>You have no garage yet. Buy one to keep cars safe from the police.</>;
  }

  // The action row: what it costs on the left, the button on the right.
  function bar(label: string, price: ReactNode, btn: string, disabled: boolean, onClick?: () => void) {
    return (
      <div className={`st-bar${disabled ? " off" : ""}`}>
        <div className="p">
          <small>{label}</small>
          <b>{price}</b>
        </div>
        <button type="button" className="st-buy" disabled={disabled} onClick={onClick}>
          {btn}
        </button>
      </div>
    );
  }
    const money = (cash: number, gold: number) =>
    gold > 0 ? (
      <>
        <GoldIcon size={22} />
        {gold} gold
      </>
    ) : (
      <>
        <CashIcon width={22} />
        {gbp(cash)}
      </>
    );

  function button(i: Item) {
    if (i.owned) {
      if (i.kind === "garage") return bar("You have this", "Owned", "Owned", true);
      return (
        <>
          {bar("Sell back for", money(i.sellCash, i.sellGold), "Sell", busy || i.worn, () => act({ action: "sell", kind: i.kind, key: i.key }, "Sold."))}
          {i.worn && <div className="st-sub2">Put it away in the Character panel first</div>}
        </>
      );
    }
    if (lockedGun(i)) return bar("Needs Strength", String(i.strength), "Locked", true);
    const off = busy || cantAfford(i);
    return bar("Price", money(i.price, i.gold ?? 0), "Buy", off, () => act({ kind: i.kind, key: i.key }, "Bought."));
  }

  const tag = !item ? "" : item.worn ? "Equipped" : item.owned ? "Owned" : lockedGun(item) ? `Needs Strength ${item.strength}` : "For sale";
  const repairDisabled = !data || busy || data.money < data.repairCost || data.gold < data.repairGold;

  return (
    <div ref={ref} className="st" style={{ height: h ?? undefined, opacity: h ? 1 : 0 }}>
      <style>{CSS}</style>
      <div className="st-hd">
        <button type="button" className="b" onClick={() => go("Home")}>‹ Home</button>
        <span className="t">Store</span>
      </div>

      {!data || !item ? (
        <div style={{ padding: 16, textAlign: "center", color: "#cdbb85", font: "13px Arial" }}>{error || "Loading…"}</div>
      ) : (
        <>
          <div className="st-tabs">
            {TABS.map((t) => (
              <button key={t.key} type="button" className={tab === t.key ? "on" : ""} onClick={() => setTab(t.key)}>
                {t.label}
              </button>
            ))}
          </div>

          {tab === "protection" && data.protection > 0 && (
            <div className="st-cond">
              <small>Condition {data.protectionHealth}%</small>
              <div className="bar">
                <b style={{ width: `${Math.max(0, Math.min(100, data.protectionHealth))}%` }} />
              </div>
              {data.protectionHealth < 100 && (
                <button type="button" disabled={repairDisabled} onClick={() => act({ action: "repair" }, "Repaired.")}>
                  Repair · {data.repairGold > 0 ? `${data.repairGold} gold` : gbp(data.repairCost)}
                </button>
              )}
            </div>
          )}

          <div className="st-card">
            <div
              className="st-art"
              onTouchStart={(e) => (touchX.current = e.touches[0].clientX)}
              onTouchEnd={(e) => onTouchEnd(e.changedTouches[0].clientX)}
            >
              <span className={`st-tag${item.owned ? " ok" : ""}`}>{tag}</span>
              <span className="st-cnt">
                {idx + 1} of {list.length}
              </span>
              <button type="button" className="st-ar" style={{ left: 10 }} aria-label="Previous" disabled={idx === 0} onClick={() => move(idx - 1)}>
                ‹
              </button>
              <button type="button" className="st-ar" style={{ right: 10 }} aria-label="Next" disabled={idx >= list.length - 1} onClick={() => move(idx + 1)}>
                ›
              </button>
              <div className="st-pic">
                <ItemIcon
                  kind={item.kind}
                  itemKey={item.key}
                  size={300}
                  fill
                  fallback={
                    <div style={{ width: "100%", height: "100%", display: "grid", placeItems: "center" }}>
                      <span className="st-ph">{item.kind === "garage" ? `+${item.value}` : item.name.slice(0, 1)}</span>
                    </div>
                  }
                />
              </div>
            </div>
            <div className="st-div" />
            <div className="st-info">
              <div className="st-nm">{item.name}</div>
              <div className="st-sub">{subtitle(item)}</div>
              <div className="st-stats">
                {stats(item)?.map((s) => (
                  <div key={s.l}>
                    <small>{s.l}</small>
                    <b className={s.c}>{s.v}</b>
                  </div>
                ))}
              </div>
              {!compact && <div className="st-note">{item.note}</div>}
              {button(item)}
            </div>
          </div>

          <div className="st-track">
            <div className="st-nodes">
              {list.map((i, n) => (
                <button key={i.key} type="button" className={`st-nd${n === idx ? " on" : ""}${i.owned ? " ok" : ""}${lockedGun(i) && !i.owned ? " lk" : ""}`} onClick={() => move(n)}>
                  <i />
                  {SHORT[i.key] ?? i.name.split(" ")[0]}
                </button>
              ))}
            </div>
          </div>
          <div className="st-hint">{hint()}</div>
        </>
      )}

      {toast && (
        <div className="st-toast" style={{ opacity: toastOn ? 1 : 0, background: toast.good ? "rgba(30,90,45,.96)" : "rgba(122,40,30,.96)", border: `1px solid ${toast.good ? "#6fcf6f" : "#e25a48"}` }}>
          {toast.text}
        </div>
      )}
    </div>
  );
}
