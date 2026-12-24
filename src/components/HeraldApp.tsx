"use client";

import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type TouchEvent as RTouchEvent } from "react";
import DailyHerald from "@/components/DailyHerald";
import { useGame } from "@/components/GameContext";
import type { Edition, Story } from "@/lib/herald";
import { useAppFit } from "@/lib/useAppFit";
import { useIsApp } from "@/lib/useIsApp";

// The Daily Herald as an app screen. First you pick an issue, then you swipe through its pages like a real paper.
// Every page fits the screen with no scrolling (a page that is too tall shrinks a little to fit).
// The website keeps the full-page paper (DailyHerald.tsx).

const gbp = (n: number) => `£${Math.round(n).toLocaleString("en-GB")}`;

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
// The paper's first issue was 16 December 2026, and the game's calendar runs 94 years behind.
const FIRST_ISSUE = Date.UTC(2026, 11, 16);
const OBITS_PER_PAGE = 4;
const SEEN_KEY = "rr-herald-swiped";

function parseDay(day: string) {
  const [y, m, d] = day.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return { y, m, d, wd: dt.getUTCDay(), t: dt.getTime() };
}
const longDate = (day: string) => {
  const p = parseDay(day);
  return `${WEEKDAYS[p.wd]} ${p.d} ${MONTHS[p.m - 1]} ${p.y - 94}`;
};
const shortDate = (day: string) => {
  const p = parseDay(day);
  return `${WEEKDAYS[p.wd].slice(0, 3)} ${p.d} ${MONTHS[p.m - 1].slice(0, 3)}`;
};
const issueNo = (day: string) => Math.max(1, Math.round((parseDay(day).t - FIRST_ISSUE) / 86_400_000) + 1);

