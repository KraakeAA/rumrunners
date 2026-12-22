"use client";

import { useState } from "react";

// App only. Everything here just draws: Bootlegging.tsx works out the numbers and does the buying and selling.

export type AppBooze = {
  key: string;
  name: string;
  sold: boolean;
  price: number;
  stock: number;
  next: string;
  held: number;
  spiking: boolean;
};

const gbp = (n: number) => `£${n.toLocaleString("en-GB")}`;
const PIC_TYPES = ["webp", "jpg", "png"];

function Pic({ k, size = 38 }: { k: string; size?: number }) {
  const [n, setN] = useState(0);
  const files = PIC_TYPES.map((e) => `${k}.${e}`);
  return (
    <div style={{ width: size, height: size, flex: `0 0 ${size}px`, position: "relative", overflow: "hidden", background: "#0a140d", border: "1px solid #8f6f2f", borderRadius: 6, boxSizing: "border-box" }}>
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

const CSS = `
.bta-in { width: 100%; box-sizing: border-box; height: 26px; padding: 0 3px; border: 1px solid #4a5a4f; border-radius: 7px; background: #0a0f0c; color: #f7efdb; font-size: 16px; text-align: center; min-width: 0; -webkit-appearance: none; }
.bta-in::placeholder { font-size: 10px; letter-spacing: 0.1em; text-transform: uppercase; color: #7d8a7f; opacity: 1; }
.bta-in:focus { outline: none; border-color: #b0904a; }
.bta-btn { flex: 0 0 40px; height: 26px; padding: 0; border-radius: 7px; color: #f7efdb; font-size: 12px; font-family: inherit; cursor: pointer; -webkit-appearance: none; }
@keyframes bta-spike { 0%, 100% { box-shadow: 0 0 2px rgba(240, 200, 100, 0.35); } 50% { box-shadow: 0 0 12px rgba(240, 200, 100, 0.95); } }
.bta-spike { animation: bta-spike 1.6s ease-in-out infinite; }
.bta-btn:disabled { opacity: 0.55; cursor: default; }
`;

export default function BootleggingApp({
  city,
  carName,
  used,
  capacity,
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
  jailed: boolean;
  busy: boolean;
  haggle: boolean;
  way: "up" | "down";
  onWay: (w: "up" | "down") => void;
  onHaggle: () => void;
  rows: AppBooze[];
  qty: Record<string, string>;
  onQty: (key: string, v: string) => void;
  onTrade: (action: "buy" | "sell", key: string) => void;
  sellAll: { crates: number; total: number } | null;
  onSellAll: () => void;
  dropArm: string;
  onDropArm: (key: string) => void;
  onDrop: (key: string) => void;
}) {
  const [dumpOpen, setDumpOpen] = useState(false);
  const fill = capacity > 0 ? Math.min(100, (used / capacity) * 100) : 0;
  const carrying = rows.filter((r) => r.held > 0);
  const card = { background: "#16201b", border: "1px solid #3d4a41", borderRadius: 10, padding: 6, minWidth: 0 } as const;

  return (
    <div style={{ color: "#f1e8d3" }}>
      <style>{CSS}</style>

      <div style={{ textAlign: "center", margin: "4px 0 6px" }}>
        <div style={{ fontFamily: "Georgia, 'Times New Roman', serif", fontSize: 17, lineHeight: 1.05, letterSpacing: 5, textIndent: 5, color: "#f0dca0", fontWeight: 700 }}>BOOTLEGGING</div>
        <div style={{ marginTop: 4, fontFamily: "system-ui, sans-serif", fontSize: 9.5, letterSpacing: 2.3, color: "#b9ad85", textTransform: "uppercase" }}>{city}</div>
      </div>

      <div style={{ ...card, padding: "7px 8px", marginBottom: 6 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12 }}>
          <span style={{ color: carName ? "#d4cab2" : "#e0a24f", whiteSpace: "nowrap", maxWidth: 120, overflow: "hidden", textOverflow: "ellipsis" }}>{carName ?? "No car equipped"}</span>
          <div style={{ flex: 1, height: 7, background: "#0a0f0c", border: "1px solid #55503f", borderRadius: 4, overflow: "hidden" }}>
            <div style={{ width: `${fill}%`, height: "100%", background: "#c9a24a" }} />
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

      <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 6 }}>
        {rows.map((m) => (
          <div key={m.key} className={m.spiking ? "bta-spike" : undefined} style={{ ...card, position: "relative", opacity: m.sold ? 1 : 0.45, borderColor: m.spiking ? "#e4c482" : "#3d4a41", background: m.spiking ? "linear-gradient(180deg, #2c2813, #16201b)" : card.background }}>
            {m.spiking && (
              <span style={{ position: "absolute", top: -7, right: 8, padding: "1px 7px", borderRadius: 999, background: "#d6b46a", color: "#1a1208", fontSize: 10, fontWeight: 700, letterSpacing: 1.2 }}>SPIKE</span>
            )}
            <div style={{ display: "flex", gap: 7, alignItems: "center", marginBottom: 6 }}>
              <div style={{ filter: m.sold ? "none" : "grayscale(1)" }}>
                <Pic k={m.key} size={60} />
              </div>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ fontFamily: "Georgia, serif", fontSize: 14, color: "#f7efdb", lineHeight: 1.15, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{m.name}</div>
                {m.sold ? (
                  <>
                    <div style={{ fontSize: 15, color: "#f0dca0", fontWeight: 700, lineHeight: 1.25 }}>{gbp(m.price)}</div>
                    <div style={{ fontSize: 11, color: "#a8935a", lineHeight: 1.3, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>
                      Shelf {m.stock} · Have {m.held}
                    </div>
                    {m.next && <div style={{ fontSize: 10.5, color: "#a8935a", lineHeight: 1.2, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>{m.next}</div>}
                  </>
                ) : (
                  <div style={{ fontSize: 11, color: "#9a917b", lineHeight: 1.3 }}>Not sold here</div>
                )}
              </div>
            </div>
            {m.sold ? (
              <>
                {!jailed && (
                  <div style={{ display: "flex", gap: 4 }}>
                    <input
                      className="bta-in"
                      aria-label={`Crates of ${m.name}`}
                      placeholder="Crates"
                      inputMode="numeric"
                      value={qty[m.key] ?? ""}
                      onChange={(e) => onQty(m.key, e.target.value.replace(/\D/g, ""))}
                      style={{ flex: 1 }}
                    />
                    <button type="button" className="bta-btn" disabled={busy} onClick={() => onTrade("buy", m.key)} style={{ background: "#2f6b3a", border: "1px solid #5fbf74" }}>
                      Buy
                    </button>
                    <button type="button" className="bta-btn" disabled={busy} onClick={() => onTrade("sell", m.key)} style={{ background: "#6b5520", border: "1px solid #d2ac42" }}>
                      Sell
                    </button>
                  </div>
                )}
              </>
            ) : (
              <div style={{ height: 34 }} />
            )}
          </div>
        ))}
      </div>

      {!jailed && (sellAll || (carName && carrying.length > 0)) && (
        <div style={{ display: "flex", gap: 6, marginTop: 7 }}>
          {sellAll ? (
            <button
              type="button"
              disabled={busy}
              onClick={onSellAll}
              style={{ flex: 1, minWidth: 0, padding: "8px 0", border: 0, borderRadius: 999, background: "#d6b46a", color: "#1a1208", fontSize: 12, fontWeight: 700, fontFamily: "inherit", letterSpacing: 0.5, textTransform: "uppercase", cursor: busy ? "default" : "pointer", opacity: busy ? 0.6 : 1, WebkitAppearance: "none" }}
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
              style={{ flex: "0 0 74px", padding: "8px 0", borderRadius: 999, border: "1px solid #a0443c", background: "transparent", color: "#e8a49c", fontSize: 12, fontFamily: "inherit", cursor: "pointer", WebkitAppearance: "none" }}
            >
              Dump
            </button>
          )}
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

      <p style={{ margin: "7px 0 0", fontSize: 10.5, color: "#9a917b", textAlign: "center", lineHeight: 1.35 }}>
        Prices differ in every city. Crates can&apos;t be sold in the city where you bought them.
      </p>
    </div>
  );
}
