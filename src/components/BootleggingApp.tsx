"use client";

import { useEffect, useRef, useState } from "react";

// App only. Everything here just draws: Bootlegging.tsx works out the numbers and does the buying and selling.

export type AppBooze = {
  key: string;
  name: string;
  sold: boolean;
  price: number;
  stock: number;
  next: string;
  held: number;
  sellable: number;
  spiking: boolean;
  spikeMins: number;
};

const gbp = (n: number) => `£${n.toLocaleString("en-GB")}`;
const PIC_TYPES = ["webp", "jpg", "png"];

function Pic({ k, size }: { k: string; size: number }) {
  const [n, setN] = useState(0);
  const files = PIC_TYPES.map((e) => `${k}.${e}`);
  return (
    <div style={{ position: "absolute", inset: 0, width: size, height: size, overflow: "hidden", borderRadius: "inherit" }}>
      {n < files.length && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={`/images/${files[n]}`}
          alt=""
          onError={() => setN((x) => x + 1)}
          style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }}
        />
      )}
    </div>
  );
}

// The bottle picture on its gold-lit stand. The little gold badge shows how many crates you carry.
function Bottle({ k, size, radius, badge, dim }: { k: string; size: number; radius: number; badge?: number; dim?: boolean }) {
  return (
    <div
      style={{
        position: "relative",
        width: size,
        height: size,
        flex: `0 0 ${size}px`,
        borderRadius: radius,
        background: "radial-gradient(circle at 50% 40%, #5a4a22, #1a1710 75%)",
        border: "1px solid #8f6f2f",
        boxSizing: "border-box",
        filter: dim ? "grayscale(1)" : "none"
      }}
    >
      <Pic k={k} size={size - 2} />
      {badge && badge > 0 ? (
        <span style={{ position: "absolute", left: -5, bottom: -5, minWidth: 22, height: 20, padding: "0 5px", boxSizing: "border-box", borderRadius: 10, background: "#d6b46a", color: "#1a1208", fontSize: 11, fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center", border: "2px solid #121a16" }}>
          {badge}
        </span>
      ) : null}
    </div>
  );
}

const CSS = `
.bta-in { width: 100%; box-sizing: border-box; height: 26px; padding: 0 3px; border: 1px solid #4a5a4f; border-radius: 7px; background: #0a0f0c; color: #f7efdb; font-size: 16px; text-align: center; min-width: 0; -webkit-appearance: none; }
.bta-in::placeholder { font-size: 10px; letter-spacing: 0.1em; text-transform: uppercase; color: #7d8a7f; opacity: 1; }
.bta-in:focus { outline: none; border-color: #b0904a; }
.bta-btn { flex: 0 0 40px; height: 26px; padding: 0; border-radius: 7px; color: #f7efdb; font-size: 12px; font-family: inherit; cursor: pointer; -webkit-appearance: none; }
.bta-btn:disabled { opacity: 0.55; cursor: default; }
.bta-card { cursor: pointer; -webkit-tap-highlight-color: transparent; transition: transform 0.1s; text-align: left; font-family: inherit; color: inherit; }
.bta-card:active { transform: scale(0.97); }
@keyframes bta-spike { 0%, 100% { box-shadow: 0 0 2px rgba(240, 200, 100, 0.35); } 50% { box-shadow: 0 0 12px rgba(240, 200, 100, 0.95); } }
.bta-spike { animation: bta-spike 1.6s ease-in-out infinite; }
@keyframes bta-up { from { transform: translateY(100%); } to { transform: none; } }
.bta-sheet { animation: bta-up 0.22s ease-out; }
.bta-sheet input.bta-num { width: 100%; box-sizing: border-box; height: 42px; border-radius: 12px; background: #0a0f0c; border: 1px solid #4a5a4f; color: #f7efdb; font-size: 20px; text-align: center; -webkit-appearance: none; min-width: 0; }
.bta-sheet input.bta-num:focus { outline: none; border-color: #b0904a; }
`;

export default function BootleggingApp({
  city,
  carName,
  used,
  capacity,
  money,
  shelfMax,
  jailed,
  busy,
  haggle,
  way,
  onWay,
  onHaggle,
  rows,
  qty,
  onQty,
  onTrade,
  sellAll,
  onSellAll,
  dropArm,
  onDropArm,
  onDrop
}: {
  city: string;
  carName: string | null;
  used: number;
  capacity: number;
  money: number;
  shelfMax: number;
  jailed: boolean;
  busy: boolean;
  haggle: boolean;
  way: "up" | "down";
  onWay: (w: "up" | "down") => void;
  onHaggle: () => void;
  rows: AppBooze[];
  qty: Record<string, string>;
  onQty: (key: string, v: string) => void;
  onTrade: (action: "buy" | "sell", key: string, count: number) => void;
  sellAll: { crates: number; total: number } | null;
  onSellAll: () => void;
  dropArm: string;
  onDropArm: (key: string) => void;
  onDrop: (key: string) => void;
}) {
  const [dumpOpen, setDumpOpen] = useState(false);
  const [openKey, setOpenKey] = useState("");
  const [count, setCount] = useState(1);
  const fill = capacity > 0 ? Math.min(100, (used / capacity) * 100) : 0;
  const carrying = rows.filter((r) => r.held > 0);
  const card = { background: "#16201b", border: "1px solid #3d4a41", borderRadius: 14, padding: 8, minWidth: 0 } as const;
  const top = Math.max(1, shelfMax, ...rows.map((r) => r.stock));
  const sel = rows.find((r) => r.key === openKey) ?? null;

  // The page itself never scrolls here: this screen fills the space between the top of the page and the bottom bar.
  const rootRef = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState(0);
  useEffect(() => {
    const fitNow = () => {
      const root = rootRef.current;
      if (!root) return;
      const bar = document.querySelector(".rr-app-bar, .bb-wrap") as HTMLElement | null;
      const barTop = bar ? bar.getBoundingClientRect().top : window.innerHeight;
      const next = Math.max(420, Math.floor(barTop - 6 - root.getBoundingClientRect().top - window.scrollY));
      setFit((cur) => (Math.abs(cur - next) > 1 ? next : cur));
    };
    const pageHome = () => {
      if (window.scrollY !== 0) window.scrollTo(0, 0);
    };
    const html = document.documentElement;
    const oldHtml = html.style.overflow;
    const oldBody = document.body.style.overflow;
    html.style.overflow = "hidden";
    document.body.style.overflow = "hidden";
    pageHome();
    fitNow();
    const t = window.setTimeout(fitNow, 250);
    window.addEventListener("resize", fitNow);
    window.addEventListener("scroll", pageHome, { passive: true });
    window.addEventListener("pageshow", fitNow);
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(fitNow) : null;
    if (ro) ro.observe(document.body);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("resize", fitNow);
      window.removeEventListener("scroll", pageHome);
      window.removeEventListener("pageshow", fitNow);
      ro?.disconnect();
      html.style.overflow = oldHtml;
      document.body.style.overflow = oldBody;
    };
  }, []);

  // What a trade of the chosen size can really be, so the buttons only ever promise what will happen.
  const maxBuy = sel && carName && sel.price > 0 ? Math.max(0, Math.min(sel.stock, capacity - used, Math.floor(money / sel.price))) : 0;
  const maxSell = sel ? sel.sellable : 0;
  const buyN = Math.min(count, maxBuy);
  const sellN = Math.min(count, maxSell);
  const buyWhy = !sel ? "" : !carName ? "No car" : sel.stock < 1 ? "Sold out" : capacity - used < 1 ? "Boot full" : money < sel.price ? "No cash" : "";
  const setN = (v: number) => setCount(Math.max(1, Math.min(9999, Math.floor(v) || 1)));

  return (
    <div ref={rootRef} style={{ color: "#f1e8d3", display: "flex", flexDirection: "column", height: fit > 0 ? fit : undefined, overflow: "hidden", overscrollBehavior: "none" }}>
      <style>{CSS}</style>

      <div style={{ textAlign: "center", margin: "4px 0 6px" }}>
        <div style={{ fontFamily: "Georgia, 'Times New Roman', serif", fontSize: 17, lineHeight: 1.05, letterSpacing: 5, textIndent: 5, color: "#f0dca0", fontWeight: 700 }}>BOOTLEGGING</div>
        <div style={{ marginTop: 4, fontFamily: "system-ui, sans-serif", fontSize: 9.5, letterSpacing: 2.3, color: "#b9ad85", textTransform: "uppercase" }}>{city}</div>
      </div>

      <div style={{ ...card, padding: "8px 10px", marginBottom: 7 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12 }}>
          <span style={{ color: carName ? "#d4cab2" : "#e0a24f", whiteSpace: "nowrap", maxWidth: 130, overflow: "hidden", textOverflow: "ellipsis" }}>{carName ?? "No car equipped"}</span>
          <div style={{ flex: 1, height: 8, background: "#0a0f0c", borderRadius: 4, overflow: "hidden" }}>
            <div style={{ width: `${fill}%`, height: "100%", background: "linear-gradient(90deg, #8a7038, #e4c482)" }} />
          </div>
          <span style={{ color: "#f0dca0", whiteSpace: "nowrap" }}>
            {used}/{capacity}
          </span>
        </div>
        {!carName && <div style={{ fontSize: 10.5, color: "#e0a24f", marginTop: 4 }}>Equip a car on the Cars page to buy booze.</div>}
        {haggle && !jailed && (
          <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 7, fontSize: 12 }}>
            <span style={{ color: "#d4cab2" }}>Haggle</span>
            <div role="radiogroup" aria-label="Negotiate prices" style={{ display: "flex", flex: 1, border: "1px solid #6b5d3a", borderRadius: 999, overflow: "hidden", textAlign: "center" }}>
              {(["down", "up"] as const).map((w) => (
                <button
                  key={w}
                  type="button"
                  role="radio"
                  aria-checked={way === w}
                  onClick={() => onWay(w)}
                  style={{ flex: 1, padding: "2px 0", border: 0, fontSize: 12, fontFamily: "inherit", cursor: "pointer", background: way === w ? "#8a7038" : "transparent", color: way === w ? "#f7efdb" : "#9a917b", WebkitAppearance: "none" }}
                >
                  {w === "down" ? "Lower" : "Higher"}
                </button>
              ))}
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={onHaggle}
              style={{ padding: "2px 12px", border: 0, borderRadius: 999, background: "#d6b46a", color: "#1a1208", fontSize: 12, fontWeight: 700, fontFamily: "inherit", cursor: busy ? "default" : "pointer", opacity: busy ? 0.6 : 1, WebkitAppearance: "none" }}
            >
              Commit
            </button>
          </div>
        )}
              </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gridAutoRows: fit > 0 ? "minmax(0, 1fr)" : undefined, gap: 7, flex: "1 1 0", minHeight: 0 }}>
        {rows.map((m) => {
          const bg = m.spiking
            ? "radial-gradient(circle at 22% 45%, rgba(240,200,100,0.28), transparent 55%), linear-gradient(160deg, #33290f, #121a16)"
            : m.sold
              ? "radial-gradient(circle at 22% 45%, rgba(214,180,106,0.14), transparent 55%), linear-gradient(160deg, #1d2d24, #111814)"
              : "linear-gradient(160deg, #1b2a22, #121a16)";
          const inner = (
            <>
              {m.spiking && (
                <span style={{ position: "absolute", top: -8, right: 10, padding: "1px 8px", borderRadius: 999, background: "#d6b46a", color: "#1a1208", fontSize: 10, fontWeight: 700, letterSpacing: 1.2 }}>SPIKE</span>
              )}
              <Bottle k={m.key} size={70} radius={13} dim={!m.sold} />
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ fontFamily: "Georgia, serif", fontSize: 14, color: "#f7efdb", lineHeight: 1.1, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{m.name}</div>
                {m.sold ? (
                  <>
                    <div style={{ lineHeight: 1.15, whiteSpace: "nowrap" }}>
                      <span style={{ fontSize: 19, fontWeight: 700, color: "#f4e0a2", textShadow: "0 0 10px rgba(228,196,130,0.35)" }}>{gbp(m.price)}</span>
                    </div>
                    <div style={{ height: 5, borderRadius: 3, background: "#0a0f0c", marginTop: 5, overflow: "hidden", boxShadow: "inset 0 1px 2px rgba(0,0,0,0.6)" }}>
                      <div style={{ width: `${Math.max(m.stock > 0 ? 6 : 0, Math.min(100, (m.stock / top) * 100))}%`, height: "100%", background: "linear-gradient(90deg, #8a7038, #e4c482)", borderRadius: 3 }} />
                    </div>
                    <div style={{ fontSize: 10.5, color: m.stock > 0 ? "#a8935a" : "#c0634f", marginTop: 3, whiteSpace: "nowrap" }}>{m.stock > 0 ? `${m.stock} on the shelf` : "Sold out"}</div>
                    {m.held > 0 && <div style={{ fontSize: 10.5, fontWeight: 700, color: "#f0dca0", marginTop: 1, whiteSpace: "nowrap" }}>{m.held} in your boot</div>}
                    </>
                ) : (
                  <div style={{ fontSize: 11, color: "#9a917b", marginTop: 4 }}>Not sold here</div>
                )}
              </div>
            </>
          );
          const common = { position: "relative" as const, display: "flex", gap: 8, alignItems: "center", background: bg, border: `1px solid ${m.spiking ? "#e4c482" : "#3d4a41"}`, borderRadius: 14, padding: 8, minWidth: 0, width: "100%", height: "100%", minHeight: 0, boxSizing: "border-box" as const };
          return m.sold ? (
            <button
              key={m.key}
              type="button"
              aria-label={`${m.name}, ${gbp(m.price)}. Open to trade.`}
              className={m.spiking ? "bta-card bta-spike" : "bta-card"}
              onClick={() => {
                setCount(1);
                setOpenKey(m.key);
              }}
              style={common}
            >
              {inner}
            </button>
          ) : (
            <div key={m.key} style={{ ...common, opacity: 0.45 }}>
              {inner}
            </div>
          );
        })}
      </div>

      {!jailed && (sellAll || (carName && carrying.length > 0)) && (
        <div style={{ display: "flex", gap: 6, marginTop: 9 }}>
          {sellAll ? (
            <button
              type="button"
              disabled={busy}
              onClick={onSellAll}
              style={{ flex: 1, minWidth: 0, padding: "9px 0", border: 0, borderRadius: 999, background: "linear-gradient(180deg, #e4c482, #b8923f)", color: "#1a1208", fontSize: 12, fontWeight: 700, fontFamily: "inherit", letterSpacing: 0.5, textTransform: "uppercase", cursor: busy ? "default" : "pointer", opacity: busy ? 0.6 : 1, WebkitAppearance: "none" }}
            >
              Sell all · {sellAll.crates} crates · {gbp(sellAll.total)}
            </button>
          ) : (
            <div style={{ flex: 1 }} />
          )}
          {carName && carrying.length > 0 && (
            <button
              type="button"
              onClick={() => setDumpOpen(true)}
              style={{ flex: "0 0 74px", padding: "9px 0", borderRadius: 999, border: "1px solid #a0443c", background: "transparent", color: "#e8a49c", fontSize: 12, fontFamily: "inherit", cursor: "pointer", WebkitAppearance: "none" }}
            >
              Dump
            </button>
          )}
        </div>
      )}

      {sel && (
        <div
          role="dialog"
          aria-label={`Trade ${sel.name}`}
          onClick={() => setOpenKey("")}
          style={{ position: "fixed", inset: 0, zIndex: 2400, background: "rgba(0,0,0,0.6)", display: "flex", alignItems: "flex-end", justifyContent: "center" }}
        >
          <div
            className="bta-sheet"
            onClick={(e) => e.stopPropagation()}
            style={{ width: "100%", maxWidth: 560, boxSizing: "border-box", background: "#16201b", borderTop: "1px solid #6b5d3a", borderRadius: "22px 22px 0 0", padding: "10px 14px calc(18px + env(safe-area-inset-bottom))" }}
          >
            <button type="button" aria-label="Close" onClick={() => setOpenKey("")} style={{ display: "block", width: 60, height: 20, margin: "0 auto 6px", padding: 0, border: 0, background: "transparent", cursor: "pointer" }}>
              <span style={{ display: "block", width: 38, height: 4, borderRadius: 2, background: "#4a5a4f", margin: "8px auto 0" }} />
            </button>
            <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
              <Bottle k={sel.key} size={92} radius={16} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontFamily: "Georgia, serif", fontSize: 20, color: "#f7efdb", lineHeight: 1.1 }}>{sel.name}</div>
                <div style={{ fontSize: 26, fontWeight: 700, color: "#f0dca0", lineHeight: 1.2 }}>{gbp(sel.price)}</div>
                {sel.spiking && <div style={{ fontSize: 11, color: "#ff8a5c", letterSpacing: 1, textTransform: "uppercase" }}>Spiking · {sel.spikeMins} min</div>}
              </div>
            </div>

            <div style={{ display: "flex", gap: 8, margin: "12px 0" }}>
              {[
                { l: "On shelf", v: String(sel.stock), c: "#f7efdb" },
                { l: "In your boot", v: String(sel.held), c: "#f0dca0" },
                { l: "Next crate", v: sel.next ? sel.next.replace("+1 in ", "") : "-", c: "#f7efdb" }
              ].map((t) => (
                <div key={t.l} style={{ flex: 1, background: "#0f1612", borderRadius: 12, padding: "7px 10px" }}>
                  <div style={{ fontSize: 11, color: "#9a917b" }}>{t.l}</div>
                  <div style={{ fontSize: 16, fontWeight: 700, color: t.c, fontVariantNumeric: "tabular-nums" }}>{t.v}</div>
                </div>
              ))}
            </div>

            {jailed ? (
              <div style={{ textAlign: "center", fontSize: 13, color: "#e0a24f", padding: "10px 0 4px" }}>You are in jail. No trading from a cell.</div>
            ) : (
              <>
                <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
                  <button type="button" aria-label="Fewer" onClick={() => setN(count - 1)} style={{ width: 42, height: 42, flex: "0 0 42px", padding: 0, borderRadius: "50%", border: "1px solid #6b5d3a", background: "transparent", color: "#d4cab2", fontSize: 24, cursor: "pointer", fontFamily: "inherit" }}>
                    −
                  </button>
                  <input className="bta-num" aria-label="Crates" inputMode="numeric" value={String(count)} onChange={(e) => setN(parseInt(e.target.value.replace(/\D/g, ""), 10))} />
                  <button type="button" aria-label="More" onClick={() => setN(count + 1)} style={{ width: 42, height: 42, flex: "0 0 42px", padding: 0, borderRadius: "50%", border: "1px solid #6b5d3a", background: "transparent", color: "#d4cab2", fontSize: 24, cursor: "pointer", fontFamily: "inherit" }}>
                    +
                  </button>
                </div>
                <div style={{ display: "flex", gap: 6, marginBottom: 12 }}>
                  {[1, 5, 10].map((n) => (
                    <button key={n} type="button" onClick={() => setN(n)} style={{ flex: 1, padding: "6px 0", borderRadius: 999, border: "1px solid #6b5d3a", background: count === n ? "#8a7038" : "transparent", color: count === n ? "#f7efdb" : "#d4cab2", fontSize: 12, fontFamily: "inherit", cursor: "pointer" }}>
                      {n}
                    </button>
                  ))}
                  <button type="button" onClick={() => setN(Math.max(maxBuy, maxSell, 1))} style={{ flex: 1, padding: "6px 0", borderRadius: 999, border: "1px solid #6b5d3a", background: count === Math.max(maxBuy, maxSell, 1) && count > 10 ? "#8a7038" : "transparent", color: "#d4cab2", fontSize: 12, fontFamily: "inherit", cursor: "pointer" }}>
                    Max
                  </button>
                </div>
                <div style={{ display: "flex", gap: 8 }}>
                  <button
                    type="button"
                    disabled={busy || buyN < 1}
                    onClick={() => onTrade("buy", sel.key, buyN)}
                    style={{ flex: 1, padding: "12px 0", borderRadius: 14, border: "1px solid #5fbf74", background: "#2f6b3a", color: "#f7efdb", fontSize: 14, fontFamily: "inherit", cursor: busy || buyN < 1 ? "default" : "pointer", opacity: busy || buyN < 1 ? 0.5 : 1, WebkitAppearance: "none" }}
                  >
                    {buyN < 1 ? buyWhy || "Can't buy" : `Buy · ${gbp(buyN * sel.price)}`}
                  </button>
                  <button
                    type="button"
                    disabled={busy || sellN < 1}
                    onClick={() => onTrade("sell", sel.key, sellN)}
                    style={{ flex: 1, padding: "12px 0", borderRadius: 14, border: 0, background: "linear-gradient(180deg, #e4c482, #b8923f)", color: "#1a1208", fontSize: 14, fontWeight: 700, fontFamily: "inherit", cursor: busy || sellN < 1 ? "default" : "pointer", opacity: busy || sellN < 1 ? 0.5 : 1, WebkitAppearance: "none" }}
                  >
                    {sellN < 1 ? "Nothing to sell" : `Sell · ${gbp(sellN * sel.price)}`}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {dumpOpen && (
        <div
          role="dialog"
          aria-label="Dump from boot"
          onClick={() => setDumpOpen(false)}
          style={{ position: "fixed", inset: 0, zIndex: 2400, background: "rgba(0,0,0,0.6)", display: "flex", alignItems: "flex-end", justifyContent: "center" }}
        >
          <div
            className="bta-sheet"
            onClick={(e) => e.stopPropagation()}
            style={{ width: "100%", maxWidth: 560, boxSizing: "border-box", background: "#16201b", border: "1px solid #6b5d3a", borderRadius: "16px 16px 0 0", padding: "12px 12px calc(14px + env(safe-area-inset-bottom))" }}
          >
            <div style={{ display: "flex", alignItems: "center", marginBottom: 8 }}>
              <div style={{ flex: 1, fontFamily: "Georgia, serif", fontSize: 15, color: "#f0dca0", letterSpacing: 1 }}>Dump from boot</div>
              <button type="button" aria-label="Close" onClick={() => setDumpOpen(false)} style={{ width: 30, height: 30, borderRadius: "50%", border: "1px solid #b0904a", background: "rgba(0,0,0,0.35)", color: "#f3e6bd", fontSize: 13, cursor: "pointer", padding: 0 }}>
                ✕
              </button>
            </div>
            <div style={{ display: "grid", gap: 6 }}>
              {carrying.map((m) => {
                const armed = dropArm === m.key;
                return (
                  <div key={m.key} style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: "#d4cab2" }}>
                    <span style={{ flex: 1, minWidth: 0 }}>
                      {m.name} · {m.held}
                    </span>
                    <input
                      className="bta-in"
                      aria-label={`Crates of ${m.name} to dump`}
                      placeholder="Crates"
                      inputMode="numeric"
                      value={qty[m.key] ?? ""}
                      onChange={(e) => {
                        onDropArm("");
                        onQty(m.key, e.target.value.replace(/\D/g, ""));
                      }}
                      style={{ width: 70, flex: "none" }}
                    />
                    <button
                      type="button"
                      className="bta-btn"
                      disabled={busy}
                      onClick={() => onDrop(m.key)}
                      style={{ flex: "0 0 58px", background: armed ? "#a0443c" : "#4a2a26", border: "1px solid #a0443c" }}
                    >
                      {armed ? "Sure?" : "Dump"}
                    </button>
                  </div>
                );
              })}
            </div>
            <div style={{ fontSize: 10.5, color: "#8f8873", textAlign: "center", marginTop: 8 }}>Dumped crates are lost for good. You get no money.</div>
          </div>
        </div>
      )}

      <p style={{ margin: "8px 0 0", fontSize: 10.5, color: "#9a917b", textAlign: "center", lineHeight: 1.35 }}>
        Prices differ in every city. Crates can&apos;t be sold in the city where you bought them.
      </p>
    </div>
  );
}
