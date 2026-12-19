"use client";

import { useCallback, useContext, useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { GameContext } from "@/components/GameContext";

// The starter guide. A round button sits in the bottom corner of the game with a progress ring (3/9) and pulses
// when a reward is ready. Tapping it opens a sheet where Sal, an old hand, walks you through the first jobs.
// Each step has a Go button (opens the page) and, once done, a Claim button. Rules: src/lib/tutorial.ts.
// Picture: public/images/tutorial/sal.webp or sal.png (Sal's portrait). Without it a stand-in is shown.

type Step = { key: string; title: string; hint: string; href: string; icon: string; done: boolean; claimed: boolean; rewards: string[] };

const GOLD = "#e4c04d";
const INTRO_KEY = "rr:guide-intro";
// Pages with a typing box along the bottom, where the round button would sit on top of it.
const NO_BUTTON = ["/chat", "/sendletter", "/mailbox", "/crewforum", "/forums", "/game", "/offtopic", "/classifieds"];

const SAL = ["/images/tutorial/sal.webp", "/images/tutorial/sal.png"];
function Sal({ size }: { size: number }) {
  const [n, setN] = useState(0);
  if (n >= SAL.length) {
    return (
      <span className="tg-sal-fb" style={{ width: size, height: size, fontSize: size * 0.55 }} aria-hidden="true">
        🎩
      </span>
    );
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img key={SAL[n]} src={SAL[n]} alt="" draggable={false} onError={() => setN((x) => x + 1)} style={{ width: size, height: size, objectFit: "contain", objectPosition: "bottom" }} />;
}

export default function Tutorial() {
  const game = useContext(GameContext);
  const router = useRouter();
  const pathname = usePathname() ?? "/";
  const [steps, setSteps] = useState<Step[] | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [won, setWon] = useState<{ step: string; rewards: string[]; finished: boolean } | null>(null);
  const [intro, setIntro] = useState(false);
  const [confirmHide, setConfirmHide] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/tutorial", { cache: "no-store" });
      if (!r.ok) return;
      const d = await r.json();
      setSteps(d.show ? d.steps : null);
    } catch {
      /* try again later */
    }
  }, []);

  // Look again on every page change and every 20 seconds, so a step ticks off soon after it's done.
  useEffect(() => {
    load();
  }, [load, pathname]);
  useEffect(() => {
    const t = window.setInterval(() => {
      if (!document.hidden) load();
    }, 20_000);
    return () => window.clearInterval(t);
  }, [load]);

  // A one-time "New here?" bubble by the button.
  useEffect(() => {
    if (!steps) return;
    try {
      if (!localStorage.getItem(INTRO_KEY)) setIntro(true);
    } catch {}
  }, [steps]);

  if (!steps) return null;

  const claimedCount = steps.filter((s) => s.claimed).length;
  const ready = steps.filter((s) => s.done && !s.claimed).length;
  const current = steps.find((s) => !s.claimed && !s.done) ?? steps.find((s) => !s.claimed) ?? null;
  const pct = claimedCount / steps.length;
  const R = 21;
  const C = 2 * Math.PI * R;

  function openSheet() {
    setOpen(true);
    setIntro(false);
    setWon(null);
    setError("");
    try {
      localStorage.setItem(INTRO_KEY, "1");
    } catch {}
  }

  async function claim(step: string) {
    setBusy(step);
    setError("");
    try {
      const r = await fetch("/api/tutorial", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "claim", step }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        setError(d.error || "That didn't work.");
        return;
      }
      setWon({ step, rewards: d.rewards ?? [], finished: Boolean(d.finished) });
      try {
        if (navigator.vibrate) navigator.vibrate([25, 35, 50]);
      } catch {}
      game?.mailChanged?.();
      if (d.finished) {
        // Keep the sheet up for the celebration; the guide disappears when it's closed.
        setSteps((list) => (list ? list.map((s) => (s.key === step ? { ...s, claimed: true } : s)) : list));
      } else {
        await load();
      }
    } catch {
      setError("Unable to connect. Please try again.");
    } finally {
      setBusy("");
    }
  }

  async function hide() {
    try {
      await fetch("/api/tutorial", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "hide" }) });
    } catch {}
    setOpen(false);
    setSteps(null);
    // Skipped: the Racket Pass trailer comes next (see Trailer.tsx).
    window.dispatchEvent(new Event("rr:tutorial-done"));
  }

  function go(href: string) {
    setOpen(false);
    router.push(href);
  }

  function close() {
    setOpen(false);
    if (won?.finished) {
      setSteps(null);
      // Finished: the Racket Pass trailer comes next (see Trailer.tsx).
      window.dispatchEvent(new Event("rr:tutorial-done"));
    }
  }

  return (
    <>
      <style>{CSS}</style>

      {/* ---------- The round button ---------- */}
      {!open && !NO_BUTTON.some((p) => pathname.startsWith(p)) && (
        <div className="tg-fab-wrap">
          {(intro || ready > 0) && (
            <button type="button" className="tg-bubble" onClick={openSheet}>
              {ready > 0 ? `🎁 ${ready} reward${ready === 1 ? "" : "s"} ready!` : "👋 New here? Start here"}
            </button>
          )}
          <button type="button" className={`tg-fab${ready > 0 ? " tg-hot" : ""}`} onClick={openSheet} aria-label={`Starter guide, ${claimedCount} of ${steps.length} done`}>
            <svg viewBox="0 0 50 50" className="tg-ring" aria-hidden="true">
              <circle cx="25" cy="25" r={R} fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="4" />
              <circle
                cx="25"
                cy="25"
                r={R}
                fill="none"
                stroke={GOLD}
                strokeWidth="4"
                strokeLinecap="round"
                strokeDasharray={`${C * pct} ${C}`}
                transform="rotate(-90 25 25)"
              />
            </svg>
            <span className="tg-fab-face">
              <Sal size={34} />
            </span>
            <span className="tg-count">
              {claimedCount}/{steps.length}
            </span>
          </button>
        </div>
      )}

      {/* ---------- The sheet ---------- */}
      {open && (
        <div className="tg-back" role="dialog" aria-modal="true" aria-label="Starter guide" onClick={close}>
          <div className="tg-sheet" onClick={(e) => e.stopPropagation()}>
            <button type="button" className="tg-x" aria-label="Close" onClick={close}>
              ✕
            </button>
            <div className="tg-head">
              <div className="tg-portrait">
                <Sal size={96} />
              </div>
              <div className="tg-speech">
                <div className="tg-name">SAL · YOUR FIXER</div>
                {won?.finished
                  ? "That's the lot. You've learned the ropes, kid. The city's yours to take."
                  : won
                    ? `Nice work. That's ${won.rewards.join(" and ")} in your pocket.`
                    : ready > 0
                      ? "You've earned it. Claim what you're owed, then we'll carry on."
                      : claimedCount === 0
                        ? "New in town? Stick with me. Do these jobs and I'll make it worth your while."
                        : current
                          ? current.hint
                          : "Claim what you're owed."}
              </div>
            </div>

            <div className="tg-progress">
              <div className="tg-progress-top">
                <span>LEARN THE ROPES</span>
                <span>
                  {claimedCount} / {steps.length}
                </span>
              </div>
              <div className="tg-bar">
                <div style={{ width: `${pct * 100}%` }} />
              </div>
            </div>

            {won && (
              <div className={`tg-won${won.finished ? " tg-won-big" : ""}`} role="status">
                <div className="tg-burst" aria-hidden="true">
                  {Array.from({ length: 12 }).map((_, i) => (
                    <span key={i} style={{ ["--a" as string]: `${30 * i}deg` }} />
                  ))}
                </div>
                {won.finished ? "🏆 GUIDE COMPLETE!" : "✅ REWARD CLAIMED"}
                <div className="tg-won-r">{won.rewards.map((r) => `+${r}`).join("  ·  ")}</div>
              </div>
            )}
            {error && <div className="tg-error">{error}</div>}

            <div className="tg-list">
              {steps.map((s, i) => {
                const isCurrent = current?.key === s.key;
                return (
                  <div key={s.key} className={`tg-step${s.claimed ? " tg-claimed" : s.done ? " tg-ready" : isCurrent ? " tg-current" : ""}`}>
                    <div className="tg-icon">{s.claimed ? "✓" : s.icon}</div>
                    <div className="tg-body">
                      <div className="tg-title">
                        <span className="tg-n">{i + 1}.</span> {s.title}
                      </div>
                      <div className="tg-reward">🎁 {s.rewards.join(" + ")}</div>
                    </div>
                    {s.claimed ? (
                      <span className="tg-done">Done</span>
                    ) : s.done ? (
                      <button type="button" className="tg-btn tg-claim" disabled={busy !== ""} onClick={() => claim(s.key)}>
                        {busy === s.key ? "…" : "Claim"}
                      </button>
                    ) : (
                      <button type="button" className={`tg-btn${isCurrent ? " tg-go" : ""}`} onClick={() => go(s.href)}>
                        Go ›
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {won?.finished ? (
              <button type="button" className="tg-big" onClick={close}>
                Let&apos;s go
              </button>
            ) : confirmHide ? (
              <div className="tg-hide-ask">
                                Put the guide away for good? You&apos;ll lose the rewards you haven&apos;t claimed.
                <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                  <button type="button" className="tg-btn" style={{ flex: 1 }} onClick={() => setConfirmHide(false)}>
                    Keep it
                  </button>
                  <button type="button" className="tg-btn tg-danger" style={{ flex: 1 }} onClick={hide}>
                    Put it away
                  </button>
                </div>
              </div>
            ) : (
              <button type="button" className="tg-hide" onClick={() => setConfirmHide(true)}>
                I know my way around. Hide the guide.
              </button>
            )}
          </div>
        </div>
      )}
    </>
  );
}
const CSS = `
.tg-fab-wrap{position:fixed;right:12px;bottom:calc(14px + env(safe-area-inset-bottom));z-index:55;display:flex;align-items:center;gap:8px;pointer-events:none}
.tg-fab-wrap>*{pointer-events:auto}
.tg-fab{position:relative;width:58px;height:58px;border-radius:50%;padding:0;border:2px solid #c99a32;background:radial-gradient(circle at 40% 30%,#3d3112,#141008);box-shadow:0 6px 18px rgba(0,0,0,0.7),0 0 14px rgba(228,192,77,0.35);cursor:pointer;animation:tgIn 500ms cubic-bezier(.2,1.5,.4,1) both}
@keyframes tgIn{from{transform:scale(0)}to{transform:scale(1)}}
.tg-hot{animation:tgIn 500ms cubic-bezier(.2,1.5,.4,1) both,tgPulse 1.4s ease-out infinite}
@keyframes tgPulse{0%{box-shadow:0 6px 18px rgba(0,0,0,0.7),0 0 0 0 rgba(255,214,100,0.75)}100%{box-shadow:0 6px 18px rgba(0,0,0,0.7),0 0 0 16px rgba(255,214,100,0)}}
.tg-ring{position:absolute;inset:-1px;width:calc(100% + 2px);height:calc(100% + 2px)}
.tg-fab-face{position:absolute;inset:8px;border-radius:50%;overflow:hidden;display:flex;align-items:flex-end;justify-content:center;background:#221a0c}
.tg-count{position:absolute;bottom:-6px;left:50%;transform:translateX(-50%);font-size:9px;font-weight:900;color:#2a1d05;background:linear-gradient(180deg,#ffe9a0,#e4c04d);border-radius:999px;padding:1px 6px;white-space:nowrap;box-shadow:0 2px 4px rgba(0,0,0,0.6)}
.tg-bubble{padding:7px 12px;border-radius:14px 14px 4px 14px;border:1px solid #c99a32;background:rgba(26,20,10,0.96);color:#ffdd7a;font-family:inherit;font-size:12px;font-weight:800;box-shadow:0 4px 14px rgba(0,0,0,0.6);cursor:pointer;animation:tgBob 2s ease-in-out infinite}
@keyframes tgBob{0%,100%{transform:translateY(0)}50%{transform:translateY(-4px)}}
.tg-sal-fb{display:inline-flex;align-items:flex-end;justify-content:center;line-height:1}
.tg-back{position:fixed;inset:0;z-index:8400;background:rgba(3,5,4,0.82);display:flex;align-items:flex-end;justify-content:center;animation:tgFade 220ms ease both}
@keyframes tgFade{from{opacity:0}to{opacity:1}}
.tg-sheet{position:relative;width:100%;max-width:460px;max-height:92dvh;overflow-y:auto;border-radius:22px 22px 0 0;border:2px solid #c99a32;border-bottom:0;background:radial-gradient(120% 45% at 50% 0%,#3a2e10 0%,#17130a 50%,#0c100e 100%);box-shadow:0 -10px 40px rgba(0,0,0,0.7);padding:14px 14px calc(16px + env(safe-area-inset-bottom));color:#f1e8d3;animation:tgUp 400ms cubic-bezier(.2,1.2,.4,1) both}
.tg-sheet::before{content:"";display:block;width:44px;height:5px;border-radius:3px;background:rgba(247,239,219,0.35);margin:-4px auto 8px}
@keyframes tgUp{from{transform:translateY(100%)}to{transform:none}}
@media (min-width:700px){.tg-back{align-items:center}.tg-sheet{border-radius:22px;border-bottom:2px solid #c99a32}}
.tg-x{position:absolute;top:12px;right:12px;width:30px;height:30px;border-radius:50%;border:1px solid #6b5d3a;background:rgba(0,0,0,0.5);color:#d9c48f;font-size:13px;cursor:pointer;z-index:2}
.tg-head{display:flex;align-items:flex-end;gap:10px}
.tg-portrait{flex-shrink:0;width:96px;height:96px;display:flex;align-items:flex-end;justify-content:center;filter:drop-shadow(0 4px 8px rgba(0,0,0,0.8))}
.tg-speech{position:relative;flex:1;margin-bottom:8px;padding:9px 11px;border-radius:14px 14px 14px 4px;background:#f3e6c4;color:#2a1d05;font-size:13px;line-height:1.35;font-family:Georgia,serif;box-shadow:0 4px 12px rgba(0,0,0,0.5)}
.tg-speech::before{content:"";position:absolute;left:-7px;bottom:8px;border:7px solid transparent;border-right-color:#f3e6c4;border-left:0}
.tg-name{font-size:9px;font-weight:900;letter-spacing:1.5px;color:#8a6a2a;margin-bottom:2px;font-family:system-ui,sans-serif}
.tg-progress{margin-top:12px}
.tg-progress-top{display:flex;justify-content:space-between;font-size:10px;font-weight:900;letter-spacing:1.5px;color:#cfb27a;margin-bottom:4px}
.tg-bar{height:10px;border-radius:10px;background:#050806;border:1px solid #3d3320;overflow:hidden}
.tg-bar>div{height:100%;border-radius:10px;background:linear-gradient(180deg,#ffe9a0,#e4c04d 45%,#a8822f);box-shadow:0 0 10px rgba(228,192,77,0.65);transition:width 800ms cubic-bezier(.2,.9,.3,1)}
.tg-won{position:relative;margin-top:12px;padding:9px;border-radius:12px;text-align:center;background:radial-gradient(circle,#4a3a12,#17120a);border:1px solid #c99a32;font-family:Georgia,serif;font-size:15px;color:${GOLD};animation:tgPop 480ms cubic-bezier(.2,1.6,.4,1) both}
.tg-won-big{font-size:20px;padding:14px}
.tg-won-r{margin-top:2px;font-family:system-ui,sans-serif;font-size:12px;font-weight:800;color:#f7efdb}
@keyframes tgPop{from{opacity:0;transform:scale(0.5)}to{opacity:1;transform:none}}
.tg-burst{position:absolute;left:50%;top:50%;width:0;height:0;pointer-events:none}
.tg-burst span{position:absolute;width:8px;height:8px;margin:-4px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#fff3c4,#e4c04d 60%,#a8822f);animation:tgCoin 850ms ease-out both;opacity:0}
@keyframes tgCoin{0%{opacity:1;transform:rotate(var(--a)) translateY(0) scale(0.6)}100%{opacity:0;transform:rotate(var(--a)) translateY(-90px) scale(1)}}
.tg-error{margin-top:10px;padding:8px 12px;border-radius:10px;background:#3a1a16;border:1px solid #7a3a30;color:#f5b3a8;text-align:center;font-size:12px}
.tg-list{display:grid;gap:7px;margin-top:12px}
.tg-step{display:flex;align-items:center;gap:10px;padding:8px 10px;border-radius:12px;border:1px solid #2d3a32;background:linear-gradient(180deg,#1b2520,#111915)}
.tg-current{border-color:#a8822f;box-shadow:0 0 0 1px rgba(228,192,77,0.3) inset}
.tg-ready{border-color:#ffe39a;background:radial-gradient(circle at 15% 50%,#4a3a12,#1b160a 70%);box-shadow:0 0 14px rgba(255,214,100,0.45)}
.tg-claimed{opacity:0.55}
.tg-icon{width:36px;height:36px;flex-shrink:0;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:19px;background:rgba(0,0,0,0.4);border:1px solid #4a3f26}
.tg-claimed .tg-icon{color:#8fdf9a;font-size:17px;font-weight:900}
.tg-body{flex:1;min-width:0}
.tg-title{font-size:13px;font-weight:800;color:#f7efdb;line-height:1.2}
.tg-n{color:#9a937d}
.tg-reward{margin-top:2px;font-size:11px;color:#ffdd7a}
.tg-btn{flex-shrink:0;min-width:64px;padding:7px 10px;border-radius:999px;border:1px solid #6b5d3a;background:#24302a;color:#f1e8d3;font-family:inherit;font-size:12px;font-weight:800;cursor:pointer}
.tg-go{border-color:#c99a32;color:#ffdd7a}
.tg-claim{border:2px solid #ffe39a;background:linear-gradient(180deg,#f5d57a,#c99a32 60%,#a8822f);color:#2a1d05;animation:tgBob 1.4s ease-in-out infinite}
.tg-danger{border-color:#7a3a30;background:#3a1a16;color:#f5b3a8}
.tg-done{flex-shrink:0;min-width:64px;text-align:center;font-size:11px;font-weight:800;color:#8fdf9a}
.tg-big{display:block;width:100%;margin-top:14px;padding:13px;border-radius:14px;border:2px solid #ffe39a;background:linear-gradient(180deg,#f5d57a,#c99a32 60%,#a8822f);color:#2a1d05;font-family:inherit;font-size:16px;font-weight:900;cursor:pointer}
.tg-hide{display:block;margin:14px auto 0;background:none;border:0;color:#8f8873;font-family:inherit;font-size:11.5px;text-decoration:underline;cursor:pointer}
.tg-hide-ask{margin-top:14px;padding:10px;border-radius:12px;background:rgba(0,0,0,0.4);border:1px solid #4a3f26;font-size:12px;color:#d4cab2;text-align:center}
@media (prefers-reduced-motion: reduce){.tg-fab,.tg-hot,.tg-bubble,.tg-back,.tg-sheet,.tg-won,.tg-burst span,.tg-claim{animation:none!important}}
`;
