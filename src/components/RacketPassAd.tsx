"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import Trailer from "@/components/Trailer";

// The big Racket Pass advert shown when a player comes into the game: once a day per browser (UK day), never on the
// Racket Pass or Safe House pages themselves. It sits under the opening film (z-index 8500 vs 9000), so new players see
// the film first and the advert after it. It also waits for the daily rewards and the trailer (if they're showing).

type Peek = { season: number; tier: number; tiers: number; ready: number; freeGold: boolean; gold: boolean };

const KEY = "rr:rpad";
const ukDay = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" }).format(new Date());

function seenToday(): boolean {
  try {
    return localStorage.getItem(KEY) === ukDay();
  } catch {
    return false;
  }
}
function markSeen() {
  try {
    localStorage.setItem(KEY, ukDay());
  } catch {
    // Private browsing: it may show again, which is fine.
  }
}

export default function RacketPassAd() {
  const pathname = usePathname() ?? "/";
  const router = useRouter();
  const [show, setShow] = useState(false);
  const [peek, setPeek] = useState<Peek | null>(null);

  useEffect(() => {
    if (seenToday() || pathname.startsWith("/racketpass") || pathname.startsWith("/safehouse")) return;
    let gone = false;
    const t = window.setTimeout(async () => {
      try {
        const r = await fetch("/api/racketpass", { cache: "no-store" });
        if (r.ok) {
          const d = await r.json();
          let ready = 0;
          for (let i = 1; i <= d.tier; i++) {
            if (!d.claimedFree?.includes(i)) ready++;
            if (d.gold && !d.claimedGold?.includes(i)) ready++;
          }
          if (!gone) setPeek({ season: d.season, tier: d.tier, tiers: d.tiers, ready, freeGold: Boolean(d.freeGold), gold: Boolean(d.gold) });
        }
      } catch {
        // The advert still shows without the player's numbers.
      }
      // The daily rewards calendar and then the trailer go first: wait (up to five minutes) until both are done.
      for (let i = 0; i < 300 && !gone && (document.body.dataset.rrDaily === "open" || document.body.dataset.rrTrailer); i++) {
        await new Promise((res) => window.setTimeout(res, 1000));
      }
      if (!gone) {
        markSeen();
        setShow(true);
      }
    }, 2500);
    return () => {
      gone = true;
      window.clearTimeout(t);
    };
    // Only on the first page of the visit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!show) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setShow(false);
    window.addEventListener("keydown", esc);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", esc);
    };
  }, [show]);

  if (!show) return null;

  const go = () => {
    setShow(false);
    router.push("/racketpass");
  };
  const free = peek ? peek.freeGold : true;

  return (
    <div className="rpa" role="dialog" aria-modal="true" aria-label="The Racket Pass" onClick={() => setShow(false)}>
      <style>{CSS}</style>
      <div className="rpa-rays" aria-hidden="true" />
      <div className="rpa-card" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="rpa-x" aria-label="Close" onClick={() => setShow(false)}>
          ✕
        </button>
        <div className="rpa-season">{peek ? `SEASON ${peek.season} · ` : ""}NOW ON</div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/images/racketpass/emblem.webp" alt="" className="rpa-emblem" draggable={false} />
        <div className="rpa-title">THE RACKET PASS</div>
        <div className="rpa-sub">50 tiers of cash, cars, armour and a hideout of your own.</div>
        <Trailer variant="link" />

        {free && <div className="rpa-free">🎉 GOLD PASS FREE RIGHT NOW 🎉</div>}

        <div className="rpa-show">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/images/cars/racket_packard.webp" alt="" className="rpa-car rpa-car-l" draggable={false} />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/images/racketpass/safehouse_front.webp" alt="" className="rpa-house" draggable={false} />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/images/cars/racket_golden_sj.webp" alt="" className="rpa-car rpa-car-r" draggable={false} />
        </div>

        <div className="rpa-perks">
          <span>🏠 Your own Safe House</span>
          <span>🚗 Two exclusive cars</span>
          <span>🛡 Armoured Limousine</span>
          <span>🔁 Kept through every reset</span>
        </div>

        {peek && (
          <div className="rpa-peek">
            {peek.ready > 0 ? (
              <>
                You&apos;re on <b>tier {peek.tier}</b> with{" "}
                <b className="rpa-hot">
                  {peek.ready} reward{peek.ready === 1 ? "" : "s"} waiting!
                </b>
              </>
            ) : peek.tier > 0 ? (
              <>
                You&apos;re on <b>tier {peek.tier}</b> of {peek.tiers}. Keep climbing!
              </>
            ) : (
              <>Every crime, theft and sale earns you Stars. Start climbing today.</>
            )}
          </div>
        )}

        <button type="button" className="rpa-go" onClick={go}>
          {peek && peek.ready > 0 ? "Claim my rewards" : free ? "Get it free" : "Open the Racket Pass"}
        </button>
        <button type="button" className="rpa-later" onClick={() => setShow(false)}>
          Maybe later
        </button>
      </div>
    </div>
  );
}

