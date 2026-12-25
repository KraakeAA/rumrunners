"use client";

import { useState } from "react";
import OrnamentArt from "@/christmas/OrnamentArt";
import { GIFT_MAX, GIFT_SUPPLIES, MAX_ITEMS, giftImage, giftLabel, type GiftInput, type GiftKind, type GiftView } from "@/lib/forumgift";

// The drop an admin puts on a topic or reply (DropComposer) and the card a player claims it from (DropCard).
// Used by the app forums. The website boards still use the older single-item card, which also works with these drops.

const CSS = `
.dr-card{border:1.5px solid #a08340;border-radius:16px;background:radial-gradient(ellipse at 100% 0,rgba(176,144,74,.22),transparent 60%),#0c130f;padding:12px;margin:8px 0 2px;font-family:Georgia,"Times New Roman",serif;text-align:left}
.dr-hd{display:flex;justify-content:space-between;align-items:center;margin-bottom:10px}
.dr-bd{font:700 9.5px Arial;letter-spacing:1.4px;color:#d9b95f;border:1px solid #8a7038;border-radius:99px;padding:3px 9px}
.dr-cl{font:11px Arial;color:#9a9580}
.dr-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.dr-it{display:flex;align-items:center;gap:9px;border:1px solid rgba(176,144,74,.3);border-radius:12px;background:rgba(0,0,0,.28);padding:8px;min-width:0}
.dr-it.wide{grid-column:1/-1}
.dr-im{width:34px;height:34px;flex:0 0 34px;display:grid;place-items:center;border-radius:8px;background:rgba(176,144,74,.12);overflow:hidden;font-size:18px}
.dr-im img{width:100%;height:100%;object-fit:contain;display:block}
.dr-it div.t{min-width:0}
.dr-it b{display:block;font-size:13px;line-height:1.2;color:#e9d49a;font-weight:600;white-space:normal;overflow-wrap:anywhere}
.dr-it small{display:block;font:10.5px Arial;color:#80866f;margin-top:1px}
.dr-btn{display:block;width:100%;margin-top:11px;padding:13px;border-radius:12px;border:0;background:linear-gradient(180deg,#cfae5c,#a98a3e);color:#1a1405;font:700 12px Arial;letter-spacing:1.8px;text-align:center;text-transform:uppercase;cursor:pointer;box-sizing:border-box}
.dr-btn:disabled{opacity:.5}
.dr-btn.done{background:rgba(111,207,138,.12);border:1px solid #3f7a55;color:#6fcf8a;cursor:default}
.dr-note{font:10.5px Arial;color:#80866f;text-align:center;margin-top:8px}
.dr-comp{border:1px solid #6b5d3a;border-radius:14px;background:#0e1713;padding:10px 12px;font-family:Georgia,"Times New Roman",serif;color:#d9c07a;flex:0 0 auto}
.dr-tog{display:flex;justify-content:space-between;align-items:center;font:13px Arial;color:#d9c07a;cursor:pointer;background:none;border:0;width:100%;padding:0;text-align:left}
.dr-sw{width:38px;height:22px;border-radius:99px;background:#3a3f38;position:relative;flex:0 0 auto}
.dr-sw:after{content:"";position:absolute;left:3px;top:3px;width:16px;height:16px;border-radius:50%;background:#fff;transition:left .15s}
.dr-sw.on{background:#a98a3e}.dr-sw.on:after{left:19px}
.dr-lab{font:10px Arial;letter-spacing:1.8px;color:#8a8f80;text-transform:uppercase;margin:12px 2px 6px}
.dr-row{display:flex;align-items:center;gap:9px;border:1px solid rgba(176,144,74,.3);border-radius:12px;background:rgba(0,0,0,.28);padding:7px 10px;margin-bottom:6px}
.dr-row .dr-im{width:30px;height:30px;flex:0 0 30px}
.dr-row .t{flex:1;font-size:13px;line-height:1.2;color:#e9d49a;min-width:0;white-space:normal;overflow-wrap:anywhere}
.dr-row button{background:none;border:0;color:#c06a60;font-size:15px;padding:4px 6px;cursor:pointer}
.dr-add{display:block;width:100%;border:1px dashed rgba(176,144,74,.6);border-radius:12px;background:none;padding:11px;text-align:center;font:13px Arial;color:#d9c07a;cursor:pointer;box-sizing:border-box}
.dr-pan{border:1px solid rgba(176,144,74,.4);border-radius:12px;background:#101a15;padding:10px;margin-top:6px}
.dr-seg{display:flex;border:1px solid rgba(176,144,74,.4);border-radius:12px;overflow:hidden;margin-bottom:8px}
.dr-seg button{flex:1;padding:9px 0;font:12px Arial;color:#8f8873;background:none;border:0;cursor:pointer}
.dr-seg .on{background:rgba(176,144,74,.2);color:#f3e6bd}
.dr-in{width:100%;box-sizing:border-box;border:1px solid rgba(255,255,255,.14);border-radius:12px;background:rgba(0,0,0,.35);padding:11px 13px;font:16px Arial;color:#f1e8d3;margin-bottom:8px}
.dr-pv{font:12px Arial;color:#9a9580;margin:-2px 2px 8px}
.dr-two{display:flex;gap:8px}.dr-two button{flex:1;padding:11px;border-radius:12px;font:700 11.5px Arial;letter-spacing:1.4px;text-transform:uppercase;cursor:pointer}
.dr-two .a{border:0;background:linear-gradient(180deg,#cfae5c,#a98a3e);color:#1a1405}.dr-two .a:disabled{opacity:.45}
.dr-two .c{border:1px solid rgba(176,144,74,.5);background:none;color:#d9c07a}
`;

