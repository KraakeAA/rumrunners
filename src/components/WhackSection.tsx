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
  layered?: boolean; // his crew's walls are still standing: a shot would kill the shooter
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
type MissionTarget = {
  username: string;
  mission: number;
  title: string;
  city: string;
  here: boolean;
  hp: number;
  maxHp: number;
  bullets: number;
  health: number;
  protection: number;
};
type Data = {
  mission: MissionTarget | null;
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
const label: CSSProperties = { fontSize: 9, letterSpacing: 1.2, textTransform: "uppercase", color: "#b8944a" };
const value: CSSProperties = { fontFamily: "Georgia, serif", fontSize: 13, color: "#f7efdb", marginTop: 1 };

// If someone with no crew behind him is shot at, it is a two minute shootout. This is the answer he has ready if he is not around.
function ShootoutPref() {
  const [pref, setPref] = useState<{ mode: "run" | "fire"; pct: number } | null>(null);
  useEffect(() => {
    fetch("/api/shootout", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => d?.pref && setPref(d.pref))
      .catch(() => {});
  }, []);
  async function save(mode: "run" | "fire", pct: number) {
    setPref({ mode, pct });
    await fetch("/api/shootout", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "set", mode, pct }) }).catch(() => {});
  }
  if (!pref) return null;
  const b = (on: boolean): CSSProperties => ({
    flex: 1,
    padding: "5px 2px",
    fontSize: 11,
    borderRadius: 4,
    border: `1px solid ${on ? "#d8b45a" : "#3d4a41"}`,
    background: on ? "#3b3317" : "#0e1411",
    color: on ? "#f0d98a" : "#c9bfa6"
  });
  return (
    <div style={{ background: "#161d19", border: "1px solid #3d4a41", borderRadius: 6, padding: "6px 10px", marginTop: 6, color: "#c9bfa6", fontSize: 11, lineHeight: 1.35 }}>
      <div style={{ color: "#f7efdb", fontWeight: 700, marginBottom: 2 }}>If someone shoots at me</div>
      If you have no crew and someone fires on you, you get 2 minutes to run or fire back. Pick what happens if you're not around. Return fire needs a gun and the bullets, or you run.
      <div style={{ display: "flex", gap: 4, marginTop: 4 }}>
        <button style={b(pref.mode === "run")} onClick={() => save("run", pref.pct)}>Run</button>
        {[50, 75, 90, 100].map((c) => (
          <button key={c} style={b(pref.mode === "fire" && pref.pct === c)} onClick={() => save("fire", c)}>Fire {c}%</button>
        ))}
      </div>
    </div>
  );
}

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
      <div style={{ ...card, marginTop: 0, padding: "6px 10px", borderTopLeftRadius: 0, borderTopRightRadius: 0, color: "#c9bfa6", fontSize: 11, lineHeight: 1.35 }}>
        Once a detective has found your man, get to his city with a gun in your hand and take your one shot before the trail goes cold.
        Pick your chance of killing him: 50%, 75%, 90% or 100%. A bigger chance costs more bullets, and none is ever certain. If he survives, the detective is gone and you must hire again. Hire detectives on the Search page.
      </div>
      <ShootoutPref />

      {data && (
        <div style={{ ...card, marginTop: 6, padding: 0, display: "grid", gridTemplateColumns: "1fr 1fr 1fr" }}>
          <div style={{ textAlign: "center", padding: "5px 4px", borderRight: "1px solid #3d4a41" }}>
            <div style={label}>Location</div>
            <div style={value}>{data.city}</div>
          </div>
          <div style={{ textAlign: "center", padding: "5px 4px", borderRight: "1px solid #3d4a41" }}>
            <div style={label}>Firepower</div>
            <div style={{ ...value, color: data.firepower === 0 ? "#e08f7f" : "#f7efdb" }}>{data.firepower}</div>
          </div>
          <div style={{ textAlign: "center", padding: "5px 4px" }}>
            <div style={label}>Bullets</div>
            <div style={value}>{data.bullets.toLocaleString("en-GB")}</div>
          </div>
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

      {data?.mission && (() => {
        const t = data.mission;
        const ready = !busy && t.here && data.firepower > 0 && data.bullets >= t.bullets;
        const barBox: CSSProperties = { height: 8, borderRadius: 4, background: "#0e1411", overflow: "hidden", border: "1px solid #3d4a41", marginTop: 3 };
        return (
          <div style={{ ...card, marginTop: 8, background: "radial-gradient(circle at 50% 0%, #3a1512, #120a09)", border: "1px solid #5d2a22" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                            <span style={badge("#f09a8c")}>Mission {t.mission}</span>
              <span style={{ fontFamily: "Georgia, serif", fontSize: 14, color: "#f7efdb", minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{t.title}</span>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginTop: 8 }}>
              <a href={`/profile/${t.username}`} style={{ fontFamily: "Georgia, serif", fontSize: 14, color: "#f7efdb", fontWeight: 700 }}>
                {t.username}
              </a>
              <span style={{ color: "#f09a8c" }}>
                {t.hp} / {t.maxHp}
              </span>
            </div>
            <div style={barBox}>
              <div style={{ width: `${Math.max(0, Math.min(100, (t.hp / t.maxHp) * 100))}%`, height: "100%", background: "#b3261e" }} />
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginTop: 6 }}>
              <span>You</span>
              <span style={{ color: t.health < 30 ? "#f09a8c" : "#7fe08f" }}>{t.health} / 100</span>
            </div>
            <div style={barBox}>
              <div style={{ width: `${Math.max(0, Math.min(100, t.health))}%`, height: "100%", background: "#2f8a4a" }} />
            </div>
            <div style={{ textAlign: "center", marginTop: 10 }}>
              <button
                type="button"
                disabled={!ready}
                onClick={() => act({ action: "boss" })}
                style={{
                  padding: "7px 16px",
                  borderRadius: 8,
                  fontFamily: "Georgia, serif",
                  fontSize: 14,
                  cursor: ready ? "pointer" : "default",
                  color: ready ? "#fff" : "#8a8170",
                  background: ready ? "linear-gradient(180deg, #e0573f, #8f1d10)" : "#2a2a26",
                  border: `1px solid ${ready ? "#f08a6c" : "#3d4a41"}`
                }}
              >
                🔫 Open fire · {t.bullets.toLocaleString("en-GB")} bullets
              </button>
              <div style={{ fontSize: 11, color: "#c9a89a", marginTop: 6 }}>
                {!t.here
                  ? `${t.username} is in ${t.city}. Get there first.`
                  : data.firepower <= 0
                    ? "Equip a gun in Character first."
                    : data.bullets < t.bullets
                      ? `You need ${t.bullets} bullets a round.`
                      : `No detective needed: he's waiting for you. Protection ${t.protection} keeps you standing.`}
              </div>
            </div>
          </div>
        );
      })()}

      {error && <p className="notice" role="alert" style={{ color: "#f09a8c" }}>{error}</p>}
      {message && (
        <div
          role="status"
          style={{ ...card, marginTop: 6, padding: "6px 10px", fontSize: 11, lineHeight: 1.4, color: "#e8dfc6", borderLeft: "3px solid #b8944a" }}
        >
          {message}
        </div>
      )}

      <div style={{ display: "flex", marginTop: 10, borderBottom: "1px solid #3d4a41" }}>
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
                fontFamily: "Georgia, serif",
                fontSize: 13,
                border: 0,
                borderBottom: `2px solid ${on ? "#e4c04d" : "transparent"}`,
                marginBottom: -1,
                background: on ? "linear-gradient(180deg, rgba(138,112,56,0), rgba(138,112,56,0.25))" : "transparent",
                color: on ? "#f7efdb" : "#9a917b",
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
          <div style={{ ...card, marginTop: 6, padding: "6px 10px", color: "#c9bfa6", fontSize: 11, lineHeight: 1.35 }}>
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
            <div style={{ ...card, marginTop: 6, color: "#c9bfa6", textAlign: "center" }}>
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
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", marginTop: 8, borderTop: "1px solid #3d4a41", borderBottom: "1px solid #3d4a41" }}>
                    <div style={{ textAlign: "center", padding: "5px 4px", borderRight: "1px solid #3d4a41" }}>
                      <div style={label}>Last seen</div>
                      <div style={value}>{where ?? "Unknown"}</div>
                    </div>
                    <div style={{ textAlign: "center", padding: "5px 4px" }}>
                      <div style={label}>{h.status === "searching" ? "Report in" : "Time left"}</div>
                      <div style={{ ...value, color: live ? "#e4c04d" : "#b7ad93" }}>
                        {h.status === "searching"
                          ? span(new Date(h.foundAt).getTime() - now)
                          : h.windowEndsAt && new Date(h.windowEndsAt).getTime() > now
                            ? span(new Date(h.windowEndsAt).getTime() - now)
                            : "Gone cold"}
                      </div>
                    </div>
                  </div>
                  {live && !here && (
                    <div style={{ fontSize: 11, color: "#e08f7f", marginTop: 8, textAlign: "center" }}>
                      Take the railway to {where} first.
                    </div>
                  )}
                  {live && here && h.layered && (
                    <div style={{ marginTop: 8, padding: "6px 8px", borderRadius: 6, background: "#4a1f1a", border: "1px solid #b3403a", fontSize: 12, color: "#ffd9d2", textAlign: "center" }}>
                      His crew's layers are up. The men in front of him are still standing, so a shot at him now will kill you instead. Break the layers first.
                    </div>
                  )}
                  {live && here && (
                    <div style={{ marginTop: 10 }}>
                      <div style={{ ...label, textAlign: "center", marginBottom: 4 }}>Chance to kill / bullets used</div>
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
                        style={{ width: "100%", marginTop: 8, padding: "5px 18px", fontSize: 13, opacity: busy || !bulletInput[h.id] ? 0.55 : 1 }}
                        disabled={busy || !bulletInput[h.id]}
                        onClick={() => act({ action: "shoot", id: h.id, percent: Number(bulletInput[h.id]) })}
                      >
                        Shoot
                      </button>
                      <div style={{ fontSize: 10, color: "#b7ad93", marginTop: 4, textAlign: "center" }}>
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
