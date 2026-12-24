"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { useAppFit } from "@/lib/useAppFit";
import { TIMER_GROUPS, timerClock, type TimerRow } from "@/lib/timers";

// App-only versions of the Edit Profile tabs (Friends, Account, Settings, Referrals, Timers).
// Mounted by ProfileEditor only inside the app, so the website tabs are not touched.
// Each screen fits the phone with no page scroll; only the lists inside scroll.

const CSS = `
.pt{position:relative;display:flex;flex-direction:column;gap:10px;font-family:Georgia,serif;color:#ece3cc;min-height:0;overflow:hidden}
.pt *{box-sizing:border-box}
.pt button{appearance:none;-webkit-appearance:none;font-family:inherit;margin:0;cursor:pointer}
.pt .pt-sc{flex:1 1 0px;height:0;min-height:0;overflow-y:auto;-webkit-overflow-scrolling:touch;display:flex;flex-direction:column;gap:10px;scrollbar-width:none}
.pt .pt-sc::-webkit-scrollbar{display:none}
.pt .pt-lbl{font:10px Arial,sans-serif;letter-spacing:1.8px;color:#8a8f80;text-transform:uppercase;padding:0 6px;flex:0 0 auto;margin-bottom:-4px}
.pt .pt-grp{border:1px solid rgba(176,144,74,.28);border-radius:16px;background:linear-gradient(180deg,rgba(255,255,255,.035),rgba(255,255,255,.015));overflow:hidden;flex:0 0 auto}
.pt .pt-grp.fit{flex:0 1 auto;min-height:0;overflow-y:auto;-webkit-overflow-scrolling:touch}
.pt .pt-r{display:flex;align-items:center;gap:12px;padding:10px 14px;border-top:1px solid rgba(255,255,255,.06);min-height:52px;width:100%;text-align:left;background:none;border-left:0;border-right:0;border-bottom:0;color:inherit;font:inherit;text-decoration:none}
.pt .pt-r:first-child{border-top:0}
.pt .pt-m{flex:1;min-width:0}
.pt .pt-n{font-size:15px;color:#f1e8d3;overflow-wrap:anywhere}
.pt .pt-s{font:11.5px Arial,sans-serif;color:#80866f;margin-top:2px}
.pt .pt-av{width:34px;height:34px;border-radius:50%;display:grid;place-items:center;font-size:14px;color:#e9dcb4;background:#1b2a21;border:1px solid rgba(176,144,74,.45);flex:0 0 auto}
.pt .pt-st{font:600 10.5px Arial,sans-serif;letter-spacing:1px;display:flex;align-items:center;gap:6px;flex:0 0 auto}
.pt .pt-st:before{content:"";width:7px;height:7px;border-radius:50%;background:currentColor}
.pt .g{color:#6fcf8a}.pt .o{color:#6c7268}.pt .r{color:#d9786b}.pt .y{color:#d9b95f}
.pt .pt-sum{display:flex;border:1px solid rgba(176,144,74,.28);border-radius:16px;background:rgba(255,255,255,.025);flex:0 0 auto}
.pt .pt-sum div{flex:1;text-align:center;padding:9px 0;border-left:1px solid rgba(255,255,255,.06)}
.pt .pt-sum div:first-child{border-left:0}
.pt .pt-sum b{display:block;font-weight:400;font-size:20px;color:#f1e8d3}
.pt .pt-sum small{font:9px Arial,sans-serif;letter-spacing:1.5px;color:#80866f;text-transform:uppercase}
.pt .pt-add{display:flex;gap:8px;flex:0 0 auto}
.pt .pt-fld{flex:1;min-width:0;width:100%;border:1px solid rgba(255,255,255,.12);border-radius:12px;background:rgba(0,0,0,.35);padding:11px 13px;font:16px Arial,sans-serif;color:#f1e8d3;outline:none}
.pt .pt-fld:focus{border-color:rgba(176,144,74,.6)}
.pt .pt-btn{padding:11px 20px;border-radius:12px;border:0;background:linear-gradient(180deg,#cfae5c,#a98a3e);color:#1a1405;font:700 12px Arial,sans-serif;letter-spacing:1.6px;text-transform:uppercase;text-align:center;flex:0 0 auto}
.pt .pt-btn.sm{padding:7px 13px;font-size:10.5px;border-radius:10px}
.pt .pt-btn.wide{width:100%}
.pt .pt-btn:disabled{opacity:.45}
.pt .pt-gh{padding:6px 12px;border-radius:10px;border:1px solid rgba(176,144,74,.5);background:none;color:#d9c07a;font:11.5px Arial,sans-serif;flex:0 0 auto}
.pt .pt-gh:disabled{opacity:.45}
.pt .pt-ic{width:34px;height:34px;border-radius:10px;display:grid;place-items:center;color:#c9a959;font-size:14px;background:rgba(176,144,74,.1);flex:0 0 auto}
.pt .pt-chev{color:#6b6a55;font-size:20px;flex:0 0 auto;line-height:1}
.pt .pt-sw{width:42px;height:24px;border-radius:99px;background:#26302a;position:relative;flex:0 0 auto;border:0;padding:0}
.pt .pt-sw:after{content:"";position:absolute;left:3px;top:3px;width:18px;height:18px;border-radius:50%;background:#7d8478;transition:left .15s}
.pt .pt-sw.on{background:#b0904a}
.pt .pt-sw.on:after{left:21px;background:#fff8e3}
.pt .pt-foot{flex:0 0 auto;padding-bottom:4px}
.pt .pt-cap{text-align:center;font:11px Arial,sans-serif;color:#6f7568;flex:0 0 auto;line-height:1.5}
.pt .pt-hero{text-align:center;padding:14px 12px;border:1px solid rgba(176,144,74,.28);border-radius:16px;background:radial-gradient(ellipse at 50% 0,rgba(176,144,74,.16),transparent 70%);flex:0 0 auto}
.pt .pt-hero b{display:block;font-weight:400;font-size:32px;color:#e9d49a;letter-spacing:1px}
.pt .pt-link{font:12px Arial,sans-serif;color:#b9b093;padding:11px 13px;border:1px dashed rgba(176,144,74,.45);border-radius:12px;word-break:break-all;flex:0 0 auto}
.pt .pt-chk{display:block;font:13px Arial,sans-serif;color:#cfc6ab;line-height:1.6}
.pt .pt-chk i{color:#c9a959;font-style:normal;margin-right:8px}
.pt .pt-tm{font:600 13px Arial,sans-serif;flex:0 0 auto}
.pt .pt-empty{padding:16px 14px;text-align:center;font:italic 13px Georgia,serif;color:#80866f}
.pt .pt-back{position:absolute;left:0;right:0;top:0;bottom:0;z-index:20;background:rgba(0,0,0,.62);display:flex;align-items:flex-end;border-radius:14px}
.pt .pt-sheet{width:100%;background:#101a14;border:1px solid rgba(176,144,74,.4);border-bottom:0;border-radius:20px 20px 0 0;padding:14px;display:flex;flex-direction:column;gap:10px}
.pt .pt-sh-t{font-size:15px;letter-spacing:3px;text-transform:uppercase;color:#e9dcb4;text-align:center}
.pt .pt-sh-p{font:12px Arial,sans-serif;color:#80866f;text-align:center;line-height:1.5}
.pt .pt-note{position:absolute;left:0;right:0;top:0;z-index:30;padding:9px 12px;border-radius:12px;text-align:center;font:13px Arial,sans-serif;color:#fff}
.pt .pt-note.ok{background:#2f5d3a;border:1px solid #3f7a55}
.pt .pt-note.no{background:#8f2a22;border:1px solid #b3261e}
`;

