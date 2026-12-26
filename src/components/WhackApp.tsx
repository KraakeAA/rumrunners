"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { useAppFit } from "@/lib/useAppFit";
import { characterSrcs } from "@/lib/character";
import { ShootoutPref } from "@/components/WhackSection";

// App only. Whack: three tabs you can swipe between (Found, Hunting, Witness). Tap Kill on a found target and his
// shoot window opens: a scope with his picture, the chance buttons and the shot. The logic is the same as the website page.

type Hunt = {
  id: string;
  targetName: string;
  tier: string;
  status: string;
  foundAt: string;
  foundCity: string | null;
  windowEndsAt: string | null;
  targetCity: string | null;
  targetGender: string | null;
  bulletsNeeded: number | null;
  layered?: boolean;
};
type Statement = { id: string; victimName: string; city: string; createdAt: string; inEscrow: boolean; opened: boolean; killerName: string | null };
type Mission = { username: string; mission: number; title: string; city: string; here: boolean; hp: number; maxHp: number; bullets: number; health: number; protection: number };
type Data = {
  mission: Mission | null;
  city: string;
  firepower: number;
  shielded: boolean;
  shieldUntil: string | null;
  bullets: number;
  hunts: Hunt[];
  statements: Statement[];
};
type Sel = { k: "hunt"; id: string } | { k: "boss" } | null;
type Tab = "found" | "hunting" | "witness";
const TABS: Tab[] = ["found", "hunting", "witness"];
const SCENES = ["01-london-street", "02-dockside", "03-back-alley"];

const INFO = [
  "Hire a detective on the Search page. When he finds your man, he shows up under Found.",
  "Get to his city with a gun in your hand, then tap Kill. You get one shot before the trail goes cold.",
  "Pick your chance of killing him: 50%, 75%, 90% or 100%. A bigger chance costs more bullets, and none is ever certain. If he survives, the detective is gone and you must hire again.",
  "Witness statements: when someone is gunned down in front of you, you may be asked to give one. Open it to see who did it, or leave it closed. Opening can't be undone. A closed statement can be traded through Escrow and may be worth more."
];

