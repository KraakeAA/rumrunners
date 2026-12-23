"use client";

import { useState, type ReactNode } from "react";
import ItemIcon from "@/components/ItemIcon";
import { CashIcon } from "@/components/CurrencyIcons";
import { CREW_COLOURS, MAX_MOTTO_LENGTH, MAX_QUESTIONS, MAX_QUESTION_LENGTH } from "@/lib/crew";
import { commas } from "@/lib/commas";
import { GUNS, PROTECTION } from "@/lib/store";
import type { Mine, Data } from "@/components/CrewSection";

// App only. The Bank, Perks and Manage (Applications, Settings) screens of the Crew. The styles (cr-...) live in CrewApp.tsx,
// which draws the frame around these. CrewSection.tsx owns the data and every request to /api/crew; this only draws it.

type Act = (body: Record<string, unknown>, after?: () => void) => Promise<void>;

const gbp = (n: number) => `£${n.toLocaleString("en-GB")}`;
const short = (n: number) => {
  if (n >= 1_000_000) return `${(Math.round(n / 100_000) / 10).toString()}m`;
  if (n >= 10_000) return `${Math.round(n / 1000)}k`;
  return n.toLocaleString("en-GB");
};
const initial = (name: string) => (name.trim().charAt(0) || "?").toUpperCase();
const pic = (name: string) => `/images/crew/${name}.webp`;

// A bottom sheet with a title and a Close button.
function Pane({ onClose, title, sub, children }: { onClose: () => void; title: string; sub?: string; children: ReactNode }) {
  return (
    <>
      <div className="cr-dim" onClick={onClose} />
      <div className="cr-sheet" role="dialog">
        <div className="cr-grab" />
        <div className="cr-sh">
          <div>
            <div style={{ fontSize: 19, color: "#f6ecd0" }}>{title}</div>
            {sub && <div style={{ fontSize: 12, color: "#9d947c" }}>{sub}</div>}
          </div>
        </div>
        <div style={{ display: "grid", gap: 9 }}>{children}</div>
        <button type="button" className="cr-cancel" onClick={onClose}>
          Close
        </button>
      </div>
    </>
  );
}

