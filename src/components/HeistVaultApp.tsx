"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { GIFT_SUPPLIES } from "@/lib/forumgift";
import { useAppFit } from "@/lib/useAppFit";
import { useIsApp } from "@/lib/useIsApp";
import { setGameUrl } from "@/lib/gameurl";

// The Game Room: the Heist Vault hosted by an admin. A list of games, a game that everyone can watch, and the host's create screen.
// Everything is decided on the server (src/lib/heistvault.ts). This screen only shows it and asks the server to act.

type Reveal = {
  round: number;
  picks: { username: string; safe: number | null }[];
  caught: string[];
  clean: string[];
  replay: boolean;
  final: boolean;
};
type Seat = { username: string; order: number; alive: boolean; picked: boolean; outRound: number | null };
type Game = {
  id: string;
  title: string;
  status: "lobby" | "live" | "finished" | "cancelled";
  phase: string;
  seatCount: number;
  taken: number;
  prize: { label: string; kind: string; key: string | null; amount: number };
  hostName: string;
  round: number;
  rounds: number;
  phaseEndsAt: string | null;
  winners: string[];
  watching: number;
  seats?: Seat[];
  reveal?: Reveal | null;
  mine?: { seated: boolean; alive: boolean; pick: number | null };
};

const CSS = `
.hv{position:relative;display:flex;flex-direction:column;gap:9px;box-sizing:border-box;overflow:hidden;font-family:Georgia,"Times New Roman",serif;color:#f1e8d3;max-width:520px;margin:0 auto;width:100%;transition:opacity .15s ease-out}
.hv button,.hv input,.hv select{font-family:inherit;-webkit-tap-highlight-color:transparent}
.hv-hd{position:relative;display:flex;align-items:center;justify-content:center;height:38px;flex:0 0 auto}
.hv-hd:after{content:"";position:absolute;left:0;right:0;bottom:0;height:1px;background:linear-gradient(90deg,transparent,#8a7038 25%,#c9a959 50%,#8a7038 75%,transparent)}
.hv-hd .t{font-size:14px;letter-spacing:3px;color:#e9dcb4;text-transform:uppercase;max-width:54%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.hv-hd .b{position:absolute;left:2px;top:50%;transform:translateY(-50%);background:none;border:0;padding:6px 2px;font-size:14px;color:#c9a959;cursor:pointer}
.hv-sc{flex:1 1 0px;height:0;min-height:0;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;display:flex;flex-direction:column;gap:10px;padding-bottom:6px}
.hv.web{height:auto !important;overflow:visible}.hv.web .hv-sc{flex:none;height:auto;overflow:visible}
.hv .hv-l{font:10px Arial;letter-spacing:1.8px;color:#8a8f80;text-transform:uppercase;padding:0 6px;margin-bottom:-4px;flex:0 0 auto}
.hv-evt{border:1.5px solid #a08340;border-radius:18px;background:radial-gradient(ellipse at 100% 0,rgba(176,144,74,.2),transparent 60%),#0c130f;padding:14px;flex:0 0 auto;cursor:pointer;text-align:left;color:inherit;width:100%;display:block;box-sizing:border-box}
.hv-evt .hv-ti{font-size:21px;color:#f3e6bd;margin:10px 0 3px;overflow-wrap:anywhere}
.hv-evt .hv-sub{font:12.5px Arial;color:#9a9580;line-height:1.5;overflow-wrap:anywhere}
.hv-pr{display:flex;justify-content:space-between;align-items:flex-end;margin:12px 0 4px}
.hv-pr .k{font:10px Arial;letter-spacing:2px;color:#8a8f80}
.hv-pr .v{font-size:18px;font-weight:600;color:#e9d49a;overflow-wrap:anywhere;line-height:1.2}
.hv-pr>div{min-width:0;max-width:60%}
.hv-grp{border:1px solid rgba(176,144,74,.28);border-radius:16px;background:linear-gradient(180deg,rgba(255,255,255,.035),rgba(255,255,255,.015));overflow:hidden;flex:0 0 auto}
.hv-r{display:flex;align-items:center;gap:12px;padding:11px 14px;border-top:1px solid rgba(255,255,255,.06);width:100%;box-sizing:border-box;background:none;border-left:0;border-right:0;border-bottom:0;color:inherit;text-align:left;cursor:pointer}
.hv-r:first-child{border-top:0}
.hv-r .m{flex:1;min-width:0}.hv-r .n{font-size:14.5px;color:#f1e8d3;overflow-wrap:anywhere}.hv-r .s{font:11.5px Arial;color:#80866f;margin-top:2px;overflow-wrap:anywhere}
.hv-r .cnt{font:11px Arial;color:#80866f;text-align:right;max-width:38%;overflow-wrap:anywhere;flex:0 0 auto}.hv-r .cnt b{display:block;font-size:14px;color:#cfc6ab;font-weight:600}
.hv-ic{width:36px;height:36px;border-radius:11px;display:grid;place-items:center;color:#c9a959;font-size:16px;background:rgba(176,144,74,.1);flex:0 0 auto}
.hv-bd{font:700 9.5px Arial;letter-spacing:1px;padding:3px 8px;border-radius:99px;border:1px solid;flex:0 0 auto;display:inline-block}
.hv-bd.live{color:#e0786b;border-color:#7a2a24;background:rgba(224,88,76,.1)}.hv-bd.ok{color:#6fcf8a;border-color:#3f7a55}.hv-bd.gold{color:#d9b95f;border-color:#8a7038}
.hv-btn{display:block;width:100%;box-sizing:border-box;padding:13px 20px;border-radius:12px;border:0;background:linear-gradient(180deg,#cfae5c,#a98a3e);color:#1a1405;font:700 12px Arial;letter-spacing:1.6px;text-transform:uppercase;text-align:center;cursor:pointer;flex:0 0 auto}
.hv-btn:disabled{opacity:.45}
.hv-gh{display:block;width:100%;box-sizing:border-box;padding:11px 14px;border-radius:12px;border:1px solid rgba(176,144,74,.5);background:none;color:#d9c07a;font:13px Arial;text-align:center;cursor:pointer;flex:0 0 auto}
.hv-gh.red{color:#e0786b;border-color:rgba(224,88,76,.5)}
.hv-stage{border:1.5px solid #a08340;border-radius:20px;background:radial-gradient(ellipse at 50% 0,rgba(176,144,74,.22),transparent 60%),#0a110d;padding:14px 12px 14px;flex:0 0 auto}
.hv-top{display:flex;justify-content:space-between;align-items:center}
.hv-watch{font:11px Arial;color:#cfc6ab}
.hv-rd{text-align:center;font:11px Arial;letter-spacing:3px;color:#c9a959;margin-top:10px}
.hv-pips{display:flex;gap:6px;justify-content:center;margin:6px 0 2px}.hv-pips i{width:30px;height:5px;border-radius:3px;background:rgba(255,255,255,.1)}.hv-pips .d{background:#8a7038}.hv-pips .c{background:#e9d49a;box-shadow:0 0 8px #e0b94a}
.hv-vault{display:grid;grid-template-columns:repeat(3,1fr);gap:9px;margin:12px 0}
.hv-safe{aspect-ratio:1;border-radius:14px;border:2px solid #6b5d3a;background:linear-gradient(160deg,#27302a,#121813);display:grid;place-items:center;position:relative;font-size:26px;color:#c9a959;padding:0;cursor:default;box-sizing:border-box}
.hv-safe small{position:absolute;top:5px;left:8px;font:700 10px Arial;color:#8a8f80}
button.hv-safe{cursor:pointer}
.hv-safe.sel{border-color:#f0d27a;box-shadow:0 0 14px rgba(224,185,74,.5);background:#3a3015}
.hv-safe.hit{border-color:#7a2a24;background:#241210;color:#e0786b}
.hv-safe.ok{border-color:#3f7a55;background:#10241a;color:#6fcf8a}
.hv-av{position:absolute;bottom:4px;right:4px;display:flex;gap:2px}.hv-av b{width:17px;height:17px;border-radius:50%;background:#1b2a21;border:1px solid #b0904a;font:700 9px Arial;display:grid;place-items:center;color:#e9dcb4}
.hv-spot{text-align:center;font-size:19px;color:#f3e6bd;margin-top:2px;min-height:30px;overflow-wrap:anywhere;line-height:1.25;padding:0 4px}
.hv-spot small{display:block;font:12px Arial;color:#8f8873;margin-top:4px;letter-spacing:.5px}
.hv-spot.bad{color:#e0786b}.hv-spot.good{color:#6fcf8a}
.hv-big{font-size:26px;letter-spacing:2px;display:block}
.hv-bar{height:5px;background:rgba(255,255,255,.1);border-radius:3px;margin:10px 0 2px;overflow:hidden}.hv-bar i{display:block;height:100%;background:#e9d49a;transition:width .3s linear}
.hv-pot{text-align:center;margin-top:10px}.hv-pot .k{font:10px Arial;letter-spacing:2px;color:#8a8f80}.hv-pot .v{font-size:20px;font-weight:600;color:#e9d49a;overflow-wrap:anywhere;line-height:1.2}
.hv-pl{display:flex;align-items:center;gap:10px;padding:9px 14px;border-top:1px solid rgba(255,255,255,.06);font-size:14px;min-width:0}
.hv-pl .nm{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.hv-pl:first-child{border-top:0}
.hv-pl .a{width:28px;height:28px;border-radius:50%;display:grid;place-items:center;font-size:12px;background:#1b2a21;border:1px solid rgba(176,144,74,.4);color:#e9dcb4;flex:0 0 auto}
.hv-pl .st{margin-left:auto;font:600 10px Arial;letter-spacing:.6px;flex:0 0 auto;white-space:nowrap}
.hv-in{width:100%;box-sizing:border-box;border:1px solid rgba(255,255,255,.14);border-radius:12px;background:rgba(0,0,0,.35);padding:11px 13px;font:14px Arial;color:#f1e8d3;flex:0 0 auto}
.hv-seg{display:flex;border:1px solid rgba(176,144,74,.4);border-radius:12px;overflow:hidden;flex:0 0 auto}.hv-seg button{flex:1;padding:10px 0;font:13px Arial;color:#8f8873;background:none;border:0;cursor:pointer}.hv-seg .on{background:rgba(176,144,74,.2);color:#f3e6bd}
.hv-rules{font:11.5px Arial;color:#80866f;line-height:1.5;text-align:center;padding:0 6px;overflow-wrap:anywhere}
.hv-note{position:absolute;left:12px;right:12px;bottom:10px;z-index:5;padding:10px 14px;border-radius:12px;background:#1d2418;border:1px solid #8a7038;color:#f3e6bd;font:13px Arial;text-align:center;box-shadow:0 6px 18px rgba(0,0,0,.6)}
.hv-note.bad{border-color:#7a2a24;color:#e8a89f}
`;

