"use client";

import { useCallback, useEffect, useState, type CSSProperties } from "react";
import { GameImage } from "@/components/GameImage";

type Detective = { key: string; name: string; note: string; price: number; minMinutes: number; maxMinutes: number; windowMinutes: number };
type Hunt = {
  id: string;
  targetName: string;
  tier: string;
  status: string;
  foundAt: string;
  foundCity: string | null;
  windowEndsAt: string | null;
  shots: number;
};
type Data = {
  money: number;
  city: string;
  firepower: number;
  shielded: boolean;
  shieldUntil: string | null;
  detectives: Detective[];
  hunts: Hunt[];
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
  marginTop: 8,
  padding: 10,
  borderRadius: 10,
  border: "1px solid #3d4a41",
  background: "linear-gradient(180deg, #1d2823, #151d19)",
  boxShadow: "0 2px 6px rgba(0,0,0,0.45)",
  fontSize: 13
};
const chip: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: 4,
  padding: "2px 8px",
  borderRadius: 999,
  background: "#101612",
  border: "1px solid #3d4a41",
  fontSize: 11,
  color: "#c9bfa6",
  whiteSpace: "nowrap"
};
function badge(color: string): CSSProperties {
  return {
    flexShrink: 0,
    padding: "2px 9px",
    borderRadius: 999,
    fontSize: 11,
    fontWeight: 700,
    color,
    background: "rgba(0,0,0,0.35)",
    border: `1px solid ${color}`
  };
}
const avatar: CSSProperties = {
  width: 34,
  height: 34,
  flexShrink: 0,
  display: "grid",
  placeItems: "center",
  borderRadius: "50%",
  fontFamily: "Georgia, serif",
  fontSize: 17,
  color: "#d2b783",
  background: "#0e1411",
  border: "1px solid #6b5d3a"
};
const input: CSSProperties = {
  height: 36,
  width: "100%",
  boxSizing: "border-box",
  padding: "0 12px",
  borderRadius: 999,
  border: "1px solid #a08340",
  background: "#0e1411",
  color: "#f7efdb",
  fontSize: 16
};
const heading: CSSProperties = {
  margin: "12px 2px 0",
  fontFamily: "Georgia, serif",
  fontSize: 14,
  color: "#f7efdb",
  display: "flex",
  alignItems: "center",
  gap: 8
};
const rule: CSSProperties = { flex: 1, height: 1, background: "rgba(247,239,219,0.35)" };

function span(ms: number) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h > 0 ? `${h}h ${m}m` : m > 0 ? `${m}m ${s}s` : `${s}s`;
}

const minutesText = (m: number) => (m >= 60 ? `${Math.round((m / 60) * 10) / 10} hour${m === 60 ? "" : "s"}` : `${m} minutes`);
const rangeText = (lo: number, hi: number) =>
  lo >= 60 ? `${Math.round((lo / 60) * 10) / 10}-${Math.round((hi / 60) * 10) / 10} hours` : `${lo}-${hi} minutes`;

