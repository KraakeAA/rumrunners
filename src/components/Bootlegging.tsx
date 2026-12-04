"use client";

import { useCallback, useEffect, useState, type CSSProperties } from "react";
import { Banner } from "@/components/GameImage";

type Row = {
  key: string;
  name: string;
  price: number;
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
};

const bar: CSSProperties = {
  padding: "3px 8px",
  textAlign: "center",
  fontFamily: "Georgia, serif",
  fontSize: 13,
  color: "#f7efdb",
  background: "linear-gradient(180deg, #8a7038, #4d3d1c)",
  borderTop: "1px solid #b0904a",
  borderBottom: "1px solid #b0904a",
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
  border: "1px solid #3d4a41"
};

// The same light pill as the Search! button on the forum.
const pillBtn: CSSProperties = {
  padding: "7px 16px",
  border: "1px solid #d6d6d6",
  borderRadius: 999,
  background: "#f2f2f2",
  color: "#111111",
  fontSize: 14,
  lineHeight: 1.2,
  whiteSpace: "nowrap",
  cursor: "pointer",
  WebkitAppearance: "none"
};

const input: CSSProperties = {
  width: "100%",
  boxSizing: "border-box",
  height: 28,
  padding: "0 4px",
  border: "1px solid #4a5a4f",
  borderRadius: 3,
  background: "#0e1411",
  color: "#f7efdb",
  fontSize: 16,
  textAlign: "center",
  minWidth: 0,
  WebkitAppearance: "none"
};

// Placeholders are the labels (BUY / SELL), kept small while the typed number stays at 16px so iPhones don't zoom.
const PLACEHOLDER_CSS = `
.bt-in::placeholder { font-size: 10px; letter-spacing: 0.12em; text-transform: uppercase; color: #7d8a7f; opacity: 1; }
.bt-buy { border-left: 3px solid #5fbf74 !important; }
.bt-sell { border-left: 3px solid #d2ac42 !important; }
.bt-in:focus { outline: none; border-color: #b0904a; }
`;

const gbp = (n: number) => `£${n.toLocaleString("en-GB")}`;
// The bottle pictures are square, all drawn with the same frame position.
const PIC_TYPES = ["webp", "jpg", "png"];