type Note = { ok: boolean; text: string } | null;

function useNote() {
  const [note, setNote] = useState<Note>(null);
  const flash = useCallback((ok: boolean, text: string) => {
    setNote({ ok, text });
    window.setTimeout(() => setNote(null), 3200);
  }, []);
  return { note, flash };
}

async function call(url: string, payload: unknown) {
  try {
    const r = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    const j: { message?: unknown; error?: unknown } = await r.json().catch(() => ({}));
    return { ok: r.ok, text: String(r.ok ? (j.message ?? "Saved.") : (j.error ?? "That did not work.")), message: j.message ? String(j.message) : "" };
  } catch {
    return { ok: false, text: "Could not reach the server.", message: "" };
  }
}

function Screen({ children, note, sheet }: { children: ReactNode; note: Note; sheet?: ReactNode }) {
  const { ref, h } = useAppFit();
  return (
    <div ref={ref} className="pt" style={{ height: h ?? undefined, opacity: h ? 1 : 0 }}>
      <style>{CSS}</style>
      {note && <div className={`pt-note ${note.ok ? "ok" : "no"}`}>{note.text}</div>}
      {children}
      {sheet}
    </div>
  );
}

function Sheet({ title, sub, onClose, children }: { title: string; sub?: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="pt-back" onClick={onClose}>
      <div className="pt-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="pt-sh-t">{title}</div>
        {sub && <div className="pt-sh-p">{sub}</div>}
        {children}
        <button type="button" className="pt-gh" style={{ padding: "10px 12px", fontSize: 13 }} onClick={onClose}>
          Cancel
        </button>
      </div>
    </div>
  );
}

