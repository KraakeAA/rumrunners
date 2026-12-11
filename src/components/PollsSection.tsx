"use client";

import { useCallback, useEffect, useState, type CSSProperties } from "react";

type Poll = {
  id: string;
  question: string;
  details: string;
  authorName: string;
  createdAt: string;
  closesAt: string | null;
  closed: boolean;
  myVote: "yes" | "no" | null;
  results: { yes: number; no: number } | null;
};

const GOLD = "#e4c04d";

const bar: CSSProperties = {
  padding: "6px 8px",
  textAlign: "center",
  fontFamily: "Georgia, serif",
  fontSize: 15,
  letterSpacing: 2,
  textTransform: "uppercase",
  color: "#f7efdb",
  background: "linear-gradient(180deg, #8a7038, #4d3d1c)",
  borderTop: "1px solid #b0904a",
  borderBottom: "1px solid #b0904a",
  textShadow: "0 1px 2px #000"
};
const field: CSSProperties = {
  width: "100%",
  boxSizing: "border-box",
  padding: "6px 8px",
  border: "1px solid #a08340",
  borderRadius: 0,
  background: "#0e1411",
  color: "#f7efdb",
  fontSize: 16,
  fontFamily: "inherit"
};
const small: CSSProperties = {
  padding: "3px 10px",
  fontSize: 11,
  border: "1px solid #6b5d3a",
  background: "#1f2a25",
  color: "#e4dac3",
  cursor: "pointer",
  fontFamily: "inherit"
};

const CSS = `
  .rr-poll { position: relative; margin: 10px 0 0; border: 1px solid #b0904a; border-radius: 4px; overflow: hidden;
    background: radial-gradient(ellipse at 50% 0%, rgba(176,144,74,0.16), transparent 62%), linear-gradient(180deg, #1d2a24, #121915);
    box-shadow: 0 2px 10px rgba(0,0,0,0.45), inset 0 0 0 3px #121915, inset 0 0 0 4px rgba(176,144,74,0.35); }
  .rr-poll.done { opacity: 0.93; }
  .rr-poll-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 7px 12px 0; font-size: 10px; letter-spacing: 1.5px; text-transform: uppercase; color: #bfae7c; }
  .rr-poll-tag { padding: 1px 7px; border: 1px solid; border-radius: 3px; font-weight: 700; }
  .rr-poll-tag.open { color: #7fd694; border-color: #3f7a52; background: rgba(60,120,80,0.18); }
  .rr-poll-tag.shut { color: #c9bd96; border-color: #6b5d3a; background: rgba(0,0,0,0.25); }
  .rr-poll-q { margin: 6px 14px 4px; text-align: center; font-family: Georgia, serif; font-size: 18px; line-height: 1.3; color: #f7efdb; text-shadow: 0 1px 3px #000; }
  .rr-poll-orn { display: flex; align-items: center; gap: 8px; margin: 2px 24px 6px; color: #b0904a; font-size: 9px; }
  .rr-poll-orn::before, .rr-poll-orn::after { content: ""; flex: 1; height: 1px; background: linear-gradient(90deg, transparent, rgba(176,144,74,0.7)); }
  .rr-poll-orn::after { transform: scaleX(-1); }
  .rr-poll-det { margin: 0 16px 8px; text-align: center; font-size: 12px; line-height: 1.45; color: #cfc6ad; white-space: pre-wrap; }
  .rr-poll-btns { display: flex; gap: 10px; padding: 4px 14px 10px; }
  .rr-poll-btn { flex: 1; padding: 9px 0; font-family: Georgia, serif; font-size: 15px; letter-spacing: 3px; text-transform: uppercase; cursor: pointer; border-radius: 3px; touch-action: manipulation; -webkit-tap-highlight-color: transparent; transition: transform 0.1s, filter 0.15s; }
  .rr-poll-btn:active:not(:disabled) { transform: scale(0.97); }
  .rr-poll-btn:disabled { opacity: 0.5; cursor: default; }
  .rr-poll-btn.yes { color: #eaffef; border: 1px solid #6fcf8a; background: linear-gradient(180deg, #3f8b58, #245337); text-shadow: 0 1px 2px #000; }
  .rr-poll-btn.no { color: #fff0ee; border: 1px solid #d9776a; background: linear-gradient(180deg, #a14a40, #632a24); text-shadow: 0 1px 2px #000; }
  .rr-poll-btn.picked { box-shadow: 0 0 0 2px #f7efdb, 0 0 14px rgba(255,235,170,0.55); }
  .rr-poll-btn.faded { filter: saturate(0.4) brightness(0.7); }
  .rr-poll-res { padding: 2px 14px 10px; }
  .rr-poll-track { display: flex; height: 22px; border: 1px solid #6b5d3a; border-radius: 3px; overflow: hidden; background: #0b100d; }
  .rr-poll-seg { display: flex; align-items: center; justify-content: center; min-width: 0; font-size: 11px; font-weight: 700; color: #fff; text-shadow: 0 1px 2px #000; transition: width 0.7s cubic-bezier(.2,.8,.2,1); overflow: hidden; white-space: nowrap; }
  .rr-poll-seg.y { background: linear-gradient(180deg, #4ea26a, #2d6a44); }
  .rr-poll-seg.n { background: linear-gradient(180deg, #b85a4e, #7a342d); }
  .rr-poll-line { display: flex; justify-content: space-between; margin-top: 4px; font-size: 11px; color: #bfae7c; }
  .rr-poll-stamp { margin: 6px auto 0; width: fit-content; padding: 2px 14px; transform: rotate(-3deg); border: 2px solid; border-radius: 4px; font-family: Georgia, serif; font-size: 15px; letter-spacing: 4px; text-transform: uppercase; }
  .rr-poll-stamp.yes { color: #7fd694; border-color: #7fd694; }
  .rr-poll-stamp.no { color: #e08b80; border-color: #e08b80; }
  .rr-poll-stamp.tie { color: #d9c48f; border-color: #d9c48f; }
  .rr-poll-foot { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; padding: 6px 12px 8px; border-top: 1px solid rgba(176,144,74,0.25); font-size: 10px; color: #8f8670; }
  .rr-poll-hidden { margin: 0 14px 10px; text-align: center; font-size: 11px; color: #8f8670; }
`;

