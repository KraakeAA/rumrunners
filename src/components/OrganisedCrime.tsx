"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { OC_CHOICES, OC_ITEMS, OC_ROLES, ocCost, ocOdds, type OcRole } from "@/lib/oc";

// A player's name as a link to their profile.
function NameLink({ name }: { name: string | null }) {
  if (!name) return <>—</>;
  return (
    <a href={`/profile/${encodeURIComponent(name)}`} style={{ color: "inherit", textDecoration: "underline" }}>
      {name}
    </a>
  );
}

type Slot = {
  role: string;
  position?: string;
  roleName: string;
  state: "empty" | "invited" | "selecting" | "ready";
  username: string | null;
  percent: number | null;
  choice: string | null;
  choiceLabel: string | null;
  carKey?: string | null;
  odds?: number;
  mine: boolean;
};

type Oc = {
  id: string;
  everyoneReady: boolean;
  comboOk?: boolean;
  chance?: number;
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


type HistoryRow = {
  at: string;
  city: string;
  leader: string;
  roleName: string;
  percent: number;
  vault: number;
  amount: number;
  team: { name: string; role: string }[];
};

type Data = {
  history?: HistoryRow[];
  me: { city: string; money: number; jailed: boolean };
  myCar?: { key: string; name: string; odds: number; cost: number } | null;
  startCost: number;
  minRank?: number;
  rankLevel?: number;
  cooldownLeft?: number;
  oc: Oc | null;
  invites: Invite[];
};

const bar: CSSProperties = {
  padding: "3px 8px",
  fontFamily: "Georgia, serif",
  fontSize: 13,
  color: "#f7efdb",
  background: "linear-gradient(180deg, #8a7038, #4d3d1c)",
  border: "1px solid #b0904a",
  borderRadius: 9,
  textShadow: "0 1px 2px #000"
};

const box: CSSProperties = {
  border: "1px solid #6b5d3a",
  borderRadius: 9,
  background: "#1f2a25",
  padding: "6px 8px"
};

const input: CSSProperties = {
  height: 30,
  padding: "0 8px",
  border: "1px solid #a08340",
  borderRadius: 8,
  background: "#0e1411",
  color: "#f7efdb",
  fontSize: 16,
  minWidth: 0
};

const small: CSSProperties = { padding: "5px 10px", fontSize: 12, flexShrink: 0 };

// The drop-downs look like the grey bubble the phone shows when you open one.
const bubble: CSSProperties = {
  width: "100%",
  boxSizing: "border-box",
  height: 32,
  padding: "0 12px",
  border: "1px solid #7d8480",
  borderRadius: 16,
  background: "linear-gradient(180deg, #d9dcda, #aeb3b0)",
  color: "#111111",
  fontSize: 14,
  minWidth: 0
};

export default function OrganisedCrimeSection() {
  const [data, setData] = useState<Data | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [, setGood] = useState(false);
  const [boxNames, setBoxNames] = useState<Record<string, string>>({});
  const [boxRoles, setBoxRoles] = useState<Record<string, string>>({});
  const [prefill, setPrefill] = useState("");
  const [shares, setShares] = useState<Record<string, string>>({});
  const [pick, setPick] = useState("");
  const [confirmDisband, setConfirmDisband] = useState(false);
  const [, setTick] = useState(0);
  const fetchedAt = useRef(Date.now());

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/game/oc", { cache: "no-store" });
      if (!r.ok) return;
      fetchedAt.current = Date.now();
      setData(await r.json());
    } catch {
      /* keep what is on screen */
    }
  }, []);

  // A link such as /organisedcrime?invite=Name (from a profile) fills in the name box.
  useEffect(() => {
    try {
      const q = new URLSearchParams(window.location.search).get("invite");
      if (q) setPrefill(q.slice(0, 40));
    } catch {
      /* no address to read */
    }
  }, []);

  // Drops the name from a profile link into the next empty box.
  const ocNow = data?.oc ?? null;
  useEffect(() => {
    if (!prefill || !ocNow) return;
    if (ocNow.isLeader) {
      const free = ocNow.slots.find((x) => x.state === "empty" && !(boxNames[x.role] ?? "").trim());
      if (free) setBoxNames((n) => ({ ...n, [free.role]: prefill }));
    }
    setPrefill("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefill, ocNow]);

  useEffect(() => {
    load();
    const t = window.setInterval(load, 10000);
    const tick = window.setInterval(() => setTick((n) => n + 1), 1000);
    return () => {
      window.clearInterval(t);
      window.clearInterval(tick);
    };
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
      setGood(r.ok && !j.failed);
      // A successful action needs no notice: the page updates with the answer (the job's result
      // also arrives in the player's mail). Only errors are shown.
      const quiet = r.ok;
      setMessage(quiet ? "" : r.ok ? String(j.message ?? "Done.") : String(j.error ?? "That did not work."));
      await load();
    } catch {
      setGood(false);
      setMessage("Could not reach the server.");
    } finally {
      setBusy(false);
    }
  }

  // Sends one request without touching the page message, so several can be sent in a row.
  async function post(payload: Record<string, unknown>) {
    try {
      const r = await fetch("/api/game/oc", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const j = await r.json().catch(() => ({}));
      return { ok: r.ok, msg: r.ok ? String(j.message ?? "Done.") : String(j.error ?? "That did not work.") };
    } catch {
      return { ok: false, msg: "Could not reach the server." };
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

  const { oc, invites, me } = data;
  const wait = Math.max(0, (data.cooldownLeft ?? 0) - Math.floor((Date.now() - fetchedAt.current) / 1000));
  const clock = `${Math.floor(wait / 3600)}:${String(Math.floor((wait % 3600) / 60)).padStart(2, "0")}:${String(wait % 60).padStart(2, "0")}`;

  // Each empty box takes a name and a position. The leader can pick any position for any box, even the
  // same one twice. The job fails at the bank unless there is one of each. The boxes start on the
  // positions nobody has yet, so the usual team is already filled in.
  const openSlots = oc ? oc.slots.filter((s) => s.state === "empty") : [];
  const boxRole: Record<string, string> = {};
  {
    const used: string[] = oc ? oc.slots.filter((s) => s.state !== "empty").map((s) => s.position ?? s.role) : [];
    for (const sl of openSlots) {
      if (boxRoles[sl.role]) {
        boxRole[sl.role] = boxRoles[sl.role];
        continue;
      }
      const next = OC_ROLES.find((r) => !used.includes(r.key))?.key ?? OC_ROLES[0].key;
      boxRole[sl.role] = next;
      used.push(next);
    }
  }

  async function invitePlayers() {
    if (!oc) return;
    const todo = openSlots.filter((sl) => (boxNames[sl.role] ?? "").trim() !== "");
    if (todo.length === 0) {
      setGood(false);
      setMessage("Type a player's name in a box first.");
      return;
    }
    setBusy(true);
    setMessage("");
    const lines: string[] = [];
    for (const sl of todo) {
      const res = await post({ action: "invite", role: sl.role, position: boxRole[sl.role], username: (boxNames[sl.role] ?? "").trim() });
      if (res.ok) setBoxNames((n) => ({ ...n, [sl.role]: "" }));
      else lines.push(res.msg);
    }
    setGood(lines.length === 0);
    setMessage(lines.join(" "));
    await load();
    setBusy(false);
  }

  // Positions that are filled but have no share yet. Shares are final once set.
  const unsetSlots = oc ? oc.slots.filter((s) => s.percent === null) : [];
  const lockedTotal = oc ? oc.slots.reduce((n, s) => n + (s.percent ?? 0), 0) : 0;
  const typedTotal = unsetSlots.reduce((n, s) => n + (Number(shares[s.role]) || 0), 0);
  const leaderTyped = Number(shares.leader) || 0;
  const readyToCommit = !!oc && oc.everyoneReady && oc.sharesSet;

  // Fills every open box with an equal share: four players, 25% each.
  function splitEvenly() {
    if (!oc || unsetSlots.length === 0) return;
    const each = Math.floor(100 / 4);
    const next: Record<string, string> = {};
    for (const s of unsetSlots) next[s.role] = String(each);
    next.leader = String(each);
    setShares(next);
    setGood(true);
    setMessage("");
  }
    // Saves every typed percentage together.
  async function percentClick() {
    if (!oc) return;
    if (unsetSlots.length === 0) {
      setGood(false);
      setMessage("The percentages are already set and can't be changed.");
      return;
    }
    if (unsetSlots.some((s) => !(Number(shares[s.role]) >= 1))) {
      setGood(false);
      setMessage("Type a percentage in every box.");
      return;
    }
    if (leaderTyped < 1 || lockedTotal + typedTotal + leaderTyped !== 100) {
      setGood(false);
      setMessage("The four shares have to add up to exactly 100%, and the leader needs at least 1%.");
      return;
    }
    setBusy(true);
    setMessage("");
    const percents: Record<string, number> = {};
    for (const s of unsetSlots) percents[s.role] = Number(shares[s.role]);
    const res = await post({ action: "percents", percents });
    setGood(res.ok);
    setMessage(res.ok ? "" : res.msg);
    if (res.ok) setShares({});
    await load();
    setBusy(false);
  }

  // The car in the picture: grey until the driver picks one, then it fills in with that car.
  const driverSlot = oc ? oc.slots.find((x) => x.state !== "empty" && (x.position ?? x.role) === "driver") : undefined;
  const carPick = driverSlot?.carKey ?? driverSlot?.choice ?? (driverSlot?.mine && pick === "car" && data?.myCar ? data.myCar.key : "");
  const carSrc = driverSlot?.carKey
    ? `/images/cars/${driverSlot.carKey}.webp`
    : carPick === "car" || carPick === ""
      ? "/images/oc-car.webp"
      : data?.myCar && carPick === data.myCar.key
        ? `/images/cars/${data.myCar.key}.webp`
        : carPick === "high"
          ? "/images/cars/ford_v8.webp"
          : carPick === "cheap"
            ? "/images/cars/austin_seven.webp"
            : "/images/oc-car.webp";

  // "Set percent:" with a box and a % sign, the same in every member's box.
  const percentRow = (value: string, editable: boolean, onChange?: (v: string) => void, bad = false, locked = false) =>
    locked ? (
      // Once the share is set the box goes away and the figure is simply written on the card.
      <div style={{ textAlign: "center", lineHeight: 1.1 }}>
        <div style={{ fontSize: 10, color: "#b7ad93", letterSpacing: 1, textTransform: "uppercase" }}>Share</div>
        <div style={{ fontFamily: "Georgia, serif", fontSize: 24, color: "#ffe08a", textShadow: "0 1px 2px #000" }}>{value}%</div>
      </div>
    ) : (
      <label style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 6, fontSize: 12 }}>
        <strong style={{ color: "#f1e8d3" }}>Set percent:</strong>
        <input
          aria-label="Set percent"
          inputMode="numeric"
          value={value}
          readOnly={!editable}
          onChange={(e) => onChange?.(e.target.value.replace(/\D/g, ""))}
          style={{ ...input, width: 52, boxSizing: "border-box", height: 28, textAlign: "center", background: "#ffffff", color: bad ? "#b3261e" : "#111111", border: "1px solid #a08340", padding: "0 4px" }}
        />
        <span style={{ color: "#f1e8d3" }}>%</span>
      </label>
    );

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
    gap: 6,
    alignContent: "start",
    justifyItems: "center",
    textAlign: "center",
    minHeight: 92,
    padding: "10px 8px 12px",
    background: "#17201c",
    border: "1px solid #3d4a41",
    borderRadius: 9,
    overflow: "hidden"
  };
  const cellRole: CSSProperties = { fontFamily: "Georgia, serif", fontSize: 12, color: "#d9c9a0", lineHeight: 1.2 };
  const cellName: CSSProperties = { fontSize: 13, fontWeight: 700, color: "#f7efdb", lineHeight: 1.2, overflowWrap: "anywhere" };
  const cellSmall: CSSProperties = { fontSize: 10, color: "#b7ad93", lineHeight: 1.25 };
  const whiteInput: CSSProperties = {
    ...input,
    width: "100%",
    boxSizing: "border-box",
    height: 28,
    textAlign: "center",
    background: "#ffffff",
    color: "#111111",
    border: "1px solid #a08340"
  };
    return (
    <div className="oc-wrap" style={{ width: "100%", margin: "0 auto", minWidth: 0 }}>
      <style>{`
        .oc-wrap { max-width: 560px; }
        .oc-car { position: relative; padding: 10px; }
        .oc-carimg { display: block; width: 100%; max-width: 300px; height: auto; margin: 0 auto 10px; transition: filter .5s, opacity .5s; }
        .oc-carimg.oc-grey { filter: grayscale(1) brightness(1.9) contrast(0.6); opacity: 0.55; }
        .oc-grid { display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; }
        @media (min-width: 901px) {
          .oc-wrap { max-width: 640px; }
          .oc-car { padding: 22px 14px; overflow: hidden; }
          .oc-carimg { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); width: 64%; max-width: none; max-height: 100%; object-fit: contain; margin: 0; }
          .oc-grid { position: relative; grid-template-columns: repeat(2, minmax(0, 1fr)); column-gap: 24%; row-gap: 64px; padding: 0 2px; }
          .oc-cell { background: rgba(23, 32, 28, 0.94) !important; min-height: 175px !important; padding-top: 0 !important; }
          .oc-cell > div:first-child { justify-self: stretch; margin: 0 -8px 2px; padding: 4px 8px; background: linear-gradient(180deg, #8a7038, #4d3d1c); border-bottom: 1px solid #b0904a; color: #f7efdb !important; font-size: 13px !important; text-shadow: 0 1px 2px #000; }
        }
        .oc-pill { border: 2px solid #0f56d9; background: #2b7fff; color: #fff; border-radius: 999px; font-weight: 400; font-family: inherit; cursor: pointer; line-height: 1.2; }
        .oc-pill:hover { background: #4391ff; }
        .oc-pill:disabled { opacity: 0.55; cursor: default; }
      `}</style>
      {!oc && <div style={{ ...bar, textAlign: "center", fontSize: 14 }}>Organised Crime</div>}

      {message && (
        <div
          role="alert"
          style={{
            margin: "6px 0",
            padding: "8px 10px",
            textAlign: "center",
            fontSize: 13,
            lineHeight: 1.35,
            color: "#fff",
            background: "#b3261e",
            border: "1px solid #7a1812",
            borderRadius: 9
          }}
                  >
          {message}
        </div>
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
                      <strong style={{ color: "#f7efdb" }}><NameLink name={i.leader} /></strong> · {i.city}
                      <br />
                      <span style={{ color: "#b7ad93" }}>
                        {i.roleName} · Share: {i.percent === null ? "Not currently set" : `${i.percent}%`}
                      </span>
                      {!here && (
                        <div style={{ color: "#e08f7f" }}>Be in {i.city} to accept.</div>
                      )}
                    </div>

                    <button
                      className="oc-pill"
                      style={{ ...small, opacity: !here || busy || me.jailed || wait > 0 ? 0.55 : 1 }}
                      disabled={!here || busy || me.jailed || wait > 0}
                      onClick={() => act({ action: "accept", ocId: i.ocId })}
                    >
                      Accept
                    </button>
                    <button
                      className="oc-pill"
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

          {prefill.trim() !== "" && (
            <div style={{ margin: "6px 0", padding: "7px 8px", border: "1px solid #6b5d3a", borderRadius: 9, background: "#2a2418", fontSize: 12, color: "#f0d9a0", textAlign: "center", lineHeight: 1.4 }}>
              You need to start an organised crime to invite {prefill.trim()}.
            </div>
          )}
          <div style={{ border: "1px solid #6b5d3a", borderRadius: 9, overflow: "hidden", background: "#1f2a25" }}>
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
              4 members. The driver brings the car they have equipped.
              <br />
              The leader sets each member's percentage, and each member pays for their own equipment.
            </div>
            <div style={subBar}>Information</div>
            <div style={{ padding: "10px 8px", textAlign: "center" }}>
              <div style={{ fontSize: 12, color: "#d4cab2", lineHeight: 1.4, marginBottom: 8 }}>
                It will cost £{data.startCost.toLocaleString("en-GB")} for a safe house to plan the organised crime
                in {me.city}.
              </div>
              {wait > 0 && (
                <div style={{ margin: "0 auto 8px", padding: "5px 12px", maxWidth: 260, borderRadius: 10, border: "1px solid #6b5a30", background: "rgba(176,144,74,0.12)" }}>
                  <div style={{ fontSize: 11, color: "#b7ad93" }}>Next organised crime in</div>
                  <div style={{ fontFamily: "Georgia, serif", fontSize: 20, color: "#ffe08a", letterSpacing: 1 }}>{clock}</div>
                  {wait <= 6 * 3600 && <div style={{ fontSize: 10, color: "#8f8670" }}>You can clear it in the Gold Shop.</div>}
                </div>
              )}
              {(data.rankLevel ?? 99) < (data.minRank ?? 0) && (
                <div style={{ fontSize: 12, color: "#e08f7f", marginBottom: 8 }}>
                  You need to be a Crook (rank {data.minRank}) to start one.
                </div>
              )}
              <button
                className="oc-pill"
                style={{ padding: "6px 26px", fontSize: 13, opacity: busy || me.jailed || wait > 0 || (data.rankLevel ?? 99) < (data.minRank ?? 0) ? 0.55 : 1 }}
                disabled={busy || me.jailed || wait > 0 || (data.rankLevel ?? 99) < (data.minRank ?? 0)}
                onClick={() => act({ action: "start" })}
              >
                Do it!
              </button>
            </div>
          </div>
        </div>
      )}
            {/* ---------- IN A TEAM: one large box, a box in each corner ---------- */}
      {oc && (
        <div style={{ border: "1px solid #6b5d3a", borderRadius: 9, overflow: "hidden", background: "#1f2a25", marginTop: message ? 0 : 6 }}>
          <div style={{ ...subBar, borderTop: 0 }}>Rob the {oc.city} City Bank</div>

          <div className="oc-car">
            <img
              src={carSrc}
              alt=""
              className={carPick ? "oc-carimg" : "oc-carimg oc-grey"}
              onError={(e) => {
                const el = e.currentTarget;
                if (!el.src.endsWith("/images/cars/ford_v8.webp")) el.src = "/images/cars/ford_v8.webp";
              }}
            />
          <div className="oc-grid">
            {/* The leader */}
            <div className="oc-cell" style={cell}>
              <div style={cellRole}>Leader</div>
              <div style={cellName}><NameLink name={oc.leader} /></div>
              {percentRow(oc.sharesSet ? String(oc.leaderPercent) : shares.leader ?? "", oc.isLeader && !oc.sharesSet, (v) => setShares({ ...shares, leader: v }), false, oc.sharesSet)}
            </div>

            {oc.slots.map((s) => {
              const sent = s.state === "invited";

              return (
                <div key={s.role} className="oc-cell" style={cell}>
                  <div style={cellRole}>{s.state === "empty" ? "Open position" : s.roleName}</div>

                  {s.state === "empty" ? (
                    oc.isLeader ? (
                      <>
                        <input
                          aria-label="Player to invite"
                          placeholder="Type name"
                          value={boxNames[s.role] ?? ""}
                          onChange={(e) => setBoxNames({ ...boxNames, [s.role]: e.target.value })}
                          style={whiteInput}
                        />
                        <select
                          aria-label="Position to invite them as"
                          value={boxRole[s.role]}
                          onChange={(e) => setBoxRoles({ ...boxRole, [s.role]: e.target.value })}
                          style={bubble}
                        >
                          {OC_ROLES.map((r) => (
                            <option key={r.key} value={r.key}>
                              {r.name}
                            </option>
                          ))}
                        </select>
                      </>
                    ) : (
                      <div style={cellSmall}>Open</div>
                    )
                  ) : (
                    <>
                      <div style={{ ...cellName, color: sent ? "#e0584f" : "#f7efdb" }}><NameLink name={s.username} /></div>
                      <div style={{ ...cellSmall, color: sent ? "#e0584f" : s.state === "ready" ? "#7fe08f" : "#d9c9a0" }}>
                        {sent ? "Invite sent" : s.state === "selecting" ? "Choosing items" : "Ready"}
                      </div>
                                            {/* The player's own drop-down, for their position */}
                      {s.mine && !s.choice && (
                        <select
                          aria-label="Equipment"
                          value={pick}
                          disabled={busy}
                          onChange={(e) => setPick(e.target.value)}
                          style={bubble}
                        >
                          <option value="">Choose…</option>
                          {(s.position ?? s.role) === "driver"
                            ? data?.myCar && (
                                <option value="car">
                                  {`${data.myCar.name} · ${data.myCar.odds}% · £${data.myCar.cost.toLocaleString("en-GB")}`}
                                </option>
                              )
                            : OC_CHOICES.map((c) => (
                                <option key={c} value={c}>
                                  {`${OC_ITEMS[(s.position ?? s.role) as OcRole][c]} · ${ocOdds(c)}% · £${ocCost(s.position ?? s.role, c, data.rankLevel ?? 13).toLocaleString("en-GB")}`}
                                </option>
                              ))}
                        </select>
                      )}
                      {s.mine && !s.choice && (s.position ?? s.role) === "driver" && !data?.myCar && (
                        <div style={{ ...cellSmall, color: "#e0a24f" }}>No car equipped here</div>
                      )}
                      {s.mine && !s.choice && pick !== "" && (
                        <button
                          className="oc-pill"
                          style={{ ...small, padding: "3px 14px", fontSize: 11 }}
                          disabled={busy}
                          onClick={() => {
                            const choice = pick;
                            setPick("");
                            act({ action: "choose", choice });
                          }}
                        >
                          Buy
                        </button>
                      )}
                      {s.choiceLabel && <div style={{ ...cellSmall, color: "#7fe08f" }}>{s.choiceLabel}</div>}

                      {oc.isLeader && (
                        <button
                          className="oc-pill"
                          style={{ ...small, padding: "2px 10px", fontSize: 11 }}
                          disabled={busy}
                          onClick={() => act({ action: "kick", role: s.role })}
                        >
                          {sent ? "Withdraw" : "Kick"}
                        </button>
                      )}
                    </>
                  )}
                  {s.percent !== null
                    ? percentRow(String(s.percent), false, undefined, false, true)
                    : percentRow(
                        shares[s.role] ?? "",
                        oc.isLeader,
                        (v) => setShares({ ...shares, [s.role]: v })
                      )}
                </div>
              );
            })}
          </div>
          </div>
                    {/* Bottom of the box, in the middle */}
          <div style={{ display: "grid", gap: 10, justifyItems: "center", padding: "8px 8px 16px" }}>
            {oc.isLeader ? (
              <>
                {oc.everyoneReady && (
                  <div style={{ fontSize: 12, color: "#d9c9a0", textAlign: "center" }}>
                    Chance of success: {oc.chance ?? 0}%
                  </div>
                )}
                {oc.everyoneReady && oc.comboOk === false && (
                  <div style={{ fontSize: 12, color: "#e08f7f", textAlign: "center", lineHeight: 1.4 }}>
                    Your team is the wrong mix. You need one weapons expert, one explosive expert and one driver, or the job will fail.
                  </div>
                )}
                {openSlots.length > 0 && (
                  <div style={{ display: "grid", gap: 6, justifyItems: "center" }}>
                    <div style={{ fontSize: 11, color: "#b7ad93", textAlign: "center" }}>
                      You need a weapons expert, an explosive expert and a driver. One of each.
                    </div>
                    <button
                      className="oc-pill"
                      style={{ ...small, padding: "5px 12px", fontSize: 12, opacity: busy ? 0.55 : 1 }}
                      disabled={busy}
                      onClick={invitePlayers}
                    >
                      Invite player
                    </button>
                  </div>
                )}
                {readyToCommit ? (
                  <button
                    className="oc-pill"
                    style={{ ...small, padding: "6px 28px", fontSize: 13, opacity: busy ? 0.55 : 1 }}
                    disabled={busy}
                    onClick={() => act({ action: "commit" })}
                  >
                    Commit OC
                  </button>
                ) : (
                <div style={{ display: "flex", gap: 8, justifyContent: "center" }}>
{!oc.sharesSet && (
                    <>
                      <button
                        className="oc-pill"
                        style={{ ...small, padding: "5px 12px", fontSize: 12, opacity: busy ? 0.55 : 1 }}
                        disabled={busy}
                        onClick={splitEvenly}
                      >
                        Split evenly
                      </button>
                      <button
                        className="oc-pill"
                        style={{ ...small, padding: "5px 12px", fontSize: 12, opacity: busy ? 0.55 : 1 }}
                        disabled={busy}
                        onClick={percentClick}
                      >
                        Set percent
                      </button>
                    </>
                  )}
                </div>
                )}

                {confirmDisband ? (
                  <div style={{ display: "grid", gap: 6, width: "100%" }}>
                    <div style={{ fontSize: 12, color: "#f0c2b8", textAlign: "center", lineHeight: 1.4 }}>
                      Disband the team? Everyone is sent home and the start fee is not refunded.
                    </div>
                    <div style={{ display: "flex", gap: 6, justifyContent: "center" }}>
                      <button
                        className="oc-pill"
                        style={{ ...small, padding: "6px 14px", opacity: busy ? 0.55 : 1 }}
                        disabled={busy}
                        onClick={() => {
                          setConfirmDisband(false);
                          act({ action: "disband" });
                        }}
                      >
                        Yes, disband
                      </button>
                      <button
                        className="oc-pill"
                        style={{ ...small, padding: "6px 14px" }}
                        disabled={busy}
                        onClick={() => setConfirmDisband(false)}
                      >
                        Keep team
                      </button>
                    </div>
                  </div>
                ) : (
                  <div style={{ display: "flex", gap: 8, justifyContent: "center" }}>
                    <button
                      className="oc-pill"
                      style={{ ...small, padding: "5px 12px", fontSize: 12 }}
                      disabled={busy}
                      onClick={() => setConfirmDisband(true)}
                    >
                      Disband team
                    </button>
                  </div>
                )}

                {!confirmDisband && (!oc.everyoneReady || !oc.sharesSet) && (
                  <div style={{ fontSize: 11, color: "#b7ad93", textAlign: "center" }}>
                    {!oc.everyoneReady
                      ? "Everyone has to be ready before you can commit."
                      : "Set a share for every team member first."}
                  </div>
                )}
              </>
            ) : (
              <button
                className="oc-pill"
                style={{ ...small, padding: "5px 12px", fontSize: 12 }}
                disabled={busy}
                onClick={() => act({ action: "leave" })}
              >
                Leave team
              </button>
            )}
          </div>
        </div>
      )}

      {!oc && (
        <>
      <div style={{ ...bar, borderRadius: "9px 9px 0 0", textAlign: "center", marginTop: 8 }}>Recent organised crimes</div>
      <div style={{ border: "1px solid #6b5d3a", borderTop: 0, borderRadius: "0 0 9px 9px", overflow: "hidden", fontSize: 11 }}>
        {(data.history ?? []).length === 0 && (
          <div style={{ padding: 8, textAlign: "center", fontSize: 12, color: "#b7ad93", background: "#222e27" }}>
            No organised crimes yet.
          </div>
        )}
        {(data.history ?? []).slice(0, 10).map((h, i) => {
          const failed = h.vault <= 0;
          return (
            <div key={i} style={{ background: "#222e27", borderTop: "1px solid #2b3630" }}>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  gap: 6,
                  padding: "3px 8px",
                  background: "#2a382f",
                  borderBottom: "1px solid #6b5d3a",
                  color: "#d9c9a0"
                }}
              >
                <span>
                  {new Date(h.at).toLocaleString("en-GB", {
                    timeZone: "Europe/London",
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                    hour: "2-digit",
                    minute: "2-digit"
                  })}
                </span>
                <span style={{ color: failed ? "#e08f7f" : "#7fe08f" }}>
                  {failed ? "Failed" : `Vault £${h.vault.toLocaleString("en-GB")}`}
                </span>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr" }}>
                {(h.team.length > 0 ? h.team : [{ name: h.leader, role: "Leader" }]).map((m, j) => (
                  <div
                    key={j}
                    style={{
                      padding: "4px 8px",
                      textAlign: "center",
                      borderRight: j % 2 === 0 ? "1px solid #2b3630" : 0,
                      borderBottom: "1px solid #2b3630",
                      color: "#f1e8d3"
                    }}
                  >
                    <div style={{ fontSize: 12 }}><NameLink name={m.name} /></div>
                    <div style={{ fontSize: 10, color: "#b7ad93" }}>{m.role}</div>
                  </div>
                ))}
              </div>
              <div style={{ padding: "2px 8px 3px", textAlign: "center", fontSize: 10, color: "#b7ad93" }}>
                {h.city} · You {h.amount < 0 ? "lost" : "made"} £{Math.abs(h.amount).toLocaleString("en-GB")}
              </div>
            </div>
          );
        })}
      </div>
        </>
      )}
    </div>
  );
}
