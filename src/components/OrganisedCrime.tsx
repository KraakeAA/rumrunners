"use client";

import { useCallback, useEffect, useState, type CSSProperties } from "react";
import { Banner } from "@/components/GameImage";
import { OC_CHOICES, OC_ITEMS, type OcChoice } from "@/lib/oc";

type Slot = {
  role: string;
  roleName: string;
  state: "empty" | "invited" | "selecting" | "ready";
  username: string | null;
  percent: number | null;
  choice: OcChoice | null;
  choiceLabel: string | null;
  mine: boolean;
};

type Oc = {
  id: string;
  everyoneReady: boolean;
  sharesSet: boolean;
  city: string;
  leader: string;
  isLeader: boolean;
  leaderPercent: number;
  slots: Slot[];
};

type Invite = {
  ocId: string;
  leader: string;
  city: string;
  role: string;
  roleName: string;
  percent: number | null;
};

type Car = { id: string; name: string; plate: string; tier: number };

type HistoryRow = {
  at: string;
  city: string;
  leader: string;
  roleName: string;
  percent: number;
  vault: number;
  amount: number;
};

type Data = {
  history?: HistoryRow[];
  me: { city: string; money: number; jailed: boolean };
  startCost: number;
  minRank?: number;
  rankLevel?: number;
  oc: Oc | null;
  invites: Invite[];
  cars: Car[];
};

const bar: CSSProperties = {
  padding: "3px 8px",
  fontFamily: "Georgia, serif",
  fontSize: 13,
  color: "#f7efdb",
  background: "linear-gradient(180deg, #8a7038, #4d3d1c)",
  borderTop: "1px solid #b0904a",
  borderBottom: "1px solid #b0904a",
  textShadow: "0 1px 2px #000"
};

const box: CSSProperties = {
  border: "1px solid #6b5d3a",
  background: "#1f2a25",
  padding: "6px 8px"
};

const input: CSSProperties = {
  height: 30,
  padding: "0 8px",
  border: "1px solid #a08340",
  borderRadius: 0,
  background: "#0e1411",
  color: "#f7efdb",
  fontSize: 16,
  minWidth: 0
};

const small: CSSProperties = { padding: "5px 10px", fontSize: 12, flexShrink: 0 };

const pct = (n: number | null) => (n === null ? "Not set" : `${n}%`);

const stateLabel: Record<Slot["state"], string> = {
  empty: "Open",
  invited: "Invited",
  selecting: "Selecting items",
  ready: "Ready"
};

