"use client";

import { useCallback, useEffect, useState, type CSSProperties } from "react";
import { Banner } from "@/components/GameImage";
import { useIsApp } from "@/lib/useIsApp";
import BootleggingApp from "@/components/BootleggingApp";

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
  carName?: string | null;
  used: number;
  market: Row[];
  spike: SpikeInfo | null;
  // This player's haggled deal here: level -2 to +2 (4% a step), seconds to the next try, and their chance.
  haggle?: { level: number; max: number; waitLeft: number; chance: number };
};

const bar: CSSProperties = {
  padding: "3px 8px",
  textAlign: "center",
  fontFamily: "Georgia, serif",
  fontSize: 13,
  color: "#f7efdb",
  background: "linear-gradient(180deg, #8a7038, #4d3d1c)",
  border: "1px solid #b0904a",
  borderRadius: "9px 9px 0 0",
  textShadow: "0 1px 2px #000"
};

const subBar: CSSProperties = {
  padding: "3px 8px",
  textAlign: "center",
  fontSize: 12,
  color: "#d9c9a0",
  background: "#2a3630",
  borderTop: "1px solid #3d4a41",
  borderBottom: "1px solid #3d4a41"
};

const grid: CSSProperties = {
  display: "grid",
  gridTemplateColumns: "repeat(4, minmax(0, 1fr))",
  gap: 4,
  padding: 4,
  background: "#1f2a25"
};

const tile: CSSProperties = {
  minWidth: 0,
  display: "grid",
  gap: 2,
  justifyItems: "center",
  alignContent: "start",
  textAlign: "center",
  padding: "3px 3px 5px",
  background: "#17201c",
  border: "1px solid #3d4a41",
  borderRadius: 8
};

const tradeBtn: CSSProperties = {
  padding: "4px 0",
  border: "1px solid #5fbf74",
  borderRadius: 8,
  background: "#2f6b3a",
  color: "#f7efdb",
  fontSize: 11,
  lineHeight: 1.2,
  cursor: "pointer",
  WebkitAppearance: "none"
};

const input: CSSProperties = {
  width: "100%",
  boxSizing: "border-box",
  height: 28,
  padding: "0 4px",
  border: "1px solid #4a5a4f",
  borderRadius: 8,
  background: "#0e1411",
  color: "#f7efdb",
  fontSize: 16,
  textAlign: "center",
  minWidth: 0,
  WebkitAppearance: "none"
};

// The placeholder is kept small while the typed number stays at 16px so iPhones don't zoom.
const PLACEHOLDER_CSS = `
.bt-in::placeholder { font-size: 10px; letter-spacing: 0.12em; text-transform: uppercase; color: #7d8a7f; opacity: 1; }
.bt-in:focus { outline: none; border-color: #b0904a; }
`;

const gbp = (n: number) => `£${n.toLocaleString("en-GB")}`;
// The bottle pictures are square, all drawn with the same frame position.
const PIC_TYPES = ["webp", "jpg", "png"];

