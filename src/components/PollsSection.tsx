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

const SANS = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';

const label: CSSProperties = {
  margin: "18px 2px 6px",
  fontFamily: SANS,
  fontSize: 11,
  fontWeight: 600,
  letterSpacing: 1.2,
  textTransform: "uppercase",
  color: "#8f9a92"
};
const field: CSSProperties = {
  width: "100%",
  boxSizing: "border-box",
  padding: "9px 11px",
  border: "1px solid #2c3a33",
  borderRadius: 10,
  background: "#0e1411",
  color: "#f2efe6",
  fontSize: 16,
  fontFamily: SANS
};
const small: CSSProperties = {
  padding: "5px 12px",
  fontSize: 12,
  fontWeight: 500,
  border: "1px solid #2c3a33",
  borderRadius: 999,
  background: "transparent",
  color: "#cfd6d0",
  cursor: "pointer",
  fontFamily: SANS
};

const CSS = `
  .rr-polls { font-family: ${SANS}; }
  .rr-poll { margin: 10px 0 0; padding: 14px; border: 1px solid #25322b; border-radius: 16px; background: #141c18; }
  .rr-poll.done { opacity: 0.85; }
  .rr-poll-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 11px; color: #8f9a92; }
  .rr-poll-tag { display: inline-flex; align-items: center; gap: 5px; padding: 2px 9px; border-radius: 999px; font-weight: 600; font-size: 11px; }
  .rr-poll-tag.open { color: #7fd694; background: rgba(95,191,106,0.12); }
  .rr-poll-tag.open::before { content: ""; width: 6px; height: 6px; border-radius: 50%; background: #5fbf6a; }
  .rr-poll-tag.shut { color: #b7beb9; background: rgba(255,255,255,0.07); }
  .rr-poll-q { margin: 10px 0 0; font-size: 18px; font-weight: 650; line-height: 1.3; color: #f2efe6; }
  .rr-poll-det { margin: 6px 0 0; font-size: 13px; line-height: 1.5; color: #a9b2ab; white-space: pre-wrap; }
  .rr-poll-btns { display: flex; gap: 8px; margin-top: 14px; }
  .rr-poll-btn { flex: 1; padding: 10px 0; font-family: ${SANS}; font-size: 14px; font-weight: 600; cursor: pointer; border-radius: 12px; touch-action: manipulation; -webkit-tap-highlight-color: transparent; transition: transform 0.1s, background 0.15s, border-color 0.15s; background: transparent; }
  .rr-poll-btn:active:not(:disabled) { transform: scale(0.97); }
  .rr-poll-btn:disabled { opacity: 0.5; cursor: default; }
  .rr-poll-btn.yes { color: #7fd694; border: 1.5px solid rgba(95,191,106,0.5); }
  .rr-poll-btn.no { color: #f0988a; border: 1.5px solid rgba(224,115,95,0.5); }
  .rr-poll-btn.yes.picked { color: #0d1a11; background: #5fbf6a; border-color: #5fbf6a; }
  .rr-poll-btn.no.picked { color: #1c0d0b; background: #e0735f; border-color: #e0735f; }
  .rr-poll-btn.faded { opacity: 0.45; }
  .rr-poll-res { margin-top: 12px; }
  .rr-poll-track { display: flex; height: 8px; border-radius: 999px; overflow: hidden; background: #0e1411; gap: 2px; }
  .rr-poll-seg { min-width: 0; transition: width 0.7s cubic-bezier(.2,.8,.2,1); }
  .rr-poll-seg.y { background: #5fbf6a; }
  .rr-poll-seg.n { background: #e0735f; }
  .rr-poll-line { display: flex; justify-content: space-between; gap: 6px; margin-top: 7px; font-size: 12px; color: #a9b2ab; }
  .rr-poll-line b { color: #f2efe6; font-weight: 600; }
  .rr-poll-stamp { display: inline-block; margin-top: 10px; padding: 3px 11px; border-radius: 999px; font-size: 12px; font-weight: 600; }
  .rr-poll-stamp.yes { color: #7fd694; background: rgba(95,191,106,0.14); }
  .rr-poll-stamp.no { color: #f0988a; background: rgba(224,115,95,0.14); }
  .rr-poll-stamp.tie { color: #d9c48f; background: rgba(217,196,143,0.14); }
  .rr-poll-foot { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; margin-top: 12px; padding-top: 10px; border-top: 1px solid #25322b; font-size: 11px; color: #7d887f; }
  .rr-poll-hidden { margin-top: 10px; font-size: 12px; color: #7d887f; }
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
                  <div className="rr-poll-seg y" style={{ width: `${yesPct}%` }} />
                  <div className="rr-poll-seg n" style={{ width: `${noPct}%` }} />
                </div>
                <div className="rr-poll-line">
                  <span>Yes <b>{yesPct}%</b> · {p.results.yes}</span>
                  <span>{total} vote{total === 1 ? "" : "s"}{players > 0 ? ` · ${turnout}% turnout` : ""}</span>
                  <span>No <b>{noPct}%</b> · {p.results.no}</span>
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

        {!p.closed && p.myVote && <div className="rr-poll-hidden">You voted {p.myVote}. You can change it until the poll closes.</div>}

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
    <div className="rr-polls">
      <style>{CSS}</style>
      <div style={{ padding: "6px 2px 0" }}>
        <div style={{ fontSize: 22, fontWeight: 700, color: "#f2efe6" }}>Polls</div>
        <div style={{ marginTop: 3, fontSize: 13, lineHeight: 1.45, color: "#a9b2ab" }}>
          One vote each. Results show once you have voted.
        </div>
        {admin && (
          <button type="button" style={{ ...small, marginTop: 10, color: "#14110a", background: GOLD, borderColor: GOLD, fontWeight: 600 }} onClick={() => setShowForm((v) => !v)}>
            {showForm ? "Cancel" : "+ New poll"}
          </button>
        )}
      </div>

      {admin && showForm && (
        <div style={{ marginTop: 12, padding: 14, border: "1px solid #25322b", borderRadius: 16, background: "#141c18" }}>
          <label style={{ display: "block", fontSize: 12, color: "#8f9a92", marginBottom: 4 }}>Question (yes or no)</label>
          <input style={field} value={question} maxLength={200} onChange={(e) => setQuestion(e.target.value)} placeholder="Should crews be able to hold two properties?" />
          <label style={{ display: "block", fontSize: 12, color: "#8f9a92", margin: "10px 0 4px" }}>Details (optional)</label>
          <textarea style={{ ...field, minHeight: 70, resize: "vertical" }} value={details} maxLength={2000} onChange={(e) => setDetails(e.target.value)} placeholder="Explain what a yes or a no would mean." />
          <label style={{ display: "block", fontSize: 12, color: "#8f9a92", margin: "10px 0 4px" }}>Voting stays open for</label>
          <select style={field} value={days} onChange={(e) => setDays(e.target.value)}>
            <option value="1">1 day</option>
            <option value="3">3 days</option>
            <option value="7">7 days</option>
            <option value="14">14 days</option>
            <option value="0">Until I close it</option>
          </select>
          <button type="button" style={{ ...small, marginTop: 12, padding: "8px 18px", fontSize: 13, color: "#14110a", background: GOLD, borderColor: GOLD, fontWeight: 600 }} disabled={busy !== "" || question.trim().length < 5} onClick={create}>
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
              <div style={label}>Open for voting</div>
              {open.map(card)}
            </>
          )}
          {shut.length > 0 && (
            <>
              <div style={label}>Decided</div>
              {shut.map(card)}
            </>
          )}
        </>
      )}
    </div>
  );
}
