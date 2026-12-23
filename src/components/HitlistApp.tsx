"use client";

import { useCallback, useEffect, useState } from "react";
import { useAppFit } from "@/lib/useAppFit";
import { bountyFee, anonymousFee, ANON_FEE_PER_RANK, wantedLevel } from "@/lib/bounty";
import { commas } from "@/lib/commas";

// App only. Hitlist: the board is a stack of wanted posters (tap one to see who put him up and buy it off), and
// Put a price up is a form with a clear fee breakdown. Lists scroll inside the screen. The logic is the same as the website page.

type Bounty = { id: string; targetId: string; targetName: string; amount: number; paidBy: string; createdAt: string; reason: string };
type Target = { targetId: string; targetName: string; total: number; bounties: Bounty[] };
type Data = { money: number; meId: string; minimum: number; reasonMax: number; targets: Target[] };

const gbp = (n: number) => `£${n.toLocaleString("en-GB")}`;
const FACE_SRC = "/images/characters/unarmed-plain.webp";

// The frame and the strip get angrier as the price on his head climbs.
const FRAMES = [
  { border: "#6b5a36", paper: "#e9dcb9", strip: "#2a2214", text: "#f0c14b" },
  { border: "#8a7038", paper: "#e9dcb9", strip: "#3a2d12", text: "#f0c14b" },
  { border: "#b0742e", paper: "#e6d2a4", strip: "#4a2a0e", text: "#ffd27a" },
  { border: "#b0472e", paper: "#e2c79a", strip: "#5a1c12", text: "#ffd9a0" },
  { border: "#a8261f", paper: "#dfc193", strip: "#6a1410", text: "#ffe2b0" },
  { border: "#d12a22", paper: "#d9b985", strip: "#8a0f14", text: "#fff0c8" }
];
const STRIP_TEXT = ["WANTED", "DANGEROUS", "NOTORIOUS", "MOST\nWANTED", "PUBLIC\nENEMY", "ENEMY\nNo. 1"];

const INFO = [
  "The Hitlist is where you put a price on a player's head. Pick a name, set an amount and add a reason if you like.",
  "Putting someone up costs a 5% fee on top of the bounty, and that fee is gone for good. The target gets a letter to say he has been added.",
  "Whoever kills the target collects every bounty on him. If several people put him up, the bounties chain together and are all paid at once.",
  "The board is ordered by the total on each head, biggest first.",
  "You can stay anonymous, but it costs £15,000 for every rank of the target on top of the bounty.",
  "Anyone can buy a bounty off by paying its full amount. Tap Buy off, then tap again to confirm.",
  "The more that is on a man, the worse his picture gets: Wanted, Dangerous (£1m), Notorious (£10m), Most Wanted (£30m) and Public Enemy (£100m). Whoever has the most above £100m is Public Enemy No. 1, and there can only be one."
];

