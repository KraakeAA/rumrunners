"use client";

import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import StatisticsApp from "@/components/StatisticsApp";
import { useGame } from "@/components/GameContext";
import { useIsApp } from "@/lib/useIsApp";

type Stats = {
  takenAt: string;
  players: { total: number; alive: number; dead: number };
  site: { peakOnline: number; online24h: number; registered24h: number; deaths24h: number };
  money: { cash: number; bank: number; crewBanks: number; casinoChips: number; total: number };
  crimes: { crimes: number; cars: number; organised: number; total: number };
  busts: { won: number; failed: number; bestStreak: number; worstStreak: number };
  booze: { bought: number; sold: number };
  messages: number;
  bullets: { onHand: number; factories: number; total: number };
  crews: { id: string; name: string; color: string; leader: string; counted?: boolean }[];
  ranks: { rank: string; players: number }[];
  topBusters: { username: string; busts: number; success: number; picture: string | null }[];
};

const MAX_CREWS = 10;
const MAX_STAFF_CREWS = 1;

const bar: CSSProperties = {
  padding: "6px 8px",
  textAlign: "center",
  fontFamily: "Georgia, serif",
  fontSize: 15,
  color: "#f7efdb",
  background: "linear-gradient(180deg, #8a7038, #4d3d1c)",
  borderTop: "1px solid #b0904a",
  borderBottom: "1px solid #b0904a",
  textShadow: "0 1px 2px #000"
};
const table: CSSProperties = {
  width: "100%",
  borderCollapse: "collapse",
  tableLayout: "fixed",
  border: "1px solid #6b5d3a",
  borderTop: 0,
  background: "#1f2a25"
};
const cell: CSSProperties = {
  padding: "4px 8px",
  border: "1px solid #3a4a40",
  fontSize: 13,
  lineHeight: 1.3,
  overflowWrap: "anywhere"
};
const head: CSSProperties = { ...cell, textAlign: "center", fontWeight: 700, background: "#2a3630", color: "#e4dac3" };

const n = (v: number) => Math.round(v).toLocaleString("en-GB");
const gbp = (v: number) => `£${n(v)}`;
const pc = (a: number, b: number) => `${b > 0 ? (Math.round((a / b) * 10000) / 100).toFixed(2) : "0"}%`;

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div style={{ marginTop: 14, borderRadius: 9, overflow: "hidden" }}>
      <div style={bar}>{title}</div>
      {children}
    </div>
  );
}

// A two-column row: label on the left, value on the right. "sub" rows are indented.
function Row({ label, value, sub }: { label: string; value: ReactNode; sub?: boolean }) {
  return (
    <tr>
      <td style={{ ...cell, width: "50%", paddingLeft: sub ? 22 : 8, background: "#17201c" }}>{label}</td>
      <td style={{ ...cell, paddingLeft: sub ? 22 : 8 }}>{value}</td>
    </tr>
  );
}

export default function GameStatistics() {
  const { go } = useGame();
  const isApp = useIsApp();
  return isApp ? <StatisticsApp onBack={() => go("Home")} /> : <StatisticsPage />;
}