// ----------------------------------------------------------------------- Bank
export function CrewBankApp({ crew, data, busy, act }: { crew: Mine; data: Data; busy: boolean; act: Act }) {
  const [amount, setAmount] = useState("");
  const [sheet, setSheet] = useState<"" | "pay" | "gear">("");
  const [payTo, setPayTo] = useState("");
  const [payAmount, setPayAmount] = useState("");
  const [gearTo, setGearTo] = useState("");
  const [conf, setConf] = useState("");

  const close = () => {
    setSheet("");
    setConf("");
  };
  const n = Number(amount) || 0;
  const items = [...GUNS, ...PROTECTION].filter((i) => !i.gold && i.price > 0);

  return (
    <div className="cr-body">
      <div className="cr-bal">
        <img src={pic("vault")} alt="" />
        <div>
          <small>CREW BANK</small>
          <b>
            <CashIcon width={24} />
            {gbp(crew.bank)}
          </b>
          <em>You hold {gbp(data.money)}</em>
        </div>
      </div>

      <div className="cr-amt">
        <CashIcon width={20} />
        <input inputMode="numeric" placeholder="Amount" value={commas(amount)} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ""))} />
      </div>
      <div className="cr-chips">
        <button type="button" onClick={() => setAmount("10000")}>10k</button>
        <button type="button" onClick={() => setAmount("100000")}>100k</button>
        <button type="button" onClick={() => setAmount("1000000")}>1m</button>
        <button type="button" onClick={() => setAmount(String(Math.max(0, Math.floor(data.money))))}>My cash</button>
      </div>
      <div className="cr-two">
        <button type="button" className="cr-buy" style={{ flex: 1 }} disabled={busy || n <= 0} onClick={() => act({ action: "donate", amount: n }, () => setAmount(""))}>
          Donate
        </button>
        {crew.canManage && (
          <button type="button" className="cr-ghost" style={{ flex: 1 }} disabled={busy || n <= 0} onClick={() => act({ action: "withdraw", amount: n }, () => setAmount(""))}>
            Withdraw
          </button>
        )}
      </div>
      <div className="cr-txt" style={{ textAlign: "center", fontSize: 11.5 }}>Anyone can put money in. Only the leader and council can take it out.</div>

      {crew.isLeader && (
        <button type="button" className="cr-row" onClick={() => setSheet("pay")}>
          <img src={pic("envelope")} alt="" />
          <div>
            Pay a member
            <small>From the crew bank, with the usual 10% fee</small>
          </div>
          <span className="ch">›</span>
        </button>
      )}
      {crew.canManage && (
        <button type="button" className="cr-row" onClick={() => setSheet("gear")}>
          <img src={pic("armoury")} alt="" />
          <div>
            Armoury
            <small>Buy a gun or protection for a member</small>
          </div>
          <span className="ch">›</span>
        </button>
      )}

      {sheet === "pay" && (
        <Pane onClose={close} title="Pay a member" sub={`The bank holds ${gbp(crew.bank)}`}>
          <select className="cr-in" value={payTo} onChange={(e) => setPayTo(e.target.value)}>
            <option value="">Choose a member</option>
            {crew.members
              .filter((m) => !m.isLeader)
              .map((m) => (
                <option key={m.username} value={m.username}>
                  {m.username}
                </option>
              ))}
          </select>
          <div className="cr-amt">
            <CashIcon width={20} />
            <input inputMode="numeric" placeholder="Amount" value={commas(payAmount)} onChange={(e) => setPayAmount(e.target.value.replace(/\D/g, ""))} />
          </div>
          <button type="button" className="cr-buy" disabled={busy || !payTo || !payAmount} onClick={() => act({ action: "pay", username: payTo, amount: Number(payAmount) }, () => setPayAmount(""))}>
            Send
          </button>
          <button type="button" className="cr-ghost" disabled={busy || !payAmount} onClick={() => act({ action: "payall", amount: Number(payAmount) }, () => setPayAmount(""))}>
            Send the same to everyone
          </button>
          <div className="cr-txt" style={{ fontSize: 11.5 }}>
            Sending to everyone is all or nothing: the bank must hold the amount for every living member, or nobody is paid. It shows in the ledger.
          </div>
        </Pane>
      )}

      {sheet === "gear" && (
        <Pane onClose={close} title="Armoury" sub="They put it on straight away if it is better than what they wear">
          <select
            className="cr-in"
            value={gearTo}
            onChange={(e) => {
              setGearTo(e.target.value);
              setConf("");
            }}
          >
            <option value="">Choose a member</option>
            {crew.members.map((m) => (
              <option key={m.username} value={m.username}>
                {m.username}
              </option>
            ))}
          </select>
          {items.map((i) => {
            const id = `gear:${i.kind}:${i.key}`;
            const off = busy || !gearTo || i.price > crew.bank;
            return (
              <div key={id} className="cr-gear">
                <span className="ic">
                  <ItemIcon kind={i.kind} itemKey={i.key} size={40} />
                </span>
                <div className="m">
                  <div className="n">{i.name}</div>
                  <div className="s">
                    {gbp(i.price)} · {i.kind === "gun" ? `Attack ${i.value}, Strength ${i.strength ?? 0}` : `Protection ${i.value}`}
                  </div>
                </div>
                <button
                  type="button"
                  className={`cr-mini${conf === id ? " c" : ""}`}
                  disabled={off}
                  onClick={() => (conf === id ? act({ action: "gear", kind: i.kind, key: i.key, username: gearTo }, () => setConf("")) : setConf(id))}
                >
                  {conf === id ? "Sure?" : "Buy"}
                </button>
              </div>
            );
          })}
        </Pane>
      )}
    </div>
  );
}
// ---------------------------------------------------------------------- Perks
export function CrewPerksApp({ crew, busy, act }: { crew: Mine; busy: boolean; act: Act }) {
  const now = Date.now();
  const perks = crew.perks ?? [];
  const left = (until: string | null) => {
    const ms = until ? new Date(until).getTime() - now : 0;
    if (ms <= 0) return "";
    const h = Math.floor(ms / 3_600_000);
    return h >= 24 ? `${Math.floor(h / 24)}d ${h % 24}h left` : `${Math.max(1, h)}h left`;
  };
  const running = perks.filter((p) => p.until && new Date(p.until).getTime() > now).length;

  return (
    <>
      <div className="cr-sum">
        <div>
          <b>{running}</b>
          <small>Running</small>
        </div>
        <div>
          <b>{perks.length}</b>
          <small>Available</small>
        </div>
        <div>
          <b>7 days</b>
          <small>Each</small>
        </div>
      </div>
      <div className="cr-body">
        {perks.map((p) => {
          const on = !!p.until && new Date(p.until).getTime() > now;
          const poor = p.price > crew.bank;
          return (
            <div key={p.key} className={`cr-pk${on ? " on" : ""}`}>
              <img src={pic(p.key)} alt="" />
              <div className="m">
                <div className="n">{p.name}</div>
                <div className="s">{p.text}</div>
                {on && <div className="st">ON · {left(p.until).toUpperCase()}</div>}
              </div>
              {crew.canManage && (
                <button type="button" className="bz" disabled={busy || poor} onClick={() => act({ action: "perk", key: p.key })}>
                  {on ? "Add 7 days" : "Buy"}
                  <small>
                    <CashIcon width={11} />
                    {short(p.price)}
                  </small>
                </button>
              )}
            </div>
          );
        })}
        <div className="cr-txt" style={{ fontSize: 11.5, textAlign: "center" }}>
          Bought once from the crew bank for the whole crew, including anyone who joins while it runs. Leave the crew and you lose it. Buying one that is running adds 7 more days.
        </div>
      </div>
    </>
  );
}

