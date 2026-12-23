"use client";

import { useState, type ReactNode } from "react";
import { useIsApp } from "@/lib/useIsApp";
import { useAppFit } from "@/lib/useAppFit";
import { useGame } from "@/components/GameContext";
import AchievementBadge from "@/components/AchievementBadge";
import AchTip from "@/components/AchTip";
import type { AchView } from "@/lib/achievements";

// The app-only profile. The website profile (the rest of the profile page) is not touched: the page draws both
// and CSS shows the right one. Everything here fits the phone above the tab bar with no page scroll.

export type ProfileAppProps = {
  username: string;
  isMe: boolean;
  picture: string | null;
  rank: string;
  presence: "online" | "idle" | "offline";
  state: "alive" | "dead" | "banned";
  jailed: boolean;
  diedOn: string | null;
  lastSeen: string;
  org: { id: string; name: string } | null;
  flag: { url: string; name: string } | null;
  staffLabel: string;
  staffLevel: number;
  passTitle: string | null;
  badges: AchView[];
  oc: { text: string; available: boolean; inCrew: boolean; href: string } | null;
  messages: string;
  views: string | null;
  npc: boolean;
  quote: ReactNode;
  hasQuote: boolean;
};

const REASONS = ["Cheating or exploiting a bug", "Multiple accounts", "Harassment or abuse", "Scamming or trade fraud", "Offensive name or profile", "Offensive picture", "Other"];

export default function ProfileApp(props: ProfileAppProps) {
  const isApp = useIsApp();
  if (!isApp) return null;
  return <Inner {...props} />;
}

