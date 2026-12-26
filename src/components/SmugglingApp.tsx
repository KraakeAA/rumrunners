"use client";

import { useCallback, useEffect, useState } from "react";
import { useAppFit } from "@/lib/useAppFit";

// App only. Smuggling drawn the same way as the Bootlegging app screen: title, a carrying bar, a grid of picture cards and a
// trade sheet. Same server logic as the website page (/api/game/smuggling).

type Row = {
  key: string;
  name: string;
  price: number;
  sold: boolean;
  held: number;
  sellable: number;
  stock: number;
  nextInSec: number;
};
type SpikeInfo = { city: string; key: string; name: string; endsAt: number };
type Data = {
  city: string;
  money: number;
  jailed: boolean;
  capacity: number;
  used: number;
  market: Row[];
  spike: SpikeInfo | null;
  haggle?: { level: number; max: number; waitLeft: number; chance: number };
};

const gbp = (n: number) => `£${n.toLocaleString("en-GB")}`;
const PIC_TYPES = ["webp", "jpg", "png"];
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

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

// The picture on its gold-lit stand.
function Smoke({ k, size, radius, dim }: { k: string; size: number; radius: number; dim?: boolean }) {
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
    </div>
  );
}

const CSS = `
.sma-in { width: 100%; box-sizing: border-box; height: 26px; padding: 0 3px; border: 1px solid #4a5a4f; border-radius: 7px; background: #0a0f0c; color: #f7efdb; font-size: 16px; text-align: center; min-width: 0; -webkit-appearance: none; }
.sma-in::placeholder { font-size: 10px; letter-spacing: 0.1em; text-transform: uppercase; color: #7d8a7f; opacity: 1; }
.sma-in:focus { outline: none; border-color: #b0904a; }
.sma-btn { flex: 0 0 40px; height: 26px; padding: 0; border-radius: 7px; color: #f7efdb; font-size: 12px; font-family: inherit; cursor: pointer; -webkit-appearance: none; }
.sma-btn:disabled { opacity: 0.55; cursor: default; }
.sma-card { cursor: pointer; -webkit-tap-highlight-color: transparent; transition: transform 0.1s; text-align: left; font-family: inherit; color: inherit; }
.sma-card:active { transform: scale(0.97); }
@keyframes sma-spike { 0%, 100% { box-shadow: 0 0 2px rgba(240, 200, 100, 0.35); } 50% { box-shadow: 0 0 12px rgba(240, 200, 100, 0.95); } }
.sma-spike { animation: sma-spike 1.6s ease-in-out infinite; }
@keyframes sma-up { from { transform: translateY(100%); } to { transform: none; } }
.sma-sheet { animation: sma-up 0.22s ease-out; }
.sma-sheet input.sma-num { width: 100%; box-sizing: border-box; height: 42px; border-radius: 12px; background: #0a0f0c; border: 1px solid #4a5a4f; color: #f7efdb; font-size: 20px; text-align: center; -webkit-appearance: none; min-width: 0; }
.sma-sheet input.sma-num:focus { outline: none; border-color: #b0904a; }
`;

