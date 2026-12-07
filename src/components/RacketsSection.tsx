"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { GameImage } from "@/components/GameImage";

type Racket = { key: string; name: string; note: string; rate: number; influence: number; locked: boolean; unlockRank: string };
type Active = { id: string; key: string; name: string; rate: number; influence: number; city: string; profit: number; full: boolean; nextInMs: number };
type Data = {
  money: number;
  city: string;
  capacity: number;
  used: number;
  rackets: Racket[];
  active: Active[];
  cityProfit: number;
  totalProfit: number;
};

const gbp = (n: number) => `£${n.toLocaleString("en-GB")}`;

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
const card: CSSProperties = {
  marginTop: 6,
  padding: 8,
  borderRadius: 10,
  border: "1px solid #3d4a41",
  background: "linear-gradient(180deg, #1d2823, #151d19)",
  boxShadow: "0 2px 6px rgba(0,0,0,0.45)",
  fontSize: 13
};
const goldBtn: CSSProperties = {
  height: 26,
  padding: "0 14px",
  borderRadius: 999,
  border: "1px solid #b0904a",
  background: "linear-gradient(180deg, #8a7038, #4d3d1c)",
  color: "#f7efdb",
  fontFamily: "Georgia, serif",
  fontSize: 12,
  cursor: "pointer"
};
const greyBtn: CSSProperties = { ...goldBtn, border: "1px solid #3d4a41", background: "#1a221e", color: "#7d7663", cursor: "not-allowed" };
const label: CSSProperties = { fontSize: 9, letterSpacing: 1.2, textTransform: "uppercase", color: "#b8944a" };

const clock = (ms: number) => {
  const t = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
};

const Bolt = ({ n }: { n: number }) => (
  <span style={{ color: "#7fb2ff", fontSize: 11, fontWeight: 700, whiteSpace: "nowrap" }}>⚡{n}</span>
);