function Tile({ kind, keyName }: { kind: string; keyName: string | null }) {
  const [bad, setBad] = useState(false);
  if (kind === "ornament") return <span className="dr-im"><OrnamentArt kind="red" size={22} /></span>;
  const src = giftImage(kind, keyName);
  return <span className="dr-im">{src && !bad ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={src} alt="" onError={() => setBad(true)} /> : "🎁"}</span>;
}

const KIND_NOTE: Record<string, string> = { cash: "Cash", bullets: "Bullets", gold: "Gold", supply: "Item", ornament: "Christmas" };

// What a player sees: everything in the drop, and one button to claim it all.
export function DropCard({ gift, busy, onClaim, title = "DROP" }: { gift: GiftView; busy: boolean; onClaim: () => void; title?: string }) {
  const items = gift.items?.length ? gift.items : [{ kind: gift.kind, key: gift.key, amount: gift.amount, label: gift.label, image: gift.image }];
  return (
    <div className="dr-card">
      <style>{CSS}</style>
      <div className="dr-hd">
        <span className="dr-bd">🎁 {title}</span>
        <span className="dr-cl">{gift.claimed.toLocaleString("en-GB")} claimed</span>
      </div>
      <div className="dr-grid">
        {items.map((i, n) => (
          <div key={n} className={`dr-it${i.kind === "cash" || (items.length % 2 === 1 && n === items.length - 1) ? " wide" : ""}`}>
            <Tile kind={i.kind} keyName={i.key} />
            <div className="t">
              <b>{i.label}</b>
              <small>{KIND_NOTE[i.kind] ?? "Item"}</small>
            </div>
          </div>
        ))}
      </div>
      {gift.mine ? (
        <div className="dr-btn done">✓ You claimed this</div>
      ) : (
        <button type="button" className="dr-btn" disabled={busy} onClick={onClaim}>
          {items.length > 1 ? `Claim all ${items.length} items` : "Claim now"}
        </button>
      )}
      <div className="dr-note">One claim each · Thug rank or above</div>
    </div>
  );
}