const CSS = `
@import url('https://fonts.googleapis.com/css2?family=UnifrakturMaguntia&family=Playfair+Display:wght@700;900&family=Old+Standard+TT:ital,wght@0,400;0,700;1,400&display=swap');
.ha{position:relative;display:flex;flex-direction:column;gap:8px;box-sizing:border-box;overflow:hidden;font-family:Georgia,"Times New Roman",serif;color:#f1e8d3;transition:opacity .15s ease-out;max-width:520px;margin:0 auto;-webkit-user-select:none;user-select:none}
.ha button{font-family:inherit;-webkit-tap-highlight-color:transparent}
.ha-hd{position:relative;display:flex;align-items:center;justify-content:center;padding:7px 12px 8px;border:1.5px solid #a08340;border-radius:14px;background:linear-gradient(180deg,#34291a,#14110a);box-shadow:0 0 12px rgba(176,144,74,.25);flex:0 0 auto;min-height:34px;box-sizing:border-box}
.ha-hd:after{content:"";position:absolute;left:16px;right:16px;bottom:0;height:1px;background:linear-gradient(90deg,transparent,#d9b95f 20%,#f3e0a0 50%,#d9b95f 80%,transparent)}
.ha-hd .t{font-size:16px;letter-spacing:5px;color:#f3e6bd;text-transform:uppercase;text-shadow:0 1px 3px #000;white-space:nowrap}
.ha-hd .b{position:absolute;left:12px;top:50%;transform:translateY(-50%);background:none;border:0;padding:4px 2px;font-size:14px;color:#e4c482;cursor:pointer}
.ha-hd .c{position:absolute;right:10px;top:50%;transform:translateY(-50%);width:24px;height:24px;border-radius:50%;border:1px solid #8a7038;background:none;color:#e4c482;font-size:13px;cursor:pointer;display:grid;place-items:center;padding:0}
.ha-lab{flex:0 0 auto;display:flex;align-items:center;gap:10px;font:9.5px Arial,sans-serif;letter-spacing:3px;color:#b8944a;text-transform:uppercase;justify-content:center}
.ha-lab:before,.ha-lab:after{content:"";flex:1;max-width:70px;height:1px;background:linear-gradient(90deg,transparent,#8a7038)}
.ha-lab:after{transform:scaleX(-1)}
.ha-list{flex:1;min-height:0;display:flex;flex-direction:column;gap:7px;overflow-y:auto;overscroll-behavior:contain;padding:2px 1px 4px}
.ha-card{position:relative;flex:1 1 0;min-height:54px;max-height:86px;display:flex;align-items:center;gap:11px;padding:0 12px 0 10px;border-radius:12px;border:1px solid #c9b98f;background:radial-gradient(ellipse at 20% 0,#f9f3e0,#f1e9d2 55%,#e2d5b2);color:#1b1712;box-shadow:0 4px 10px rgba(0,0,0,.55),inset 0 0 22px rgba(120,90,40,.16);cursor:pointer;text-align:left;width:100%;box-sizing:border-box;overflow:hidden}
.ha-card:active{transform:scale(.985)}
.ha-card:disabled{opacity:.75}
.ha-card.today{border:2px solid #d9b95f;box-shadow:0 0 14px rgba(224,184,90,.45),0 4px 10px rgba(0,0,0,.55),inset 0 0 22px rgba(120,90,40,.16)}
.ha-card.today:before{content:"";position:absolute;left:0;top:0;bottom:0;width:5px;background:linear-gradient(180deg,#d8b45a,#8a6e30)}
.ha-no{flex:0 0 46px;text-align:center;border-right:1px solid #1b1712;padding-right:10px;font:700 8px Arial,sans-serif;letter-spacing:1.2px;line-height:1.15;color:#5a5040}
.ha-no b{display:block;font:900 22px "Playfair Display",Georgia,serif;letter-spacing:0;color:#1b1712}
.ha-cm{flex:1;min-width:0}
.ha-cd{font:italic 900 15.5px "Playfair Display",Georgia,serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ha-ce{font:700 8.5px Arial,sans-serif;letter-spacing:1.5px;color:#5a5040;margin-top:3px;text-transform:uppercase}
.ha-ch{font-size:11.5px;font-style:italic;color:#2e281f;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ha-new{flex:0 0 auto;font:700 8.5px Arial,sans-serif;letter-spacing:1.2px;color:#fff;background:#8f1d10;border-radius:99px;padding:3px 8px;box-shadow:0 0 8px rgba(143,29,16,.5)}
.ha-go{flex:0 0 auto;width:26px;height:26px;border-radius:50%;display:grid;place-items:center;font-size:17px;line-height:1;color:#1a1405;background:linear-gradient(180deg,#e8c868,#9a7a30);box-shadow:0 2px 0 #3d2f10}
.ha-stage{position:relative;flex:1;min-height:0;overflow:hidden;margin:0 -10px;touch-action:pan-y}
.ha-track{position:absolute;top:0;bottom:0;left:0;display:flex;gap:8px;will-change:transform}
.ha-sheet{flex:0 0 auto;height:100%;box-sizing:border-box;position:relative;background:radial-gradient(ellipse at 30% 8%,#f9f3e0,#f1e9d2 55%,#e2d5b2);color:#1b1712;border:1px solid #c9b98f;border-radius:8px;box-shadow:0 6px 18px rgba(0,0,0,.65),inset 0 0 44px rgba(120,90,40,.2);font-family:"Old Standard TT","Times New Roman",Times,Georgia,serif;padding:9px 11px 18px;overflow:hidden;transition:opacity .25s}
.ha-sheet.off{opacity:.8}
.ha-fit{height:100%;overflow:hidden;position:relative}
.ha-fit>div{transform-origin:top left}
.ha-pn{position:absolute;left:0;right:0;bottom:4px;text-align:center;font:italic 9.5px "Old Standard TT",Georgia,serif;color:#5a5040}
.ha-run{font:700 8px Arial,sans-serif;letter-spacing:2.5px;color:#5a5040;text-align:center;border-bottom:1px solid #1b1712;padding-bottom:3px;margin-bottom:7px}
.ha-nav{flex:0 0 auto;display:flex;flex-direction:column;align-items:center;gap:6px}
.ha-pl{font:9.5px Arial,sans-serif;letter-spacing:2px;color:#a9a08a;text-transform:uppercase}
.ha-row{display:flex;align-items:center;justify-content:center;gap:12px}
.ha-ar{width:38px;height:38px;border-radius:50%;border:1.5px solid #e4c482;background:linear-gradient(180deg,#d8b45a 0,#b0904a 48%,#8a6e30 52%,#6f5624 100%);color:#1a1405;font-size:20px;line-height:1;display:grid;place-items:center;box-shadow:0 3px 0 #3d2f10;cursor:pointer;padding:0}
.ha-ar:active{transform:translateY(2px);box-shadow:0 1px 0 #3d2f10}
.ha-ar:disabled{opacity:.25;box-shadow:none;cursor:default}
.ha-dots{display:flex;gap:5px;align-items:center;flex-wrap:wrap;justify-content:center;max-width:210px}
.ha-dots button{width:7px;height:7px;padding:0;border:0;border-radius:4px;background:#3a372f;cursor:pointer;transition:width .2s,background .2s}
.ha-dots button.on{width:20px;background:#e4c482}
.ha-hint{position:absolute;left:50%;bottom:34px;transform:translateX(-50%);background:rgba(10,8,4,.9);border:1px solid #b0904a;color:#f3e6bd;font-size:12.5px;padding:7px 15px;border-radius:99px;white-space:nowrap;box-shadow:0 0 16px rgba(224,184,90,.55);pointer-events:none;animation:ha-nudge 1.4s ease-in-out infinite}
@keyframes ha-nudge{0%,100%{transform:translateX(-50%)}50%{transform:translateX(calc(-50% - 10px))}}
.ha-mast{text-align:center;border-bottom:3px double #1b1712;padding-bottom:3px;margin-bottom:3px}
.ha-mast .b{font-family:"UnifrakturMaguntia","Old English Text MT","Times New Roman",serif;font-size:clamp(28px,8vw,34px);line-height:1.05}
.ha-mast .q{font-size:9.5px;font-style:italic;color:#5a5040}
.ha-dl{display:flex;justify-content:space-between;gap:6px;font:700 8.5px Arial,sans-serif;letter-spacing:1px;border-bottom:3px double #1b1712;padding:3px 0;margin-bottom:6px}
.ha-dl em{color:#8f1d10;font-style:normal}
.ha-k{font:700 8.5px Arial,sans-serif;letter-spacing:2px;color:#8f1d10}
.ha-lead .ha-k{text-align:center}
.ha-h{font-family:"Playfair Display","Times New Roman",Georgia,serif;font-weight:900;text-transform:uppercase;line-height:1.02;margin:2px 0 4px;color:#1b1712}
.ha-lead .ha-h{font-size:clamp(20px,6vw,25px);text-align:center}
.ha-story .ha-h{font-size:21px}
.ha-dk{font-style:italic;font-size:12.5px;line-height:1.3;margin:0 0 5px;color:#2e281f}
.ha-lead .ha-dk{text-align:center}
.ha-ph{height:90px;border:1px solid #1b1712;margin:4px 0 2px;filter:grayscale(1) contrast(1.25) brightness(.95) sepia(.15);box-shadow:inset 0 0 30px rgba(0,0,0,.35);background-size:cover;background-position:center;background-color:#999}
.ha-cap{font-size:10.5px;font-style:italic;color:#5a5040;text-align:center;margin-bottom:4px}
.ha-tx{font-size:13px;line-height:1.4;text-align:justify;hyphens:auto;margin:0 0 5px;color:#1b1712}
.ha-lead .ha-tx:first-of-type:first-letter{font-family:"Playfair Display",Georgia,serif;font-weight:900;font-size:36px;line-height:.82;float:left;padding:3px 5px 0 0}
.ha-sp{border:2px solid #8f1d10;padding:6px 8px;margin:12px 0 4px;position:relative;font-size:12.5px;line-height:1.35}
.ha-sp b{position:absolute;top:-9px;left:8px;background:#f1e9d2;padding:0 5px;color:#8f1d10;font:900 11px "Playfair Display",Georgia,serif;letter-spacing:3px}
.ha-sp p{margin:2px 0;color:#1b1712}
.ha-sec{border-top:2px solid #1b1712;border-bottom:1px solid #1b1712;text-align:center;font:900 11px "Playfair Display",Georgia,serif;letter-spacing:3px;padding:3px 0;margin:10px 0 6px}
.ha-sec.first{margin-top:0}
.ha-sub{font:700 10px Arial,sans-serif;letter-spacing:1.5px;margin:8px 0 2px}
.ha-ln{font-size:13px;line-height:1.38;margin:1px 0;color:#1b1712}
.ha-ln .f{color:#5a5040}
.ha-none{font-size:12.5px;font-style:italic;color:#5a5040;text-align:center;margin:3px 0}
.ha-ob{border-left:3px solid #1b1712;padding-left:7px;margin-bottom:9px}
.ha-ob .n{font:700 15px "Playfair Display",Georgia,serif}
.ha-ob .d{font-size:11.5px;color:#5a5040}
.ha-ob .w{font-size:12px;font-style:italic;margin-top:1px}
.ha-rew{border:2px dashed #1b1712;text-align:center;padding:6px;background:rgba(140,110,50,.08)}
.ha-rew .r{font:900 20px "Playfair Display",Georgia,serif;letter-spacing:4px}
.ha-rew .n{font:700 15px "Playfair Display",Georgia,serif;margin-top:3px}
.ha-rew .s{font-size:10.5px;color:#5a5040;margin-top:4px}
.ha-mk{display:flex;justify-content:space-between;gap:8px;font-size:13px;padding:1px 0}
.ha-fb{display:flex;justify-content:space-between;gap:6px;font-size:12.5px;border-bottom:1px dotted #1b171255;padding:3px 0}
.ha-fb span{min-width:0;flex:1}
.ha-fb span:last-child{text-align:right}
.ha-ad{border:1px solid #1b1712;text-align:center;padding:6px;margin:6px 0}
.ha-ad b{display:block;font:900 13px "Playfair Display",Georgia,serif;letter-spacing:1px}
.ha-ad div{font-size:12px;line-height:1.35}
.ha-load{flex:1;display:grid;place-items:center;color:#b7ad93;font-style:italic;font-size:14px}
.ha-err{flex:0 0 auto;font-size:12px;color:#f09a8c;text-align:center}
.ha .ha-sheet p{color:#1b1712;line-height:1.38}
.ha .ha-sheet p.ha-dk{color:#2e281f;line-height:1.3}
.ha .ha-sheet h2.ha-h{font-family:"Playfair Display","Times New Roman",Georgia,serif;font-weight:900;color:#1b1712;margin:2px 0 4px}
.ha .ha-lead h2.ha-h{font-size:clamp(20px,6vw,25px)}
.ha .ha-story h2.ha-h{font-size:21px}
`;

