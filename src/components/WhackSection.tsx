"use client";

import { useCallback, useEffect, useState, type CSSProperties } from "react";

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
const box: CSSProperties = { border: "1px solid #6b5d3a", background: "#1f2a25", padding: "7px 9px", fontSize: 13 };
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
    return (
    <div style={{ width: "100%", maxWidth: 560, margin: "0 auto", minWidth: 0 }}>
      <div style={bar}>Whack</div>
      <div style={{ ...box, borderTop: 0, color: "#c9bfa6", fontSize: 12 }}>
        Once a detective has found your man, get to his city with a gun in your hand and take your one shot before the trail goes cold.
        You choose your chance of killing him: 50%, 75%, 90% or 100%. A bigger chance costs more bullets, and none of them is ever certain. If he survives, the detective is gone and you must hire again. Hire detectives on the Search page.
      </div>

      {data && (
        <div style={{ ...box, borderTop: 0, display: "grid", gap: 2 }}>
          <span>You are in <strong>{data.city}</strong>. Firepower <strong>{data.firepower}</strong>
            {data.firepower === 0 ? " (equip a gun in Character)" : ""}. Bullets <strong>{data.bullets.toLocaleString("en-GB")}</strong>.</span>
          {data.shielded && data.shieldUntil && (
            <span style={{ color: "#8ec9e8" }}>
              New-player protection until {new Date(data.shieldUntil).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}.
              Hiring a detective ends it.
            </span>
          )}
        </div>
      )}

      {error && <p className="notice" role="alert" style={{ color: "#f09a8c" }}>{error}</p>}
      {message && <p className="notice" style={{ color: "#9be39f" }}>{message}</p>}

      <div style={{ display: "flex", gap: 4, marginTop: 8 }}>
        {(["targets", "statements"] as const).map((t) => {
          const on = tab === t;
          const unopened = (data?.statements ?? []).filter((x) => !x.opened).length;
          return (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              style={{
                flex: 1,
                padding: "6px 4px",
                fontSize: 13,
                border: on ? "1px solid #f0dfa8" : "1px solid #6b5d3a",
                background: on ? "linear-gradient(180deg, #8a7038, #4d3d1c)" : "#1a221e",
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
        <div style={{ marginTop: 6 }}>
          <div style={bar}>Witness statements</div>
          <div style={{ ...box, borderTop: 0, color: "#c9bfa6", fontSize: 12 }}>
            When someone is gunned down in front of you, you may be asked to give a statement. Open it to see who did it,
            or leave it closed. Opening can&apos;t be undone. A closed statement can be traded through Escrow and may be worth more.
          </div>
          {!data || data.statements.length === 0 ? (
            <div style={{ ...box, borderTop: 0, color: "#c9bfa6" }}>You have no witness statements.</div>
          ) : (
            data.statements.map((x) => (
              <div key={x.id} style={{ ...box, borderTop: 0 }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                  <strong style={{ overflowWrap: "anywhere" }}>{x.victimName}</strong>
                  <span style={{ fontSize: 11, color: x.opened ? "#9be39f" : "#e4c04d", flexShrink: 0 }}>
                    {x.opened ? "Opened" : "Closed"}
                  </span>
                </div>
                <div style={{ fontSize: 12, color: "#b7ad93" }}>
                  Gunned down in {x.city} ·{" "}
                  {new Date(x.createdAt).toLocaleString("en-GB", { timeZone: "Europe/London", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                </div>
                {x.opened ? (
                  <div style={{ marginTop: 4, color: "#f7efdb", overflowWrap: "anywhere" }}>
                    You witnessed <strong style={{ color: "#e0584f" }}>{x.killerName}</strong> shoot {x.victimName} in {x.city}.
                  </div>
                ) : x.inEscrow ? (
                  <div style={{ marginTop: 4, fontSize: 12, color: "#b7ad93" }}>In an escrow trade.</div>
                ) : (
                  <button
                    type="button"
                    className="button"
                    style={{ marginTop: 6, padding: "5px 18px", fontSize: 13, opacity: busy ? 0.55 : 1 }}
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
      <div style={{ marginTop: 8 }}>
        <div style={bar}>Targets found</div>
        {!data || targets.length === 0 ? (
          <div style={{ ...box, borderTop: 0, color: "#c9bfa6" }}>
            No one has been found. Hire a detective on the Search page.
          </div>
        ) : (
          targets.map((h) => {
            const live = isAdmin || (h.status === "found" && h.windowEndsAt && new Date(h.windowEndsAt).getTime() > now);
            const where = h.targetCity ?? h.foundCity;
            const here = isAdmin || data.city === where;
            return (
              <div key={h.id} style={{ ...box, borderTop: 0 }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                  <strong>{h.targetName}</strong>
                  <span style={{ fontSize: 11, color: "#b7ad93" }}>{h.tier}</span>
                </div>
                <div style={{ fontSize: 12, color: live ? "#e4c04d" : "#b7ad93" }}>{huntLine(h)}</div>
                {live && !here && (
                  <div style={{ fontSize: 12, color: "#e08f7f", marginTop: 3 }}>
                    Take the railway to {where} first.
                  </div>
                )}
                {live && here && (
                  <div style={{ marginTop: 6 }}>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 4 }}>
                      {[50, 75, 90, 100].map((p) => {
                        const on = bulletInput[h.id] === String(p);
                        return (
                          <button
                            key={p}
                            type="button"
                            disabled={busy}
                            onClick={() => setBulletInput({ ...bulletInput, [h.id]: String(p) })}
                            style={{
                              padding: "4px 2px",
                              fontSize: 12,
                              lineHeight: 1.25,
                              border: `1px solid ${on ? "#e4c04d" : "#6b5d3a"}`,
                              background: on ? "#4d3d1c" : "#17201c",
                              color: on ? "#f7efdb" : "#c9bfa6",
                              cursor: "pointer"
                            }}
                          >
                            <strong>{p}%</strong>
                            <br />
                            <span style={{ fontSize: 10 }}>
                              {h.bulletsNeeded === null ? "—" : Math.max(1, Math.ceil((h.bulletsNeeded * p) / 100)).toLocaleString("en-GB")}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                    <div style={{ display: "flex", justifyContent: "center", marginTop: 6 }}>
                      <button
                        type="button"
                        className="button"
                        style={{ padding: "5px 18px", fontSize: 13, opacity: busy || !bulletInput[h.id] ? 0.55 : 1 }}
                        disabled={busy || !bulletInput[h.id]}
                        onClick={() => act({ action: "shoot", id: h.id, percent: Number(bulletInput[h.id]) })}
                      >
                        Shoot
                      </button>
                    </div>
                    <div style={{ fontSize: 11, color: "#b7ad93", marginTop: 3 }}>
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
