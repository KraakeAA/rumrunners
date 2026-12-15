"use client";

import { Fragment, useCallback, useEffect, useState, type CSSProperties, type ReactNode } from "react";
import type { Edition, Story } from "@/lib/herald";

// The Daily Herald: the game's newspaper. Each day's edition is written from what happened in the game
// (src/lib/herald.ts). Today's is the Late Edition and keeps updating; the last week's are kept on file.

const INK = "#1b1712";
const FADED = "#5a5040";
const PAPER = "#f1e9d2";
const RED = "#8f1d10";
const serif = '"Old Standard TT", "Times New Roman", Times, Georgia, serif';
const display = '"Playfair Display", "Times New Roman", Georgia, serif';
const blackletter = '"UnifrakturMaguntia", "Old English Text MT", "Times New Roman", serif';
const gbp = (n: number) => `£${Math.round(n).toLocaleString("en-GB")}`;

// Player names are written [[like this]] in the stories; they become links to the profile.
function Ink({ text }: { text: string }) {
  const parts = text.split(/\[\[(.+?)\]\]/g);
  return (
    <>
      {parts.map((p, i) =>
        i % 2 === 1 ? (
          <a key={i} href={`/profile/${encodeURIComponent(p)}`} style={{ color: INK, fontWeight: 700, textDecoration: "underline dotted", textUnderlineOffset: 2 }}>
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

function Rule({ double = false }: { double?: boolean }) {
  return <div style={{ borderTop: `${double ? 3 : 1}px ${double ? "double" : "solid"} ${INK}`, margin: "6px 0" }} />;
}

function Section({ title, children, style }: { title: string; children: ReactNode; style?: CSSProperties }) {
  return (
    <section style={{ breakInside: "avoid", marginBottom: 14, ...style }}>
      <div style={{ borderTop: `2px solid ${INK}`, borderBottom: `1px solid ${INK}`, padding: "3px 0", marginBottom: 6, textAlign: "center", fontFamily: display, fontWeight: 900, fontSize: 13, letterSpacing: 3 }}>
        {title}
      </div>
      {children}
    </section>
  );
}

const small: CSSProperties = { fontSize: 13, lineHeight: 1.45, margin: "0 0 5px", textAlign: "justify", hyphens: "auto", color: INK };
const none = (t: string) => <p style={{ ...small, fontStyle: "italic", color: FADED, textAlign: "center" }}>{t}</p>;

function Photo({ src, caption }: { src: string; caption?: string }) {
  return (
    <figure style={{ margin: "6px 0 8px" }}>
      <div
        style={{
          height: 140,
          border: `1px solid ${INK}`,
          background: `#999 url(${src}) center / cover no-repeat`,
          filter: "grayscale(1) contrast(1.25) brightness(0.95) sepia(0.15)",
          boxShadow: "inset 0 0 30px rgba(0,0,0,0.35)"
        }}
      />
      {caption && <figcaption style={{ fontSize: 11, fontStyle: "italic", color: FADED, marginTop: 3, textAlign: "center" }}>{caption}</figcaption>}
    </figure>
  );
}

function StoryView({ s, lead = false }: { s: Story; lead?: boolean }) {
  return (
    <article style={{ breakInside: "avoid", marginBottom: lead ? 8 : 14 }}>
      <div style={{ fontSize: 11, letterSpacing: 3, color: RED, fontWeight: 700, textAlign: lead ? "center" : "left" }}>{s.kicker}</div>
      <h2
        style={{
          fontFamily: display,
          fontWeight: 900,
          fontSize: lead ? "clamp(26px, 8vw, 44px)" : 20,
          lineHeight: 1.02,
          margin: "2px 0 6px",
          textAlign: lead ? "center" : "left",
          textTransform: "uppercase",
          letterSpacing: lead ? 0.5 : 0
        }}
      >
        {s.headline}
      </h2>
      {s.deck && (
        <p style={{ fontStyle: "italic", fontSize: lead ? 15 : 13, lineHeight: 1.35, margin: "0 0 6px", textAlign: lead ? "center" : "left", color: "#2e281f" }}>
          <Ink text={s.deck} />
        </p>
      )}
      {lead && <Rule />}
      {s.image && <Photo src={s.image} caption={s.caption} />}
      {lead && <div style={{ fontSize: 11, letterSpacing: 2, color: FADED, margin: "0 0 4px" }}>BY OUR CRIME CORRESPONDENT</div>}
      <div style={lead ? { columnWidth: 230, columnGap: 18, columnRule: `1px solid ${INK}33` } : undefined}>
        {s.body.map((para, i) => (
          <p key={i} style={{ ...small, fontSize: lead ? 14.5 : 13 }}>
            {lead && i === 0 && !para.startsWith("[[") ? (
              <>
                <span style={{ float: "left", fontFamily: display, fontWeight: 900, fontSize: 44, lineHeight: 0.85, padding: "4px 6px 0 0" }}>{para.charAt(0)}</span>
                <Ink text={para.slice(1)} />
              </>
            ) : (
              <Ink text={para} />
            )}
          </p>
        ))}
      </div>
    </article>
  );
}

function dayLabel(day: string, i: number) {
  if (i === 0) return "Today";
  if (i === 1) return "Yesterday";
  const [y, m, d] = day.split("-").map(Number);
  const w = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  return `${w} ${d}`;
}

export default function DailyHerald() {
  const [days, setDays] = useState<string[]>([]);
  const [day, setDay] = useState("");
  const [ed, setEd] = useState<Edition | null>(null);
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(true);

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

  return (
    <div style={{ width: "100%", maxWidth: 760, margin: "0 auto", minWidth: 0 }}>
      <style>{`@import url('https://fonts.googleapis.com/css2?family=UnifrakturMaguntia&family=Playfair+Display:wght@700;900&family=Old+Standard+TT:ital,wght@0,400;0,700;1,400&display=swap');`}</style>

      {/* Which edition */}
      <div style={{ display: "flex", gap: 4, overflowX: "auto", padding: "2px 0 8px", WebkitOverflowScrolling: "touch" }}>
        {days.map((d, i) => (
          <button
            key={d}
            type="button"
            onClick={() => load(d)}
            style={{
              flexShrink: 0,
              padding: "5px 12px",
              borderRadius: 999,
              border: d === day ? "1px solid #f0dfa8" : "1px solid #3d4a41",
              background: d === day ? "linear-gradient(180deg, #8a7038, #4d3d1c)" : "#151d19",
              color: d === day ? "#f7efdb" : "#b7ad93",
              fontSize: 12,
              cursor: "pointer"
            }}
          >
            {dayLabel(d, i)}
          </button>
        ))}
      </div>

      {err && <p className="notice" style={{ color: "#f09a8c" }}>{err}</p>}

      {!ed ? (
        <p style={{ textAlign: "center", color: "#9c927a" }}>{loading ? "Hot off the press…" : ""}</p>
      ) : (
        <div
          style={{
            position: "relative",
            background: `radial-gradient(ellipse at 30% 20%, #f7f0dc, ${PAPER} 55%, #e4d8b8)`,
            color: INK,
            fontFamily: serif,
            padding: "12px 12px 16px",
            boxShadow: "0 6px 24px rgba(0,0,0,0.55), inset 0 0 60px rgba(120,90,40,0.18)",
            border: "1px solid #c9b98f",
            opacity: loading ? 0.6 : 1,
            transition: "opacity 0.2s"
          }}
        >
          {/* Ears and masthead */}
          <div style={{ display: "flex", alignItems: "stretch", gap: 8 }}>
            <div style={{ width: 62, flexShrink: 0, border: `1px solid ${INK}`, padding: 4, textAlign: "center", fontSize: 10, lineHeight: 1.2, display: "grid", placeItems: "center" }}>
              <div>
                <div style={{ fontFamily: display, fontWeight: 900, fontSize: 13 }}>ONE</div>
                <div style={{ fontFamily: display, fontWeight: 900, fontSize: 13 }}>PENNY</div>
                <div style={{ marginTop: 2, color: FADED }}>No. {ed.number}</div>
              </div>
            </div>
            <div style={{ flex: 1, minWidth: 0, textAlign: "center" }}>
              <div style={{ fontFamily: blackletter, fontSize: "clamp(30px, 8.5vw, 62px)", lineHeight: 1 }}>The Daily Herald</div>
              <div style={{ fontSize: 10.5, fontStyle: "italic", color: FADED, marginTop: 2 }}>“All the news the Yard won't print”</div>
            </div>
            <div style={{ width: 62, flexShrink: 0, border: `1px solid ${INK}`, padding: 4, fontSize: 9.5, lineHeight: 1.25, textAlign: "center" }}>
              <div style={{ fontWeight: 700, letterSpacing: 1, fontSize: 9 }}>WEATHER</div>
              {ed.weather}
            </div>
          </div>
          <Rule double />
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 10.5, letterSpacing: 1.5, fontWeight: 700, gap: 6, flexWrap: "wrap" }}>
            <span>LONDON · BIRMINGHAM · MANCHESTER · LIVERPOOL · GLASGOW</span>
            <span>{ed.dateLine}</span>
            <span style={{ color: ed.today ? RED : INK }}>{ed.edition.toUpperCase()}</span>
          </div>
          <Rule double />

          {/* The lead story */}
          <StoryView s={ed.lead} lead />

          {/* Stop Press */}
          {ed.stopPress.length > 0 && (
            <div style={{ border: `2px solid ${RED}`, padding: "6px 8px", margin: "4px 0 12px", position: "relative" }}>
              <div style={{ position: "absolute", top: -9, left: 8, background: PAPER, padding: "0 6px", color: RED, fontFamily: display, fontWeight: 900, fontSize: 12, letterSpacing: 3 }}>STOP PRESS</div>
              {ed.stopPress.map((s, i) => (
                <p key={i} style={{ ...small, margin: "2px 0", textAlign: "left" }}>
                  ■ <Ink text={s} />
                </p>
              ))}
            </div>
          )}

          <Rule double />

          {/* Everything else, in columns */}
          <div style={{ columnWidth: 230, columnGap: 18, columnRule: `1px solid ${INK}40`, marginTop: 8 }}>
            {ed.stories.map((s, i) => (
              <StoryView key={i} s={s} />
            ))}

            <Section title="WANTED">
              <div style={{ border: `2px dashed ${INK}`, padding: 8, textAlign: "center", background: "rgba(140,110,50,0.08)" }}>
                <div style={{ fontFamily: display, fontWeight: 900, fontSize: 22, letterSpacing: 4 }}>REWARD</div>
                {ed.wanted.length === 0
                  ? none("No price on any head. Peace, of a sort.")
                  : ed.wanted.map((w) => (
                      <div key={w.name} style={{ margin: "4px 0" }}>
                        <div style={{ fontFamily: display, fontWeight: 700, fontSize: 16 }}>
                          <Name n={w.name} />
                        </div>
                        <div style={{ fontSize: 13 }}>{gbp(w.amount)} · Dead, not alive</div>
                      </div>
                    ))}
                <div style={{ fontSize: 10.5, color: FADED, marginTop: 4 }}>Enquire at the Hitlist. No questions asked.</div>
              </div>
              {ed.bountiesPaid.map((b, i) => (
                <p key={i} style={{ ...small, marginTop: 6 }}>
                  <Name n={b.hunter} /> collected {gbp(b.amount)} on <Name n={b.target} />.
                </p>
              ))}
            </Section>

            <Section title="CRIME BLOTTER">
              <p style={small}>
                Police logged <b>{ed.blotter.crimes.toLocaleString("en-GB")}</b> crimes {ed.today ? "so far today" : "on the day"}, of which <b>{ed.blotter.won.toLocaleString("en-GB")}</b> came off.
                {ed.blotter.jailed !== null && (
                  <>
                    {" "}
                    <b>{ed.blotter.jailed}</b> {ed.blotter.jailed === 1 ? "soul sits" : "souls sit"} behind bars as we go to press.
                  </>
                )}
              </p>
              {ed.blotter.busts.map((b, i) => (
                <p key={i} style={small}>
                  ■ <Name n={b.name} /> made jail-break No. {b.number}, freeing <Name n={b.freed} />.
                </p>
              ))}
            </Section>

            <Section title="OBITUARIES">
              {ed.obituaries.length === 0
                ? none("No deaths recorded. The undertakers are bored.")
                : ed.obituaries.map((o, i) => (
                    <div key={i} style={{ borderLeft: `3px solid ${INK}`, paddingLeft: 6, marginBottom: 8 }}>
                      <div style={{ fontFamily: display, fontWeight: 700, fontSize: 15 }}>
                        <Name n={o.name} />
                      </div>
                      <div style={{ fontSize: 12, color: FADED }}>
                        {o.rank}, of {o.city}.{o.killer ? <> Killed by <Name n={o.killer} />.</> : " Killer unknown."}
                      </div>
                      {o.words && <div style={{ fontSize: 12.5, fontStyle: "italic", marginTop: 2 }}>“{o.words}”</div>}
                    </div>
                  ))}
            </Section>

            <Section title="THE CITY">
              <div style={{ fontWeight: 700, fontSize: 12, letterSpacing: 1 }}>THE RICH LIST</div>
              {ed.rich.length === 0
                ? none("Nobody worth mentioning.")
                : ed.rich.map((p, i) => (
                    <p key={p.name} style={{ ...small, textAlign: "left", margin: "1px 0" }}>
                      {i + 1}. <Name n={p.name} /> <span style={{ color: FADED }}>· {p.status}</span>
                    </p>
                  ))}
              <div style={{ fontWeight: 700, fontSize: 12, letterSpacing: 1, marginTop: 8 }}>WHO RUNS THE CITIES</div>
              {ed.dons.length === 0
                ? none("Every seat is empty. For now.")
                : ed.dons.map((d) => (
                    <p key={d.city} style={{ ...small, textAlign: "left", margin: "1px 0" }}>
                      {d.city}: <Name n={d.name} />
                    </p>
                  ))}
              <div style={{ fontWeight: 700, fontSize: 12, letterSpacing: 1, marginTop: 8 }}>MARKETS</div>
              <table style={{ width: "100%", fontSize: 12.5, borderCollapse: "collapse" }}>
                <tbody>
                  <tr>
                    <td>Gold, last sale</td>
                    <td style={{ textAlign: "right" }}>{ed.market.gold !== null ? `${gbp(ed.market.gold)} each` : "No trade"}</td>
                  </tr>
                  <tr>
                    <td>Gold sales</td>
                    <td style={{ textAlign: "right" }}>{ed.market.goldSales}</td>
                  </tr>
                  <tr>
                    <td>The casinos {ed.market.casinoTake >= 0 ? "won" : "lost"}</td>
                    <td style={{ textAlign: "right" }}>{gbp(Math.abs(ed.market.casinoTake))}</td>
                  </tr>
                </tbody>
              </table>
              {ed.market.spikes.map((s) => (
                <p key={s} style={{ ...small, marginTop: 4 }}>
                  ■ {s}.
                </p>
              ))}
              {ed.bigWins.length > 0 && (
                <>
                  <div style={{ fontWeight: 700, fontSize: 12, letterSpacing: 1, marginTop: 8 }}>BIG WINNERS</div>
                  {ed.bigWins.map((w, i) => (
                    <p key={i} style={{ ...small, textAlign: "left", margin: "1px 0" }}>
                      <Name n={w.name} /> · {gbp(w.payout)} at {w.game}
                    </p>
                  ))}
                </>
              )}
              {ed.auctions.length > 0 && (
                <>
                  <div style={{ fontWeight: 700, fontSize: 12, letterSpacing: 1, marginTop: 8 }}>UNDER THE HAMMER</div>
                  {ed.auctions.map((a, i) => (
                    <p key={i} style={{ ...small, textAlign: "left", margin: "1px 0" }}>
                      {a.what} to <Name n={a.buyer} /> for {a.currency === "gold" ? `${a.price.toLocaleString("en-GB")} gold` : gbp(a.price)}
                    </p>
                  ))}
                </>
              )}
            </Section>

            <Section title="SOCIETY">
              <div style={{ fontWeight: 700, fontSize: 12, letterSpacing: 1 }}>RISING IN THE WORLD</div>
              {ed.promotions.length === 0
                ? none("No promotions announced.")
                : ed.promotions.map((p, i) => (
                    <p key={i} style={{ ...small, textAlign: "left", margin: "1px 0" }}>
                      <Name n={p.name} /> is now {/^[AEIOU]/.test(p.rank) ? "an" : "a"} {p.rank}.
                    </p>
                  ))}
              {ed.missions.length > 0 && (
                <>
                  <div style={{ fontWeight: 700, fontSize: 12, letterSpacing: 1, marginTop: 8 }}>OVERHEARD AT THE CROOKED ANCHOR</div>
                  {ed.missions.map((m, i) => (
                    <p key={i} style={{ ...small, textAlign: "left", margin: "1px 0" }}>
                      <Name n={m.name} /> finished “{m.title}”.
                    </p>
                  ))}
                </>
              )}
              <div style={{ fontWeight: 700, fontSize: 12, letterSpacing: 1, marginTop: 8 }}>NEW ARRIVALS</div>
              {ed.arrivals.count === 0 ? (
                none("No new faces off the boat.")
              ) : (
                <p style={{ ...small, textAlign: "left" }}>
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
            </Section>

            <Section title="SPORTING LIFE">
              {ed.lottery && (
                <p style={small}>
                  <b>The Lottery:</b> {ed.lottery.winner ? <><Name n={ed.lottery.winner} /> scooped {gbp(ed.lottery.prize)}</> : `no winner; ${gbp(ed.lottery.prize)} rolls over`} from {ed.lottery.tickets} tickets.
                </p>
              )}
              {ed.football.length === 0
                ? none("No football results today.")
                : ed.football.map((f, i) => (
                    <div key={i} style={{ display: "flex", justifyContent: "space-between", gap: 6, fontSize: 12.5, borderBottom: `1px dotted ${INK}55`, padding: "2px 0" }}>
                      <span style={{ minWidth: 0 }}>{f.home}</span>
                      <b style={{ flexShrink: 0 }}>
                        {f.hg} – {f.ag}
                      </b>
                      <span style={{ minWidth: 0, textAlign: "right" }}>{f.away}</span>
                    </div>
                  ))}
              <p style={{ ...small, marginTop: 6, fontStyle: "italic", color: FADED }}>Bets taken at the Sportsbook. The Herald accepts no responsibility.</p>
            </Section>

            <Section title="SMALL ADVERTISEMENTS">
              {ed.classifieds.map((c, i) => (
                <p key={`c${i}`} style={{ ...small, textAlign: "left", borderBottom: `1px dotted ${INK}55`, paddingBottom: 3 }}>
                  <b>{c.title.toUpperCase()}</b> · Apply <Name n={c.by} />, Classifieds.
                </p>
              ))}
              {ed.ads.map((a, i) => (
                <div key={`a${i}`} style={{ border: `1px solid ${INK}`, padding: 6, margin: "6px 0", textAlign: "center" }}>
                  <div style={{ fontFamily: display, fontWeight: 900, fontSize: 13, letterSpacing: 1 }}>{a.head}</div>
                  <div style={{ fontSize: 12, lineHeight: 1.35 }}>{a.body}</div>
                </div>
              ))}
            </Section>
          </div>

          <Rule double />
          <div style={{ textAlign: "center", fontSize: 10, color: FADED, letterSpacing: 1 }}>
            PRINTED AND PUBLISHED BY THE HERALD PRESS, FLEET STREET, LONDON E.C.4{ed.today ? " · LATE EDITION UPDATES THROUGH THE DAY" : ""}
          </div>
        </div>
      )}
    </div>
  );
}