function timeLeft(iso: string, now: number) {
  const ms = new Date(iso).getTime() - now;
  if (ms <= 0) return "closing";
  const m = Math.floor(ms / 60_000);
  if (m < 60) return `${Math.max(m, 1)} min left`;
  const h = Math.floor(m / 60);
  if (h < 48) return `${h} hour${h === 1 ? "" : "s"} left`;
  return `${Math.floor(h / 24)} days left`;
}

const when = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/London" });

export default function PollsSection() {
  const [polls, setPolls] = useState<Poll[]>([]);
  const [admin, setAdmin] = useState(false);
  const [players, setPlayers] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const [showForm, setShowForm] = useState(false);
  const [question, setQuestion] = useState("");
  const [details, setDetails] = useState("");
  const [days, setDays] = useState("7");

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/polls", { cache: "no-store" });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setNote(d.error ?? "Polls could not be loaded.");
        return;
      }
      setPolls(d.polls ?? []);
      setAdmin(Boolean(d.admin));
      setPlayers(Number(d.players) || 0);
      setNow(Date.now());
    } catch {
      setNote("Couldn't reach the game. Try again.");
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const act = async (payload: Record<string, unknown>, key: string) => {
    if (busy) return false;
    setBusy(key);
    setNote("");
    try {
      const res = await fetch("/api/polls", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setNote(d.error ?? "Something went wrong.");
        return false;
      }
      await load();
      return true;
    } catch {
      setNote("Couldn't reach the game. Try again.");
      return false;
    } finally {
      setBusy("");
    }
  };

  const create = async () => {
    const ok = await act({ action: "create", question, details, days: Number(days) || 0 }, "create");
    if (ok) {
      setQuestion("");
      setDetails("");
      setDays("7");
      setShowForm(false);
      setNote("The poll is live. Every player can now vote.");
    }
  };

  const open = polls.filter((p) => !p.closed);
  const shut = polls.filter((p) => p.closed);

  const card = (p: Poll) => {
    const total = p.results ? p.results.yes + p.results.no : 0;
    const yesPct = p.results && total > 0 ? Math.round((p.results.yes / total) * 100) : 0;
    const noPct = p.results && total > 0 ? 100 - yesPct : 0;
    const verdict = p.results && total > 0 ? (p.results.yes > p.results.no ? "yes" : p.results.no > p.results.yes ? "no" : "tie") : null;
    const turnout = players > 0 ? Math.round((total / players) * 100) : 0;
    return (
      <div key={p.id} className={p.closed ? "rr-poll done" : "rr-poll"}>
        <div className="rr-poll-top">
          <span className={p.closed ? "rr-poll-tag shut" : "rr-poll-tag open"}>{p.closed ? "Closed" : "Open"}</span>
          <span>{p.closed ? when(p.closesAt && new Date(p.closesAt).getTime() < now ? p.closesAt : p.createdAt) : p.closesAt ? timeLeft(p.closesAt, now) : "Open until closed"}</span>
        </div>

        <div className="rr-poll-q">{p.question}</div>
        <div className="rr-poll-orn" aria-hidden="true">◆</div>
        {p.details && <div className="rr-poll-det">{p.details}</div>}

        {!p.closed && (
          <div className="rr-poll-btns">
            <button
              type="button"
              className={`rr-poll-btn yes${p.myVote === "yes" ? " picked" : p.myVote ? " faded" : ""}`}
              disabled={busy !== ""}
              onClick={() => act({ action: "vote", id: p.id, choice: "yes" }, `${p.id}y`)}
            >
              Yes
            </button>
            <button
              type="button"
              className={`rr-poll-btn no${p.myVote === "no" ? " picked" : p.myVote ? " faded" : ""}`}
              disabled={busy !== ""}
              onClick={() => act({ action: "vote", id: p.id, choice: "no" }, `${p.id}n`)}
            >
              No
            </button>
          </div>
        )}

        {p.results ? (
          <div className="rr-poll-res">
            {total > 0 ? (
              <>
                <div className="rr-poll-track" role="img" aria-label={`${p.results.yes} yes, ${p.results.no} no`}>
                  <div className="rr-poll-seg y" style={{ width: `${yesPct}%` }}>{yesPct >= 12 ? `${yesPct}%` : ""}</div>
                  <div className="rr-poll-seg n" style={{ width: `${noPct}%` }}>{noPct >= 12 ? `${noPct}%` : ""}</div>
                </div>
                <div className="rr-poll-line">
                  <span>Yes {p.results.yes}</span>
                  <span>{total} vote{total === 1 ? "" : "s"}{players > 0 ? ` · ${turnout}% turnout` : ""}</span>
                  <span>No {p.results.no}</span>
                </div>
              </>
            ) : (
              <div className="rr-poll-hidden">No votes yet.</div>
            )}
            {p.closed && verdict && (
              <div className={`rr-poll-stamp ${verdict}`}>{verdict === "yes" ? "Carried" : verdict === "no" ? "Rejected" : "Tied"}</div>
            )}
          </div>
        ) : (
          <div className="rr-poll-hidden">Results show once you have voted.</div>
        )}

        {!p.closed && p.myVote && <div className="rr-poll-hidden" style={{ marginTop: -4 }}>You voted {p.myVote}. You can change it until the poll closes.</div>}

        <div className="rr-poll-foot">
          <span>Asked by {p.authorName} · {when(p.createdAt)}</span>
          {admin && (
            <span style={{ display: "flex", gap: 5 }}>
              {p.closed ? (
                <button type="button" style={small} disabled={busy !== ""} onClick={() => act({ action: "reopen", id: p.id }, `${p.id}r`)}>
                  Reopen
                </button>
              ) : (
                <button type="button" style={small} disabled={busy !== ""} onClick={() => act({ action: "close", id: p.id }, `${p.id}c`)}>
                  Close now
                </button>
              )}
              <button
                type="button"
                style={{ ...small, color: "#f0988a" }}
                disabled={busy !== ""}
                onClick={() => {
                  if (window.confirm("Delete this poll and all its votes?")) act({ action: "delete", id: p.id }, `${p.id}d`);
                }}
              >
                Delete
              </button>
            </span>
          )}
        </div>
      </div>
    );
  };

  return (
    <div>
      <style>{CSS}</style>
      <div style={bar}>◆ The Ballot Box ◆</div>
      <div style={{ border: "1px solid #6b5d3a", borderTop: 0, background: "#1f2a25", padding: "8px 10px 10px", fontSize: 12, lineHeight: 1.45, color: "#cfc6ad", textAlign: "center" }}>
        Every player gets one vote on each question the admins put to the city. Answer yes or no. Results appear once you have voted.
        {admin && (
          <div style={{ marginTop: 8 }}>
            <button type="button" style={{ ...small, color: GOLD, borderColor: "#a08340", padding: "4px 14px" }} onClick={() => setShowForm((v) => !v)}>
              {showForm ? "Cancel" : "Ask the city a question"}
            </button>
          </div>
        )}
      </div>

      {admin && showForm && (
        <div style={{ border: "1px solid #6b5d3a", borderTop: 0, background: "#18211c", padding: "10px 12px" }}>
          <label style={{ display: "block", fontSize: 11, color: "#bfae7c", marginBottom: 3 }}>Question (yes or no)</label>
          <input style={field} value={question} maxLength={200} onChange={(e) => setQuestion(e.target.value)} placeholder="Should crews be able to hold two properties?" />
          <label style={{ display: "block", fontSize: 11, color: "#bfae7c", margin: "8px 0 3px" }}>Details (optional)</label>
          <textarea style={{ ...field, minHeight: 70, resize: "vertical" }} value={details} maxLength={2000} onChange={(e) => setDetails(e.target.value)} placeholder="Explain what a yes or a no would mean." />
          <label style={{ display: "block", fontSize: 11, color: "#bfae7c", margin: "8px 0 3px" }}>Voting stays open for</label>
          <select style={field} value={days} onChange={(e) => setDays(e.target.value)}>
            <option value="1">1 day</option>
            <option value="3">3 days</option>
            <option value="7">7 days</option>
            <option value="14">14 days</option>
            <option value="0">Until I close it</option>
          </select>
          <button type="button" style={{ ...small, marginTop: 10, padding: "6px 16px", color: "#f7efdb", borderColor: "#b0904a", background: "linear-gradient(180deg, #8a7038, #4d3d1c)" }} disabled={busy !== "" || question.trim().length < 5} onClick={create}>
            Put it to the vote
          </button>
        </div>
      )}

      {note && <p className="notice" style={{ margin: "8px 0 0" }}>{note}</p>}

      {!loaded ? (
        <p className="flavour">Counting the ballots...</p>
      ) : polls.length === 0 ? (
        <p className="flavour" style={{ textAlign: "center", marginTop: 14 }}>No questions have been put to the city yet.</p>
      ) : (
        <>
          {open.length > 0 && (
            <>
              <div style={{ ...bar, marginTop: 12, fontSize: 12 }}>Open for voting</div>
              {open.map(card)}
            </>
          )}
          {shut.length > 0 && (
            <>
              <div style={{ ...bar, marginTop: 14, fontSize: 12 }}>Decided</div>
              {shut.map(card)}
            </>
          )}
        </>
      )}
    </div>
  );
}