const CSS = `
.rpa{position:fixed;inset:0;z-index:8500;background:rgba(3,5,4,0.9);display:flex;align-items:center;justify-content:center;padding:14px;animation:rpaIn 300ms ease both;overflow:hidden}
@keyframes rpaIn{from{opacity:0}to{opacity:1}}
.rpa-rays{position:absolute;left:50%;top:42%;width:1100px;height:1100px;margin:-550px 0 0 -550px;background:repeating-conic-gradient(from 0deg,rgba(228,192,77,0.12) 0deg 9deg,transparent 9deg 18deg);border-radius:50%;animation:rpaSpin 18s linear infinite;pointer-events:none;-webkit-mask:radial-gradient(circle,#000 15%,transparent 62%);mask:radial-gradient(circle,#000 15%,transparent 62%)}
@keyframes rpaSpin{to{transform:rotate(360deg)}}
.rpa-card{position:relative;width:100%;max-width:400px;max-height:100%;overflow-y:auto;border-radius:20px;border:2px solid #c99a32;background:radial-gradient(120% 70% at 50% 0%,#4a3a12 0%,#1a150b 55%,#0b0e0c 100%);box-shadow:0 0 40px rgba(228,192,77,0.35),0 20px 50px rgba(0,0,0,0.8);padding:16px 16px 12px;text-align:center;color:#f1e8d3;animation:rpaPop 560ms cubic-bezier(.2,1.5,.4,1) both}
@keyframes rpaPop{from{opacity:0;transform:scale(0.6) translateY(30px)}to{opacity:1;transform:none}}
.rpa-x{position:absolute;top:10px;right:10px;width:28px;height:28px;border-radius:50%;border:1px solid #6b5d3a;background:rgba(0,0,0,0.5);color:#d9c48f;font-size:13px;cursor:pointer}
.rpa-season{display:inline-block;font-size:10px;letter-spacing:2.5px;color:#cfb27a;border:1px solid #6b5d3a;border-radius:999px;padding:2px 10px}
.rpa-emblem{display:block;width:110px;height:110px;margin:6px auto 0;object-fit:contain;filter:drop-shadow(0 0 18px rgba(255,205,90,0.6)) drop-shadow(0 4px 6px rgba(0,0,0,0.8));animation:rpaFloat 3.5s ease-in-out infinite}
@keyframes rpaFloat{0%,100%{transform:translateY(0) rotate(-2deg)}50%{transform:translateY(-6px) rotate(2deg)}}
.rpa-title{margin-top:2px;font-family:Georgia,serif;font-size:32px;font-weight:700;letter-spacing:1px;line-height:1.05;background:linear-gradient(100deg,#a8822f 0%,#ffe9a0 22%,#e4c04d 40%,#fff6d0 50%,#e4c04d 60%,#a8822f 100%);background-size:220% 100%;-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 2px 0 #000);animation:rpaSheen 4s linear infinite}
@keyframes rpaSheen{0%{background-position:120% 0}100%{background-position:-120% 0}}
.rpa-sub{margin-top:4px;font-size:12.5px;color:#cfc6ad}
.rpa-free{margin:10px auto 0;display:inline-block;padding:6px 14px;border-radius:999px;font-size:13px;font-weight:900;letter-spacing:1px;color:#2a1d05;background:linear-gradient(180deg,#ffe9a0,#e4c04d 55%,#b38a2f);border:2px solid #fff1c0;box-shadow:0 0 18px rgba(255,214,100,0.7);animation:rpaThrob 1.4s ease-in-out infinite}
@keyframes rpaThrob{0%,100%{transform:scale(1)}50%{transform:scale(1.06)}}
.rpa-show{position:relative;height:150px;margin-top:8px}
.rpa-house{position:absolute;left:50%;bottom:0;height:150px;transform:translateX(-50%);filter:drop-shadow(0 6px 10px rgba(0,0,0,0.8))}
.rpa-car{position:absolute;bottom:0;width:42%;object-fit:contain;filter:drop-shadow(0 6px 8px rgba(0,0,0,0.85))}
.rpa-car-l{left:-4%;animation:rpaDriveL 900ms 250ms cubic-bezier(.2,.9,.3,1) both}
.rpa-car-r{right:-4%;transform:scaleX(-1);animation:rpaDriveR 900ms 400ms cubic-bezier(.2,.9,.3,1) both}
@keyframes rpaDriveL{from{opacity:0;transform:translateX(-60%)}to{opacity:1;transform:none}}
@keyframes rpaDriveR{from{opacity:0;transform:scaleX(-1) translateX(-60%)}to{opacity:1;transform:scaleX(-1)}}
.rpa-perks{display:grid;grid-template-columns:1fr 1fr;gap:6px 10px;margin-top:12px;text-align:left;font-size:12px;color:#e8dfc8}
.rpa-peek{margin-top:12px;padding:8px 10px;border-radius:10px;background:rgba(0,0,0,0.4);border:1px solid #4a3f26;font-size:12.5px;color:#e8dfc8}
.rpa-peek b{color:#ffdd7a}
.rpa-hot{display:inline-block;margin-left:4px;animation:rpaThrob 1.4s ease-in-out infinite}
.rpa-go{display:block;width:100%;margin-top:14px;padding:13px 14px;border-radius:14px;border:2px solid #ffe39a;background:linear-gradient(180deg,#f5d57a,#c99a32 60%,#a8822f);color:#2a1d05;font-family:inherit;font-size:17px;font-weight:900;cursor:pointer;box-shadow:0 4px 18px rgba(228,192,77,0.5),inset 0 1px 0 rgba(255,255,255,0.5);animation:rpaGlow 1.8s ease-in-out infinite}
@keyframes rpaGlow{0%,100%{box-shadow:0 4px 14px rgba(228,192,77,0.4)}50%{box-shadow:0 4px 28px rgba(255,214,100,0.9)}}
.rpa-later{margin-top:8px;background:none;border:0;color:#9a937d;font-family:inherit;font-size:12px;cursor:pointer;text-decoration:underline}
@media (prefers-reduced-motion: reduce){.rpa,.rpa-rays,.rpa-card,.rpa-emblem,.rpa-title,.rpa-free,.rpa-car-l,.rpa-car-r,.rpa-hot,.rpa-go{animation:none!important}}
`;
