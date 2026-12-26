"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { useAppFit } from "@/lib/useAppFit";
import { characterSrcs } from "@/lib/character";
import { OC_CHOICES, OC_ITEMS, OC_ROLES, ocCost, ocOdds, VAULT_MAX, VAULT_MIN, type OcRole } from "@/lib/oc";

// App only. Organised Crime: the bank job. No team: the job card with a START A TEAM button, plus a Past jobs tab.
// In a team: four crew cards. Tap one to invite (and pick the position), choose kit, kick or withdraw. The logic is
// the same as the website page and uses the same /api/game/oc.

type Slot = {
  role: string;
  position?: string;
  roleName: string;
  state: "empty" | "invited" | "selecting" | "ready";
  username: string | null;
  gender?: string | null;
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
  leaderGender?: string | null;
  isLeader: boolean;
  leaderPercent: number;
  slots: Slot[];
};
type Invite = { ocId: string; leader: string; city: string; role: string; roleName: string; percent: number | null };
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
type Sheet = { k: "info" } | { k: "slot"; role: string } | { k: "shares" } | { k: "disband" } | null;
type Tab = "job" | "past";

const INFO = [
  "Rob the city bank with a team of four: you as leader, plus a weapons expert, an explosive expert and a driver. One of each, or the job fails.",
  "Starting a team costs a fee for the safe house. It is not refunded if you disband.",
  "Tap an open card to invite a player by name and pick their position. Each member pays for their own kit. The driver brings the car they have equipped.",
  "The leader sets everyone's share once. The four shares must add up to 100% and cannot be changed afterwards.",
  "When everyone is ready and the shares are set, the leader starts the job. The vault holds £240,000 to £400,000. The result arrives in your mail."
];

