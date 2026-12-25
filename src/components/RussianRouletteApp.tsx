"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { GIFT_SUPPLIES } from "@/lib/forumgift";
import { useAppFit } from "@/lib/useAppFit";
import { useIsApp } from "@/lib/useIsApp";
import { setGameUrl } from "@/lib/gameurl";
import { GameChat } from "@/components/GameChat";

// The Game Room: Russian roulette hosted by an admin. A list of games, a game that everyone can watch, and the host's create screen.
// Everything is decided on the server (src/lib/russianroulette.ts). This screen only shows it and asks the server to act.

type Ev = { t: string; k: "start" | "click" | "bang" | "fell" | "win" | "cancel"; name?: string; round?: number };
type Seat = { username: string; order: number; alive: boolean; diedRound: number | null };
type Game = {
  id: string;
  title: string;
  status: "lobby" | "live" | "finished" | "cancelled";
  seatCount: number;
  taken: number;
  prize: { label: string; kind: string; key: string | null; amount: number };
  hostName: string;
  round: number;
  rounds: number;
  nextPullAt: string | null;
  turnName: string | null;
  winnerName: string | null;
  watching: number;
  seats?: Seat[];
  log?: Ev[];
  mine?: { seated: boolean; alive: boolean };
};

const CSS = `
.gr{position:relative;display:flex;flex-direction:column;gap:9px;box-sizing:border-box;overflow:hidden;font-family:Georgia,"Times New Roman",serif;color:#f1e8d3;max-width:520px;margin:0 auto;width:100%;transition:opacity .15s ease-out}
.gr button,.gr input,.gr select{font-family:inherit;-webkit-tap-highlight-color:transparent}
.gr-hd{position:relative;display:flex;align-items:center;justify-content:center;height:38px;flex:0 0 auto}
.gr-hd:after{content:"";position:absolute;left:0;right:0;bottom:0;height:1px;background:linear-gradient(90deg,transparent,#8a7038 25%,#c9a959 50%,#8a7038 75%,transparent)}
.gr-hd .t{font-size:14px;letter-spacing:3px;color:#e9dcb4;text-transform:uppercase;max-width:54%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.gr-hd .b{position:absolute;left:2px;top:50%;transform:translateY(-50%);background:none;border:0;padding:6px 2px;font-size:14px;color:#c9a959;cursor:pointer}
.gr-sc{flex:1 1 0px;height:0;min-height:0;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;display:flex;flex-direction:column;gap:10px;padding-bottom:6px}
.gr.web{height:auto !important;overflow:visible}.gr.web .gr-sc{flex:none;height:auto;overflow:visible}
.gr .gr-l{font:10px Arial;letter-spacing:1.8px;color:#8a8f80;text-transform:uppercase;padding:0 6px;margin-bottom:-4px;flex:0 0 auto}
.gr-evt{border:1.5px solid #a08340;border-radius:18px;background:radial-gradient(ellipse at 100% 0,rgba(176,144,74,.2),transparent 60%),#0c130f;padding:14px;flex:0 0 auto;cursor:pointer;text-align:left;color:inherit;width:100%;display:block;box-sizing:border-box}
.gr-evt .gr-ti{font-size:22px;color:#f3e6bd;margin:10px 0 3px}
.gr-evt .gr-sub{font:12.5px Arial;color:#9a9580;line-height:1.5}
.gr-pr{display:flex;justify-content:space-between;align-items:flex-end;margin:12px 0 4px}
.gr-pr .k{font:10px Arial;letter-spacing:2px;color:#8a8f80}
.gr-pr .v{font-size:20px;font-weight:600;color:#e9d49a}
.gr-grp{border:1px solid rgba(176,144,74,.28);border-radius:16px;background:linear-gradient(180deg,rgba(255,255,255,.035),rgba(255,255,255,.015));overflow:hidden;flex:0 0 auto}
.gr-r{display:flex;align-items:center;gap:12px;padding:11px 14px;border-top:1px solid rgba(255,255,255,.06);width:100%;box-sizing:border-box;background:none;border-left:0;border-right:0;border-bottom:0;color:inherit;text-align:left;cursor:pointer}
.gr-r:first-child{border-top:0}
.gr-r .m{flex:1;min-width:0}.gr-r .n{font-size:14.5px;color:#f1e8d3}.gr-r .s{font:11.5px Arial;color:#80866f;margin-top:2px}
.gr-r .cnt{font:11px Arial;color:#80866f;text-align:right}.gr-r .cnt b{display:block;font-size:14px;color:#cfc6ab;font-weight:600}
.gr-ic{width:36px;height:36px;border-radius:11px;display:grid;place-items:center;color:#c9a959;font-size:16px;background:rgba(176,144,74,.1);flex:0 0 auto}
.gr-bd{font:700 9.5px Arial;letter-spacing:1px;padding:3px 8px;border-radius:99px;border:1px solid;flex:0 0 auto;display:inline-block}
.gr-bd.live{color:#e0786b;border-color:#7a2a24;background:rgba(224,88,76,.1)}.gr-bd.ok{color:#6fcf8a;border-color:#3f7a55}.gr-bd.gold{color:#d9b95f;border-color:#8a7038}
.gr-btn{display:block;width:100%;box-sizing:border-box;padding:13px 20px;border-radius:12px;border:0;background:linear-gradient(180deg,#cfae5c,#a98a3e);color:#1a1405;font:700 12px Arial;letter-spacing:1.6px;text-transform:uppercase;text-align:center;cursor:pointer;flex:0 0 auto}
.gr-btn:disabled{opacity:.45}
.gr-gh{display:block;width:100%;box-sizing:border-box;padding:11px 14px;border-radius:12px;border:1px solid rgba(176,144,74,.5);background:none;color:#d9c07a;font:13px Arial;text-align:center;cursor:pointer;flex:0 0 auto}
.gr-gh.red{color:#e0786b;border-color:rgba(224,88,76,.5)}
.gr-stage{border:1.5px solid #a08340;border-radius:20px;background:radial-gradient(ellipse at 50% 0,rgba(176,144,74,.22),transparent 60%),#0a110d;padding:14px 12px 14px;flex:0 0 auto}
.gr-top{display:flex;justify-content:space-between;align-items:center}
.gr-watch{font:11px Arial;color:#cfc6ab}
.gr-rd{text-align:center;font:11px Arial;letter-spacing:3px;color:#c9a959;margin-top:10px}
.gr-pips{display:flex;gap:6px;justify-content:center;margin:6px 0 2px}.gr-pips i{width:30px;height:5px;border-radius:3px;background:rgba(255,255,255,.1)}.gr-pips .d{background:#8a7038}.gr-pips .c{background:#e9d49a;box-shadow:0 0 8px #e0b94a}
.gr-big{position:relative;width:216px;height:216px;margin:12px auto 8px;border-radius:50%;border:2px solid #6b5d3a;background:radial-gradient(circle,#18211b 35%,#0a0f0c);box-shadow:inset 0 0 30px #000}
.gr-seat{position:absolute;width:56px;height:56px;margin:-28px 0 0 -28px;border-radius:50%;display:grid;place-items:center;font-size:20px;border:2px solid #b0904a;background:#1b2a21;color:#f1e8d3;box-sizing:border-box}
.gr-seat.out{border-color:#5a2a26;background:#1a0f0e;color:#8a4a44}
.gr-seat.empty{border:2px dashed #4a4f49;background:transparent;color:#6b5d3a}
.gr-seat.now{border-color:#f0d27a;background:#3a3015;box-shadow:0 0 18px #e0b94a;color:#fff;animation:grp 1.4s ease-in-out infinite}
.gr-seat.win{border-color:#f0d27a;background:#3a3015;box-shadow:0 0 24px #e0b94a;color:#fff}
.gr-seat.hit{animation:grs .5s ease-in-out 2}
.gr-hub{position:absolute;left:50%;top:50%;width:60px;height:60px;margin:-30px 0 0 -30px;border-radius:50%;background:#14130c;border:1.5px solid #6b5d3a;display:grid;place-items:center;font:700 10px Arial;letter-spacing:1px;color:#c9a959;text-align:center;line-height:1.3}
.gr-spot{text-align:center;font-size:22px;color:#f3e6bd;margin-top:4px;min-height:30px}
.gr-spot small{display:block;font:12px Arial;color:#8f8873;margin-top:4px;letter-spacing:.5px}
.gr-spot.bang{color:#e0786b;animation:grs .5s ease-in-out 2}.gr-spot.click{color:#6fcf8a}
.gr-big2{font-size:34px;letter-spacing:4px;display:block}
.gr-pot{text-align:center;margin-top:10px}.gr-pot .k{font:10px Arial;letter-spacing:2px;color:#8a8f80}.gr-pot .v{font-size:22px;font-weight:600;color:#e9d49a}
.gr-pl{display:flex;align-items:center;gap:10px;padding:9px 14px;border-top:1px solid rgba(255,255,255,.06);font-size:14px}
.gr-pl:first-child{border-top:0}
.gr-pl .a{width:28px;height:28px;border-radius:50%;display:grid;place-items:center;font-size:12px;background:#1b2a21;border:1px solid rgba(176,144,74,.4);color:#e9dcb4;flex:0 0 auto}
.gr-pl .st{margin-left:auto;font:600 10.5px Arial;letter-spacing:1px}
.gr-log{font:12px Arial;color:#9a9580;line-height:1.75;padding:10px 14px}.gr-log b{color:#d9c07a;font-weight:600}
.gr-in{width:100%;box-sizing:border-box;border:1px solid rgba(255,255,255,.14);border-radius:12px;background:rgba(0,0,0,.35);padding:11px 13px;font:14px Arial;color:#f1e8d3;flex:0 0 auto}
.gr-seg{display:flex;border:1px solid rgba(176,144,74,.4);border-radius:12px;overflow:hidden;flex:0 0 auto}.gr-seg button{flex:1;padding:10px 0;font:13px Arial;color:#8f8873;background:none;border:0;cursor:pointer}.gr-seg .on{background:rgba(176,144,74,.2);color:#f3e6bd}
.gr-note{position:absolute;left:12px;right:12px;bottom:10px;z-index:5;padding:10px 14px;border-radius:12px;background:#1d2418;border:1px solid #8a7038;color:#f3e6bd;font:13px Arial;text-align:center;box-shadow:0 6px 18px rgba(0,0,0,.6)}
.gr-note.bad{border-color:#7a2a24;color:#e8a89f}
.gr-cyl{display:block;width:100%;max-width:300px;margin:8px auto 2px;overflow:visible}
.gr-cyl .ch{fill:#17231c;stroke:#6b5d3a;stroke-width:2}
.gr-cyl .ch.now{fill:#3a3015;stroke:#f0d27a;stroke-width:4;transform-box:fill-box;transform-origin:center;animation:grb 1.3s ease-in-out infinite}
.gr-cyl.tense .ch.now{animation-duration:.5s}
.gr-cyl .ch.out{fill:#1a0f0e;stroke:#5a2a26}
.gr-cyl .ch.win{fill:#3a3015;stroke:#f0d27a;stroke-width:4}
.gr-cyl .ch.empty{fill:none;stroke:#4a4f49;stroke-dasharray:5 5}
.gr-cyl .ch.hit{animation:grs .5s ease-in-out 3}
.gr-cyl .ini{font:700 20px Georgia,serif;fill:#f1e8d3;text-anchor:middle}
.gr-cyl .nm{font:10px Arial;fill:#a8a08a;text-anchor:middle}
.gr-cyl .out+.ini,.gr-cyl .out~.ini{fill:#8a4a44}
.gr-cyl .rim{fill:none;stroke:#a08340;stroke-width:2}
.gr-cyl .spin{transform-box:fill-box;transform-origin:center;animation:grr 40s linear infinite}
.gr-cyl.tense .spin{animation-duration:4s}
.gr-cyl .cnt{font:700 30px Georgia,serif;fill:#f3e6bd;text-anchor:middle}
.gr-cyl .cnt.red{fill:#e0786b}
.gr-cyl .sm{font:700 9px Arial;fill:#c9a959;letter-spacing:2px;text-anchor:middle}
.gr-flash{position:fixed;inset:0;z-index:70;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;pointer-events:none;animation:grf 2.6s ease-out forwards}
.gr-flash.bang{background:rgba(110,10,6,.82)}
.gr-flash b{display:block;font:700 76px Georgia,serif;letter-spacing:8px;color:#fff;text-shadow:0 0 30px #ff4a3a}
.gr-flash span{font:20px Georgia,serif;color:#ffd9d3;margin-top:6px}
.gr-click{text-align:center;font:700 12px Arial;letter-spacing:2px;color:#6fcf8a;margin-top:2px;min-height:16px}
.gr-win{text-align:center;padding:12px;border:1.5px solid #f0d27a;border-radius:16px;background:rgba(176,144,74,.16);margin-top:6px}
.gr-win b{display:block;font-size:24px;color:#f3e6bd;letter-spacing:2px}
.gr-win span{font:12px Arial;color:#cfc6ab}
.gr-rules{border:1px solid rgba(176,144,74,.35);border-radius:16px;padding:10px 14px;font:13px/1.55 Arial;color:#b9b39c;flex:0 0 auto}
.gr-rules ol{margin:6px 0 0;padding-left:18px}.gr-rules li{margin-bottom:5px}.gr-rules b{color:#e9dcb4}
@keyframes grb{0%,100%{transform:scale(1)}50%{transform:scale(1.1)}}
@keyframes grr{to{transform:rotate(360deg)}}
@keyframes grf{0%{opacity:0}8%{opacity:1}70%{opacity:1}100%{opacity:0}}
@keyframes grp{0%,100%{box-shadow:0 0 10px #e0b94a}50%{box-shadow:0 0 26px #f0d27a}}
@keyframes grs{0%,100%{transform:translateX(0)}25%{transform:translateX(-5px)}75%{transform:translateX(5px)}}
`;