const CSS = `
.wk{position:relative;display:flex;flex-direction:column;gap:8px;box-sizing:border-box;overflow:hidden;font-family:Georgia,"Times New Roman",serif;color:#f1e8d3;transition:opacity .15s ease-out;max-width:520px;margin:0 auto}
.wk button{font-family:inherit;-webkit-tap-highlight-color:transparent}
.wk-hd{position:relative;display:flex;align-items:center;justify-content:center;padding:7px 12px 8px;border:1.5px solid #a08340;border-radius:14px;background:linear-gradient(180deg,#34291a,#14110a);box-shadow:0 0 12px rgba(176,144,74,.25);flex:0 0 auto;min-height:34px;box-sizing:border-box}
.wk-hd:after{content:"";position:absolute;left:16px;right:16px;bottom:0;height:1px;background:linear-gradient(90deg,transparent,#d9b95f 20%,#f3e0a0 50%,#d9b95f 80%,transparent)}
.wk-hd .t{font-size:16px;letter-spacing:5px;color:#f3e6bd;text-transform:uppercase;text-shadow:0 1px 3px #000}
.wk-hd .b{position:absolute;left:12px;top:50%;transform:translateY(-50%);background:none;border:0;padding:4px 2px;font-size:14px;color:#e4c482;cursor:pointer}
.wk-hd .c{position:absolute;right:10px;top:50%;transform:translateY(-50%);width:22px;height:22px;padding:0;border-radius:50%;border:1px solid #8a7038;background:none;color:#e4c482;font-size:12px;cursor:pointer}
.wk-st{display:grid;grid-template-columns:1fr 1fr 1fr;border:1px solid #2c2a1d;border-radius:13px;background:#0e1713;flex:0 0 auto}
.wk-st div{text-align:center;padding:4px 0;border-right:1px solid #2c2a1d}
.wk-st div:last-child{border:0}
.wk-st small{display:block;font-size:11px;color:#8f8873}
.wk-st span{font-size:13px}
.wk-seg{display:flex;gap:6px;flex:0 0 auto}
.wk-seg button{flex:1;padding:7px 0;border-radius:99px;border:1px solid #3a372f;background:#101310;color:#8f8873;font-size:13px;cursor:pointer}
.wk-seg button.on{color:#f3e6bd;border:1.5px solid #b0904a;background:linear-gradient(180deg,#2b2614,#171409)}
.wk-dots{display:flex;justify-content:center;gap:5px;flex:0 0 auto;margin-top:-3px}
.wk-dots i{width:4px;height:4px;border-radius:2px;background:#3a372f}
.wk-dots i.on{width:14px;background:#b0904a}
.wk-list{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;display:flex;flex-direction:column;gap:8px;animation:wkIn .18s ease-out}
@keyframes wkIn{from{opacity:.4}to{opacity:1}}
.wk-row{display:flex;align-items:center;gap:10px;padding:9px;border-radius:13px;border:1px solid #2c2a1d;background:#0e1713;flex:0 0 auto}
.wk-row.hot{border:1.5px solid #a08340}
.wk-row.boss{border:1.5px solid #8f3a2e;background:#150f0c}
.wk-av{position:relative;width:44px;height:44px;border-radius:50%;overflow:hidden;background:#14201a;border:1.5px solid #4d4426;flex:0 0 auto;display:grid;place-items:center;font-size:17px;color:#d2b783}
.wk-row.hot .wk-av{border-color:#b0904a}
.wk-mid{flex:1;min-width:0}
.wk-mid b{display:block;font-weight:400;font-size:15px;color:#f7efdb;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.wk-mid i{display:block;font-style:normal;font-size:11px;color:#b7ad93;margin-top:1px}
.wk-mid em{font-style:normal;color:#e4c04d}
.wk-k{flex:0 0 auto;padding:9px 15px;border-radius:12px;border:1.5px solid #e4c482;background:linear-gradient(180deg,#d8b45a 0,#b0904a 48%,#8a6e30 52%,#6f5624 100%);color:#1a1405;font:700 13px Georgia,serif;letter-spacing:3px;box-shadow:0 3px 0 #3d2f10,inset 0 1px 0 rgba(255,255,255,.45);cursor:pointer}
.wk-k:active{transform:translateY(2px);box-shadow:0 1px 0 #3d2f10}
.wk-k.go{padding:7px 10px;border:1px solid #4d4426;background:linear-gradient(180deg,#2a281c,#1a1810);color:#c9bfa6;font:12px/1.2 Georgia,serif;letter-spacing:0;box-shadow:none;text-align:center}
.wk-tag{flex:0 0 auto;font-size:11px;padding:2px 9px;border-radius:99px;border:1px solid #8ec9e8;color:#8ec9e8}
.wk-bar{height:5px;border-radius:3px;background:#1b1a12;margin-top:6px;overflow:hidden}
.wk-bar u{display:block;height:100%;background:linear-gradient(90deg,#5b9ec4,#8ec9e8)}
.wk-empty{padding:26px 14px;text-align:center;font-size:13px;color:#9a917b;line-height:1.45}
.wk-note{flex:0 0 auto;font-size:11px;color:#8ec9e8;text-align:center;line-height:1.35}
.wk-pan{flex:0 0 auto;border:1.5px solid #a08340;border-radius:15px;background:#0e1713;padding:8px 8px 10px}
.wk-pt{display:flex;justify-content:space-between;font-size:11px;padding:0 4px 5px}
.wk-pt b{font-weight:400;letter-spacing:3px;color:#d9442f}
.wk-pt span{color:#8f8873}
.wk-scope{position:relative;height:min(160px,24vh);border-radius:10px;overflow:hidden;border:1px solid #4d4426;background:radial-gradient(circle at 50% 40%,#1a261f,#070b09)}
.wk-scope img{position:absolute;user-select:none;pointer-events:none}
.wk-scope svg{position:absolute;inset:0;width:100%;height:100%}
.wk-nm{text-align:center;font-size:22px;color:#f7efdb;letter-spacing:1px;text-shadow:0 1px 3px #000;margin-top:6px;overflow-wrap:anywhere}
.wk-sb{text-align:center;font-size:12px;color:#b7ad93;margin-top:1px}
.wk-sb em{font-style:normal;color:#e4c04d}
.wk-lab{flex:0 0 auto;font-size:11px;color:#8f8873;text-align:center;letter-spacing:2px;text-transform:uppercase}
.wk-pc{flex:0 0 auto;display:grid;grid-template-columns:repeat(4,1fr);gap:6px}
.wk-pc button{padding:6px 0;border-radius:10px;border:1px solid #3a372f;background:#101310;font-size:15px;color:#c9bfa6;cursor:pointer}
.wk-pc button small{display:block;font-size:11px;color:#8f8873}
.wk-pc button.on{border:1.5px solid #b0904a;background:linear-gradient(180deg,#2b2614,#171409);color:#f3e6bd}
.wk-hint{flex:0 0 auto;font-size:11px;color:#8f8873;text-align:center;line-height:1.35}
.wk-warn{flex:0 0 auto;padding:6px 9px;border-radius:10px;background:#3a1a15;border:1px solid #b3403a;font-size:12px;color:#ffd9d2;text-align:center;line-height:1.35}
.wk-go{display:block;width:100%;flex:0 0 auto;padding:13px;border-radius:15px;border:1.5px solid #e4c482;background:linear-gradient(180deg,#d8b45a 0,#b0904a 48%,#8a6e30 52%,#6f5624 100%);color:#1a1405;font:700 15px Georgia,serif;letter-spacing:4px;text-transform:uppercase;box-shadow:0 4px 0 #3d2f10,inset 0 1px 0 rgba(255,255,255,.45);cursor:pointer}
.wk-go:active:not(:disabled){transform:translateY(3px);box-shadow:0 1px 0 #3d2f10}
.wk-go:disabled{background:linear-gradient(180deg,#2a281c,#1a1810);border-color:#4d4426;color:#8f8873;box-shadow:0 4px 0 #0c0b08;cursor:default}
.wk-hp{height:8px;border-radius:4px;background:#0a0f0c;border:1px solid #3d4a41;overflow:hidden;margin:3px 0 7px}
.wk-hp u{display:block;height:100%}
.wk-dim{position:absolute;inset:0;z-index:5;background:rgba(0,0,0,.62)}
.wk-sheet{position:absolute;left:0;right:0;bottom:0;max-height:82%;z-index:6;display:flex;flex-direction:column;border-top:1.5px solid #a08340;border-radius:26px 26px 0 0;background:linear-gradient(180deg,#1a261f,#0c120e);padding:10px 16px 14px;box-shadow:0 -10px 30px rgba(0,0,0,.6)}
.wk-grab{width:44px;height:4px;border-radius:3px;background:#6b5d3a;margin:0 auto 10px;flex:0 0 auto}
.wk-body{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch}
.wk-body p{margin:0 0 9px;font-size:13px;line-height:1.5;color:#d4cab2}
.wk-toast{position:absolute;left:50%;top:34%;transform:translate(-50%,-50%);z-index:40;max-width:86%;padding:8px 16px;border-radius:14px;text-align:center;font:13px/1.35 Arial,Helvetica,sans-serif;color:#fff;box-shadow:0 4px 18px rgba(0,0,0,.65);pointer-events:none}
`;

