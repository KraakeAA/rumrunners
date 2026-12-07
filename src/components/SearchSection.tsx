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
  padding: "1px 6px",
  borderRadius: 999,
  background: "#101612",
  border: "1px solid #3d4a41",
  fontSize: 10,
  color: "#c9bfa6",
  whiteSpace: "nowrap"
};
function badge(color: string): CSSProperties {
  return {
    flexShrink: 0,
    padding: "1px 8px",
    borderRadius: 999,
    fontSize: 10,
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
  height: 30,
  width: "100%",
  boxSizing: "border-box",
  padding: "0 10px",
  borderRadius: 999,
  border: "1px solid #a08340",
  background: "#0e1411",
  color: "#f7efdb",
  fontSize: 16
};
const heading: CSSProperties = {
  margin: "10px 2px 0",
  fontFamily: "Georgia, serif",
  fontSize: 13,
  color: "#f7efdb",
  display: "flex",
  alignItems: "center",
  gap: 8
};
const rule: CSSProperties = { flex: 1, height: 1, background: "rgba(247,239,219,0.35)" };

const TAB_NAMES = ["Gumshoe", "Agent", "Yard Man"];

// A 1939 detective in silhouette: 0 the gumshoe (fedora, cigarette), 1 the agent (bowler, briefcase), 2 the Yard man (trilby, collar up, badge).
function Silhouette({ n }: { n: number }) {
  const ink = "#080b09";
  return (
    <svg viewBox="0 0 100 130" width="100%" style={{ display: "block" }} aria-hidden="true">
      {n === 1 && <rect x="64" y="98" width="22" height="17" rx="2" fill={ink} stroke="#3a3019" strokeWidth="1" />}
      <path d="M26 130 L31 64 Q34 50 50 48 Q66 50 69 64 L74 130 Z" fill={ink} />
      <path d="M43 50 L50 66 L57 50 Z" fill="#3a3019" />
      <rect x="45" y="44" width="10" height="8" fill={ink} />
      <ellipse cx="50" cy="38" rx="9" ry="11" fill={ink} />
      {n === 0 && (
        <g>
          <ellipse cx="50" cy="29" rx="25" ry="5" fill={ink} />
          <path d="M35 29 Q35 9 50 9 Q65 9 65 29 Z" fill={ink} />
          <path d="M36 25 Q50 29 64 25" stroke="#3a3019" strokeWidth="2" fill="none" />
          <line x1="58" y1="45" x2="73" y2="48" stroke="#d8d0bc" strokeWidth="1.6" />
          <circle cx="74" cy="48" r="1.8" fill="#e4803a" />
        </g>
      )}
      {n === 1 && (
        <g>
          <ellipse cx="50" cy="28" rx="18" ry="3.5" fill={ink} />
          <path d="M38 28 Q38 12 50 12 Q62 12 62 28 Z" fill={ink} />
          <path d="M38 25 Q50 28 62 25" stroke="#3a3019" strokeWidth="2" fill="none" />
        </g>
      )}
      {n === 2 && (
        <g>
          <g transform="rotate(-6 50 28)">
            <ellipse cx="50" cy="28" rx="23" ry="4" fill={ink} />
            <path d="M37 28 L39 11 Q50 7 61 11 L63 28 Z" fill={ink} />
            <path d="M38 24 Q50 27 62 24" stroke="#3a3019" strokeWidth="2" fill="none" />
          </g>
          <path d="M33 66 L40 46 L50 60 Z M67 66 L60 46 L50 60 Z" fill={ink} stroke="#3a3019" strokeWidth="1" />
          <circle cx="60" cy="84" r="3" fill="#e4c04d" />
        </g>
      )}
    </svg>
  );
}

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

  // Only searches still under way: waiting for the report, or found with the shooting window open.
  const liveHunts = (data?.hunts ?? []).filter(
    (h) => h.status === "searching" || (h.status === "found" && h.windowEndsAt !== null && new Date(h.windowEndsAt).getTime() > now)
  );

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
      <GameImage slot="banners/search" width="100%" ratio={1150 / 300} bare />
      <div style={{ ...card, marginTop: 6, padding: "6px 10px", color: "#c9bfa6", fontSize: 11, lineHeight: 1.35 }}>
        Hire a detective to find a man. He reports at a random moment in his time range, then you get a short window to
        reach that city and take one shot from the Whack page. Miss, and he is gone.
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

      <div style={{ display: "flex", gap: 4, marginTop: 6 }}>
        {(data?.detectives ?? []).map((d, i) => {
          const on = chosen?.key === d.key;
          return (
            <button
              key={d.key}
              type="button"
              onClick={() => setTier(d.key)}
              aria-pressed={on}
              style={{
                flex: 1,
                minWidth: 0,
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
              {TAB_NAMES[i] ?? d.name}
            </button>
          );
        })}
      </div>

      {chosen && (
        <div
          style={{
            ...card,
            marginTop: 0,
            padding: 8,
            borderRadius: "0 0 10px 10px",
            border: "1px solid #e4c04d",
            borderTop: "none",
            background: "linear-gradient(180deg, #221c0e, #151d19)"
          }}
        >
          <div style={{ display: "flex", gap: 10 }}>
            <div
              style={{
                width: 84,
                flexShrink: 0,
                borderRadius: 8,
                overflow: "hidden",
                border: "1px solid #6b5d3a",
                background: "radial-gradient(ellipse at 50% 30%, #8a7038 0%, #3a3019 70%, #1d1809 100%)"
              }}
            >
              <Silhouette n={Math.max(0, data?.detectives.findIndex((d) => d.key === chosen.key) ?? 0)} />
            </div>
            <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column" }}>
              <strong style={{ color: "#f7efdb", fontFamily: "Georgia, serif", fontSize: 14, lineHeight: 1.2 }}>{chosen.name}</strong>
              <div style={{ fontSize: 11, fontStyle: "italic", color: "#b7ad93", marginTop: 4, lineHeight: 1.35 }}>{chosen.note}</div>
              <div style={{ marginTop: "auto", paddingTop: 6 }}>
                <span style={{ ...badge("#e4c04d"), fontSize: 12, padding: "2px 10px" }}>{gbp(chosen.price)}</span>
              </div>
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", marginTop: 8, borderTop: "1px solid #6b5d3a", borderBottom: "1px solid #6b5d3a" }}>
            <div style={{ textAlign: "center", padding: "5px 4px", borderRight: "1px solid #6b5d3a" }}>
              <div style={{ fontSize: 9, letterSpacing: 1.2, textTransform: "uppercase", color: "#b8944a" }}>Reports in</div>
              <div style={{ fontFamily: "Georgia, serif", fontSize: 13, color: "#f7efdb", marginTop: 1 }}>{rangeText(chosen.minMinutes, chosen.maxMinutes)}</div>
            </div>
            <div style={{ textAlign: "center", padding: "5px 4px" }}>
              <div style={{ fontSize: 9, letterSpacing: 1.2, textTransform: "uppercase", color: "#b8944a" }}>Time to shoot</div>
              <div style={{ fontFamily: "Georgia, serif", fontSize: 13, color: "#f7efdb", marginTop: 1 }}>{minutesText(chosen.windowMinutes)}</div>
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 8 }}>
            <input
              style={{ ...input, flex: 1, minWidth: 0, width: "auto" }}
              placeholder="Name of the man to find"
              aria-label="Target name"
              autoCapitalize="none"
              autoCorrect="off"
              value={target}
              onChange={(e) => setTarget(e.target.value)}
            />
            <button
              type="button"
              className="button"
              style={{ flexShrink: 0, padding: "4px 16px", fontSize: 13, opacity: busy || !target.trim() ? 0.55 : 1 }}
              disabled={busy || !target.trim() || (data ? data.money < chosen.price : true)}
              onClick={() => act({ action: "hire", tier: chosen.key, target: target.trim() })}
            >
              {data && data.money < chosen.price ? "Can't afford" : "Hire!"}
            </button>
          </div>
        </div>
      )}
      <div style={{ fontSize: 10, color: "#b7ad93", margin: "4px 4px 0", lineHeight: 1.35 }}>
        You will get a letter the moment he is found. The dearest detectives report sooner but leave the shortest window.
      </div>

      <div style={heading}>
        <span>Current searches</span>
        <span style={rule} />
      </div>
      {!data || liveHunts.length === 0 ? (
        <div style={{ ...card, color: "#c9bfa6", textAlign: "center" }}>You do not have any current searches.</div>
      ) : (
        liveHunts.map((h) => {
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