function Switch({ on, onChange, label }: { on: boolean; onChange: () => void; label: string }) {
  return <button type="button" role="switch" aria-checked={on} aria-label={label} className={`pt-sw${on ? " on" : ""}`} onClick={onChange} />;
}

/* ---------------------------------- Friends ---------------------------------- */

type Friend = { username: string; dead: boolean; online: boolean };

export function FriendsApp() {
  const [friends, setFriends] = useState<Friend[]>([]);
  const [pending, setPending] = useState<{ username: string }[]>([]);
  const [sent, setSent] = useState<{ username: string }[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [pick, setPick] = useState("");
  const { note, flash } = useNote();

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/friends", { cache: "no-store" });
      if (!r.ok) return;
      const j = await r.json();
      setFriends(j.friends ?? []);
      setPending(j.pending ?? []);
      setSent(j.sent ?? []);
      setLoaded(true);
    } catch {
      /* keep what is on screen */
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function act(payload: Record<string, unknown>) {
    setBusy(true);
    const res = await call("/api/friends", payload);
    if (!res.ok) flash(false, res.text);
    else {
      setName("");
      if (res.message) flash(true, `${res.message} Pending until they accept.`);
    }
    await load();
    setBusy(false);
    return res.ok;
  }

  const online = friends.filter((f) => f.online && !f.dead).length;

  return (
    <Screen
      note={note}
      sheet={
        pick ? (
          <Sheet title={pick} onClose={() => setPick("")}>
            <a href={`/profile/${encodeURIComponent(pick)}`} className="pt-btn wide" style={{ textDecoration: "none", display: "block" }}>
              View profile
            </a>
            <button
              type="button"
              className="pt-gh"
              style={{ padding: "10px 12px", fontSize: 13, color: "#d9786b", borderColor: "rgba(217,120,107,.5)" }}
              disabled={busy}
              onClick={async () => {
                const who = pick;
                setPick("");
                await act({ action: "remove", usernames: [who] });
              }}
            >
              Remove friend
            </button>
          </Sheet>
        ) : null
      }
    >
      <div className="pt-sum">
        <div>
          <b>{friends.length}</b>
          <small>Friends</small>
        </div>
                <div>
          <b style={{ color: "#6fcf8a" }}>{online}</b>
          <small>Online</small>
        </div>
        <div>
          <b style={{ color: pending.length ? "#d9b95f" : undefined }}>{pending.length}</b>
          <small>Requests</small>
        </div>
      </div>

      <form
        className="pt-add"
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim() && !busy) act({ action: "add", username: name });
        }}
      >
        <input className="pt-fld" aria-label="Add friend" placeholder="Add a player by name" autoCapitalize="none" autoCorrect="off" value={name} onChange={(e) => setName(e.target.value)} />
        <button type="submit" className="pt-btn" disabled={busy || !name.trim()}>
          Add
        </button>
      </form>

      {pending.length > 0 && (
        <>
          <div className="pt-lbl">Requests</div>
          <div className="pt-grp fit" style={{ maxHeight: 150 }}>
            {pending.map((p) => (
              <div key={p.username} className="pt-r">
                <div className="pt-av">{p.username.slice(0, 1).toUpperCase()}</div>
                <div className="pt-m">
                  <div className="pt-n">{p.username}</div>
                  <div className="pt-s">Wants to be friends</div>
                </div>
                <button type="button" className="pt-btn sm" disabled={busy} onClick={() => act({ action: "accept", username: p.username })}>
                  Accept
                </button>
                <button type="button" className="pt-gh" disabled={busy} onClick={() => act({ action: "decline", username: p.username })}>
                  Decline
                </button>
              </div>
            ))}
          </div>
        </>
      )}

      <div className="pt-lbl">Friends</div>
      <div className="pt-grp fit">
        {loaded && friends.length === 0 && sent.length === 0 && <div className="pt-empty">You have no friends yet.</div>}
        {!loaded && <div className="pt-empty">Loading…</div>}
        {friends.map((f) => (
          <button key={f.username} type="button" className="pt-r" onClick={() => setPick(f.username)}>
            <div className="pt-av">{f.username.slice(0, 1).toUpperCase()}</div>
            <div className="pt-m">
              <div className="pt-n">{f.username}</div>
              <div className="pt-s">Tap for options</div>
            </div>
            <span className={`pt-st ${f.dead ? "r" : f.online ? "g" : "o"}`}>{f.dead ? "DEAD" : f.online ? "ONLINE" : "OFFLINE"}</span>
          </button>
        ))}
        {sent.map((f) => (
          <a key={`sent-${f.username}`} className="pt-r" href={`/profile/${encodeURIComponent(f.username)}`}>
            <div className="pt-av">{f.username.slice(0, 1).toUpperCase()}</div>
            <div className="pt-m">
              <div className="pt-n">{f.username}</div>
              <div className="pt-s">Waiting for them</div>
            </div>
            <span className="pt-st y">PENDING</span>
          </a>
        ))}
      </div>
    </Screen>
  );
}

