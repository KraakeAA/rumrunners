"use client";

import { GoldIcon } from "@/components/CurrencyIcons";
import { useCallback, useEffect, useState, type CSSProperties } from "react";

type Listing = {
  id: string;
  remaining: number;
  batchSize: number;
  batches: number;
  price: number;
  mine: boolean;
};

type Data = {
  gold: number;
  money: number;
  recentValue: number | null;
  feePercent: number;
  page: number;
  pages: number;
  listings: Listing[];
};

const bar: CSSProperties = {
  padding: "4px 8px",
  textAlign: "center",
  fontFamily: "Georgia, serif",
  fontSize: 14,
  color: "#f7efdb",
  background: "linear-gradient(180deg, #8a7038, #4d3d1c)",
  borderTop: "1px solid #b0904a",
  borderBottom: "1px solid #b0904a",
  textShadow: "0 1px 2px #000"
};
const table: CSSProperties = { width: "100%", borderCollapse: "collapse", background: "#3a3d3b", border: "1px solid #6b6b66" };
const cell: CSSProperties = { padding: "3px 6px", border: "1px solid #232625", fontSize: 12, lineHeight: 1.3, verticalAlign: "middle" };
const th: CSSProperties = { ...cell, background: "#4a4d4a", textAlign: "center", color: "#e4dac3", fontWeight: 700 };
const input: CSSProperties = {
  height: 26,
  padding: "0 6px",
  border: "1px solid #6b6b66",
  borderRadius: 3,
  background: "#fff",
  color: "#111",
  fontSize: 16,
  minWidth: 0,
  width: "100%",
  boxSizing: "border-box"
};
const small: CSSProperties = { padding: "3px 10px", fontSize: 11, flexShrink: 0 };
const gbp = (n: number) => `£${n.toLocaleString("en-GB")}`;
const digits = (v: string) => v.replace(/\D/g, "");