export default function OrganisedCrimeSection() {
  const [data, setData] = useState<Data | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [good, setGood] = useState(false);
  const [names, setNames] = useState<Record<string, string>>({});
  const [shares, setShares] = useState<Record<string, string>>({});
  const [carId, setCarId] = useState("");
  const [confirmDisband, setConfirmDisband] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/game/oc", { cache: "no-store" });
      if (!r.ok) return;
      setData(await r.json());
    } catch {
      /* keep what is on screen */
    }
  }, []);

  useEffect(() => {
    load();
    const t = window.setInterval(load, 10000);
    return () => window.clearInterval(t);
  }, [load]);

  async function act(payload: Record<string, unknown>) {
    setBusy(true);
    setMessage("");
    try {
      const r = await fetch("/api/game/oc", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const j = await r.json().catch(() => ({}));
      setGood(r.ok);
      setMessage(r.ok ? String(j.message ?? "Done.") : String(j.error ?? "That did not work."));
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
        <div style={bar}>Organised Crime</div>
        <p className="flavour">Loading…</p>
      </div>
    );
  }

  const { oc, invites, cars, me } = data;
  const mySlot = oc?.slots.find((s) => s.mine);

  const subBar: CSSProperties = {
    padding: "3px 8px",
    textAlign: "center",
    fontSize: 12,
    color: "#d9c9a0",
    background: "#2a3630",
    borderTop: "1px solid #3d4a41",
    borderBottom: "1px solid #3d4a41"
  };
  const cell: CSSProperties = {
    minWidth: 0,
    display: "grid",
    gap: 3,
    alignContent: "start",
    justifyItems: "center",
    textAlign: "center",
    padding: "5px 5px 7px",
    background: "#17201c",
    border: "1px solid #3d4a41"
  };
  const cellRole: CSSProperties = { fontFamily: "Georgia, serif", fontSize: 13, color: "#d9c9a0", lineHeight: 1.2 };
  const cellName: CSSProperties = { fontSize: 14, fontWeight: 700, color: "#f7efdb", lineHeight: 1.2, overflowWrap: "anywhere" };
  const cellSmall: CSSProperties = { fontSize: 11, color: "#b7ad93", lineHeight: 1.25 };
  const cellInput: CSSProperties = { ...input, width: "100%", boxSizing: "border-box", height: 28, textAlign: "center" };

  return (
    <div style={{ width: "100%", maxWidth: 560, margin: "0 auto", minWidth: 0 }}>
      <div style={{ ...bar, textAlign: "center", fontSize: 14 }}>Organised Crime{oc ? ` · ${oc.city}` : ""}</div>

      <div style={{ marginBottom: -4 }}>
        <Banner slot="banners/organised-crime" />
      </div>

      {message && (
        <p
          className="notice"
          style={{ margin: "6px 0", color: good ? "#7fe08f" : "#f09a8c" }}
        >
          {message}
        </p>
      )}

      {/* ---------- NOT IN A TEAM ---------- */}
      {!oc && (
        <div>
          {invites.length > 0 && (
            <div style={{ ...box, marginBottom: 6 }}>
              <div style={{ fontFamily: "Georgia, serif", fontSize: 14, marginBottom: 4 }}>
                Invitations
              </div>

              {invites.map((i) => {
                const here = me.city === i.city;

                return (
                  <div
                    key={i.ocId}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      padding: "5px 0",
                      borderTop: "1px solid #2f3b34"
                    }}
                  >
                    <div style={{ flex: 1, minWidth: 0, fontSize: 12, lineHeight: 1.35 }}>
                      <strong style={{ color: "#f7efdb" }}>{i.leader}</strong> · {i.city}
                      <br />
                      <span style={{ color: "#b7ad93" }}>
                        {i.roleName} · Share: {i.percent === null ? "Not currently set" : `${i.percent}%`}
                      </span>
                      {!here && (
                        <div style={{ color: "#e08f7f" }}>Be in {i.city} to accept.</div>
                      )}
                    </div>

                    <button
                      className="button"
                      style={{ ...small, opacity: !here || busy || me.jailed ? 0.55 : 1 }}
                      disabled={!here || busy || me.jailed}
                      onClick={() => act({ action: "accept", ocId: i.ocId })}
                    >
                      Accept
                    </button>
                    <button
                      className="button secondary"
                      style={small}
                      disabled={busy}
                      onClick={() => act({ action: "decline", ocId: i.ocId })}
                    >
                      Decline
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          <div style={{ border: "1px solid #6b5d3a", background: "#1f2a25" }}>
            <div style={{ ...subBar, borderTop: 0 }}>Rob the {me.city} City Bank</div>
            <div style={{ padding: "6px 8px", fontSize: 12, color: "#d4cab2", lineHeight: 1.4, textAlign: "center" }}>
              You will need to organise a team of 4, including yourself. Your team will need to get to the bank,
              open the vault, collect the money and get away without being caught.
            </div>
            <div style={subBar}>Team</div>
            <div style={{ padding: "8px 8px 0" }}>
              <img
                src="/images/oc-car.webp"
                alt=""
                onError={(e) => {
                  const el = e.currentTarget;
                  if (!el.src.endsWith("/images/cars/ford_v8.webp")) el.src = "/images/cars/ford_v8.webp";
                }}
                style={{ display: "block", margin: "0 auto", width: "100%", maxWidth: 240, height: "auto", objectFit: "contain" }}
              />
            </div>
            <div style={{ padding: "8px", textAlign: "center", fontSize: 12, color: "#d4cab2", lineHeight: 1.5 }}>
              A leader, a weapons expert, an explosive expert and a driver.
              <br />
              1 car, 4 members
            </div>
            <div style={subBar}>Information</div>
            <div style={{ padding: "10px 8px", textAlign: "center" }}>
              <div style={{ fontSize: 12, color: "#d4cab2", lineHeight: 1.4, marginBottom: 8 }}>
                It will cost £{data.startCost.toLocaleString("en-GB")} for a safe house to plan the organised crime
                in {me.city}.
              </div>
              {(data.rankLevel ?? 99) < (data.minRank ?? 0) && (
                <div style={{ fontSize: 12, color: "#e08f7f", marginBottom: 8 }}>
                  You need to be a Crook (rank {data.minRank}) to start one.
                </div>
              )}
              <button
                className="button"
                style={{ padding: "6px 26px", fontSize: 13, opacity: busy || me.jailed || (data.rankLevel ?? 99) < (data.minRank ?? 0) ? 0.55 : 1 }}
                disabled={busy || me.jailed || (data.rankLevel ?? 99) < (data.minRank ?? 0)}
                onClick={() => act({ action: "start" })}
              >
                Do it!
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ---------- IN A TEAM ---------- */}
      {oc && (
        <div style={{ display: "grid", gap: 4 }}>
          <div style={{ border: "1px solid #6b5d3a", background: "#1f2a25" }}>
            <div style={{ ...subBar, borderTop: 0 }}>Rob the {oc.city} City Bank</div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 4, padding: 4 }}>
              {/* The leader */}
              <div style={cell}>
                <div style={cellRole}>Leader</div>
                                <div style={cellName}>{oc.leader}</div>
                <div style={{ ...cellSmall, color: "#e4c04d" }}>Share {oc.leaderPercent}%</div>
              </div>

              {oc.slots.map((s) => (
                <div key={s.role} style={cell}>
                  <div style={cellRole}>{s.roleName}</div>

                  {s.state === "empty" ? (
                    oc.isLeader ? (
                      <>
                        <input
                          aria-label={`Player to invite as ${s.roleName}`}
                          placeholder="Player name"
                          value={names[s.role] ?? ""}
                          onChange={(e) => setNames({ ...names, [s.role]: e.target.value })}
                          style={cellInput}
                        />
                        <div style={{ display: "grid", gridTemplateColumns: "44px 1fr", gap: 4, width: "100%" }}>
                          <input
                            aria-label="Share percent"
                            placeholder="%"
                            inputMode="numeric"
                            value={shares[s.role] ?? ""}
                            onChange={(e) => setShares({ ...shares, [s.role]: e.target.value.replace(/\D/g, "") })}
                            style={{ ...cellInput, paddingLeft: 2, paddingRight: 2 }}
                          />
                          <button
                            className="button"
                            style={{ ...small, padding: "4px 0", opacity: busy ? 0.55 : 1 }}
                            disabled={busy}
                            onClick={async () => {
                              await act({
                                action: "invite",
                                role: s.role,
                                username: names[s.role] ?? "",
                                percent: shares[s.role] ?? ""
                              });
                              setNames((n) => ({ ...n, [s.role]: "" }));
                            }}
                          >
                            Invite player
                          </button>
                        </div>
                      </>
                    ) : (
                      <div style={cellSmall}>Open</div>
                    )
                  ) : (
                    <>
                      <div style={cellName}>{s.username ?? "—"}</div>
                      <div style={cellSmall}>{stateLabel[s.state]}</div>
                      {s.choiceLabel && <div style={{ ...cellSmall, color: "#7fe08f" }}>{s.choiceLabel}</div>}
                      <div style={{ ...cellSmall, color: "#e4c04d" }}>Share {pct(s.percent)}</div>

                      {oc.isLeader && (
                        <>
                          <div style={{ display: "grid", gridTemplateColumns: "44px 1fr", gap: 4, width: "100%" }}>
                            <input
                              aria-label={`Share for ${s.roleName}`}
                              placeholder={s.percent === null ? "%" : String(s.percent)}
                              inputMode="numeric"
                              value={shares[s.role] ?? ""}
                              onChange={(e) => setShares({ ...shares, [s.role]: e.target.value.replace(/\D/g, "") })}
                              style={{ ...cellInput, paddingLeft: 2, paddingRight: 2 }}
                            />
                            <button
                              className="button secondary"
                              style={{ ...small, padding: "4px 0" }}
                              disabled={busy || (shares[s.role] ?? "") === ""}
                              onClick={async () => {
                                await act({ action: "percent", role: s.role, percent: shares[s.role] ?? "" });
                                setShares((n) => ({ ...n, [s.role]: "" }));
                              }}
                            >
                              Set share
                            </button>
                          </div>
                          <button
                            className="button secondary"
                            style={{ ...small, width: "100%", padding: "4px 0" }}
                            disabled={busy}
                            onClick={() => act({ action: "kick", role: s.role })}
                          >
                            {s.state === "invited" ? "Withdraw" : "Kick"}
                          </button>
                        </>
                      )}
                    </>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* ---------- MY ITEMS ---------- */}
          {mySlot && (
            <div style={box}>
              <div style={{ fontFamily: "Georgia, serif", fontSize: 14, marginBottom: 6 }}>
                {mySlot.state === "ready" ? "Your choice" : "Select your items"}
              </div>

              {mySlot.role === "driver" ? (
                cars.length === 0 && mySlot.state !== "ready" ? (
                  <p style={{ margin: 0, fontSize: 12, color: "#e08f7f" }}>
                    You have no undamaged car free to use. Damaged cars can&apos;t be
                    driven on a job. Repair them on the Auto Theft page, or steal another.
                  </p>
                ) : (
                  <div style={{ display: "flex", gap: 6 }}>
                    <select
                      aria-label="Car"
                      value={carId}
                      onChange={(e) => setCarId(e.target.value)}
                      style={{ ...input, flex: 1 }}
                    >
                      <option value="">Choose a car…</option>
                      {cars.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}{c.plate ? ` (${c.plate})` : ""}
                        </option>
                      ))}
                    </select>
                    <button
                      className="button"
                      style={{ ...small, opacity: !carId || busy ? 0.55 : 1 }}
                      disabled={!carId || busy}
                      onClick={() => act({ action: "choose", carId })}
                    >
                      Confirm
                    </button>
                  </div>
                )
              ) : (
                <div style={{ display: "grid", gap: 4 }}>
                  {OC_CHOICES.map((c) => {
                    const label = OC_ITEMS[mySlot.role as "weapons" | "explosives"][c];
                    const picked = mySlot.choice === c;

                    return (
                      <button
                        key={c}
                        className="button"
                        disabled={busy}
                        onClick={() => act({ action: "choose", choice: c })}
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          padding: "7px 10px",
                          fontSize: 13,
                          textAlign: "left",
                          borderColor: picked ? "#7fe08f" : undefined
                        }}
                      >
                        <span>{label}</span>
                        <span style={{ color: picked ? "#7fe08f" : "#b7ad93", textTransform: "capitalize" }}>
                          {picked ? "Chosen" : c}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {oc.isLeader && (
            <div style={box}>
              <button
                className="button"
                style={{
                  width: "100%",
                  padding: "8px 0",
                  fontSize: 14,
                  opacity: busy || !oc.everyoneReady || !oc.sharesSet ? 0.55 : 1
                }}
                disabled={busy || !oc.everyoneReady || !oc.sharesSet}
                onClick={() => act({ action: "commit" })}
              >
                Commit OC
              </button>
              {(!oc.everyoneReady || !oc.sharesSet) && (
                <div style={{ marginTop: 4, fontSize: 11, color: "#b7ad93", textAlign: "center" }}>
                  {!oc.everyoneReady
                    ? "Everyone has to be ready before you can commit."
                    : "Set a share for every team member first."}
                </div>
              )}
            </div>
          )}

          <div style={box}>
            {oc.isLeader ? (
              confirmDisband ? (
                <div style={{ display: "grid", gap: 6 }}>
                  <div style={{ fontSize: 12, color: "#f0c2b8", textAlign: "center", lineHeight: 1.4 }}>
                    Disband the team? Everyone is sent home and the start fee is not refunded.
                  </div>
                  <div style={{ display: "flex", gap: 6 }}>
                    <button
                      className="button"
                      style={{ ...small, flex: 1, padding: "8px 0", opacity: busy ? 0.55 : 1 }}
                      disabled={busy}
                      onClick={() => {
                        setConfirmDisband(false);
                        act({ action: "disband" });
                      }}
                    >
                      Yes, disband
                    </button>
                    <button
                      className="button secondary"
                      style={{ ...small, flex: 1, padding: "8px 0" }}
                      disabled={busy}
                      onClick={() => setConfirmDisband(false)}
                    >
                      Keep team
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  className="button secondary"
                  style={{ width: "100%", padding: "8px 0", fontSize: 13 }}
                  disabled={busy}
                  onClick={() => setConfirmDisband(true)}
                >
                  Disband team
                </button>
              )
            ) : (
              <button
                className="button secondary"
                style={{ width: "100%", padding: "8px 0", fontSize: 13 }}
                disabled={busy}
                onClick={() => act({ action: "leave" })}
              >
                Leave team
              </button>
            )}
          </div>
        </div>
      )}

      <div style={{ ...bar, textAlign: "center", marginTop: 8 }}>Recent organised crimes</div>
      <div style={{ border: "1px solid #6b5d3a", borderTop: 0, fontSize: 11 }}>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "36% 1fr 30%",
            gap: 4,
            padding: "3px 8px",
            background: "#2a382f",
            borderBottom: "1px solid #6b5d3a",
            color: "#d9c9a0"
          }}
        >
          <span>Date</span>
          <span style={{ textAlign: "center" }}>Location</span>
          <span style={{ textAlign: "right" }}>Returns</span>
        </div>
        {(data.history ?? []).length === 0 && (
          <div style={{ padding: 8, textAlign: "center", fontSize: 12, color: "#b7ad93", background: "#222e27" }}>
            No organised crimes yet.
          </div>
        )}
        {(data.history ?? []).map((h, i) => (
          <div
            key={i}
            style={{
              display: "grid",
              gridTemplateColumns: "36% 1fr 30%",
              gap: 4,
              padding: "3px 8px",
              background: "#222e27",
              borderTop: "1px solid #2b3630",
              color: "#f1e8d3"
            }}
          >
            <span>
              {new Date(h.at).toLocaleString("en-GB", {
                timeZone: "Europe/London",
                day: "numeric",
                month: "short",
                hour: "2-digit",
                minute: "2-digit"
              })}
            </span>
            <span style={{ textAlign: "center" }}>{h.city}</span>
            <span style={{ textAlign: "right", color: "#7fe08f" }}>£{h.amount.toLocaleString("en-GB")}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