/* ---------------------------------- Account ---------------------------------- */

type Info = { email: string; mailbox: number; verified?: boolean; wait?: number };

export function AccountApp() {
  const [info, setInfo] = useState<Info | null>(null);
  const [left, setLeft] = useState(0);
  const [busy, setBusy] = useState(false);
  const [sheet, setSheet] = useState<"" | "pw" | "mail">("");
  const [newEmail, setNewEmail] = useState("");
  const [pw, setPw] = useState({ current: "", next: "", confirm: "" });
  const [confirmClear, setConfirmClear] = useState(false);
  const { note, flash } = useNote();

  const loadInfo = useCallback(() => {
    fetch("/api/account/info", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (!j) return;
        setInfo(j);
        setLeft(Number(j.wait) || 0);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    loadInfo();
  }, [loadInfo]);

  // Counts the wait before another verification e-mail can be sent.
  useEffect(() => {
    if (left <= 0) return;
    const t = setTimeout(() => setLeft((n) => Math.max(0, n - 1)), 1000);
    return () => clearTimeout(t);
  }, [left]);

  async function post(url: string, payload: Record<string, unknown>) {
    setBusy(true);
    const res = await call(url, payload);
    flash(res.ok, res.text);
    setBusy(false);
    return res.ok;
  }

  const unverified = Boolean(info && !info.verified);
  const wait = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;

  return (
    <Screen
      note={note}
      sheet={
        sheet === "pw" ? (
          <Sheet title="Change password" onClose={() => setSheet("")}>
            <input className="pt-fld" type="password" placeholder="Current password" autoComplete="current-password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} />
            <input className="pt-fld" type="password" placeholder="New password" autoComplete="new-password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} />
            <input className="pt-fld" type="password" placeholder="Confirm new password" autoComplete="new-password" value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} />
            <button
              type="button"
              className="pt-btn wide"
              disabled={busy || !pw.current || !pw.next || !pw.confirm}
              onClick={async () => {
                if (await post("/api/account/password", pw)) {
                  setPw({ current: "", next: "", confirm: "" });
                  setSheet("");
                }
              }}
            >
              Change password
            </button>
          </Sheet>
        ) : sheet === "mail" ? (
          <Sheet title="Change e-mail" sub="Wrong address, or no e-mail? Check your junk folder, or change it here. You can ask for one e-mail every 5 minutes." onClose={() => setSheet("")}>
            <input className="pt-fld" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" placeholder="New e-mail address" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} />
            <button
              type="button"
              className="pt-btn wide"
              disabled={busy || !newEmail.trim()}
              onClick={async () => {
                if (await post("/api/account/email", { email: newEmail })) {
                  setNewEmail("");
                  setSheet("");
                }
                loadInfo();
              }}
            >
              Change e-mail
            </button>
          </Sheet>
        ) : null
      }
    >
      <div className="pt-lbl">E-mail</div>
      <div className="pt-grp">
        <div className="pt-r">
          <span className="pt-ic">✉</span>
          <div className="pt-m">
            <div className="pt-n" style={{ fontSize: 14.5 }}>{info ? info.email : "…"}</div>
            <div className="pt-s">Primary address</div>
          </div>
          {info && <span className={`pt-st ${info.verified ? "g" : "r"}`}>{info.verified ? "VERIFIED" : "NOT VERIFIED"}</span>}
        </div>
        {unverified && (
          <div className="pt-r">
            <div className="pt-m">
              <div className="pt-n" style={{ fontSize: 14.5 }}>Verify your e-mail</div>
              <div className="pt-s">One e-mail every 5 minutes</div>
            </div>
            <button
              type="button"
              className="pt-btn sm"
              disabled={busy || left > 0}
              onClick={async () => {
                await post("/api/auth/verify/send", {});
                loadInfo();
              }}
            >
              {left > 0 ? `Resend ${wait}` : "Resend"}
            </button>
          </div>
        )}
        <div className="pt-r">
          <span className="pt-ic">✉</span>
          <div className="pt-m">
            <div className="pt-n" style={{ fontSize: 14.5 }}>Mailbox</div>
            <div className="pt-s">{info ? (confirmClear ? `Clear all ${info.mailbox}?` : `${info.mailbox} message${info.mailbox === 1 ? "" : "s"}`) : "…"}</div>
                      </div>
          {confirmClear ? (
            <>
              <button
                type="button"
                className="pt-btn sm"
                disabled={busy}
                onClick={async () => {
                  setConfirmClear(false);
                  if (await post("/api/account/clear-mail", {})) setInfo(info ? { ...info, mailbox: 0 } : info);
                }}
              >
                Yes, clear
              </button>
              <button type="button" className="pt-gh" onClick={() => setConfirmClear(false)}>
                Keep
              </button>
            </>
          ) : (
            <button type="button" className="pt-gh" disabled={busy || !info || info.mailbox === 0} onClick={() => setConfirmClear(true)}>
              Clear
            </button>
          )}
        </div>
      </div>

      <div className="pt-lbl">Security</div>
      <div className="pt-grp">
        <button type="button" className="pt-r" onClick={() => setSheet("pw")}>
          <span className="pt-ic">🔑</span>
          <div className="pt-m">
            <div className="pt-n" style={{ fontSize: 14.5 }}>Change password</div>
            <div className="pt-s">Current and new password</div>
          </div>
          <span className="pt-chev">›</span>
        </button>
        {unverified && (
          <button type="button" className="pt-r" onClick={() => setSheet("mail")}>
            <span className="pt-ic">@</span>
            <div className="pt-m">
              <div className="pt-n" style={{ fontSize: 14.5 }}>Change e-mail</div>
              <div className="pt-s">Only until it is verified</div>
            </div>
            <span className="pt-chev">›</span>
          </button>
        )}
      </div>
    </Screen>
  );
}

