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
type SpyMan = { name: string; status: "standing" | "down" | "dead" };
type SpyWall = { key: string; label: string; open: boolean; men: SpyMan[] };
type CrewSpyRow = {
  id: string;
  crewName: string;
  status: string;
  reportAt: string;
  windowEndsAt: string | null;
  report: { crewName: string; state: "off" | "warming" | "up"; walls: SpyWall[]; next: string } | null;
};
type CrewSpyInfo = { name: string; note: string; price: number; minMinutes: number; maxMinutes: number; windowMinutes: number };
type Data = {
  crewSpy?: CrewSpyInfo;
  crewSpies?: CrewSpyRow[];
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

const SLOTS = ["search/gumshoe", "search/agent", "search/yardman"];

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
  const [crewName, setCrewName] = useState("");
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() => Date.now());
    // /search?target=Name fills in the man to look for.
  useEffect(() => {
    const who = new URLSearchParams(window.location.search).get("target");
    if (who) setTarget(who.slice(0, 40));
  }, []);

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
        if (body.action === "hire" || body.action === "hireall") setTarget("");
        if (body.action === "spyhire") setCrewName("");
      }
    } catch {
      setError("Unable to connect. Please try again.");
    }
    setBusy(false);
  }

  // Which detectives are already working on the man typed in, so the buttons only offer what is left.
  const typed = target.trim().toLowerCase();
  const busyTiers = new Set(
    (data?.hunts ?? [])
      .filter(
        (h) =>
          typed !== "" &&
          h.targetName.toLowerCase() === typed &&
          (h.status === "searching" || (h.status === "found" && h.windowEndsAt !== null && new Date(h.windowEndsAt).getTime() > now))
      )
      .map((h) => h.tier)
  );
  const remaining = (data?.detectives ?? []).filter((d) => !busyTiers.has(d.key));
  const allCost = remaining.reduce((sum, d) => sum + d.price, 0);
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
    if (h.status === "cancelled") return "You called off the search.";
    return "The trail went cold.";
  }

  return (
    <div style={{ width: "100%", maxWidth: 560, margin: "0 auto", minWidth: 0 }}>
      <div style={bar}>Search</div>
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
      {message && (
        <div
          role="status"
          style={{
            ...card,
            marginTop: 6,
            padding: "6px 10px",
            fontSize: 11,
            lineHeight: 1.4,
            color: "#e8dfc6",
            borderLeft: "3px solid #b8944a"
          }}
        >
          {message}
        </div>
      )}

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
            <div style={{ width: 96, flexShrink: 0, borderRadius: 8, overflow: "hidden" }}>
              <GameImage slot={SLOTS[Math.max(0, data?.detectives.findIndex((d) => d.key === chosen.key) ?? 0)] ?? SLOTS[0]} width="100%" ratio={3 / 4} bare />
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
              disabled={busy || !target.trim() || busyTiers.has(chosen.key) || (data ? data.money < chosen.price : true)}
              onClick={() => act({ action: "hire", tier: chosen.key, target: target.trim() })}
            >
              {busyTiers.has(chosen.key) ? "On him" : data && data.money < chosen.price ? "Can't afford" : "Hire!"}
            </button>
          </div>
          {data && data.detectives.length > 1 && (
            <button
              type="button"
              className="button"
              style={{ width: "100%", marginTop: 6, padding: "4px 16px", fontSize: 13, opacity: busy || !target.trim() || remaining.length === 0 || data.money < allCost ? 0.55 : 1 }}
              disabled={busy || !target.trim() || remaining.length === 0 || data.money < allCost}
              onClick={() => act({ action: "hireall", target: target.trim() })}
            >
              {remaining.length === 0
                ? "All three are already on him"
                : data.money < allCost
                  ? "Can't afford them"
                  : remaining.length === data.detectives.length
                    ? `Hire all three · ${gbp(allCost)}`
                    : `Hire the other ${remaining.length === 1 ? "one" : remaining.length} · ${gbp(allCost)}`}
            </button>
          )}
        </div>
      )}
      <div style={{ fontSize: 10, color: "#b7ad93", margin: "4px 4px 0", lineHeight: 1.35 }}>
        You will get a letter the moment he is found. The dearest detectives report sooner but leave the shortest window.
      </div>

      {data?.crewSpy && (
        <>
          <div style={heading}>
            <span>Crew investigator</span>
            <span style={rule} />
          </div>
          <div style={{ ...card, marginTop: 6, padding: 8, border: "1px solid #a08340" }}>
            <div style={{ fontSize: 11, color: "#c9bfa6", lineHeight: 1.35 }}>
              Shoot a man whose crew&apos;s layers are still up and the bullet kills you instead. {data.crewSpy.note} Reports in{" "}
              {rangeText(data.crewSpy.minMinutes, data.crewSpy.maxMinutes)}, then stays open for {minutesText(data.crewSpy.windowMinutes)}.
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 8 }}>
              <input
                style={{ ...input, flex: 1, minWidth: 0, width: "auto" }}
                placeholder="Name of the crew"
                aria-label="Crew name"
                autoCapitalize="none"
                autoCorrect="off"
                value={crewName}
                onChange={(e) => setCrewName(e.target.value)}
              />
              <button
                type="button"
                className="button"
                style={{ flexShrink: 0, padding: "4px 14px", fontSize: 13, opacity: busy || !crewName.trim() ? 0.55 : 1 }}
                disabled={busy || !crewName.trim() || data.money < data.crewSpy.price}
                onClick={() => act({ action: "spyhire", crew: crewName.trim() })}
              >
                {data.money < data.crewSpy.price ? "Can't afford" : `Hire · ${gbp(data.crewSpy.price)}`}
              </button>
            </div>
          </div>
          {(data.crewSpies ?? []).map((c) => {
            const waiting = c.status === "searching";
            return (
              <div key={c.id} style={{ ...card, marginTop: 4, padding: "6px 8px", borderRadius: 8, borderColor: waiting ? "#3d4a41" : "#5d7a4a" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <strong style={{ color: "#f7efdb", fontSize: 12, overflowWrap: "anywhere", minWidth: 0, flex: 1 }}>{c.crewName}</strong>
                  <span style={{ fontSize: 10, color: waiting ? "#b7ad93" : "#e4c04d" }}>
                    ⏱ {waiting ? `Report in ${span(new Date(c.reportAt).getTime() - now)}` : `Open for ${span((c.windowEndsAt ? new Date(c.windowEndsAt).getTime() : 0) - now)}`}
                  </span>
                  {waiting && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        if (window.confirm(`Call off the investigator on ${c.crewName}? You will not get your money back.`)) act({ action: "spycancel", id: c.id });
                      }}
                      style={{ ...badge("#e0a39a"), fontSize: 10, padding: "1px 9px", cursor: "pointer", background: "transparent", opacity: busy ? 0.55 : 1 }}
                    >
                      Cancel
                    </button>
                  )}
                </div>
                {c.report && (
                  <div style={{ marginTop: 6 }}>
                    <div style={{ fontSize: 11, color: "#f7efdb", lineHeight: 1.35 }}>{c.report.next}</div>
                    {c.report.state === "up" &&
                      c.report.walls.map((w, i) => (
                        <div key={w.key} style={{ marginTop: 5, paddingTop: 4, borderTop: "1px solid #2f3b34" }}>
                          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                            <span style={{ fontSize: 11, color: "#f7efdb", fontFamily: "Georgia, serif" }}>
                              {i + 1}. {w.label}
                            </span>
                            <span style={{ ...badge(w.open ? "#7fe08f" : "#e5483b"), fontSize: 9, padding: "0 7px" }}>{w.open ? "CAN BE SHOT" : "LOCKED"}</span>
                          </div>
                          <div style={{ fontSize: 11, marginTop: 2, lineHeight: 1.5, overflowWrap: "anywhere" }}>
                            {w.men.length === 0 && <span style={{ color: "#8f8873" }}>Nobody</span>}
                            {w.men.map((m, j) => (
                              <span key={m.name} style={{ color: m.status === "standing" ? "#e4c04d" : "#8f8873", textDecoration: m.status === "dead" ? "line-through" : "none" }}>
                                {j > 0 ? ", " : ""}
                                {m.name}
                                {m.status === "standing" ? "" : m.status === "dead" ? " (dead)" : " (not holding)"}
                              </span>
                            ))}
                          </div>
                        </div>
                      ))}
                  </div>
                )}
              </div>
            );
          })}
        </>
      )}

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
            <div key={h.id} style={{ ...card, marginTop: 4, padding: "5px 8px", borderRadius: 8, borderColor: live ? "#5d7a4a" : "#3d4a41" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <strong style={{ color: "#f7efdb", fontSize: 12, overflowWrap: "anywhere", minWidth: 0 }}>{h.targetName}</strong>
                <span style={{ fontSize: 10, color: "#b7ad93", flex: 1, minWidth: 0 }}>{h.tier}</span>
                <span style={{ ...badge(stateColor), fontSize: 10, padding: "1px 9px", minWidth: 54, textAlign: "center", boxSizing: "border-box" }}>{state}</span>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 3 }}>
                <span style={{ flex: 1, minWidth: 0, fontSize: 10, color: live ? "#e4c04d" : "#b7ad93", lineHeight: 1.25 }}>
                  ⏱ {huntLine(h)}
                </span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    if (window.confirm(`Call off the search for ${h.targetName}? You will not get your money back.`)) act({ action: "cancel", id: h.id });
                  }}
                  style={{ ...badge("#e0a39a"), fontSize: 10, padding: "1px 9px", minWidth: 54, textAlign: "center", boxSizing: "border-box", cursor: "pointer", background: "transparent", opacity: busy ? 0.55 : 1 }}
                >
                  Cancel
                </button>
              </div>
            </div>
          );
        })
      )}
    </div>
  );
}