function BoozePic({ k }: { k: string }) {
  const [n, setN] = useState(0);
  const files = PIC_TYPES.map((e) => `${k}.${e}`);
  return (
    <div style={{ width: "100%", aspectRatio: "1 / 1", overflow: "hidden", background: "#0a140d", border: "1px solid #8f6f2f", borderRadius: 8, boxSizing: "border-box", position: "relative" }}>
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

const whole = (v: string | undefined) => {
  const n = parseInt(v ?? "", 10);
  return Number.isFinite(n) && n > 0 ? n : 0;
};

export default function BootleggingSection({ onCash }: { onCash: (money: number) => void }) {
  const [data, setData] = useState<Data | null>(null);
  const [qty, setQty] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [good, setGood] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [shown, setShown] = useState(false);
  const [fetchedAt, setFetchedAt] = useState(() => Date.now());
  const [dropArm, setDropArm] = useState("");
  const [way, setWay] = useState<"up" | "down">("down");
  const isApp = useIsApp();

  // A result appears in the middle of the screen, then fades away.
  useEffect(() => {
    if (!message) {
      setShown(false);
      return;
    }
    setShown(true);
    const fade = window.setTimeout(() => setShown(false), 3200);
    const gone = window.setTimeout(() => setMessage(""), 3900);
    return () => {
      window.clearTimeout(fade);
      window.clearTimeout(gone);
    };
  }, [message]);

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/game/bootlegging", { cache: "no-store" });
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

  // Buy or sell one booze straight away, using the number typed in its own box.
  async function trade(action: "buy" | "sell" | "drop", key: string, count?: number) {
    const n = count ?? whole(qty[key]);
    if (n < 1) {
      setGood(false);
      setMessage("Enter how many crates first.");
      return;
    }

    setBusy(true);
    setMessage("");
    try {
      const r = await fetch("/api/game/bootlegging", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, booze: key, qty: String(n) })
      });
      const j = await r.json().catch(() => ({}));
      setGood(r.ok);
      setMessage(String(r.ok ? j.message ?? "Done." : j.error ?? "That did not work."));
      if (r.ok) setQty((q) => ({ ...q, [key]: "" }));
      setDropArm("");
      await load();
    } catch {
      setGood(false);
      setMessage("Could not reach the server.");
    } finally {
      setBusy(false);
    }
  }

  // Sell everything that can be sold in this city.
  async function sellAll() {
    setBusy(true);
    setMessage("");
    try {
      const r = await fetch("/api/game/bootlegging", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "sellall" })
      });
      const j = await r.json().catch(() => ({}));
      setGood(r.ok);
      setMessage(String(r.ok ? j.message ?? "Done." : j.error ?? "That did not work."));
      await load();
    } catch {
      setGood(false);
      setMessage("Could not reach the server.");
    } finally {
      setBusy(false);
    }
  }

  // Try to talk the prices here up or down.
  async function haggle() {
    setBusy(true);
    setMessage("");
    try {
      const r = await fetch("/api/game/bootlegging", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "haggle", way })
      });
      const j = await r.json().catch(() => ({}));
      setGood(r.ok && !!j.won);
      setMessage(String(r.ok ? j.message ?? "Done." : j.error ?? "That did not work."));
      await load();
    } catch {
      setGood(false);
      setMessage("Could not reach the server.");
    } finally {
      setBusy(false);
    }
  }

  if (!data) {
    // In the app the website header must never show, even for a moment while it loads.
    if (isApp) return <div style={{ minHeight: "60vh" }} />;
    return (
      <div style={{ width: "100%", maxWidth: 560, margin: "0 auto" }}>
        <div style={bar}>Bootlegging</div>
        <p className="flavour">Loading…</p>
      </div>
    );
  }

  return (
    <div style={{ width: "100%", maxWidth: 560, margin: "0 auto", minWidth: 0 }}>
      {message && (
        <div
          role="status"
          style={{
            position: "fixed",
            top: "42%",
            left: "50%",
            transform: "translate(-50%, -50%)",
            zIndex: 60,
            maxWidth: "92vw",
            width: "max-content",
            padding: "6px 12px",
            textAlign: "center",
            fontSize: 11,
            lineHeight: 1.3,
            color: "#fff",
            background: good ? "#24472b" : "#682a26",
            border: `1px solid ${good ? "#3f8f4e" : "#b13f38"}`,
            borderRadius: 9,
            boxShadow: "0 4px 18px rgba(0,0,0,0.65)",
            opacity: shown ? 1 : 0,
            transition: "opacity 0.7s ease",
            pointerEvents: "none"
          }}
        >
          {message}
        </div>
      )}
      {isApp ? (
        <BootleggingApp
          city={data.city}
          carName={data.carName ?? null}
          used={data.used}
          capacity={data.capacity}
          money={data.money}
          shelfMax={Math.max(0, ...data.market.map((m) => m.stock))}
          jailed={data.jailed}
          busy={busy}
          haggle={!!data.haggle}
          way={way}
          onWay={setWay}
          onHaggle={haggle}
          rows={data.market.map((m) => ({
            key: m.key,
            name: m.name,
            sold: m.sold,
            price: m.price,
            stock: m.stock,
            next:
              m.nextInSec > 0
                ? (() => {
                    const left = Math.max(0, m.nextInSec - Math.floor((now - fetchedAt) / 1000));
                    return `+1 in ${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
                  })()
                : "",
            held: m.held,
            sellable: m.sellable,
            spiking: !!data.spike && data.spike.endsAt > now && data.spike.key === m.key && data.spike.city === data.city,
            spikeMins: data.spike ? Math.max(1, Math.ceil((data.spike.endsAt - now) / 60000)) : 0
          }))}
          qty={qty}
          onQty={(k, v) => setQty((q) => ({ ...q, [k]: v }))}
          onTrade={(a, k, n) => trade(a, k, n)}
          sellAll={
            data.carName && !data.jailed && data.market.some((m) => m.sold && m.sellable > 0)
              ? {
                  crates: data.market.reduce((n, m) => n + (m.sold ? m.sellable : 0), 0),
                  total: data.market.reduce((n, m) => n + (m.sold ? m.sellable * m.price : 0), 0)
                }
              : null
          }
          onSellAll={sellAll}
          dropArm={dropArm}
          onDropArm={setDropArm}
          onDrop={(k) => (dropArm === k ? trade("drop", k) : whole(qty[k]) > 0 ? setDropArm(k) : trade("drop", k))}
        />
      ) : (
      <>
      <div style={bar}>Bootlegging · {data.city}</div>
      <div style={{ marginBottom: -6 }}>
        <Banner slot="banners/bootlegging" />
      </div>

      <div style={{ border: "1px solid #6b5d3a", borderTop: 0, borderRadius: "0 0 9px 9px", overflow: "hidden", background: "#1f2a25" }}>
        {data.spike && data.spike.endsAt > now && (
          <div style={{ padding: "4px 10px", fontSize: 12, textAlign: "center", color: "#1a1208", background: "#ff8a5c", fontWeight: 700 }}>
            {data.spike.name} is spiking in {data.spike.city}! {Math.max(1, Math.ceil((data.spike.endsAt - now) / 60000))} min left
          </div>
        )}
        <style>{PLACEHOLDER_CSS}</style>
        <div style={{ padding: "7px 10px 6px", textAlign: "center", color: "#d4cab2" }}>
          <div style={{ fontSize: 11 }}>
                        Carrying <strong style={{ color: "#f7efdb" }}>{data.used} / {data.capacity}</strong> crates
          </div>
          <div style={{ fontSize: 10, color: data.carName ? "#9a917b" : "#e0a24f", marginTop: 2 }}>
            {data.carName ? `Booze goes straight into the boot of your ${data.carName}` : "No car equipped here. Equip one on the Cars page to buy booze."}
          </div>

          {data.haggle && !data.jailed && (
            <div style={{ marginTop: 7, paddingTop: 7, borderTop: "1px solid #3d4a41" }}>
              <div style={{ fontSize: 11, color: "#f7efdb", marginBottom: 5 }}>Negotiate booze prices</div>
              <div style={{ position: "relative", display: "flex", justifyContent: "center", alignItems: "center", minHeight: 30 }}>
                <div role="radiogroup" aria-label="Negotiate prices" style={{ display: "flex", gap: 16, fontSize: 12 }}>
                  {(["up", "down"] as const).map((w) => (
                    <label key={w} style={{ display: "flex", alignItems: "center", gap: 5, cursor: "pointer", color: way === w ? "#f7efdb" : "#9a917b" }}>
                      <input
                        type="radio"
                        name="haggle-way"
                        checked={way === w}
                        onChange={() => setWay(w)}
                        style={{ width: 16, height: 16, margin: 0, accentColor: "#c9a35a" }}
                      />
                      {w === "up" ? "Higher" : "Lower"}
                    </label>
                  ))}
                </div>
                {/* A small gold bubble on the right, in line with the choices. The pop-up says if it worked, or how long to wait. */}
                <button
                  type="button"
                  disabled={busy}
                  onClick={haggle}
                  style={{
                    position: "absolute",
                    right: 0,
                    top: "50%",
                    transform: "translateY(-50%)",
                    padding: "2px 14px",
                    border: "2px solid #e4c482",
                    borderRadius: 14,
                    background: "linear-gradient(180deg, #d6b46a, #a8822f)",
                    color: "#1a1208",
                    fontSize: 12,
                    fontWeight: 700,
                    fontFamily: "inherit",
                    lineHeight: 1.4,
                    cursor: busy ? "default" : "pointer",
                    opacity: busy ? 0.6 : 1,
                    WebkitAppearance: "none"
                  }}
                >
                  Commit
                </button>
              </div>
            </div>
          )}
        </div>
                <div style={subBar}>Market</div>
        <div style={grid}>
          {data.market.map((m) => (
            <div key={m.key} style={tile}>
              <div style={{ width: "100%", opacity: m.sold ? 1 : 0.3, filter: m.sold ? "none" : "grayscale(1)" }}>
                <BoozePic k={m.key} />
              </div>
              <div style={{ fontSize: 10, color: m.sold ? "#d4cab2" : "#7d8a7f", lineHeight: 1.1 }}>{m.name}</div>

              {!m.sold ? (
                <div style={{ fontSize: 10, lineHeight: 1.25, color: "#7d8a7f", padding: "6px 0 8px" }}>Not sold here</div>
              ) : (
                <>
                  <span style={{ fontSize: 12, fontWeight: 700, color: "#f7efdb", lineHeight: 1.1 }}>{gbp(m.price)}</span>
                  <div style={{ fontSize: 9, lineHeight: 1.25, color: "#a8935a", fontVariantNumeric: "tabular-nums" }}>Shelf {m.stock}</div>
                  <div style={{ fontSize: 9, lineHeight: 1.25, minHeight: 11, color: "#a8935a", fontVariantNumeric: "tabular-nums" }}>
                    {m.nextInSec > 0
                      ? (() => {
                          const left = Math.max(0, m.nextInSec - Math.floor((now - fetchedAt) / 1000));
                          return `+1 in ${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
                        })()
                      : ""}
                  </div>
                  <div style={{ fontSize: 9, lineHeight: 1.25, color: "#b7ad93" }}>Carrying {m.held}</div>

                  {!data.jailed && (
                    <>
                      <input
                        className="bt-in"
                        aria-label={`Crates of ${m.name}`}
                        placeholder="Crates"
                        inputMode="numeric"
                        value={qty[m.key] ?? ""}
                        onChange={(e) => setQty({ ...qty, [m.key]: e.target.value.replace(/\D/g, "") })}
                        style={input}
                      />
                      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 3, width: "100%" }}>
                        <button type="button" disabled={busy} onClick={() => trade("buy", m.key)} style={{ ...tradeBtn, opacity: busy ? 0.55 : 1 }}>
                          Buy
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => trade("sell", m.key)}
                          style={{ ...tradeBtn, background: "#6b5520", borderColor: "#d2ac42", opacity: busy ? 0.55 : 1 }}
                        >
                          Sell
                        </button>
                      </div>
                    </>
                  )}
                </>
              )}
            </div>
          ))}
        </div>

        {data.carName && !data.jailed && data.market.some((m) => m.sold && m.sellable > 0) && (
          <div style={{ padding: "0 4px 6px", background: "#1f2a25" }}>
            <button
              type="button"
              disabled={busy}
              onClick={sellAll}
              style={{ ...tradeBtn, width: "100%", padding: "6px 0", fontSize: 12, background: "#6b5520", borderColor: "#d2ac42", opacity: busy ? 0.55 : 1 }}
            >
              Sell all ({data.market.reduce((n, m) => n + (m.sold ? m.sellable : 0), 0)} crates · {gbp(data.market.reduce((n, m) => n + (m.sold ? m.sellable * m.price : 0), 0))})
            </button>
          </div>
        )}

        {data.carName && !data.jailed && data.market.some((m) => m.held > 0) && (
          <>
            <div style={subBar}>Dump from boot</div>
            <div style={{ padding: "4px 8px 8px", display: "grid", gap: 4 }}>
              {data.market
                .filter((m) => m.held > 0)
                .map((m) => {
                  const armed = dropArm === m.key;
                  return (
                    <div key={m.key} style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 10, color: "#d4cab2" }}>
                      <span style={{ flex: 1, minWidth: 0 }}>
                        {m.name} · {m.held}
                      </span>
                      <input
                        className="bt-in"
                        aria-label={`Crates of ${m.name} to dump`}
                        placeholder="Crates"
                        inputMode="numeric"
                        value={qty[m.key] ?? ""}
                        onChange={(e) => {
                          setDropArm("");
                          setQty({ ...qty, [m.key]: e.target.value.replace(/\D/g, "") });
                        }}
                        style={{ ...input, width: 60, flex: "none" }}
                      />
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => (armed ? trade("drop", m.key) : whole(qty[m.key]) > 0 ? setDropArm(m.key) : trade("drop", m.key))}
                        style={{ ...tradeBtn, width: 54, flex: "none", background: armed ? "#a0443c" : "#4a2a26", borderColor: "#a0443c", opacity: busy ? 0.55 : 1 }}
                      >
                        {armed ? "Sure?" : "Dump"}
                      </button>
                    </div>
                  );
                })}
              <div style={{ fontSize: 9, color: "#8f8873", textAlign: "center" }}>Dumped crates are lost for good. You get no money.</div>
            </div>
          </>
        )}
      </div>

      <p style={{ margin: "6px 0 0", fontSize: 11, color: "#b7ad93", textAlign: "center", lineHeight: 1.4 }}>
        Prices differ in every city, and not every city deals in every booze. Work out your routes.
        Crates can&apos;t be sold in the city where you bought them.
      </p>
      </>
      )}
    </div>
  );
}
