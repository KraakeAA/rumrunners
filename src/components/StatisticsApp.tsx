"use client";

import { useEffect, useRef, useState, type ReactNode, type TouchEvent } from "react";
import { useAppFit } from "@/lib/useAppFit";

// App only. The Site Statistics page as an app screen: players and the alive/dead split at the top, then four tabs
// (Site, Game, Crews, Ranks) whose rows scroll inside the screen. Same /api/stats as the website page.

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
const TABS = ["Site", "Game", "Crews", "Ranks"] as const;

const n = (v: number) => Math.round(v).toLocaleString("en-GB");
const gbp = (v: number) => `£${n(v)}`;
const pc = (a: number, b: number) => `${b > 0 ? Math.round((a / b) * 100) : 0}%`;
// Big money is shortened (£14.2bn) so it fits in the hero.
const short = (v: number) => {
  const a = Math.abs(v);
  if (a >= 1e9) return `£${(v / 1e9).toFixed(1)}bn`;
  if (a >= 1e6) return `£${(v / 1e6).toFixed(1)}m`;
  return gbp(v);
};

const CSS = `
.sa{display:flex;flex-direction:column;gap:8px;box-sizing:border-box;font-family:Georgia,'Times New Roman',serif;color:#e8e0d4;min-height:0}
.sa *{box-sizing:border-box}
.sa-hd{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:6px 12px 7px;border:1.5px solid #a08340;border-radius:14px;background:linear-gradient(180deg,#34291a,#14110a);box-shadow:0 0 12px rgba(176,144,74,.25);flex:0 0 auto;min-height:44px}
.sa-hd:after{content:"";position:absolute;left:16px;right:16px;bottom:0;height:1px;background:linear-gradient(90deg,transparent,#d9b95f 20%,#f3e0a0 50%,#d9b95f 80%,transparent)}
.sa-hd .t{font-size:16px;letter-spacing:5px;color:#f3e6bd;text-transform:uppercase;text-shadow:0 1px 3px #000;line-height:1.1}
.sa-hd .s{font-size:10px;letter-spacing:1px;color:#b0904a;margin-top:2px}
.sa-hd .b{position:absolute;left:12px;top:50%;transform:translateY(-50%);background:none;border:0;padding:4px 2px;font-size:14px;color:#e4c482;cursor:pointer;font-family:inherit}
.sa-hero{flex:0 0 auto;padding:10px 12px;border:1.5px solid #a08340;border-radius:18px;background:radial-gradient(120% 120% at 50% 0%,#33290f,#10140f 70%)}
.sa-hero .r{display:flex;justify-content:space-around;text-align:center}
.sa-hero b{display:block;font-size:26px;font-weight:400;color:#ffe08a;text-shadow:0 0 12px rgba(228,192,77,.3);line-height:1.1}
.sa-hero small{display:block;font-size:9px;letter-spacing:2px;color:#b0904a;text-transform:uppercase}
.sa-hero .sub{font-size:11px;color:#b7ad93;margin-top:2px;text-align:center}
.sa-split{display:flex;height:8px;border-radius:4px;overflow:hidden;margin-top:9px;background:#26302a}
.sa-split i{display:block;height:100%}
.sa-leg{display:flex;justify-content:space-between;font-size:10px;color:#8f8873;margin-top:4px}
.sa-stack{display:flex;height:10px;border-radius:5px;overflow:hidden;margin-top:9px;gap:2px;background:#26302a}
.sa-stack i{display:block;height:100%}
.sa-lg{display:grid;grid-template-columns:1fr 1fr;gap:3px 10px;margin-top:8px;font-size:10.5px;color:#b7ad93;text-align:left}
.sa-lg u{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:5px;text-decoration:none}
.sa-seg{flex:0 0 auto;display:grid;grid-template-columns:repeat(4,1fr);padding:3px;border:1px solid #6b5a30;border-radius:999px;background:#0b110d}
.sa-seg button{font-family:inherit;border:0;background:none;text-align:center;padding:7px 0;font-size:11px;color:#b7ad93;letter-spacing:1px;text-transform:uppercase;border-radius:999px;cursor:pointer}
.sa-seg button.on{background:linear-gradient(180deg,#e0bd62,#9a7b34);color:#1a1405}
.sa-list{flex:1 1 0;min-height:0;overflow-y:auto;-webkit-overflow-scrolling:touch;display:flex;flex-direction:column;gap:8px}
.sa-card{flex:0 0 auto;border:1px solid #2c3a31;border-radius:16px;background:linear-gradient(180deg,#17231c,#0e1712);overflow:hidden}
.sa-card .ch{padding:6px 12px;font-size:10px;letter-spacing:2px;color:#b0904a;text-transform:uppercase;background:rgba(176,144,74,.1);border-bottom:1px solid #2c3a31}
.sa-row{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:8px 12px;font-size:13px;border-top:1px solid #1f2b24}
.sa-card .ch+.sa-row{border-top:0}
.sa-row span{color:#b7ad93}
.sa-row b{font-weight:400;color:#f7efdb;text-align:right}
.sa-row.s span{padding-left:14px;font-size:12px}
.sa-row.s b{font-size:12px;color:#d9cfae}
.sa-row em{font-style:normal;color:#8f8873;font-size:11px;margin-left:5px}
.sa-crew{display:flex;align-items:center;gap:12px;padding:9px 12px;border-top:1px solid #1f2b24;text-decoration:none;color:#f7efdb}
.sa-card .ch+.sa-crew{border-top:0}
.sa-crew i{width:20px;height:20px;border-radius:50%;border:2px solid #0e1411;flex:0 0 auto}
.sa-crew .n{font-size:14px;font-weight:700;overflow-wrap:anywhere}
.sa-crew .l{font-size:12px;color:#b7ad93;overflow-wrap:anywhere}
.sa-bar{height:5px;border-radius:3px;background:#26302a;margin-top:5px;overflow:hidden}
.sa-bar i{display:block;height:100%;background:#b0904a;border-radius:3px}
.sa-bust{display:flex;align-items:center;gap:10px;padding:7px 12px;border-top:1px solid #1f2b24;text-decoration:none;color:#f7efdb;font-size:13px}
.sa-card .ch+.sa-bust{border-top:0}
.sa-bust .no{width:18px;text-align:right;color:#8f8873;font-size:12px}
.sa-bust .pic{width:28px;height:28px;border-radius:8px;overflow:hidden;background:#0e1411;border:1px solid #3a4a40;flex:0 0 auto}
.sa-bust .pic img{width:100%;height:100%;object-fit:cover;display:block}
.sa-bust .u{flex:1;min-width:0;overflow-wrap:anywhere}
.sa-bust .v{text-align:right;font-size:12px;color:#d9cfae;line-height:1.25}
.sa-bust .v small{display:block;color:#8f8873;font-size:11px}
.sa-msg{padding:24px 10px;text-align:center;font-size:13px;color:#b7ad93}
.sa-btn{margin-top:10px;padding:8px 18px;border-radius:12px;border:1.5px solid #e4c482;background:linear-gradient(180deg,#e0bd62,#9a7b34);color:#1a1405;font:700 13px Georgia,serif;cursor:pointer}
.sa-note{flex:0 0 auto;text-align:center;font:11px Arial,sans-serif;color:#8a8470}
`;

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="sa-card">
      <div className="ch">{title}</div>
      {children}
    </div>
  );
}
function Row({ label, value, sub, extra }: { label: string; value: ReactNode; sub?: boolean; extra?: string }) {
  return (
    <div className={`sa-row${sub ? " s" : ""}`}>
      <span>{label}</span>
      <b>
        {value}
        {extra && <em>{extra}</em>}
      </b>
    </div>
  );
}