const CSS = `
.hl{position:relative;display:flex;flex-direction:column;gap:8px;box-sizing:border-box;overflow:hidden;font-family:Georgia,"Times New Roman",serif;color:#f1e8d3;transition:opacity .15s ease-out;max-width:520px;margin:0 auto}
.hl button,.hl input,.hl textarea{font-family:inherit;-webkit-tap-highlight-color:transparent}
.hl-hd{position:relative;display:flex;align-items:center;justify-content:center;padding:7px 12px 8px;border:1.5px solid #a08340;border-radius:14px;background:linear-gradient(180deg,#34291a,#14110a);box-shadow:0 0 12px rgba(176,144,74,.25);flex:0 0 auto;min-height:34px;box-sizing:border-box}
.hl-hd:after{content:"";position:absolute;left:16px;right:16px;bottom:0;height:1px;background:linear-gradient(90deg,transparent,#d9b95f 20%,#f3e0a0 50%,#d9b95f 80%,transparent)}
.hl-hd .t{font-size:16px;letter-spacing:5px;color:#f3e6bd;text-transform:uppercase;text-shadow:0 1px 3px #000}
.hl-hd .b{position:absolute;left:12px;top:50%;transform:translateY(-50%);background:none;border:0;padding:4px 2px;font-size:14px;color:#e4c482;cursor:pointer}
.hl-hd .c{position:absolute;right:10px;top:50%;transform:translateY(-50%);width:22px;height:22px;padding:0;border-radius:50%;border:1px solid #8a7038;background:none;color:#e4c482;font-size:12px;cursor:pointer}
.hl-seg{display:flex;gap:6px;flex:0 0 auto}
.hl-seg button{flex:1;padding:7px 0;border-radius:99px;border:1px solid #3a372f;background:#101310;color:#8f8873;font-size:13px;cursor:pointer}
.hl-seg button.on{color:#f3e6bd;border:1.5px solid #b0904a;background:linear-gradient(180deg,#2b2614,#171409)}
.hl-list{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;display:flex;flex-direction:column;gap:11px;padding-top:7px}
.hl-p{position:relative;display:flex;gap:11px;padding:11px;border-radius:6px;border:3px solid var(--b);background:var(--p);color:#2a1a0a;box-shadow:0 5px 12px rgba(0,0,0,.6),inset 0 0 22px rgba(90,60,20,.25);flex:0 0 auto;cursor:pointer;text-align:left;width:100%}
.hl-p:before{content:"";position:absolute;top:-6px;left:50%;width:11px;height:11px;margin-left:-5px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#d9d9d9,#555);box-shadow:0 2px 2px #000}
.hl-ph{position:relative;width:78px;height:96px;flex:0 0 auto;overflow:hidden;background:linear-gradient(180deg,#8c7a56,#5e5036);border:2px solid #2a1a0a}
.hl-ph u{position:absolute;left:0;right:0;bottom:0;text-align:center;background:var(--s);color:var(--t);font:700 8.5px/1.1 Arial;letter-spacing:1.3px;padding:3px 1px;text-decoration:none;white-space:pre-line}
.hl-pm{flex:1;min-width:0;display:flex;flex-direction:column;justify-content:center}
.hl-w{font:700 22px Georgia,serif;letter-spacing:5px;color:var(--s);line-height:1}
.hl-pn{font-size:19px;margin-top:3px;border-bottom:1px solid rgba(42,26,10,.4);padding-bottom:3px;overflow-wrap:anywhere}
.hl-pa{font-size:22px;font-weight:700;color:var(--s);margin-top:4px}
.hl-by{font-size:11px;color:#5a4a30}
.hl-x{align-self:center;font-size:16px;color:var(--s);flex:0 0 auto}
.hl-bn{margin:-8px 8px 0;padding:10px 10px 8px;border-radius:0 0 8px 8px;background:#14110a;border:1px solid #6b5a36;border-top:0;flex:0 0 auto}
.hl-b1{display:flex;gap:9px;align-items:center;padding:7px 0;border-bottom:1px solid #2a2418}
.hl-b1:last-child{border:0}
.hl-dot{width:9px;height:9px;border-radius:50%;background:#e4c04d;box-shadow:0 0 6px #e4c04d;flex:0 0 auto}
.hl-bt{flex:1;min-width:0;font-size:12px;color:#c9bfa6}
.hl-bt b{color:#f6e3a1;font-weight:400}
.hl-bt i{display:block;font-size:10.5px;color:#8f8873;overflow-wrap:anywhere}
.hl-bo{flex:0 0 auto;padding:6px 12px;border-radius:99px;border:1.5px solid #b0904a;background:linear-gradient(180deg,#2b2614,#171409);color:#f3e6bd;font-size:11px;cursor:pointer;white-space:nowrap}
.hl-bo.ask{color:#ffe08a;border-color:#e4c04d}
.hl-bo:disabled{opacity:.5}
.hl-foot{flex:0 0 auto;padding:8px 2px 10px;text-align:center}
.hl-ft{font-size:11.5px;color:#9c927a;margin-bottom:7px}
.hl-go{display:block;width:100%;padding:12px;border-radius:15px;border:1.5px solid #e4c482;background:linear-gradient(180deg,#d8b45a 0,#b0904a 48%,#8a6e30 52%,#6f5624 100%);color:#1a1405;font:700 14px Georgia,serif;letter-spacing:3px;text-transform:uppercase;box-shadow:0 4px 0 #3d2f10,inset 0 1px 0 rgba(255,255,255,.45);cursor:pointer}
.hl-go:active:not(:disabled){transform:translateY(3px);box-shadow:0 1px 0 #3d2f10}
.hl-go:disabled{background:linear-gradient(180deg,#2a281c,#1a1810);border-color:#4d4426;color:#8f8873;box-shadow:0 4px 0 #0c0b08;cursor:default}
.hl-lab{font:9.5px Arial;letter-spacing:2px;color:#a9a08a;text-transform:uppercase;margin:2px 4px -4px;flex:0 0 auto}
.hl-f{width:100%;box-sizing:border-box;padding:11px 13px;border-radius:13px;border:1px solid #3d4a41;background:#0a0f0c;color:#f1e8d3;font-size:16px;flex:0 0 auto}
.hl-f:focus{outline:none;border-color:#a08340}
.hl-pv{display:flex;gap:10px;align-items:center;padding:9px;border-radius:14px;border:1px solid #2c2a1d;background:#0e1713;flex:0 0 auto}
.hl-pv .hl-ph{width:44px;height:52px}
.hl-tog{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:10px 13px;border-radius:13px;border:1px solid #2c2a1d;background:#0e1713;font-size:13px;flex:0 0 auto;width:100%;color:#f1e8d3;text-align:left;cursor:pointer}
.hl-tog small{display:block;font-size:10.5px;color:#8f8873;margin-top:1px}
.hl-sw{width:42px;height:24px;border-radius:99px;background:#2a2d28;border:1px solid #3d4a41;position:relative;flex:0 0 auto}
.hl-sw:after{content:"";position:absolute;left:2px;top:2px;width:18px;height:18px;border-radius:50%;background:#8f8873;transition:left .15s}
.hl-sw.on{background:#6f5624;border-color:#e4c04d}
.hl-sw.on:after{left:20px;background:#f3e0a0}
.hl-fee{padding:10px 13px;border-radius:13px;border:1px solid #2c2a1d;background:#0e1713;font-size:12.5px;color:#c9bfa6;line-height:1.75;flex:0 0 auto}
.hl-fee b{color:#f6e3a1;font-weight:400;float:right}
.hl-fee hr{border:0;border-top:1px solid #2a2418;margin:3px 0}
.hl-empty{padding:24px 14px;text-align:center;font-size:13px;color:#9a917b;line-height:1.45}
.hl-dim{position:absolute;inset:0;z-index:5;background:rgba(0,0,0,.62)}
.hl-sheet{position:absolute;left:0;right:0;bottom:0;max-height:80%;z-index:6;display:flex;flex-direction:column;border-top:1.5px solid #a08340;border-radius:26px 26px 0 0;background:linear-gradient(180deg,#1a261f,#0c120e);padding:10px 16px 14px;box-shadow:0 -10px 30px rgba(0,0,0,.7)}
.hl-grab{width:44px;height:4px;border-radius:3px;background:#6b5d3a;margin:0 auto 10px;flex:0 0 auto}
.hl-sb{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch}
.hl-sb p{margin:0 0 9px;font-size:13px;line-height:1.5;color:#d4cab2}
.hl-toast{position:absolute;left:50%;top:34%;transform:translate(-50%,-50%);z-index:40;max-width:86%;padding:8px 16px;border-radius:14px;text-align:center;font:13px/1.35 Arial,Helvetica,sans-serif;color:#fff;box-shadow:0 4px 18px rgba(0,0,0,.65);pointer-events:none}
`;