// -------------------------------------------------------------- Applications
export function CrewApplicationsApp({ crew, busy, act }: { crew: Mine; busy: boolean; act: Act }) {
  return (
    <div className="cr-body">
      {crew.applications.length === 0 ? (
        <div className="cr-card" style={{ textAlign: "center" }}>
          <img src={pic("envelope")} alt="" style={{ width: 84, height: 84, opacity: 0.85 }} />
          <div className="cr-txt">No applications waiting.</div>
        </div>
      ) : (
        crew.applications.map((a) => (
          <div key={a.id} className="cr-card">
            <div className="cr-lh">
              <span className="cr-crest" style={{ width: 42, height: 42, fontSize: 18, border: "2px solid #6b5d3a", background: `radial-gradient(circle at 50% 28%, ${crew.color}, #14110a 150%)` }}>
                {initial(a.username)}
              </span>
              <div>
                <div style={{ fontSize: 16, color: "#f6ecd0" }}>{a.username}</div>
                <div style={{ fontSize: 11, color: "#8f8873" }}>{a.rank}</div>
              </div>
            </div>
            {crew.questions.length === 0 ? (
              <div className="cr-txt" style={{ marginTop: 8 }}>No questions were set.</div>
            ) : (
              crew.questions.map((q, i) => (
                <div key={i} style={{ marginTop: 8 }}>
                  <div style={{ fontSize: 10.5, color: "#e4c482" }}>{q}</div>
                  <div style={{ fontSize: 13, color: "#f1e8d3", overflowWrap: "anywhere" }}>{a.answers[i] || "—"}</div>
                </div>
              ))
            )}
            <div className="cr-two" style={{ marginTop: 12 }}>
              <button type="button" className="cr-buy" style={{ flex: 1, padding: "10px 0" }} disabled={busy} onClick={() => act({ action: "review", applicationId: a.id, accept: true })}>
                Accept
              </button>
              <button type="button" className="cr-ghost" style={{ flex: 1, padding: "10px 0" }} disabled={busy} onClick={() => act({ action: "review", applicationId: a.id, accept: false })}>
                Decline
              </button>
            </div>
          </div>
        ))
      )}
    </div>
  );
}
// ------------------------------------------------------------------- Settings
export function CrewSettingsApp({ crew, data, busy, act, setTab }: { crew: Mine; data: Data; busy: boolean; act: Act; setTab: (t: "overview") => void }) {
  const [sheet, setSheet] = useState<"" | "about" | "name" | "give" | "disband">("");
  const [motto, setMotto] = useState(crew.motto);
  const [questions, setQuestions] = useState<string[]>(Array.from({ length: MAX_QUESTIONS }, (_, i) => crew.questions[i] ?? ""));
  const [newName, setNewName] = useState("");
  const [colour, setColour] = useState(crew.color);
  const [giveTo, setGiveTo] = useState("");
  const [conf, setConf] = useState("");
  const fee = data.changeCost ?? 10000000;
  const council = crew.members.filter((m) => m.role === "council");
  const taken = data.crews.filter((c) => c.id !== crew.id).map((c) => c.color);

  const open = (s: "about" | "name" | "give" | "disband") => {
    setMotto(crew.motto);
    setQuestions(Array.from({ length: MAX_QUESTIONS }, (_, i) => crew.questions[i] ?? ""));
    setColour(crew.color);
    setGiveTo("");
    setConf("");
    setSheet(s);
  };
  const close = () => {
    setSheet("");
    setConf("");
  };

  return (
    <div className="cr-body">
      <button type="button" className="cr-row" onClick={() => open("about")}>
        <img src={pic("ledger")} alt="" />
        <div>
          Description and questions
          <small>What applicants see and answer</small>
        </div>
        <span className="ch">›</span>
      </button>

      {crew.isLeader && (
        <div className="cr-card" style={{ padding: "10px 12px" }}>
          <div className="cr-lbl" style={{ padding: 0, marginBottom: 7 }}>
            Crew tax on members&apos; winnings{crew.tax ? ` · now ${crew.tax}%` : " · off"}
          </div>
          <div className="cr-tax">
            {[0, 5, 10, 15].map((n) => {
              const on = (crew.tax ?? 0) === n;
              return (
                <button key={n} type="button" className={on ? "on" : ""} disabled={busy || on} onClick={() => act({ action: "tax", tax: n })}>
                  {n === 0 ? "Off" : `${n}%`}
                </button>
              );
            })}
          </div>
          <div className="cr-txt" style={{ fontSize: 11, marginTop: 6 }}>A share of every member&apos;s crime and organised crime winnings, paid straight into the crew bank.</div>
        </div>
      )}

      {crew.isLeader && (
        <>
          <button type="button" className="cr-row" onClick={() => open("name")}>
            <span className="ri">✎</span>
            <div>
              Name and colour
              <small>{gbp(fee)} each change, from your own cash</small>
            </div>
            <span className="ch">›</span>
          </button>
          <button type="button" className="cr-row" onClick={() => open("give")}>
            <span className="ri">♛</span>
            <div>
              Hand over the crew
              <small>Make a council member the new leader</small>
            </div>
            <span className="ch">›</span>
          </button>
          <button type="button" className="cr-row r" onClick={() => open("disband")}>
            <span className="ri">☠</span>
            <div>
              Disband crew
              <small>Ends it for everyone</small>
            </div>
            <span className="ch">›</span>
          </button>
        </>
      )}

      {sheet === "about" && (
        <Pane onClose={close} title="Description and questions">
          <div className="cr-lbl" style={{ padding: 0 }}>Crew description</div>
          <textarea className="cr-in" rows={4} maxLength={MAX_MOTTO_LENGTH} value={motto} onChange={(e) => setMotto(e.target.value)} style={{ resize: "none" }} />
          <div className="cr-lbl" style={{ padding: 0 }}>Application questions (up to {MAX_QUESTIONS})</div>
          {questions.map((q, i) => (
            <input
              key={i}
              className="cr-in"
              value={q}
              maxLength={MAX_QUESTION_LENGTH}
              placeholder={`Question ${i + 1}`}
              onChange={(e) => setQuestions(questions.map((x, j) => (j === i ? e.target.value : x)))}
            />
          ))}
          <div className="cr-txt" style={{ fontSize: 11.5 }}>Leave them all empty to take applicants without questions.</div>
          <button type="button" className="cr-buy" disabled={busy} onClick={() => act({ action: "edit", motto, questions }, close)}>
            Save
          </button>
        </Pane>
      )}
            {sheet === "name" && (
        <Pane onClose={close} title="Name and colour" sub={`Each change costs ${gbp(fee)}, paid from your own cash`}>
          <div className="cr-lbl" style={{ padding: 0 }}>Crew name</div>
          <input className="cr-in" value={newName} maxLength={24} placeholder={crew.name} onChange={(e) => setNewName(e.target.value)} />
          <button type="button" className="cr-buy" disabled={busy || !newName.trim() || newName.trim() === crew.name} onClick={() => act({ action: "rename", name: newName }, () => setNewName(""))}>
            Change name
          </button>
          <div className="cr-lbl" style={{ padding: 0 }}>Crew colour</div>
          <div className="cr-sw8">
            {CREW_COLOURS.map((c) => {
              const used = taken.includes(c);
              return (
                <button
                  key={c}
                  type="button"
                  disabled={used}
                  aria-label={used ? `Colour ${c} is taken` : `Colour ${c}`}
                  onClick={() => setColour(c)}
                  style={{ background: c, border: colour === c ? "2px solid #f7efdb" : "1px solid #3a3a34", opacity: used ? 0.25 : 1, cursor: used ? "not-allowed" : "pointer" }}
                >
                  {used ? "✕" : ""}
                </button>
              );
            })}
          </div>
          <button type="button" className="cr-buy" disabled={busy || colour === crew.color} onClick={() => act({ action: "recolour", color: colour })}>
            Change colour
          </button>
        </Pane>
      )}

      {sheet === "give" && (
        <Pane onClose={close} title="Hand over the crew" sub="You stay on as council">
          {council.length === 0 ? (
            <div className="cr-txt" style={{ color: "#e4c482" }}>Promote a member to the council first.</div>
          ) : (
            <>
              <select
                className="cr-in"
                value={giveTo}
                onChange={(e) => {
                  setGiveTo(e.target.value);
                  setConf("");
                }}
              >
                <option value="">Choose a council member</option>
                {council.map((m) => (
                  <option key={m.username} value={m.username}>
                    {m.username}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className={conf === "give" ? "cr-opt c" : "cr-ghost"}
                style={conf === "give" ? { justifyContent: "center", marginBottom: 0 } : undefined}
                disabled={busy || !giveTo}
                onClick={() =>
                  conf === "give"
                    ? act({ action: "transfer", username: giveTo }, () => {
                        close();
                        setTab("overview");
                      })
                    : setConf("give")
                }
              >
                {conf === "give" ? "Tap again to hand over" : "Hand over the crew"}
              </button>
            </>
          )}
        </Pane>
      )}

      {sheet === "disband" && (
        <Pane onClose={close} title="Disband crew" sub="Ends the crew for everyone. What is left in the crew bank comes to you.">
          <button
            type="button"
            className={conf === "disband" ? "cr-opt c" : "cr-opt r"}
            style={{ justifyContent: "center", marginBottom: 0 }}
            disabled={busy}
            onClick={() => (conf === "disband" ? act({ action: "disband" }, close) : setConf("disband"))}
          >
            {conf === "disband" ? "Tap again to disband" : "Disband crew"}
          </button>
        </Pane>
      )}
    </div>
  );
}
