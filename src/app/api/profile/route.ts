import { NextResponse } from "next/server";
import { BANNED_MESSAGE, hasBannedWord } from "@/lib/filter";
import { dropCasinosOf } from "@/lib/death";
import { cancelLedOc } from "@/lib/oc";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";

const DAY_MS = 24 * 60 * 60 * 1000;

const OPTION_KEYS = [
  "allowProfileImages",
  "friendsOnlyImages",
  "showOcStatus",
  "showProfileViews",
  "showOrganization",
  "bustNotices",
  "auctionBanner"
] as const;

export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  const p = await prisma.player.findUnique({
    where: { userId },
    select: {
      username: true,
      profileQuote: true,
      profilePictureUrl: true,
      profileStatus: true,
      statusExpiresAt: true,
      allowProfileImages: true,
      friendsOnlyImages: true,
      showOcStatus: true,
      showProfileViews: true,
      showOrganization: true,
      bustNotices: true,
      auctionBanner: true
    }
  });
  if (!p) return NextResponse.json({ error: "Player not found." }, { status: 404 });

  const account = await prisma.user.findUnique({ where: { id: userId }, select: { createdAt: true } });
  const left = account ? DAY_MS - (Date.now() - account.createdAt.getTime()) : 0;
  const suicideInHours = left > 0 ? Math.ceil(left / 3600000) : 0;

  const live = p.profileStatus && (!p.statusExpiresAt || p.statusExpiresAt.getTime() > Date.now());
  return NextResponse.json({ ...p, profileStatus: live ? p.profileStatus : null, suicideInHours });
}

export async function POST(req: Request) {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const action = String(body.action ?? "");

  const me = await prisma.player.findUnique({ where: { userId }, select: { id: true, username: true } });
  if (!me) return NextResponse.json({ error: "Player not found." }, { status: 404 });

  if (action === "quote") {
    const quote = String(body.quote ?? "").slice(0, 2000);
    if (hasBannedWord(quote)) return NextResponse.json({ error: BANNED_MESSAGE }, { status: 400 });
    await prisma.player.update({ where: { id: me.id }, data: { profileQuote: quote || null } });
    return NextResponse.json({ ok: true, message: "Your quote has been updated." });
  }

  if (action === "picture") {
    const url = String(body.url ?? "").trim();
    if (url === "") {
      await prisma.player.update({ where: { id: me.id }, data: { profilePictureUrl: null } });
      return NextResponse.json({ ok: true, message: "Your picture has been removed." });
    }
    if (url.length > 500 || !/^https:\/\/[^\s"'<>]+$/i.test(url)) {
      return NextResponse.json(
        { error: "Use the full https:// web address of a picture." },
        { status: 400 }
      );
    }
    await prisma.player.update({ where: { id: me.id }, data: { profilePictureUrl: url } });
    return NextResponse.json({ ok: true, message: "Your picture has been updated." });
  }

  if (action === "status") {
    const message = String(body.message ?? "").trim().slice(0, 140);
    if (hasBannedWord(message)) return NextResponse.json({ error: BANNED_MESSAGE }, { status: 400 });
    if (!message) {
      await prisma.player.update({ where: { id: me.id }, data: { profileStatus: null, statusExpiresAt: null } });
      return NextResponse.json({ ok: true, message: "Your status bar has been cleared." });
    }
    const minutes = Math.floor(Number(body.minutes));
    let expires: Date | null = null;
    if (Number.isFinite(minutes) && minutes > 0) {
      expires = new Date(Date.now() + Math.min(minutes, 60 * 24 * 365) * 60000);
    }
    await prisma.player.update({
      where: { id: me.id },
      data: { profileStatus: message, statusExpiresAt: expires }
    });
    return NextResponse.json({ ok: true, message: "Your status bar has been posted." });
  }

  if (action === "options") {
    const data: Record<string, boolean> = {};
    for (const key of OPTION_KEYS) {
      if (typeof body[key] === "boolean") data[key] = body[key];
    }
    await prisma.player.update({ where: { id: me.id }, data });
    return NextResponse.json({ ok: true, message: "Your options have been saved." });
  }

  if (action === "suicide") {
    if (body.confirm !== true) {
      return NextResponse.json({ error: "Please confirm first." }, { status: 400 });
    }
    const account = await prisma.user.findUnique({ where: { id: userId }, select: { createdAt: true } });
    const left = account ? DAY_MS - (Date.now() - account.createdAt.getTime()) : 0;
    if (left > 0) {
      return NextResponse.json(
        { error: `Your account must be 24 hours old first. ${Math.ceil(left / 3600000)} hour(s) to go.` },
        { status: 400 }
      );
    }
    // Same as being shot dead: health to nothing, so the death page takes over.
    const done = await prisma.player.updateMany({
      where: { id: me.id, health: { gt: 0 } },
      data: { health: 0, healthAt: null, diedAt: new Date(), killedBy: "suicide" }
    });
    if (done.count === 0) {
      return NextResponse.json({ error: "You are already dead." }, { status: 400 });
    }
    await cancelLedOc(prisma, me.id, me.username);
    await dropCasinosOf(prisma, me.id);
    return NextResponse.json({ ok: true, message: "You are dead." });
  }

  return NextResponse.json({ error: "Unknown action." }, { status: 400 });
}
"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { FriendsTab, TimersTab } from "@/components/ProfileTabs";
import ReferralTab from "@/components/ReferralTab";
import ImagePicker from "@/components/ImagePicker";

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
  const [msg, setMsg] = useState("");
  const [good, setGood] = useState(false);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<Tab>("Profile");
  const [info, setInfo] = useState<{ email: string; mailbox: number; verified?: boolean; wait?: number } | null>(null);
  const [newEmail, setNewEmail] = useState("");
  const [left, setLeft] = useState(0);
  const [pw, setPw] = useState({ current: "", next: "", confirm: "" });
  const [confirmClear, setConfirmClear] = useState(false);

  useEffect(() => {
    fetch("/api/profile", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j: Data | null) => {
        if (!j) return;
        setD(j);
        setQuote(j.profileQuote ?? "");
        setPic(j.profilePictureUrl ?? "");
        setStatus(j.profileStatus ?? "");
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

        <div style={{ display: "flex", flexWrap: "wrap", gap: 4, marginBottom: 6 }}>
          {TABS.map((t) => (
            <button
              key={t}
              onClick={() => {
                setTab(t);
                setMsg("");
              }}
              style={{
                padding: "4px 10px",
                fontSize: 12,
                cursor: "pointer",
                color: "#f7efdb",
                background: tab === t ? "#4d3d1c" : "#2a3630",
                border: tab === t ? "1px solid #b0904a" : "1px solid #6b5d3a",
                borderRadius: 0
              }}
            >
              {t}
            </button>
          ))}
        </div>

        {tab === "Friends" && <FriendsTab />}
        {tab === "Timers" && <TimersTab />}
        {tab === "Referrals" && <ReferralTab />}

        {tab === "Notifications" && (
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

        {tab === "Profile" && (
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
            <div style={{ fontSize: 12, color: "#c9bfa6" }}>
              You can use [b]bold[/b], [i]italic[/i], [u]underline[/u] and [center]centred[/center].
            </div>
            <div style={{ textAlign: "right" }}>
              <button className="button" style={{ ...blue, opacity: busy ? 0.6 : 1 }} disabled={busy} onClick={() => save({ action: "quote", quote })}>
                Update!
              </button>
            </div>
          </div>
        </section>
