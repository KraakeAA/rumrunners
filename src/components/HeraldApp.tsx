"use client";

import { Fragment, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import DailyHerald from "@/components/DailyHerald";
import { useGame } from "@/components/GameContext";
import type { Edition, Story } from "@/lib/herald";
import { useAppFit } from "@/lib/useAppFit";
import { useIsApp } from "@/lib/useIsApp";

// The Daily Herald as an app screen: day pills and section pills on top, and the newspaper scrolls inside its own frame,
// so the page itself never scrolls. The website keeps the full-page paper (DailyHerald.tsx).

const SECTIONS = ["Front", "Deaths", "City", "Society", "Sport", "Ads"] as const;
type Section = (typeof SECTIONS)[number];

const gbp = (n: number) => `£${Math.round(n).toLocaleString("en-GB")}`;

const CSS = `
@import url('https://fonts.googleapis.com/css2?family=UnifrakturMaguntia&family=Playfair+Display:wght@700;900&family=Old+Standard+TT:ital,wght@0,400;0,700;1,400&display=swap');
.ha{position:relative;display:flex;flex-direction:column;gap:8px;box-sizing:border-box;overflow:hidden;font-family:Georgia,"Times New Roman",serif;color:#f1e8d3;transition:opacity .15s ease-out;max-width:520px;margin:0 auto}
.ha button{font-family:inherit;-webkit-tap-highlight-color:transparent}
.ha-hd{position:relative;display:flex;align-items:center;justify-content:center;padding:7px 12px 8px;border:1.5px solid #a08340;border-radius:14px;background:linear-gradient(180deg,#34291a,#14110a);box-shadow:0 0 12px rgba(176,144,74,.25);flex:0 0 auto;min-height:34px;box-sizing:border-box}
.ha-hd:after{content:"";position:absolute;left:16px;right:16px;bottom:0;height:1px;background:linear-gradient(90deg,transparent,#d9b95f 20%,#f3e0a0 50%,#d9b95f 80%,transparent)}
.ha-hd .t{font-size:16px;letter-spacing:5px;color:#f3e6bd;text-transform:uppercase;text-shadow:0 1px 3px #000}
.ha-hd .b{position:absolute;left:12px;top:50%;transform:translateY(-50%);background:none;border:0;padding:4px 2px;font-size:14px;color:#e4c482;cursor:pointer}
.ha-hd .c{position:absolute;right:10px;top:50%;transform:translateY(-50%);width:24px;height:24px;border-radius:50%;border:1px solid #8a7038;background:none;color:#e4c482;font-size:13px;cursor:pointer;display:grid;place-items:center;padding:0}
.ha-pills{flex:0 0 auto;display:flex;gap:6px;overflow-x:auto;scrollbar-width:none;-webkit-overflow-scrolling:touch}
.ha-pills::-webkit-scrollbar{display:none}
.ha-pills button{flex:0 0 auto;padding:5px 12px;border-radius:99px;border:1px solid #3a372f;background:#101310;color:#8f8873;font-size:12px;white-space:nowrap;cursor:pointer}
.ha-pills.s button{padding:4px 11px;font-size:11.5px;flex:1 0 auto}
.ha-pills button.on{color:#f3e6bd;border:1.5px solid #b0904a;background:linear-gradient(180deg,#2b2614,#171409)}
.ha-paper{position:relative;flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;background:radial-gradient(ellipse at 30% 10%,#f7f0dc,#f1e9d2 55%,#e4d8b8);color:#1b1712;border:1px solid #c9b98f;border-radius:6px;box-shadow:inset 0 0 40px rgba(120,90,40,.2);font-family:"Old Standard TT","Times New Roman",Times,Georgia,serif;padding:8px 10px 14px}
.ha-mast{text-align:center;border-bottom:3px double #1b1712;padding-bottom:3px;margin-bottom:3px}
.ha-mast .b{font-family:"UnifrakturMaguntia","Old English Text MT","Times New Roman",serif;font-size:clamp(30px,9vw,40px);line-height:1.05}
.ha-mast .q{font-size:9.5px;font-style:italic;color:#5a5040}
.ha-dl{display:flex;justify-content:space-between;gap:6px;font:700 8.5px Arial,sans-serif;letter-spacing:1px;border-bottom:3px double #1b1712;padding:3px 0;margin-bottom:6px}
.ha-dl em{color:#8f1d10;font-style:normal}
.ha-k{font:700 8.5px Arial,sans-serif;letter-spacing:2px;color:#8f1d10}
.ha-lead .ha-k{text-align:center}
.ha-h{font-family:"Playfair Display","Times New Roman",Georgia,serif;font-weight:900;text-transform:uppercase;line-height:1.02;margin:2px 0 4px}
.ha-lead .ha-h{font-size:clamp(22px,6.6vw,28px);text-align:center}
.ha-story .ha-h{font-size:18px}
.ha-dk{font-style:italic;font-size:12.5px;line-height:1.3;margin:0 0 5px;color:#2e281f}
.ha-lead .ha-dk{text-align:center}
.ha-ph{height:110px;border:1px solid #1b1712;margin:4px 0 2px;filter:grayscale(1) contrast(1.25) brightness(.95) sepia(.15);box-shadow:inset 0 0 30px rgba(0,0,0,.35);background-size:cover;background-position:center;background-color:#999}
.ha-cap{font-size:10.5px;font-style:italic;color:#5a5040;text-align:center;margin-bottom:4px}
.ha-tx{font-size:13px;line-height:1.4;text-align:justify;hyphens:auto;margin:0 0 5px}
.ha-lead .ha-tx:first-of-type:first-letter{font-family:"Playfair Display",Georgia,serif;font-weight:900;font-size:36px;line-height:.82;float:left;padding:3px 5px 0 0}
.ha-story{border-top:1px solid #1b1712;padding-top:6px;margin-top:8px}
.ha-sp{border:2px solid #8f1d10;padding:6px 8px;margin:12px 0 4px;position:relative;font-size:12.5px;line-height:1.35}
.ha-sp b{position:absolute;top:-9px;left:8px;background:#f1e9d2;padding:0 5px;color:#8f1d10;font:900 11px "Playfair Display",Georgia,serif;letter-spacing:3px}
.ha-sp p{margin:2px 0}
.ha-sec{border-top:2px solid #1b1712;border-bottom:1px solid #1b1712;text-align:center;font:900 11px "Playfair Display",Georgia,serif;letter-spacing:3px;padding:3px 0;margin:10px 0 6px}
.ha-sec:first-child{margin-top:0}
.ha-sub{font:700 10px Arial,sans-serif;letter-spacing:1.5px;margin:8px 0 2px}
.ha-ln{font-size:13px;line-height:1.38;margin:1px 0}
.ha-ln .f{color:#5a5040}
.ha-none{font-size:12.5px;font-style:italic;color:#5a5040;text-align:center;margin:3px 0}
.ha-ob{border-left:3px solid #1b1712;padding-left:7px;margin-bottom:8px}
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
.ha-foot{text-align:center;font-size:9.5px;color:#5a5040;letter-spacing:1px;border-top:3px double #1b1712;margin-top:12px;padding-top:5px}
.ha-load{position:absolute;inset:0;display:grid;place-items:center;color:#5a5040;font-style:italic;font-size:14px}
.ha-err{flex:0 0 auto;font-size:12px;color:#f09a8c;text-align:center}
.ha .ha-paper{scrollbar-width:none}
.ha .ha-paper::-webkit-scrollbar{display:none}
.ha .ha-paper p{color:#1b1712;line-height:1.38}
.ha .ha-paper p.ha-dk{color:#2e281f;line-height:1.3}
.ha .ha-paper h2.ha-h{font-family:"Playfair Display","Times New Roman",Georgia,serif;font-weight:900;color:#1b1712;margin:2px 0 4px}
.ha .ha-lead h2.ha-h{font-size:clamp(20px,6vw,25px)}
.ha .ha-story h2.ha-h{font-size:17px}
.ha .ha-mast .b{font-size:clamp(28px,8vw,34px)}
.ha .ha-ph{height:84px}
.ha .ha-sp{margin-top:10px}
.ha .ha-paper{touch-action:pan-y}
.ha-in{animation:ha-in-r .22s ease-out}
.ha-in.l{animation-name:ha-in-l}
@keyframes ha-in-r{from{opacity:0;transform:translateX(26px)}to{opacity:1;transform:none}}
@keyframes ha-in-l{from{opacity:0;transform:translateX(-26px)}to{opacity:1;transform:none}}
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
const Sec = ({ t }: { t: string }) => <div className="ha-sec">{t}</div>;
const Sub = ({ children }: { children: ReactNode }) => <div className="ha-sub">{children}</div>;

function dayLabel(day: string, i: number) {
  if (i === 0) return "Today";
  if (i === 1) return "Yesterday";
  const [y, m, d] = day.split("-").map(Number);
  const w = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  return `${w} ${d}`;
}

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
function HeraldApp() {
  const { ref, h } = useAppFit();
  const g = useGame();
  const paper = useRef<HTMLDivElement>(null);
  const [days, setDays] = useState<string[]>([]);
  const [day, setDay] = useState("");
  const [ed, setEd] = useState<Edition | null>(null);
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(true);
  const [sec, setSec] = useState<Section>("Front");
  const [dir, setDir] = useState(1);
  const touch = useRef<{ x: number; y: number } | null>(null);

  const load = useCallback(async (d: string) => {
    setLoading(true);
    setErr("");
    try {
      const r = await fetch(`/api/herald${d ? `?day=${d}` : ""}`, { cache: "no-store" });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) {
        setErr(String(j.error ?? "The paper could not be fetched."));
        return;
      }
      setDays(j.days ?? []);
      setEd(j.edition);
      setDay(j.edition?.day ?? d);
    } catch {
      setErr("Could not reach the printing press.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load("");
  }, [load]);

  const pick = (s: Section) => {
    setDir(SECTIONS.indexOf(s) >= SECTIONS.indexOf(sec) ? 1 : -1);
    setSec(s);
    paper.current?.scrollTo({ top: 0 });
  };

  // Swipe the paper left or right to move between sections.
  const swipe = (dx: number, dy: number) => {
    if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    const i = SECTIONS.indexOf(sec) + (dx < 0 ? 1 : -1);
    if (i >= 0 && i < SECTIONS.length) pick(SECTIONS[i]);
  };

  // Keep the chosen section pill in view when it changes by swiping.
  useEffect(() => {
    document.querySelector(".ha-pills.s button.on")?.scrollIntoView({ inline: "center", block: "nearest" });
  }, [sec]);

  const front = ed && (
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
      {ed.stories.map((s, i) => (
        <StoryView key={i} s={s} />
      ))}
    </>
  );

  const deaths = ed && (
    <>
      <Sec t="OBITUARIES" />
      {ed.obituaries.length === 0 ? (
        <None t="No deaths recorded. The undertakers are bored." />
      ) : (
        ed.obituaries.map((o, i) => (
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
      <Sec t="WANTED" />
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
  );
    const city = ed && (
    <>
      <Sec t="THE RICH LIST" />
      {ed.rich.length === 0 ? (
        <None t="Nobody worth mentioning." />
      ) : (
        ed.rich.map((p, i) => (
          <p key={p.name} className="ha-ln">
            {i + 1}. <Name n={p.name} /> <span className="f">· {p.status}</span>
          </p>
        ))
      )}
      <Sub>WHO RUNS THE CITIES</Sub>
      {ed.dons.length === 0 ? (
        <None t="Every seat is empty. For now." />
      ) : (
        ed.dons.map((d) => (
          <p key={d.city} className="ha-ln">
            {d.city}: <Name n={d.name} />
          </p>
        ))
      )}
      <Sec t="MARKETS" />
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
  );

  const society = ed && (
    <>
      <Sec t="SOCIETY" />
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
  );

  const sport = ed && (
    <>
      <Sec t="SPORTING LIFE" />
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
  );

  const ads = ed && (
    <>
      <Sec t="SMALL ADVERTISEMENTS" />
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
  );

  const body: Record<Section, ReactNode> = { Front: front, Deaths: deaths, City: city, Society: society, Sport: sport, Ads: ads };

  return (
    <div ref={ref} className="ha" style={{ height: h ?? undefined, opacity: h ? 1 : 0 }}>
      <style>{CSS}</style>
      <div className="ha-hd">
        <button type="button" className="b" onClick={() => g.go("Home")}>
          ‹ Home
        </button>
        <span className="t">Herald</span>
        <button type="button" className="c" aria-label="Refresh" onClick={() => load(day)}>
          ⟳
        </button>
      </div>
      <div className="ha-pills">
        {days.map((d, i) => (
          <button key={d} type="button" className={d === day ? "on" : ""} onClick={() => load(d)}>
            {dayLabel(d, i)}
          </button>
        ))}
      </div>
      <div className="ha-pills s">
        {SECTIONS.map((s) => (
          <button key={s} type="button" className={s === sec ? "on" : ""} onClick={() => pick(s)}>
            {s}
          </button>
        ))}
      </div>
      {err && <div className="ha-err">{err}</div>}
      <div
        ref={paper}
        className="ha-paper"
        style={{ opacity: loading && ed ? 0.6 : 1, transition: "opacity .2s" }}
        onTouchStart={(e) => {
          const t = e.touches[0];
          touch.current = { x: t.clientX, y: t.clientY };
        }}
        onTouchEnd={(e) => {
          const st = touch.current;
          touch.current = null;
          if (!st) return;
          const t = e.changedTouches[0];
          swipe(t.clientX - st.x, t.clientY - st.y);
        }}
      >
        {ed ? (
          <div key={sec} className={`ha-in${dir < 0 ? " l" : ""}`}>
            {body[sec]}
            <div className="ha-foot">PRINTED AND PUBLISHED BY THE HERALD PRESS, FLEET STREET, LONDON E.C.4</div>
          </div>
        ) : (
          <div className="ha-load">{loading ? "Hot off the press…" : ""}</div>
        )}
      </div>
    </div>
  );
}

// The page uses this: the app gets the app screen, the website keeps the full-page paper.
export default function HeraldEntry() {
  const isApp = useIsApp();
  return isApp ? <HeraldApp /> : <DailyHerald />;
}