const POLL_LIST = 5000;
const POLL_GAME = 2000;

function secs(ms: number) {
  return Math.max(0, Math.ceil(ms / 1000));
}

async function post(payload: Record<string, unknown>) {
  const r = await fetch("/api/heistvault", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
  const d = await r.json().catch(() => ({}));
  return { ok: r.ok, data: d as { error?: string; message?: string; id?: string } };
}

function names(list: string[]) {
  if (list.length <= 1) return list[0] ?? "";
  return `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}`;
}

export function HeistVaultApp({ onBack, initialId = "" }: { onBack: () => void; initialId?: string }) {
  const isApp = useIsApp();
  const { ref, h } = useAppFit();
  const [view, setView] = useState<"list" | "game" | "new">(initialId ? "game" : "list");
  const [openId, setOpenId] = useState(initialId);
  // The address follows the game, so a refresh comes back to the same one.
  useEffect(() => {
    setGameUrl("heist", view === "game" ? openId : "");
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
      const r = await fetch("/api/heistvault", { cache: "no-store" });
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
      const r = await fetch(`/api/heistvault?id=${encodeURIComponent(id)}`, { cache: "no-store" });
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

  const title = view === "new" ? "New game" : view === "game" ? game?.title ?? "Game" : "Heist Vault";
  const back = view === "list" ? onBack : () => setView("list");

  return (
    <div ref={ref} className={isApp ? "hv" : "hv web"} style={{ height: isApp ? h ?? undefined : 700, opacity: isApp ? (h ? 1 : 0) : 1 }}>
      <style>{CSS}</style>
      <div className="hv-hd">
        <button type="button" className="b" onClick={back}>
          ‹ Back
        </button>
        <span className="t">{title}</span>
      </div>

      {err && !games && view === "list" ? <div style={{ padding: 20, textAlign: "center", color: "#e8a89f", font: "13px Arial" }}>{err}</div> : null}
            {view === "list" && games ? <List games={games} isAdmin={isAdmin} open={open} onNew={() => setView("new")} /> : null}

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

      {note ? <div className={`hv-note${note.bad ? " bad" : ""}`}>{note.text}</div> : null}
    </div>
  );
}

function Badge({ g }: { g: Game }) {
  if (g.status === "live") return <span className="hv-bd live">● LIVE</span>;
  if (g.status === "lobby") return <span className="hv-bd ok">OPEN {g.taken}/{g.seatCount}</span>;
  if (g.status === "finished") return <span className="hv-bd gold">{g.winners.length ? `CRACKED · ${g.winners.length}` : "NO WINNER"}</span>;
  return <span className="hv-bd gold">CANCELLED</span>;
}

function List({ games, isAdmin, open, onNew }: { games: Game[]; isAdmin: boolean; open: (id: string) => void; onNew: () => void }) {
  const active = games.filter((g) => g.status === "lobby" || g.status === "live");
  const past = games.filter((g) => g.status === "finished");
  return (
    <div className="hv-sc">
      {active.length === 0 ? (
        <div className="hv-grp">
          <div className="hv-r" style={{ cursor: "default" }}>
            <span className="hv-ic">🔐</span>
            <div className="m">
              <div className="n">No heist tonight yet</div>
              <div className="s">An admin hosts the Heist Vault here. Check back soon.</div>
            </div>
          </div>
        </div>
      ) : null}
      {active.map((g) => (
        <button key={g.id} type="button" className="hv-evt" onClick={() => open(g.id)}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <Badge g={g} />
            <span className="hv-watch">👁 {g.watching} watching</span>
          </div>
          <div className="hv-ti">{g.title}</div>
          <div className="hv-sub">
            Hosted by {g.hostName}. {g.seatCount} players, {g.rounds} {g.rounds === 1 ? "round" : "rounds"}. Pick a safe nobody else picks.
          </div>
          <div className="hv-pr">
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
          <span className="hv-btn" style={{ marginTop: 10 }}>
            {g.status === "live" ? "Watch live" : "Open"}
          </span>
        </button>
      ))}
      {isAdmin ? (
        <button type="button" className="hv-gh" onClick={onNew}>
          + Host a new game
        </button>
      ) : null}
      {past.length ? (
        <>
          <div className="hv-l">Past games</div>
          <div className="hv-grp">
            {past.map((g) => (
              <button key={g.id} type="button" className="hv-r" onClick={() => open(g.id)}>
                <span className="hv-ic">💰</span>
                <div className="m">
                  <div className="n">{g.title}</div>
                  <div className="s">{g.winners.length ? `Cracked by ${names(g.winners)}` : "Nobody cracked it"}</div>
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
  const [title, setTitle] = useState("The Heist Vault");
  const [seats, setSeats] = useState(6);
  const [rounds, setRounds] = useState(3);
  const [kind, setKind] = useState("cash");
  const [key, setKey] = useState<string>(GIFT_SUPPLIES[0]?.key ?? "");
  const [amount, setAmount] = useState("10000000000");
  return (
    <div className="hv-sc">
      <div className="hv-l">Game</div>
      <input className="hv-in" value={title} maxLength={60} onChange={(e) => setTitle(e.target.value)} placeholder="Title" />
      <div className="hv-l">Players</div>
      <div className="hv-seg">
        {[4, 5, 6, 8].map((n) => (
          <button key={n} type="button" className={seats === n ? "on" : ""} onClick={() => setSeats(n)}>
            {n}
          </button>
        ))}
      </div>
      <div className="hv-l">Rounds</div>
      <div className="hv-seg">
        {[1, 2, 3].map((n) => (
          <button key={n} type="button" className={rounds === n ? "on" : ""} onClick={() => setRounds(n)}>
            {n}
          </button>
        ))}
      </div>
      <div className="hv-l">Prize (split between whoever is left)</div>
      <div className="hv-seg">
        {[
          ["cash", "Cash"],
          ["bullets", "Bullets"],
          ["gold", "Gold"],
          ["supply", "Item"]
        ].map(([k, label]) => (
          <button key={k} type="button" className={kind === k ? "on" : ""} onClick={() => {
              setKind(k);
              setAmount(k === "cash" ? "10000000000" : k === "bullets" ? "1000" : k === "gold" ? "10" : "1");
            }}>
            {label}
          </button>
        ))}
      </div>
      {kind === "supply" ? (
        <select className="hv-in" value={key} onChange={(e) => setKey(e.target.value)}>
          {GIFT_SUPPLIES.map((s) => (
            <option key={s.key} value={s.key}>
              {s.name}
            </option>
          ))}
        </select>
      ) : null}
      <input className="hv-in" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^0-9]/g, ""))} placeholder="Amount" />
      <div className="hv-rules">
        Players sit for free. Each round everyone secretly picks one of nine safes. Two or more on the same safe are caught and out, and so is anyone who doesn&apos;t lock in. Nobody dies. If everyone is caught, the round is played again.
      </div>
      <button
        type="button"
        className="hv-btn"
        disabled={busy}
        onClick={() => onCreate({ title, seats, rounds, prize: { kind, key: kind === "supply" ? key : null, amount: Number(amount) } })}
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
  const [sure, setSure] = useState(false);
  const [sel, setSel] = useState(0);
  useEffect(() => {
    if (!sure) return undefined;
    const t = window.setTimeout(() => setSure(false), 4000);
    return () => window.clearTimeout(t);
  }, [sure]);
  // A new round starts with nothing chosen.
  useEffect(() => {
    setSel(0);
  }, [g.round, g.phase]);

  const lobby = g.status === "lobby";
  const live = g.status === "live";
  const done = g.status === "finished";
  const picking = live && g.phase === "pick";
  const reveal = (live && g.phase === "reveal") || done ? g.reveal ?? null : null;
  const me = g.mine;
  const canPick = picking && !!me?.seated && !!me.alive && me.pick == null;
  const left = g.phaseEndsAt ? new Date(g.phaseEndsAt).getTime() - now : 0;
  const seen = useRef({ key: "", max: 0 });
  if (seen.current.key !== (g.phaseEndsAt ?? "")) seen.current = { key: g.phaseEndsAt ?? "", max: left };
  else seen.current.max = Math.max(seen.current.max, left);
  const total = Math.max(seen.current.max, 1000);
  const alive = seats.filter((s) => s.alive);
  const lockedIn = alive.filter((s) => s.picked).length;

  // Who is on each safe, once the round has been worked out.
  const onSafe = (n: number) => (reveal ? reveal.picks.filter((p) => p.safe === n).map((p) => p.username) : []);

  let spot: ReactNode;
  let spotCls = "";
  if (lobby) {
    spot = (
      <>
        {g.taken} of {g.seatCount} players seated<small>The host starts the game when the seats are ready</small>
      </>
          );
  } else if (g.status === "cancelled") {
    spot = <>The game was cancelled</>;
  } else if (done) {
    spotCls = g.winners.length ? "good" : "bad";
    spot = g.winners.length ? (
      <>
        <span className="hv-big">CRACKED</span>
        {names(g.winners)} {g.winners.length === 1 ? "takes" : "share"} the vault<small>The prize has been paid out</small>
      </>
    ) : (
      <>
        <span className="hv-big">NO WINNER</span>The vault stays shut
      </>
    );
  } else if (reveal) {
    if (reveal.replay) {
      spotCls = "bad";
      spot = (
        <>
          <span className="hv-big">ALL CAUGHT</span>Nobody clears it<small>The round is played again</small>
        </>
      );
    } else if (reveal.caught.length) {
      spotCls = "bad";
      spot = (
        <>
          <span className="hv-big">CAUGHT</span>
          {names(reveal.caught)} {reveal.caught.length === 1 ? "is" : "are"} out<small>{names(reveal.clean)} clear{reveal.clean.length === 1 ? "s" : ""} the round</small>
        </>
      );
    } else {
      spotCls = "good";
      spot = (
        <>
          <span className="hv-big">CLEAN</span>Everyone clears the round
        </>
      );
    }
  } else if (me?.seated && me.alive && me.pick != null) {
    spot = (
      <>
        Locked in safe {me.pick}
        <small>{lockedIn} of {alive.length} players have locked in · {secs(left)}s</small>
      </>
    );
  } else if (canPick) {
    spot = (
      <>
        Pick your safe
        <small>{lockedIn} of {alive.length} players have locked in · {secs(left)}s</small>
      </>
    );
  } else {
    spot = (
      <>
        The players are choosing
        <small>{lockedIn} of {alive.length} have locked in · {secs(left)}s</small>
      </>
    );
  }

  return (
    <div className="hv-sc">
      <div className="hv-stage">
        <div className="hv-top">
          {lobby ? <span className="hv-bd ok">LOBBY OPEN</span> : live ? <span className="hv-bd live">● LIVE</span> : <span className="hv-bd gold">{done ? "FINISHED" : "CANCELLED"}</span>}
          <span className="hv-watch">👁 {g.watching} watching</span>
        </div>
        {live || done ? (
          <>
            <div className="hv-rd">ROUND {Math.min(g.round, g.rounds)} OF {g.rounds}</div>
            <div className="hv-pips">
              {Array.from({ length: g.rounds }, (_, k) => (
                <i key={k} className={k < g.round - 1 || done ? "d" : k === g.round - 1 ? "c" : ""} />
              ))}
            </div>
          </>
        ) : null}
        <div className="hv-vault">
          {Array.from({ length: 9 }, (_, k) => {
            const n = k + 1;
            const who = onSafe(n);
            let cls = "hv-safe";
            let icon = "🔒";
            if (reveal) {
              if (who.length > 1) {
                cls += " hit";
                icon = "🚨";
              } else if (who.length === 1) {
                cls += " ok";
                icon = "💰";
              }
            } else if (picking && (me?.pick === n || sel === n)) {
              cls += " sel";
              icon = "🔑";
            }
            const inner = (
              <>
                <small>{n}</small>
                {icon}
                {who.length ? (
                  <span className="hv-av">
                    {who.slice(0, 3).map((w) => (
                      <b key={w}>{w.charAt(0).toUpperCase()}</b>
                    ))}
                  </span>
                ) : null}
              </>
            );
            return canPick ? (
              <button key={n} type="button" className={cls} onClick={() => setSel(n)}>
                {inner}
              </button>
            ) : (
              <div key={n} className={cls}>
                {inner}
              </div>
            );
          })}
        </div>
        <div className={`hv-spot ${spotCls}`}>{spot}</div>
        {picking ? (
          <div className="hv-bar">
            <i style={{ width: `${Math.max(0, Math.min(100, (left / total) * 100))}%` }} />
          </div>
        ) : null}
        <div className="hv-pot">
          <div className="k">PRIZE, SPLIT BETWEEN THE CLEAN</div>
          <div className="v">{g.prize.label}</div>
        </div>
      </div>

      {canPick ? (
        <button type="button" className="hv-btn" disabled={busy || !sel} onClick={() => act({ action: "pick", id: g.id, safe: sel })}>
          {sel ? `Lock in safe ${sel}` : "Choose a safe"}
        </button>
      ) : null}
      {picking && !canPick && me?.seated && me.alive && me.pick != null ? <div className="hv-rules">You are locked in. Wait for the others.</div> : null}
      {live && me?.seated && !me.alive ? <div className="hv-rules">You were caught and are out. Stay and watch the rest.</div> : null}

      {lobby && !isAdmin ? (
        me?.seated ? (
          <button type="button" className="hv-gh" disabled={busy} onClick={() => act({ action: "leave", id: g.id })}>
            Leave my seat
          </button>
        ) : (
          <button type="button" className="hv-btn" disabled={busy || g.taken >= g.seatCount} onClick={() => act({ action: "join", id: g.id })}>
            {g.taken >= g.seatCount ? "Full" : "Take a seat"}
          </button>
        )
      ) : null}
      {lobby && !isAdmin ? <div className="hv-rules">Seats are free. Each round, pick a safe nobody else picks. If two players pick the same one, the police catch them both and they&apos;re out. Nobody dies.</div> : null}
      {picking && !me?.seated && !isAdmin ? <div className="hv-rules">Pick a safe nobody else picks. Two or more players on the same safe are caught.</div> : null}

      {isAdmin && (lobby || live) ? (
        <>
          {lobby ? (
            <button type="button" className="hv-btn" disabled={busy || g.taken < 3} onClick={() => act({ action: "start", id: g.id })}>
              Start the game ({g.taken} seated)
            </button>
          ) : null}
          <button
            type="button"
            className="hv-gh red"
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

      {seats.length ? (
        <>
          <div className="hv-l">Players</div>
          <div className="hv-grp">
            {seats.map((s) => {
              let label = "SEATED";
              let color = "#6fcf8a";
              if (!s.alive) {
                label = `CAUGHT · ROUND ${s.outRound ?? ""}`;
                color = "#d9786b";
              } else if (done) {
                label = g.winners.includes(s.username) ? "CRACKED IT" : "NO WINNER";
                color = g.winners.includes(s.username) ? "#e9d49a" : "#d9786b";
              } else if (reveal) {
                label = "CLEAN";
              } else if (picking) {
                label = s.picked ? "LOCKED IN" : "CHOOSING";
                color = s.picked ? "#6fcf8a" : "#e0b94a";
              }
              return (
                <div key={s.order + s.username} className="hv-pl">
                  <span className="a">{s.username.charAt(0).toUpperCase()}</span>
                  <span className="nm" style={{ color: s.alive ? "#f1e8d3" : "#8a6a66" }}>{s.username}</span>
                  <span className="st" style={{ color }}>
                    {label}
                  </span>
                </div>
              );
            })}
          </div>
        </>
      ) : null}
      <div style={{ font: "11px Arial", color: "#6b6b5c", textAlign: "center" }}>Hosted by {g.hostName}</div>
    </div>
  );
}