const POLL_LIST = 5000;
const POLL_GAME = 2000;

function mmss(ms: number) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

async function post(payload: Record<string, unknown>) {
  const r = await fetch("/api/russianroulette", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
  const d = await r.json().catch(() => ({}));
  return { ok: r.ok, data: d as { error?: string; message?: string; id?: string } };
}

export function RussianRouletteApp({ onBack, initialId = "" }: { onBack: () => void; initialId?: string }) {
  const isApp = useIsApp();
  const { ref, h } = useAppFit();
  const [view, setView] = useState<"list" | "game" | "new">(initialId ? "game" : "list");
  const [openId, setOpenId] = useState(initialId);
  // The address follows the game, so a refresh comes back to the same one.
  useEffect(() => {
    setGameUrl("roulette", view === "game" ? openId : "");
  }, [view, openId]);
  const [games, setGames] = useState<Game[] | null>(null);
  const [game, setGame] = useState<Game | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [err, setErr] = useState("");
  const [note, setNote] = useState<{ text: string; bad: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const skew = useRef(0);
  const [now, setNow] = useState(() => Date.now());

  const noteTimer = useRef(0);
  const flash = useCallback((text: string, bad = false) => {
    setNote({ text, bad });
    window.clearTimeout(noteTimer.current);
    noteTimer.current = window.setTimeout(() => setNote(null), 3200);
  }, []);

  // A clock for the countdown.
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(t);
  }, []);

  const loadList = useCallback(async () => {
    try {
      const r = await fetch("/api/russianroulette", { cache: "no-store" });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        setErr(d.error || "Unable to load the Game Room.");
        return;
      }
      setErr("");
      skew.current = d.serverNow ? new Date(d.serverNow).getTime() - Date.now() : 0;
      setGames(d.games ?? []);
      setIsAdmin(!!d.isAdmin);
    } catch {
      setErr("Unable to load the Game Room.");
    }
  }, []);

  const loadGame = useCallback(async (id: string) => {
    try {
      const r = await fetch(`/api/russianroulette?id=${encodeURIComponent(id)}`, { cache: "no-store" });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        setErr(d.error || "Unable to load this game.");
        return;
      }
      setErr("");
      skew.current = d.serverNow ? new Date(d.serverNow).getTime() - Date.now() : 0;
      setGame(d.game);
      setIsAdmin(!!d.isAdmin);
    } catch {
      setErr("Unable to load this game.");
    }
  }, []);

  useEffect(() => {
    if (view === "list") {
      loadList();
      const t = window.setInterval(loadList, POLL_LIST);
      return () => window.clearInterval(t);
    }
    if (view === "game" && openId) {
      loadGame(openId);
      const t = window.setInterval(() => loadGame(openId), POLL_GAME);
      return () => window.clearInterval(t);
    }
    return undefined;
  }, [view, openId, loadList, loadGame]);

  async function act(payload: Record<string, unknown>, after?: (id?: string) => void) {
    if (busy) return;
    setBusy(true);
    const res = await post(payload);
    setBusy(false);
    if (!res.ok) {
      flash(res.data.error || "That didn't work.", true);
      return;
    }
    flash(res.data.message || "Done.");
    if (after) after(res.data.id);
    if (view === "game" && openId) loadGame(openId);
  }

  const open = (id: string) => {
    setGame(null);
    setOpenId(id);
    setView("game");
  };

  const title = view === "new" ? "New game" : view === "game" ? game?.title ?? "Game" : "Game Room";
  const back = view === "list" ? onBack : () => setView("list");

  return (
    <div ref={ref} className={isApp ? "gr" : "gr web"} style={{ height: isApp ? h ?? undefined : 700, opacity: isApp ? (h ? 1 : 0) : 1 }}>
            <style>{CSS}</style>
      <div className="gr-hd">
        <button type="button" className="b" onClick={back}>
          ‹ Back
        </button>
        <span className="t">{title}</span>
      </div>

      {err && !games && view === "list" ? <div style={{ padding: 20, textAlign: "center", color: "#e8a89f", font: "13px Arial" }}>{err}</div> : null}

      {view === "list" && games ? <List games={games} isAdmin={isAdmin} open={open} onNew={() => setView("new")} skew={skew.current} now={now} /> : null}

      {view === "new" ? (
        <NewGame
          busy={busy}
          onCreate={(payload) =>
            act({ action: "create", ...payload }, (id) => {
              if (id) open(id);
              else setView("list");
            })
          }
        />
      ) : null}

      {view === "game" && game ? <GameScreen g={game} isAdmin={isAdmin} busy={busy} act={act} now={now + skew.current} /> : null}
      {view === "game" && !game && !err ? <div style={{ padding: 30, textAlign: "center", color: "#8f8873", font: "13px Arial" }}>Loading…</div> : null}
      {view === "game" && !game && err ? <div style={{ padding: 20, textAlign: "center", color: "#e8a89f", font: "13px Arial" }}>{err}</div> : null}

      {note ? <div className={`gr-note${note.bad ? " bad" : ""}`}>{note.text}</div> : null}
    </div>
  );
}