function Inner(p: ProfileAppProps) {
  const { ref, h } = useAppFit();
  const game = useGame();
  const [menu, setMenu] = useState(false);
  const [report, setReport] = useState(false);
  const [big, setBig] = useState(false);
  const [tab, setTab] = useState<"card" | "profile">("card");
  const [reason, setReason] = useState("");
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [toast, setToast] = useState("");
  const enc = encodeURIComponent(p.username);

  function say(t: string) {
    setToast(t);
    window.setTimeout(() => setToast(""), 3200);
  }

  function leave(href: string) {
    window.location.href = href;
  }

  async function addFriend() {
    if (busy) return;
    setBusy(true);
    try {
      const r = await fetch("/api/friends", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "add", username: p.username }) });
      const j = await r.json().catch(() => ({}));
      say(r.ok ? String(j.message ?? "Friend request sent.") : String(j.error ?? "That did not work."));
    } catch {
      say("Could not reach the server.");
    } finally {
      setBusy(false);
    }
  }

  async function sendReport() {
    if (busy) return;
    if (!reason) return setNote({ ok: false, text: "Choose a reason first." });
    if (details.trim().length < 10) return setNote({ ok: false, text: "Please say what happened (at least 10 characters)." });
    setBusy(true);
    setNote(null);
    try {
      const r = await fetch("/api/tickets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "create", category: "report", body: `Reporting ${p.username}.\nReason: ${reason}\n${details.trim()}` })
      });
      const j = await r.json().catch(() => ({}));
      if (r.ok) {
        setReport(false);
        setReason("");
        setDetails("");
        say("Report sent. Staff will look into it.");
      } else setNote({ ok: false, text: String(j.error ?? "That did not work.") });
    } catch {
      setNote({ ok: false, text: "Could not reach the server." });
    } finally {
      setBusy(false);
    }
  }

  const acts: { key: string; label: string; icon: string; run: () => void }[] = p.isMe
    ? [
        { key: "edit", label: "Edit profile", icon: "✎", run: () => leave("/profile-edit") },
        { key: "mail", label: "Mailbox", icon: "✉", run: () => leave("/?go=Mailbox") },
        { key: "find", label: "Find player", icon: "⌕", run: () => leave("/?go=Find%20Player") },
        { key: "online", label: "Users online", icon: "☰", run: () => leave("/users-online") }
      ]
    : [
        { key: "message", label: "Message", icon: "✉", run: () => leave(`/?to=${enc}`) },
        { key: "money", label: "Send money", icon: "£", run: () => leave(`/localbank?send=${enc}`) },
        { key: "trade", label: "Trade", icon: "⇄", run: () => leave(`/escrow?trade=${enc}`) },
        { key: "friend", label: "Add friend", icon: "+", run: addFriend },
        { key: "detective", label: "Detective", icon: "⌕", run: () => leave(`/search?target=${enc}`) }
      ];

  const pres = p.presence === "online" ? "Online now" : p.presence === "idle" ? "Idle" : "Offline";
  const statusText = p.state === "banned" ? "Banned" : p.state === "dead" ? `Dead · ${p.diedOn ?? ""}` : p.jailed ? "In jail" : pres;
  const dotClass = p.state === "banned" ? "bn" : p.state === "dead" ? "dd" : p.presence;

  return (
    <div ref={ref} className={`pa ${tab === "profile" ? "tp" : "tc"}`} style={{ height: h ?? undefined, opacity: h ? 1 : 0 }}>
      <style>{CSS}</style>

      <div className="pa-hero">
        {p.picture ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={p.picture} alt="" className="pa-pic" onClick={() => setBig(true)} />
        ) : (
          <div className="pa-none">{p.username.slice(0, 1).toUpperCase()}</div>
        )}
        <div className="pa-fade" />
        <button type="button" className="pa-rb pa-l" aria-label="Back" onClick={() => (window.history.length > 1 ? window.history.back() : game.go("Home"))}>
          ‹
        </button>
        {!p.isMe && (
          <button type="button" className="pa-rb pa-r" aria-label="More" onClick={() => setMenu((v) => !v)}>
            ⋯
          </button>
        )}
        {menu && (
          <div className="pa-menu">
            <button
              type="button"
              onClick={() => {
                setMenu(false);
                setReport(true);
                setNote(null);
              }}
            >
              Report player or picture
            </button>
          </div>
        )}
        <div className="pa-id">
          <div className={`pa-pill ${dotClass}`}>
            <span className="pa-dot" />
            {statusText}
          </div>
          <h1>
            {p.username}
            {p.npc && <em> (NPC)</em>}
            {p.flag && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={p.flag.url} alt={p.flag.name} title={p.flag.name} width={28} height={18} />
            )}
            {p.staffLevel === 1 && <span className="pa-sf">{p.staffLabel}</span>}
          </h1>
          <div className="pa-rk">★ {p.rank} ★</div>
        </div>
              </div>

      <div className="pa-tabs">
        <button type="button" className={tab === "card" ? "on" : ""} onClick={() => setTab("card")}>
          Card
        </button>
        <button type="button" className={tab === "profile" ? "on" : ""} onClick={() => setTab("profile")}>
          Profile
        </button>
      </div>

      {tab === "card" ? (
        <>
      <div className="pa-chips">
        {p.org ? (
          <a className="pa-chip gold" href={`/crew/${p.org.id}`}>
            {p.org.name}
          </a>
        ) : (
          <span className="pa-chip gold">No organisation</span>
        )}
        {p.passTitle && <span className="pa-chip made">★ {p.passTitle}</span>}
        {p.oc && (
          <a className={`pa-chip ${p.oc.available ? "ocok" : "oc"}`} href={p.oc.available ? p.oc.href : undefined}>
            OC: {p.oc.text}
          </a>
        )}
      </div>

      <div className="pa-stats">
        <div>
          <b>{p.messages}</b>
          <small>Messages</small>
        </div>
        {p.views !== null && (
          <div>
            <b>{p.views}</b>
            <small>Views</small>
          </div>
        )}
        <div>
          <b className="sm">{p.lastSeen}</b>
          <small>Last seen</small>
        </div>
      </div>

          <div className="pa-bds">
            {p.badges.length === 0 ? (
              <div className="pa-nob">No achievements yet</div>
            ) : (
              p.badges.map((b) => (
                <AchTip key={b.key} name={b.name} desc={b.desc} file={b.file} tier={b.tier} style={{ width: "20%" }}>
                  <button type="button" className="pa-bd">
                    <AchievementBadge file={b.file} tier={b.tier} size={52} />
                    <small>{b.name}</small>
                  </button>
                </AchTip>
              ))
            )}
          </div>
        </>
      ) : (
      <div className="pa-quote">
        <span className="pa-qm">“</span>
        <div className="pa-qt">{p.hasQuote ? p.quote : <span style={{ color: "#8f8873" }}>No quote yet.</span>}</div>
      </div>
      )}

      <div className="pa-act">
        {acts.map((a) => (
          <button key={a.key} type="button" onClick={a.run} disabled={busy && a.key === "friend"} aria-label={a.label}>
            <span>{a.icon}</span>
            {a.label}
          </button>
        ))}
      </div>

      {toast && <div className="pa-toast">{toast}</div>}

      {big && p.picture && (
        <div className="pa-big" onClick={() => setBig(false)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={p.picture} alt="" />
        </div>
      )}

      {report && (
        <div className="pa-back" onClick={() => setReport(false)}>
          <div className="pa-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="pa-sh-t">Report {p.username}</div>
            <select value={reason} onChange={(e) => setReason(e.target.value)}>
              <option value="">Choose a reason…</option>
              {REASONS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
            <textarea value={details} onChange={(e) => setDetails(e.target.value.slice(0, 2000))} rows={4} placeholder="What happened? Include dates, amounts or names if you can." />
            {note && <div className={`pa-note ${note.ok ? "ok" : "no"}`}>{note.text}</div>}
            <div className="pa-sh-b">
              <button type="button" className="go" disabled={busy} onClick={sendReport}>
                {busy ? "Sending…" : "Send report"}
              </button>
              <button type="button" onClick={() => setReport(false)}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const CSS = `
.pa{position:relative;display:flex;flex-direction:column;gap:7px;box-sizing:border-box;overflow:hidden;font-family:Georgia,"Times New Roman",serif;color:#f1e8d3;transition:opacity .15s ease-out;max-width:520px;margin:0 auto}
.pa-hero{position:relative;flex:0 0 38%;min-height:150px;border:2px solid #b0904a;border-radius:16px;overflow:hidden;background:radial-gradient(ellipse at 50% 30%,#3a3320,#0e1411);box-shadow:0 0 14px rgba(176,144,74,.2)}
.pa-pic{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:center 25%;display:block}
.pa-none{position:absolute;inset:0;display:grid;place-items:center;font-size:96px;color:#d2b783;background:repeating-linear-gradient(0deg,rgba(255,255,255,.03) 0 1px,transparent 1px 36px),radial-gradient(ellipse at 50% 35%,#4a3f22,#0e1411 75%)}
.pa-fade{position:absolute;inset:0;pointer-events:none;background:linear-gradient(180deg,rgba(0,0,0,.4) 0,rgba(0,0,0,0) 24%,rgba(10,13,11,0) 46%,rgba(10,13,11,.95) 100%)}
.pa-rb{position:absolute;top:8px;width:34px;height:34px;border-radius:50%;background:rgba(10,13,11,.62);border:1px solid #b0904a;color:#f3e6bd;font-size:20px;line-height:30px;padding:0;cursor:pointer;font-family:inherit}
.pa-l{left:8px}.pa-r{right:8px}
.pa-menu{position:absolute;top:46px;right:8px;z-index:3;border:1px solid #b0904a;border-radius:12px;background:#121a15;box-shadow:0 6px 20px rgba(0,0,0,.7);overflow:hidden}
.pa-menu button{display:block;padding:11px 16px;background:transparent;border:0;color:#f1e8d3;font:13px Arial;cursor:pointer}
.pa-id{position:absolute;left:14px;right:14px;bottom:9px}
.pa-pill{display:inline-flex;align-items:center;gap:6px;font:700 10px Arial;letter-spacing:1.4px;text-transform:uppercase;border-radius:99px;padding:3px 10px;background:rgba(10,13,11,.65);border:1px solid #6b5d3a;color:#b7ad93}
.pa-dot{width:8px;height:8px;border-radius:50%;background:#8f8873}
.pa-pill.online{color:#8fe3a1;border-color:#3f7a55}.pa-pill.online .pa-dot{background:#4fd36f;box-shadow:0 0 8px #4fd36f}
.pa-pill.idle{color:#ffdd7a;border-color:#a08340}.pa-pill.idle .pa-dot{background:#e4c04d}
.pa-pill.dd{color:#f09a8c;border-color:#7a3a30}.pa-pill.dd .pa-dot{background:#c0392b}
.pa-pill.bn{color:#9fb6ee;border-color:#2f5fc4}.pa-pill.bn .pa-dot{background:#2f5fc4}
.pa-id h1{margin:4px 0 0;font-size:30px;font-weight:400;color:#fbf3dc;text-shadow:0 2px 10px #000;display:flex;align-items:center;gap:9px;line-height:1.05;min-width:0}
.pa-id h1 em{font-size:12px;color:#7fb3d5}
.pa-id h1 img{border:1px solid rgba(0,0,0,.5);flex:0 0 auto}
.pa-rk{margin-top:3px;font:700 11px Arial;letter-spacing:2.2px;text-transform:uppercase;color:#e4c482}
.pa.tp .pa-hero{flex:0 0 112px;min-height:0}.pa.tp .pa-id h1{font-size:24px}.pa.tp .pa-none{font-size:52px}
.pa.tc .pa-hero{flex:1;min-height:150px}
.pa-tabs{display:flex;gap:3px;padding:3px;border:1px solid #a08340;border-radius:99px;background:#101713;flex:0 0 auto}
.pa-tabs button{flex:1;padding:6px 0;border-radius:99px;border:1px solid transparent;background:transparent;color:#b7ad93;font:13px Arial;cursor:pointer}
.pa-tabs button.on{background:linear-gradient(180deg,#35503f,#25382e);color:#fff;border-color:#e4c482}
.pa-bds{display:flex;justify-content:space-around;align-items:flex-start;gap:4px;flex:0 0 auto;border:1px solid #a08340;border-radius:14px;background:radial-gradient(ellipse at 0 0,#2a3a2c,#141c17);padding:8px 4px 6px}
.pa-bd{display:flex;flex-direction:column;align-items:center;gap:3px;width:100%;background:transparent;border:0;padding:0;cursor:pointer;color:#d4cab2;-webkit-tap-highlight-color:transparent}
.pa-bd small{font:9.5px Arial;line-height:1.1;text-align:center;overflow-wrap:anywhere}
.pa-nob{padding:12px 0;font:12px Arial;color:#8f8873}
.pa-chips{display:flex;gap:6px;flex-wrap:wrap;flex:0 0 auto}
.pa-chip{font:700 11.5px Arial;border-radius:99px;padding:4px 11px;border:1px solid #6b5d3a;background:#17201c;color:#d4cab2;text-decoration:none;-webkit-tap-highlight-color:transparent}
.pa-chip.gold{border-color:#a08340;color:#e4c04d}
.pa-chip.made{background:linear-gradient(180deg,#3a2c0c,#1d1606);color:#ffdd7a;border-color:#a08340}
.pa-id h1 .pa-sf{font:700 11px Arial;letter-spacing:1.6px;text-transform:uppercase;color:#b9b4f0;text-shadow:0 1px 4px #000;white-space:nowrap}
.pa-chip.ocok{background:#1e3a22;border-color:#3f7a55;color:#bfe6c6}.pa-chip.oc{background:#4d3d1c;border-color:#a08340;color:#ffe3b0}
.pa-stats{display:flex;gap:7px;flex:0 0 auto}
.pa-stats>div{flex:1;min-width:0;border:1px solid #6b5d3a;border-radius:14px;background:linear-gradient(180deg,rgba(255,255,255,.06),rgba(0,0,0,.25)),#1b2822;padding:6px 4px;text-align:center;display:flex;flex-direction:column;gap:1px}
.pa-stats b{font-size:18px;font-weight:400;color:#f7efdb;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.pa-stats b.sm{font-size:14px;line-height:23px}
.pa-stats small{font:9.5px Arial;letter-spacing:1.3px;text-transform:uppercase;color:#a9a08a}
.pa-quote{position:relative;flex:1;min-height:0;border:1px solid #a08340;border-radius:14px;background:radial-gradient(ellipse at 0 0,#2a3a2c,#141c17);overflow:hidden}
.pa-qm{position:absolute;left:8px;top:-8px;font-size:62px;color:#a08340;opacity:.5;line-height:1;pointer-events:none}
.pa-qt{position:absolute;inset:0;overflow-y:auto;padding:10px 14px 10px 28px;font-size:14px;line-height:1.45;font-style:italic;color:#eadfc3;overflow-wrap:anywhere;-webkit-overflow-scrolling:touch}
.pa-qt img{max-width:100%;height:auto}
.pa-act{display:flex;gap:6px;flex:0 0 auto}
.pa-act button{flex:1;display:flex;flex-direction:column;align-items:center;gap:3px;background:transparent;border:0;padding:0;color:#d4cab2;font:10.5px Arial;cursor:pointer;-webkit-tap-highlight-color:transparent}
.pa-act button span{width:46px;height:46px;border-radius:50%;border:1.5px solid #a08340;background:radial-gradient(circle at 50% 25%,#2c4034,#121a15);color:#e4c482;display:grid;place-items:center;font-size:20px;line-height:1;box-shadow:0 3px 10px rgba(0,0,0,.6),inset 0 0 0 3px #0d110f,inset 0 0 0 4px rgba(160,131,64,.35)}
.pa-act button:active span{filter:brightness(1.3)}
.pa-act button:disabled{opacity:.5}
.pa-toast{position:absolute;left:12px;right:12px;bottom:72px;z-index:6;padding:9px 12px;border-radius:12px;background:#1e3a22;border:1px solid #3f7a55;color:#d9f0dc;font:13px Arial;text-align:center;box-shadow:0 6px 20px rgba(0,0,0,.6)}
.pa-big{position:fixed;inset:0;z-index:9000;background:rgba(3,5,4,.94);display:grid;place-items:center;padding:16px}
.pa-big img{max-width:100%;max-height:100%;object-fit:contain;border:2px solid #b0904a;border-radius:10px}
.pa-back{position:fixed;inset:0;z-index:9000;background:rgba(3,5,4,.82);display:flex;align-items:flex-end;justify-content:center}
.pa-sheet{width:100%;max-width:460px;box-sizing:border-box;border:2px solid #a08340;border-bottom:0;border-radius:20px 20px 0 0;background:#121a15;padding:14px 14px calc(16px + env(safe-area-inset-bottom));display:grid;gap:8px}
.pa-sh-t{text-align:center;font-size:17px;letter-spacing:2px;text-transform:uppercase;color:#f3e6bd}
.pa-sheet select,.pa-sheet textarea{width:100%;box-sizing:border-box;padding:9px 10px;font:16px Arial;background:#1a1f1c;color:#f1e8d3;border:1px solid #6b5d3a;border-radius:10px}
.pa-note{font:12.5px Arial;text-align:center}.pa-note.ok{color:#9fd6a8}.pa-note.no{color:#f0988a}
.pa-sh-b{display:flex;gap:8px}.pa-sh-b button{flex:1;padding:11px 0;border-radius:12px;border:1px solid #6b5d3a;background:transparent;color:#d4cab2;font:700 14px Arial;cursor:pointer}
.pa-sh-b .go{border-color:#a08340;background:linear-gradient(180deg,#2c4034,#1a2a21);color:#f3e6bd}
`;
