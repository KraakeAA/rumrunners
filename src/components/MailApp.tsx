"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import ImagePicker from "@/components/ImagePicker";
import { withImages } from "@/lib/imgtags";
import { SYSTEM_SENDERS } from "@/lib/mailtext";

// App only. The Mail screen: an inbox of conversations, a chat view for each, and the game notifications.
// Same data and same actions as the website Mailbox (components/Mailbox.tsx); this only draws them differently.

type Sent = { id: string; to: string; body: string; read?: boolean; createdAt: string };
type Mail = {
  id: string;
  from: string;
  subject: string;
  body: string;
  ocId: string | null;
  fromPlayer?: boolean;
  read: boolean;
  createdAt: string;
};
type Line = { id: string; mine: boolean; body: string; at: string; unread: boolean; read?: boolean };
type Thread = { name: string; lines: Line[]; last: string; anyNew: boolean; lastReceived: Mail | null };
type Filter = "all" | "unread" | "requests" | "notices";

const GOLD = "#a08340";
const FAST = ["Thanks!", "Sounds good.", "Not right now.", "Cheers, speak soon.", "Who is this?"];
const TONES = [
  "radial-gradient(circle at 50% 28%, #6a2f2a, #1c0e0d)",
  "radial-gradient(circle at 50% 28%, #2f5b7a, #0e1a22)",
  "radial-gradient(circle at 50% 28%, #3f6b3b, #0f1c0f)",
  "radial-gradient(circle at 50% 28%, #6b4f8a, #1a1222)",
  "radial-gradient(circle at 50% 28%, #8a6c26, #241b08)"
];
const toneFor = (name: string) => {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return TONES[h % TONES.length];
};