export default function SearchSection({
  onCash
}: {
  onCash?: (money: number) => void;
}) {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [target, setTarget] = useState("");
  const [tier, setTier] = useState("");
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/whack", { cache: "no-store" });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(String(d.error ?? "The detectives could not be reached."));
        return;
      }
      setData(d);
    } catch {
      setError("Unable to connect. Please try again.");
    }
  }, []);

  useEffect(() => {
    load();
    const tick = window.setInterval(() => setNow(Date.now()), 1000);
    const poll = window.setInterval(load, 30000);
    return () => {
      window.clearInterval(tick);
      window.clearInterval(poll);
    };
  }, [load]);

  async function act(body: Record<string, string>) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const res = await fetch("/api/whack", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body)
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(String(d.error ?? "That could not be completed."));
        load();
      } else {
        setData(d);
        setMessage(String(d.message ?? ""));
        if (typeof d.money === "number") onCash?.(d.money);
        if (body.action === "hire") setTarget("");
      }
    } catch {
      setError("Unable to connect. Please try again.");
    }
    setBusy(false);
  }

  const chosen = data?.detectives.find((d) => d.key === tier) ?? data?.detectives[0];

  function huntLine(h: Hunt) {
    if (h.status === "searching") return `Searching. Report in ${span(new Date(h.foundAt).getTime() - now)}.`;
    if (h.status === "found") {
      const left = h.windowEndsAt ? new Date(h.windowEndsAt).getTime() - now : 0;
      return left > 0 ? `Found in ${h.foundCity}. ${span(left)} left to take the shot.` : "The trail went cold.";
    }
    if (h.status === "done") return "Finished.";
    if (h.status === "failed") return "You took your shot and missed. The detective has gone.";
    if (h.status === "lost") return "The trail was lost.";
    return "The trail went cold.";
  }

  return (
    <div style={{ width: "100%", maxWidth: 560, margin: "0 auto", minWidth: 0 }}>
      <div style={bar}>Search</div>
      <div style={{ ...card, marginTop: 0, borderTopLeftRadius: 0, borderTopRightRadius: 0, color: "#c9bfa6", fontSize: 12, lineHeight: 1.4 }}>
        Hire a detective to find a man. He will report at a random moment inside his time range. When he does, you get a
        short window to reach that city and take one shot from the Whack page. Miss, and the detective is gone.
      </div>

      {data && data.shielded && data.shieldUntil && (
        <div style={{ ...card, marginTop: 8, padding: "7px 10px", color: "#8ec9e8", fontSize: 12 }}>
          New-player protection until {new Date(data.shieldUntil).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}.
          Hiring a detective ends it.
        </div>
      )}

      {error && <p className="notice" role="alert" style={{ color: "#f09a8c" }}>{error}</p>}
      {message && <p className="notice" style={{ color: "#9be39f" }}>{message}</p>}

      <div style={heading}>
        <span>Private investigators</span>
        <span style={rule} />
      </div>

      <div style={{ ...card, display: "flex", gap: 10, alignItems: "center" }}>
        <div style={{ width: 54, flexShrink: 0, borderRadius: 8, overflow: "hidden", border: "1px solid #6b5d3a" }}>
          <GameImage slot="search/investigator" width={54} ratio={1} />
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 11, color: "#b7ad93", marginBottom: 4 }}>Who are you looking for?</div>
          <input
            style={input}
            placeholder="Name of the man to find"
            aria-label="Target name"
            autoCapitalize="none"
            autoCorrect="off"
            value={target}
            onChange={(e) => setTarget(e.target.value)}
          />
        </div>
      </div>

      {(data?.detectives ?? []).map((d) => {
        const on = chosen?.key === d.key;
        return (
          <button
            key={d.key}
            type="button"
            onClick={() => setTier(d.key)}
            aria-pressed={on}
            style={{
              ...card,
              display: "block",
              width: "100%",
              textAlign: "left",
              color: "#f1e8d3",
              cursor: "pointer",
              border: `1px solid ${on ? "#e4c04d" : "#3d4a41"}`,
              background: on ? "linear-gradient(180deg, #3a3019, #221c0e)" : card.background
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span aria-hidden="true" style={{ ...avatar, width: 22, height: 22, fontSize: 12, borderColor: on ? "#e4c04d" : "#6b5d3a", color: on ? "#e4c04d" : "#6b5d3a" }}>
                {on ? "✓" : ""}
              </span>
              <strong style={{ flex: 1, minWidth: 0, color: "#f7efdb", fontSize: 14 }}>{d.name}</strong>
              <span style={badge("#e4c04d")}>{gbp(d.price)}</span>
            </div>
            <div style={{ fontSize: 11, color: "#b7ad93", marginTop: 6 }}>{d.note}</div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 6 }}>
              <span style={chip}>⏱ Reports in {rangeText(d.minMinutes, d.maxMinutes)}</span>
              <span style={chip}>🎯 {minutesText(d.windowMinutes)} to shoot</span>
            </div>
          </button>
        );
      })}

      <div style={{ ...card, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
        <span>
          Total cost: <strong style={{ color: "#e4c04d" }}>{chosen ? gbp(chosen.price) : "£0"}</strong>
        </span>
        <button
          type="button"
          className="button"
          style={{ padding: "6px 22px", fontSize: 14, opacity: busy || !target.trim() || !chosen ? 0.55 : 1 }}
          disabled={busy || !target.trim() || !chosen || (data && chosen ? data.money < chosen.price : true)}
          onClick={() => chosen && act({ action: "hire", tier: chosen.key, target: target.trim() })}
        >
          {data && chosen && data.money < chosen.price ? "Can't afford" : "Hire!"}
        </button>
      </div>
      <div style={{ fontSize: 11, color: "#b7ad93", margin: "6px 4px 0", lineHeight: 1.35 }}>
        You will get a letter the moment he is found. The dearest detectives report sooner but leave the shortest window.
      </div>

      <div style={heading}>
        <span>Current searches</span>
        <span style={rule} />
      </div>
      {!data || data.hunts.length === 0 ? (
        <div style={{ ...card, color: "#c9bfa6", textAlign: "center" }}>You do not have any current searches.</div>
      ) : (
        data.hunts.map((h) => {
          const live = h.status === "found" && h.windowEndsAt && new Date(h.windowEndsAt).getTime() > now;
          const state = h.status === "searching" ? "Searching" : live ? "Found" : h.status === "done" ? "Finished" : "Cold";
          const stateColor = h.status === "searching" ? "#8ec9e8" : live ? "#7fe08f" : "#b7ad93";
          return (
            <div key={h.id} style={{ ...card, borderColor: live ? "#5d7a4a" : "#3d4a41" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span style={avatar}>{h.targetName.slice(0, 1).toUpperCase()}</span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <strong style={{ color: "#f7efdb", fontSize: 14, overflowWrap: "anywhere" }}>{h.targetName}</strong>
                  <div style={{ fontSize: 11, color: "#b7ad93" }}>{h.tier}</div>
                </div>
                <span style={badge(stateColor)}>{state}</span>
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 8 }}>
                <span style={{ ...chip, color: live ? "#e4c04d" : "#b7ad93" }}>⏱ {huntLine(h)}</span>
              </div>
              {live && (
                <div style={{ fontSize: 12, color: "#9be39f", marginTop: 8 }}>
                  Found. Go to Whack to take the shot.
                </div>
              )}
            </div>
          );
        })
      )}
    </div>
  );
}