// Player names are written [[like this]] in the stories; they become links to the profile.
function Ink({ text }: { text: string }) {
  const parts = text.split(/\[\[(.+?)\]\]/g);
  return (
    <>
      {parts.map((p, i) =>
        i % 2 === 1 ? (
          <a key={i} href={`/profile/${encodeURIComponent(p)}`} style={{ color: "#1b1712", fontWeight: 700, textDecoration: "underline dotted", textUnderlineOffset: 2 }}>
            {p}
          </a>
        ) : (
          <Fragment key={i}>{p}</Fragment>
        )
      )}
    </>
  );
}
const Name = ({ n }: { n: string }) => <Ink text={`[[${n}]]`} />;
const None = ({ t }: { t: string }) => <div className="ha-none">{t}</div>;
const Sec = ({ t, first }: { t: string; first?: boolean }) => <div className={`ha-sec${first ? " first" : ""}`}>{t}</div>;
const Sub = ({ children }: { children: ReactNode }) => <div className="ha-sub">{children}</div>;

function StoryView({ s, lead = false }: { s: Story; lead?: boolean }) {
  return (
    <article className={lead ? "ha-lead" : "ha-story"}>
      <div className="ha-k">{s.kicker}</div>
      <h2 className="ha-h">{s.headline}</h2>
      {s.deck && (
        <p className="ha-dk">
          <Ink text={s.deck} />
        </p>
      )}
      {s.image && (
        <>
          <div className="ha-ph" style={{ backgroundImage: `url(${s.image})` }} />
          {s.caption && <div className="ha-cap">{s.caption}</div>}
        </>
      )}
      {s.body.map((para, i) => (
        <p key={i} className="ha-tx">
          <Ink text={para} />
        </p>
      ))}
    </article>
  );
}
// One newspaper page's content. It shrinks (down to a limit) until it fits the sheet, so a page never scrolls.
function FitPage({ children }: { children: ReactNode }) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const o = outer.current;
    const i = inner.current;
    if (!o || !i) return;
    const fit = () => {
      let s = 1;
      for (let n = 0; n < 12; n++) {
        s = 1 - n * 0.04;
        i.style.width = `${100 / s}%`;
        i.style.transform = `scale(${s})`;
        if (i.offsetHeight * s <= o.clientHeight - 2) break;
      }
      // Only if it still does not fit at the smallest size does the page scroll.
      o.style.overflowY = i.offsetHeight * s > o.clientHeight + 2 ? "auto" : "hidden";
    };
    fit();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(fit) : null;
    ro?.observe(o);
    const fonts = (document as Document & { fonts?: { ready: Promise<unknown> } }).fonts;
    fonts?.ready.then(fit).catch(() => {});
    return () => ro?.disconnect();
  }, []);

  return (
    <div ref={outer} className="ha-fit">
      <div ref={inner}>{children}</div>
    </div>
  );
}