const TZ = "Europe/London";
const dayKey = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: TZ });
const clockOf = (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit" });
function dayLabel(iso: string): string {
  const k = dayKey(iso);
  const now = Date.now();
  if (k === dayKey(new Date(now).toISOString())) return "Today";
  if (k === dayKey(new Date(now - 86_400_000).toISOString())) return "Yesterday";
  if (now - new Date(iso).getTime() < 6 * 86_400_000) return new Date(iso).toLocaleDateString("en-GB", { timeZone: TZ, weekday: "long" });
  return new Date(iso).toLocaleDateString("en-GB", { timeZone: TZ, day: "numeric", month: "short" });
}
// Short stamp for the inbox: the time today, otherwise the day.
const listStamp = (iso: string) => (dayLabel(iso) === "Today" ? clockOf(iso) : dayLabel(iso));

// Text for a one-line preview: pictures and player tags are turned into plain words.
const preview = (body: string) =>
  body
    .replace(/\[img\][^[]*\[\/img\]/gi, "[Picture]")
    .replace(/\[\[u:([^\]]+)\]\]/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\s+/g, " ")
    .trim();

// [[u:Name]] becomes a bold link to that player (only the game writes these tags). In letters from the game itself, **text** is bold.
function renderText(text: string, system: boolean): ReactNode {
  return withImages(text, (c) => renderPlain(c, system), "ma");
}
function renderPlain(text: string, system: boolean): ReactNode {
  const parts: ReactNode[] = [];
  const re = /\[\[u:([^\]]+)\]\]|\*\*([^*]+)\*\*/g;
  let last = 0;
  let match: RegExpExecArray | null;
  while ((match = re.exec(text)) !== null) {
    if (match.index > last) parts.push(text.slice(last, match.index));
    if (match[2] !== undefined && !system) {
      parts.push(match[0]);
    } else if (match[2] !== undefined) {
      parts.push(
        <strong key={`b${match.index}`} style={{ fontWeight: 700, color: "#fff4cf" }}>
          {match[2]}
        </strong>
      );
    } else {
      const name = match[1];
      parts.push(
        <Link key={`${match.index}-${name}`} href={`/profile/${encodeURIComponent(name)}`} style={{ fontWeight: 700, color: "#ffe08a", textDecoration: "underline", textUnderlineOffset: 3 }}>
          {name}
        </Link>
      );
    }
    last = match.index + match[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}

// The little symbol on a game notification, by who sent it.
function noticeGlyph(from: string): string {
  switch (from) {
    case "The Bank":
      return "£";
    case "The Casino":
    case "The Lottery":
      return "♠";
    case "The Evening Standard":
      return "N";
    case "Organised Crime":
      return "O";
    case "Help Desk":
      return "?";
    case "The Detective Agency":
      return "D";
    case "Escrow Agent":
      return "E";
    case "A Witness":
      return "W";
    default:
      return "!";
  }
}

const CSS = `
  .rr-ml { display: flex; flex-direction: column; box-sizing: border-box; overflow: hidden; font-family: Georgia, "Times New Roman", serif; color: #f1e8d3; }
  .rr-ml-hd { position: relative; display: flex; align-items: center; justify-content: center; gap: 10px; padding: 7px 12px 9px; margin-bottom: 8px; border: 1px solid #b0904a; border-radius: 14px; background: linear-gradient(180deg, #2a2417, #15130c); flex: 0 0 auto; min-height: 34px; box-sizing: border-box; }
  .rr-ml-hd::after { content: ""; position: absolute; left: 16px; right: 16px; bottom: 0; height: 1px; background: linear-gradient(90deg, transparent, #d9b95f 20%, #f3e0a0 50%, #d9b95f 80%, transparent); }
  .rr-ml-hd .t { font-size: 16px; letter-spacing: 5px; color: #f3e6bd; text-transform: uppercase; text-shadow: 0 1px 3px #000; white-space: nowrap; }
  .rr-ml-hd .t.s { font-size: 13px; letter-spacing: 3px; }
  .rr-ml-hd .o { color: #b0904a; font-size: 10px; }
  .rr-ml-hd button { position: absolute; top: 50%; transform: translateY(-50%); background: none; border: 0; padding: 4px 2px; font-family: inherit; font-size: 14px; color: #e4c482; cursor: pointer; }
  .rr-ml-hd .l { left: 12px; }
  .rr-ml-hd .r { right: 12px; }
  .rr-ml-scroll { flex: 1 1 0; min-height: 0; overflow-y: auto; overscroll-behavior: contain; -webkit-overflow-scrolling: touch; padding: 0 0 6px; }
  .rr-ml-srch { display: block; width: 100%; box-sizing: border-box; border: 1px solid ${GOLD}; border-radius: 999px; padding: 7px 14px; font-family: Arial, Helvetica, sans-serif; font-size: 16px; color: #f1e8d3; background: #121915; margin-bottom: 8px; outline: none; }
  .rr-ml-srch::placeholder { color: #8d856f; }
  .rr-ml-chips { display: flex; gap: 6px; margin-bottom: 9px; overflow-x: auto; scrollbar-width: none; }
  .rr-ml-chips::-webkit-scrollbar { display: none; }
  .rr-ml-chip { flex: 0 0 auto; display: flex; align-items: center; gap: 5px; border: 1px solid ${GOLD}; border-radius: 999px; padding: 3px 11px; font-family: Arial, Helvetica, sans-serif; font-size: 12px; color: #d4cab2; background: none; cursor: pointer; white-space: nowrap; }
  .rr-ml-chip.on { background: #35503f; border-color: #e4c482; color: #fff; }
  .rr-ml-chip b { background: #c0392b; color: #fff; border-radius: 8px; font-size: 9.5px; padding: 1px 5px; font-weight: 700; }
  .rr-ml-sec { display: flex; align-items: center; gap: 10px; margin: 6px 4px 6px; font-size: 12.5px; color: #d9c9a0; }
  .rr-ml-sec::after { content: ""; flex: 1; height: 1px; background: rgba(247, 239, 219, 0.35); }
  .rr-ml-list { display: flex; flex-direction: column; gap: 6px; }
  .rr-ml-row { position: relative; display: flex; align-items: center; gap: 11px; width: 100%; box-sizing: border-box; border: 1px solid #6b5d3a; border-radius: 13px; background: linear-gradient(180deg, rgba(255, 255, 255, 0.05), rgba(0, 0, 0, 0.25)), #1b2822; padding: 9px 11px; text-align: left; font-family: inherit; color: inherit; cursor: pointer; box-shadow: 0 2px 6px rgba(0, 0, 0, 0.5); -webkit-tap-highlight-color: transparent; }
  .rr-ml-row.new { border: 2px solid ${GOLD}; padding: 8px 10px; box-shadow: 0 0 12px rgba(228, 196, 130, 0.22), 0 2px 6px rgba(0, 0, 0, 0.5); }
  .rr-ml-row.sys { background: linear-gradient(90deg, rgba(60, 45, 16, 0.85), rgba(27, 40, 34, 0.9)), #1b2822; border: 2px solid #b0904a; padding: 8px 10px; }
  .rr-ml-med { position: relative; width: 42px; height: 42px; border-radius: 50%; border: 2px solid ${GOLD}; color: #f7ecc8; display: flex; align-items: center; justify-content: center; box-shadow: inset 0 0 0 2px #14110a; flex: 0 0 auto; box-sizing: border-box; font-size: 17px; text-shadow: 0 1px 2px #000; }
  .rr-ml-med.sm { width: 36px; height: 36px; font-size: 15px; }
  .rr-ml-dot { position: absolute; right: -2px; bottom: -2px; width: 12px; height: 12px; border-radius: 50%; background: #4fd36f; border: 2px solid #14110a; box-sizing: border-box; }
  .rr-ml-on { font: 11px Arial, sans-serif; color: #4fd36f; }
  .rr-ml-b small .tk { margin-left: 4px; }
  .rr-ml-b small .tk.r { color: #bff0c8; opacity: 1; }
  .rr-ml-mid { flex: 1; min-width: 0; }
  .rr-ml-nm { display: flex; justify-content: space-between; gap: 6px; align-items: baseline; font-size: 15.5px; color: #f7efdb; }
  .rr-ml-nm span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .rr-ml-nm i { font-size: 10.5px; color: #b7ad93; font-style: italic; white-space: nowrap; }
  .rr-ml-row.new .rr-ml-nm i { color: #f2cf5a; }
  .rr-ml-pv { margin-top: 3px; padding-right: 24px; font-family: Arial, Helvetica, sans-serif; font-size: 12.5px; color: #a9a08a; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .rr-ml-row.new .rr-ml-pv { color: #efe5c8; font-weight: 700; }
  .rr-ml-bd { position: absolute; right: 11px; bottom: 9px; min-width: 19px; height: 19px; border-radius: 10px; background: #c0392b; color: #fff; font: 700 10.5px/19px Arial, sans-serif; text-align: center; padding: 0 5px; box-sizing: border-box; box-shadow: 0 0 6px rgba(192, 57, 43, 0.6); }
  .rr-ml-pick { flex: 0 0 auto; width: 22px; height: 22px; border-radius: 50%; border: 2px solid ${GOLD}; box-sizing: border-box; display: flex; align-items: center; justify-content: center; color: #1b1608; font-size: 13px; font-weight: 700; }
  .rr-ml-pick.on { background: #e4c482; }
  .rr-ml-fr { display: flex; align-items: center; gap: 10px; border: 2px solid ${GOLD}; border-radius: 13px; background: #24302a; padding: 9px 11px; font-family: Arial, Helvetica, sans-serif; font-size: 13px; line-height: 1.3; }
  .rr-ml-fr .tx { flex: 1; min-width: 0; }
  .rr-ml-fr .tx b { color: #ffe08a; font-weight: 700; }
  .rr-ml-fr .ok { color: #8fdf9a; }
  .rr-ml-bt { border-radius: 999px; padding: 5px 12px; font: 700 11px Arial, sans-serif; color: #fff; border: 1px solid; cursor: pointer; }
  .rr-ml-bt:disabled { opacity: 0.6; }
  .rr-ml-bt.ac { background: linear-gradient(180deg, #2f8f5f, #146b3f); border-color: #4fbf7f; }
  .rr-ml-bt.dc { background: linear-gradient(180deg, #8f3a2f, #5e1f17); border-color: #bf5a4f; }
  .rr-ml-edit { display: flex; gap: 8px; padding-top: 6px; flex: 0 0 auto; }
  .rr-ml-edit button { flex: 1; border: 1px solid ${GOLD}; border-radius: 999px; padding: 7px; background: #1b2822; font-family: inherit; font-size: 13px; color: #e4c482; cursor: pointer; }
  .rr-ml-edit button:disabled { opacity: 0.45; }
  .rr-ml-blk { margin-top: 10px; font-family: Arial, Helvetica, sans-serif; font-size: 12px; color: #c9bfa6; }
  .rr-ml-blk button { background: none; border: 0; padding: 0; color: #d9c48f; font-family: inherit; font-size: 12px; cursor: pointer; }
  .rr-ml-empty { margin: 30px 0; text-align: center; font-size: 13px; font-style: italic; color: #b7ad93; }
  .rr-ml-who { display: flex; align-items: center; gap: 10px; padding: 0 2px 9px; flex: 0 0 auto; position: relative; }
  .rr-ml-who .n { font-size: 16px; color: #f7efdb; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .rr-ml-who .acts { margin-left: auto; display: flex; gap: 8px; }
  .rr-ml-who .acts a, .rr-ml-who .acts button { width: 32px; height: 32px; border-radius: 50%; border: 1px solid ${GOLD}; background: #141b17; color: #e4c482; display: flex; align-items: center; justify-content: center; font-size: 15px; cursor: pointer; text-decoration: none; padding: 0; font-family: inherit; }
  .rr-ml-menu { position: absolute; right: 2px; top: 40px; z-index: 5; min-width: 170px; border: 1px solid #b0904a; border-radius: 12px; background: #15130c; box-shadow: 0 6px 18px rgba(0, 0, 0, 0.8); overflow: hidden; }
  .rr-ml-menu button { display: block; width: 100%; text-align: left; background: none; border: 0; border-bottom: 1px solid #3d392c; padding: 10px 14px; font-family: inherit; font-size: 14px; color: #f1e8d3; cursor: pointer; }
  .rr-ml-menu button:last-child { border-bottom: 0; color: #f09a8c; }
  .rr-ml-chat { flex: 1 1 0; min-height: 0; overflow-y: auto; overscroll-behavior: contain; -webkit-overflow-scrolling: touch; display: flex; flex-direction: column; gap: 6px; padding: 4px 2px; font-family: Arial, Helvetica, sans-serif; }
  .rr-ml-day { align-self: center; font-size: 10px; color: #a9a08a; letter-spacing: 1px; text-transform: uppercase; margin: 6px 0 2px; border: 1px solid #3d392c; border-radius: 999px; padding: 2px 10px; background: #121915; }
  .rr-ml-b { max-width: 80%; padding: 8px 12px 6px; border-radius: 17px; font-size: 14px; line-height: 1.38; white-space: pre-wrap; overflow-wrap: anywhere; box-sizing: border-box; }
  .rr-ml-b img { max-width: 100%; height: auto; border-radius: 8px; }
  .rr-ml-b.th { align-self: flex-start; background: #25382e; border: 1px solid #6b5d3a; border-bottom-left-radius: 4px; color: #efe5c8; }
  .rr-ml-b.th.new { border-color: #e4c482; }
  .rr-ml-b.me { align-self: flex-end; background: linear-gradient(180deg, #9a7e3e, #5f4a20); border: 1px solid #c4a35a; border-bottom-right-radius: 4px; color: #fff8e2; }
  .rr-ml-b small { display: block; font-size: 9.5px; opacity: 0.7; margin-top: 2px; text-align: right; }
  .rr-ml-qr { display: flex; gap: 6px; overflow-x: auto; scrollbar-width: none; padding: 7px 0; flex: 0 0 auto; }
  .rr-ml-qr::-webkit-scrollbar { display: none; }
  .rr-ml-qr button { flex: 0 0 auto; border: 1px solid ${GOLD}; border-radius: 999px; padding: 4px 11px; font: 12px Arial, sans-serif; color: #d4cab2; background: #121915; cursor: pointer; white-space: nowrap; }
  .rr-ml-rb { display: flex; align-items: flex-end; gap: 8px; flex: 0 0 auto; }
  .rr-ml-rb textarea { flex: 1; min-width: 0; box-sizing: border-box; border: 1px solid ${GOLD}; border-radius: 20px; background: #f4efe2; color: #100d0c; font: 16px Arial, sans-serif; padding: 8px 14px; resize: none; max-height: 96px; outline: none; }
  .rr-ml-rb .ic { width: 34px; height: 38px; background: none; border: 0; color: #e4c482; font-size: 20px; cursor: pointer; padding: 0; }
  .rr-ml-rb .sd { width: 40px; height: 40px; flex: 0 0 auto; border-radius: 50%; background: linear-gradient(180deg, #9a7e3e, #4d3d1c); border: 2px solid #d9b95f; display: flex; align-items: center; justify-content: center; color: #fff; box-shadow: 0 0 8px rgba(217, 185, 95, 0.4); cursor: pointer; padding: 0; }
  .rr-ml-rb .sd:disabled { opacity: 0.5; }
  .rr-ml-note { font: 12px Arial, sans-serif; padding: 2px 6px 4px; text-align: center; }
  .rr-ml-nt { display: flex; gap: 10px; border: 1px solid #6b5d3a; border-radius: 13px; background: #1b2822; padding: 9px 12px; font: 13px/1.4 Arial, sans-serif; color: #e0d7c0; }
  .rr-ml-nt.new { border: 2px solid ${GOLD}; padding: 8px 11px; }
  .rr-ml-nt .ic { width: 30px; height: 30px; border-radius: 50%; border: 2px solid ${GOLD}; background: #14110a; color: #f0dca0; display: flex; align-items: center; justify-content: center; flex: 0 0 auto; font: 13px Georgia, serif; margin-top: 2px; box-sizing: border-box; }
  .rr-ml-nt .bd { min-width: 0; overflow-wrap: anywhere; white-space: pre-wrap; }
  .rr-ml-nt .sb { font-weight: 700; color: #fff4cf; }
  .rr-ml-nt time { display: block; font-size: 10px; color: #8d856f; margin-top: 3px; }
  .rr-ml-link { display: block; width: 100%; margin-top: 8px; border: 1px solid ${GOLD}; border-radius: 999px; padding: 7px; background: none; font-family: inherit; font-size: 13px; color: #e4c482; cursor: pointer; text-align: center; }
  .rr-ml button:active { filter: brightness(1.2); }
`;
export default function MailApp({
  onOpenOc,
  onChanged,
  refreshKey = ""
}: {
  onOpenOc: () => void;
  onChanged?: () => void;
  refreshKey?: string;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const chatRef = useRef<HTMLDivElement>(null);
  const [fitH, setFitH] = useState<number | null>(null);

  const [mail, setMail] = useState<Mail[] | null>(null);
  const [sent, setSent] = useState<Sent[]>([]);
  const [blocked, setBlocked] = useState<string[]>([]);
  const [online, setOnline] = useState<string[]>([]);
  const [showBlocked, setShowBlocked] = useState(false);
  const [fresh, setFresh] = useState<string[]>([]);
  const [friendAsks, setFriendAsks] = useState<string[]>([]);
  const [friendNotes, setFriendNotes] = useState<Record<string, string>>({});
  const [answering, setAnswering] = useState("");

  const [view, setView] = useState<"inbox" | "thread" | "notices">("inbox");
  const [openName, setOpenName] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [menuOpen, setMenuOpen] = useState(false);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [showPic, setShowPic] = useState(false);

  const onChangedRef = useRef(onChanged);
  onChangedRef.current = onChanged;

  // Fills the space between the top of the page and the bottom tab bar, and the page itself does not scroll.
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const html = document.documentElement;
    const body = document.body;
    const prevHtml = html.style.overflow;
    const prevBody = body.style.overflow;
    html.style.overflow = "hidden";
    body.style.overflow = "hidden";
    const fit = () => {
      if (window.scrollY !== 0) window.scrollTo(0, 0);
      const bar = document.querySelector(".rr-app-bar");
      const barTop = bar ? bar.getBoundingClientRect().top : window.innerHeight;
      const top = root.getBoundingClientRect().top;
      setFitH(Math.max(260, Math.floor(barTop - top - 4)));
    };
    fit();
    const t = window.setTimeout(fit, 150);
    // Keep re-measuring for a moment and whenever the page above shifts, so the screen always ends at the tab bar.
    const ticks = [400, 900, 1800].map((ms) => window.setTimeout(fit, ms));
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(fit) : null;
    ro?.observe(body);
    const vv = window.visualViewport;
    vv?.addEventListener("resize", fit);
    window.addEventListener("resize", fit);
    window.addEventListener("orientationchange", fit);
    return () => {
      window.clearTimeout(t);
      ticks.forEach((x) => window.clearTimeout(x));
      ro?.disconnect();
      vv?.removeEventListener("resize", fit);
      window.removeEventListener("resize", fit);
      window.removeEventListener("orientationchange", fit);
      html.style.overflow = prevHtml;
      body.style.overflow = prevBody;
    };
  }, []);

  // Tapping the envelope in the header takes you back to the inbox.
  useEffect(() => {
    const home = () => {
      setView("inbox");
      setOpenName("");
      setMenuOpen(false);
    };
    window.addEventListener("rr-mailbox-home", home);
    return () => window.removeEventListener("rr-mailbox-home", home);
  }, []);

  // Answers can arrive out of order. An older answer must never replace a newer one, or a message you just sent can vanish for a moment.
  const loadSeq = useRef(0);
  const load = useCallback(async () => {
    const mine = ++loadSeq.current;
    try {
      const r = await fetch("/api/mail", { cache: "no-store" });
      if (!r.ok) return;
      const j = await r.json();
      if (mine < loadSeq.current) return;
      const list: Mail[] = j.messages ?? [];
      setMail(list);
      setSent(Array.isArray(j.sent) ? j.sent : []);
      setBlocked(Array.isArray(j.blocked) ? j.blocked : []);
      setOnline(Array.isArray(j.online) ? j.online : []);
      const newIds = list.filter((m) => !m.read).map((m) => m.id);
      if (newIds.length > 0) {
        setFresh((cur) => Array.from(new Set([...cur, ...newIds])));
        fetch("/api/mail", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "readAll" })
        })
          .then(() => onChangedRef.current?.())
          .catch(() => null);
      }
    } catch {
      /* keep what is on screen */
    }
  }, []);

  const loadFriendAsks = useCallback(async () => {
    try {
      const r = await fetch("/api/friends", { cache: "no-store" });
      if (!r.ok) return;
      const j = await r.json();
      setFriendAsks(Array.isArray(j.pending) ? j.pending.map((p: { username: string }) => p.username) : []);
    } catch {
      /* keep what is on screen */
    }
  }, []);

  useEffect(() => {
    load();
    loadFriendAsks();
    // refreshKey changes whenever a new letter arrives, so reload then.
  }, [load, loadFriendAsks, refreshKey]);

  // Online dots and read ticks stay fresh while the screen is open.
  useEffect(() => {
    const id = window.setInterval(() => load(), 30000);
    return () => window.clearInterval(id);
  }, [load]);

  async function answerFriend(name: string, accept: boolean) {
    setAnswering(name);
    try {
      const r = await fetch("/api/friends", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: accept ? "accept" : "decline", username: name })
      });
      const j = await r.json().catch(() => ({}));
      const msg = r.ok ? (accept ? `You are now friends with ${name}.` : `You declined ${name}'s friend request.`) : String(j.error ?? "That did not work.");
      setFriendNotes((cur) => ({ ...cur, [name]: msg }));
    } catch {
      setFriendNotes((cur) => ({ ...cur, [name]: "Could not reach the server." }));
    }
    await loadFriendAsks();
    setAnswering("");
  }

  async function post(body: Record<string, unknown>) {
    await fetch("/api/mail", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    }).catch(() => null);
    await load();
    onChanged?.();
  }

  // One conversation per player, with your own letters mixed in. Letters from the game itself are notifications.
  const { threads, notices } = useMemo(() => {
    const map = new Map<string, Thread>();
    const sys: Mail[] = [];
    const get = (name: string) => {
      let t = map.get(name);
      if (!t) {
        t = { name, lines: [], last: "", anyNew: false, lastReceived: null };
        map.set(name, t);
      }
      return t;
    };
    for (const m of mail ?? []) {
      if (SYSTEM_SENDERS.includes(m.from) || !m.fromPlayer || m.ocId) {
        sys.push(m);
        continue;
      }
      const t = get(m.from);
      t.lines.push({ id: m.id, mine: false, body: m.body, at: m.createdAt, unread: fresh.includes(m.id) });
      if (fresh.includes(m.id)) t.anyNew = true;
      if (!t.lastReceived || m.createdAt > t.lastReceived.createdAt) t.lastReceived = m;
    }
    for (const s of sent) {
      get(s.to).lines.push({ id: s.id, mine: true, body: s.body, at: s.createdAt, unread: false, read: s.read === true });
    }
    const list = [...map.values()];
    for (const t of list) {
      t.lines.sort((a, b) => (a.at < b.at ? -1 : 1));
      t.last = t.lines.length ? t.lines[t.lines.length - 1].at : "";
    }
    list.sort((a, b) => (a.last < b.last ? 1 : -1));
    return { threads: list, notices: sys };
  }, [mail, sent, fresh]);

  const openThread = openName ? threads.find((t) => t.name === openName) ?? null : null;

  // Keep the newest message in view when a conversation opens or a letter arrives.
  const openCount = openThread ? openThread.lines.length : 0;
  useEffect(() => {
    if (view !== "thread") return;
    const el = chatRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [view, openName, openCount]);

  // Re-measure when the screen changes, since the header above can change height between views.
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const bar = document.querySelector(".rr-app-bar");
    const barTop = bar ? bar.getBoundingClientRect().top : window.innerHeight;
    const top = root.getBoundingClientRect().top;
    setFitH(Math.max(260, Math.floor(barTop - top - 4)));
  }, [view, showPic, note]);

  const q = query.trim().toLowerCase();
  const newNotices = notices.filter((m) => fresh.includes(m.id));
    const unreadTotal = threads.reduce((n, t) => n + t.lines.filter((l) => l.unread).length, 0) + newNotices.length;
  const shownNotices = notices.filter((m) => !q || m.from.toLowerCase().includes(q) || m.subject.toLowerCase().includes(q) || m.body.toLowerCase().includes(q));
  const shownThreads = threads.filter((t) => {
    if (q && !(t.name.toLowerCase().includes(q) || t.lines.some((l) => l.body.toLowerCase().includes(q)))) return false;
    if (filter === "unread") return t.anyNew;
    if (filter === "requests") return friendAsks.includes(t.name);
    if (filter === "notices") return false;
    return true;
      });
  const showNoticeRow = shownNotices.length > 0 && (filter === "all" || filter === "notices" || (filter === "unread" && newNotices.length > 0));
  const asksToShow = filter === "all" || filter === "requests" ? friendAsks : [];

  function toggle(key: string) {
    setPicked((cur) => (cur.includes(key) ? cur.filter((x) => x !== key) : [...cur, key]));
  }

  async function deleteSelected() {
    if (picked.length === 0) return;
    if (!window.confirm("Delete the selected messages?")) return;
    const names = picked.filter((k) => k.startsWith("t:")).map((k) => k.slice(2));
    if (names.length) await post({ action: "deleteThreads", names });
    if (picked.includes("n:all")) await post({ action: "deleteMany", ids: notices.map((m) => m.id) });
    setPicked([]);
    setEditing(false);
  }

  async function deleteAll() {
    if (!window.confirm("Delete every message and notification?")) return;
    if (threads.length) await post({ action: "deleteThreads", names: threads.map((t) => t.name) });
    if (notices.length) await post({ action: "deleteMany", ids: notices.map((m) => m.id) });
    setPicked([]);
    setEditing(false);
  }

  function goInbox() {
    setView("inbox");
    setOpenName("");
    setMenuOpen(false);
    setNote(null);
    setShowPic(false);
  }

  function openConversation(name: string) {
    setOpenName(name);
    setView("thread");
    setText("");
    setNote(null);
    setShowPic(false);
    setMenuOpen(false);
  }

  async function sendLetter() {
    const body = text.trim();
    if (!body || sending || !openThread) return;
    setSending(true);
    setNote(null);
    try {
      const r = await fetch("/api/mail", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "send", to: openThread.name, body })
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) {
        setNote({ ok: false, text: String(j.error ?? "That could not be sent.") });
      } else {
        setText("");
        setShowPic(false);
        await load();
      }
    } catch {
      setNote({ ok: false, text: "Could not reach the server." });
    }
    setSending(false);
  }

  async function blockPlayer(name: string) {
    setMenuOpen(false);
    if (!window.confirm(`Block ${name}? They will not be able to message you. You can still see and interact with them in the game.`)) return;
    await post({ action: "block", name });
    goInbox();
  }

  function reportPlayer(t: Thread) {
    setMenuOpen(false);
    const quote = t.lastReceived ? t.lastReceived.body.slice(0, 300) : "";
    const qs = new URLSearchParams({ report: t.name, quote });
    window.location.href = `/helpdesk?${qs.toString()}`;
  }

  async function deleteConversation(t: Thread) {
    setMenuOpen(false);
    if (!window.confirm(`Delete your whole conversation with ${t.name}?`)) return;
    await post({ action: "deleteThreads", names: [t.name] });
    goInbox();
  }

  const rootStyle = { height: fitH ?? undefined, opacity: fitH ? 1 : 0, transition: "opacity 0.15s ease-out" };

  // ---------- Conversation ----------
  if (view === "thread") {
    const t = openThread;
    const lines = t ? t.lines : [];
    let lastDay = "";
    return (
      <div ref={rootRef} className="rr-ml" style={rootStyle}>
        <style>{CSS}</style>
        <div className="rr-ml-hd">
          <button type="button" className="l" onClick={goInbox}>‹ Mail</button>
          <span className="t s">Conversation</span>
        </div>
        <div className="rr-ml-who">
          <span className="rr-ml-med sm" style={{ background: toneFor(openName) }}>
            {openName.charAt(0).toUpperCase()}
            {online.includes(openName) && <span className="rr-ml-dot" />}
          </span>
          <span style={{ minWidth: 0 }}>
            <span className="n" style={{ display: "block" }}>{openName}</span>
            {online.includes(openName) && <span className="rr-ml-on">● Online now</span>}
          </span>
          <span className="acts">
            <Link href={`/profile/${encodeURIComponent(openName)}`} aria-label="Profile">☺</Link>
            <button type="button" aria-label="More" onClick={() => setMenuOpen((v) => !v)}>⋯</button>
          </span>
          {menuOpen && t && (
            <div className="rr-ml-menu">
              <button type="button" onClick={() => blockPlayer(t.name)}>Block</button>
              <button type="button" onClick={() => reportPlayer(t)}>Report</button>
              <button type="button" onClick={() => deleteConversation(t)}>Delete conversation</button>
            </div>
          )}
        </div>
        <div className="rr-ml-chat" ref={chatRef}>
          {lines.length === 0 && <div className="rr-ml-empty">No letters yet. Write the first one below.</div>}
          {lines.map((l) => {
            const k = dayKey(l.at);
            const head = k !== lastDay;
            lastDay = k;
            return (
              <div key={l.id} style={{ display: "contents" }}>
                {head && <div className="rr-ml-day">{dayLabel(l.at)}</div>}
                <div className={l.mine ? "rr-ml-b me" : l.unread ? "rr-ml-b th new" : "rr-ml-b th"}>
                  {renderText(l.body, false)}
                  <small>
                    {clockOf(l.at)}
                    {l.mine && <span className={l.read ? "tk r" : "tk"}>{l.read ? "✓✓" : "✓"}</span>}
                  </small>
                </div>
              </div>
            );
          })}
        </div>
        {note && <div className="rr-ml-note" style={{ color: note.ok ? "#9fd39a" : "#f09a8c" }}>{note.text}</div>}
        <div className="rr-ml-qr">
          {FAST.map((f) => (
            <button key={f} type="button" onClick={() => setText(f)}>{f}</button>
          ))}
        </div>
        <div className="rr-ml-rb">
          <button type="button" className="ic" aria-label="Add a picture" onClick={() => setShowPic((v) => !v)}>▣</button>
          <textarea
            aria-label="Your reply"
            rows={1}
            value={text}
            maxLength={2000}
            placeholder="Write a reply"
            onChange={(e) => {
              setText(e.target.value);
              e.target.style.height = "auto";
              e.target.style.height = `${Math.min(96, e.target.scrollHeight)}px`;
            }}
          />
          <button type="button" className="sd" aria-label="Send" disabled={!text.trim() || sending} onClick={sendLetter}>
            {sending ? "…" : "➤"}
          </button>
        </div>
        {showPic && (
          <div style={{ flex: "0 0 auto", paddingTop: 6 }}>
            <ImagePicker onInsert={(tag) => setText((cur) => `${cur}${cur && !cur.endsWith("\n") ? "\n" : ""}${tag}\n`)} />
          </div>
        )}
      </div>
    );
  }

  // ---------- Game notifications ----------
  if (view === "notices") {
    const hasOc = notices.some((m) => m.ocId);
    let lastDay = "";
    return (
      <div ref={rootRef} className="rr-ml" style={rootStyle}>
        <style>{CSS}</style>
        <div className="rr-ml-hd">
          <button type="button" className="l" onClick={goInbox}>‹ Mail</button>
          <span className="t s">Notifications</span>
          {notices.length > 0 && (
            <button
              type="button"
              className="r"
              onClick={async () => {
                if (!window.confirm("Clear all notifications?")) return;
                await post({ action: "deleteMany", ids: notices.map((m) => m.id) });
                goInbox();
              }}
            >
              Clear
            </button>
          )}
        </div>
        <div className="rr-ml-scroll">
                    {notices.length === 0 ? (
            <div className="rr-ml-empty">No notifications.</div>
          ) : (
                    <div className="rr-ml-list">
              {notices.map((m) => {
                const k = dayKey(m.createdAt);
                const head = k !== lastDay;
                lastDay = k;
                const system = SYSTEM_SENDERS.includes(m.from);
                return (
                  <div key={m.id} style={{ display: "contents" }}>
                    {head && <div className="rr-ml-sec">{dayLabel(m.createdAt)}</div>}
                    <div className={fresh.includes(m.id) ? "rr-ml-nt new" : "rr-ml-nt"}>
                      <span className="ic">{noticeGlyph(m.from)}</span>
                      <div className="bd">
                        <div className="sb">{renderText(m.subject, true)}</div>
                        <div>{renderText(m.body, system)}</div>
                        <time>{clockOf(m.createdAt)}</time>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          {hasOc && (
            <button type="button" className="rr-ml-link" onClick={onOpenOc}>
              Open Organised Crime
            </button>
          )}
        </div>
      </div>
    );
  }

  // ---------- Inbox ----------
  type Item = { key: string; at: string; node: ReactNode; isNew: boolean };
  const items: Item[] = shownThreads.map((t) => {
    const last = t.lines.length ? t.lines[t.lines.length - 1] : null;
    const newCount = t.lines.filter((l) => l.unread).length;
    const key = `t:${t.name}`;
    return {
      key,
      at: t.last,
      isNew: t.anyNew,
      node: (
        <button
          key={key}
          type="button"
          className={t.anyNew ? "rr-ml-row new" : "rr-ml-row"}
          onClick={() => (editing ? toggle(key) : openConversation(t.name))}
        >
          {editing && <span className={picked.includes(key) ? "rr-ml-pick on" : "rr-ml-pick"}>{picked.includes(key) ? "✓" : ""}</span>}
          <span className="rr-ml-med" style={{ background: toneFor(t.name) }}>
            {t.name.charAt(0).toUpperCase()}
            {online.includes(t.name) && <span className="rr-ml-dot" />}
          </span>
          <span className="rr-ml-mid">
            <span className="rr-ml-nm"><span>{t.name}</span><i>{t.last ? listStamp(t.last) : ""}</i></span>
            <span className="rr-ml-pv" style={{ display: "block" }}>{last ? `${last.mine ? "You: " : ""}${preview(last.body)}` : ""}</span>
          </span>
          {newCount > 0 && <span className="rr-ml-bd">{newCount > 99 ? "99+" : newCount}</span>}
        </button>
      )
    };
  });
  if (showNoticeRow) {
    const key = "n:all";
    const top = shownNotices[0];
    items.push({
      key,
      at: top.createdAt,
      isNew: newNotices.length > 0,
      node: (
        <button
          key={key}
          type="button"
          className={newNotices.length > 0 ? "rr-ml-row sys new" : "rr-ml-row sys"}
          onClick={() => (editing ? toggle(key) : setView("notices"))}
        >
          {editing && <span className={picked.includes(key) ? "rr-ml-pick on" : "rr-ml-pick"}>{picked.includes(key) ? "✓" : ""}</span>}
          <span className="rr-ml-med" style={{ background: "radial-gradient(circle at 50% 28%, #4a3d1c, #14110a)" }}>!</span>
          <span className="rr-ml-mid">
            <span className="rr-ml-nm"><span>Game Notifications</span><i>{listStamp(top.createdAt)}</i></span>
            <span className="rr-ml-pv" style={{ display: "block" }}>{preview(top.subject || top.body)}</span>
          </span>
          {newNotices.length > 0 && <span className="rr-ml-bd">{newNotices.length > 99 ? "99+" : newNotices.length}</span>}
        </button>
      )
    });
  }
  items.sort((a, b) => (a.at < b.at ? 1 : -1));

  const today = items.filter((i) => dayLabel(i.at) === "Today");
  const earlier = items.filter((i) => dayLabel(i.at) !== "Today");
  const empty = items.length === 0 && asksToShow.length === 0;

  const chips: { id: Filter; label: string; count: number }[] = [
    { id: "all", label: "All", count: 0 },
    { id: "unread", label: "Unread", count: unreadTotal },
    { id: "requests", label: "Requests", count: friendAsks.length },
    { id: "notices", label: "Notices", count: 0 }
  ];

  return (
    <div ref={rootRef} className="rr-ml" style={rootStyle}>
      <style>{CSS}</style>
      <div className="rr-ml-hd">
        <span className="o" aria-hidden="true">◆</span>
        <span className="t">Mail</span>
        <span className="o" aria-hidden="true">◆</span>
        {(threads.length > 0 || notices.length > 0) && (
          <button
            type="button"
            className="r"
            onClick={() => {
              setEditing((v) => !v);
              setPicked([]);
            }}
          >
            {editing ? "Done" : "Edit"}
          </button>
        )}
      </div>
      <div className="rr-ml-scroll">
        <input
          className="rr-ml-srch"
          aria-label="Search messages"
          placeholder="Find a message"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <div className="rr-ml-chips">
          {chips.map((c) => (
            <button key={c.id} type="button" className={filter === c.id ? "rr-ml-chip on" : "rr-ml-chip"} onClick={() => setFilter(c.id)}>
              {c.label}
              {c.count > 0 && <b>{c.count}</b>}
            </button>
          ))}
        </div>

        {mail === null ? (
          <div className="rr-ml-empty">Loading…</div>
        ) : empty ? (
          <div className="rr-ml-empty">{q ? "Nothing matches that search." : filter === "all" ? "Your mailbox is empty." : "Nothing here."}</div>
        ) : (
          <div className="rr-ml-list">
            {asksToShow.map((name) => (
              <div key={`f:${name}`} className="rr-ml-fr">
                <span className="rr-ml-med sm" style={{ background: toneFor(name) }}>{name.charAt(0).toUpperCase()}</span>
                <span className="tx"><b>{name}</b> wants to be your friend</span>
                <button type="button" className="rr-ml-bt ac" disabled={answering === name} onClick={() => answerFriend(name, true)}>Accept</button>
                <button type="button" className="rr-ml-bt dc" disabled={answering === name} onClick={() => answerFriend(name, false)}>Decline</button>
              </div>
            ))}
            {Object.entries(friendNotes)
              .filter(([n]) => !friendAsks.includes(n))
              .map(([n, msg]) => (
                <div key={`fn:${n}`} className="rr-ml-fr"><span className="tx ok">{msg}</span></div>
              ))}
            {today.length > 0 && <div className="rr-ml-sec">Today</div>}
            {today.map((i) => i.node)}
            {earlier.length > 0 && <div className="rr-ml-sec">{today.length > 0 ? "Earlier" : "Messages"}</div>}
            {earlier.map((i) => i.node)}
          </div>
        )}

        {blocked.length > 0 && !editing && (
          <div className="rr-ml-blk">
            <button type="button" onClick={() => setShowBlocked((v) => !v)}>
              Blocked players ({blocked.length}) {showBlocked ? "▴" : "▾"}
            </button>
            {showBlocked && (
              <div style={{ marginTop: 6, display: "grid", gap: 5 }}>
                {blocked.map((n) => (
                  <div key={n} style={{ display: "flex", gap: 10, alignItems: "center" }}>
                    <span style={{ overflowWrap: "anywhere" }}>{n}</span>
                    <button type="button" onClick={() => post({ action: "unblock", name: n })}>Unblock</button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
      {editing && (
        <div className="rr-ml-edit">
          <button type="button" disabled={picked.length === 0} onClick={deleteSelected}>
            Delete selected{picked.length ? ` (${picked.length})` : ""}
          </button>
          <button type="button" disabled={!mail || (threads.length === 0 && notices.length === 0)} onClick={deleteAll}>
            Delete all
          </button>
        </div>
      )}
    </div>
  );
}