function Badge({ g }: { g: Game }) {
  if (g.status === "live") return <span className="gr-bd live">● LIVE</span>;
  if (g.status === "lobby") return <span className="gr-bd ok">OPEN {g.taken}/{g.seatCount}</span>;
  if (g.status === "finished") return <span className="gr-bd gold">WON · {g.winnerName ?? "none"}</span>;
  return <span className="gr-bd gold">CANCELLED</span>;
}

function List({ games, isAdmin, open, onNew }: { games: Game[]; isAdmin: boolean; open: (id: string) => void; onNew: () => void; skew: number; now: number }) {
  const active = games.filter((g) => g.status === "lobby" || g.status === "live");
  const past = games.filter((g) => g.status === "finished");
  return (
    <div className="gr-sc">
      {active.length === 0 ? (
        <div className="gr-grp">
          <div className="gr-r" style={{ cursor: "default" }}>
            <span className="gr-ic">🎲</span>
            <div className="m">
              <div className="n">No game tonight yet</div>
              <div className="s">An admin hosts Russian roulette here. Check back soon.</div>
            </div>
          </div>
        </div>
      ) : null}
      {active.map((g) => (
        <button key={g.id} type="button" className="gr-evt" onClick={() => open(g.id)}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <Badge g={g} />
            <span className="gr-watch">👁 {g.watching} watching</span>
          </div>
          <div className="gr-ti">{g.title}</div>
          <div className="gr-sub">
            Hosted by {g.hostName}. {g.seatCount} players, one survivor.
          </div>
          <div className="gr-pr">
            <div>
              <div className="k">PRIZE</div>
              <div className="v">{g.prize.label}</div>
            </div>
            <div style={{ textAlign: "right" }}>
              <div className="k">SEATS</div>
              <div className="v" style={{ color: "#f1e8d3" }}>
                {g.taken} / {g.seatCount}
              </div>
            </div>
          </div>
          <span className="gr-btn" style={{ marginTop: 10 }}>
            {g.status === "live" ? "Watch live" : "Open"}
          </span>
        </button>
      ))}
      {isAdmin ? (
        <button type="button" className="gr-gh" onClick={onNew}>
          + Host a new game
        </button>
      ) : null}
      {past.length ? (
        <>
          <div className="gr-l">Past games</div>
          <div className="gr-grp">
            {past.map((g) => (
              <button key={g.id} type="button" className="gr-r" onClick={() => open(g.id)}>
                <span className="gr-ic">👑</span>
                <div className="m">
                  <div className="n">{g.title}</div>
                  <div className="s">Survivor {g.winnerName ?? "none"} · {g.seatCount} players</div>
                </div>
                <div className="cnt">
                  <b>{g.prize.label}</b>prize
                </div>
              </button>
            ))}
          </div>
        </>
      ) : null}
    </div>
  );
}