type PageDef = { label: string; node: ReactNode };

function buildPages(ed: Edition): PageDef[] {
  const pages: PageDef[] = [];

  pages.push({
    label: "Front page",
    node: (
      <>
        <div className="ha-mast">
          <div className="b">The Daily Herald</div>
          <div className="q">“All the news the Yard won&apos;t print” · No. {ed.number} · One Penny</div>
        </div>
        <div className="ha-dl">
          <span>{ed.dateLine}</span>
          <span>{ed.weather.toUpperCase()}</span>
          <em>{ed.edition.toUpperCase()}</em>
        </div>
        <StoryView s={ed.lead} lead />
        {ed.stopPress.length > 0 && (
          <div className="ha-sp">
            <b>STOP PRESS</b>
            {ed.stopPress.map((s, i) => (
              <p key={i}>
                ■ <Ink text={s} />
              </p>
            ))}
          </div>
        )}
      </>
    )
  });

  ed.stories.forEach((s) => pages.push({ label: "The news", node: <StoryView s={s} /> }));

  const chunks: Edition["obituaries"][] = [];
  for (let i = 0; i < ed.obituaries.length; i += OBITS_PER_PAGE) chunks.push(ed.obituaries.slice(i, i + OBITS_PER_PAGE));
  if (chunks.length === 0) chunks.push([]);
  chunks.forEach((c, ci) =>
    pages.push({
      label: "Obituaries",
      node: (
        <>
          <Sec t={chunks.length > 1 ? `OBITUARIES (${ci + 1} OF ${chunks.length})` : "OBITUARIES"} first />
          {c.length === 0 ? (
            <None t="No deaths recorded. The undertakers are bored." />
          ) : (
            c.map((o, i) => (
              <div key={i} className="ha-ob">
                <div className="n">
                  <Name n={o.name} />
                </div>
                <div className="d">
                  {o.rank}, of {o.city}.
                  {o.killer ? (
                    <>
                      {" "}
                      Killed by <Name n={o.killer} />.
                    </>
                  ) : (
                    " Killer unknown."
                  )}
                </div>
                {o.words && <div className="w">“{o.words}”</div>}
              </div>
            ))
          )}
        </>
      )
    })
  );

  pages.push({
    label: "Wanted and crime",
    node: (
      <>
        <Sec t="WANTED" first />
        <div className="ha-rew">
          <div className="r">REWARD</div>
          {ed.wanted.length === 0 ? (
            <None t="No price on any head. Peace, of a sort." />
          ) : (
            ed.wanted.map((w) => (
              <div key={w.name}>
                <div className="n">
                  <Name n={w.name} />
                </div>
                <div style={{ fontSize: 13 }}>{gbp(w.amount)} · Dead, not alive</div>
              </div>
            ))
          )}
          <div className="s">Enquire at the Hitlist. No questions asked.</div>
        </div>
        {ed.bountiesPaid.map((b, i) => (
          <p key={i} className="ha-ln" style={{ marginTop: 5 }}>
            <Name n={b.hunter} /> collected {gbp(b.amount)} on <Name n={b.target} />.
          </p>
        ))}
        <Sec t="CRIME BLOTTER" />
        <p className="ha-ln">
          Police logged <b>{ed.blotter.crimes.toLocaleString("en-GB")}</b> crimes {ed.today ? "so far today" : "on the day"}, of which <b>{ed.blotter.won.toLocaleString("en-GB")}</b> came off.
          {ed.blotter.jailed !== null && (
            <>
              {" "}
              <b>{ed.blotter.jailed}</b> {ed.blotter.jailed === 1 ? "soul sits" : "souls sit"} behind bars as we go to press.
            </>
          )}
        </p>
        {ed.blotter.busts.map((b, i) => (
          <p key={i} className="ha-ln">
            ■ <Name n={b.name} /> made jail-break No. {b.number}, freeing <Name n={b.freed} />.
          </p>
        ))}
      </>
    )
  });

  pages.push({
    label: "The city",
    node: (
      <>
        <Sec t="THE RICH LIST" first />
        {ed.rich.length === 0 ? (
          <None t="Nobody worth mentioning." />
        ) : (
          ed.rich.map((p, i) => (
            <p key={p.name} className="ha-ln">
              {i + 1}. <Name n={p.name} /> <span className="f">· {p.status}</span>
            </p>
          ))
        )}
        <Sec t="WHO RUNS THE CITIES" />
        {ed.dons.length === 0 ? (
          <None t="Every seat is empty. For now." />
        ) : (
          ed.dons.map((d) => (
            <p key={d.city} className="ha-ln">
              {d.city}: <Name n={d.name} />
            </p>
          ))
        )}
      </>
    )
  });
    pages.push({
    label: "Markets",
    node: (
      <>
        <Sec t="MARKETS" first />
        <div className="ha-mk">
          <span>Gold, last sale</span>
          <b>{ed.market.gold !== null ? `${gbp(ed.market.gold)} each` : "No trade"}</b>
        </div>
        <div className="ha-mk">
          <span>Gold sales</span>
          <b>{ed.market.goldSales}</b>
        </div>
        <div className="ha-mk">
          <span>The casinos {ed.market.casinoTake >= 0 ? "won" : "lost"}</span>
          <b>{gbp(Math.abs(ed.market.casinoTake))}</b>
        </div>
        {ed.market.spikes.map((s) => (
          <p key={s} className="ha-ln">
            ■ {s}.
          </p>
        ))}
        {ed.bigWins.length > 0 && (
          <>
            <Sub>BIG WINNERS</Sub>
            {ed.bigWins.map((w, i) => (
              <p key={i} className="ha-ln">
                <Name n={w.name} /> · {gbp(w.payout)} at {w.game}
              </p>
            ))}
          </>
        )}
        {ed.auctions.length > 0 && (
          <>
            <Sub>UNDER THE HAMMER</Sub>
            {ed.auctions.map((a, i) => (
              <p key={i} className="ha-ln">
                {a.what} to <Name n={a.buyer} /> for {a.currency === "gold" ? `${a.price.toLocaleString("en-GB")} gold` : gbp(a.price)}
              </p>
            ))}
          </>
        )}
      </>
    )
  });

  pages.push({
    label: "Society",
    node: (
      <>
        <Sec t="SOCIETY" first />
        <Sub>RISING IN THE WORLD</Sub>
        {ed.promotions.length === 0 ? (
          <None t="No promotions announced." />
        ) : (
          ed.promotions.map((p, i) => (
            <p key={i} className="ha-ln">
              <Name n={p.name} /> is now {/^[AEIOU]/.test(p.rank) ? "an" : "a"} {p.rank}.
            </p>
          ))
        )}
        {ed.missions.length > 0 && (
          <>
            <Sub>OVERHEARD AT THE CROOKED ANCHOR</Sub>
            {ed.missions.map((m, i) => (
              <p key={i} className="ha-ln">
                <Name n={m.name} /> finished “{m.title}”.
              </p>
            ))}
          </>
        )}
        <Sub>NEW ARRIVALS</Sub>
        {ed.arrivals.count === 0 ? (
          <None t="No new faces off the boat." />
        ) : (
          <p className="ha-ln">
            {ed.arrivals.count} stepped off the boat{ed.today ? " today" : ""}:{" "}
            {ed.arrivals.names.map((n, i) => (
              <Fragment key={n}>
                {i > 0 && ", "}
                <Name n={n} />
              </Fragment>
            ))}
            {ed.arrivals.count > ed.arrivals.names.length ? " and others." : "."} Welcome to the game.
          </p>
        )}
      </>
    )
  });

  pages.push({
    label: "Sporting life",
    node: (
      <>
        <Sec t="SPORTING LIFE" first />
        {ed.lottery && (
          <p className="ha-ln" style={{ marginBottom: 6 }}>
            <b>The Lottery:</b>{" "}
            {ed.lottery.winner ? (
              <>
                <Name n={ed.lottery.winner} /> scooped {gbp(ed.lottery.prize)}
              </>
            ) : (
              `no winner; ${gbp(ed.lottery.prize)} rolls over`
            )}{" "}
            from {ed.lottery.tickets} tickets.
          </p>
        )}
        {ed.football.length === 0 ? (
          <None t="No football results today." />
        ) : (
          ed.football.map((f, i) => (
            <div key={i} className="ha-fb">
              <span>{f.home}</span>
              <b>
                {f.hg} – {f.ag}
              </b>
              <span>{f.away}</span>
            </div>
          ))
        )}
        <p className="ha-ln" style={{ marginTop: 8, fontStyle: "italic", color: "#5a5040" }}>
          Bets taken at the Sportsbook. The Herald accepts no responsibility.
        </p>
      </>
    )
  });

  pages.push({
    label: "Small ads",
    node: (
      <>
        <Sec t="SMALL ADVERTISEMENTS" first />
        {ed.classifieds.length === 0 && ed.ads.length === 0 && <None t="Nothing for sale today." />}
        {ed.classifieds.map((c, i) => (
          <p key={`c${i}`} className="ha-ln" style={{ borderBottom: "1px dotted #1b171255", paddingBottom: 3, marginBottom: 3 }}>
            <b>{c.title.toUpperCase()}</b> · Apply <Name n={c.by} />, Classifieds.
          </p>
        ))}
        {ed.ads.map((a, i) => (
          <div key={`a${i}`} className="ha-ad">
            <b>{a.head}</b>
            <div>{a.body}</div>
          </div>
        ))}
      </>
    )
  });

  return pages;
}
const PAD = 18;
const GAP = 8;