function when(iso: string) {
  return new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

// His wanted picture for how much is on his head. If the file is missing, the character's own face is used instead.
function WantedPhoto({ level }: { level: number }) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <div
        style={{
          position: "absolute",
          inset: 0,
          backgroundImage: `url(${FACE_SRC})`,
          backgroundRepeat: "no-repeat",
          backgroundSize: "480% auto",
          backgroundPosition: "50% 6%",
          filter: "sepia(0.85) contrast(1.05) brightness(1.05)"
        }}
      />
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`/images/hitlist/wanted-${level}.webp`}
      alt=""
      draggable={false}
      onError={() => setFailed(true)}
      style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", display: "block" }}
    />
  );
}

export default function HitlistApp({ onCash, onBack }: { onCash?: (money: number) => void; onBack?: () => void }) {
  const { ref, h } = useAppFit();
  const [data, setData] = useState<Data | null>(null);
  const [tab, setTab] = useState<"board" | "add">("board");
  const [toast, setToast] = useState<{ t: string; good: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [info, setInfo] = useState(false);
  const [open, setOpen] = useState<string[]>([]);
  // The bounty you have tapped Buy off on once. A second tap pays.
  const [sure, setSure] = useState("");
  const [target, setTarget] = useState("");
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [anonymous, setAnonymous] = useState(false);
  const [targetRank, setTargetRank] = useState<number | null>(null);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 3400);
    return () => window.clearTimeout(id);
  }, [toast]);
    const load = useCallback(async () => {
    try {
      const res = await fetch("/api/hitlist", { cache: "no-store" });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setToast({ t: String(d.error ?? "The Hitlist could not be loaded."), good: false });
        return;
      }
      setData(d);
    } catch {
      setToast({ t: "Unable to connect. Please try again.", good: false });
    }
  }, []);

  useEffect(() => {
    load();
    // Keep the list fresh, so a bounty that has just been paid out disappears by itself.
    const t = window.setInterval(() => {
      if (!document.hidden) load();
    }, 3_000);
    return () => window.clearInterval(t);
  }, [load]);

  // The "are you sure" step goes away by itself.
  useEffect(() => {
    if (!sure) return;
    const t = window.setTimeout(() => setSure(""), 4000);
    return () => window.clearTimeout(t);
  }, [sure]);

  // The rank of the man you are putting up, found by name, for the preview and for pricing an anonymous bounty.
  useEffect(() => {
    const name = target.trim();
    if (!name || tab !== "add") {
      setTargetRank(null);
      return;
    }
    let live = true;
    const t = window.setTimeout(async () => {
      try {
        const res = await fetch(`/api/hitlist?target=${encodeURIComponent(name)}`, { cache: "no-store" });
        const d = await res.json().catch(() => ({}));
        if (live) setTargetRank(typeof d.rankLevel === "number" ? d.rankLevel : null);
      } catch {
        if (live) setTargetRank(null);
      }
    }, 400);
    return () => {
      live = false;
      window.clearTimeout(t);
    };
  }, [target, tab]);

  async function act(body: Record<string, unknown>, done?: () => void) {
    setBusy(true);
    try {
      const res = await fetch("/api/hitlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body)
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setToast({ t: String(d.error ?? "That could not be completed."), good: false });
      } else {
        setData(d);
        if (d.message) setToast({ t: String(d.message), good: true });
        if (typeof d.money === "number") onCash?.(d.money);
        done?.();
      }
    } catch {
      setToast({ t: "Unable to connect. Please try again.", good: false });
    }
    setBusy(false);
  }

  const reasonMax = data?.reasonMax ?? 150;
  const amountNum = Number(amount);
  const fee = amountNum > 0 ? bountyFee(amountNum) : 0;
  const anonFee = anonymous && targetRank ? anonymousFee(targetRank) : 0;
  const canAdd = !busy && Boolean(target.trim()) && Boolean(amount);
  const count = data ? data.targets.length : 0;
  const onBoard = data?.targets.find((g) => g.targetName.toLowerCase() === target.trim().toLowerCase());

  const poster = (g: Target, gi: number) => {
    const lv = wantedLevel(g.total, gi === 0).level;
    const f = FRAMES[lv - 1];
    const isOpen = open.includes(g.targetId);
    return (
      <div key={g.targetId} style={{ display: "contents" }}>
        <button
          type="button"
          className="hl-p"
          style={{ ["--b" as string]: f.border, ["--p" as string]: f.paper, ["--s" as string]: f.strip, ["--t" as string]: f.text }}
          onClick={() => setOpen((o) => (o.includes(g.targetId) ? o.filter((x) => x !== g.targetId) : [...o, g.targetId]))}
          aria-expanded={isOpen}
        >
          <div className="hl-ph">
            <WantedPhoto key={lv} level={lv} />
            <u>{STRIP_TEXT[lv - 1]}</u>
          </div>
          <div className="hl-pm">
            <div className="hl-w">WANTED</div>
            <div className="hl-pn">{g.targetName}</div>
            <div className="hl-pa">{gbp(g.total)}</div>
            <div className="hl-by">
              {g.bounties.length} {g.bounties.length === 1 ? "bounty" : "bounties"} on his head
            </div>
          </div>
          <div className="hl-x">{isOpen ? "▲" : "▼"}</div>
        </button>
        {isOpen && (
          <div className="hl-bn">
            {g.bounties.map((b) => {
              const asking = sure === b.id;
              return (
                <div key={b.id} className="hl-b1">
                  <span className="hl-dot" />
                  <div className="hl-bt">
                    <b>{gbp(b.amount)}</b> from {b.paidBy}
                    <i>{b.reason ? `“${b.reason}”` : "No message"} · {when(b.createdAt)}</i>
                  </div>
                  <button
                    type="button"
                    className={`hl-bo${asking ? " ask" : ""}`}
                    disabled={busy}
                    onClick={() => {
                      if (!asking) {
                        setSure(b.id);
                        return;
                      }
                      setSure("");
                      act({ action: "buyoff", id: b.id });
                    }}
                  >
                    {asking ? `Pay ${gbp(b.amount)}` : "Buy off"}
                  </button>
                </div>
              );
            })}
            <a href={`/profile/${encodeURIComponent(g.targetName)}`} style={{ display: "block", textAlign: "center", marginTop: 6, fontSize: 11, color: "#e4c482" }}>
              View {g.targetName}&apos;s profile
            </a>
          </div>
        )}
      </div>
    );
  };
    return (
    <div ref={ref} className="hl" style={{ height: h ?? undefined, opacity: h ? 1 : 0 }}>
      <style>{CSS}</style>
      <div className="hl-hd">
        {onBack && (
          <button type="button" className="b" onClick={onBack}>
            ‹ Home
          </button>
        )}
        <span className="t">Hitlist</span>
        <button type="button" className="c" aria-label="How the Hitlist works" onClick={() => setInfo(true)}>
          i
        </button>
      </div>

      <div className="hl-seg">
        <button type="button" className={tab === "board" ? "on" : ""} onClick={() => setTab("board")}>
          The board{data ? ` · ${count}` : ""}
        </button>
        <button type="button" className={tab === "add" ? "on" : ""} onClick={() => setTab("add")}>
          Put a price up
        </button>
      </div>

      {tab === "board" && (
        <>
          <div className="hl-list">
            {!data && <div className="hl-empty">Loading…</div>}
            {data && count === 0 && <div className="hl-empty">Nobody has a price on their head. Put the first one up.</div>}
            {data?.targets.map((g, gi) => poster(g, gi))}
          </div>
          <div className="hl-foot">
            <div className="hl-ft">Tap a poster to see who put him up, and to buy it off</div>
            <button type="button" className="hl-go" onClick={() => setTab("add")}>
              Put a price up
            </button>
          </div>
        </>
      )}

      {tab === "add" && (
        <>
          <div className="hl-list" style={{ gap: 9, paddingTop: 2 }}>
            <div className="hl-lab">Who</div>
            <input className="hl-f" aria-label="Target username" placeholder="Username" autoCapitalize="none" autoCorrect="off" value={target} onChange={(e) => setTarget(e.target.value)} />
            {target.trim() && (targetRank || onBoard) && (
              <div className="hl-pv">
                <div className="hl-ph">
                  <WantedPhoto level={1} />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 15, color: "#f7efdb", overflowWrap: "anywhere" }}>{onBoard?.targetName ?? target.trim()}</div>
                  <div style={{ fontSize: 11.5, color: "#b7ad93" }}>
                    {targetRank ? `Rank ${targetRank}` : ""}
                    {targetRank && onBoard ? " · " : ""}
                    {onBoard ? `${gbp(onBoard.total)} on his head already` : ""}
                  </div>
                </div>
              </div>
            )}
            <div className="hl-lab">Bounty (minimum {data ? gbp(data.minimum) : "…"})</div>
            <input className="hl-f" aria-label="Bounty amount" placeholder="£" inputMode="numeric" value={amount ? `£${commas(amount)}` : ""} onChange={(e) => setAmount(e.target.value.replace(/[^0-9]/g, ""))} />
            <div className="hl-lab">Reason ({reasonMax - reason.length} left)</div>
            <textarea className="hl-f" aria-label="Reason" placeholder="Optional" maxLength={reasonMax} value={reason} onChange={(e) => setReason(e.target.value)} style={{ height: 64, resize: "none" }} />
            <button type="button" className="hl-tog" aria-pressed={anonymous} onClick={() => setAnonymous((v) => !v)}>
              <span>
                Stay anonymous
                <small>
                  {gbp(ANON_FEE_PER_RANK)} extra for every rank of the target
                  {anonymous && targetRank ? `. He is rank ${targetRank}, so ${gbp(anonFee)}.` : ""}
                </small>
              </span>
              <span className={`hl-sw${anonymous ? " on" : ""}`} />
            </button>
            <div className="hl-fee">
              <div>
                Bounty <b>{gbp(amountNum > 0 ? amountNum : 0)}</b>
              </div>
              <div>
                5% fee, gone for good <b>{gbp(fee)}</b>
              </div>
              {anonymous && (
                <div>
                  Anonymous fee <b>{gbp(anonFee)}</b>
                </div>
              )}
              <hr />
              <div>
                You pay <b style={{ color: "#e4c04d" }}>{gbp(amountNum > 0 ? amountNum + fee + anonFee : 0)}</b>
              </div>
            </div>
            <div style={{ flex: "0 0 auto", height: 2 }} />
          </div>
          <div className="hl-foot">
            <button
              type="button"
              className="hl-go"
              disabled={!canAdd}
              onClick={() =>
                act({ action: "add", target: target.trim(), amount: Number(amount), reason, anonymous }, () => {
                  setTarget("");
                  setAmount("");
                  setReason("");
                  setAnonymous(false);
                  setTab("board");
                })
              }
            >
              Put him on the list
            </button>
          </div>
        </>
      )}

      {info && (
        <>
          <div className="hl-dim" onClick={() => setInfo(false)} />
          <div className="hl-sheet" role="dialog" aria-label="Hitlist rules">
            <div className="hl-grab" />
            <div style={{ fontSize: 18, color: "#f3e6bd", marginBottom: 8, letterSpacing: 2 }}>How the Hitlist works</div>
            <div className="hl-sb">
              {INFO.map((t, i) => (
                <p key={i}>{t}</p>
              ))}
            </div>
            <button type="button" className="hl-go" style={{ marginTop: 8 }} onClick={() => setInfo(false)}>
              Close
            </button>
          </div>
        </>
      )}

      {toast && (
        <div className="hl-toast" style={{ background: toast.good ? "rgba(30,90,45,.96)" : "rgba(122,40,30,.96)", border: `1px solid ${toast.good ? "#6fcf6f" : "#e25a48"}` }}>
          {toast.t}
        </div>
      )}
    </div>
  );
}
