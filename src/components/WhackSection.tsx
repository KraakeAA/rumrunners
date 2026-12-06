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
  targetCity: string | null;
  bulletsNeeded: number | null;
};
type Statement = {
  id: string;
  victimName: string;
  city: string;
  createdAt: string;
  inEscrow: boolean;
  opened: boolean;
  killerName: string | null;
};
type Data = {
  money: number;
  city: string;
  firepower: number;
  shielded: boolean;
  shieldUntil: string | null;
  bullets: number;
  detectives: Detective[];
  hunts: Hunt[];
  statements: Statement[];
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
function span(ms: number) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h > 0 ? `${h}h ${m}m` : m > 0 ? `${m}m ${s}s` : `${s}s`;
}

export default function WhackSection({
  onCash,
  isAdmin = false
}: {
  onCash?: (money: number) => void;
  isAdmin?: boolean;
}) {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [bulletInput, setBulletInput] = useState<Record<string, string>>({});
  const [tab, setTab] = useState<"targets" | "statements">("targets");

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
    // Refresh often so the bullet cost follows any change to his armour or health, or to your gun.
    const poll = window.setInterval(() => {
      if (!document.hidden) load();
    }, 5000);
    const wake = () => {
      if (!document.hidden) load();
    };
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("focus", wake);
    return () => {
      window.clearInterval(tick);
      window.clearInterval(poll);
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("focus", wake);
    };
  }, [load]);

  async function act(body: Record<string, string | number>) {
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
      }
    } catch {
      setError("Unable to connect. Please try again.");
    }
    setBusy(false);
  }
  function huntLine(h: Hunt) {
    if (h.status === "searching") return `Searching. Report in ${span(new Date(h.foundAt).getTime() - now)}.`;
    if (h.status === "found") {
      const left = h.windowEndsAt ? new Date(h.windowEndsAt).getTime() - now : 0;
      return left > 0 ? `Found in ${h.targetCity ?? h.foundCity}. ${span(left)} left to take the shot.` : "The trail went cold.";
    }
    if (h.status === "done") return "Finished.";
    if (h.status === "failed") return "You took your shot and missed.";
    if (h.status === "lost") return "The trail was lost.";
    return "The trail went cold.";
  }

  const targets = (data?.hunts ?? []).filter(
    (h) => isAdmin
      ? h.status === "found" || h.status === "searching"
      : h.status === "found" && h.windowEndsAt && new Date(h.windowEndsAt).getTime() > now
  );
  const unopened = (data?.statements ?? []).filter((x) => !x.opened).length;
  return (
    <div style={{ width: "100%", maxWidth: 560, margin: "0 auto", minWidth: 0 }}>
      <div style={bar}>Whack</div>
      <GameImage slot="banners/whack" width="100%" ratio={1150 / 300} bare />
      <div style={{ ...card, marginTop: 0, borderTopLeftRadius: 0, borderTopRightRadius: 0, color: "#c9bfa6", fontSize: 12, lineHeight: 1.4 }}>
        Once a detective has found your man, get to his city with a gun in your hand and take your one shot before the trail goes cold.
        Pick your chance of killing him: 50%, 75%, 90% or 100%. A bigger chance costs more bullets, and none is ever certain. If he survives, the detective is gone and you must hire again. Hire detectives on the Search page.
      </div>

      {data && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 8 }}>
          <span style={chip}>📍 <strong style={{ color: "#f7efdb" }}>{data.city}</strong></span>
          <span style={chip}>🔫 Firepower <strong style={{ color: data.firepower === 0 ? "#e08f7f" : "#f7efdb" }}>{data.firepower}</strong></span>
          <span style={chip}>Bullets <strong style={{ color: "#f7efdb" }}>{data.bullets.toLocaleString("en-GB")}</strong></span>
        </div>
      )}
      {data && data.firepower === 0 && (
        <div style={{ fontSize: 11, color: "#e08f7f", marginTop: 4 }}>Equip a gun in Character before you can shoot.</div>
      )}
      {data && data.shielded && data.shieldUntil && (
        <div style={{ ...card, marginTop: 8, padding: "7px 10px", color: "#8ec9e8", fontSize: 12 }}>
          New-player protection until {new Date(data.shieldUntil).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}.
          Hiring a detective ends it.
        </div>
      )}

      {error && <p className="notice" role="alert" style={{ color: "#f09a8c" }}>{error}</p>}
      {message && <p className="notice" style={{ color: "#9be39f" }}>{message}</p>}

      <div style={{ display: "flex", gap: 0, marginTop: 10, borderRadius: 999, overflow: "hidden", border: "1px solid #6b5d3a" }}>
        {(["targets", "statements"] as const).map((t) => {
          const on = tab === t;
          return (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              style={{
                flex: 1,
                padding: "6px 4px",
                fontSize: 13,
                border: 0,
                background: on ? "linear-gradient(180deg, #8a7038, #4d3d1c)" : "#141b17",
                color: on ? "#f7efdb" : "#b7ad93",
                cursor: "pointer"
              }}
            >
              {t === "targets" ? "Targets" : `Witness statements${unopened > 0 ? ` (${unopened})` : ""}`}
            </button>
          );
        })}
      </div>

      {tab === "statements" && (
        <div>
          <div style={{ ...card, color: "#c9bfa6", fontSize: 12, lineHeight: 1.4 }}>
            When someone is gunned down in front of you, you may be asked to give a statement. Open it to see who did it,
            or leave it closed. Opening can&apos;t be undone. A closed statement can be traded through Escrow and may be worth more.
          </div>
          {!data || data.statements.length === 0 ? (
            <div style={{ ...card, color: "#c9bfa6", textAlign: "center" }}>You have no witness statements.</div>
          ) : (
            data.statements.map((x) => (
              <div key={x.id} style={card}>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span style={avatar}>{x.victimName.slice(0, 1).toUpperCase()}</span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <strong style={{ color: "#f7efdb", overflowWrap: "anywhere" }}>{x.victimName}</strong>
                    <div style={{ fontSize: 11, color: "#b7ad93" }}>
                      Gunned down in {x.city} ·{" "}
                      {new Date(x.createdAt).toLocaleString("en-GB", { timeZone: "Europe/London", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                    </div>
                  </div>
                  <span style={badge(x.opened ? "#9be39f" : "#e4c04d")}>{x.opened ? "Opened" : "Closed"}</span>
                </div>
                {x.opened ? (
                  <div style={{ marginTop: 8, color: "#f7efdb", overflowWrap: "anywhere" }}>
                    You witnessed <strong style={{ color: "#e0584f" }}>{x.killerName}</strong> shoot {x.victimName} in {x.city}.
                  </div>
                ) : x.inEscrow ? (
                  <div style={{ marginTop: 8, fontSize: 12, color: "#b7ad93" }}>In an escrow trade.</div>
                ) : (
                  <button
                    type="button"
                    className="button"
                    style={{ marginTop: 8, padding: "5px 18px", fontSize: 13, opacity: busy ? 0.55 : 1 }}
                    disabled={busy}
                    onClick={() => act({ action: "openStatement", id: x.id })}
                  >
                    Open
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {tab === "targets" && (
        <div>
          {!data || targets.length === 0 ? (
            <div style={{ ...card, color: "#c9bfa6", textAlign: "center" }}>
              No one has been found. Hire a detective on the Search page.
            </div>
          ) : (
            targets.map((h) => {
              const live = isAdmin || (h.status === "found" && h.windowEndsAt && new Date(h.windowEndsAt).getTime() > now);
              const where = h.targetCity ?? h.foundCity;
              const here = isAdmin || data.city === where;
              const state = h.status === "searching" ? "Searching" : live ? "Found" : "Cold";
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
                    {where && <span style={chip}>📍 {where}</span>}
                    <span style={{ ...chip, color: live ? "#e4c04d" : "#b7ad93" }}>⏱ {huntLine(h)}</span>
                  </div>
                  {live && !here && (
                    <div style={{ fontSize: 12, color: "#e08f7f", marginTop: 8 }}>
                      Take the railway to {where} first.
                    </div>
                  )}
                  {live && here && (
                    <div style={{ marginTop: 10 }}>
                      <div style={{ fontSize: 11, color: "#b7ad93", marginBottom: 4 }}>Chance to kill / bullets used</div>
                      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 6 }}>
                        {[50, 75, 90, 100].map((p) => {
                          const on = bulletInput[h.id] === String(p);
                          return (
                            <button
                              key={p}
                              type="button"
                              disabled={busy}
                              onClick={() => setBulletInput({ ...bulletInput, [h.id]: String(p) })}
                              style={{
                                padding: "6px 2px",
                                fontSize: 13,
                                lineHeight: 1.25,
                                borderRadius: 8,
                                border: `1px solid ${on ? "#e4c04d" : "#3d4a41"}`,
                                background: on ? "linear-gradient(180deg, #6b5526, #3d3016)" : "#101612",
                                color: on ? "#f7efdb" : "#c9bfa6",
                                cursor: "pointer"
                              }}
                            >
                              <strong>{p}%</strong>
                              <br />
                              <span style={{ fontSize: 10 }}>
                                {h.bulletsNeeded === null ? "—" : Math.max(1, Math.ceil((h.bulletsNeeded * p) / 50)).toLocaleString("en-GB")}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                      <button
                        type="button"
                        className="button"
                        style={{ width: "100%", marginTop: 8, padding: "7px 18px", fontSize: 14, opacity: busy || !bulletInput[h.id] ? 0.55 : 1 }}
                        disabled={busy || !bulletInput[h.id]}
                        onClick={() => act({ action: "shoot", id: h.id, percent: Number(bulletInput[h.id]) })}
                      >
                        Shoot
                      </button>
                      <div style={{ fontSize: 11, color: "#b7ad93", marginTop: 4, textAlign: "center" }}>
                        One shot only. The bullets are used up either way.
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