function NewGame({ busy, onCreate }: { busy: boolean; onCreate: (p: Record<string, unknown>) => void }) {
  const [title, setTitle] = useState("Russian Roulette");
  const [seats, setSeats] = useState(6);
  const [kind, setKind] = useState("cash");
  const [key, setKey] = useState<string>(GIFT_SUPPLIES[0]?.key ?? "");
  const [amount, setAmount] = useState("30000000");
  return (
    <div className="gr-sc">
      <div className="gr-l">Game</div>
      <input className="gr-in" value={title} maxLength={60} onChange={(e) => setTitle(e.target.value)} placeholder="Title" />
      <div className="gr-l">Seats</div>
      <div className="gr-seg">
        {[2, 3, 4, 5, 6].map((n) => (
          <button key={n} type="button" className={seats === n ? "on" : ""} onClick={() => setSeats(n)}>
            {n}
          </button>
        ))}
      </div>
      <div className="gr-l">Prize for the survivor</div>
      <div className="gr-seg">
        {[
          ["cash", "Cash"],
          ["bullets", "Bullets"],
          ["gold", "Gold"],
          ["supply", "Item"]
        ].map(([k, label]) => (
          <button key={k} type="button" className={kind === k ? "on" : ""} onClick={() => setKind(k)}>
            {label}
          </button>
        ))}
      </div>
      {kind === "supply" ? (
        <select className="gr-in" value={key} onChange={(e) => setKey(e.target.value)}>
          {GIFT_SUPPLIES.map((s) => (
            <option key={s.key} value={s.key}>
              {s.name}
            </option>
          ))}
        </select>
      ) : null}
      <input className="gr-in" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^0-9]/g, ""))} placeholder="Amount" />
      <div style={{ font: "11.5px Arial", color: "#80866f", lineHeight: 1.5, padding: "0 6px" }}>
        Players sit for free. When you press Start the gun is loaded in secret, and one player pulls every minute. Whoever is hit dies for real. The last one alive wins the prize.
      </div>
      <button
        type="button"
        className="gr-btn"
        disabled={busy}
        onClick={() => onCreate({ title, seats, prize: { kind, key: kind === "supply" ? key : null, amount: Number(amount) } })}
      >
        Open the game
      </button>
    </div>
  );
}

