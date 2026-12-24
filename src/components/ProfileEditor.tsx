"use client";

import { useEffect, useRef, useState, type CSSProperties, type TouchEvent } from "react";
import { FriendsTab, TimersTab } from "@/components/ProfileTabs";
import ReferralTab from "@/components/ReferralTab";
import ImagePicker from "@/components/ImagePicker";
import AchievementBadge from "@/components/AchievementBadge";
import AchTip from "@/components/AchTip";
import ProfileEditApp, { type EditSaved } from "@/components/ProfileEditApp";
import { FriendsApp, AccountApp, SettingsApp, ReferralsApp, TimersApp } from "@/components/ProfileTabsApp";
import { useIsApp } from "@/lib/useIsApp";
import type { Tier } from "@/lib/achievements";

type Data = {
  username: string;
  profileQuote: string | null;
  profilePictureUrl: string | null;
  profileStatus: string | null;
  allowProfileImages: boolean;
  friendsOnlyImages: boolean;
  showOcStatus: boolean;
  showProfileViews: boolean;
  showOrganization: boolean;
  bustNotices: boolean;
  auctionBanner: boolean;
  achievements: { key: string; name: string; desc: string; file: string; tier: Tier; earned: boolean }[];
  achievementPicks: string[];
};

const OPTIONS: { key: keyof Data; label: string }[] = [
  { key: "allowProfileImages", label: "See pictures in other players' profiles?" },
  { key: "friendsOnlyImages", label: "Only show images in messages from friends?" },
  { key: "showOcStatus", label: "Display OC status on profile?" },
  { key: "showProfileViews", label: "Display profile views on profile?" },
  { key: "showOrganization", label: "Display crew on profile?" }
];

const TABS = ["Profile", "Friends", "Account", "Notifications", "Referrals", "Timers"] as const;
type Tab = (typeof TABS)[number];

const bar: CSSProperties = {
  padding: "4px 8px",
  textAlign: "center",
  fontFamily: "Arial, Helvetica, sans-serif",
  fontSize: 15,
  fontWeight: 400,
  color: "#ffffff",
  background: "linear-gradient(180deg, #8a7038, #4d3d1c)",
  borderTop: "1px solid #b0904a",
  borderBottom: "1px solid #b0904a",
  textShadow: "0 1px 2px #000"
};
const cell: CSSProperties = { background: "#1f2a25", border: "1px solid #6b5d3a", padding: 6 };
const field: CSSProperties = {
  width: "100%",
  boxSizing: "border-box",
  padding: "5px 8px",
  border: "1px solid #a08340",
  borderRadius: 0,
  background: "#0e1411",
  color: "#f7efdb",
  fontSize: 16
};
const blue: CSSProperties = {
  padding: "4px 14px",
  fontSize: 13,
  cursor: "pointer"
};

const DURATIONS = [
  { label: "Until removed", minutes: 0 },
  { label: "1 hour", minutes: 60 },
  { label: "1 day", minutes: 1440 },
  { label: "1 week", minutes: 10080 }
];