/* ---------------------------------- Settings ---------------------------------- */

type Key = "allowProfileImages" | "friendsOnlyImages" | "showOcStatus" | "showProfileViews" | "showOrganization" | "bustNotices" | "auctionBanner";
type Vals = Record<Key, boolean>;

const PRIVACY: { key: Key; label: string; sub: string }[] = [
  { key: "allowProfileImages", label: "Pictures in profiles", sub: "See pictures in other players' profiles" },
  { key: "friendsOnlyImages", label: "Friends-only images", sub: "Only show images in messages from friends" },
  { key: "showOcStatus", label: "OC status", sub: "Show it on your profile" },
  { key: "showProfileViews", label: "Profile views", sub: "Show them on your profile" },
  { key: "showOrganization", label: "Crew", sub: "Show your crew on your profile" }
];
const NOTICES: { key: Key; label: string; sub: string }[] = [
  { key: "bustNotices", label: "Busting", sub: "In-game message when you are busted" },
  { key: "auctionBanner", label: "Auction House banner", sub: "When a new lot is put up" }
];

export function SettingsApp() {
  const [vals, setVals] = useState<Vals | null>(null);
  const [saved, setSaved] = useState("");
  const [busy, setBusy] = useState(false);
  const { note, flash } = useNote();

  useEffect(() => {
    fetch("/api/profile", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (!j) return;
        const v: Vals = {
          allowProfileImages: Boolean(j.allowProfileImages),
          friendsOnlyImages: Boolean(j.friendsOnlyImages),
          showOcStatus: Boolean(j.showOcStatus),
          showProfileViews: Boolean(j.showProfileViews),
          showOrganization: Boolean(j.showOrganization),
          bustNotices: Boolean(j.bustNotices),
          auctionBanner: Boolean(j.auctionBanner)
        };
        setVals(v);
        setSaved(JSON.stringify(v));
      })
      .catch(() => {});
  }, []);

  const dirty = vals ? JSON.stringify(vals) !== saved : false;

  async function saveAll() {
    if (!vals) return;
    setBusy(true);
    const a = await call("/api/profile", {
      action: "options",
      allowProfileImages: vals.allowProfileImages,
      friendsOnlyImages: vals.friendsOnlyImages,
      showOcStatus: vals.showOcStatus,
      showProfileViews: vals.showProfileViews,
      showOrganization: vals.showOrganization
    });
    const b = a.ok ? await call("/api/profile", { action: "options", bustNotices: vals.bustNotices, auctionBanner: vals.auctionBanner }) : a;
    if (a.ok && b.ok) {
      setSaved(JSON.stringify(vals));
      flash(true, "Saved.");
    } else flash(false, (a.ok ? b : a).text);
    setBusy(false);
  }

  const rows = (list: { key: Key; label: string; sub: string }[]) =>
    list.map((o) => (
      <div key={o.key} className="pt-r">
        <div className="pt-m">
          <div className="pt-n" style={{ fontSize: 14.5 }}>{o.label}</div>
          <div className="pt-s">{o.sub}</div>
        </div>
        <Switch label={o.label} on={Boolean(vals && vals[o.key])} onChange={() => vals && setVals({ ...vals, [o.key]: !vals[o.key] })} />
      </div>
    ));

  return (
    <Screen note={note}>
      {!vals ? (
        <div className="pt-empty">Loading…</div>
      ) : (
        <>
          <div className="pt-sc">
            <div className="pt-lbl">Privacy</div>
            <div className="pt-grp">{rows(PRIVACY)}</div>
            <div className="pt-lbl">Notifications</div>
            <div className="pt-grp">{rows(NOTICES)}</div>
          </div>
          <div className="pt-foot">
            <button type="button" className="pt-btn wide" disabled={busy || !dirty} onClick={saveAll}>
              {busy ? "Saving…" : "Save changes"}
            </button>
          </div>
        </>
      )}
    </Screen>
  );
}