const span = (ms: number) => {
  const t = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  return h > 0 ? `${h}h ${m}m` : m > 0 ? `${m}m ${t % 60}s` : `${t % 60}s`;
};
const hash = (s: string) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
const when = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", { timeZone: "Europe/London", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

// Tries each picture in turn; shows nothing if none exist.
function Pic({ srcs, style }: { srcs: string[]; style: CSSProperties }) {
  const [i, setI] = useState(0);
  if (i >= srcs.length) return null;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={srcs[i]} alt="" style={style} draggable={false} onError={() => setI(i + 1)} />;
}

// The target's head and shoulders, cut from his full-length picture.
function Face({ name, gender }: { name: string; gender: string | null }) {
  return (
    <>
      {name.slice(0, 1).toUpperCase()}
      <Pic key={String(gender)} srcs={characterSrcs(gender, "unarmed-plain")} style={{ position: "absolute", width: 253, height: 169, left: -104, top: -4, maxWidth: "none", background: "#14201a" }} />
    </>
  );
}

export default function WhackApp({
  onCash,
  isAdmin = false,
  onBack,
  onTravel
}: {
  onCash?: (money: number) => void;
  isAdmin?: boolean;
  onBack?: () => void;
  onTravel?: () => void;
}) {
  const { ref, h } = useAppFit();
  const [data, setData] = useState<Data | null>(null);
  const [tab, setTab] = useState<Tab>("found");
  const [sel, setSel] = useState<Sel>(null);
  const [pct, setPct] = useState(90);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [info, setInfo] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [toast, setToast] = useState<{ t: string; good: boolean } | null>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);
    const load = useCallback(async () => {
    try {
      const res = await fetch("/api/whack", { cache: "no-store" });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) setToast({ t: String(d.error ?? "The detectives could not be reached."), good: false });
      else setData(d);
    } catch {
      setToast({ t: "Unable to connect. Please try again.", good: false });
    }
  }, []);

  useEffect(() => {
    load();
    const tick = window.setInterval(() => setNow(Date.now()), 1000);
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

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 3400);
    return () => window.clearTimeout(id);
  }, [toast]);

  async function act(body: Record<string, string | number>, as: "sheet" | "toast") {
    setBusy(true);
    try {
      const res = await fetch("/api/whack", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setToast({ t: String(d.error ?? "That could not be completed."), good: false });
        load();
      } else {
        setData(d);
        if (typeof d.money === "number") onCash?.(d.money);
        if (as === "sheet") {
          setSel(null);
          setResult(String(d.message ?? "The shot has been fired."));
        } else if (d.message) setToast({ t: String(d.message), good: true });
      }
    } catch {
      setToast({ t: "Unable to connect. Please try again.", good: false });
    }
    setBusy(false);
  }

  const hunts = data?.hunts ?? [];
  const live = (x: Hunt) => x.status === "found" && (isAdmin || (x.windowEndsAt !== null && new Date(x.windowEndsAt).getTime() > now));
  const found = hunts.filter(live);
  const hunting = hunts.filter((x) => x.status === "searching");
  const unopened = (data?.statements ?? []).filter((x) => !x.opened).length;
  const foundCount = found.length + (data?.mission ? 1 : 0);
  const whereOf = (x: Hunt) => x.targetCity ?? x.foundCity;
  const hereFor = (x: Hunt) => isAdmin || data?.city === whereOf(x);
  const picked = sel?.k === "hunt" ? hunts.find((x) => x.id === sel.id) : undefined;
  const open = (s: Sel) => {
    setPct(90);
    setSel(s);
  };

  // If the target is gone (shot, gone cold), go back to the list.
  useEffect(() => {
    if (data && sel?.k === "hunt" && !(picked && live(picked))) setSel(null);
    if (data && sel?.k === "boss" && !data.mission) setSel(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, now]);

  const swipe = (e: React.TouchEvent, end: boolean) => {
    const t = e.changedTouches[0];
    if (!end) {
      touch.current = { x: t.clientX, y: t.clientY };
      return;
    }
    const s = touch.current;
    touch.current = null;
    if (!s) return;
    const dx = t.clientX - s.x;
    const dy = t.clientY - s.y;
    if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    const i = TABS.indexOf(tab) + (dx < 0 ? 1 : -1);
    if (i >= 0 && i < TABS.length) setTab(TABS[i]);
  };

  const killBtn = (x: { here: boolean; city: string | null }, onKill: () => void) =>
    x.here ? (
      <button type="button" className="wk-k" onClick={onKill}>KILL</button>
    ) : (
      <button type="button" className="wk-k go" onClick={() => onTravel?.()}>Go to<br />{x.city ?? "his city"}</button>
    );

  const list = () => {
    if (!data) return <div className="wk-empty">Loading…</div>;
    if (tab === "found") {
      const m = data.mission;
      if (foundCount === 0) return <div className="wk-empty">No one has been found yet. Hire a detective on the Search page.</div>;
      return (
        <>
          {m && (
            <div className="wk-row boss">
              <div className="wk-av"><Face name={m.username} gender={null} /></div>
              <div className="wk-mid">
                <b>{m.username}</b>
                <i>Mission {m.mission} · {m.city}</i>
              </div>
              {killBtn({ here: m.here, city: m.city }, () => open({ k: "boss" }))}
            </div>
          )}
          {found.map((x) => (
            <div key={x.id} className="wk-row hot">
              <div className="wk-av"><Face name={x.targetName} gender={x.targetGender} /></div>
              <div className="wk-mid">
                <b>{x.targetName}</b>
                <i>In {whereOf(x) ?? "Unknown"} · <em>{x.windowEndsAt ? span(new Date(x.windowEndsAt).getTime() - now) : "—"} left</em></i>
              </div>
              {killBtn({ here: hereFor(x), city: whereOf(x) }, () => open({ k: "hunt", id: x.id }))}
            </div>
          ))}
        </>
      );
    }
    if (tab === "hunting") {
      if (hunting.length === 0) return <div className="wk-empty">No detective is out looking. Hire one on the Search page.</div>;
      return hunting.map((x) => {
        const left = new Date(x.foundAt).getTime() - now;
        return (
          <div key={x.id} className="wk-row">
            <div className="wk-av"><Face name={x.targetName} gender={null} /></div>
            <div className="wk-mid">
              <b>{x.targetName}</b>
              <i>{x.tier} · report in {span(left)}</i>
              <div className="wk-bar"><u style={{ width: `${Math.max(4, Math.min(100, 100 - left / 360000))}%` }} /></div>
            </div>
            <span className="wk-tag">Searching</span>
          </div>
        );
      });
    }
    if (data.statements.length === 0) return <div className="wk-empty">You have no witness statements.</div>;
    return data.statements.map((x) => (
      <div key={x.id} className="wk-row">
        <div className="wk-av">{x.victimName.slice(0, 1).toUpperCase()}</div>
        <div className="wk-mid">
          <b>{x.victimName}</b>
          <i>Gunned down in {x.city} · {when(x.createdAt)}</i>
          {x.opened && <i style={{ color: "#f7efdb", marginTop: 3 }}>You saw <span style={{ color: "#e0584f" }}>{x.killerName}</span> do it.</i>}
        </div>
        {x.opened ? <span className="wk-tag" style={{ color: "#9be39f", borderColor: "#9be39f" }}>Opened</span> : x.inEscrow ? <span className="wk-tag">In escrow</span> : (
          <button type="button" className="wk-k go" disabled={busy} onClick={() => act({ action: "openStatement", id: x.id }, "toast")}>Open</button>
        )}
      </div>
    ));
  };
    const reticle = (
    <svg viewBox="0 0 300 150" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
      <circle cx="150" cy="75" r="66" fill="none" stroke="#b0904a" strokeWidth="1.5" strokeDasharray="2 8" />
      <circle cx="150" cy="75" r="44" fill="none" stroke="#4d4426" strokeWidth="1" />
      <g stroke="#d9442f" strokeWidth="1.4" fill="none">
        <path d="M150 3v60M150 87v60M6 75h112M182 75h112" />
        <circle cx="150" cy="75" r="22" />
      </g>
      <circle cx="150" cy="75" r="4" fill="#d9442f" />
      <path d="M12 12h18M12 12v18M288 12h-18M288 12v18M12 138h18M12 138v-18M288 138h-18M288 138v-18" stroke="#e4c482" strokeWidth="1.6" fill="none" />
    </svg>
  );

  const shootWindow = () => {
    if (sel?.k === "boss" && data?.mission) {
      const m = data.mission;
      const ready = !busy && m.here && data.firepower > 0 && data.bullets >= m.bullets;
      return (
        <>
          <div className="wk-pan">
            <div className="wk-pt"><b>MISSION {m.mission}</b><span>{data.bullets.toLocaleString("en-GB")} bullets</span></div>
            <div className="wk-scope">{reticle}</div>
            <div className="wk-nm">{m.username}</div>
            <div className="wk-sb">{m.title} · {m.city}</div>
          </div>
          <div style={{ flex: "0 0 auto", fontSize: 12 }}>
            <div style={{ display: "flex", justifyContent: "space-between" }}><span>{m.username}</span><span style={{ color: "#f09a8c" }}>{m.hp} / {m.maxHp}</span></div>
            <div className="wk-hp"><u style={{ width: `${Math.max(0, Math.min(100, (m.hp / m.maxHp) * 100))}%`, background: "#b3261e" }} /></div>
            <div style={{ display: "flex", justifyContent: "space-between" }}><span>You</span><span style={{ color: m.health < 30 ? "#f09a8c" : "#7fe08f" }}>{m.health} / 100</span></div>
            <div className="wk-hp"><u style={{ width: `${Math.max(0, Math.min(100, m.health))}%`, background: "#2f8a4a" }} /></div>
          </div>
          <div className="wk-hint">
            {data.firepower <= 0 ? "Equip a gun in Character first." : data.bullets < m.bullets ? `You need ${m.bullets} bullets a round.` : `No detective needed. Protection ${m.protection} keeps you standing.`}
          </div>
          <button type="button" className="wk-go" disabled={!ready} onClick={() => act({ action: "boss" }, "sheet")}>Open fire · {m.bullets.toLocaleString("en-GB")}</button>
        </>
      );
    }
    if (!picked) return null;
    const where = whereOf(picked);
    const here = hereFor(picked);
    const cost = (p: number) => (picked.bulletsNeeded === null ? null : Math.max(1, Math.ceil((picked.bulletsNeeded * p) / 50)));
    const scene = SCENES[hash(picked.id) % SCENES.length];
    return (
      <>
        <div className="wk-pan">
          <div className="wk-pt"><b>TARGET FOUND</b><span>{(data?.bullets ?? 0).toLocaleString("en-GB")} bullets</span></div>
          <div className="wk-scope">
            <Pic srcs={[`/images/whack/${scene}.webp`]} style={{ width: "100%", height: "100%", objectFit: "cover", left: 0, top: 0, opacity: 0.85 }} />
            <Pic
              key={String(picked.targetGender)}
              srcs={characterSrcs(picked.targetGender, "unarmed-plain")}
              style={{ width: 527, height: 351, maxWidth: "none", left: "50%", marginLeft: -263, top: -18 }}
            />
            {reticle}
          </div>
          <div className="wk-nm">{picked.targetName}</div>
          <div className="wk-sb">In {where ?? "Unknown"} · trail goes cold in <em>{picked.windowEndsAt ? span(new Date(picked.windowEndsAt).getTime() - now) : "—"}</em></div>
        </div>
        {here && picked.layered && <div className="wk-warn">His crew's layers are up. The men in front of him are still standing, so a shot at him now will kill you instead. Break the layers first.</div>}
        {!here && <div className="wk-warn">Take the railway to {where} first.</div>}
        <div className="wk-lab">Chance to kill</div>
        <div className="wk-pc">
          {[50, 75, 90, 100].map((p) => (
            <button key={p} type="button" className={pct === p ? "on" : ""} disabled={busy} onClick={() => setPct(p)}>
              {p}%<small>{cost(p) === null ? "—" : cost(p)!.toLocaleString("en-GB")}</small>
            </button>
          ))}
        </div>
        <div className="wk-hint">Bullets are used up, whatever happens.{data && data.firepower <= 0 ? " Equip a gun in Character first." : ""}</div>
        <button type="button" className="wk-go" disabled={busy || !here || (data?.firepower ?? 0) <= 0} onClick={() => act({ action: "shoot", id: picked.id, percent: pct }, "sheet")}>
          Take the shot
        </button>
        <div className="wk-hint">One shot only. Miss, and the detective is gone.</div>
      </>
    );
  };

  const inWindow = sel !== null && (sel.k === "boss" || picked);
  return (
    <div ref={ref} className="wk" style={{ height: h ?? undefined, opacity: h ? 1 : 0 }}>
      <style>{CSS}</style>
      <div className="wk-hd">
        {inWindow ? (
          <button type="button" className="b" onClick={() => setSel(null)}>‹ Targets</button>
        ) : (
          onBack && <button type="button" className="b" onClick={onBack}>‹ Home</button>
        )}
        <span className="t">Whack</span>
        {!inWindow && <button type="button" className="c" aria-label="How Whack works" onClick={() => setInfo(true)}>i</button>}
      </div>

      {inWindow ? (
        shootWindow()
      ) : (
        <>
          {data && (
            <div className="wk-st">
              <div><small>Location</small><span>{data.city}</span></div>
              <div><small>Firepower</small><span style={{ color: data.firepower === 0 ? "#e08f7f" : undefined }}>{data.firepower}</span></div>
              <div><small>Bullets</small><span>{data.bullets.toLocaleString("en-GB")}</span></div>
            </div>
          )}
          <div className="wk-seg">
            <button type="button" className={tab === "found" ? "on" : ""} onClick={() => setTab("found")}>Found{foundCount ? ` (${foundCount})` : ""}</button>
            <button type="button" className={tab === "hunting" ? "on" : ""} onClick={() => setTab("hunting")}>Hunting{hunting.length ? ` (${hunting.length})` : ""}</button>
            <button type="button" className={tab === "witness" ? "on" : ""} onClick={() => setTab("witness")}>Witness{unopened ? ` (${unopened})` : ""}</button>
          </div>
          <div className="wk-dots">{TABS.map((t) => <i key={t} className={t === tab ? "on" : ""} />)}</div>
          {data?.shielded && data.shieldUntil && (
            <div className="wk-note">New-player protection until {new Date(data.shieldUntil).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}. Hiring a detective ends it.</div>
          )}
          <div key={tab} className="wk-list" onTouchStart={(e) => swipe(e, false)} onTouchEnd={(e) => swipe(e, true)}>
            {list()}
          </div>
        </>
      )}

      {info && (
        <>
          <div className="wk-dim" onClick={() => setInfo(false)} />
          <div className="wk-sheet" role="dialog" aria-label="How Whack works">
            <div className="wk-grab" />
            <div style={{ fontSize: 18, color: "#f3e6bd", marginBottom: 8, letterSpacing: 2 }}>How Whack works</div>
            <div className="wk-body">
              {INFO.map((t, i) => <p key={i}>{t}</p>)}
              <ShootoutPref />
            </div>
            <button type="button" className="wk-go" style={{ marginTop: 8 }} onClick={() => setInfo(false)}>Close</button>
          </div>
        </>
      )}

      {result !== null && (
        <>
          <div className="wk-dim" />
          <div className="wk-sheet" role="dialog" aria-label="The shot">
            <div className="wk-grab" />
            <div style={{ fontSize: 18, color: "#f3e6bd", marginBottom: 8, letterSpacing: 2 }}>The shot</div>
            <div className="wk-body"><p>{result}</p></div>
            <button type="button" className="wk-go" style={{ marginTop: 8 }} onClick={() => setResult(null)}>OK</button>
          </div>
        </>
      )}

      {toast && (
        <div className="wk-toast" style={{ background: toast.good ? "rgba(30,90,45,.96)" : "rgba(122,40,30,.96)", border: `1px solid ${toast.good ? "#6fcf6f" : "#e25a48"}` }}>
          {toast.t}
        </div>
      )}
    </div>
  );
}