export default function ProfileEditor() {
  const [d, setD] = useState<Data | null>(null);
  const [quote, setQuote] = useState("");
  const [pic, setPic] = useState("");
  const [status, setStatus] = useState("");
  const [mins, setMins] = useState(0);
  const [picks, setPicks] = useState<string[]>([]);
  const [saved, setSaved] = useState<EditSaved>({ quote: "", pic: "", status: "", mins: 0, picks: "" });
  const isApp = useIsApp();
  const [msg, setMsg] = useState("");
  const [good, setGood] = useState(false);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<Tab>("Profile");
  const [info, setInfo] = useState<{ email: string; mailbox: number; verified?: boolean; wait?: number } | null>(null);
  const [newEmail, setNewEmail] = useState("");
  const [left, setLeft] = useState(0);
  const [pw, setPw] = useState({ current: "", next: "", confirm: "" });
  const [confirmClear, setConfirmClear] = useState(false);
  const pane = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; t: number; lock: "" | "h" | "v"; w: number } | null>(null);
  const anim = useRef(false);

  // App only: the open tab follows your finger as you swipe, then slides away and the next one slides in.
  function swipeStart(e: TouchEvent) {
    const t = e.touches[0];
    const skip = (e.target as HTMLElement).closest("[data-noswipe],input,textarea,select,.pt-back,.pe-back");
    drag.current = skip || !t || anim.current ? null : { x: t.clientX, y: t.clientY, t: Date.now(), lock: "", w: pane.current?.offsetWidth || 360 };
  }
  function swipeMove(e: TouchEvent) {
    const s = drag.current;
    const el = pane.current;
    const t = e.touches[0];
    if (!s || !el || !t) return;
    const dx = t.clientX - s.x;
    const dy = t.clientY - s.y;
    if (!s.lock) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      s.lock = Math.abs(dx) > Math.abs(dy) * 1.2 ? "h" : "v";
    }
    if (s.lock !== "h") return;
    const i = TABS.indexOf(tab);
    const edge = (dx > 0 && i === 0) || (dx < 0 && i === TABS.length - 1);
    const x = edge ? dx * 0.25 : dx;
    el.style.transition = "none";
    el.style.transform = `translateX(${x}px)`;
    el.style.opacity = String(1 - Math.min(Math.abs(x) / s.w, 1) * 0.5);
  }
  function swipeEnd(e: TouchEvent) {
    const s = drag.current;
    const el = pane.current;
    drag.current = null;
    if (!s || !el || s.lock !== "h") return;
    const t = e.changedTouches[0];
    const dx = (t ? t.clientX : s.x) - s.x;
    const speed = Math.abs(dx) / Math.max(Date.now() - s.t, 1);
    const dir = dx < 0 ? 1 : -1;
    const next = TABS[TABS.indexOf(tab) + dir];
    const clear = () => {
      el.style.transition = "";
      el.style.transform = "";
      el.style.opacity = "";
    };
    if (!next || !(Math.abs(dx) > s.w * 0.28 || (speed > 0.5 && Math.abs(dx) > 30))) {
      el.style.transition = "transform .2s ease-out, opacity .2s";
      el.style.transform = "translateX(0)";
      el.style.opacity = "1";
      window.setTimeout(clear, 220);
      return;
    }
    anim.current = true;
    el.style.transition = "transform .16s ease-in, opacity .16s";
    el.style.transform = `translateX(${-dir * s.w}px)`;
    el.style.opacity = "0";
    window.setTimeout(() => {
      setTab(next);
      setMsg("");
      el.style.transition = "none";
      el.style.transform = `translateX(${dir * s.w * 0.35}px)`;
      el.style.opacity = "0";
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          el.style.transition = "transform .2s ease-out, opacity .2s";
          el.style.transform = "translateX(0)";
          el.style.opacity = "1";
          window.setTimeout(() => {
            clear();
            anim.current = false;
          }, 220);
        })
      );
    }, 160);
  }
  useEffect(() => {
    if (!isApp) return;
    document.querySelector('[data-tab-on="1"]')?.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" });
  }, [tab, isApp]);

  useEffect(() => {
    fetch("/api/profile", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j: Data | null) => {
        if (!j) return;
        setD(j);
        setQuote(j.profileQuote ?? "");
        setPic(j.profilePictureUrl ?? "");
        setStatus(j.profileStatus ?? "");
        setPicks(j.achievementPicks ?? []);
        setSaved({ quote: j.profileQuote ?? "", pic: j.profilePictureUrl ?? "", status: j.profileStatus ?? "", mins: 0, picks: (j.achievementPicks ?? []).join(",") });
      })
      .catch(() => {});
  }, []);

  function loadInfo() {
    fetch("/api/account/info", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (!j) return;
        setInfo(j);
        setLeft(Number(j.wait) || 0);
      })
      .catch(() => {});
  }

  useEffect(() => {
        if (tab !== "Account") return;
    loadInfo();
  }, [tab]);

  // Counts the wait before another verification e-mail can be sent.
  useEffect(() => {
    if (left <= 0) return;
    const t = setTimeout(() => setLeft((n) => Math.max(0, n - 1)), 1000);
    return () => clearTimeout(t);
  }, [left]);

  async function post(url: string, payload: Record<string, unknown>) {
    setBusy(true);
    setMsg("");
    try {
      const r = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const j = await r.json().catch(() => ({}));
      setGood(r.ok);
      setMsg(String(r.ok ? j.message ?? "Saved." : j.error ?? "That did not work."));
      window.scrollTo({ top: 0, behavior: "smooth" });
      return r.ok;
    } catch {
      setGood(false);
      setMsg("Could not reach the server.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function save(payload: Record<string, unknown>) {
    setBusy(true);
    setMsg("");
    try {
      const r = await fetch("/api/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const j = await r.json().catch(() => ({}));
      setGood(r.ok);
      setMsg(String(r.ok ? j.message ?? "Saved." : j.error ?? "That did not work."));
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch {
      setGood(false);
      setMsg("Could not reach the server.");
    } finally {
      setBusy(false);
    }
  }

  if (!d) {
    return (
      <div style={{ padding: 8, color: "#b7ad93" }}>Loading…</div>
    );
  }

  const flip = (key: keyof Data) => setD({ ...d, [key]: !d[key] } as Data);

  return (
    <div style={{ fontSize: 13 }}>
      <div style={{ maxWidth: 560, margin: "0 auto", display: "grid", gap: 10 }}>
        {msg && (
          <div style={{ ...cell, textAlign: "center", color: good ? "#7fe08f" : "#f09a8c" }}>{msg}</div>
        )}

        <div data-noswipe="1" style={isApp ? { display: "flex", gap: 0, overflowX: "auto", WebkitOverflowScrolling: "touch", scrollbarWidth: "none", borderBottom: "1px solid #1f2a22" } : { display: "flex", flexWrap: "wrap", gap: 4, marginBottom: 6 }}>
          {TABS.map((t) => (
            <button
              key={t}
              data-tab-on={tab === t ? "1" : undefined}
              onClick={() => {
                setTab(t);
                setMsg("");
              }}
              style={
                isApp
                  ? {
                      flex: "1 1 auto",
                      textAlign: "center",
                      padding: "8px 4px 9px",
                      fontSize: 12.5,
                      fontFamily: "Arial, Helvetica, sans-serif",
                      cursor: "pointer",
                      whiteSpace: "nowrap",
                      color: tab === t ? "#e9d49a" : "#7d8478",
                      background: "none",
                      border: 0,
                      borderBottom: tab === t ? "2px solid #c9a959" : "2px solid transparent",
                      marginBottom: -1,
                      borderRadius: 0
                    }
                  : {
                      padding: "4px 10px",
                      fontSize: 12,
                      cursor: "pointer",
                      color: "#f7efdb",
                      background: tab === t ? "#4d3d1c" : "#2a3630",
                      border: tab === t ? "1px solid #b0904a" : "1px solid #6b5d3a",
                      borderRadius: 0
                    }
              }
            >
              {isApp && t === "Notifications" ? "Settings" : t}
            </button>
          ))}
        </div>

        <div
          ref={pane}
          style={{ display: "grid", gap: 10, touchAction: isApp ? "pan-y" : undefined }}
          onTouchStart={isApp ? swipeStart : undefined}
          onTouchMove={isApp ? swipeMove : undefined}
          onTouchEnd={isApp ? swipeEnd : undefined}
          onTouchCancel={isApp ? swipeEnd : undefined}
        >
                  {tab === "Friends" && isApp && <FriendsApp />}
        {tab === "Timers" && isApp && <TimersApp />}
        {tab === "Referrals" && isApp && <ReferralsApp />}
        {tab === "Notifications" && isApp && <SettingsApp />}
        {tab === "Account" && isApp && <AccountApp />}

        {tab === "Friends" && !isApp && <FriendsTab />}
        {tab === "Timers" && !isApp && <TimersTab />}
        {tab === "Referrals" && !isApp && <ReferralTab />}

        {tab === "Notifications" && !isApp && (
          <section>
            <div style={bar}>In-game Notifications</div>
            <div style={{ ...cell, textAlign: "center", color: "#d4cab2" }}>
              Select which notifications you want sent to your in-game messages.
            </div>
            <label style={{ ...cell, borderTop: 0, display: "flex", gap: 10, alignItems: "center", cursor: "pointer" }}>
              <input type="checkbox" style={{ width: 18, height: 18 }} checked={d.bustNotices} onChange={() => flip("bustNotices")} />
              <span>Busting (in-game message)</span>
            </label>
            <label style={{ ...cell, borderTop: 0, display: "flex", gap: 10, alignItems: "center", cursor: "pointer" }}>
              <input type="checkbox" style={{ width: 18, height: 18 }} checked={d.auctionBanner} onChange={() => flip("auctionBanner")} />
              <span>Auction House banner when a new lot is put up</span>
            </label>
            <div style={{ ...cell, borderTop: 0, textAlign: "center" }}>
              <button
                className="button"
                style={{ ...blue, opacity: busy ? 0.6 : 1 }}
                disabled={busy}
                onClick={() => save({ action: "options", bustNotices: d.bustNotices, auctionBanner: d.auctionBanner })}
              >
                Update!
              </button>
            </div>
          </section>
        )}

        {tab === "Profile" && isApp && (
          <ProfileEditApp
            username={d.username}
            achievements={d.achievements}
            quote={quote}
            setQuote={setQuote}
            pic={pic}
            setPic={setPic}
            status={status}
            setStatus={setStatus}
            mins={mins}
            setMins={setMins}
            picks={picks}
            setPicks={setPicks}
            saved={saved}
            setSaved={setSaved}
          />
        )}

        {tab === "Profile" && !isApp && (
          <>
        <section>
          <div style={bar}>Profile Status Bar</div>
          <div style={{ ...cell, display: "grid", gap: 6 }}>
            <input
              style={field}
              maxLength={140}
              placeholder="Message (leave empty to clear)"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            />
            <select style={field} value={mins} onChange={(e) => setMins(Number(e.target.value))}>
              {DURATIONS.map((x) => (
                <option key={x.minutes} value={x.minutes}>
                  {x.label}
                </option>
              ))}
            </select>
            <div style={{ textAlign: "right" }}>
              <button className="button" style={{ ...blue, opacity: busy ? 0.6 : 1 }} disabled={busy} onClick={() => save({ action: "status", message: status, minutes: mins })}>
                Post!
              </button>
            </div>
          </div>
        </section>

        <section>
          <a
            href={`/profile/${encodeURIComponent(d.username)}`}
            style={{ ...bar, display: "block", textDecoration: "none", cursor: "pointer" }}
          >
            Profile (View) ›
          </a>
          <div style={{ ...cell, background: "#17201c", textAlign: "center", color: "#d4cab2" }}>Quote</div>
          <div style={{ ...cell, display: "grid", gap: 6 }}>
            <textarea
              style={{ ...field, minHeight: 90, resize: "vertical" }}
              maxLength={2000}
              value={quote}
              onChange={(e) => setQuote(e.target.value)}
            />
            <ImagePicker onInsert={(t) => setQuote((cur) => `${cur}${cur && !cur.endsWith("\n") ? "\n" : ""}${t}\n`)} />
            <div style={{ fontSize: 12, color: "#c9bfa6" }}>
              You can use [b]bold[/b], [i]italic[/i], [u]underline[/u] and [center]centred[/center]. Add pictures with Images, or paste one into the box. They show full size under your details.
            </div>
            <div style={{ textAlign: "right" }}>
              <button className="button" style={{ ...blue, opacity: busy ? 0.6 : 1 }} disabled={busy} onClick={() => save({ action: "quote", quote })}>
                Update!
              </button>
            </div>
          </div>
        </section>
                    <section>
          <div style={bar}>Profile Picture</div>
          <div style={{ ...cell, display: "grid", gap: 6 }}>
            {pic && /^https:\/\//i.test(pic) && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={pic} alt="Preview" style={{ width: 150, height: 150, objectFit: "cover", margin: "0 auto", display: "block", border: "1px solid #6b5d3a" }} />
            )}
            <input
              style={field}
              inputMode="url"
              placeholder="https://… address of your picture"
              value={pic}
              onChange={(e) => setPic(e.target.value)}
            />
            <ImagePicker
              paste={false}
              onInsert={(tag) => {
                // The picker hands back an [img] tag; the profile only needs the address inside it.
                const m = tag.match(/https?:\/\/[^\[\s]+\/api\/img\/[A-Za-z0-9_-]+/);
                if (!m) return;
                setPic(m[0]);
                void save({ action: "picture", url: m[0] });
              }}
            />
            <div style={{ fontSize: 12, color: "#c9bfa6" }}>
              Upload a picture with Images (it is set as your picture at once), or paste the web address of one hosted elsewhere. Leave empty to remove it.
            </div>
            <div style={{ textAlign: "right" }}>
              <button className="button" style={{ ...blue, opacity: busy ? 0.6 : 1 }} disabled={busy} onClick={() => save({ action: "picture", url: pic })}>
                Update!
              </button>
            </div>
          </div>
        </section>

        <section>
          <div style={bar}>Top 5 Achievements</div>
          <div style={{ ...cell, display: "grid", gap: 8 }}>
            <div style={{ fontSize: 12, color: "#c9bfa6" }}>
              Tap up to 5 you have earned to show them on your profile card ({picks.length} of 5 picked). Hover or tap one to see what it is for. Dim ones are still to earn. Tap Update! to save.
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, justifyContent: "center" }}>
              {d.achievements.map((a) => {
                const on = picks.includes(a.key);
                return (
                  <AchTip key={a.key} name={a.name} desc={a.desc} file={a.file} tier={a.tier} earned={a.earned}>
                    <button
                      type="button"
                      onClick={() => {
                        if (!a.earned) return;
                        setPicks((cur) => (cur.includes(a.key) ? cur.filter((k) => k !== a.key) : cur.length >= 5 ? cur : [...cur, a.key]));
                      }}
                      style={{
                        width: 64,
                        padding: "4px 0",
                        display: "grid",
                        justifyItems: "center",
                        gap: 3,
                        background: on ? "#2c4034" : "transparent",
                        border: on ? "1px solid #e4c482" : "1px solid transparent",
                        borderRadius: 10,
                        color: "#d4cab2",
                        fontSize: 10,
                        cursor: "pointer"
                      }}
                    >
                      <AchievementBadge file={a.file} tier={a.tier} size={44} dim={!a.earned} />
                      {a.name}
                    </button>
                  </AchTip>
                );
              })}
            </div>
            <div style={{ textAlign: "right" }}>
              <button className="button" style={{ ...blue, opacity: busy ? 0.6 : 1 }} disabled={busy} onClick={() => save({ action: "achievements", picks })}>
                Update!
              </button>
            </div>
          </div>
        </section>
          </>
        )}
        {tab === "Account" && !isApp && (
          <>
            <section>
              <div style={bar}>Account</div>
              <div style={{ ...cell, textAlign: "center", color: "#d4cab2" }}>E-mail</div>
              <div style={{ ...cell, borderTop: 0 }}>
                {info ? info.email : "…"}
                <div style={{ fontWeight: 700 }}>Primary</div>
              </div>
              <div style={{ ...cell, borderTop: 0, display: "flex", gap: 8, alignItems: "center" }}>
                <span style={{ width: "34%", flexShrink: 0 }}>Verified:</span>
                <span style={{ flex: 1, fontWeight: 700, color: info?.verified ? "#7fe08f" : "#f09a8c" }}>
                  {info ? (info.verified ? "Yes ✓" : "Not yet") : "…"}
                </span>
                {info && !info.verified && (
                  <button
                    className="button"
                    style={{ ...blue, opacity: busy || left > 0 ? 0.6 : 1 }}
                    disabled={busy || left > 0}
                    onClick={async () => {
                      await post("/api/auth/verify/send", {});
                      loadInfo();
                    }}
                  >
                    {left > 0 ? `Resend ${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}` : "Resend"}
                  </button>
                )}
              </div>
              {info && !info.verified && (
                            <div style={{ ...cell, borderTop: 0, display: "grid", gap: 6 }}>
                  <div style={{ fontSize: 12, color: "#c9bfa6" }}>
                    Wrong address, or no e-mail? Check your junk folder, or change it here. You can ask for one e-mail every 5 minutes.
                  </div>
                  <div style={{ display: "flex", gap: 8 }}>
                    <input
                      type="email"
                      inputMode="email"
                      autoComplete="email"
                      placeholder="New e-mail address"
                      style={{ ...field, flex: 1, height: 32, padding: "0 8px" }}
                      value={newEmail}
                      onChange={(e) => setNewEmail(e.target.value)}
                    />
                    <button
                      className="button"
                      style={{ ...blue, opacity: busy || !newEmail.trim() ? 0.6 : 1 }}
                      disabled={busy || !newEmail.trim()}
                      onClick={async () => {
                        if (await post("/api/account/email", { email: newEmail })) setNewEmail("");
                        loadInfo();
                      }}
                    >
                      Change
                    </button>
                  </div>
                </div>
              )}
              <div style={{ ...cell, borderTop: 0, display: "flex", gap: 8, alignItems: "center" }}>
                <span style={{ width: "34%", flexShrink: 0 }}>Mailbox:</span>
                <span style={{ flex: 1 }}>{info ? `${info.mailbox} message${info.mailbox === 1 ? "" : "s"}` : "…"}</span>
                {confirmClear ? (
                  <>
                    <button
                      className="button"
                      style={blue}
                      disabled={busy}
                      onClick={async () => {
                        setConfirmClear(false);
                        if (await post("/api/account/clear-mail", {})) setInfo(info ? { ...info, mailbox: 0 } : info);
                      }}
                    >
                      Yes, clear
                    </button>
                    <button className="button" style={blue} onClick={() => setConfirmClear(false)}>
                      Keep
                    </button>
                  </>
                ) : (
                  <button className="button" style={blue} disabled={busy || !info || info.mailbox === 0} onClick={() => setConfirmClear(true)}>
                    Clear mailbox!
                  </button>
                )}
              </div>
            </section>

            <section>
              <div style={bar}>Change your password</div>
              {(
                [
                  ["Current password:", "current"],
                  ["New password:", "next"],
                  ["Confirm new password:", "confirm"]
                ] as const
              ).map(([label, key]) => (
                <div key={key} style={{ ...cell, borderTop: 0, display: "flex", gap: 8, alignItems: "center" }}>
                  <span style={{ width: "38%", flexShrink: 0 }}>{label}</span>
                  <input
                    type="password"
                    autoComplete={key === "current" ? "current-password" : "new-password"}
                    style={{ ...field, flex: 1, height: 32, padding: "0 8px" }}
                    value={pw[key]}
                    onChange={(e) => setPw({ ...pw, [key]: e.target.value })}
                  />
                </div>
              ))}
              <div style={{ ...cell, borderTop: 0, textAlign: "center" }}>
                <button
                  className="button"
                  style={{ ...blue, opacity: busy ? 0.6 : 1 }}
                  disabled={busy}
                  onClick={async () => {
                    if (await post("/api/account/password", pw)) setPw({ current: "", next: "", confirm: "" });
                  }}
                >
                  Change!
                </button>
              </div>
            </section>

          <section>
            <div style={bar}>Options</div>
            {OPTIONS.map((o) => (
              <label key={o.key} style={{ ...cell, display: "flex", gap: 10, alignItems: "center", cursor: "pointer" }}>
                <input
                  type="checkbox"
                  style={{ width: 18, height: 18 }}
                  checked={Boolean(d[o.key])}
                  onChange={() => flip(o.key)}
                />
                <span>{o.label}</span>
              </label>
            ))}
            <div style={{ ...cell, textAlign: "center" }}>
              <button
                className="button" style={{ ...blue, opacity: busy ? 0.6 : 1 }}
                disabled={busy}
                onClick={() =>
                  save({
                    action: "options",
                    allowProfileImages: d.allowProfileImages,
                    friendsOnlyImages: d.friendsOnlyImages,
                    showOcStatus: d.showOcStatus,
                    showProfileViews: d.showProfileViews,
                    showOrganization: d.showOrganization
                  })
                }
              >
                Change!
              </button>
            </div>
          </section>
          </>
        )}
        </div>
      </div>

    </div>
  );
}