/* ---------------------------------- Referrals ---------------------------------- */

type RefFriend = {
  username: string;
  status: string;
  rank: string;
  verified: boolean;
  days: number;
  rankOk: boolean;
  ocs: number;
  ready: boolean;
};
type RefData = {
  link: string;
  friends: RefFriend[];
  paidThisMonth: number;
  claimsOpen: boolean;
  waiting: number;
  claimable: { id: string; friend: string; at: string }[];
  rules: { gold: number; days: number; rank: string; ocs: number; cap: number };
};

export function ReferralsApp() {
  const [d, setD] = useState<RefData | null>(null);
  const [copied, setCopied] = useState(false);
  const { note, flash } = useNote();

  useEffect(() => {
    fetch("/api/referral")
      .then((r) => r.json())
      .then((j) => {
        if (j && j.link) setD(j);
      })
      .catch(() => {});
  }, []);

  if (!d) {
    return (
      <Screen note={note}>
        <div className="pt-empty">Loading…</div>
      </Screen>
    );
  }

  const r = d.rules;
  const tick = (v: boolean) => (v ? "✓" : "✗");
  const label = (f: RefFriend): [string, string] =>
    f.status === "paid" ? ["CLAIMED", "g"] : f.status === "earned" ? ["EARNED", "g"] : f.status === "pending" ? (f.ready ? ["READY", "g"] : ["IN PROGRESS", "y"]) : f.status === "rejected" ? ["NOT APPROVED", "r"] : ["NOT ELIGIBLE", "r"];

  async function copy() {
    try {
            await navigator.clipboard.writeText(d!.link);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      flash(false, "Could not copy. Press and hold the link to copy it.");
    }
  }

  return (
    <Screen note={note}>
      <div className="pt-hero">
        <b>{r.gold} gold</b>
        <div className="pt-s" style={{ fontSize: 12 }}>for every friend who joins with your link and sticks around</div>
      </div>
      <div className="pt-link" style={{ userSelect: "all", WebkitUserSelect: "all" }}>{d.link}</div>
      <button type="button" className="pt-btn wide" onClick={copy} style={{ flex: "0 0 auto" }}>
        {copied ? "Copied" : "Copy link"}
      </button>

      <div className="pt-lbl">Your friend needs to</div>
      <div className="pt-grp">
        <div className="pt-r" style={{ minHeight: 0 }}>
          <span className="pt-chk">
            <i>•</i>Verify their e-mail
            <br />
            <i>•</i>Play on {r.days} different days
            <br />
            <i>•</i>Reach the rank of {r.rank}
            <br />
            <i>•</i>Complete {r.ocs} organised crime
          </span>
        </div>
      </div>

      {d.waiting > 0 && (
        <div className="pt-grp">
          <div className="pt-r" style={{ minHeight: 0 }}>
            <div className="pt-s" style={{ margin: 0, color: "#e9d49a", fontSize: 12.5 }}>
              <b>{d.waiting} gold</b> ready to claim. Claim it from Reclaim in the Gold Market when claims open after a reset.
            </div>
          </div>
        </div>
      )}

      <div className="pt-lbl">Your friends</div>
      <div className="pt-grp fit">
        {d.friends.length === 0 && <div className="pt-empty">No one has joined with your link yet.</div>}
        {d.friends.map((f) => {
          const [text, cls] = label(f);
          const show = f.status === "pending" || f.status === "earned" || f.status === "paid";
          return (
            <div key={f.username} className="pt-r">
              <div className="pt-av">{f.username.slice(0, 1).toUpperCase()}</div>
              <div className="pt-m">
                <div className="pt-n" style={{ fontSize: 14.5 }}>{f.username}</div>
                {show && (
                  <div className="pt-s">
                    E-mail {tick(f.verified)} · Days {Math.min(f.days, r.days)}/{r.days} · {f.rank} {tick(f.rankOk)} · OC {tick(f.ocs >= r.ocs)}
                  </div>
                )}
              </div>
              <span className={`pt-st ${cls}`}>{text}</span>
            </div>
          );
        })}
      </div>
      <div className="pt-cap">
        Up to {r.cap} rewards a month ({d.paidThisMonth} paid this month)
      </div>
    </Screen>
  );
}