function StatisticsPage() {
  const [s, setS] = useState<Stats | null>(null);
  const [error, setError] = useState("");

  const [attempt, setAttempt] = useState(0);

  // Gives up after 20 seconds instead of showing "Loading…" for ever, and can be tried again.
  useEffect(() => {
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), 20000);
    setError("");
    fetch("/api/stats", { cache: "no-store", signal: stop.signal })
      .then(async (r) => {
        const d = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(String(d.error ?? "Statistics could not be loaded."));
        setS(d);
      })
      .catch((e) =>
        setError(
          stop.signal.aborted
            ? "The statistics are taking too long to load. Try again in a moment."
            : e instanceof Error
              ? e.message
              : "Statistics could not be loaded."
        )
      )
      .finally(() => clearTimeout(timer));
    return () => {
      clearTimeout(timer);
      stop.abort();
    };
  }, [attempt]);

  if (error && !s)
    return (
      <div style={{ textAlign: "center", padding: 12 }}>
        <p className="notice" style={{ color: "#f09a8c" }}>{error}</p>
        <button type="button" className="button" onClick={() => setAttempt((a) => a + 1)}>
          Try again
        </button>
      </div>
    );
  if (!s) return <p className="flavour">Loading…</p>;

  const m = s.money;
  const perPlayer = s.players.alive > 0 ? m.total / s.players.alive : 0;
  const bu = s.bullets;
  // The head administrator's crew sits in its own Staff slot and does not use up one of the 10.
  const staffCrews = s.crews.filter((c) => c.counted === false);
  const playerCrews = s.crews.filter((c) => c.counted !== false);
  const crewRow = (c: Stats["crews"][number]) => (
    <a
      key={c.id}
      href={`/crew/${c.id}`}
      style={{ display: "flex", alignItems: "center", gap: 12, padding: "8px 12px", background: "#2a3630", border: "1px solid #3a4a40", textDecoration: "none", color: "#f7efdb" }}
    >
      <span aria-hidden="true" style={{ width: 22, height: 22, borderRadius: "50%", background: c.color, border: "2px solid #0e1411", flexShrink: 0 }} />
      <span style={{ minWidth: 0 }}>
        <span style={{ display: "block", fontWeight: 700, fontSize: 15, overflowWrap: "anywhere" }}>{c.name}</span>
        <span style={{ display: "block", fontSize: 13, color: "#d4cab2", overflowWrap: "anywhere" }}>{c.leader}</span>
      </span>
    </a>
  );

  return (
    <div style={{ width: "100%", maxWidth: 560, margin: "0 auto", minWidth: 0 }}>
      <div style={{ borderRadius: 9, overflow: "hidden" }}>
      <div style={bar}>Site Statistics</div>
      <table style={table}>
        <tbody>
          <Row label="Total Players:" value={n(s.players.total)} />
          <Row sub label="Alive:" value={`${n(s.players.alive)} (${pc(s.players.alive, s.players.total)} of players)`} />
          <Row sub label="Dead:" value={`${n(s.players.dead)} (${pc(s.players.dead, s.players.total)} of players)`} />
          <Row label="Most players online this round:" value={n(s.site.peakOnline)} />
          <Row label="Registrations in the past 24 hours:" value={n(s.site.registered24h)} />
          <Row label="Deaths in the past 24 hours:" value={n(s.site.deaths24h)} />
        </tbody>
      </table>
      </div>
            <Block title="Staff">
        <div style={{ border: "1px solid #6b5d3a", borderTop: 0, background: "#1f2a25", padding: 8 }}>
          <div style={{ textAlign: "center", fontSize: 14, marginBottom: 8 }}>
            <strong>Staff</strong> ({staffCrews.length}/{MAX_STAFF_CREWS} total)
          </div>
          {staffCrews.length === 0 ? (
            <div style={{ textAlign: "center", color: "#b7ad93", fontStyle: "italic", fontSize: 13 }}>No staff crew yet.</div>
          ) : (
            <div style={{ display: "grid", gap: 4 }}>{staffCrews.map(crewRow)}</div>
          )}
        </div>
      </Block>

      <Block title="Crews">
        <div style={{ border: "1px solid #6b5d3a", borderTop: 0, background: "#1f2a25", padding: 8 }}>
          <div style={{ textAlign: "center", fontSize: 14, marginBottom: 8 }}>
            <strong>Crews</strong> ({playerCrews.length}/{MAX_CREWS} total)
          </div>
          {playerCrews.length === 0 ? (
            <div style={{ textAlign: "center", color: "#b7ad93", fontStyle: "italic", fontSize: 13 }}>There are no crews yet.</div>
          ) : (
            <div style={{ display: "grid", gap: 4 }}>{playerCrews.map(crewRow)}</div>
          )}
        </div>
      </Block>

      <Block title="Game Statistics">
        <table style={table}>
          <tbody>
            <Row label="Total Money:" value={gbp(m.total)} />
            <Row sub label="Per Player:" value={`~${gbp(perPlayer)}`} />
            <Row sub label="Cash On Hand:" value={`${gbp(m.cash)} (${pc(m.cash, m.total)})`} />
            <Row sub label="Bank Accounts:" value={`${gbp(m.bank)} (${pc(m.bank, m.total)})`} />
            <Row sub label="Crew Cash:" value={`${gbp(m.crewBanks)} (${pc(m.crewBanks, m.total)})`} />
            <Row sub label="Casino Chips:" value={`${gbp(m.casinoChips)} (${pc(m.casinoChips, m.total)})`} />
            <Row label="Total crimes committed:" value={n(s.crimes.total)} />
            <Row sub label="Crimes:" value={n(s.crimes.crimes)} />
            <Row sub label="Cars Stolen:" value={n(s.crimes.cars)} />
            <Row sub label="Organised Crimes:" value={n(s.crimes.organised)} />
            <Row label="Total Busts:" value={n(s.busts.won)} />
            <Row label="Total Failed Busts:" value={n(s.busts.failed)} />
            <Row label="Highest bust success streak:" value={n(s.busts.bestStreak)} />
            <Row label="Highest bust fail streak:" value={n(s.busts.worstStreak)} />
            <Row label="Total Booze Crates Bought:" value={`${n(s.booze.bought)} crates`} />
            <Row label="Total Booze Crates Sold:" value={`${n(s.booze.sold)} crates`} />
            <Row label="Total Messages Sent:" value={n(s.messages)} />
            <Row
              label="Total Bullets:"
              value={`${n(bu.total)}${s.players.alive > 0 ? ` (~${n(bu.onHand / s.players.alive)} per player)` : ""}`}
            />
            <Row sub label="On hand:" value={`${n(bu.onHand)} (${pc(bu.onHand, bu.total)})`} />
            <Row sub label="In factories:" value={`${n(bu.factories)} (${pc(bu.factories, bu.total)})`} />
          </tbody>
        </table>
      </Block>

      {s.ranks.length > 0 && (
        <Block title="Ranks">
          <table style={table}>
            <thead>
              <tr>
                <th style={head}>Rank</th>
                <th style={head}>Total Alive</th>
              </tr>
            </thead>
            <tbody>
              {s.ranks.map((r) => (
                <tr key={r.rank}>
                  <td style={cell}>{r.rank}</td>
                  <td style={cell}>
                    {n(r.players)} ({pc(r.players, s.players.alive)})
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Block>
      )}

      {s.topBusters.length > 0 && (
        <Block title="Top 10 Busters">
          <table style={table}>
            <thead>
              <tr>
                <th style={{ ...head, width: "58%" }}>Player</th>
                <th style={head}>Busts</th>
                <th style={head}>Success</th>
              </tr>
            </thead>
            <tbody>
              {s.topBusters.map((b, i) => (
                <tr key={b.username}>
                  <td style={cell}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <span style={{ width: 18, textAlign: "right", flexShrink: 0 }}>{i + 1}</span>
                      <span
                        style={{ width: 28, height: 28, flexShrink: 0, background: "#0e1411", border: "1px solid #3a4a40", overflow: "hidden", display: "block" }}
                      >
                        {b.picture && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={b.picture} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
                        )}
                      </span>
                      <a
                        href={`/profile/${encodeURIComponent(b.username)}`}
                        style={{ color: "#f7efdb", textDecoration: "none", padding: "2px 8px", background: "#2a3630", border: "1px solid #3a4a40", minWidth: 0, overflowWrap: "anywhere" }}
                      >
                        {b.username}
                      </a>
                    </div>
                  </td>
                  <td style={cell}>{n(b.busts)}</td>
                  <td style={cell}>{b.success.toFixed(2)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Block>
      )}

      <div style={{ textAlign: "center", fontSize: 11, color: "#9d9580", margin: "10px 0 4px" }}>
        Updated every hour · last at{" "}
        {/* Always shown as the hour (13:00, 14:00...): a count made a few minutes past it still belongs to that hour. */}
        {new Date(Math.floor(new Date(s.takenAt).getTime() / 3_600_000) * 3_600_000).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" })}
      </div>
    </div>
  );
}