function GameScreen({
  g,
  isAdmin,
  busy,
  act,
  now
}: {
  g: Game;
  isAdmin: boolean;
  busy: boolean;
  act: (p: Record<string, unknown>, after?: (id?: string) => void) => void;
  now: number;
}) {
  const seats = g.seats ?? [];
  const log = g.log ?? [];
  const lobby = g.status === "lobby";
  const live = g.status === "live";
  const done = g.status === "finished";
  const [sure, setSure] = useState(false);
  const [rules, setRules] = useState(lobby);
  const [flash, setFlash] = useState<{ k: "bang" | "click"; name: string } | null>(null);
  const seenT = useRef<string | null>(null);
  useEffect(() => {
    if (!sure) return undefined;
    const t = window.setTimeout(() => setSure(false), 4000);
    return () => window.clearTimeout(t);
  }, [sure]);
    const last = [...log].reverse().find((e) => e.k === "click" || e.k === "bang");
  const lastAge = last ? now - new Date(last.t).getTime() : Infinity;
  const showResult = live && !!last && lastAge < 22000;
  const left = g.nextPullAt ? new Date(g.nextPullAt).getTime() - now : 0;
  const tense = live && !showResult && left > 0 && left < 10000;

  // A new pull is announced across the screen once: a red BANG for a death, a quiet CLICK for a miss.
  useEffect(() => {
    if (!last) return undefined;
    if (seenT.current === null) {
      seenT.current = last.t;
      return undefined;
    }
    if (seenT.current === last.t) return undefined;
    seenT.current = last.t;
    if (Date.now() - new Date(last.t).getTime() > 8000) return undefined;
    setFlash({ k: last.k === "bang" ? "bang" : "click", name: last.name ?? "" });
    const t = window.setTimeout(() => setFlash(null), 2600);
    return () => window.clearTimeout(t);
  }, [last?.t]); // eslint-disable-line react-hooks/exhaustive-deps

  const count = Math.max(2, g.seatCount);
  const slots = Array.from({ length: count }, (_, k) => {
    const a = ((-90 + (k * 360) / count) * Math.PI) / 180;
    return { x: 150 + 98 * Math.cos(a), y: 150 + 98 * Math.sin(a) };
  });
  const turnIdx = seats.findIndex((s) => s.username === g.turnName && s.alive);
  const hitIdx = showResult && last?.k === "bang" ? seats.findIndex((s) => s.username === last.name) : -1;
  const aliveN = seats.filter((s) => s.alive).length;
  const secs = Math.max(0, Math.ceil(left / 1000));

  let hub: ReactNode;
  if (lobby) hub = <><text className="sm" x="150" y="143">WAITING</text><text className="cnt" x="150" y="172">{g.taken}/{g.seatCount}</text></>;
  else if (done) hub = <text className="cnt" x="150" y="162">{g.winnerName ? "♛" : "✕"}</text>;
  else if (g.status === "cancelled") hub = <text className="sm" x="150" y="154">CANCELLED</text>;
  else if (showResult) hub = <text className={`cnt${last?.k === "bang" ? " red" : ""}`} x="150" y="162" style={{ fontSize: 22 }}>{last?.k === "bang" ? "BANG" : "CLICK"}</text>;
  else hub = <><text className="sm" x="150" y="140">NEXT PULL</text><text className={`cnt${tense ? " red" : ""}`} x="150" y="172">{secs > 59 ? mmss(left) : secs}</text></>;

  return (
    <div className="gr-sc">
      {flash && flash.k === "bang" ? (
        <div className="gr-flash bang">
          <b>BANG</b>
          <span>{flash.name} is dead</span>
        </div>
      ) : null}
      <div className="gr-stage">
        <div className="gr-top">
          {lobby ? <span className="gr-bd ok">LOBBY OPEN</span> : live ? <span className="gr-bd live">● LIVE</span> : <span className="gr-bd gold">{done ? "FINISHED" : "CANCELLED"}</span>}
          <span className="gr-watch">👁 {g.watching} watching</span>
        </div>
        {live ? (
          <>
            <div className="gr-rd">ROUND {g.round} OF {g.rounds} · {aliveN} LEFT · 1 BULLET</div>
            <div className="gr-pips">
              {Array.from({ length: g.rounds }, (_, k) => (
                <i key={k} className={k < g.round - 1 ? "d" : k === g.round - 1 ? "c" : ""} />
              ))}
            </div>
          </>
        ) : null}

        <svg className={`gr-cyl${tense ? " tense" : ""}`} viewBox="0 0 300 300" role="img" aria-label="The revolver cylinder, one chamber for each player">
          <circle cx="150" cy="150" r="144" fill="#0a0f0c" stroke="#6b5d3a" strokeWidth="2" />
          <g className="spin">
            <circle className="rim" cx="150" cy="150" r="138" strokeDasharray="3 9" />
          </g>
          <circle cx="150" cy="150" r="46" fill="#14130c" stroke="#6b5d3a" strokeWidth="1.5" />
          {slots.map((p, k) => {
            const s = seats[k];
            let cls = "ch";
            let ini = "+";
            let name = "";
            if (!s) cls += " empty";
            else {
              ini = s.username.charAt(0).toUpperCase();
              name = s.username.length > 8 ? s.username.slice(0, 7) + "…" : s.username;
              if (!s.alive) {
                cls += " out";
                ini = "✕";
              } else if (done && g.winnerName === s.username) {
                cls += " win";
                ini = "♛";
              } else if (live && k === turnIdx && !showResult) cls += " now";
              if (k === hitIdx) cls += " hit";
            }
            return (
              <g key={k}>
                <circle className={cls} cx={p.x} cy={p.y} r="34" />
                <text className="ini" x={p.x} y={p.y + (name ? 2 : 7)}>{ini}</text>
                {name ? <text className="nm" x={p.x} y={p.y + 19}>{name}</text> : null}
              </g>
            );
          })}
          {hub}
        </svg>

        <div className="gr-spot">
          {lobby ? (
            <>
              {g.taken} of {g.seatCount} seats taken<small>The host starts the game when the seats are ready</small>
            </>
          ) : g.status === "cancelled" ? (
            <>The game was cancelled</>
          ) : done ? null : showResult && last ? (
            <>
              <span className={`gr-big2 ${last.k === "bang" ? "bang" : "click"}`} style={{ color: last.k === "bang" ? "#e0786b" : "#6fcf8a" }}>{last.k === "bang" ? "BANG" : "CLICK"}</span>
              {last.name} {last.k === "bang" ? "is dead" : "survives"}
            </>
          ) : (
            <>
              {g.turnName ?? "…"}
              <small>{left > 0 ? (tense ? "has the gun to their head…" : `pulls the trigger in ${mmss(left)}`) : "pulls the trigger…"}</small>
            </>
          )}
        </div>
        {done && g.winnerName ? (
          <div className="gr-win">
            <b>♛ {g.winnerName} survives</b>
            <span>The last one standing wins {g.prize.label}</span>
          </div>
        ) : (
          <div className="gr-pot">
            <div className="k">PRIZE FOR THE SURVIVOR</div>
            <div className="v">{g.prize.label}</div>
          </div>
        )}
      </div>

      {lobby && !isAdmin ? (
        g.mine?.seated ? (
          <div className="gr-win" style={{ marginTop: 0 }}>
            <b style={{ fontSize: 16 }}>You are seated</b>
            <span>There is no leaving once you sit down. Stay close.</span>
          </div>
        ) : (
          <button type="button" className="gr-btn" disabled={busy || g.taken >= g.seatCount} onClick={() => act({ action: "join", id: g.id })}>
            {g.taken >= g.seatCount ? "Full" : "Take a seat"}
          </button>
        )
      ) : null}
      {lobby && !isAdmin ? <div style={{ font: "11.5px Arial", color: "#80866f", textAlign: "center", lineHeight: 1.5 }}>Seats are free, but once you sit you can't leave. If the gun finds you, you die for real. Last one alive wins the prize.</div> : null}

      {isAdmin && (lobby || live) ? (
        <>
          {lobby ? (
            <button type="button" className="gr-btn" disabled={busy || g.taken < 2} onClick={() => act({ action: "start", id: g.id })}>
              Start the game ({g.taken} seated)
            </button>
          ) : null}
          <button
            type="button"
            className="gr-gh red"
            disabled={busy}
            onClick={() => {
              if (!sure) {
                setSure(true);
                return;
              }
              setSure(false);
              act({ action: "cancel", id: g.id });
            }}
          >
            {sure ? "Tap again to cancel the game" : "Cancel game"}
          </button>
        </>
      ) : null}

      <button type="button" className="gr-gh" onClick={() => setRules((v) => !v)}>
        {rules ? "Hide the rules" : "How it works"}
      </button>
      {rules ? (
        <div className="gr-rules">
          <b>The rules</b>
          <ol>
            <li>Up to six players take a seat for free. You need to be rank {3} or higher. The host starts the game and the seating order is drawn by the game.</li>
            <li>The gun has <b>one chamber for every player left</b> and <b>one bullet</b>. Nobody knows which chamber it is in.</li>
            <li>Every minute the next player pulls the trigger. <b>Click</b> means they live. <b>Bang</b> means they die, for real, the same as being shot.</li>
            <li>After a bang the gun is reloaded with a new bullet for everyone still alive, and the next round begins.</li>
            <li>In a round every player has the <b>same chance</b> of getting the bullet. Nobody can change it, not even the host.</li>
            <li>The last player alive <b>wins the prize</b>. It is paid to them straight away and they get a letter.</li>
            <li>If you die somewhere else while the game is on, you are out of it.</li>
          </ol>
        </div>
      ) : null}

      <GameChat kind="roulette" gameId={g.id} isAdmin={isAdmin} hostName={g.hostName} canWrite={g.status !== "cancelled"} />

      {seats.length ? (
        <>
          <div className="gr-l">Players</div>
          <div className="gr-grp">
            {seats.map((s) => (
              <div key={s.order + s.username} className="gr-pl">
                <span className="a">{s.username.charAt(0).toUpperCase()}</span>
                <span style={{ color: s.alive ? "#f1e8d3" : "#8a6a66" }}>{s.username}</span>
                <span className="st" style={{ color: !s.alive ? "#d9786b" : done && g.winnerName === s.username ? "#e9d49a" : g.turnName === s.username && live ? "#e0b94a" : "#6fcf8a" }}>
                  {!s.alive ? `DEAD · ROUND ${s.diedRound ?? ""}` : done && g.winnerName === s.username ? "SURVIVOR" : g.turnName === s.username && live ? "UP NEXT" : "ALIVE"}
                </span>
              </div>
            ))}
          </div>
        </>
      ) : null}

      {log.length ? (
        <>
          <div className="gr-l">What has happened</div>
          <div className="gr-grp">
            <div className="gr-log">
              {[...log].reverse().map((e, i) => (
                <div key={i}>
                  {e.k === "start" ? <><b>Start</b> The gun is loaded.</> : null}
                  {e.k === "click" ? <><b>Round {e.round}</b> {e.name} pulled. Click.</> : null}
                  {e.k === "bang" ? <><b>Round {e.round}</b> {e.name} pulled. Bang. Dead.</> : null}
                  {e.k === "fell" ? <><b>Round {e.round}</b> {e.name} died elsewhere and is out.</> : null}
                  {e.k === "win" ? <><b>Winner</b> {e.name} survives.</> : null}
                  {e.k === "cancel" ? <><b>Over</b> No survivor.</> : null}
                </div>
              ))}
            </div>
          </div>
        </>
      ) : null}
      <div style={{ font: "11px Arial", color: "#6b6b5c", textAlign: "center" }}>Hosted by {g.hostName}</div>
    </div>
  );
}
