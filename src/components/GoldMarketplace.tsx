"use client";

import { GoldIcon } from "@/components/CurrencyIcons";
import { AppFrame, APP_BTN, APP_CARD, AppSheet, MUTED, Stepper } from "@/components/GoldApp";
import { useIsApp } from "@/lib/useIsApp";
import { bar, cell, field, GOLD_MUTED, rowBg, table, th } from "@/components/goldStyles";
import { useCallback, useEffect, useState, type CSSProperties } from "react";
import { commas } from "@/lib/commas";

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

const input = field;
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
  const isApp = useIsApp();
  const [sell, setSell] = useState(false);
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

  async function act(payload: Record<string, unknown>): Promise<boolean> {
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
      return r.ok;
    } catch {
      setGood(false);
      setMessage("Could not reach the server.");
      return false;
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
  const lab: CSSProperties = { ...cell, background: "#1f2a25", width: 92, color: GOLD_MUTED };
    if (isApp) {
    const fld: CSSProperties = { width: "100%", boxSizing: "border-box", height: 42, padding: "0 12px", fontSize: 16, color: "#f7efdb", background: "#0b110e", border: "1px solid #3f5044", borderRadius: 13, fontFamily: "Georgia, serif" };
    const cap: CSSProperties = { fontSize: 12, color: MUTED, margin: "8px 2px 3px" };
    const pill: CSSProperties = { border: "1px solid #3f5044", background: "#16221b", color: "#ffe08a", borderRadius: 12, padding: "4px 14px", fontSize: 15, cursor: "pointer" };
    return (
      <AppFrame
        active="Market"
        gold={data.gold}
        sub={data.recentValue ? `Recent value ${gbp(data.recentValue)} each` : "No sales yet"}
        message={message}
        good={good}
        bar={
          <>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 14, color: "#f7efdb" }}>Got gold to sell?</div>
              <div style={{ fontSize: 11, color: MUTED }}>{data.feePercent}% tax when it sells</div>
            </div>
            <button type="button" onClick={() => setSell(true)} style={APP_BTN}>
              Sell gold
            </button>
          </>
        }
      >
        <div style={{ flex: 1, minHeight: 0, overflowY: "auto", WebkitOverflowScrolling: "touch", display: "flex", flexDirection: "column", gap: 8 }}>
          {data.listings.length === 0 && <div style={{ textAlign: "center", color: MUTED, fontStyle: "italic", fontSize: 13, padding: 24 }}>No gold is for sale right now.</div>}
          {data.listings.map((l) => {
            const together = l.batchSize === l.remaining;
            const q = Number(qty[l.id]) || 0;
            return (
              <div key={l.id} style={{ ...APP_CARD, borderRadius: 20, padding: "10px 13px", opacity: l.mine ? 0.75 : 1, flexShrink: 0 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}>
                  <div>
                    <div style={{ fontSize: 24, lineHeight: 1, color: "#fff3cf" }}>
                      {l.remaining.toLocaleString("en-GB")} <span style={{ fontSize: 12, color: MUTED }}>gold</span>
                    </div>
                    <div style={{ fontSize: 11, color: MUTED, fontStyle: "italic", marginTop: 3 }}>
                      {l.batchSize === 1 ? "Sold individually" : together ? "Sold all together" : `Batches of ${l.batchSize.toLocaleString("en-GB")} (${l.batches} available)`}
                    </div>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    <div style={{ fontSize: 17, lineHeight: 1, color: "#ffe08a" }}>{gbp(l.price)}</div>
                    <div style={{ fontSize: 10, color: MUTED }}>each{l.batchSize > 1 ? ` · ${gbp(l.price * l.batchSize)} a batch` : ""}</div>
                  </div>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginTop: 8 }}>
                  {l.mine ? (
                    <span style={{ fontSize: 12, color: MUTED }}>Your listing</span>
                  ) : together ? (
                    <span style={{ fontSize: 12, color: "#ffe08a" }}>Total {gbp(l.remaining * l.price)}</span>
                  ) : (
                    <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
                      <Stepper value={q} max={l.batches} onChange={(v) => setQty({ ...qty, [l.id]: String(v) })} />
                      {q > 0 && <span style={{ fontSize: 12, color: "#ffe08a", whiteSpace: "nowrap" }}>{gbp(q * l.batchSize * l.price)}</span>}
                    </div>
                  )}
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => (l.mine ? act({ action: "remove", id: l.id }) : act({ action: "buy", id: l.id, batches: together ? 1 : q || 1 }))}
                    style={{ ...APP_BTN, padding: "7px 24px", opacity: busy ? 0.55 : 1, ...(l.mine ? { background: "#25382e", color: "#f7efdb", boxShadow: "none", border: "1px solid #6b5d3a" } : {}) }}
                  >
                    {l.mine ? "Remove" : "Buy"}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
        {data.pages > 1 && (
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 12, color: MUTED, paddingTop: 6, flexShrink: 0 }}>
            <button type="button" style={{ ...pill, opacity: page <= 1 ? 0.4 : 1 }} disabled={page <= 1} onClick={() => load(page - 1)}>
              ‹
            </button>
            <span>
              Page {page} of {data.pages}
            </span>
            <button type="button" style={{ ...pill, opacity: page >= data.pages ? 0.4 : 1 }} disabled={page >= data.pages} onClick={() => load(page + 1)}>
              ›
            </button>
          </div>
        )}
        {sell && (
          <AppSheet title="SELL GOLD" onClose={() => setSell(false)}>
            <div style={cap}>Amount</div>
            <input inputMode="numeric" placeholder="Gold to sell" value={amount} onChange={(e) => setAmount(digits(e.target.value))} style={fld} />
            <div style={cap}>Batch size</div>
            <input inputMode="numeric" placeholder="1" value={batch} onChange={(e) => setBatch(digits(e.target.value))} style={fld} />
            <div style={cap}>Price each</div>
            <input inputMode="numeric" placeholder="£ per gold coin" value={commas(price)} onChange={(e) => setPrice(digits(e.target.value))} style={fld} />
            <div style={{ fontSize: 11, color: MUTED, lineHeight: 1.4, margin: "8px 2px" }}>
              Batch size 1 lets buyers take any amount. Set it equal to the amount to sell it all together.
              {gross > 0 && (
                <>
                  {" "}
                  If it all sells you receive <strong style={{ color: "#f7efdb" }}>{gbp(net)}</strong> after the {data.feePercent}% tax.
                </>
              )}
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                if (await act({ action: "list", amount: nAmount, batchSize: Number(batch) || 1, price: nPrice })) setSell(false);
              }}
              style={{ ...APP_BTN, width: "100%", padding: "11px 0", fontSize: 16, opacity: busy ? 0.55 : 1 }}
            >
              List!
            </button>
            <p style={{ margin: "8px 0 0", fontSize: 10, color: MUTED, textAlign: "center", lineHeight: 1.4 }}>
              The gold leaves your account and is held on the Marketplace once listed. Press Remove to get the unsold gold back.
            </p>
          </AppSheet>
        )}
      </AppFrame>
    );
  }
    return (
    <div style={{ width: "100%", maxWidth: 560, margin: "0 auto", minWidth: 0 }}>
      <div style={{ margin: "6px 2px", fontSize: 12, color: GOLD_MUTED, display: "flex", alignItems: "center", flexWrap: "wrap", gap: 4 }}>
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
        <div style={{ ...cell, border: "1px solid #6b5d3a", borderTop: 0, background: "#17201c", textAlign: "center", color: GOLD_MUTED, padding: 14 }}>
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
            {data.listings.map((l, k) => {
              const together = l.batchSize === l.remaining;
              const q = Number(qty[l.id]) || 0;
              return (
                <tr key={l.id} style={{ ...rowBg(k), opacity: l.mine ? 0.7 : 1 }}>
                  <td style={cell}>
                    <span style={{ fontSize: 16, fontWeight: 600, color: "#f7efdb" }}>{l.remaining.toLocaleString("en-GB")}</span>{" "}
                    <span style={{ color: GOLD_MUTED }}>gold coins</span>
                    <div style={{ fontStyle: "italic", color: GOLD_MUTED }}>
                      {l.batchSize === 1
                        ? "Sold individually"
                        : together
                          ? "Sold all together"
                          : `Batches of ${l.batchSize.toLocaleString("en-GB")} (${l.batches} available)`}
                    </div>
                  </td>
                  <td style={cell}>
                    <span style={{ fontSize: 14, fontWeight: 600, color: "#e4c04d" }}>{gbp(l.price)}</span> <span style={{ color: GOLD_MUTED }}>each</span>
                    {l.batchSize > 1 && (
                      <div style={{ fontStyle: "italic", color: GOLD_MUTED }}>{gbp(l.price * l.batchSize)} per batch</div>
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
      <p style={{ margin: "4px 0 0", fontSize: 10, color: GOLD_MUTED, textAlign: "center" }}>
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
              <input inputMode="numeric" placeholder="£ per gold coin" value={commas(price)} onChange={(e) => setPrice(digits(e.target.value))} style={input} />
            </td>
          </tr>
        </tbody>
      </table>
      <div style={{ fontSize: 11, color: GOLD_MUTED, lineHeight: 1.4, margin: "4px 2px" }}>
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
      <p style={{ margin: "6px 0 0", fontSize: 10, color: GOLD_MUTED, textAlign: "center", lineHeight: 1.4 }}>
        The gold leaves your account and is held on the Marketplace once listed. Press Remove to get the unsold gold back.
      </p>
    </div>
  );
}