export default function StatisticsApp({ onBack }: { onBack?: () => void }) {
  const { ref, h } = useAppFit();
  const [s, setS] = useState<Stats | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [tab, setTab] = useState<(typeof TABS)[number]>("Site");
  // Swipe left or right on the list to move to the next or previous tab.
  const touch = useRef<{ x: number; y: number } | null>(null);
  const swipe = {
    onTouchStart: (e: TouchEvent) => {
      const t = e.touches[0];
      touch.current = { x: t.clientX, y: t.clientY };
    },
    onTouchEnd: (e: TouchEvent) => {
      const from = touch.current;
      touch.current = null;
      if (!from) return;
      const t = e.changedTouches[0];
      const dx = t.clientX - from.x;
      const dy = t.clientY - from.y;
      if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
      const next = TABS[TABS.indexOf(tab) + (dx < 0 ? 1 : -1)];
      if (next) setTab(next);
    }
  };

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

  const header = (sub?: string) => (
    <div className="sa-hd">
      {onBack && (
        <button type="button" className="b" onClick={onBack}>
          ‹ Home
        </button>
      )}
      <span className="t">Statistics</span>
      {sub && <span className="s">{sub}</span>}
    </div>
  );

  if (!s) {
    return (
      <div className="sa" ref={ref} style={{ height: h ?? undefined, opacity: h ? 1 : 0 }}>
        <style>{CSS}</style>
        {header()}
        <div className="sa-msg" style={error ? { color: "#f09a8c" } : undefined}>
          {error || "Loading…"}
          {error && (
            <div>
              <button type="button" className="sa-btn" onClick={() => setAttempt((a) => a + 1)}>
                Try again
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }
    const m = s.money;
  const bu = s.bullets;
  const perPlayer = s.players.alive > 0 ? m.total / s.players.alive : 0;
  const alivePct = s.players.total > 0 ? (s.players.alive / s.players.total) * 100 : 0;
  const staffCrews = s.crews.filter((c) => c.counted === false);
  const playerCrews = s.crews.filter((c) => c.counted !== false);
  const hour = new Date(Math.floor(new Date(s.takenAt).getTime() / 3_600_000) * 3_600_000).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" });
  const crewRow = (c: Stats["crews"][number]) => (
    <a key={c.id} href={`/crew/${c.id}`} className="sa-crew">
      <i style={{ background: c.color }} />
      <span style={{ minWidth: 0 }}>
        <div className="n">{c.name}</div>
        <div className="l">{c.leader}</div>
      </span>
    </a>
  );
  const seg = (v: number) => `${m.total > 0 ? Math.max(0, (v / m.total) * 100) : 0}%`;

  return (
    <div className="sa" ref={ref} style={{ height: h ?? undefined, opacity: h ? 1 : 0 }}>
      <style>{CSS}</style>
      {header(`Updated every hour · ${hour}`)}

      {tab === "Game" ? (
        <div className="sa-hero" style={{ textAlign: "center" }}>
          <small>Total money</small>
          <b>{short(m.total)}</b>
          <div className="sub">~{short(perPlayer)} per player</div>
          <div className="sa-stack">
            <i style={{ width: seg(m.cash), background: "#e4c04d" }} />
            <i style={{ width: seg(m.bank), background: "#8fdf9a" }} />
            <i style={{ width: seg(m.crewBanks), background: "#7fb3d5" }} />
            <i style={{ width: seg(m.casinoChips), background: "#e0584f" }} />
          </div>
          <div className="sa-lg">
            <span><u style={{ background: "#e4c04d" }} />Cash {pc(m.cash, m.total)}</span>
            <span><u style={{ background: "#8fdf9a" }} />Bank {pc(m.bank, m.total)}</span>
            <span><u style={{ background: "#7fb3d5" }} />Crews {pc(m.crewBanks, m.total)}</span>
            <span><u style={{ background: "#e0584f" }} />Chips {pc(m.casinoChips, m.total)}</span>
          </div>
        </div>
      ) : (
        <div className="sa-hero">
          <div className="r">
            <div>
              <b>{n(s.players.total)}</b>
              <small>Players</small>
            </div>
            <div>
              <b style={{ color: "#8fdf9a" }}>{n(s.players.alive)}</b>
              <small>Alive</small>
            </div>
            <div>
              <b style={{ color: "#e0584f" }}>{n(s.players.dead)}</b>
              <small>Dead</small>
            </div>
          </div>
          <div className="sa-split">
            <i style={{ width: `${alivePct}%`, background: "linear-gradient(90deg,#4fa862,#8fdf9a)" }} />
            <i style={{ width: `${100 - alivePct}%`, background: "#7a2a22" }} />
          </div>
          <div className="sa-leg">
            <span>{pc(s.players.alive, s.players.total)} alive</span>
            <span>{pc(s.players.dead, s.players.total)} dead</span>
          </div>
        </div>
      )}

      <div className="sa-seg">
        {TABS.map((t) => (
          <button key={t} type="button" className={tab === t ? "on" : undefined} onClick={() => setTab(t)}>
            {t}
          </button>
        ))}
      </div>

      <div className="sa-list" {...swipe}>
        {tab === "Site" && (
          <>
            <Card title="Right now">
              <Row label="Most online this round" value={n(s.site.peakOnline)} />
              <Row label="Registrations (24h)" value={n(s.site.registered24h)} />
              <Row label="Deaths (24h)" value={n(s.site.deaths24h)} />
            </Card>
            <Card title="Crime">
              <Row label="Total crimes" value={n(s.crimes.total)} />
              <Row sub label="Crimes" value={n(s.crimes.crimes)} />
              <Row sub label="Cars stolen" value={n(s.crimes.cars)} />
              <Row sub label="Organised crimes" value={n(s.crimes.organised)} />
            </Card>
            <Card title="Busts">
              <Row label="Total busts" value={n(s.busts.won)} />
              <Row label="Failed busts" value={n(s.busts.failed)} />
              <Row label="Best success streak" value={n(s.busts.bestStreak)} />
              <Row label="Worst fail streak" value={n(s.busts.worstStreak)} />
            </Card>
          </>
        )}

        {tab === "Game" && (
          <>
            <Card title="Money">
              <Row label="Cash on hand" value={gbp(m.cash)} />
              <Row label="Bank accounts" value={gbp(m.bank)} />
              <Row label="Crew cash" value={gbp(m.crewBanks)} />
              <Row label="Casino chips" value={gbp(m.casinoChips)} />
            </Card>
            <Card title="Booze">
              <Row label="Crates bought" value={n(s.booze.bought)} />
              <Row label="Crates sold" value={n(s.booze.sold)} />
            </Card>
            <Card title="Other">
              <Row label="Messages sent" value={n(s.messages)} />
              <Row label="Bullets" value={n(bu.total)} extra={s.players.alive > 0 ? `~${n(bu.onHand / s.players.alive)} each` : undefined} />
              <Row sub label="On hand" value={n(bu.onHand)} extra={pc(bu.onHand, bu.total)} />
              <Row sub label="In factories" value={n(bu.factories)} extra={pc(bu.factories, bu.total)} />
            </Card>
          </>
        )}

        {tab === "Crews" && (
          <>
            <Card title={`Staff (${staffCrews.length}/${MAX_STAFF_CREWS})`}>
              {staffCrews.length === 0 ? <div className="sa-msg">No staff crew yet.</div> : staffCrews.map(crewRow)}
            </Card>
            <Card title={`Crews (${playerCrews.length}/${MAX_CREWS})`}>
              {playerCrews.length === 0 ? <div className="sa-msg">There are no crews yet.</div> : playerCrews.map(crewRow)}
            </Card>
          </>
        )}

        {tab === "Ranks" && (
          <>
            {s.ranks.length > 0 && (
              <Card title="Ranks (alive)">
                {s.ranks.map((r) => (
                  <div key={r.rank} className="sa-row" style={{ display: "block" }}>
                    <div style={{ display: "flex", justifyContent: "space-between" }}>
                      <span>{r.rank}</span>
                      <b>
                        {n(r.players)}
                        <em>{pc(r.players, s.players.alive)}</em>
                      </b>
                    </div>
                    <div className="sa-bar">
                      <i style={{ width: `${s.players.alive > 0 ? (r.players / s.players.alive) * 100 : 0}%` }} />
                    </div>
                  </div>
                ))}
              </Card>
            )}
            {s.topBusters.length > 0 && (
              <Card title="Top 10 busters">
                {s.topBusters.map((b, i) => (
                  <a key={b.username} href={`/profile/${encodeURIComponent(b.username)}`} className="sa-bust">
                    <span className="no">{i + 1}</span>
                    <span className="pic">
                      {b.picture && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={b.picture} alt="" />
                      )}
                    </span>
                    <span className="u">{b.username}</span>
                    <span className="v">
                      {n(b.busts)}
                      <small>{b.success.toFixed(2)}%</small>
                    </span>
                  </a>
                ))}
              </Card>
            )}
          </>
        )}
      </div>
    </div>
  );
}