export default function SmugglingApp({ onCash }: { onCash: (money: number) => void; onBack?: () => void }) {
  const { ref, h } = useAppFit();
  const [data, setData] = useState<Data | null>(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ t: string; good: boolean } | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [fetchedAt, setFetchedAt] = useState(() => Date.now());
  const [way, setWay] = useState<"up" | "down">("down");
  const [openKey, setOpenKey] = useState("");
  const [count, setCount] = useState(1);
  const [dumpOpen, setDumpOpen] = useState(false);
  const [dumpQty, setDumpQty] = useState<Record<string, string>>({});
  const [dropArm, setDropArm] = useState("");

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/game/smuggling", { cache: "no-store" });
      if (!r.ok) return;
      const d: Data = await r.json();
      setData(d);
      setFetchedAt(Date.now());
      onCash(d.money);
    } catch {
      /* keep what is on screen */
    }
  }, [onCash]);

  useEffect(() => {
    load();
    const t = window.setInterval(load, 20000);
    const c = window.setInterval(() => setNow(Date.now()), 1000);
    return () => {
      window.clearInterval(t);
      window.clearInterval(c);
    };
  }, [load]);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 3400);
    return () => window.clearTimeout(id);
  }, [toast]);

  async function post(body: Record<string, string>) {
    setBusy(true);
    setToast(null);
    try {
      const r = await fetch("/api/game/smuggling", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const j = await r.json().catch(() => ({}));
      const good = body.action === "haggle" ? r.ok && !!j.won : r.ok;
      setToast({ t: String(r.ok ? j.message ?? "Done." : j.error ?? "That did not work."), good });
      await load();
      return r.ok;
    } catch {
      setToast({ t: "Could not reach the server.", good: false });
      return false;
    } finally {
      setBusy(false);
    }
  }

  const title = (city: string) => (
    <div style={{ textAlign: "center", margin: "4px 0 6px" }}>
      <div style={{ fontFamily: "Georgia, 'Times New Roman', serif", fontSize: 17, lineHeight: 1.05, letterSpacing: 5, textIndent: 5, color: "#f0dca0", fontWeight: 700 }}>SMUGGLING</div>
      <div style={{ marginTop: 4, fontFamily: "system-ui, sans-serif", fontSize: 9.5, letterSpacing: 2.3, color: "#b9ad85", textTransform: "uppercase" }}>{city}</div>
    </div>
  );

  if (!data) {
    return (
      <div ref={ref} style={{ color: "#f1e8d3", height: h ?? undefined, opacity: h ? 1 : 0 }}>
        {title("")}
        <div style={{ padding: 26, textAlign: "center", fontSize: 13, color: "#9a917b" }}>Loading…</div>
      </div>
    );
  }

  const rows = data.market;
  const jailed = data.jailed;
  const fill = data.capacity > 0 ? Math.min(100, (data.used / data.capacity) * 100) : 0;
  const carrying = rows.filter((r) => r.held > 0);
    const top = Math.max(1, ...rows.map((r) => r.stock));
  const sel = rows.find((r) => r.key === openKey) ?? null;
  const room = Math.max(0, data.capacity - data.used);
  const sellAllCases = rows.reduce((n, m) => n + (m.sold ? m.sellable : 0), 0);
  const sellAllValue = rows.reduce((n, m) => n + (m.sold ? m.sellable * m.price : 0), 0);
  const haggleWait = data.haggle ? Math.max(0, data.haggle.waitLeft - Math.floor((now - fetchedAt) / 1000)) : 0;
  const spikeKey = data.spike && data.spike.endsAt > now ? data.spike.key : "";
  const spikeMins = data.spike ? Math.max(1, Math.ceil((data.spike.endsAt - now) / 60000)) : 0;
  const card = { background: "#16201b", border: "1px solid #3d4a41", borderRadius: 14, padding: 8, minWidth: 0 } as const;

  const maxBuy = sel && sel.price > 0 ? Math.max(0, Math.min(sel.stock, room, Math.floor(data.money / sel.price))) : 0;
  const maxSell = sel ? sel.sellable : 0;
  const buyN = Math.min(count, maxBuy);
  const sellN = Math.min(count, maxSell);
  const buyWhy = !sel ? "" : sel.stock < 1 ? "Sold out" : room < 1 ? "No room" : data.money < sel.price ? "No cash" : "";
  const setN = (v: number) => setCount(Math.max(1, Math.min(9999, Math.floor(v) || 1)));
  const selWait = sel && sel.nextInSec > 0 ? Math.max(0, sel.nextInSec - Math.floor((now - fetchedAt) / 1000)) : 0;

  async function trade(action: "buy" | "sell", key: string, n: number) {
    await post({ action, smoke: key, qty: String(n) });
  }

  async function dump(key: string) {
    const n = parseInt(dumpQty[key] ?? "", 10);
    if (!Number.isFinite(n) || n < 1) {
      setToast({ t: "Enter how many cases first.", good: false });
      return;
    }
    if (dropArm !== key) {
      setDropArm(key);
      return;
    }
    setDropArm("");
    const ok = await post({ action: "drop", smoke: key, qty: String(n) });
    if (ok) setDumpQty((q) => ({ ...q, [key]: "" }));
  }

  return (
    <div ref={ref} style={{ position: "relative", color: "#f1e8d3", display: "flex", flexDirection: "column", height: h ?? undefined, opacity: h ? 1 : 0, overflow: "hidden", overscrollBehavior: "none", transition: "opacity .15s ease-out" }}>
      <style>{CSS}</style>

      {title(data.city)}

      <div style={{ ...card, padding: "8px 10px", marginBottom: 7 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12 }}>
          <span style={{ color: "#d4cab2", whiteSpace: "nowrap" }}>Carrying</span>
          <div style={{ flex: 1, height: 8, background: "#0a0f0c", borderRadius: 4, overflow: "hidden" }}>
            <div style={{ width: `${fill}%`, height: "100%", background: "linear-gradient(90deg, #8a7038, #e4c482)" }} />
          </div>
          <span style={{ color: "#f0dca0", whiteSpace: "nowrap" }}>
            {data.used}/{data.capacity}
          </span>
        </div>
        {data.haggle && !jailed && (
          <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 7, fontSize: 12 }}>
            <span style={{ color: "#d4cab2" }}>Haggle</span>
            <div role="radiogroup" aria-label="Negotiate prices" style={{ display: "flex", flex: 1, border: "1px solid #6b5d3a", borderRadius: 999, overflow: "hidden", textAlign: "center" }}>
              {(["down", "up"] as const).map((w) => (
                <button
                  key={w}
                  type="button"
                  role="radio"
                  aria-checked={way === w}
                  onClick={() => setWay(w)}
                  style={{ flex: 1, padding: "2px 0", border: 0, fontSize: 12, fontFamily: "inherit", cursor: "pointer", background: way === w ? "#8a7038" : "transparent", color: way === w ? "#f7efdb" : "#9a917b", WebkitAppearance: "none" }}
                >
                  {w === "down" ? "Lower" : "Higher"}
                </button>
              ))}
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={() => post({ action: "haggle", way })}
              style={{ padding: "2px 12px", border: 0, borderRadius: 999, background: "#d6b46a", color: "#1a1208", fontSize: 12, fontWeight: 700, fontFamily: "inherit", cursor: busy ? "default" : "pointer", opacity: busy ? 0.6 : 1, WebkitAppearance: "none" }}
            >
              {haggleWait > 0 ? mmss(haggleWait) : "Commit"}
            </button>
          </div>
        )}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gridAutoRows: "minmax(0, 1fr)", gap: 7, flex: "1 1 0", minHeight: 0 }}>
        {rows.map((m) => {
          const spiking = m.key === spikeKey;
          const bg = spiking
            ? "radial-gradient(circle at 22% 45%, rgba(240,200,100,0.28), transparent 55%), linear-gradient(160deg, #33290f, #121a16)"
            : m.sold
              ? "radial-gradient(circle at 22% 45%, rgba(214,180,106,0.14), transparent 55%), linear-gradient(160deg, #1d2d24, #111814)"
              : "linear-gradient(160deg, #1b2a22, #121a16)";
          const inner = (
            <>
              {spiking && (
                <span style={{ position: "absolute", top: -8, right: 10, padding: "1px 8px", borderRadius: 999, background: "#d6b46a", color: "#1a1208", fontSize: 10, fontWeight: 700, letterSpacing: 1.2 }}>SPIKE</span>
              )}
              <Smoke k={m.key} size={70} radius={13} dim={!m.sold} />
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
                    {m.held > 0 && <div style={{ fontSize: 10.5, fontWeight: 700, color: "#f0dca0", marginTop: 1, whiteSpace: "nowrap" }}>{m.held} on you</div>}
                  </>
                ) : (
                  <div style={{ fontSize: 11, color: "#9a917b", marginTop: 4 }}>Not sold here</div>
                )}
              </div>
            </>
          );
          const common = { position: "relative" as const, display: "flex", gap: 8, alignItems: "center", background: bg, border: `1px solid ${spiking ? "#e4c482" : "#3d4a41"}`, borderRadius: 14, padding: 8, minWidth: 0, width: "100%", height: "100%", minHeight: 0, boxSizing: "border-box" as const };
          return m.sold ? (
            <button
              key={m.key}
              type="button"
              aria-label={`${m.name}, ${gbp(m.price)}. Open to trade.`}
              className={spiking ? "sma-card sma-spike" : "sma-card"}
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
            {!jailed && (sellAllCases > 0 || carrying.length > 0) && (
        <div style={{ display: "flex", gap: 6, marginTop: 9 }}>
          {sellAllCases > 0 ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => post({ action: "sellall" })}
              style={{ flex: 1, minWidth: 0, padding: "9px 0", border: 0, borderRadius: 999, background: "linear-gradient(180deg, #e4c482, #b8923f)", color: "#1a1208", fontSize: 12, fontWeight: 700, fontFamily: "inherit", letterSpacing: 0.5, textTransform: "uppercase", cursor: busy ? "default" : "pointer", opacity: busy ? 0.6 : 1, WebkitAppearance: "none" }}
            >
              Sell all · {sellAllCases} cases · {gbp(sellAllValue)}
            </button>
          ) : (
            <div style={{ flex: 1 }} />
          )}
          {carrying.length > 0 && (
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
            className="sma-sheet"
            onClick={(e) => e.stopPropagation()}
            style={{ width: "100%", maxWidth: 560, boxSizing: "border-box", background: "#16201b", borderTop: "1px solid #6b5d3a", borderRadius: "22px 22px 0 0", padding: "10px 14px calc(18px + env(safe-area-inset-bottom))" }}
          >
            <button type="button" aria-label="Close" onClick={() => setOpenKey("")} style={{ display: "block", width: 60, height: 20, margin: "0 auto 6px", padding: 0, border: 0, background: "transparent", cursor: "pointer" }}>
              <span style={{ display: "block", width: 38, height: 4, borderRadius: 2, background: "#4a5a4f", margin: "8px auto 0" }} />
            </button>
            <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
              <Smoke k={sel.key} size={92} radius={16} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontFamily: "Georgia, serif", fontSize: 20, color: "#f7efdb", lineHeight: 1.1 }}>{sel.name}</div>
                <div style={{ fontSize: 26, fontWeight: 700, color: "#f0dca0", lineHeight: 1.2 }}>{gbp(sel.price)}</div>
                {sel.key === spikeKey && <div style={{ fontSize: 11, color: "#ff8a5c", letterSpacing: 1, textTransform: "uppercase" }}>Spiking · {spikeMins} min</div>}
              </div>
            </div>

            <div style={{ display: "flex", gap: 8, margin: "12px 0" }}>
              {[
                { l: "On shelf", v: String(sel.stock), c: "#f7efdb" },
                { l: "On you", v: String(sel.held), c: "#f0dca0" },
                { l: "Next case", v: selWait > 0 ? mmss(selWait) : "-", c: "#f7efdb" }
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
                  <input className="sma-num" aria-label="Cases" inputMode="numeric" value={String(count)} onChange={(e) => setN(parseInt(e.target.value.replace(/\D/g, ""), 10))} />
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
                    onClick={() => trade("buy", sel.key, buyN)}
                    style={{ flex: 1, padding: "12px 0", borderRadius: 14, border: "1px solid #5fbf74", background: "#2f6b3a", color: "#f7efdb", fontSize: 14, fontFamily: "inherit", cursor: busy || buyN < 1 ? "default" : "pointer", opacity: busy || buyN < 1 ? 0.5 : 1, WebkitAppearance: "none" }}
                  >
                    {buyN < 1 ? buyWhy || "Can't buy" : `Buy · ${gbp(buyN * sel.price)}`}
                  </button>
                  <button
                    type="button"
                    disabled={busy || sellN < 1}
                    onClick={() => trade("sell", sel.key, sellN)}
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
          aria-label="Dump cases"
          onClick={() => setDumpOpen(false)}
          style={{ position: "fixed", inset: 0, zIndex: 2400, background: "rgba(0,0,0,0.6)", display: "flex", alignItems: "flex-end", justifyContent: "center" }}
        >
          <div
            className="sma-sheet"
            onClick={(e) => e.stopPropagation()}
            style={{ width: "100%", maxWidth: 560, boxSizing: "border-box", background: "#16201b", border: "1px solid #6b5d3a", borderRadius: "16px 16px 0 0", padding: "12px 12px calc(14px + env(safe-area-inset-bottom))" }}
          >
            <div style={{ display: "flex", alignItems: "center", marginBottom: 8 }}>
              <div style={{ flex: 1, fontFamily: "Georgia, serif", fontSize: 15, color: "#f0dca0", letterSpacing: 1 }}>Dump cases</div>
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
                      className="sma-in"
                      aria-label={`Cases of ${m.name} to dump`}
                      placeholder="Cases"
                      inputMode="numeric"
                      value={dumpQty[m.key] ?? ""}
                      onChange={(e) => {
                        setDropArm("");
                        setDumpQty((q) => ({ ...q, [m.key]: e.target.value.replace(/\D/g, "") }));
                      }}
                      style={{ width: 70, flex: "none" }}
                    />
                    <button
                      type="button"
                      className="sma-btn"
                      disabled={busy}
                      onClick={() => dump(m.key)}
                      style={{ flex: "0 0 58px", background: armed ? "#a0443c" : "#4a2a26", border: "1px solid #a0443c" }}
                    >
                      {armed ? "Sure?" : "Dump"}
                    </button>
                  </div>
                );
              })}
            </div>
            <div style={{ fontSize: 10.5, color: "#8f8873", textAlign: "center", marginTop: 8 }}>Dumped cases are lost for good. You get no money.</div>
          </div>
        </div>
      )}

      {toast && (
        <div style={{ position: "absolute", left: "50%", top: "34%", transform: "translate(-50%,-50%)", zIndex: 2500, maxWidth: "86%", padding: "8px 16px", borderRadius: 14, textAlign: "center", font: "13px/1.35 Arial, Helvetica, sans-serif", color: "#fff", boxShadow: "0 4px 18px rgba(0,0,0,.65)", pointerEvents: "none", background: toast.good ? "rgba(30,90,45,.96)" : "rgba(122,40,30,.96)", border: `1px solid ${toast.good ? "#6fcf6f" : "#e25a48"}` }}>
          {toast.t}
        </div>
      )}

      <p style={{ margin: "8px 0 0", fontSize: 10.5, color: "#9a917b", textAlign: "center", lineHeight: 1.35 }}>
        Prices differ in every city. Cases can&apos;t be sold in the city where you bought them.
      </p>
    </div>
  );
}