const CSS = `
.ocx{position:relative;display:flex;flex-direction:column;gap:8px;box-sizing:border-box;overflow:hidden;font-family:Georgia,"Times New Roman",serif;color:#f1e8d3;transition:opacity .15s ease-out;max-width:520px;margin:0 auto}
.ocx button,.ocx input{font-family:inherit;-webkit-tap-highlight-color:transparent}
.ocx-hd{position:relative;display:flex;align-items:center;justify-content:center;padding:7px 12px 8px;border:1.5px solid #a08340;border-radius:14px;background:linear-gradient(180deg,#34291a,#14110a);box-shadow:0 0 12px rgba(176,144,74,.25);flex:0 0 auto;min-height:34px;box-sizing:border-box}
.ocx-hd:after{content:"";position:absolute;left:16px;right:16px;bottom:0;height:1px;background:linear-gradient(90deg,transparent,#d9b95f 20%,#f3e0a0 50%,#d9b95f 80%,transparent)}
.ocx-hd .t{font-size:16px;letter-spacing:5px;color:#f3e6bd;text-transform:uppercase;text-shadow:0 1px 3px #000}
.ocx-hd .b{position:absolute;left:12px;top:50%;transform:translateY(-50%);background:none;border:0;padding:4px 2px;font-size:14px;color:#e4c482;cursor:pointer}
.ocx-hd .c{position:absolute;right:10px;top:50%;transform:translateY(-50%);width:22px;height:22px;padding:0;border-radius:50%;border:1px solid #8a7038;background:none;color:#e4c482;font-size:12px;cursor:pointer}
.ocx-seg{display:flex;gap:6px;flex:0 0 auto}
.ocx-seg button{flex:1;padding:7px 0;border-radius:99px;border:1px solid #3a372f;background:#101310;color:#8f8873;font-size:13px;cursor:pointer}
.ocx-seg button.on{color:#f3e6bd;border:1.5px solid #b0904a;background:linear-gradient(180deg,#2b2614,#171409)}
.ocx-hero{position:relative;flex:0 0 auto;height:min(150px,22vh);border:1.5px solid #a08340;border-radius:18px;overflow:hidden;background:#0a110d;box-shadow:0 0 18px rgba(176,144,74,.2)}
.ocx-hero .sh{position:absolute;inset:0;background:linear-gradient(180deg,rgba(9,16,12,.05),rgba(9,16,12,.92))}
.ocx-hero .car{position:absolute;right:8px;bottom:22px;width:34%;max-width:130px;height:auto;filter:drop-shadow(0 4px 6px #000);pointer-events:none}
.ocx-hero .t{position:absolute;left:12px;bottom:8px;right:12px}
.ocx-hero .t small{display:block;font-size:10px;letter-spacing:4px;color:#b0904a}
.ocx-hero .t b{display:block;font-weight:400;font-size:18px;color:#f7efdb;text-shadow:0 1px 4px #000}
.ocx-st{display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;flex:0 0 auto}
.ocx-st div{border:1px solid #2c2a1d;border-radius:12px;background:#0e1713;text-align:center;padding:5px 2px}
.ocx-st small{display:block;font-size:11px;color:#8f8873}
.ocx-st span{font-size:14px}
.ocx-list{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;display:flex;flex-direction:column;gap:8px}
.ocx-row{display:flex;align-items:center;gap:10px;padding:8px 10px;border-radius:14px;border:1.5px solid #6b5a36;background:linear-gradient(180deg,#1c1710,#0f0c08);flex:0 0 auto}
.ocx-av{width:40px;height:40px;border-radius:50%;border:1.5px solid #b0904a;background:#14201a;display:grid;place-items:center;font-size:16px;color:#d2b783;flex:0 0 auto}
.ocx-mid{flex:1;min-width:0}
.ocx-mid small{display:block;font-size:10px;letter-spacing:2px;color:#b0904a;text-transform:uppercase}
.ocx-mid b{display:block;font-weight:400;font-size:14px;color:#f7efdb;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ocx-mid i{display:block;font-style:normal;font-size:11px;color:#b7ad93}
.ocx-k{flex:0 0 auto;padding:8px 12px;border-radius:10px;border:1.5px solid #e4c482;background:linear-gradient(180deg,#d8b45a,#8a6e30);color:#1a1405;font:700 12px Georgia,serif;letter-spacing:2px;cursor:pointer;box-shadow:0 2px 0 #3d2f10}
.ocx-k:disabled{opacity:.45;cursor:default}
.ocx-n{flex:0 0 auto;padding:8px 10px;border-radius:10px;border:1px solid #4d4426;background:linear-gradient(180deg,#2a281c,#1a1810);color:#c9bfa6;font-size:12px;cursor:pointer}
.ocx-go{display:block;width:100%;flex:0 0 auto;padding:13px;border-radius:15px;border:1.5px solid #e4c482;background:linear-gradient(180deg,#d8b45a 0,#b0904a 48%,#8a6e30 52%,#6f5624 100%);color:#1a1405;font:700 15px Georgia,serif;letter-spacing:4px;text-transform:uppercase;box-shadow:0 4px 0 #3d2f10,inset 0 1px 0 rgba(255,255,255,.45);cursor:pointer}
.ocx-go:active:not(:disabled){transform:translateY(3px);box-shadow:0 1px 0 #3d2f10}
.ocx-go:disabled{background:linear-gradient(180deg,#2a281c,#1a1810);border-color:#4d4426;color:#8f8873;box-shadow:0 4px 0 #0c0b08;cursor:default}
.ocx-hint{flex:0 0 auto;font-size:11px;color:#8f8873;text-align:center;line-height:1.35}
.ocx-warn{flex:0 0 auto;padding:6px 9px;border-radius:10px;background:#3a1a15;border:1px solid #b3403a;font-size:12px;color:#ffd9d2;text-align:center;line-height:1.35}
.ocx-cool{flex:0 0 auto;text-align:center;padding:5px 12px;border-radius:12px;border:1px solid #6b5a30;background:rgba(176,144,74,.12)}
.ocx-cool small{display:block;font-size:11px;color:#b7ad93}
.ocx-cool b{font-weight:400;font-size:20px;color:#ffe08a;letter-spacing:1px}
.ocx-sub{text-align:center;flex:0 0 auto;line-height:1.2}
.ocx-sub small{display:block;font-size:11px;letter-spacing:4px;color:#b0904a;text-transform:uppercase}
.ocx-sub span{font-size:12px;color:#c9bfa6}
.ocx-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px;flex:0 0 auto}
.ocx-card{display:block;width:100%;padding:0;border:1px solid #3d4a41;border-radius:16px;background:linear-gradient(180deg,#1b2a21,#0e1713);overflow:hidden;text-align:center;color:inherit;cursor:pointer}
.ocx-card.l{border:1.5px solid #b0904a;box-shadow:0 0 12px rgba(176,144,74,.25)}
.ocx-card.open{border:1px dashed #4d4426;background:#0b110e}
.ocx-card.need{border:1.5px solid #e4c04d;box-shadow:0 0 10px rgba(228,192,77,.3)}
.ocx-rb{padding:3px 0;background:linear-gradient(180deg,#5a4a26,#2e2512);border-bottom:1px solid #6b5a36;font-size:11px;letter-spacing:3px;color:#e8dfc6;text-transform:uppercase}
.ocx-card.l .ocx-rb{background:linear-gradient(180deg,#8a7038,#4d3d1c);color:#fff}
.ocx-card.open .ocx-rb{background:#1a1810;border-bottom:1px dashed #4d4426;color:#a89f86}
.ocx-pic{position:relative;height:min(74px,10.5vh);width:100px;margin:5px auto 0;overflow:hidden;display:grid;place-items:center}
.ocx-pic img{position:absolute;width:507px;height:338px;left:-203px;top:-18px;max-width:none;user-select:none;pointer-events:none}
.ocx-pic .plus{font-size:32px;color:#6b5a36}
.ocx-nm{font-size:15px;margin-top:2px;padding:0 4px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ocx-chip{display:inline-block;margin:2px 0 5px;font-size:11px;padding:1px 9px;border-radius:99px;border:1px solid}
.ocx-sh{border-top:1px solid #2c2a1d;padding:3px 0;background:#0a110d;font-size:11px;color:#8f8873}
.ocx-sh b{font-weight:400;font-size:19px;color:#ffe08a}
.ocx-pan{flex:0 0 auto;display:flex;align-items:center;gap:12px;border:1.5px solid #6b5a36;border-radius:16px;background:linear-gradient(180deg,#1c1710,#0f0c08);padding:7px 12px}
.ocx-pan div{flex:1}
.ocx-pan small{display:block;font-size:11px;color:#8f8873}
.ocx-pan b{font-weight:400;font-size:20px;color:#f7efdb}
.ocx-pan em{font-style:normal;font-size:14px;color:#ffe08a}
.ocx-bar{display:flex;height:7px;border-radius:4px;overflow:hidden;border:1px solid #3d4a41;flex:0 0 auto}
.ocx-link{background:none;border:0;padding:2px;font-size:12px;color:#e08f7f;cursor:pointer;text-align:center;flex:0 0 auto}
.ocx-hist{border:1px solid #2c2a1d;border-radius:13px;background:#0e1713;overflow:hidden;flex:0 0 auto}
.ocx-hist .hh{display:flex;justify-content:space-between;padding:5px 10px;background:#1a261f;border-bottom:1px solid #3d4a41;font-size:12px;color:#d9c9a0}
.ocx-hist .tm{display:grid;grid-template-columns:1fr 1fr}
.ocx-hist .tm div{padding:4px 8px;text-align:center;border-bottom:1px solid #1d2a23}
.ocx-hist .tm b{display:block;font-weight:400;font-size:13px;color:#f1e8d3}
.ocx-hist .tm i{display:block;font-style:normal;font-size:10px;color:#b7ad93}
.ocx-hist .ft{padding:3px 8px 5px;text-align:center;font-size:11px;color:#b7ad93}
.ocx-empty{padding:26px 14px;text-align:center;font-size:13px;color:#9a917b;line-height:1.45}
.ocx-dim{position:absolute;inset:0;z-index:5;background:rgba(0,0,0,.62)}
.ocx-sheet{position:absolute;left:0;right:0;bottom:0;max-height:88%;z-index:6;display:flex;flex-direction:column;gap:9px;border-top:1.5px solid #a08340;border-radius:26px 26px 0 0;background:linear-gradient(180deg,#1a261f,#0c120e);padding:10px 16px 14px;box-shadow:0 -10px 30px rgba(0,0,0,.6)}
.ocx-grab{width:44px;height:4px;border-radius:3px;background:#6b5d3a;margin:0 auto 2px;flex:0 0 auto}
.ocx-sh1{text-align:center;font-size:12px;letter-spacing:4px;color:#b0904a;text-transform:uppercase;flex:0 0 auto}
.ocx-body{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;display:flex;flex-direction:column;gap:9px}
.ocx-body p{margin:0;font-size:13px;line-height:1.5;color:#d4cab2}
.ocx-lab{font-size:12px;color:#c9bfa6}
.ocx-pos{display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px}
.ocx-pos button{padding:8px 2px;border-radius:12px;border:1px solid #2c2a1d;background:#0e1713;color:#c9bfa6;font-size:12px;cursor:pointer}
.ocx-pos button small{display:block;font-size:10px;color:#8f8873;margin-top:2px}
.ocx-pos button.on{border:1.5px solid #e4c482;background:linear-gradient(180deg,#2b2614,#171409);color:#ffe08a}
.ocx-in{width:100%;box-sizing:border-box;border:1px solid #6b5a36;border-radius:10px;background:#0a110d;padding:10px;font-size:16px;color:#f7efdb}
.ocx-opt{display:flex;align-items:center;gap:10px;width:100%;padding:10px;border-radius:12px;border:1px solid #2c2a1d;background:#0e1713;color:#f1e8d3;text-align:left;cursor:pointer}
.ocx-opt.on{border:1.5px solid #e4c482;background:linear-gradient(180deg,#2b2614,#171409)}
.ocx-opt .m{flex:1;min-width:0;font-size:14px}
.ocx-opt .m small{display:block;font-size:11px;color:#b7ad93}
.ocx-opt .p{font-size:13px;color:#ffe08a}
.ocx-sr{display:flex;align-items:center;gap:10px}
.ocx-sr span{flex:1;font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ocx-sr input{width:72px;box-sizing:border-box;text-align:center;border:1px solid #a08340;border-radius:10px;background:#0a110d;padding:8px 4px;font-size:16px;color:#ffe08a}
.ocx-toast{position:absolute;left:50%;top:34%;transform:translate(-50%,-50%);z-index:40;max-width:86%;padding:8px 16px;border-radius:14px;text-align:center;font:13px/1.35 Arial,Helvetica,sans-serif;color:#fff;box-shadow:0 4px 18px rgba(0,0,0,.65);pointer-events:none}
`;
const hasKit = (s: Slot) => !!s.choice;
const money = (n: number) => `£${n.toLocaleString("en-GB")}`;