export default function GoldMarketplace({
  onCash,
  onGold
}: {
  onCash: (money: number) => void;
  onGold: (gold: number) => void;
}) {
  const [data, setData] = useState<Data | null>(null);
  const [page, setPage] = useState(1);
  const [qty, setQty] = useState<Record<string, string>>({});
  const [amount, setAmount] = useState("");
  const [batch, setBatch] = useState("1");
  const [price, setPrice] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [good, setGood] = useState(false);

  const load = useCallback(
    async (p: number) => {
      try {
        const r = await fetch(`/api/marketplace/gold?page=${p}`, { cache: "no-store" });
        if (!r.ok) return;
        const d: Data = await r.json();
        setData(d);
        setPage(d.page);
        onCash(d.money);
        onGold(d.gold);
      } catch {
        /* keep what is on screen */
      }
    },
    [onCash, onGold]
  );

  useEffect(() => {
    load(1);
  }, [load]);

  async function act(payload: Record<string, unknown>) {
    setBusy(true);
    setMessage("");
    try {
      const r = await fetch("/api/marketplace/gold", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const j = await r.json().catch(() => ({}));
      setGood(r.ok);
      setMessage(r.ok ? String(j.message ?? "Done.") : String(j.error ?? "That did not work."));
      if (r.ok) {
        if (typeof j.money === "number") onCash(j.money);
        if (typeof j.gold === "number") onGold(j.gold);
        if (payload.action === "list") {
          setAmount("");
          setBatch("1");
          setPrice("");
        }
      }
      await load(page);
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
        <div style={bar}>Gold marketplace</div>
        <p className="flavour">Loading…</p>
      </div>
    );
  }

  const nAmount = Number(amount) || 0;
  const nPrice = Number(price) || 0;
  const gross = nAmount * nPrice;
  const net = gross - Math.floor((gross * data.feePercent) / 100);
  const lab: CSSProperties = { ...cell, background: "#2f322f", width: 92, color: "#d4cab2" };

  return (
    <div style={{ width: "100%", maxWidth: 560, margin: "0 auto", minWidth: 0 }}>
      <div style={{ margin: "6px 2px", fontSize: 12, color: "#e4dac3", display: "flex", alignItems: "center", flexWrap: "wrap", gap: 4 }}>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 3, verticalAlign: "middle" }}><GoldIcon size={11} /><strong style={{ color: "#e4c04d" }}>{data.gold.toLocaleString("en-GB")}</strong></span> &nbsp; Recent Value:{" "}
        {data.recentValue ? `${gbp(data.recentValue)} per gold` : "no sales yet"}
      </div>

      {message && (
        <p className="notice" style={{ margin: "0 0 6px", color: good ? "#7fe08f" : "#f09a8c" }}>
          {message}
        </p>
      )}

      <div style={bar}>Gold marketplace</div>
      {data.listings.length === 0 ? (
        <div style={{ ...cell, border: "1px solid #6b6b66", borderTop: 0, background: "#3a3d3b", textAlign: "center", color: "#b7ad93", padding: 12 }}>
          No gold is for sale right now.
        </div>
      ) : (
        <table style={table}>
          <thead>
            <tr>
              <th style={th}>
                Amount offered
                <div style={{ fontWeight: 400, fontStyle: "italic" }}>Batch size</div>
              </th>
              <th style={th}>
                Price per gold coin
                <div style={{ fontWeight: 400, fontStyle: "italic" }}>Price per batch</div>
              </th>
              <th style={{ ...th, width: 74 }}>Accept</th>
            </tr>
          </thead>
          <tbody>
            {data.listings.map((l) => {
              const together = l.batchSize === l.remaining;
              const q = Number(qty[l.id]) || 0;
              return (
                <tr key={l.id} style={{ opacity: l.mine ? 0.7 : 1 }}>
                  <td style={cell}>
                    <span style={{ fontSize: 17, fontWeight: 700 }}>{l.remaining.toLocaleString("en-GB")}</span>{" "}
                    <strong>gold coins</strong>
                    <div style={{ fontStyle: "italic", color: "#d4cab2" }}>
                      {l.batchSize === 1
                        ? "Sold individually"
                        : together
                          ? "Sold all together"
                          : `Batches of ${l.batchSize.toLocaleString("en-GB")} (${l.batches} available)`}
                    </div>
                  </td>
                  <td style={cell}>
                    <strong style={{ fontSize: 14 }}>{gbp(l.price)}</strong> each
                    {l.batchSize > 1 && (
                      <div style={{ fontStyle: "italic", color: "#d4cab2" }}>{gbp(l.price * l.batchSize)} per batch</div>
                    )}
                    {!together && q > 0 && (
                      <div style={{ color: "#e4c04d" }}>Total {gbp(q * l.batchSize * l.price)}</div>
                    )}
                  </td>
                  <td style={{ ...cell, textAlign: "center" }}>
                    {l.mine ? (
                      <button
                        className="button secondary"
                        style={{ ...small, opacity: busy ? 0.55 : 1 }}
                        disabled={busy}
                        onClick={() => act({ action: "remove", id: l.id })}
                      >
                        Remove
                      </button>
                    ) : (
                      <div style={{ display: "grid", gap: 3, justifyItems: "center" }}>
                        {!together && (
                          <input
                            aria-label={l.batchSize === 1 ? "Gold to buy" : "Batches to buy"}
                            inputMode="numeric"
                            placeholder="0"
                            value={qty[l.id] ?? ""}
                            onChange={(e) => setQty({ ...qty, [l.id]: digits(e.target.value) })}
                            style={input}
                          />
                        )}
                        <button
                          className="button"
                          style={{ ...small, opacity: busy ? 0.55 : 1 }}
                          disabled={busy}
                          onClick={() => act({ action: "buy", id: l.id, batches: together ? 1 : q || 1 })}
                        >
                          Buy
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}

      {data.pages > 1 && (
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", margin: "6px 0", fontSize: 12 }}>
          <button className="button secondary" style={{ ...small, opacity: page <= 1 ? 0.45 : 1 }} disabled={page <= 1} onClick={() => load(page - 1)}>
            ‹ Previous
          </button>
          <span>
            Page {page} of {data.pages}
          </span>
          <button className="button secondary" style={{ ...small, opacity: page >= data.pages ? 0.45 : 1 }} disabled={page >= data.pages} onClick={() => load(page + 1)}>
            Next ›
          </button>
        </div>
      )}
      <p style={{ margin: "4px 0 0", fontSize: 10, color: "#b7ad93", textAlign: "center" }}>
        Greyed rows are your own listings. Cheapest first.
      </p>

      <div style={{ ...bar, marginTop: 10 }}>Create new listing</div>
      <table style={table}>
        <tbody>
          <tr>
            <td style={lab}>Amount</td>
            <td style={cell}>
              <input inputMode="numeric" placeholder="Gold to sell" value={amount} onChange={(e) => setAmount(digits(e.target.value))} style={input} />
            </td>
          </tr>
          <tr>
            <td style={lab}>Batch size</td>
            <td style={cell}>
              <input inputMode="numeric" placeholder="1" value={batch} onChange={(e) => setBatch(digits(e.target.value))} style={input} />
            </td>
          </tr>
          <tr>
            <td style={lab}>Price each</td>
            <td style={cell}>
              <input inputMode="numeric" placeholder="£ per gold coin" value={price} onChange={(e) => setPrice(digits(e.target.value))} style={input} />
            </td>
          </tr>
        </tbody>
      </table>
      <div style={{ fontSize: 11, color: "#b7ad93", lineHeight: 1.4, margin: "4px 2px" }}>
        Batch size 1 lets buyers take any amount. Set it equal to the amount to sell it all together.
        {gross > 0 && (
          <>
            {" "}
            If it all sells you receive <strong style={{ color: "#f7efdb" }}>{gbp(net)}</strong> after the {data.feePercent}% tax.
          </>
        )}
      </div>
      <div style={{ textAlign: "center" }}>
        <button
          className="button"
          style={{ padding: "4px 14px", fontSize: 12, opacity: busy ? 0.55 : 1 }}
          disabled={busy}
          onClick={() => act({ action: "list", amount: nAmount, batchSize: Number(batch) || 1, price: nPrice })}
        >
          List!
        </button>
      </div>
      <p style={{ margin: "6px 0 0", fontSize: 10, color: "#b7ad93", textAlign: "center", lineHeight: 1.4 }}>
        The gold leaves your account and is held on the Marketplace once listed. Press Remove to get the unsold gold back.
      </p>
    </div>
  );
}