function HeraldApp() {
  const { ref, h } = useAppFit();
  const g = useGame();
  const [days, setDays] = useState<string[]>([]);
  const [cache, setCache] = useState<Record<string, Edition>>({});
  const [day, setDay] = useState("");
  const [view, setView] = useState<"issues" | "paper">("issues");
  const [opening, setOpening] = useState("");
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(true);
  const [index, setIndex] = useState(0);
  const [dx, setDx] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [seen, setSeen] = useState(true);
  const [width, setWidth] = useState(0);
  const stage = useRef<HTMLDivElement>(null);
  const touch = useRef<{ x: number; y: number; axis: "" | "x" | "y" } | null>(null);

  useEffect(() => {
    try {
      setSeen(window.localStorage.getItem(SEEN_KEY) === "1");
    } catch {
      setSeen(false);
    }
  }, []);

  const fetchDay = useCallback(async (d: string) => {
    const r = await fetch(`/api/herald${d ? `?day=${d}` : ""}`, { cache: "no-store" });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(String(j.error ?? "The paper could not be fetched."));
    return j as { days: string[]; edition: Edition };
  }, []);

  // The list of issues (and today's edition, which comes with it).
  const loadList = useCallback(async () => {
    setLoading(true);
    setErr("");
    try {
      const j = await fetchDay("");
      setDays(j.days ?? []);
      if (j.edition) setCache((c) => ({ ...c, [j.edition.day]: j.edition }));
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not reach the printing press.");
    } finally {
      setLoading(false);
    }
  }, [fetchDay]);

  useEffect(() => {
    loadList();
  }, [loadList]);

  const openIssue = async (d: string, fresh = false) => {
    setErr("");
    if (cache[d] && !fresh) {
      setDay(d);
      setIndex(0);
      setView("paper");
      return;
    }
    setOpening(d);
    try {
      const j = await fetchDay(d);
      setCache((c) => ({ ...c, [j.edition.day]: j.edition }));
      setDay(j.edition.day);
      if (!fresh) setIndex(0);
      setView("paper");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not reach the printing press.");
    } finally {
      setOpening("");
    }
  };

  // How wide the stage is, so the pages and the finger-drag can be worked out in pixels.
  useLayoutEffect(() => {
    const el = stage.current;
    if (!el) return;
    const measure = () => setWidth(el.clientWidth);
    measure();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    ro?.observe(el);
    return () => ro?.disconnect();
  }, [view, day]);

  const ed = day ? cache[day] : undefined;
  const pages = ed ? buildPages(ed) : [];
  const last = pages.length - 1;
  const sw = Math.max(0, width - PAD * 2);
  const step = sw + GAP;

  const markSeen = () => {
    if (seen) return;
    setSeen(true);
    try {
      window.localStorage.setItem(SEEN_KEY, "1");
    } catch {}
  };

  const goTo = (i: number) => {
    const n = Math.max(0, Math.min(last, i));
    if (n !== index) markSeen();
    setIndex(n);
  };

  const onStart = (e: RTouchEvent) => {
    const t = e.touches[0];
    touch.current = { x: t.clientX, y: t.clientY, axis: "" };
  };
  const onMove = (e: RTouchEvent) => {
    const s = touch.current;
    if (!s) return;
    const t = e.touches[0];
    const mx = t.clientX - s.x;
    const my = t.clientY - s.y;
    if (!s.axis && (Math.abs(mx) > 8 || Math.abs(my) > 8)) s.axis = Math.abs(mx) > Math.abs(my) ? "x" : "y";
    if (s.axis !== "x") return;
    setDragging(true);
    // A little resistance at the first and last page.
    const atEdge = (mx > 0 && index === 0) || (mx < 0 && index === last);
    setDx(atEdge ? mx * 0.3 : mx);
  };
  const onEnd = () => {
    const s = touch.current;
    touch.current = null;
    if (s?.axis === "x") {
      if (dx < -sw * 0.18) goTo(index + 1);
            else if (dx > sw * 0.18) goTo(index - 1);
    }
    setDragging(false);
    setDx(0);
  };

  const inPaper = view === "paper";
  const title = inPaper && day ? shortDate(day) : "Herald";

  return (
    <div ref={ref} className="ha" style={{ height: h ?? undefined, opacity: h ? 1 : 0 }}>
      <style>{CSS}</style>
      <div className="ha-hd">
        <button type="button" className="b" onClick={() => (inPaper ? setView("issues") : g.go("Home"))}>
          {inPaper ? "‹ Issues" : "‹ Home"}
        </button>
        <span className="t">{title}</span>
        <button type="button" className="c" aria-label="Refresh" onClick={() => (inPaper ? openIssue(day, true) : loadList())}>
          ⟳
        </button>
      </div>

      {err && <div className="ha-err">{err}</div>}

      {!inPaper && (
        <>
          <div className="ha-lab">Pick an issue</div>
          {days.length === 0 ? (
            <div className="ha-load">{loading ? "Hot off the press…" : ""}</div>
          ) : (
            <div className="ha-list">
              {days.map((d, i) => {
                const c = cache[d];
                const today = i === 0;
                return (
                  <button key={d} type="button" className={`ha-card${today ? " today" : ""}`} disabled={!!opening} onClick={() => openIssue(d)}>
                    <div className="ha-no">
                      No.
                      <b>{c?.number ?? issueNo(d)}</b>
                    </div>
                    <div className="ha-cm">
                      <div className="ha-cd">{longDate(d)}</div>
                      <div className="ha-ce">{opening === d ? "Printing…" : today ? "Late edition · updates all day" : "Final edition"}</div>
                      {c?.lead?.headline && <div className="ha-ch">“{c.lead.headline}”</div>}
                    </div>
                    {today && <span className="ha-new">NEW</span>}
                    <span className="ha-go">›</span>
                  </button>
                );
              })}
            </div>
          )}
        </>
      )}

      {inPaper && (
        <>
          {!ed ? (
            <div className="ha-load">Hot off the press…</div>
          ) : (
            <>
              <div ref={stage} className="ha-stage" onTouchStart={onStart} onTouchMove={onMove} onTouchEnd={onEnd} onTouchCancel={onEnd}>
                <div
                  className="ha-track"
                  style={{
                    transform: `translateX(${PAD - index * step + dx}px)`,
                    transition: dragging ? "none" : "transform .28s cubic-bezier(.2,.8,.2,1)"
                  }}
                >
                  {pages.map((p, i) => (
                    <div key={i} className={`ha-sheet${i === index ? "" : " off"}`} style={{ width: sw || undefined }}>
                      {i > 0 && <div className="ha-run">THE DAILY HERALD · PAGE {i + 1}</div>}
                      <FitPage>{p.node}</FitPage>
                      <div className="ha-pn">Page {i + 1}</div>
                    </div>
                  ))}
                </div>
                {!seen && index === 0 && <div className="ha-hint">‹ swipe for the next page ›</div>}
              </div>
              <div className="ha-nav">
                <div className="ha-pl">
                  Page {index + 1} of {pages.length} · {pages[index]?.label}
                </div>
                <div className="ha-row">
                  <button type="button" className="ha-ar" aria-label="Previous page" disabled={index === 0} onClick={() => goTo(index - 1)}>
                    ‹
                  </button>
                  <div className="ha-dots">
                    {pages.map((_, i) => (
                      <button key={i} type="button" className={i === index ? "on" : ""} aria-label={`Page ${i + 1}`} onClick={() => goTo(i)} />
                    ))}
                  </div>
                  <button type="button" className="ha-ar" aria-label="Next page" disabled={index === last} onClick={() => goTo(index + 1)}>
                    ›
                  </button>
                </div>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}

// The page uses this: the app gets the app screen, the website keeps the full-page paper.
export default function HeraldEntry() {
  const isApp = useIsApp();
  return isApp ? <HeraldApp /> : <DailyHerald />;
}