// Tries each picture in turn; shows nothing if none exist.
function Pic({ srcs, style, className }: { srcs: string[]; style?: CSSProperties; className?: string }) {
  const [i, setI] = useState(0);
  if (i >= srcs.length) return null;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={srcs[i]} alt="" className={className} style={style} draggable={false} onError={() => setI(i + 1)} />;
}

// A player's head and shoulders, cut from the full-length picture.
function Head({ gender }: { gender: string | null | undefined }) {
  return <Pic key={String(gender)} srcs={characterSrcs(gender, "unarmed-plain")} />;
}

export default function OrganisedCrimeApp({
  onBack,
  onChanged
}: {
  onBack?: () => void;
  onChanged?: () => void;
}) {
  const { ref, h } = useAppFit();
  const [data, setData] = useState<Data | null>(null);
  const [tab, setTab] = useState<Tab>("job");
  const [sheet, setSheet] = useState<Sheet>(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ t: string; good: boolean } | null>(null);
  const [prefill, setPrefill] = useState("");
  const [invName, setInvName] = useState("");
  const [invPos, setInvPos] = useState("");
  const [pick, setPick] = useState("");
  const [shares, setShares] = useState<Record<string, string>>({});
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

  useEffect(() => {
    load();
    const t = window.setInterval(load, 10000);
    const tick = window.setInterval(() => setTick((n) => n + 1), 1000);
    return () => {
      window.clearInterval(t);
      window.clearInterval(tick);
    };
  }, [load]);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 3400);
    return () => window.clearTimeout(id);
  }, [toast]);

  // A link such as /organisedcrime?invite=Name (from a profile) fills in the name for the next invite.
  useEffect(() => {
    try {
      const q = new URLSearchParams(window.location.search).get("invite");
      if (q) setPrefill(q.slice(0, 40));
    } catch {
      /* no address to read */
    }
  }, []);

  const oc = data?.oc ?? null;

  const usedPositions = oc ? oc.slots.filter((s) => s.state !== "empty").map((s) => s.position ?? s.role) : [];
  const nextFreePos = () => OC_ROLES.find((r) => !usedPositions.includes(r.key))?.key ?? OC_ROLES[0].key;

  function openSlot(role: string) {
    setInvPos(nextFreePos());
    setPick("");
    setSheet({ k: "slot", role });
  }

  useEffect(() => {
    if (!prefill || !oc) return;
    if (oc.isLeader) {
      const free = oc.slots.find((x) => x.state === "empty");
      if (free) {
        setInvName(prefill);
        setInvPos(OC_ROLES.find((r) => !oc.slots.filter((s) => s.state !== "empty").map((s) => s.position ?? s.role).includes(r.key))?.key ?? OC_ROLES[0].key);
        setSheet({ k: "slot", role: free.role });
      }
    }
    setPrefill("");
  }, [prefill, oc]);

  async function act(body: Record<string, unknown>, after?: () => void) {
    setBusy(true);
    try {
      const r = await fetch("/api/game/oc", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) {
        setToast({ t: String(j.error ?? "That did not work."), good: false });
      } else {
        after?.();
        setSheet(null);
        if (body.action === "commit" && typeof j.message === "string" && j.message) setToast({ t: j.message, good: !j.failed });
        onChanged?.();
      }
      await load();
    } catch {
      setToast({ t: "Could not reach the server.", good: false });
    } finally {
      setBusy(false);
    }
  }

  if (!data) {
    return (
      <div ref={ref} className="ocx" style={{ height: h ?? undefined, opacity: h ? 1 : 0 }}>
        <style>{CSS}</style>
        <div className="ocx-hd"><span className="t">Organised Crime</span></div>
        <div className="ocx-empty">Loading…</div>
      </div>
    );
  }

  const { invites, me } = data;
  const wait = Math.max(0, (data.cooldownLeft ?? 0) - Math.floor((Date.now() - fetchedAt.current) / 1000));
  const clock = `${Math.floor(wait / 3600)}:${String(Math.floor((wait % 3600) / 60)).padStart(2, "0")}:${String(wait % 60).padStart(2, "0")}`;
  const rankLow = (data.rankLevel ?? 99) < (data.minRank ?? 0);
  const minRank = data.minRank ?? 4;

  // ----- shares (same rules as the website page) -----
  const unsetSlots = oc ? oc.slots.filter((s) => s.percent === null) : [];
  const lockedTotal = oc ? oc.slots.reduce((n, s) => n + (s.percent ?? 0), 0) : 0;
  const typedTotal = unsetSlots.reduce((n, s) => n + (Number(shares[s.role]) || 0), 0);
  const leaderTyped = Number(shares.leader) || 0;
  const shareTotal = lockedTotal + typedTotal + leaderTyped;
  const readyToCommit = !!oc && oc.everyoneReady && oc.sharesSet;

  function splitEvenly() {
    const next: Record<string, string> = { leader: "25" };
    for (const s of unsetSlots) next[s.role] = "25";
    setShares(next);
  }
  function saveShares() {
    if (unsetSlots.some((s) => !(Number(shares[s.role]) >= 1))) {
      setToast({ t: "Type a percentage for every position.", good: false });
      return;
    }
    if (leaderTyped < 1 || shareTotal !== 100) {
      setToast({ t: "The four shares have to add up to exactly 100%, and the leader needs at least 1%.", good: false });
      return;
    }
    const percents: Record<string, number> = {};
    for (const s of unsetSlots) percents[s.role] = Number(shares[s.role]);
    act({ action: "percents", percents }, () => setShares({}));
  }

  // ----- screens -----
    const noTeam = () => (
    <>
      <div className="ocx-seg">
        <button type="button" className={tab === "job" ? "on" : ""} onClick={() => setTab("job")}>The job</button>
        <button type="button" className={tab === "past" ? "on" : ""} onClick={() => setTab("past")}>Past jobs</button>
      </div>

      {tab === "job" ? (
        <>
          <div className="ocx-hero">
            <Pic srcs={["/images/oc/bank-heist.webp", "/images/banners/organised-crime.webp"]} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
            <div className="sh" />
            <Pic className="car" srcs={["/images/oc-car.webp", "/images/cars/ford_v8.webp"]} />
            <div className="t">
              <small>The big job</small>
              <b>Rob the {me.city} City Bank</b>
            </div>
          </div>
          <div className="ocx-st">
            <div><small>Crew</small><span>4 players</span></div>
            <div><small>Start fee</small><span style={{ color: "#ffe08a" }}>{money(data.startCost)}</span></div>
            <div><small>Rank</small><span>{minRank === 4 ? "Crook+" : `Rank ${minRank}+`}</span></div>
          </div>

          <div className="ocx-list">
            {prefill.trim() !== "" && <div className="ocx-hint" style={{ color: "#f0d9a0" }}>You need to start an organised crime to invite {prefill.trim()}.</div>}
            {wait > 0 && (
              <div className="ocx-cool">
                <small>Next organised crime in</small>
                <b>{clock}</b>
                {wait <= 6 * 3600 && <small style={{ fontSize: 10 }}>You can clear it in the Gold Shop.</small>}
              </div>
            )}
            {rankLow && <div className="ocx-warn">You need to be a Crook (rank {minRank}) to start one.</div>}
            {invites.map((i) => {
              const here = me.city === i.city;
              return (
                <div key={i.ocId} className="ocx-row">
                  <div className="ocx-av">{i.leader.slice(0, 1).toUpperCase()}</div>
                  <div className="ocx-mid">
                    <small>You&apos;re invited</small>
                    <b>{i.leader} · {i.roleName}</b>
                    <i>{i.city} · Share {i.percent === null ? "not set" : `${i.percent}%`}</i>
                    {!here && <i style={{ color: "#e08f7f" }}>Be in {i.city} to accept.</i>}
                  </div>
                  <button type="button" className="ocx-k" disabled={!here || busy || me.jailed || wait > 0} onClick={() => act({ action: "accept", ocId: i.ocId })}>Accept</button>
                  <button type="button" className="ocx-n" disabled={busy} onClick={() => act({ action: "decline", ocId: i.ocId })}>No</button>
                </div>
              );
            })}
            {invites.length === 0 && wait === 0 && !rankLow && (
              <div className="ocx-hint">A leader, a weapons expert, an explosive expert and a driver. The leader sets everyone&apos;s share, and each member pays for their own kit.</div>
            )}
          </div>

          <button type="button" className="ocx-go" disabled={busy || me.jailed || wait > 0 || rankLow} onClick={() => act({ action: "start" })}>
            Start a team
          </button>
          <div className="ocx-hint">{money(data.startCost)} for a safe house in {me.city}. Not refunded if you disband.</div>
        </>
      ) : (
        <div className="ocx-list">
          {(data.history ?? []).length === 0 && <div className="ocx-empty">No organised crimes yet.</div>}
          {(data.history ?? []).slice(0, 10).map((x, i) => {
            const failed = x.vault <= 0;
            return (
              <div key={i} className="ocx-hist">
                <div className="hh">
                  <span>{new Date(x.at).toLocaleString("en-GB", { timeZone: "Europe/London", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</span>
                  <span style={{ color: failed ? "#e08f7f" : "#7fe08f" }}>{failed ? "Failed" : `Vault ${money(x.vault)}`}</span>
                </div>
                <div className="tm">
                  {(x.team.length > 0 ? x.team : [{ name: x.leader, role: "Leader" }]).map((m, j) => (
                    <div key={j}><b>{m.name}</b><i>{m.role}</i></div>
                  ))}
                </div>
                <div className="ft">{x.city} · You {x.amount < 0 ? "lost" : "made"} {money(Math.abs(x.amount))}</div>
              </div>
            );
          })}
        </div>
      )}
    </>
  );

  const chipFor = (s: Slot) =>
    s.state === "empty"
      ? { t: "Open", c: "#8ec9e8" }
      : s.state === "invited"
        ? { t: "Invited", c: "#8ec9e8" }
        : s.state === "selecting"
          ? { t: s.mine ? "Choose kit" : "Choosing kit", c: "#e4c04d" }
          : { t: "Ready", c: "#7fe08f" };

  const shareText = (v: number | null, typed?: string) => (v !== null ? `${v}%` : typed ? `${typed}%` : "—");

  const inTeam = () => {
    if (!oc) return null;
    const total = oc.slots.reduce((n, s) => n + (s.percent ?? 0), 0) + (oc.sharesSet ? oc.leaderPercent : 0);
    const parts: { w: number; c: string }[] = oc.sharesSet
      ? [{ w: oc.leaderPercent, c: "#d8b45a" }, ...oc.slots.map((s, i) => ({ w: s.percent ?? 0, c: ["#b0904a", "#8a6e30", "#6f5624"][i % 3] }))]
      : [];
    return (
      <>
        <div className="ocx-sub">
          <small>{oc.city} City Bank</small>
          <span>{oc.isLeader ? "You lead this job" : `${oc.leader} leads this job`}</span>
        </div>
        <div className="ocx-list">
          <div className="ocx-grid">
            <div className="ocx-card l" style={{ cursor: "default" }}>
              <div className="ocx-rb">Leader</div>
              <div className="ocx-pic"><Head gender={oc.leaderGender} /></div>
              <div className="ocx-nm">{oc.leader}</div>
              <span className="ocx-chip" style={{ color: "#7fe08f" }}>Ready</span>
              <div className="ocx-sh">Share <b>{shareText(oc.sharesSet ? oc.leaderPercent : null, shares.leader)}</b></div>
            </div>
            {oc.slots.map((s) => {
              const chip = chipFor(s);
              const need = s.mine && !hasKit(s) && s.state === "selecting";
              const tappable = s.state === "empty" ? oc.isLeader : s.mine || oc.isLeader;
              return (
                <button
                  key={s.role}
                  type="button"
                  className={`ocx-card${s.state === "empty" ? " open" : ""}${need ? " need" : ""}`}
                  style={{ cursor: tappable ? "pointer" : "default" }}
                  onClick={() => {
                    if (!tappable) return;
                    openSlot(s.role);
                  }}
                >
                  <div className="ocx-rb">{s.state === "empty" ? "Open position" : s.roleName}</div>
                  <div className="ocx-pic">{s.state === "empty" ? <span className="plus">{oc.isLeader ? "+" : "?"}</span> : <Head gender={s.gender} />}</div>
                  <div className="ocx-nm" style={s.state === "empty" ? { color: "#c9bfa6", fontSize: 13 } : undefined}>
                    {s.state === "empty" ? (oc.isLeader ? "Tap to invite" : "Waiting") : s.username}
                  </div>
                  <span className="ocx-chip" style={{ color: chip.c }}>{chip.t}</span>
                  <div className="ocx-sh">Share <b>{shareText(s.percent, shares[s.role])}</b></div>
                </button>
              );
            })}
          </div>

          <div className="ocx-pan">
            <div>
              <small>Chance of success</small>
              <b>{oc.everyoneReady ? `${oc.chance ?? 0}%` : "—"}</b>
            </div>
            <div style={{ flex: 1.3 }}>
              <small>Vault</small>
              <em>£{VAULT_MIN / 1000}k to £{VAULT_MAX / 1000}k</em>
            </div>
          </div>
          {oc.sharesSet && total === 100 && (
            <div className="ocx-bar">
              {parts.map((p, i) => <span key={i} style={{ width: `${p.w}%`, background: p.c }} />)}
            </div>
          )}
          {oc.everyoneReady && oc.comboOk === false && (
            <div className="ocx-warn">The team is the wrong mix. You need one weapons expert, one explosive expert and one driver, or the job will fail.</div>
          )}
        </div>

        {oc.isLeader ? (
          <>
            {readyToCommit ? (
              <button type="button" className="ocx-go" disabled={busy} onClick={() => act({ action: "commit" })}>Start the job</button>
            ) : !oc.sharesSet ? (
              <button type="button" className="ocx-go" disabled={busy} onClick={() => setSheet({ k: "shares" })}>Set the shares</button>
            ) : (
              <button type="button" className="ocx-go" disabled>Start the job</button>
            )}
            <div className="ocx-hint">
              {readyToCommit
                ? "Everyone is ready. Good luck."
                : !oc.everyoneReady
                  ? "Everyone has to be ready before you can start."
                  : "Set a share for every team member first."}
            </div>
            <button type="button" className="ocx-link" disabled={busy} onClick={() => setSheet({ k: "disband" })}>Disband team</button>
          </>
        ) : (
          <>
            <div className="ocx-hint">{oc.everyoneReady && oc.sharesSet ? "Everyone is ready. Waiting for the leader to start." : "Waiting for the leader and the rest of the crew."}</div>
            <button type="button" className="ocx-link" disabled={busy} onClick={() => act({ action: "leave" })}>Leave team</button>
          </>
        )}
      </>
    );
  };

  // ----- sheets -----
    const slotSheet = () => {
    if (!oc || !sheet || sheet.k !== "slot") return null;
    const s = oc.slots.find((x) => x.role === sheet.role);
    if (!s) return null;
    const pos = (s.position ?? s.role) as OcRole;

    // Leader invites into an open box and picks the position.
    if (s.state === "empty") {
      const dup = usedPositions.includes(invPos);
      return (
        <>
          <div className="ocx-sh1">Invite a player</div>
          <div className="ocx-body">
            <div className="ocx-lab">Pick their position</div>
            <div className="ocx-pos">
              {OC_ROLES.map((r) => (
                <button key={r.key} type="button" className={invPos === r.key ? "on" : ""} onClick={() => setInvPos(r.key)}>
                  {r.name.replace(" Expert", "")}
                  <small>{usedPositions.includes(r.key) ? "Already filled" : "Open"}</small>
                </button>
              ))}
            </div>
            {dup && <div className="ocx-warn">You already have one. The job fails unless the team has one of each.</div>}
            <div className="ocx-lab">Player name</div>
            <input className="ocx-in" placeholder="Type a name" value={invName} autoCapitalize="none" autoCorrect="off" onChange={(e) => setInvName(e.target.value)} />
          </div>
          <button
            type="button"
            className="ocx-go"
            disabled={busy || invName.trim() === ""}
            onClick={() => act({ action: "invite", role: s.role, position: invPos, username: invName.trim() }, () => setInvName(""))}
          >
            Send invite
          </button>
        </>
      );
    }

    // The player's own kit.
    if (s.mine && !s.choice) {
      const driver = pos === "driver";
      const opts: { key: string; label: string; sub: string; cost: number }[] = driver
        ? data.myCar
          ? [{ key: "car", label: data.myCar.name, sub: `${data.myCar.odds}% to slip away`, cost: data.myCar.cost }]
          : []
        : OC_CHOICES.map((c) => ({ key: c, label: OC_ITEMS[pos][c], sub: `${ocOdds(c)}% to slip away`, cost: ocCost(pos, c, data.rankLevel ?? 13) }));
      return (
        <>
          <div className="ocx-sh1">Your kit · {s.roleName}</div>
          <div className="ocx-body">
            {driver && !data.myCar && <div className="ocx-warn">You have no car equipped in this city. Equip one in your garage first.</div>}
            {opts.map((o) => (
              <button key={o.key} type="button" className={`ocx-opt${pick === o.key ? " on" : ""}`} onClick={() => setPick(o.key)}>
                <span className="m">{o.label}<small>{o.sub}</small></span>
                <span className="p">{money(o.cost)}</span>
              </button>
            ))}
            <div className="ocx-hint">You pay for your own kit.</div>
          </div>
          <button type="button" className="ocx-go" disabled={busy || pick === ""} onClick={() => act({ action: "choose", choice: pick }, () => setPick(""))}>
            Buy
          </button>
        </>
      );
    }

    // Anyone else's card: who they are, and the leader can kick or withdraw.
    const sent = s.state === "invited";
    return (
      <>
        <div className="ocx-sh1">{s.roleName}</div>
        <div className="ocx-body">
          <div style={{ textAlign: "center", fontSize: 20, color: "#f7efdb" }}>{s.username}</div>
          <div style={{ textAlign: "center", fontSize: 13, color: sent ? "#8ec9e8" : s.state === "ready" ? "#7fe08f" : "#e4c04d" }}>
            {sent ? "Invite sent" : s.state === "selecting" ? "Choosing kit" : "Ready"}
          </div>
          {s.choiceLabel && <div style={{ textAlign: "center", fontSize: 13, color: "#d4cab2" }}>{s.choiceLabel}</div>}
        </div>
        {oc.isLeader && (
          <button type="button" className="ocx-go" disabled={busy} onClick={() => act({ action: "kick", role: s.role })}>
            {sent ? "Withdraw invite" : "Kick from team"}
          </button>
        )}
        <button type="button" className="ocx-link" style={{ color: "#c9bfa6" }} onClick={() => setSheet(null)}>Close</button>
      </>
    );
  };

  const sharesSheet = () => {
    if (!oc) return null;
    const rows = [{ key: "leader", label: `${oc.leader} (leader)` }, ...oc.slots.map((s) => ({ key: s.role, label: s.state === "empty" ? "Open position" : `${s.username} · ${s.roleName}` }))];
    return (
      <>
        <div className="ocx-sh1">Set the shares</div>
        <div className="ocx-body">
          <p>The four shares must add up to 100%. They are final once set.</p>
          {rows.map((r) => (
            <label key={r.key} className="ocx-sr">
              <span>{r.label}</span>
              <input inputMode="numeric" aria-label={`Share for ${r.label}`} value={shares[r.key] ?? ""} onChange={(e) => setShares({ ...shares, [r.key]: e.target.value.replace(/\D/g, "").slice(0, 3) })} />
              <span style={{ flex: "0 0 auto", color: "#c9bfa6" }}>%</span>
            </label>
          ))}
          <div style={{ textAlign: "center", fontSize: 14, color: shareTotal === 100 ? "#7fe08f" : "#e4c04d" }}>Total {shareTotal}%</div>
          <button type="button" className="ocx-n" style={{ alignSelf: "center", padding: "8px 18px" }} onClick={splitEvenly}>Split evenly</button>
        </div>
        <button type="button" className="ocx-go" disabled={busy} onClick={saveShares}>Save shares</button>
      </>
    );
  };

  const disbandSheet = () => (
    <>
      <div className="ocx-sh1">Disband the team?</div>
      <div className="ocx-body"><p style={{ textAlign: "center" }}>Everyone is sent home and the start fee is not refunded.</p></div>
      <button type="button" className="ocx-go" disabled={busy} onClick={() => act({ action: "disband" })}>Yes, disband</button>
      <button type="button" className="ocx-link" style={{ color: "#c9bfa6" }} onClick={() => setSheet(null)}>Keep team</button>
    </>
  );

  return (
    <div ref={ref} className="ocx" style={{ height: h ?? undefined, opacity: h ? 1 : 0 }}>
      <style>{CSS}</style>
      <div className="ocx-hd">
        {onBack && <button type="button" className="b" onClick={onBack}>‹ Home</button>}
        <span className="t">{oc ? "The crew" : "Organised Crime"}</span>
        <button type="button" className="c" aria-label="How Organised Crime works" onClick={() => setSheet({ k: "info" })}>i</button>
      </div>

      {oc ? inTeam() : noTeam()}

      {sheet && (
        <>
          <div className="ocx-dim" onClick={() => setSheet(null)} />
          <div className="ocx-sheet" role="dialog" aria-label="Organised Crime">
            <div className="ocx-grab" />
            {sheet.k === "info" && (
              <>
                <div className="ocx-sh1">How it works</div>
                <div className="ocx-body">{INFO.map((t, i) => <p key={i}>{t}</p>)}</div>
                <button type="button" className="ocx-go" onClick={() => setSheet(null)}>Close</button>
              </>
            )}
            {sheet.k === "slot" && slotSheet()}
            {sheet.k === "shares" && sharesSheet()}
            {sheet.k === "disband" && disbandSheet()}
          </div>
        </>
      )}

      {toast && (
        <div className="ocx-toast" style={{ background: toast.good ? "rgba(30,90,45,.96)" : "rgba(122,40,30,.96)", border: `1px solid ${toast.good ? "#6fcf6f" : "#e25a48"}` }}>
          {toast.t}
        </div>
      )}
    </div>
  );
}
