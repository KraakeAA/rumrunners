"use client";

import { useCallback, useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { useGame } from "@/components/GameContext";
import { useAppFit } from "@/lib/useAppFit";
import { CashIcon, GoldIcon } from "@/components/CurrencyIcons";
import { commas } from "@/lib/commas";
import {
  useCarFilter,
  CarArt,
  ItemArt,
  LotArt,
  Plate,
  Slide,
  auctioneerSays,
  clockOf,
  digits,
  heatColour,
  heatWord,
  money,
  niceUp,
  secs,
  shortGbp,
  useAuction,
  LOT_MS,
  ONCE_MS,
  TWICE_MS,
  INTRO_MS,
  SLIDE_AT,
  PER_PAGE,
  type CarData,
  type ItemData,
  type LiveData
} from "@/components/AuctionHouse";

// App only. The Auction House: Cars and Items as rows with a picture and a Buy button, and the Live Auction as the full room
// with the controls over the bottom. The queue, the recent lots and selling a lot open in a sheet over the room.
// AuctionHouse.tsx is the website version and owns the shared pieces; the /api routes are unchanged.

type Tab = "cars" | "items" | "live";
const TABS: { key: Tab; label: string }[] = [
  { key: "cars", label: "Cars" },
  { key: "items", label: "Items" },
  { key: "live", label: "Live" }
];

const CSS = `
.au{position:relative;display:flex;flex-direction:column;gap:8px;box-sizing:border-box;overflow:hidden;font-family:Georgia,"Times New Roman",serif;color:#f1e8d3;transition:opacity .15s ease-out;max-width:520px;margin:0 auto}
.au button{font-family:inherit;-webkit-tap-highlight-color:transparent}
.au-hd{position:relative;display:flex;align-items:center;justify-content:center;padding:7px 12px 8px;border:1.5px solid #a08340;border-radius:14px;background:linear-gradient(180deg,#34291a,#14110a);box-shadow:0 0 12px rgba(176,144,74,.25);flex:0 0 auto;min-height:34px;box-sizing:border-box}
.au-hd:after{content:"";position:absolute;left:16px;right:16px;bottom:0;height:1px;background:linear-gradient(90deg,transparent,#d9b95f 20%,#f3e0a0 50%,#d9b95f 80%,transparent)}
.au-hd .t{font-size:16px;letter-spacing:5px;color:#f3e6bd;text-transform:uppercase;text-shadow:0 1px 3px #000}
.au-hd .b{position:absolute;left:12px;top:50%;transform:translateY(-50%);background:none;border:0;padding:4px 2px;font-size:14px;color:#e4c482;cursor:pointer}
.au-pills{display:flex;gap:6px;flex:0 0 auto}
.au-pills button{flex:1;padding:7px 0;border-radius:99px;border:1px solid #3a372f;background:#101310;color:#8f8873;font-size:13px;cursor:pointer}
.au-pills button.on{color:#f3e6bd;border:1.5px solid #b0904a;background:linear-gradient(180deg,#2b2614,#171409);box-shadow:0 0 10px rgba(176,144,74,.2)}
.au-cash{display:flex;justify-content:space-between;align-items:center;font-size:11.5px;color:#9d947c;padding:0 6px;flex:0 0 auto}
.au-cash b{display:inline-flex;gap:5px;align-items:center;color:#f6e3a1;font-weight:400}
.au-find{display:flex;gap:5px;align-items:center;flex:0 0 auto}
.au-find input{flex:1;min-width:0;height:30px;box-sizing:border-box;border-radius:99px;border:1px solid #3a372f;background:#0c130e;color:#f6eedb;padding:0 12px;font:16px Georgia,serif;outline:0}
.au-find input:focus{border-color:#b0904a}
.au-find button{flex:0 0 auto;height:30px;padding:0 9px;border-radius:99px;border:1px solid #3a372f;background:#101310;color:#8f8873;font-size:11.5px;cursor:pointer}
.au-find button.on{color:#f3e6bd;border:1.5px solid #b0904a;background:linear-gradient(180deg,#2b2614,#171409)}
.au-list{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;display:flex;flex-direction:column;gap:8px;padding-bottom:4px}
.au-lot{display:flex;gap:10px;align-items:center;border:1px solid #2c2a1d;border-radius:16px;background:linear-gradient(180deg,#121c16,#0c130e);padding:8px 10px 8px 6px;flex:0 0 auto}
.au-lot.mine{border-color:#a08340;box-shadow:0 0 12px rgba(176,144,74,.2)}
.au-pic{width:112px;height:76px;flex:0 0 auto;display:flex;align-items:center;justify-content:center;border-radius:12px;background:radial-gradient(ellipse at 50% 30%,rgba(255,226,150,.25),#0b100d 75%);position:relative;overflow:hidden}
.au-pic>img,.au-pic>div{max-width:104px}
.au-pic em{position:absolute;left:5px;top:3px;font:700 8px Arial;letter-spacing:1px;color:#e8cf86;font-style:normal}
.au-pic u{position:absolute;right:6px;top:5px;width:8px;height:8px;border-radius:50%}
.au-m{flex:1;min-width:0}
.au-nm{font-size:15px;color:#f6ecd0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.au-s{font-size:10.5px;color:#9d947c;line-height:1.3;margin-top:2px}
.au-by{font-size:9.5px;color:#7d7560;font-style:italic;margin-top:1px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.au-buy{flex:0 0 auto;width:88px;text-align:center}
.au-buy b{display:flex;align-items:center;justify-content:center;gap:4px;font-weight:400;font-size:15px;color:#f6e3a1;margin-bottom:5px;white-space:nowrap}
.au-go{display:block;width:100%;padding:7px 0;border-radius:11px;border:1.5px solid #e4c482;background:linear-gradient(180deg,#d8b45a 0,#b0904a 48%,#8a6e30 52%,#6f5624 100%);color:#1a1405;font:700 11px Georgia,serif;letter-spacing:2px;text-transform:uppercase;box-shadow:0 3px 0 #3d2f10;cursor:pointer}
.au-go:active:not(:disabled){transform:translateY(2px);box-shadow:0 1px 0 #3d2f10}
.au-go:disabled{background:linear-gradient(180deg,#2a281c,#1a1810);border-color:#4d4426;color:#8f8873;box-shadow:none;cursor:default}
.au-go.q{background:#101310;color:#e4c482;border-color:#a08340;box-shadow:none}
.au-pg{display:flex;justify-content:space-between;align-items:center;font-size:11.5px;color:#9d947c;flex:0 0 auto}
.au-pg button{padding:5px 14px;border-radius:99px;border:1px solid #3a372f;background:#101310;color:#bdb394;font-size:11.5px;cursor:pointer}
.au-pg button:disabled{opacity:.4;cursor:default}
.au-note{margin:4px 6px 0;font-size:10.5px;line-height:1.45;color:#7d7560;text-align:center}
.au-empty{padding:16px;text-align:center;font-size:13px;color:#bdb394;border:1.5px solid #3a3320;border-radius:18px;background:#0a0f0c}
.au-room{position:relative;flex:1;min-height:0;display:flex;flex-direction:column;overflow:hidden;border:1.5px solid #a08340;border-radius:20px;background:#0b0805}
.au-room>img.bg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:50% 35%}
.au-say{position:absolute;left:8px;right:8px;top:8px;z-index:2;padding:6px 10px 7px;border-radius:12px;border:1px solid #8a7038;background:rgba(20,15,8,.88);box-shadow:0 2px 8px rgba(0,0,0,.6)}
.au-say small{display:block;font:8px Arial;letter-spacing:1.5px;color:#b0904a;text-transform:uppercase}
.au-say div{font:italic 12px/1.3 Georgia,serif;color:#f1e3b8;margin-top:1px}
.au-stage{position:relative;flex:1;min-height:0}
.au-stage .in{position:absolute;left:12%;right:12%;bottom:4px;height:clamp(90px,60%,190px)}
.au-stage .glow{position:absolute;left:6%;right:6%;bottom:0;height:46%;border-radius:50%;background:radial-gradient(ellipse,rgba(255,226,160,.5),rgba(255,226,160,0) 70%)}
.au-ctl{position:relative;z-index:1;padding:22px 12px 10px;background:linear-gradient(180deg,rgba(8,6,4,0),rgba(8,6,4,.93) 26%)}
.au-lh{display:flex;justify-content:space-between;align-items:baseline;gap:8px}
.au-lh b{min-width:0;font-weight:400;font-size:16px;color:#f7efdb;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.au-lh span{flex:0 0 auto;font:700 9.5px Arial;letter-spacing:1.4px;color:#c9bfa6;text-transform:uppercase}
.au-lh span.hot{color:#ffd48a}
.au-det{margin-top:2px;font-size:10.5px;color:#bdb394;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.au-r2{display:flex;justify-content:space-between;align-items:flex-end;gap:8px;margin-top:4px}
.au-top small{display:block;font:8px Arial;letter-spacing:1.5px;color:#a9a08a;text-transform:uppercase;text-align:right}
.au-top b{display:flex;gap:6px;align-items:center;justify-content:flex-end;font-weight:400;font-size:26px;color:#f6e3a1;text-shadow:0 1px 3px #000;line-height:1.1}
.au-tm{height:5px;border-radius:3px;background:#05080a;border:1px solid #3a3320;overflow:hidden;margin:7px 0}
.au-tm i{display:block;height:100%;transition:width .25s linear}
.au-bid{display:flex;align-items:center;justify-content:center;width:100%;padding:12px;border-radius:15px;border:1.5px solid #e4c482;background:linear-gradient(180deg,#d8b45a 0,#b0904a 48%,#8a6e30 52%,#6f5624 100%);color:#1a1405;font:700 15px Georgia,serif;letter-spacing:2px;text-transform:uppercase;box-shadow:0 4px 0 #3d2f10,inset 0 1px 0 rgba(255,255,255,.45);cursor:pointer}
.au-bid:active:not(:disabled){transform:translateY(3px);box-shadow:0 1px 0 #3d2f10}
.au-bid:disabled{background:linear-gradient(180deg,#2a281c,#1a1810);border-color:#4d4426;color:#8f8873;box-shadow:0 4px 0 #0c0b08;cursor:default}
.au-bid.lead:disabled{color:#7fe08f}
.au-chips{display:flex;gap:6px;margin-top:8px}
.au-chips button{flex:1;padding:5px 0;border-radius:11px;border:1px solid #8a7038;background:rgba(20,15,8,.8);color:#f1e3b8;font-size:12px;line-height:1.15;cursor:pointer}
.au-chips button small{display:block;font:8px Arial;color:#a9a08a;letter-spacing:.5px}
.au-chips button:disabled{border-color:#2f3a33;color:#6b6553;cursor:default}
.au-chips button.on{border-color:#e4c04d;background:rgba(138,112,56,.45)}
.au-own{display:flex;gap:6px;margin-top:6px}
.au-in{flex:1;min-width:0;box-sizing:border-box;padding:8px 12px;border:1.5px solid #3a3320;border-radius:12px;background:#0a0f0c;color:#f6e3a1;font:16px Georgia,serif}
.au-own .au-go{width:90px;flex:0 0 auto}
.au-more{display:block;width:100%;background:none;border:0;margin-top:8px;padding:2px;font-size:11.5px;color:#e4c482;cursor:pointer}
.au-dim{position:absolute;inset:0;z-index:5;background:rgba(0,0,0,.62)}
.au-sheet{position:absolute;left:0;right:0;bottom:0;height:80%;z-index:6;display:flex;flex-direction:column;border-top:1.5px solid #a08340;border-radius:26px 26px 0 0;background:linear-gradient(180deg,#1a261f,#0c120e);padding:10px 14px 12px;box-shadow:0 -10px 30px rgba(0,0,0,.7)}
.au-grab{width:44px;height:4px;border-radius:3px;background:#6b5d3a;margin:0 auto 10px;flex:0 0 auto}
.au-seg{display:flex;gap:5px;margin-bottom:9px;flex:0 0 auto}
.au-seg button{flex:1;padding:6px 0;border-radius:99px;border:1px solid #3a372f;background:#101310;color:#8f8873;font-size:12px;cursor:pointer}
.au-seg button.on{color:#f3e6bd;border:1.5px solid #b0904a;background:linear-gradient(180deg,#2b2614,#171409)}
.au-sbody{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch}
.au-q{display:flex;align-items:center;gap:9px;padding:7px 8px;border:1px solid #2c2a1d;border-radius:14px;background:#0c130e;margin-bottom:6px}
.au-q .au-pic{width:64px;height:44px;border-radius:9px}
.au-q .au-pic>img,.au-q .au-pic>div{max-width:60px}
.au-q .au-nm{font-size:13.5px}
.au-q .au-s{font-size:10px;margin-top:1px}
.au-pin{width:94px;flex:0 0 auto;box-sizing:border-box;border:1.5px solid #3a3320;border-radius:12px;background:#0a0f0c;padding:7px 8px;font:14px Georgia,serif;color:#f6e3a1}
.au-mini{padding:7px 12px;border-radius:99px;border:1.5px solid #b0904a;background:linear-gradient(180deg,#2b2614,#171409);color:#f3e6bd;font-size:11.5px;cursor:pointer;flex:0 0 auto}
.au-mini:disabled{opacity:.4;cursor:default}
.au-lbl{font:9.5px Arial;letter-spacing:2px;color:#a9a08a;text-transform:uppercase;margin:8px 4px 6px}
.au-rec{display:flex;justify-content:space-between;gap:8px;font-size:12px;padding:6px 4px;border-top:1px solid #2a3a30}
.au-rec span:first-child{min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.au-cp{display:inline-flex;gap:4px}
.au-cp button{padding:3px 10px;border-radius:99px;border:1px solid #3d4a41;background:#1a221e;color:#8f8873;font-size:11px;cursor:pointer}
.au-cp button.on{border-color:#e4c04d;background:rgba(138,112,56,.5);color:#f7efdb}
.au-toast{position:absolute;left:50%;top:30%;transform:translate(-50%,-50%);z-index:40;max-width:86%;padding:8px 16px;border-radius:14px;text-align:center;font:13px/1.35 Arial,Helvetica,sans-serif;color:#fff;box-shadow:0 4px 18px rgba(0,0,0,.65);pointer-events:none}
`;

function Toast({ message, good }: { message: string; good: boolean }) {
  const [shown, setShown] = useState<{ t: string; good: boolean } | null>(null);
  useEffect(() => {
    if (!message) return;
    setShown({ t: message, good });
    const id = window.setTimeout(() => setShown(null), 3400);
    return () => window.clearTimeout(id);
  }, [message, good]);
  if (!shown) return null;
    if (!shown) return null;
  return (
    <div className="au-toast" style={{ background: shown.good ? "rgba(30,90,45,.96)" : "rgba(122,40,30,.96)", border: `1px solid ${shown.good ? "#6fcf6f" : "#e25a48"}` }}>
      {shown.t}
    </div>
  );
}

// A price with our own cash or gold icon.
function Price({ n, c, size = 14 }: { n: number; c?: string; size?: number }) {
  return c === "gold" ? (
    <>
      <GoldIcon size={size} />
      {n.toLocaleString("en-GB")}
    </>
  ) : (
    <>
      <CashIcon width={size} />
      {n.toLocaleString("en-GB")}
    </>
  );
}

function Pager({ page, pages, load }: { page: number; pages: number; load: (p: number) => void }) {
  if (pages <= 1) return null;
  return (
    <div className="au-pg">
      <button type="button" disabled={page <= 1} onClick={() => load(page - 1)}>
        ‹ Previous
      </button>
      <span>
        Page {page} of {pages}
      </span>
      <button type="button" disabled={page >= pages} onClick={() => load(page + 1)}>
        Next ›
      </button>
    </div>
  );
}

function Pic({ lot, children, dot }: { lot: number; children: ReactNode; dot?: string }) {
  return (
    <div className="au-pic">
      <em>LOT {lot}</em>
      {dot && <u style={{ background: dot, boxShadow: `0 0 6px ${dot}` }} />}
      {children}
    </div>
  );
}

// ------------------------------------------------------------------ Cars
function CarsApp({ onCash }: { onCash: (m: number) => void }) {
  const filter = useCarFilter();
  const { data, page, busy, message, good, load, act } = useAuction<CarData>("/api/marketplace/cars", onCash, filter.query);
  if (!data) return <div className="au-empty">Loading…</div>;
  return (
    <>
      <div className="au-find">
        <input placeholder="Find a car, plate, city…" aria-label="Find a car" value={filter.text} onChange={(e) => filter.setText(e.target.value)} />
        {(["low", "high", "new"] as const).map((o) => (
          <button key={o} type="button" className={filter.sort === o ? "on" : ""} onClick={() => filter.setSort(o)}>
            {o === "low" ? "Cheap" : o === "high" ? "Dear" : "New"}
          </button>
        ))}
      </div>
      <div className="au-cash">
        <span>{filter.searching ? "Search results" : filter.sort === "low" ? "Cheapest first" : filter.sort === "high" ? "Dearest first" : "Newest first"}</span>
        <span>
          You hold{" "}
          <b>
            <CashIcon width={13} />
            {data.money.toLocaleString("en-GB")}
          </b>
        </span>
      </div>
      <div className="au-list">
        {data.listings.length === 0 && <div className="au-empty">{filter.searching ? "No cars match that." : "No cars are for sale right now."}</div>}
        {data.listings.map((l, k) => (
          <div key={l.id} className={`au-lot${l.mine ? " mine" : ""}`}>
            <Pic lot={(page - 1) * PER_PAGE + k + 1} dot={heatColour(l.zone)}>
              <CarArt carKey={l.key} name={l.name} />
            </Pic>
            <div className="au-m">
              <div className="au-nm">{l.name}</div>
              <div style={{ margin: "3px 0 1px" }}>
                <Plate text={l.plate} />
              </div>
              <div className="au-s">
                {l.year} · {l.speed} mph · Boot {l.boot}
                <br />
                {l.city} · <span style={{ color: l.damage >= 35 ? "#e0584f" : l.damage > 0 ? "#e0a24f" : "#9d947c" }}>{l.damage}% damage</span> · <span style={{ color: heatColour(l.zone) }}>{heatWord(l.zone)}</span>
              </div>
              <div className="au-by">{l.mine ? "by you" : `by ${l.seller}`}</div>
            </div>
            <div className="au-buy">
              <b>
                <Price n={l.price} c={l.currency} />
              </b>
              {l.mine ? (
                <button type="button" className="au-go q" disabled={busy} onClick={() => act({ action: "remove", id: l.id })}>
                  Remove
                </button>
              ) : (
                <button type="button" className="au-go" disabled={busy} onClick={() => act({ action: "buy", id: l.id })}>
                  Buy
                </button>
              )}
            </div>
          </div>
        ))}
        <p className="au-note">
          To sell a car, open the Cars page, choose the car and press List. {data.feePercent}% of every sale is taken as tax. Up to {data.maxListings} cars at once. Listing costs 1% (at least £50). Only green (cool) cars can be listed, and a car you buy arrives amber, so fit a new plate.
        </p>
      </div>
      <Pager page={page} pages={data.pages} load={load} />
      <Toast message={message} good={good} />
    </>
  );
}

// ------------------------------------------------------------------ Items
function ItemsApp({ onCash }: { onCash: (m: number) => void }) {
  const { data, page, busy, message, good, load, act } = useAuction<ItemData>("/api/marketplace/items", onCash);
  if (!data) return <div className="au-empty">Loading…</div>;
  return (
    <>
      <div className="au-cash">
        <span>Cheapest first</span>
        <span>
          You hold{" "}
          <b>
            <CashIcon width={13} />
            {data.money.toLocaleString("en-GB")}
          </b>
        </span>
      </div>
      <div className="au-list">
        {data.listings.length === 0 && <div className="au-empty">No items are for sale right now.</div>}
        {data.listings.map((l, k) => (
          <div key={l.id} className={`au-lot${l.mine ? " mine" : ""}`}>
            <Pic lot={(page - 1) * PER_PAGE + k + 1}>
              <div style={{ width: "100%", height: "70%", display: "flex", alignItems: "center", justifyContent: "center", marginTop: 8 }}>
                <ItemArt size={38} kind={l.kind} name={l.name} />
              </div>
            </Pic>
            <div className="au-m">
              <div className="au-nm">{l.name}</div>
              <div className="au-s">
                {l.line}
                <br />
                <span style={{ color: l.state === "Opened" ? "#e0a24f" : "#6fcf6f" }}>{l.state}</span>
              </div>
              <div className="au-by">{l.mine ? "by you" : `by ${l.seller}`}</div>
            </div>
            <div className="au-buy">
              <b>
                <Price n={l.price} c={l.currency} />
              </b>
              {l.mine ? (
                <button type="button" className="au-go q" disabled={busy} onClick={() => act({ action: "remove", id: l.id })}>
                  Remove
                </button>
              ) : (
                <button type="button" className="au-go" disabled={busy} onClick={() => act({ action: "buy", id: l.id })}>
                  Buy
                </button>
              )}
            </div>
          </div>
        ))}
        <p className="au-note">
          To sell an item, pick it in the Items tab of your Character panel, set a price and press Market (or Auction). {data.feePercent}% of every sale is taken as tax. Up to {data.maxListings} items at once. Listing costs 1% (at least £50). A closed statement hides who did it until the buyer opens it.
        </p>
      </div>
      <Pager page={page} pages={data.pages} load={load} />
      <Toast message={message} good={good} />
    </>
  );
}

// ------------------------------------------------------------------ Live
function LiveApp({ onCash }: { onCash: (m: number) => void }) {
  const [data, setData] = useState<LiveData | null>(null);
  const [skew, setSkew] = useState(0);
  const [clock, setClock] = useState(() => Date.now());
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [good, setGood] = useState(false);
  const [custom, setCustom] = useState("");
  const [showCustom, setShowCustom] = useState(false);
  const [sheet, setSheet] = useState<"" | "next" | "recent" | "sell">("");
  const [prices, setPrices] = useState<Record<string, string>>({});
  const [lotCur, setLotCur] = useState<"cash" | "gold">("cash");
  const [noRoom, setNoRoom] = useState(false);

  const load = useCallback(async () => {
    if (typeof document !== "undefined" && document.hidden) return;
    try {
      const r = await fetch("/api/auction", { cache: "no-store" });
      if (!r.ok) return;
      const d: LiveData = await r.json();
      setData(d);
      setSkew(d.now - Date.now());
      onCash(d.money);
    } catch {
      /* keep what is on screen */
    }
  }, [onCash]);

  useEffect(() => {
    load();
    const i = setInterval(load, 2000);
    return () => clearInterval(i);
  }, [load]);

  useEffect(() => {
    const i = setInterval(() => setClock(Date.now()), 250);
    return () => clearInterval(i);
  }, []);

  async function act(payload: Record<string, unknown>) {
    if (busy) return false;
    setBusy(true);
    let ok = false;
    try {
      const r = await fetch("/api/auction", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const j = await r.json().catch(() => ({}));
      ok = r.ok;
      setGood(r.ok);
      setMessage(r.ok ? String(j.message ?? "Done.") : String(j.error ?? "That did not work."));
      if (r.ok && typeof j.money === "number") onCash(j.money);
      await load();
    } catch {
      setGood(false);
      setMessage("Could not reach the server.");
    } finally {
      setBusy(false);
    }
    return ok;
  }

  if (!data) return <div className="au-empty">Loading…</div>;

  const t = clock + skew;
  const cur = data.current;
  const start = cur?.startsAt ?? 0;
  const end = cur?.endsAt ?? 0;
  const introducing = !!cur && t < start;
  const open = !!cur && t >= start && t < end;
  const left = end - t;
  const phase = !cur ? "" : introducing ? "Next lot" : !open ? "Hammer down" : left <= TWICE_MS ? "Going twice" : left <= ONCE_MS ? "Going once" : "Bidding open";
  const enter = !!cur && t >= start - INTRO_MS + SLIDE_AT;
  const hot = open && left <= ONCE_MS;
  const bar = open ? Math.max(0, Math.min(1, left / LOT_MS)) : 0;
  const barColour = left <= TWICE_MS ? "#e0584f" : left <= ONCE_MS ? "#e0a24f" : "#6fcf6f";
  const bidNow = (amount: number) => act({ action: "bid", id: cur?.id, amount });
  const canBid = !busy && open && !!cur && !cur.iAmTop;
  const basePrice = cur ? (cur.bids === 0 ? cur.startPrice : cur.bid) : 0;
  const quick = cur ? [10, 25, 50].map((p) => ({ label: `+${p}%`, amount: Math.max(cur.minBid, niceUp(basePrice * (1 + p / 100))) })) : [];

  const details = !cur ? null : cur.kind === "car" ? (
    <>
      {cur.year} · {cur.speed} mph · Boot {cur.boot} · {cur.city} · <span style={{ color: (cur.damage ?? 0) >= 35 ? "#e0584f" : (cur.damage ?? 0) > 0 ? "#e0a24f" : "#bdb394" }}>{cur.damage}% damage</span> · <span style={{ color: heatColour(cur.zone ?? "green") }}>{heatWord(cur.zone ?? "green")}</span>
    </>
  ) : (
    <>
      {cur.line} · <span style={{ color: cur.type === "casino" || cur.type === "factory" ? "#e4c04d" : cur.state === "Opened" ? "#e0a24f" : "#6fcf6f" }}>{cur.state}</span>
    </>
  );

  const seg = (k: "next" | "recent" | "sell", label: string) => (
    <button type="button" className={sheet === k ? "on" : ""} onClick={() => setSheet(k)}>
      {label}
    </button>
  );
  const thumb: CSSProperties = { width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center" };

  return (
    <div className="au-room">
      {noRoom ? (
        <div style={{ position: "absolute", inset: 0, background: "radial-gradient(ellipse at 50% 50%, rgba(255,226,160,0.35), rgba(0,0,0,0) 50%), linear-gradient(180deg,#2b2016,#120c07)" }} />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="bg" src="/images/auction/room.webp" alt="" onError={() => setNoRoom(true)} />
      )}

      <div className="au-say">
        <small>Mr Pennington, auctioneer</small>
        <div>“{auctioneerSays(data, t)}”</div>
      </div>

      <div className="au-stage">
        <div className="in">
          <div className="glow" />
          {cur && (
            <Slide key={cur.id} enter={enter}>
              <LotArt lot={cur} size={104} />
            </Slide>
          )}
        </div>
      </div>

      <div className="au-ctl">
        {cur ? (
          <>
            <div className="au-lh">
              <b>
                {cur.number ? `Lot ${cur.number} · ` : ""}
                {cur.name}
                {cur.mine ? " · yours" : ""}
              </b>
              <span className={hot ? "hot" : ""}>{introducing ? `Opens in ${secs(start - t)}s` : open ? `${phase} · ${clockOf(left)}` : "Hammer down"}</span>
            </div>
            <div className="au-det">{details}</div>
            <div className="au-r2">
              <div style={{ minWidth: 0 }}>
                {cur.kind === "car" && <Plate text={cur.plate ?? ""} />}
                <div className="au-by">Consigned by {cur.seller}</div>
              </div>
              <div className="au-top">
                <small>
                  {cur.bids === 0 ? "Opening bid" : cur.iAmTop ? "Top bid · you" : `Top bid · ${cur.bidder}`}
                  {cur.bids > 0 ? ` · ${cur.bids}` : ""}
                </small>
                <b>
                  <Price n={cur.bids === 0 ? cur.startPrice : cur.bid} c={cur.currency} size={22} />
                </b>
              </div>
            </div>
            <div className="au-tm">
              <i style={{ width: `${bar * 100}%`, background: barColour }} />
            </div>
            {cur.mine ? (
              <div style={{ textAlign: "center", fontSize: 12, color: "#bdb394", padding: "6px 0" }}>Your lot is on the block. Sit tight.</div>
            ) : (
              <>
                <button type="button" className={`au-bid${cur.iAmTop ? " lead" : ""}`} disabled={!canBid} onClick={() => bidNow(cur.minBid)}>
                  {cur.iAmTop ? "You are leading" : !open ? "Bidding opens soon" : `Bid ${money(cur.minBid, cur.currency)}`}
                </button>
                <div className="au-chips">
                  {quick.map((q) => (
                    <button key={q.label} type="button" disabled={!canBid} onClick={() => bidNow(q.amount)}>
                      <small>{q.label}</small>
                      {shortGbp(q.amount, cur.currency)}
                    </button>
                  ))}
                  <button type="button" className={showCustom ? "on" : ""} onClick={() => setShowCustom(!showCustom)}>
                    <small>{showCustom ? "CLOSE" : "YOUR"}</small>
                    Own bid
                  </button>
                </div>
                {showCustom && (
                  <div className="au-own">
                    <input className="au-in" inputMode="numeric" placeholder="Enter your bid" aria-label="Your own bid" value={commas(custom)} onChange={(e) => setCustom(digits(e.target.value))} />
                    <button
                      type="button"
                      className="au-go"
                      disabled={!canBid || !custom}
                      onClick={async () => {
                        const ok = await bidNow(Number(custom));
                        if (ok) setCustom("");
                      }}
                    >
                      Raise
                    </button>
                  </div>
                )}
              </>
            )}
          </>
        ) : (
          <div style={{ textAlign: "center", fontSize: 13, color: "#bdb394", padding: "8px 0" }}>Nothing is on the block.</div>
        )}
        <button type="button" className="au-more" onClick={() => setSheet("next")}>
          Queue{data.queueTotal > 0 ? ` (${data.queueTotal})` : ""} · Recent · Sell a lot ⌃
        </button>
      </div>

      {sheet && (
        <>
          <div className="au-dim" onClick={() => setSheet("")} />
                    <div className="au-sheet" role="dialog">
            <div className="au-grab" />
            <div className="au-seg">
              {seg("next", `Up next${data.queueTotal > 0 ? ` · ${data.queueTotal}` : ""}`)}
              {seg("recent", "Recent")}
              {seg("sell", "Sell a lot")}
            </div>
            <div className="au-sbody">
              {sheet === "next" &&
                (data.queue.length === 0 ? (
                  <div className="au-empty">Nothing is waiting.</div>
                ) : (
                  data.queue.map((q) => (
                    <div key={q.id} className="au-q">
                      <div className="au-pic">
                        <div style={thumb}>
                          <LotArt lot={q} size={26} />
                        </div>
                      </div>
                      <div className="au-m">
                        <div className="au-nm">{q.name}</div>
                        <div className="au-s">
                          Opens {money(q.startPrice, q.currency)} · {q.seller}
                        </div>
                      </div>
                      {q.mine && (
                        <button type="button" className="au-mini" disabled={busy} onClick={() => act({ action: "remove", id: q.id })}>
                          Remove
                        </button>
                      )}
                    </div>
                  ))
                ))}

              {sheet === "recent" &&
                (data.recent.length === 0 ? (
                  <div className="au-empty">No lots sold yet.</div>
                ) : (
                  data.recent.map((r, k) => (
                    <div key={r.id} className="au-rec" style={k === 0 ? { borderTop: 0 } : undefined}>
                      <span>{r.name}</span>
                      <span style={{ color: r.winner ? "#e4c04d" : "#7d7663", flexShrink: 0 }}>{r.winner ? `${money(r.price, r.currency)} · ${r.winner}` : "Passed"}</span>
                    </div>
                  ))
                ))}

              {sheet === "sell" && (
                <>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, fontSize: 11, color: "#9d947c", marginBottom: 8 }}>
                    <span>Opening price. Bidding starts there. 1% fee, at least £50, paid now.</span>
                    <span className="au-cp">
                      <button type="button" className={lotCur === "cash" ? "on" : ""} onClick={() => setLotCur("cash")}>
                        £ Cash
                      </button>
                      <button type="button" className={lotCur === "gold" ? "on" : ""} onClick={() => setLotCur("gold")}>
                        Gold
                      </button>
                    </span>
                  </div>
                  {data.sellableCars.length === 0 && <div className="au-note" style={{ textAlign: "left", margin: "0 0 8px" }}>You have no cars to sell. Cars in your garage, equipped, starred, too hot (amber or red) or carrying booze can&apos;t be sold. Found items go up from the Items tab of your Character panel (press Auction).</div>}
                  {data.sellableCars.map((c) => {
                    const id = `car:${c.id}`;
                    return (
                      <div key={id} className="au-q">
                        <div className="au-pic">
                          <CarArt carKey={c.key} name={c.name} />
                        </div>
                        <div className="au-m">
                          <div className="au-nm">{c.name}</div>
                          <div className="au-s">
                            {c.plate} · {c.city} · {c.damage}%
                          </div>
                        </div>
                        <input className="au-pin" inputMode="numeric" placeholder={lotCur === "gold" ? "Gold" : "Opening £"} aria-label={`Opening price for ${c.name}`} value={commas(prices[id] ?? "")} onChange={(e) => setPrices((p) => ({ ...p, [id]: digits(e.target.value) }))} />
                        <button
                          type="button"
                          className="au-mini"
                          disabled={busy || !prices[id]}
                          onClick={async () => {
                            const ok = await act({ action: "list", kind: "car", carId: c.id, price: Number(prices[id]), currency: lotCur });
                            if (ok) setPrices((p) => ({ ...p, [id]: "" }));
                          }}
                        >
                          Put up
                        </button>
                      </div>
                    );
                  })}

                  {(data.sellableProperties ?? []).length > 0 && (
                    <>
                      <div className="au-lbl">Properties</div>
                      <div className="au-note" style={{ textAlign: "left", margin: "0 0 8px" }}>
                        Casinos and bullet factories sell here only. A property is shut while it is held. When it sells, the chips or bullets inside come back to you, and the buyer gets it empty. If it doesn&apos;t sell it reopens as it was.
                      </div>
                      {(data.sellableProperties ?? []).map((p) => {
                        const id = `prop:${p.kind}:${p.id}`;
                        return (
                          <div key={id} className="au-q">
                            <div className="au-pic">
                              <div style={thumb}>
                                <ItemArt size={22} kind={p.kind} name={p.name} />
                              </div>
                            </div>
                            <div className="au-m">
                              <div className="au-nm">{p.name}</div>
                              <div className="au-s">
                                {p.line} · {p.state}
                              </div>
                            </div>
                            <input className="au-pin" inputMode="numeric" placeholder={lotCur === "gold" ? "Gold" : "Opening £"} aria-label={`Opening price for ${p.name} in ${p.line}`} value={commas(prices[id] ?? "")} onChange={(e) => setPrices((q) => ({ ...q, [id]: digits(e.target.value) }))} />
                            <button
                              type="button"
                              className="au-mini"
                              disabled={busy || !prices[id]}
                              onClick={async () => {
                                const ok = await act({ action: "list", kind: "item", itemKind: p.kind, itemId: p.id, price: Number(prices[id]), currency: lotCur });
                                if (ok) setPrices((q) => ({ ...q, [id]: "" }));
                              }}
                            >
                              Put up
                            </button>
                          </div>
                        );
                      })}
                    </>
                  )}

                  <p className="au-note">
                    Lots go up one at a time, in the order they are queued. Each bid has to beat the last by 5%, and a bid in the last 20 seconds adds time. Your cash is held while you lead and comes straight back if you are outbid. {data.feePercent}% of every sale is taken as tax. A lot already on the block can&apos;t be taken back. Up to {data.maxLots} lots at once.
                  </p>
                </>
              )}
            </div>
          </div>
        </>
      )}
      <Toast message={message} good={good} />
    </div>
  );
}

// ------------------------------------------------------------------ the page
export default function AuctionApp({ onCash }: { onCash: (money: number) => void }) {
  const { go } = useGame();
  const { ref, h } = useAppFit();
  const [tab, setTab] = useState<Tab>("cars");

  // The gavel icon and the new-lot banner ask for the Live tab, whether this page is already open or not.
  useEffect(() => {
    const jump = () => {
      try {
        if (sessionStorage.getItem("rr-auction-live") !== "1") return;
        sessionStorage.removeItem("rr-auction-live");
      } catch {
        return;
      }
      setTab("live");
    };
    jump();
    window.addEventListener("rr-auction-live", jump);
    return () => window.removeEventListener("rr-auction-live", jump);
  }, []);

  return (
    <div ref={ref} className="au" style={{ height: h ?? undefined, opacity: h ? 1 : 0 }}>
      <style>{CSS}</style>
      <div className="au-hd">
        <button type="button" className="b" onClick={() => go("Home")}>
          ‹ Home
        </button>
        <span className="t">Auction House</span>
      </div>
      <div className="au-pills">
        {TABS.map((x) => (
          <button key={x.key} type="button" className={tab === x.key ? "on" : ""} onClick={() => setTab(x.key)}>
            {x.label}
          </button>
        ))}
      </div>
      {tab === "cars" && <CarsApp onCash={onCash} />}
      {tab === "items" && <ItemsApp onCash={onCash} />}
      {tab === "live" && <LiveApp onCash={onCash} />}
    </div>
  );
}