export default function RacketsSection({ onCash }: { onCash?: (money: number) => void }) {
  const [data, setData] = useState<Data | null>(null);
  const [tab, setTab] = useState<"active" | "available">("active");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [, setTick] = useState(0);
  const fetchedAt = useRef(Date.now());
  const reloadedAt = useRef(0);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/rackets", { cache: "no-store" });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(String(d.error ?? "Could not load your rackets."));
        return;
      }
      fetchedAt.current = Date.now();
      reloadedAt.current = Date.now();
      setData(d);
    } catch {
      setError("Unable to connect. Please try again.");
    }
  }, []);

  useEffect(() => {
    load();
    const poll = window.setInterval(load, 60000);
    const tick = window.setInterval(() => setTick((n) => n + 1), 1000);
    return () => {
      window.clearInterval(poll);
      window.clearInterval(tick);
    };
  }, [load]);

  async function act(body: Record<string, string>) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const res = await fetch("/api/rackets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body)
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(String(d.error ?? "That could not be completed."));
        load();
      } else {
        fetchedAt.current = Date.now();
        setData(d);
        setMessage(String(d.message ?? ""));
        if (typeof d.money === "number") onCash?.(d.money);
        if (body.action === "start") setTab("active");
      }
    } catch {
      setError("Unable to connect. Please try again.");
    }
    setBusy(false);
  }

  // When a racket's countdown reaches zero, fetch the new takings.
  const left = (a: Active) => a.nextInMs - (Date.now() - fetchedAt.current);
  if (data && data.active.some((a) => !a.full && left(a) <= 0) && Date.now() - reloadedAt.current > 4000) {
    reloadedAt.current = Date.now();
    window.setTimeout(load, 0);
  }

  const free = data ? data.capacity - data.used : 0;
  const pct = data && data.capacity > 0 ? Math.min(100, (free / data.capacity) * 100) : 0;

  return (
    <div style={{ width: "100%", maxWidth: 560, margin: "0 auto", minWidth: 0 }}>
      <div style={{ ...bar, borderRadius: "10px 10px 0 0", border: "1px solid #b0904a", borderBottom: "none" }}>Rackets</div>
      <div style={{ borderRadius: "0 0 10px 10px", overflow: "hidden", border: "1px solid #3d4a41", borderTop: "none", boxShadow: "0 2px 6px rgba(0,0,0,0.45)" }}>
        <div style={{ margin: "0 -1px -1px" }}>
          <GameImage slot="banners/rackets" width="calc(100% + 2px)" ratio={1150 / 300} bare />
        </div>
      </div>

      <div style={{ ...card, display: "flex", alignItems: "center", gap: 8, padding: "6px 10px" }}>
        <span style={{ color: "#7fb2ff", fontSize: 18 }}>⚡</span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: "flex", justifyContent: "space-between", ...label }}>
            <span>Criminal influence</span>
            <span style={{ color: "#9cc3ff", fontSize: 11, letterSpacing: 0 }}>{data ? `${free}/${data.capacity} free` : "–"}</span>
          </div>
          <div style={{ height: 6, marginTop: 3, borderRadius: 3, background: "#0b100d", border: "1px solid #3d4a41", overflow: "hidden" }}>
            <div style={{ width: `${pct}%`, height: "100%", background: "linear-gradient(90deg, #3d6fb8, #7fb2ff)" }} />
          </div>
          <div style={{ marginTop: 3, fontSize: 9, color: "#7d7663" }}>You start with 2 and gain more with every rank, up to 20. Better rackets cost more, so choose.</div>
        </div>
      </div>

      {error && <p className="notice" role="alert" style={{ color: "#f09a8c" }}>{error}</p>}
      {message && (
        <div role="status" style={{ ...card, padding: "6px 10px", fontSize: 11, lineHeight: 1.4, color: "#e8dfc6", borderLeft: "3px solid #b8944a" }}>
          {message}
        </div>
      )}

      <div style={{ display: "flex", gap: 4, marginTop: 8 }}>
        {(["active", "available"] as const).map((t) => {
          const on = tab === t;
          return (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              aria-pressed={on}
              style={{
                flex: 1,
                padding: "5px 2px",
                fontFamily: "Georgia, serif",
                fontSize: 12,
                cursor: "pointer",
                borderRadius: "8px 8px 0 0",
                border: `1px solid ${on ? "#e4c04d" : "#3d4a41"}`,
                borderBottom: on ? "1px solid #221c0e" : "1px solid #e4c04d",
                color: on ? "#f7efdb" : "#9a917b",
                background: on ? "linear-gradient(180deg, #3a3019, #221c0e)" : "#151d19"
              }}
            >
              {t === "active" ? "Active rackets" : "Available rackets"}
            </button>
          );
        })}
      </div>

      <div style={{ borderTop: "1px solid #e4c04d", marginTop: -1 }}>
        {tab === "active" && data && (
          <>
            {data.active.length === 0 && (
              <div style={{ ...card, color: "#9a917b", textAlign: "center", fontSize: 12 }}>
                You aren&apos;t running any rackets. Start one from the Available rackets tab.
              </div>
            )}
            {data.active.map((a) => (
              <div key={a.id} style={{ ...card, display: "flex", gap: 8, alignItems: "center" }}>
                <div style={{ width: 54, flexShrink: 0, borderRadius: 8, overflow: "hidden" }}>
                  <GameImage slot={`rackets/${a.key}`} width="100%" ratio={1} bare />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <strong style={{ color: "#f7efdb", fontFamily: "Georgia, serif", fontSize: 13 }}>{a.name}</strong>
                  <div style={{ fontSize: 11, color: "#b7ad93", marginTop: 2 }}>
                    {gbp(a.rate)}/hour · {a.city}
                  </div>
                  <div style={{ fontSize: 10, color: "#9cc3ff", marginTop: 1 }}>
                    {a.full ? "Full. Collect to start it again" : `Next ${gbp(a.rate)} in ${clock(left(a))}`}
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => act({ action: "stop", id: a.id })}
                    style={{ marginTop: 3, padding: 0, background: "none", border: "none", color: "#9a917b", fontSize: 10, textDecoration: "underline", cursor: "pointer" }}
                  >
                    Shut down
                  </button>
                </div>
                <div style={{ textAlign: "center", minWidth: 96 }}>
                  <div style={{ fontSize: 14, color: "#f7efdb" }}>{gbp(a.profit)}</div>
                  <div style={label}>{a.full ? "Full" : "Uncollected"}</div>
                  <button
                    type="button"
                    disabled={busy || a.profit <= 0 || a.city !== data.city}
                    onClick={() => act({ action: "collect", id: a.id })}
                    style={{ ...(busy || a.profit <= 0 || a.city !== data.city ? greyBtn : goldBtn), height: 22, marginTop: 4, fontSize: 11 }}
                  >
                    Collect
                  </button>
                  {a.city !== data.city && <div style={{ marginTop: 2, fontSize: 9, color: "#7d7663" }}>Be in {a.city}</div>}
                </div>
              </div>
            ))}

            <div style={{ ...card, display: "flex", alignItems: "center", gap: 8, fontSize: 12, color: "#c9bfa6" }}>
              <div style={{ flex: 1, lineHeight: 1.5 }}>
                <div>
                  Uncollected in {data.city}: <strong style={{ color: "#f7efdb" }}>{gbp(data.cityProfit)}</strong>
                </div>
                <div>
                  Nationwide: <strong style={{ color: "#f7efdb" }}>{gbp(data.totalProfit)}</strong>
                </div>
              </div>
              <button
                type="button"
                disabled={busy || data.cityProfit <= 0}
                onClick={() => act({ action: "collectAll" })}
                style={busy || data.cityProfit <= 0 ? greyBtn : goldBtn}
              >
                Collect all here
              </button>
            </div>
            <div style={{ marginTop: 6, fontSize: 10, color: "#7d7663", textAlign: "center" }}>
              Takings build up every full hour, up to 72 hours&apos; worth, and are collected in the city where the racket runs.
            </div>
          </>
        )}

        {tab === "available" && data && (
          <>
            {data.rackets.map((r) =>
              r.locked ? (
                <div key={r.key} style={{ ...card, display: "flex", gap: 8, alignItems: "center", opacity: 0.8 }}>
                  <div style={{ width: 54, flexShrink: 0, borderRadius: 8, overflow: "hidden", filter: "blur(3px) brightness(0.6)" }}>
                    <GameImage slot={`rackets/${r.key}`} width="100%" ratio={1} bare />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <strong style={{ color: "#9a917b", fontFamily: "Georgia, serif", fontSize: 13 }}>{r.name}</strong>
                    <div style={{ marginTop: 4, padding: "4px 6px", borderRadius: 6, background: "#101612", textAlign: "center", fontSize: 11, color: "#b7ad93" }}>
                      Unlock at {r.unlockRank}
                    </div>
                  </div>
                </div>
              ) : (
                <div key={r.key} style={{ ...card, display: "flex", gap: 8 }}>
                  <div style={{ width: 54, flexShrink: 0, borderRadius: 8, overflow: "hidden", alignSelf: "flex-start" }}>
                    <GameImage slot={`rackets/${r.key}`} width="100%" ratio={1} bare />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 6 }}>
                      <strong style={{ color: "#f7efdb", fontFamily: "Georgia, serif", fontSize: 13 }}>{r.name}</strong>
                      <Bolt n={r.influence} />
                    </div>
                    <div style={{ fontSize: 11, color: "#b7ad93", fontStyle: "italic", marginTop: 2, lineHeight: 1.35 }}>{r.note}</div>
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: 6 }}>
                      <span style={{ fontSize: 13, color: "#f7efdb" }}>{gbp(r.rate)}/hour</span>
                      <button
                        type="button"
                        disabled={busy || free < r.influence}
                        onClick={() => act({ action: "start", key: r.key })}
                        style={busy || free < r.influence ? greyBtn : goldBtn}
                      >
                        {free < r.influence ? "No influence" : "Start!"}
                      </button>
                    </div>
                  </div>
                </div>
              )
            )}
          </>
        )}
      </div>
    </div>
  );
}