function BoozePic({ k }: { k: string }) {
  const [n, setN] = useState(0);
  const files = PIC_TYPES.map((e) => `${k}.${e}`);
  return (
    <div style={{ width: "100%", aspectRatio: "1 / 1", overflow: "hidden", background: "#0a140d", border: "1px solid #8f6f2f", boxSizing: "border-box", position: "relative" }}>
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
  const [buy, setBuy] = useState<Record<string, string>>({});
  const [sell, setSell] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [good, setGood] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [shown, setShown] = useState(false);
  const [fetchedAt, setFetchedAt] = useState(() => Date.now());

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

  async function complete() {
    if (!data) return;

    const sells = data.market
      .map((m) => ({ m, n: whole(sell[m.key]) }))
      .filter((x) => x.n > 0);
    const buys = data.market
      .map((m) => ({ m, n: whole(buy[m.key]) }))
      .filter((x) => x.n > 0);

    if (sells.length === 0 && buys.length === 0) {
      setGood(false);
      setMessage("Enter how many crates to buy or sell first.");
      return;
    }

    const sellCount = sells.reduce((n, x) => n + x.n, 0);
    const buyCount = buys.reduce((n, x) => n + x.n, 0);
    if (data.used - sellCount + buyCount > data.capacity) {
      setGood(false);
      setMessage("That is more crates than you can carry.");
      return;
    }

    for (const b of buys) {
      if (b.n > b.m.stock) {
        setGood(false);
        setMessage(b.m.stock > 0 ? `Only ${b.m.stock} crates of ${b.m.name} on your shelf here.` : `Your ${b.m.name} shelf is empty here.`);
        return;
      }
    }

    for (const s of sells) {
      if (s.n > s.m.sellable) {
        setGood(false);
        setMessage(`You can't sell ${s.n} crates of ${s.m.name} here.`);
        return;
      }
    }

    setBusy(true);
    setMessage("");
    const done: string[] = [];

    try {
      // Sell first so the room and the cash are free for the buying.
      const jobs = [
        ...sells.map((x) => ({ action: "sell" as const, booze: x.m.key, qty: x.n })),
        ...buys.map((x) => ({ action: "buy" as const, booze: x.m.key, qty: x.n }))
      ];

      for (const job of jobs) {
        const r = await fetch("/api/game/bootlegging", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: job.action, booze: job.booze, qty: String(job.qty) })
        });
        const j = await r.json().catch(() => ({}));

        if (!r.ok) {
          setGood(false);
          setMessage(
            [...done, String(j.error ?? "That did not work.")].join(" ")
          );
          await load();
          return;
        }

        done.push(String(j.message ?? "Done."));
      }

      setGood(true);
      setMessage(done.join(" "));
      setBuy({});
      setSell({});
      await load();
    } catch {
      setGood(false);
      setMessage("Could not reach the server.");
    } finally {
      setBusy(false);
    }
  }
    if (!data) {
    return (
      <div style={{ width: "100%", maxWidth: 560, margin: "0 auto" }}>
        <div style={bar}>Bootlegging</div>
        <p className="flavour">Loading…</p>
      </div>
    );
  }

  // Soonest shelf to get a crate back, counted down like the energy timer.
  const waits = data.market.filter((m) => m.nextInSec > 0).map((m) => m.nextInSec);
  const refillIn = waits.length ? Math.max(0, Math.min(...waits) - Math.floor((now - fetchedAt) / 1000)) : 0;

  const buyTotal = data.market.reduce((n, m) => n + whole(buy[m.key]) * m.price, 0);
  const sellTotal = data.market.reduce((n, m) => n + whole(sell[m.key]) * m.price, 0);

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
            boxShadow: "0 4px 18px rgba(0,0,0,0.65)",
            opacity: shown ? 1 : 0,
            transition: "opacity 0.7s ease",
            pointerEvents: "none"
          }}
        >
          {message}
        </div>
      )}
      <div style={bar}>Bootlegging · {data.city}</div>
      <div style={{ marginBottom: -6 }}>
        <Banner slot="banners/bootlegging" />
      </div>

      <div style={{ border: "1px solid #6b5d3a", borderTop: 0, background: "#1f2a25" }}>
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
          <div style={{ fontSize: 9, letterSpacing: "0.14em", textTransform: "uppercase", color: "#a8935a", marginTop: 2, fontVariantNumeric: "tabular-nums" }}>
            {waits.length ? `Refill · +1 in ${Math.floor(refillIn / 60)}:${String(refillIn % 60).padStart(2, "0")}` : "Shelves full"}
          </div>
        </div>

        <div style={subBar}>Market</div>
        <div style={grid}>
                    {[...data.market].sort((a, b) => a.price - b.price).map((m) => (
            <div key={m.key} style={tile}>
              <BoozePic k={m.key} />
              <div style={{ display: "flex", justifyContent: "center", margin: "3px 0 3px" }}>
                <span style={{ fontSize: 12, fontWeight: 700, color: "#f7efdb", lineHeight: 1.1 }}>{gbp(m.price)}</span>
              </div>

              {!data.jailed && (
                <>
                  <input
                    className="bt-in bt-buy"
                    aria-label={`Buy crates of ${m.name}`}
                    placeholder={m.stock === 0 ? "Sold out" : `Buy · ${m.stock}`}
                    inputMode="numeric"
                    disabled={m.stock === 0}
                    value={buy[m.key] ?? ""}
                    onChange={(e) => setBuy({ ...buy, [m.key]: e.target.value.replace(/\D/g, "") })}
                    style={{ ...input, opacity: m.stock === 0 ? 0.4 : 1 }}
                  />
                  <input
                    className="bt-in bt-sell"
                    aria-label={`Sell crates of ${m.name}`}
                    placeholder={`Sell · ${m.sellable}`}
                    inputMode="numeric"
                    disabled={m.sellable === 0}
                    value={sell[m.key] ?? ""}
                    onChange={(e) => setSell({ ...sell, [m.key]: e.target.value.replace(/\D/g, "") })}
                    style={{ ...input, opacity: m.sellable === 0 ? 0.4 : 1 }}
                  />
                </>
              )}
            </div>
          ))}
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 8,
            padding: "8px 10px",
            borderTop: "1px solid #3d4a41"
          }}
        >
          <div style={{ fontSize: 12, lineHeight: 1.5, color: "#d4cab2" }}>
            You pay: <strong style={{ color: "#f7efdb" }}>{gbp(buyTotal)}</strong>
            <br />
            You get: <strong style={{ color: "#7fe08f" }}>{gbp(sellTotal)}</strong>
          </div>
          {!data.jailed && (
            <button
              type="button"
              style={{ ...pillBtn, opacity: busy ? 0.55 : 1 }}
              disabled={busy}
              onClick={complete}
            >
              Confirm trade
            </button>
          )}
        </div>

      </div>

      <p style={{ margin: "6px 0 0", fontSize: 11, color: "#b7ad93", textAlign: "center", lineHeight: 1.4 }}>
        Prices differ in every city, and they don&apos;t stay put. Work out your routes.
        Crates can&apos;t be sold in the city where you bought them.
      </p>
    </div>
  );
}