/* ---------------------------------- Timers ---------------------------------- */

export function TimersApp() {
  const [rows, setRows] = useState<TimerRow[] | null>(null);
  const [show, setShow] = useState<string[]>([]);
  const [loadedAt, setLoadedAt] = useState(0);
  const [, setTick] = useState(0);
  const { note, flash } = useNote();

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/timers", { cache: "no-store" });
      if (!r.ok) return;
      const j = await r.json();
      setRows(Array.isArray(j.timers) ? j.timers : []);
      setShow(Array.isArray(j.show) ? j.show : []);
      setLoadedAt(Date.now());
    } catch {
      /* keep what is on screen */
    }
  }, []);

  useEffect(() => {
    load();
    const a = window.setInterval(() => setTick((n) => n + 1), 1000);
    const b = window.setInterval(load, 30000);
    return () => {
      window.clearInterval(a);
      window.clearInterval(b);
    };
  }, [load]);

  async function save(next: string[]) {
    const before = show;
    setShow(next);
    try {
      const r = await fetch("/api/timers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ show: next })
      });
      if (!r.ok) {
        const j = await r.json().catch(() => ({}));
        setShow(before);
        flash(false, String(j.error ?? "That did not save."));
        return;
      }
      window.dispatchEvent(new Event("rr:timers"));
    } catch {
      setShow(before);
      flash(false, "Could not reach the server.");
    }
  }

  if (!rows) {
    return (
      <Screen note={note}>
        <div className="pt-empty">Loading…</div>
      </Screen>
    );
  }

  const spent = Math.floor((Date.now() - loadedAt) / 1000);
  const toggle = (key: string) => save(show.includes(key) ? show.filter((k) => k !== key) : [...show, key]);

  return (
    <Screen note={note}>
      <div className="pt-add" style={{ alignItems: "center" }}>
        <div className="pt-s" style={{ flex: 1, margin: 0 }}>Switch on the timers you want on your menu</div>
        <button type="button" className="pt-gh" onClick={() => save(rows.map((t) => t.key))}>
          All
        </button>
        <button type="button" className="pt-gh" onClick={() => save([])}>
          None
        </button>
      </div>
      <div className="pt-sc">
        {TIMER_GROUPS.map((g) => {
          const list = rows.filter((t) => t.group === g);
          if (list.length === 0) return null;
          return (
            <div key={g} style={{ display: "contents" }}>
              <div className="pt-lbl">{g}</div>
              <div className="pt-grp">
                {list.map((t) => {
                  const s = t.seconds - spent;
                  return (
                    <div key={t.key} className="pt-r" style={{ minHeight: 46, padding: "8px 14px" }}>
                      <div className="pt-m">
                        <div className="pt-n" style={{ fontSize: 14 }}>{t.name}</div>
                      </div>
                      <span className="pt-tm" style={{ color: s > 0 ? "#d9b95f" : "#6fcf8a" }}>{s > 0 ? timerClock(s) : t.ready}</span>
                      <Switch label={t.name} on={show.includes(t.key)} onChange={() => toggle(t.key)} />
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </Screen>
  );
}