// What an admin builds: switch it on, add as many different items as they like, send it with the post.
export function DropComposer({
  on,
  setOn,
  items,
  setItems
}: {
  on: boolean;
  setOn: (v: boolean) => void;
  items: GiftInput[];
  setItems: (v: GiftInput[]) => void;
}) {
  const [adding, setAdding] = useState(false);
  const [kind, setKind] = useState<GiftKind>("cash");
  const [key, setKey] = useState<string>(GIFT_SUPPLIES.find((s) => s.key === "lootbox")?.key ?? GIFT_SUPPLIES[0]?.key ?? "");
  const [amount, setAmount] = useState("");

  const n = Math.floor(Number(amount));
  const max = GIFT_MAX[kind];
  const ok = Number.isFinite(n) && n >= 1 && n <= max && items.length < MAX_ITEMS;
  const preview = ok ? giftLabel(kind, kind === "supply" ? key : null, n) : amount ? `Between 1 and ${max.toLocaleString("en-GB")}` : "";

  function add() {
    if (!ok) return;
    const k = kind === "supply" ? key : null;
    const hit = items.find((i) => i.kind === kind && (i.key ?? null) === k);
    if (hit) setItems(items.map((i) => (i === hit ? { ...i, amount: Math.min(max, i.amount + n) } : i)));
    else setItems([...items, { kind, key: k, amount: n }]);
    setAmount("");
    setAdding(false);
  }

  function toggle() {
    const v = !on;
    setOn(v);
    if (v && items.length === 0) setAdding(true);
  }

  return (
    <div className="dr-comp">
      <style>{CSS}</style>
      <button type="button" className="dr-tog" onClick={toggle}>
        <span>🎁 Attach a drop for players to claim</span>
        <span className={`dr-sw${on ? " on" : ""}`} />
      </button>
      {on && (
        <>
          {items.length > 0 && <div className="dr-lab">Drop contents</div>}
          {items.map((i, idx) => (
            <div key={idx} className="dr-row">
              <Tile kind={i.kind} keyName={i.key ?? null} />
              <span className="t">{giftLabel(i.kind, i.key ?? null, i.amount)}</span>
              <button type="button" aria-label="Remove this item" onClick={() => setItems(items.filter((_, x) => x !== idx))}>
                ✕
              </button>
            </div>
          ))}
          {adding ? (
            <div className="dr-pan">
              <div className="dr-seg">
                {(
                  [
                    ["cash", "Cash"],
                    ["bullets", "Bullets"],
                    ["gold", "Gold"],
                    ["supply", "Item"],
                    ["ornament", "Ornament"]
                  ] as [GiftKind, string][]
                ).map(([k, label]) => (
                  <button key={k} type="button" className={kind === k ? "on" : ""} onClick={() => setKind(k)}>
                    {label}
                  </button>
                ))}
              </div>
              {kind === "supply" && (
                <select className="dr-in" value={key} onChange={(e) => setKey(e.target.value)}>
                  {GIFT_SUPPLIES.map((s) => (
                    <option key={s.key} value={s.key}>
                      {s.name}
                    </option>
                  ))}
                </select>
              )}
              <input className="dr-in" inputMode="numeric" placeholder={kind === "supply" || kind === "ornament" ? "How many" : "Amount"} value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^0-9]/g, "").slice(0, 13))} />
              {preview ? <div className="dr-pv">{preview}</div> : null}
              {kind === "gold" ? <div className="dr-pv">Only the head administrator can give gold.</div> : null}
              <div className="dr-two">
                <button type="button" className="c" onClick={() => setAdding(false)}>
                  Cancel
                </button>
                <button type="button" className="a" disabled={!ok} onClick={add}>
                  Add to drop
                </button>
              </div>
            </div>
          ) : items.length < MAX_ITEMS ? (
            <button type="button" className="dr-add" onClick={() => setAdding(true)}>
              + Add {items.length ? "another " : "an "}item
            </button>
          ) : null}
        </>
      )}
    </div>
  );
}
